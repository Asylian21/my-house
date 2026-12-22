"""Pack or restore the exact editable Unreal project selected for the main design."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[2]
POINTER = ROOT / 'unreal/current-release.json'
DESCRIPTOR = 'BreziTwin.uproject'
MAP = 'Content/Brezi/Maps/Brezi.umap'
MANIFEST = 'editable-source.json'
CHUNK = 1024 * 1024


def read_json(path):
    return json.loads(path.read_bytes())


def digest(path):
    with path.open('rb') as reader:
        return stream_digest(reader)


def stream_digest(reader, writer=None):
    h = hashlib.sha256()
    for block in iter(lambda: reader.read(CHUNK), b''):
        h.update(block)
        if writer is not None:
            writer.write(block)
    return h.hexdigest()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def canonical(data):
    return (json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(',', ':')) + '\n').encode()


def include(path):
    parts = PurePosixPath(path).parts
    return (path == DESCRIPTOR or (len(parts) >= 2 and parts[0] in ('Build', 'Config', 'Content', 'Source')
            and parts[-1] != '.DS_Store' and 'FileOpenOrder' not in parts and not path.endswith('.PackageVersionCounter')))


def expected_files(release, project, receipt):
    authoring = release / 'visual-authoring-validation.json'
    clone = release / 'source-clone.json'
    require(digest(authoring) == receipt['authoringValidationSha256']
            and digest(clone) == receipt['cloneReceiptSha256'], 'Source receipts do not match the package')
    files = {DESCRIPTOR: digest(project / DESCRIPTOR)}
    source = read_json(clone)
    require(read_json(project / DESCRIPTOR) == source['destinationDescriptor'], 'Project descriptor differs from cloned source')
    inventories = {**source['sourceHashes'], 'Content': read_json(authoring)['contentHashes']}
    if not receipt['unchangedRuntimeSources']:
        change = receipt['runtimeSourceDelta']
        # A scoped renderer repair has its own receipts beside the DOM2 runtime ones.
        repair = Path(change['path']).name == 'performance-runtime-source-delta.json'
        staged = release / ('performance-runtime-source-delta.json' if repair else 'dom2-runtime.json')
        proof = release / ('performance-runtime-native-build.json' if repair else 'dom2-build.json')
        require(digest(staged) == change['sha256'] and digest(proof) == change['nativeBuildReceiptSha256'],
                'Runtime source or build evidence differs from the packaged release')
        delta, build = read_json(staged), read_json(proof)
        expected = (('performance-runtime-scoped-source-delta-validated', 'performance-runtime-shipping-native-build-validated')
                    if repair else ('dom2-runtime-staged', 'dom2-shipping-built'))
        require((delta['status'], build['status']) == expected
                and delta['cloneReceiptSha256'] == digest(clone)
                and build['sourceDeltaSha256' if repair else 'sourceSha256'] == digest(staged)
                and build['compiledGame'] == receipt['nativeGame'], 'Unverified Shipping runtime')
        inventories.update(Source=delta['expectedSourceHashes' if repair else 'sourceHashes'], Config=delta['expectedConfigHashes'])
    for folder, hashes in inventories.items():
        for name, value in hashes.items():
            rel = folder + '/' + name
            if include(rel):
                files[rel] = value
    actual = {str(f.relative_to(project)) for folder in ['Content','Source','Build','Config']
              for f in (project / folder).rglob('*') if f.is_file() and include(str(f.relative_to(project)))}
    require(actual | {DESCRIPTOR} == set(files), 'Editable file inventory differs from the packaged release')
    require(files[MAP] == receipt['sourceMapSha256'], 'Selected source map differs from the packaged map')
    return files


def pack(release, archive):
    release = release.resolve()
    receipt_path = release / 'visual-package.json'
    receipt = read_json(receipt_path)
    require(receipt['activeDesign'] == 'C/B/B' and receipt['status'] == 'visual-upgrade-standalone-package-validated'
            and receipt['unchangedRuntimeSources'] == receipt['nativeGameReusedWithoutCompilation']
            and (receipt['unchangedRuntimeSources'] or receipt.get('runtimeSourceDelta')),
            'A validated visual revision with verified native sources is required')
    project = release / 'Project/BreziTwin'
    files = expected_files(release, project, receipt)
    meta = {'schemaVersion': 1, 'activeDesign': receipt['activeDesign'], 'packageReceiptSha256': digest(receipt_path),
            'sourceMapSha256': files[MAP], 'files': files}
    archive.parent.mkdir(parents=True, exist_ok=True)
    require(not archive.exists(), 'Archive already exists: ' + str(archive))
    with tempfile.TemporaryDirectory(dir=archive.parent) as temp:
        prepared = Path(temp) / archive.name
        with ZipFile(prepared, 'w', compression=ZIP_DEFLATED, allowZip64=True) as target:
            for name in sorted(files):
                source = project / name
                require(not source.is_symlink() and source.resolve().is_relative_to(project), 'Unexpected external project link')
                info = ZipInfo('BreziTwin/' + name, (1980, 1, 1, 0, 0, 0))
                info.compress_type = ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                with source.open('rb') as fp, target.open(info, 'w', force_zip64=True) as output:
                    require(stream_digest(fp, output) == files[name], 'Source differs from receipt: ' + name)
            target.writestr(ZipInfo(MANIFEST, (1980, 1, 1, 0, 0, 0)), canonical(meta))
        os.link(prepared, archive)
    print(json.dumps({'filename': archive.name, 'bytes': archive.stat().st_size, 'sha256': digest(archive),
                      'inventorySha256': hashlib.sha256(canonical(files)).hexdigest(), 'fileCount': len(files),
                      'sourceMapSha256': files[MAP], 'packageReceiptSha256': meta['packageReceiptSha256']}, indent=2))


def restore(archive, destination):
    pin = read_json(POINTER)
    asset = pin['editableSource']
    archive = archive or ROOT / 'output/unreal/source-backups' / asset['filename']
    require(archive.is_file(), 'Missing selected editable source archive: ' + str(archive))
    require(archive.stat().st_size == asset['bytes'] and digest(archive) == asset['sha256'],
            'Archive size or SHA-256 differs from the committed release')
    destination = destination.resolve()
    require(not destination.exists(), 'Choose a new project directory: ' + str(destination))
    destination.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(archive) as zipped, tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
        manifest = json.loads(zipped.read(MANIFEST))
        files = manifest['files']
        require(manifest['schemaVersion'] == 1 and manifest['activeDesign'] == pin['activeDesign']
                and manifest['packageReceiptSha256'] == pin['packageReceiptSha256'], 'Wrong source release')
        require(len(files) == asset['fileCount'] and hashlib.sha256(canonical(files)).hexdigest() == asset['inventorySha256']
                and files[MAP] == manifest['sourceMapSha256'] == pin['sourceMapSha256'], 'Unexpected file inventory')
        require(sorted(zipped.namelist()) == sorted([MANIFEST] + ['BreziTwin/' + s for s in files]), 'Unexpected ZIP members')
        project = Path(tmp) / 'BreziTwin'
        for name, expected in files.items():
            rel = PurePosixPath(name)
            require(not rel.is_absolute() and '..' not in rel.parts and '\\' not in name and include(name), 'Unsafe project entry')
            out = project / rel
            out.parent.mkdir(parents=True, exist_ok=True)
            with zipped.open('BreziTwin/' + name) as fp, out.open('xb') as output:
                require(stream_digest(fp, output) == expected, 'Invalid file: ' + name)
        project.rename(destination)
    print(destination / DESCRIPTOR)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    create = sub.add_parser('pack')
    create.add_argument('release', type=Path)
    create.add_argument('archive', type=Path)
    unpack = sub.add_parser('restore')
    unpack.add_argument('--archive', type=Path)
    unpack.add_argument('--destination', type=Path, default=ROOT / 'output/unreal/restored-main/Project/BreziTwin')
    args = parser.parse_args()
    if args.command == 'pack':
        pack(args.release, args.archive)
    else:
        restore(args.archive, args.destination)
