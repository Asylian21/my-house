"""Incremental R14 scene. Read the common wing chair and replace the shower attachments."""
from copy import deepcopy
from datetime import datetime, timezone
from importlib import util
import json
from math import dist
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_office', HERE / 'dom-office-import.py')
donor = util.module_from_spec(spec)
spec.loader.exec_module(donor)
base, core, visual, hardware = donor.base, donor.core, donor.visual, donor.dhw.hardware
import dom_fittings
import dom_kitchen_air as kitchen
import dom_reading_corner as reading
import dom_shower_fixture as shower
require = visual.require

NAMESPACE = visual.NAMESPACE + '/Dom2/Reading'
R13_MAP = '11136611f60f9ff2efa5a14a559fb5948a8e0ae9b72341688597ce30c1a76176'
VIEWS = [
    dict(id='office-comfort',label='Ušiak a podnožka v pracovni',eyeCm=[1018,700,95],
         targetCm=[1124,522,40],horizontalFovDegrees=70,walking=False),
    dict(id='shower-fixture',label='Sprcha pri technickej miestnosti',eyeCm=[1040,393,151],
         targetCm=[1185,349,155],horizontalFovDegrees=83,walking=False),
]
FINISHES = {**reading.MATERIALS, 'ShowerMounts':shower.MATERIAL}


def revise_chair(u, actors, scene, expected):
    labels = {'Dom / Pracovňa / Chair'+s for s in ('Sand','Piping','Olive','Oak')}
    removed = {path:r['label'] for path,r in expected.items() if r['label'] in labels}
    require(len(removed) == len(labels) and set(removed.values()) == labels, 'Unexpected R13 chair')
    for path in sorted(removed):
        require(actors.destroy_actor(scene.pop(path)), 'Could not remove '+removed[path])
        del expected[path]

    chair, = [p for p,v in expected.items() if 'DomOfficeComfort=ChairBox' in v['tags']]
    row = expected[chair]
    component, = row['components']
    require(row['transform'] == component['transform'] and row['transform'][0] == [1156,515,44]
            and row['transform'][2] == [.90,.86,.88], 'R13 collision moved')
    # Preserve the chair's existing yaw and Pawn-only collision profile.
    actor = scene[chair]
    actor.modify()
    actor.set_actor_location(u.Vector(*reading.CHAIR_BOUNDS['centerCm']), False, True)
    actor.set_actor_scale3d(u.Vector(*(v/100 for v in reading.CHAIR_BOUNDS['sizeCm'])))
    transform = visual.module('performance-optimize.py').transform
    row['transform'] = component['transform'] = transform(actor.get_actor_transform())
    return removed, chair


def add_stool_collision(u, actors):
    from dom_exterior import CUBE, _invisible
    box = reading.FOOTSTOOL_BOUNDS
    actor = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(*box['centerCm']),
                                          u.Rotator(yaw=box['yawDegrees']))
    actor.set_actor_label('Dom / Pracovňa / StoolBox')
    actor.set_folder_path('Brezi/Interior/Office')
    actor.set_editor_property('tags',['BreziVisualUpgrade20261008','DomOfficeComfort=StoolBox'])
    c = actor.get_component_by_class(u.StaticMeshComponent)
    require(c.set_static_mesh(u.EditorAssetLibrary.load_asset(CUBE)), 'Cannot create stool clearance')
    c.set_editor_property('can_ever_affect_navigation', False)
    c.set_editor_property('generate_overlap_events', False)
    _invisible(actor, c)
    actor.set_actor_scale3d(u.Vector(*(v/100 for v in box['sizeCm'])))
    c.set_collision_profile_name('Custom')
    c.set_collision_enabled(u.CollisionEnabled.QUERY_AND_PHYSICS)
    c.set_collision_object_type(u.CollisionChannel.ECC_WORLD_STATIC)
    c.set_collision_response_to_all_channels(u.CollisionResponseType.ECR_IGNORE)
    c.set_collision_response_to_channel(u.CollisionChannel.ECC_PAWN,u.CollisionResponseType.ECR_BLOCK)
    c.set_editor_property('can_character_step_up_on', u.CanBeCharacterBase.ECB_NO)
    return actor.get_path_name()


