"""Install the kitchen greenhouse in an isolated clone of the existing garden."""
from datetime import datetime, timezone
import importlib.util
import json
import os
from pathlib import Path
import sys


HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('brezi_visual', HERE / 'visual-upgrade-import.py')
visual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(visual)
layout = visual.module('garden-greenhouse-layout.py')
sys.modules['greenhouse_layout'] = layout

STAGES = ('site', 'beds', 'crops', 'shell')
NAMESPACE = visual.NAMESPACE + '/GardenGreenhouse'
DATA = 'Data/viewpoints.json'


def check_scene(original, actual, passes):
    site = passes[0]
    walls = set(site['collisionActors'])
    visual.require(set(site['walls']) == {'West', 'East', 'Rear', 'FrontLeft', 'FrontRight'}
                   and set(site['fixtures']) == {'OpenDoor', 'WestBed', 'EastBed'}
                   and walls == set(site['walls'].values()) | set(site['fixtures'].values())
                   and len(walls) == 8 and walls <= set(site['addedActors']) and not walls.intersection(original),
                   'Expected native contact on greenhouse walls, open door and planting beds')
    for part, change in zip(STAGES, passes):
        visual.require(not change.get('renderChanges'), 'Unexpected existing component change in ' + part)
        for bind in change.get('bindings', []):
            visual.require(part == 'site' and original[bind['actor']]['label'].startswith('EX_lawn_photo_')
                           and bind['before'].split('.')[0] == '/Game/Brezi/VisualUpgrade/ExteriorPhoto/GardenGround/M_blade_M_lawn_photographic_blade'
                           and bind['after'].startswith(NAMESPACE + '/'), 'Unexpected existing material change')
    for path in walls:
        actor = actual[path]
        prims = [c for c in actor['components'] if 'collision' in c]
        visual.require(len(prims) == 1 and 'BreziVisualUpgrade20261008' in actor['tags'],
                       'Invalid greenhouse collider ' + path)
        c = prims[0]
        visual.require((actor['hidden'] or c['hiddenInGame'] or not c['visible'])
                       and 'QUERY_ONLY' in c['collision'] and 'BLOCK' in c['pawnResponse']
                       and not c['navigation'], 'Invalid greenhouse walking boundary ' + path)
    render_actors = {path: row for path, row in actual.items() if path not in walls}
    render_passes = [dict(change, addedActors=[p for p in change['addedActors'] if p not in walls]) for change in passes]
    visual.verify_witness(visual.expected_witness(original, passes), render_actors, render_passes)


def main():
    import unreal as u
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    visual.require(project == Path(u.Paths.project_dir()).resolve(), 'Expected the installed house clone')
    clone = json.loads((output / 'source-clone.json').read_text())
    baseline = clone['sourceHashes']['Content']
    content = project / 'Content'
    visual.require(visual.inventory(content) == baseline, 'Candidate project differs from its original snapshot')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    visual.require(levels.load_level(visual.MAP), 'Could not load the installed house')
    original = visual.witness(u, actors)
    source_paths = sorted(HERE.glob('garden-greenhouse-*.py')) + [HERE / 'garden-greenhouse-view.json']
    sources = {f.name: visual.sha(f) for f in source_paths}
    report = dict(pipelineFiles=sources, nativeProcessId=os.getpid(), activeDesign='C/B/B',
                  streetAndRightSetbackMm=3000, baselineContentHashes=baseline, passes=[], stageVerification=[],
                  greenhouseCenterCm=list(layout.CENTER_CM), greenhouseYawDegrees=layout.YAW_DEG, status='pending')
    try:
        stages = [visual.module('garden-greenhouse-' + name + '.py') for name in STAGES]
        for name, stage in zip(STAGES, stages):
            u.log('Garden greenhouse: ' + name)
            change = stage.apply(u, actors, output, NAMESPACE)
            report['passes'].append(change)
        updated = visual.witness(u, actors)
        check_scene(original, updated, report['passes'])
        visual.require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
                       'Could not save greenhouse assets')
        visual.require(levels.save_current_level(), 'Could not save the greenhouse in the house world')
        visual.require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
                       'Could not reopen saved world')
        reloaded = visual.witness(u, actors)
        differing = {}
        if updated != reloaded:
            differing = {path: {'beforeReload': updated.get(path), 'afterReload': reloaded.get(path)}
                         for path in updated.keys() | reloaded.keys() if updated.get(path) != reloaded.get(path)}
            visual.save(output / 'native-reload-difference.json', differing)
            u.log_warning('Reload differences: ' + str([r['afterReload']['label'] for r in differing.values() if r['afterReload']][:30]))

        for stage, change in zip(stages, report['passes']):
            report['stageVerification'].append(stage.verify(u, actors, change))
        visual.require(not differing, 'Reload changed saved scene: see native-reload-difference.json')
        check_scene(original, reloaded, report['passes'])
        view = visual.module('garden-greenhouse-view.py')
        report['greenhouseViewpoint'] = view.apply(project, Path(clone['sourceProject']))
        final = visual.inventory(content)
        changed = {n for n in baseline if baseline[n] != final.get(n)}
        added = sorted(final.keys() - baseline.keys())
        visual.require(changed == {visual.MAP_FILE, DATA} and added and
                       all(n.startswith('Brezi/VisualUpgrade/GardenGreenhouse/') for n in added),
                       'Unexpected changes in project content: ' + str(changed))
        visual.require(sources == {f.name: visual.sha(f) for f in source_paths}, 'Authoring sources changed during import')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True,
                      protectedGeometryCollisionAndPlacementPreserved=True, finalContentHashes=final,
                      changedAssets=sorted(changed) + added, sourceMapSha256=final[visual.MAP_FILE],
                      actorCountBefore=len(original), actorCountAfter=len(reloaded))
    except Exception as err:
        report.update(status='failed', error=str(err))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        visual.save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
