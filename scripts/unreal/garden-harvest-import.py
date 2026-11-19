"""Align and sink the installed glasshouse, plant the productive beds and replace the shared fence."""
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

NAMESPACE = visual.NAMESPACE + '/GardenHarvest'
OLD = visual.NAMESPACE + '/GardenGreenhouse/'
SOURCE_TURF = visual.NAMESPACE + '/ExteriorPhoto/GardenGround/M_blade_M_lawn_photographic_blade'
STAGES = ('site', 'beds', 'crops', 'shell', 'hedge')
OLD_TAGS = ({'BreziGardenGreenhouseWall', 'BreziGardenGreenhouseFixture'},
            {'BreziKitchenGardenBeds'}, {'BreziKitchenGardenCrops'}, {'BreziKitchenGardenGlasshouse'})


def require(ok, message):
    visual.require(ok, message)


def stage_module(name):
    return visual.module('garden-greenhouse-' + name + '.py')


def installed_garden_report(clone):
    receipt_file = Path(clone['packageReceiptPath'])
    require(visual.sha(receipt_file) == clone['packageReceiptSha256'], 'Installed package receipt changed')
    receipt = json.loads(receipt_file.read_bytes())
    source = Path(receipt['importReportPath'])
    require(visual.sha(source) == receipt['importReportSha256'], 'Installed garden report changed')
    report = json.loads(source.read_bytes())
    require(report['status'] == 'visual-upgrade-import-validated'
            and report['sourceMapSha256'] == clone['sourceHashes']['Content'][visual.MAP_FILE]
            and report['sourceMapSha256'] == receipt['sourceMapSha256']
            and len(report['passes']) == len(OLD_TAGS), 'Expected the installed four-stage garden')
    return report


def retire_garden(u, actors, original, old):
    live = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    retired = []
    restores = []
    for change, allowed_tags in zip(old['passes'], OLD_TAGS):
        for path in change['addedActors']:
            row = original[path]
            require('BreziVisualUpgrade20261008' in row['tags'] and allowed_tags.intersection(row['tags']),
                    'Actor is outside the installed greenhouse: ' + path)
            require(path not in retired and actors.destroy_actor(live[path]), 'Could not retire ' + path)
            retired.append(path)
    require(len(retired) == old['actorCountAfter'] - old['actorCountBefore'], 'Incomplete greenhouse actor census')
    for b in old['passes'][0]['bindings']:
        actor = live[b['actor']]
        require(actor.get_actor_label().startswith('EX_lawn_photo_') and b['slot'] == 0
                and b['after'].startswith(OLD + 'Site/') and b['before'].split('.')[0] == SOURCE_TURF,
                'Unknown original turf treatment')
        comp = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(comp.get_path_name() == b['component'] and comp.get_material(0).get_path_name() == b['after'],
                'Installed turf material no longer matches its receipt')
        source = u.EditorAssetLibrary.load_asset(b['before'])
        require(source, 'Original lawn finish is missing')
        actor.modify()
        comp.modify()
        comp.set_material(0, source)
        restores.append(dict(actor=b['actor'], component=b['component'], slot=0, before=b['after'], after=b['before']))
    expected = visual.expected_witness({p: r for p, r in original.items() if p not in retired}, [{'bindings': restores}])
    normalized = visual.witness(u, actors)
    require(normalized == expected, 'Restoring the lawn or removing the previous greenhouse changed protected actors')
    return normalized, dict(retiredActors=retired, restoredTurf=restores)


def source_ids(row):
    return {tag.removeprefix('BreziSourceObjectId=') for tag in row['tags']
            if tag.startswith(('DOM_', 'BreziSourceObjectId=DOM_'))}


