"""Move the installed sunken greenhouse into the field corner and extend the living boundary."""
from copy import deepcopy
from datetime import datetime, timezone
import importlib.util
import json
from math import dist, remainder
import os
from pathlib import Path
import sys


HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('brezi_visual', HERE / 'visual-upgrade-import.py')
visual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(visual)
require = visual.require
NAMESPACE = visual.NAMESPACE + '/GardenCorner'
MAP = visual.MAP_FILE
VIEW = 'Data/viewpoints.json'


def donor_report(clone):
    receipt_path = Path(clone['packageReceiptPath'])
    require(visual.sha(receipt_path) == clone['packageReceiptSha256'], 'Installed package receipt changed')
    receipt = json.loads(receipt_path.read_bytes())
    source = Path(receipt['importReportPath'])
    require(visual.sha(source) == receipt['importReportSha256'], 'Installed authoring receipt changed')
    donor = json.loads(source.read_bytes())
    require(donor['status'] == 'visual-upgrade-import-validated' and len(donor['passes']) == 5
            and donor['sourceMapSha256'] == receipt['sourceMapSha256'] == clone['sourceHashes']['Content'][MAP]
            and donor['stageVerification'][4]['conifers'] == 34, 'Expected the installed garden and living west boundary')
    return donor


def visible_assembly(u, actors, donor, layout):
    """All authored surfaces and props keep their local position, angle and scale."""
    beds, crops, shell = deepcopy(donor['passes'][1:4])
    source_layout = visual.module('garden-greenhouse-layout.py')
    require(list(source_layout.CENTER_CM) == donor['greenhouseCenterCm']
            and source_layout.YAW_DEG == donor['greenhouseYawDegrees'], 'Source greenhouse frame changed')
    yaw_delta = layout.YAW_DEG - source_layout.YAW_DEG
    require(abs(abs(remainder(yaw_delta, 360.)) - 180.) < 1e-7, 'Entrance must face the opposite direction')
    known = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    props = {p['actor']: p for p in beds['placements']}
    paths = [p for stage in (beds, crops, shell) for p in stage['addedActors']]
    require(len(paths) == len(set(paths)) == 35, 'Unexpected donor greenhouse assembly')
    moved = {}
    transform = visual.module('performance-optimize.py').transform
    for path in paths:
        actor = known[path]
        before = transform(actor.get_actor_transform())
        old_yaw = actor.get_actor_rotation().yaw
        local = props[path]['local'] if path in props else (0., 0., 0.)
        original_yaw = props[path]['yaw'] if path in props else source_layout.YAW_DEG
        require(dist(before[0], source_layout.world_point(*local)) < .035 and
                abs(remainder(old_yaw-original_yaw, 360.)) < .01, 'Unexpected source placement: '+path)
        target = layout.world_point(*local)
        yaw = original_yaw + yaw_delta
        actor.modify()
        ok = actor.set_actor_location_and_rotation(u.Vector(*target), u.Rotator(roll=0., pitch=0., yaw=yaw), False, True)
        after = transform(actor.get_actor_transform())
        require(ok and dist(after[0], target) < .025 and before[2] == after[2]
                and abs(remainder(actor.get_actor_rotation().yaw-yaw, 360.)) < .01,
                'Could not reposition '+actor.get_actor_label())
        moved[path] = {'before': before, 'after': after}
        if path in props:
            props[path].update(origin=list(target), yaw=yaw)
    shell.update(origin=list(layout.CENTER_CM), yaw=layout.YAW_DEG)
    return dict(movedActors=moved, beds=beds, crops=crops, shell=shell)


def check_scene(original, actual, donor, changes):
    site, assembly, finishes, trees, hedge = changes
    visible_paths = set().union(*(p['addedActors'] for p in donor['passes'][1:4]))
    require(set(assembly['movedActors']) == visible_paths
            and set(site['movedActors']) == set(donor['passes'][0]['collisionActors']),
            'Unexpected movement outside the physical and visible greenhouse')
    props = {p['actor'] for p in assembly['beds']['placements']}
    require(all(b['actor'] in props and b['slot'] == 0 and b['after'].startswith(NAMESPACE + '/')
                for b in finishes['bindings']), 'Unrelated garden component material change')
    require(len(trees['removedActors']) == 2 and all(
        original[path]['label'] in ('Photo garden | specimen', 'Photo garden | orchard') for path in trees['removedActors']),
        'Only the two isolated garden trees may be removed in the tree pass')
    require({original[path]['label'] for path in hedge.get('removedActors', [])}
            == {'Photo garden | shrub', 'Photo garden | shoot'},
            'Unexpected field-edge planting removal')
    for change in site['renderChanges'] + hedge.get('renderChanges', []):
        row = original[change['actor']]
        require(any(row['label'].startswith(key + ' · ') for key in ('DOM_00001', 'DOM_01836'))
                and set(change['before']) == set(change['after']) == {'mesh'}
                and change['after']['mesh'].startswith(NAMESPACE + '/'), 'Unexpected existing mesh replacement')
    for b in site['bindings']:
        require(original[b['actor']]['label'].startswith('EX_lawn_photo_') and b['slot'] == 0,
                'Unexpected source lawn component')
    # Only the named stages may declare additions/removals or change existing components.
    require(not any(stage.get('removedActors') for stage in (site, assembly, finishes)) and
            not any(stage.get('addedActors') for stage in (site, assembly, finishes, trees)),
            'Unexpected greenhouse or tree actor count change')
    removed = [path for stage in (trees, hedge) for path in stage.get('removedActors', [])]
    require(len(set(removed)) == len(removed) and all(path in original for path in removed), 'Invalid removal witness')
    base = {path: row for path, row in original.items() if path not in removed}
    hedge_bindings = hedge.get('bindings', [])
    linked_soil = [b for b in hedge_bindings if not b['after'].startswith(visual.NAMESPACE + '/')]
    expected = visual.expected_witness(base, [site, finishes, trees,
        dict(hedge, bindings=[b for b in hedge_bindings if b not in linked_soil])])
    for b in linked_soil:
        row = expected[b['actor']]
        require(row['label'].startswith('DOM_01836 · ') and b['slot'] == 0 and
                b['after'] == '/Game/Brezi/Exterior20260926/Materials/M_context_garden_soil.M_context_garden_soil',
                'Unexpected material outside the garden namespace')
        component, = [c for c in row['components'] if c['path'] == b['component']]
        require(component['materials'][0] == b['before'], 'Original field-edge material changed')
        component['materials'][0] = b['after']
    for stage in (site, assembly):
        for path, record in stage['movedActors'].items():
            row = expected[path]
            require(row['transform'] == record['before'] and len(row['components']) == 1 and
                    row['components'][0]['transform'] == record['before'], 'Unexpected attached component on '+path)
            row['transform'] = row['components'][0]['transform'] = record['after']
    visual.verify_witness(expected, actual, [site, finishes, trees, hedge])