def add_meshes(u, actors, out, expected):
    parts = {**reading.build(hardware, out/'reading-corner.json'), **shower.fittings(hardware)}
    require(parts.keys() == FINISHES.keys(), 'Unexpected reading corner or shower parts')
    glb, meta = hardware.export_hardware(out, parts)
    meshes = hardware.geometry.import_geometry(u, NAMESPACE, glb, meta)
    references = {path.split('.')[-1]:path for row in expected.values() for c in row['components']
                  for path in c.get('materials',[]) if path and path.split('.')[-1] in FINISHES.values()}
    materials = {k:u.EditorAssetLibrary.load_asset(references[name]) for k,name in FINISHES.items()}
    require(all(v and v.get_name()==FINISHES[k] for k,v in materials.items()), 'Unexpected finish')
    lods = hardware.finish_meshes(u, meshes, materials, meta)
    for key in FINISHES:
        actor = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(0,0,0), u.Rotator())
        bath = key == 'ShowerMounts'
        actor.set_actor_label(('Dom / Kúpeľňa / ' if bath else 'Dom / Pracovňa / ')+key)
        actor.set_folder_path('Brezi/Interior/Bathroom' if bath else 'Brezi/Interior/Office')
        actor.set_editor_property('tags',['BreziVisualUpgrade20261008','DomOfficeComfort='+key])
        c = actor.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation', False)
        c.set_editor_property('generate_overlap_events', False)
        c.set_editor_property('cast_hidden_shadow', False)
        c.set_affect_indirect_lighting_while_hidden(False)
        require(c.set_static_mesh(meshes[key]), 'Cannot bind '+key)
        c.set_material(0,materials[key])
        meta[key].update(actor=actor.get_path_name(),mesh=meshes[key].get_path_name(),lods=lods[key])
    return meta


