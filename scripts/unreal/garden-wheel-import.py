"""Blend the private lawn and press two green wheel tracks into the installed gate garden."""
from datetime import datetime, timezone
from importlib import util
import json
import os
from pathlib import Path


HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_visual', HERE / 'visual-upgrade-import.py')
visual = util.module_from_spec(spec)
spec.loader.exec_module(visual)
require = visual.require
NAMESPACE = visual.NAMESPACE + '/GardenWheel'
STAGES = ('ground', 'join', 'apron', 'tracks')
DETAIL_TAGS = {'join': 'BreziWheelJoinTurf', 'apron': 'BreziWheelApronTurf'}


def installed_gate(clone):
    receipt_path = Path(clone['packageReceiptPath'])
    require(visual.sha(receipt_path) == clone['packageReceiptSha256'], 'Installed receipt changed')
    receipt = json.loads(receipt_path.read_bytes())
    path = Path(receipt['importReportPath'])
    require(visual.sha(path) == receipt['importReportSha256'], 'Installed source differs from receipt')
    garden = json.loads(path.read_bytes())
    checks = garden['stageVerification']
    require(garden['sourceMapSha256'] == receipt['sourceMapSha256'] == clone['sourceHashes']['Content'][visual.MAP_FILE]
            and garden['status'] == 'visual-upgrade-import-validated' and checks['cabinets']['pillars'] == 2
            and checks['grass-r2']['originalCompactRootsRemoved'] == 4579 and garden['activeDesign'] == 'C/B/B',
            'Expected the installed garden with the restored lawn')
    return garden


def check_stage(name, before, after, report):
    allowed = ('bindings', 'renderChanges')
    additions = report.get('addedActors', [])
    require(not report.get('removedActors') and not report.get('movedActors'), 'Unexpected existing actor replacement')
    require(not additions or name in DETAIL_TAGS, 'Unexpected actors added by ' + name)
    for path in additions:
        require(path not in before and DETAIL_TAGS[name] in after[path]['tags'], 'Unrecognized visual turf detail')
    for field in allowed:
        for change in report.get(field, []):
            path = change['actor']
            row = before[path]
            component, = [c for c in row['components'] if c['path'] == change['component']]
            if name == 'ground':
                require(row['label'].startswith('DOM_00001 · Parcela') or row['label'] == 'parcel_outer_raw_soil',
                        'Unrelated ground edit ' + row['label'])
            else:
                require('instanceCount' in component and 'NO_COLLISION' in component['collision'],
                        'An unrelated physical mesh would be affected: ' + row['label'])
                if name == 'tracks':
                    require('BreziGateGardenTurf' in row['tags'], 'Wheel tracks must affect the gate turf')
            if field == 'bindings':
                require(change['slot'] == 0 and change['after'].startswith(NAMESPACE + '/'),
                        'Unexpected lawn material slot or namespace')
            else:
                keys = set(change['before'])
                require(keys == set(change['after']), 'Render changes need corresponding before/after fields')
                if name == 'ground':
                    require(row['label'] == 'parcel_outer_raw_soil' and keys == {'mesh'}
                            and change['after']['mesh'].startswith(NAMESPACE + '/'),
                            'Only the visual parcel rim can be graded')
                elif name == 'join' and keys == {'renderFlags'}:
                    old = change['before']['renderFlags']
                    require('BreziGateGardenTurf' in row['tags'] and not old['affect_dynamic_indirect_lighting']
                            and change['after']['renderFlags'] == dict(old, affect_dynamic_indirect_lighting=True),
                            'Only match the existing managed lawn lighting')
                else:
                    require(keys <= {'instanceCount', 'orderedInstanceTransformsSha256'}
                            and 'orderedInstanceTransformsSha256' in keys, 'Unexpected turf component edit')
    expected = visual.expected_witness(before, [report])
    for delta in report.get('actorTagChanges', []):
        row = expected[delta['actor']]
        require(name == 'join' and 'BreziGateGardenTurf' in row['tags'] and row['tags'] == delta['before']
                and delta['after'] == sorted([*row['tags'], 'BreziLawnDetail']),
                'Unexpected change to native lawn quality policy')
        row['tags'] = delta['after']
    visual.verify_witness(expected, after, [report])


def main():
    import unreal as u
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    require(project == Path(u.Paths.project_dir()).resolve(), 'Open the isolated garden project')
    clone = json.loads((output / 'source-clone.json').read_bytes())
    donor = installed_gate(clone)
    content = project / 'Content'
    baseline = clone['sourceHashes']['Content']
    require(visual.inventory(content) == baseline, 'Project differs from installed gate snapshot')
    sources = sorted(HERE.glob('garden-wheel-*.py'))
    modules = {name: visual.module('garden-wheel-' + name + '.py') for name in STAGES}
    hashes = {p.name: visual.sha(p) for p in sources}
    report = dict(status='pending', nativeProcessId=os.getpid(), activeDesign='C/B/B', streetAndRightSetbackMm=3000,
                  baselineContentHashes=baseline, passes=[], stageVerification={}, pipelineFiles=hashes,
                  greenhouseCenterCm=donor['greenhouseCenterCm'], greenhouseYawDegrees=donor['greenhouseYawDegrees'])
    try:
        levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
        actors = u.get_editor_subsystem(u.EditorActorSubsystem)
        require(levels.load_level(visual.MAP), 'Cannot open gate map')
        previous = visual.witness(u, actors)
        report['actorCountBefore'] = len(previous)
        for name, module in modules.items():
            u.log('DOM private lawn: ' + name)
            stage = module.apply(u, actors, output, NAMESPACE)
            report['passes'].append(stage)
            updated = visual.witness(u, actors)
            check_stage(name, previous, updated, stage)
            previous = updated
        require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True)
                and levels.save_current_level(), 'Could not save grade and turf in the current map')
        require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
                'Could not reopen saved map')
        actual = visual.witness(u, actors)
        diffs = [p for p in previous.keys() | actual.keys() if previous.get(p) != actual.get(p)]
        if diffs:
            visual.save(output / 'native-reload-difference.json', {p: [previous.get(p), actual.get(p)] for p in diffs})
            raise ValueError('Scene changed on reload: ' + str(diffs[:6]))
        for (name, module), stage in zip(modules.items(), report['passes']):
            report['stageVerification'][name] = module.verify(u, actors, stage)
        final = visual.inventory(content)
        changed = sorted(p for p in baseline if final.get(p) != baseline[p])
        added = sorted(final.keys() - baseline.keys())
        require(changed == [visual.MAP_FILE] and added and all(p.startswith('Brezi/VisualUpgrade/GardenWheel/') for p in added),
                'Unexpected content change: ' + str(changed))
        require(all(visual.sha(HERE / p) == digest for p, digest in hashes.items()), 'Authoring source changed during import')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True, protectedGeometryCollisionAndPlacementPreserved=True,
                      actorCountAfter=len(actual), changedAssets=changed + added, finalContentHashes=final,
                      sourceMapSha256=final[visual.MAP_FILE])
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        visual.save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
