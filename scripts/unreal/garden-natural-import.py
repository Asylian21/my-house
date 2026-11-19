"""Author the living hedge and lawn on the installed corner-garden map."""
from datetime import datetime, timezone
import importlib.util
import json
import os
from pathlib import Path
import sys


HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('dom_visual', HERE / 'visual-upgrade-import.py')
visual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(visual)
require = visual.require
NAMESPACE = visual.NAMESPACE + '/GardenNatural'
STAGES = ('hedge', 'needles', 'ground', 'grass')


def installed_garden(clone):
    receipt_file = Path(clone['packageReceiptPath'])
    require(visual.sha(receipt_file) == clone['packageReceiptSha256'], 'Installed receipt differs')
    receipt = json.loads(receipt_file.read_bytes())
    path = Path(receipt['importReportPath'])
    require(visual.sha(path) == receipt['importReportSha256'], 'Installed garden authoring differs')
    garden = json.loads(path.read_bytes())
    require(garden['sourceMapSha256'] == receipt['sourceMapSha256'] == clone['sourceHashes']['Content'][visual.MAP_FILE]
            and garden['status'] == 'visual-upgrade-import-validated', 'Unexpected starting map')
    hedge = garden['passes'][4]
    require(sum(p['count'] for p in hedge['west'].values()) == 34
            and sum(p['count'] for p in hedge['groups'].values()) == 53, 'Expected both planted hedge arms')
    return garden


def affected_scene(original, actual, stages, garden):
    hedge, needles, ground, grass = stages
    hedge_paths = set(garden['passes'][4]['west']) | set(garden['passes'][4]['groups'])
    lawn_patches = {path for path, row in original.items() if row['label'].startswith('EX_lawn_photo_')}
    semantic_label = visual.module('exterior-photo-ground.py').semantic_label
    ground_paths = {path for path, row in original.items()
                    if semantic_label(row['label']).startswith('DOM_00001 · Parcela')
                    or semantic_label(row['label']) == 'parcel_outer_raw_soil'}
    require(len(hedge_paths) == 6 and len(ground_paths) == 2 and len(lawn_patches) == 40, 'Expected private garden surfaces')
    for stage, allowed in zip(stages, (hedge_paths, hedge_paths, ground_paths, lawn_patches)):
        for change in stage.get('bindings', []):
            require(change['actor'] in allowed and change['slot'] == 0 and change['after'].startswith(NAMESPACE + '/'),
                    'Unexpected material change ' + str(change))
        for change in stage.get('renderChanges', []):
            require(change['actor'] in allowed and set(change['before']) == set(change['after'])
                    and set(change['after']) <= {'mesh', 'instanceCount', 'orderedInstanceTransformsSha256'},
                    'Unexpected render change ' + str(change))
        require(not stage.get('removedActors'), 'Unexpected removal in the planted garden')
    require(not any(stage.get('addedActors') for stage in (hedge, needles, ground)),
            'Only groundcover can introduce actors')
    require(set(grass['groups']) == lawn_patches and set(grass['addedActors']) == set(grass['basal']),
            'Declared grass groups differ from the existing lawn or its low detail layer')
    for path in grass['addedActors']:
        require('BreziNaturalTurf' in actual[path]['tags'], 'Unrecognized turf detail')
    require({b['actor'] for b in needles['bindings']} == hedge_paths and
            {b['actor'] for b in ground['bindings']} == ground_paths, 'A hedge arm or lawn surface was missed')

    expected = visual.expected_witness(original, stages)
    for path in hedge_paths:
        component, = [c for c in expected[path]['components'] if 'instanceCount' in c]
        after, = [c for c in actual[path]['components'] if c['path'] == component['path']]
        require(after['instanceCount'] == component['instanceCount'], 'Hedge plant count changed')
        # The hedge stage verifies individual rooted positions and growth transforms
        # after reloading. The standard scene witness records their combined digest.
        component['orderedInstanceTransformsSha256'] = after['orderedInstanceTransformsSha256']
    visual.verify_witness(expected, actual, stages)


def main():
    import unreal as u
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    require(project == Path(u.Paths.project_dir()).resolve(), 'Expected isolated garden project')
    clone = json.loads((output / 'source-clone.json').read_bytes())
    garden = installed_garden(clone)
    content = project / 'Content'
    baseline = clone['sourceHashes']['Content']
    require(visual.inventory(content) == baseline, 'Candidate differs from starting snapshot')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not open the current garden')
    layout = visual.module('garden-corner-layout.py')
    sys.modules['garden_corner_layout'] = layout
    require(list(layout.CENTER_CM) == garden['greenhouseCenterCm'] and layout.YAW_DEG == garden['greenhouseYawDegrees'],
            'Door and rooted planting must use the installed greenhouse frame')
    original = visual.witness(u, actors)
    modules = [visual.module('garden-natural-' + name + '.py') for name in STAGES]
    sources = [*HERE.glob('garden-natural-*.py'), HERE / 'garden-corner-layout.py']
    for folder in HERE.glob('garden-natural-*-assets'):
        sources.extend(p for p in folder.rglob('*') if p.is_file())
    hashes = {str(p.relative_to(HERE)): visual.sha(p) for p in sorted(sources)}
    report = dict(status='pending', nativeProcessId=os.getpid(), activeDesign='C/B/B', streetAndRightSetbackMm=3000,
                  baselineContentHashes=baseline, pipelineFiles=hashes, passes=[], stageVerification={},
                  greenhouseCenterCm=list(layout.CENTER_CM), greenhouseYawDegrees=layout.YAW_DEG)
    try:
        for name, module in zip(STAGES, modules):
            u.log('DOM garden natural: ' + name)
            report['passes'].append(module.apply(u, actors, output, NAMESPACE))
        updated = visual.witness(u, actors)
        affected_scene(original, updated, report['passes'], garden)
        require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True)
                and levels.save_current_level(), 'Could not save the garden')
        require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
                'Could not reload the saved garden')
        reloaded = visual.witness(u, actors)
        differences = [p for p in updated.keys() | reloaded.keys() if updated.get(p) != reloaded.get(p)]
        require(not differences, 'Native scene changed on reload: ' + str(differences[:8]))
        for name, module, stage in zip(STAGES, modules, report['passes']):
            report['stageVerification'][name] = module.verify(u, actors, stage)
        final = visual.inventory(content)
        changed = sorted(p for p in baseline if final.get(p) != baseline[p])
        added = sorted(final.keys() - baseline.keys())
        require(changed == [visual.MAP_FILE] and added and all(p.startswith('Brezi/VisualUpgrade/GardenNatural/')
                for p in added), 'Unrelated or missing visual content change: ' + str(changed))
        require(all(visual.sha(HERE / path) == digest for path, digest in hashes.items()),
                'Authoring changed during the import')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True, protectedGeometryCollisionAndPlacementPreserved=True,
                      actorCountBefore=len(original), actorCountAfter=len(reloaded), changedAssets=changed + added,
                      finalContentHashes=final, sourceMapSha256=final[visual.MAP_FILE])
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        visual.save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