def main():
    import unreal as u
    out = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = out/'Project/BreziTwin'
    content = project/'Content'
    clone = json.loads((out/'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project
            and clone['project'] == str(project) and Path(clone['sourceProject']) != project
            and clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000,
            'Expected an isolated C/B/B project')
    baseline = clone['sourceHashes']['Content']
    prefix = NAMESPACE.removeprefix('/Game/') + '/'
    require(baseline[visual.MAP_FILE] == R13_MAP and visual.inventory(content) == baseline
            and not (out/'visual-package.json').exists()
            and not (out/'final-geometry').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R13 donor')
    require(visual.sha(reading.SOURCE) == '679821b56667ea897995c856a68b1a335d8988553641b15081ea32e46d111924'
            and visual.sha(shower.SOURCE) == '9fd71ef82f09a7b6a6e55494f3290571e3445f4afd4129b77093af7addeaa7d5'
            and visual.sha(donor.office.SOURCE) == '098d6f883dd051c8d4ae32951ff58362950c627f8c03b08c5e4078cec1668086'
            and visual.sha(kitchen.SOURCE) == '0098a6f7fd4759ca574396b339161f9f0595eba67321cdb94195cc1fa767d80b'
            and visual.sha(core.EQUIPMENT) == 'dc48de10c8c58831ed0390019bbdc29f3fbb869bc1ee7722aca53f801beda8db',
            'Unexpected equipment input')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6826 and sum(core.TAG+'CabinetBox' in r['tags'] for r in original.values()) == 1,
            'Incomplete R13 scene')
    visual.audit(u, actors, out, original)
    visual.save(out/'door-before.json', donor.measure(u, actors))
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    files = {Path(__file__).name, 'dom-reading-export.mjs', 'dom_reading_corner.py', 'dom_shower_fixture.py',
             'dom-office-import.py', 'dom_office_comfort.py', 'dom_kitchen_air.py', 'dom_exterior.py', 'dom-dhw-import.py', 'dom-core-import.py', 'dom_core.py', 'dom_core_service.py',
             'dom-boiler-import.py', 'dom_boiler_walking.py', 'dom_boiler_flue.py', 'dom_fittings.py',
             'visual-upgrade-import.py', 'performance-optimize.py', 'interior-textiles-utility.py',
             *base.hardware.PIPELINE_FILES}
    pins = {f:visual.sha(HERE/f) for f in files}
    product, equipment = visual.sha(reading.SOURCE), visual.sha(core.EQUIPMENT)
    ts = HERE.parents[1]/'lib/babylon-office-comfort.ts'
    office_source = visual.sha(ts)
    export = visual.sha(out/'reading-corner.json')
    shower_hash = visual.sha(shower.SOURCE)
    kitchen_hash = visual.sha(kitchen.SOURCE)
    previous = dom_fittings.verify(u)
    expected = deepcopy(original)
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    changed_actors = shower.move(u, scene, expected)
    geometry = add_meshes(u, actors, out, expected)
    removed, chair = revise_chair(u, actors, scene, expected)
    changed_actors.append(chair)
    stool = add_stool_collision(u, actors)
    added = [r['actor'] for r in geometry.values()]
    views = base.boiler.VIEWS
    data = json.loads((content/views).read_bytes())
    require(len(data['views']) == 49 and donor.VIEWS[0] in data['views']
            and not any(v['id'] == VIEWS[1]['id'] for v in data['views']), 'Unexpected viewpoints')
    data['views'][data['views'].index(donor.VIEWS[0])] = VIEWS[0]
    data['views'].append(VIEWS[1])
    visual.save(content/views, data)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
            'Could not save office furniture')
    before_reload = visual.witness(u, actors)
    visual.verify_witness(expected, {p:r for p,r in before_reload.items() if p != stool},
                          [dict(addedActors=added)])
    for box in (chair, stool):
        part, = before_reload[box]['components']
        require(before_reload[box]['hidden'] and not part['visible'] and not part['navigation']
                and 'QUERY_AND_PHYSICS' in part['collision'] and 'ECR_BLOCK' in part['pawnResponse'],
                'Incorrect collision for '+box)
    added.append(stool)
    expected = before_reload
    del scene
    require(levels.save_current_level(), 'Could not save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
            'Could not reopen Dom')
    after = visual.witness(u, actors)
    if expected != after:
        visual.save(out/'dom2-reload-diff.json', {p: [expected.get(p), after.get(p)]
                    for p in expected.keys() | after.keys() if expected.get(p) != after.get(p)})
    visual.verify_witness(expected, after, [])
    visual.save(out/'dom2-reloaded-witness.json', after)
    measured = donor.measure(u, actors)
    visual.save(out/'door-after.json', measured)
    for key, batch in geometry.items():
        require(all(dist(measured[batch['actor']][side], p) < .002
                    for side,p in zip(('min','max'),batch['bounds'])), 'Incorrect bounds for '+key)
    bindings = dom_fittings.verify(u)
    require(bindings['verifiedActors'] == previous['verifiedActors'] == 537
            and bindings['verifiedSwitches'] == previous['verifiedSwitches'] == 15,
            'Unexpected fitting inventory')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changed = sorted([visual.MAP_FILE, views, *assets])
    require(len(assets)==6 and all(p.startswith(prefix) for p in assets) and not baseline.keys()-final.keys()
            and sorted(f for f,h in final.items() if baseline.get(f) != h) == changed,
            'Unexpected authoring change')
    require(all(visual.sha(HERE/f) == h for f,h in pins.items()) and product == visual.sha(reading.SOURCE)
            and office_source == visual.sha(ts) and export == visual.sha(out/'reading-corner.json')
            and shower_hash == visual.sha(shower.SOURCE)
            and equipment == visual.sha(core.EQUIPMENT) and kitchen_hash == visual.sha(kitchen.SOURCE),
            'Authoring changed during execution')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),
        verifiedReloadedActors=len(after),addedActors=sorted(added),removedActors=removed,bindings=bindings,
        changedActors=sorted(changed_actors),productSha256=product,equipmentSha256=equipment,kitchenSha256=kitchen_hash,
        officeSourceSha256=office_source,exportSha256=export,showerSha256=shower_hash,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json',
                   'dom2-reloaded-witness.json','door-before.json','door-after.json')},
        passes=[dict(kind='reading-corner',geometry=geometry,views=VIEWS,chairBox=chair,stoolBox=stool)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


if __name__ == '__main__':
    main()
