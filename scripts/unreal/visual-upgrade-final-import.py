"""House visual revision with surface detail, softened edges and shaped bedding.

The original three-pass importer remains a pinned R1 evidence source. Shared
scene witnesses and audit logic are reused; all five pass files are hashed.
"""
import importlib.util
import json
import os
from pathlib import Path
import shutil
from datetime import datetime, timezone

SCRIPT_DIR = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('visual_upgrade_base', SCRIPT_DIR / 'visual-upgrade-import.py')
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
PASSES = ('visual-upgrade-interior.py', 'visual-upgrade-exterior.py',
          'visual-upgrade-geometry.py', 'visual-upgrade-textiles.py', 'visual-upgrade-solar.py')


def main():
    import unreal as u
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    base.require(Path(u.Paths.project_dir()).resolve() == project, 'Wrong isolated native project')
    clone = json.loads((output / 'source-clone.json').read_text())
    content = project / 'Content'
    donor_content = Path(clone['sourceProject']) / 'Content'
    baseline = base.inventory(content)
    base.require(baseline == base.inventory(donor_content), 'Fresh content clone required')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    base.require(levels.load_level(base.MAP), 'Cannot load current Dom map')
    original = base.witness(u, actors)
    base.audit(u, actors, output, original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        base.require(base.inventory(content) == baseline, 'Audit mutated assets')
        u.log('BREZI_VISUAL_AUDIT_COMPLETE')
        return
    base.require(not (output / 'visual-import-report.json').exists(), 'Use a fresh import output')
    checkpoint = output / 'visual-checkpoint'
    checkpoint.mkdir(exist_ok=False)
    shutil.copy2(content / base.MAP_FILE, checkpoint / 'Brezi.umap')
    report = {'schemaVersion': 1, 'status': 'pending', 'nativeProcessId': os.getpid(),
              'project': str(project), 'activeDesign': 'C/B/B', 'streetAndRightSetbackMm': 3000,
              'baselineContentHashes': baseline, 'passes': [], 'visualQualityAccepted': False}
    files = ('visual-upgrade-final-import.py', 'visual-upgrade-import.py') + PASSES
    report['pipelineFiles'] = {str(SCRIPT_DIR / name): base.sha(SCRIPT_DIR / name) for name in files}
    try:
        for filename in PASSES:
            report['passes'].append(base.module(filename).apply(u, actors, output, base.NAMESPACE))
        expected = base.expected_witness(original, report['passes'])
        before_save = base.witness(u, actors)
        base.verify_witness(expected, before_save, report['passes'])
        base.require(u.EditorAssetLibrary.save_directory(base.NAMESPACE, only_if_is_dirty=True, recursive=True),
                     'Cannot save visual assets')
        base.require(levels.save_current_level(), 'Cannot save visual map')
        base.require(u.EditorLoadingAndSavingUtils.new_blank_map(False), 'Cannot unload visual map')
        base.require(levels.load_level(base.MAP), 'Cannot reload visual map')
        reloaded = base.witness(u, actors)
        base.verify_witness(expected, reloaded, report['passes'])
        base.require(before_save == reloaded, 'Visual additions changed during save/reload')
        for filename, changes in zip(PASSES, report['passes']):
            stage = base.module(filename)
            if hasattr(stage, 'verify'):
                stage.verify(u, actors, changes)
        after = base.inventory(content)
        base.require(baseline.keys() <= after.keys(), 'Original asset removed')
        changed = [name for name in baseline if baseline[name] != after[name]]
        added = list(after.keys() - baseline.keys())
        base.require(changed == [base.MAP_FILE], 'Unexpected original asset delta: ' + str(changed))
        base.require(all(p.startswith('Brezi/VisualUpgrade/') and Path(p).suffix in ('.uasset', '.uexp', '.ubulk')
                         for p in added), 'Asset outside visual namespace')
        base.require(base.inventory(donor_content) == baseline, 'Protected donor Content changed')
        base.require(all(base.sha(path) == value for path, value in report['pipelineFiles'].items()),
                     'Authoring source changed during native import')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True,
                      protectedGeometryCollisionAndPlacementPreserved=True,
                      actorCountBefore=len(original), actorCountAfter=len(reloaded),
                      changedAssets=changed + sorted(added), finalContentHashes=after,
                      sourceMapSha256=base.sha(content / base.MAP_FILE), addedAssets=len(added))
        base.save(output / 'visual-final-witness.json', reloaded)
        u.log('BREZI_VISUAL_IMPORT_VALIDATED')
    except Exception as error:
        report.update(status='failed', error=str(error), failedContentHashes=base.inventory(content))
        raise
    finally:
        report['completedAt'] = datetime.now(timezone.utc).isoformat()
        report['generatedAt'] = report['completedAt']
        base.save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