def check_scene(original, actual, passes):
    site, beds, crops, shell, hedge = passes
    require(set(site['walls']) == {'West', 'East', 'Rear', 'FrontLeft', 'FrontRight'}
            and set(site['fixtures']) == {'OpenDoor', 'WestBed', 'EastBed', 'WestStairCheek', 'EastStairCheek'}
            and set(site['supports']) == {'TopLanding', 'UpperTread', 'MiddleTread', 'Aisle'},
            'Unexpected sunken greenhouse collision layout')
    colliders = set(site['walls'].values()) | set(site['fixtures'].values()) | set(site['supports'].values())
    require(len(colliders) == 14 and colliders == set(site['collisionActors']) == set(site['addedActors'])
            and set(site['supportActors']) == set(site['supports'].values()) and not colliders.intersection(original),
            'New walking components must belong only to the sunken greenhouse')
    fence_ids = {'DOM_01830', 'DOM_01832', 'DOM_01833', 'DOM_01834'}
    for name, change in zip(STAGES, passes):
        for b in change.get('bindings', []):
            row = original[b['actor']]
            turf = name == 'site' and row['label'].startswith('EX_lawn_photo_') and b['before'].split('.')[0] == SOURCE_TURF
            fence = name == 'hedge' and source_ids(row).intersection(fence_ids)
            require((turf or fence) and b['after'].startswith(NAMESPACE + '/'), 'Unexpected existing material change: ' + row['label'])
        for change_row in change.get('renderChanges', []):
            row = original[change_row['actor']]
            allowed_ids = {'DOM_00001'} if name == 'site' else fence_ids if name == 'hedge' else set()
            require(source_ids(row).intersection(allowed_ids) and set(change_row['after']) == {'mesh'}
                    and change_row['after']['mesh'].startswith(NAMESPACE + '/'),
                    'Unexpected source mesh change on ' + row['label'] + ': ' + str(change_row['after']))
    for path in colliders:
        actor = actual[path]
        prims = [c for c in actor['components'] if 'collision' in c]
        require('BreziVisualUpgrade20261008' in actor['tags'] and len(prims) == 1, 'Unexpected support/collider actor ' + path)
        c = prims[0]
        require('QUERY_ONLY' in c['collision'] and 'BLOCK' in c['pawnResponse'] and not c['navigation'],
                'Invalid greenhouse support or barrier on ' + path)
    render_actors = {path: row for path, row in actual.items() if path not in colliders}
    render_passes = [dict(change, addedActors=[p for p in change['addedActors'] if p not in colliders]) for change in passes]
    visual.verify_witness(visual.expected_witness(original, passes), render_actors, render_passes)


def main():
    import unreal as u
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    require(project == Path(u.Paths.project_dir()).resolve(), 'Open the installed garden clone')
    clone = json.loads((output / 'source-clone.json').read_bytes())
    baseline = clone['sourceHashes']['Content']
    content = project / 'Content'
    require(visual.inventory(content) == baseline, 'The candidate differs from its initial snapshot')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    require(levels.load_level(visual.MAP), 'Cannot open the installed house map')
    original = visual.witness(u, actors)
    sources = [Path(__file__).resolve(), *HERE.glob('garden-greenhouse-*.py'),
               *(p for p in (HERE / 'garden-greenhouse-hedge-assets').glob('*') if p.is_file())]
    source_hashes = {str(p.relative_to(HERE)): visual.sha(p) for p in sources}
    report = dict(pipelineFiles=source_hashes, nativeProcessId=os.getpid(), activeDesign='C/B/B',
                  streetAndRightSetbackMm=3000, baselineContentHashes=baseline, passes=[], stageVerification=[],
                  greenhouseCenterCm=list(layout.CENTER_CM), greenhouseYawDegrees=layout.YAW_DEG, status='pending')
    try:
        normalized, report['previousGreenhouse'] = retire_garden(u, actors, original, installed_garden_report(clone))
        stages = [stage_module(name) for name in STAGES]
        for name, stage in zip(STAGES, stages):
            u.log('Garden harvest stage: ' + name)
            change = stage.apply(u, actors, output, NAMESPACE)
            report['passes'].append(change)
        updated = visual.witness(u, actors)
        check_scene(normalized, updated, report['passes'])
        require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True)
                and levels.save_current_level(), 'Could not save garden scene and assets')
        require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
                'Could not reopen the saved garden')
        reloaded = visual.witness(u, actors)
        if updated != reloaded:
            diffs = {p: {'before': updated.get(p), 'after': reloaded.get(p)}
                     for p in updated.keys() | reloaded.keys() if updated.get(p) != reloaded.get(p)}
            visual.save(output / 'native-reload-difference.json', diffs)
            raise RuntimeError('Saved scene changed on reload: ' + str(list(diffs)[:6]))
        check_scene(normalized, reloaded, report['passes'])
        for stage, change in zip(stages, report['passes']):
            report['stageVerification'].append(stage.verify(u, actors, change))
        final = visual.inventory(content)
        changed = sorted(p for p in baseline if baseline[p] != final.get(p))
        added = sorted(final.keys() - baseline.keys())
        require(changed == [visual.MAP_FILE] and added and all(n.startswith('Brezi/VisualUpgrade/GardenHarvest/') for n in added),
                'Unexpected content change: ' + str(changed))
        require(all(visual.sha(p) == source_hashes[str(p.relative_to(HERE))] for p in sources),
                'Source files changed during native authoring')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True, protectedGeometryCollisionAndPlacementPreserved=True,
                      finalContentHashes=final, changedAssets=changed+added, sourceMapSha256=final[visual.MAP_FILE],
                      actorCountBefore=len(original), actorCountAfter=len(reloaded))
    except Exception as err:
        report.update(status='failed', error=str(err))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        visual.save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