def main():
    import unreal as u
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    require(project == Path(u.Paths.project_dir()).resolve(), 'Open the cloned corner project')
    clone = json.loads((output / 'source-clone.json').read_bytes())
    donor = donor_report(clone)
    content = project / 'Content'
    baseline = clone['sourceHashes']['Content']
    require(visual.inventory(content) == baseline, 'Candidate differs from its initial snapshot')
    layout = visual.module('garden-corner-layout.py')
    sys.modules['garden_corner_layout'] = layout
    modules = {name: visual.module('garden-corner-'+name+'.py') for name in ('site', 'finishes', 'trees', 'hedge', 'view')}
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    require(levels.load_level(visual.MAP), 'Cannot open the installed house map')
    original = visual.witness(u, actors)
    sources = sorted([*HERE.glob('garden-corner-*.py'), *HERE.glob('garden-corner-*.json'),
                      *HERE.glob('garden-greenhouse-*.py')])
    hashes = {p.name: visual.sha(p) for p in sources}
    report = dict(pipelineFiles=hashes, nativeProcessId=os.getpid(), activeDesign='C/B/B', streetAndRightSetbackMm=3000,
                  baselineContentHashes=baseline, passes=[], stageVerification=[], greenhouseCenterCm=list(layout.CENTER_CM),
                  greenhouseYawDegrees=layout.YAW_DEG, status='pending')
    try:
        stages = report['passes']
        site = modules['site'].apply(u, actors, output, NAMESPACE, donor['passes'][0])
        stages.append(site)
        assembly = visible_assembly(u, actors, donor, layout)
        stages.append(assembly)
        finishes = modules['finishes'].apply(u, actors, output, NAMESPACE, donor)
        stages.append(finishes)
        hedge = modules['hedge'].apply(u, actors, output, NAMESPACE)
        trees = modules['trees'].apply(u, actors, output, NAMESPACE)
        stages.extend([trees, hedge])
        report['cornerViewpoint'] = modules['view'].apply(project, Path(clone['sourceProject']))
        updated = visual.witness(u, actors)
        check_scene(original, updated, donor, stages)
        require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True) and levels.save_current_level(),
                'Could not save the relocated garden')
        require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP), 'Could not reload the corner garden')
        reloaded = visual.witness(u, actors)
        if updated != reloaded:
            diffs = {p: {'before': updated.get(p), 'after': reloaded.get(p)}
                     for p in updated.keys() | reloaded.keys() if updated.get(p) != reloaded.get(p)}
            visual.save(output/'native-reload-difference.json', diffs)
            raise RuntimeError('Saved scene changed on reload: '+str(list(diffs)[:6]))
        check_scene(original, reloaded, donor, stages)
        bed_finishes = {b['actor']: b['after'] for b in finishes['bindings']}
        for p in assembly['beds']['placements']:
            if p['actor'] in bed_finishes:
                p['material'] = bed_finishes[p['actor']]
        report['stageVerification'] = [
            modules['site'].verify(u, actors, site),
            {name: visual.module('garden-greenhouse-'+name+'.py').verify(u, actors, assembly[name])
             for name in ('beds', 'crops', 'shell')},
            modules['finishes'].verify(u, actors, finishes),
            modules['trees'].verify(u, actors, stages[3]),
            modules['hedge'].verify(u, actors, stages[4]),
        ]
        final = visual.inventory(content)
        changed = sorted(p for p in baseline if baseline[p] != final.get(p))
        added = sorted(final.keys() - baseline.keys())
        require(set(changed) == {MAP, VIEW} and added and all(p.startswith('Brezi/VisualUpgrade/GardenCorner/') for p in added),
                'Unexpected content outside the garden or its arrival: '+str(changed))
        require(all(visual.sha(p) == hashes[p.name] for p in sources), 'Pipeline source changed during native import')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True, protectedGeometryCollisionAndPlacementPreserved=True,
                      finalContentHashes=final, changedAssets=changed+added, sourceMapSha256=final[MAP],
                      actorCountBefore=len(original), actorCountAfter=len(reloaded))
    except Exception as err:
        report.update(status='failed', error=str(err))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        visual.save(output/'visual-import-report.json', report)


if __name__ == '__main__':
    main()
