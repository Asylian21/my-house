"""R12 to R13. Close the study side window and furnish a reading corner."""
from copy import deepcopy
from datetime import datetime, timezone
from importlib import util
import json
from math import dist
import os
import re
import shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_dhw', HERE / 'dom-dhw-import.py')
dhw = util.module_from_spec(spec)
spec.loader.exec_module(dhw)
base, core, visual, service = dhw.base, dhw.core, dhw.visual, dhw.service
import dom_fittings
import dom_kitchen_air as kitchen
import dom_office_comfort as office
require = visual.require

NAMESPACE = visual.NAMESPACE + '/Dom2/Office'
R12_MAP = '6d86132063af131d844e21b3fbbff61f7d85b24da24f9d3eab6647698913b5a1'
VIEWS = [
    dict(id='office-comfort',label='Kreslo a klimatizácia v pracovni',eyeCm=[907,546,119],
         targetCm=[1198,539,126],horizontalFovDegrees=85,walking=False),
    dict(id='office-east',label='Bočná fasáda pracovne',eyeCm=[1542,642,154],
         targetCm=[1284,490,141],horizontalFovDegrees=86,walking=False),
]
WALL = {'DOM_00122', 'DOM_00123'}
FITTINGS = {'WIN-EAST-01-1':8, 'BLIND-EAST-01':21, 'CURTAIN-EAST-01':2}


def measure(u, actors):
    boxes = {}
    for actor in actors.get_all_level_actors():
        component = actor.get_component_by_class(u.StaticMeshComponent)
        if not component:
            continue
        origin, extent, _ = u.SystemLibrary.get_component_bounds(component)
        box = {side: [round(getattr(origin, k) + sign*getattr(extent, k), 5) for k in 'xyz']
               for side, sign in (('min', -1), ('max', 1))}
        if all(a <= b for a,b in zip(box['min'], [1460, 900, 365])) and all(
                a >= b for a,b in zip(box['max'], [675, -125, -10])):
            boxes[actor.get_path_name()] = dict(label=actor.get_actor_label(), **box)
    return boxes


def close_window(u, actors, scene, expected):
    removed = {path:r['label'] for path,r in expected.items() if 'EAST-01' in r['label'] or
               re.fullmatch('VU_Rounded_DOM_003(4[5-9]|5[0-2])|CurtainTrack_00361|Brezi rear reflection DOM_00353',r['label'])}
    require(len(removed) == 52, 'Unexpected EAST-01 assembly')
    for path in sorted(removed):
        require(actors.destroy_actor(scene.pop(path)), 'Could not remove '+removed[path])
        del expected[path]

    # Original wall sections carry collision. Their clipped shells carry the finish.
    labels = WALL | {'VU_Clipped_'+name for name in WALL}
    changed = []
    transform = visual.module('performance-optimize.py').transform
    for path,row in expected.items():
        name = row['label'].split(' · ')[0]
        if name not in labels:
            continue
        part, = row['components']
        require(part['transform'] == row['transform'] == [[0,0,0],[0,0,0,1],[1,1,1]]
                and (name in WALL) == ('QUERY_AND_PHYSICS' in part['collision']), 'Unexpected wall '+name)
        actor = scene[path]
        actor.modify()
        actor.set_actor_scale3d(u.Vector(1,1,250/90))
        row['transform'] = part['transform'] = transform(actor.get_actor_transform())
        labels.remove(name)
        changed.append(path)
    require(not labels, 'Missing wall sections')
    return removed, sorted(changed)


def update_data(out, content):
    path = content/'Data/dom-fittings.json'
    data = json.loads(path.read_bytes())
    require(len(data) == 147 and {r['id']:len(r['parts']) for r in data if 'EAST-01' in r['id']} == FITTINGS,
            'Unexpected EAST-01 controls')
    visual.save(path, [r for r in data if r['id'] not in FITTINGS])
    path = content/core.FILE
    require(path.read_bytes() == (out/'geometry/walking.json').read_bytes(), 'Walking input changed')
    walk = json.loads(path.read_bytes())
    blocks = {r['objectId']:r for r in walk['staticBlockers']}
    require(len(blocks) == walk['summary']['staticBlockers'] == 346 and 'EAST-01' in blocks['DOM_00353']['name'],
            'Unexpected walking blockers')
    del blocks['DOM_00353']
    for name in WALL:
        top = blocks[name]['nativeBoundsCm']['max']
        require(abs(top[2]-90)<.001, 'Unexpected sill height')
        top[2] = 250
    walk['staticBlockers'] = list(blocks.values())
    walk['summary']['staticBlockers'] = len(blocks)
    visual.save(path, walk)
    final = out/'final-geometry'
    final.mkdir(exist_ok=False)
    for source in (out/'geometry/scene.json', path, content/core.HIDDEN):
        shutil.copyfile(source, final/source.name)


def add_chair_collision(u, actors):
    from dom_exterior import CUBE, _invisible
    box = office.CHAIR_BOUNDS
    actor = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(*box['centerCm']),
                                          u.Rotator(yaw=box['yawDegrees']))
    actor.set_actor_label('Dom / Pracovňa / ChairBox')
    actor.set_folder_path('Brezi/Interior/Office')
    actor.set_editor_property('tags',['BreziVisualUpgrade20261008','DomOfficeComfort=ChairBox'])
    c = actor.get_component_by_class(u.StaticMeshComponent)
    require(c.set_static_mesh(u.EditorAssetLibrary.load_asset(CUBE)), 'Cannot create chair clearance')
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


def install_comfort(u, actors, scene, out, expected):
    hardware = dhw.hardware
    glb, meta = hardware.export_hardware(out, office.build(hardware))
    meshes = hardware.geometry.import_geometry(u, NAMESPACE, glb, meta)
    finishes = {r['label'].split(' / ')[-1]: scene[path].get_component_by_class(u.StaticMeshComponent)
                for path,r in expected.items() if core.TAG+'Service' in r['tags']}
    require(set(finishes) == set(service.FINISHES), 'Unexpected service equipment')
    for path,row in expected.items():
        if row['label'].split(' · ')[0] in ('PH_DOM_01442','PH_DOM_01512','RU_DOM_01466','RU_DOM_01452'):
            c = scene[path].get_component_by_class(u.StaticMeshComponent)
            finishes[c.get_material(0).get_name()] = c
    materials = {k:finishes[v].get_material(0) for k,v in office.MATERIALS.items()}
    lods = hardware.finish_meshes(u, meshes, materials, meta)
    for key in office.MATERIALS:
        actor = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(0,0,0), u.Rotator())
        actor.set_actor_label('Dom / Pracovňa / '+key)
        actor.set_folder_path('Brezi/Interior/Office')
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
    require(baseline[visual.MAP_FILE] == R12_MAP and visual.inventory(content) == baseline
            and not (out/'visual-package.json').exists()
            and not (out/'final-geometry').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R12 donor')
    require(visual.sha(office.SOURCE) == '098d6f883dd051c8d4ae32951ff58362950c627f8c03b08c5e4078cec1668086'
            and visual.sha(kitchen.SOURCE) == '0098a6f7fd4759ca574396b339161f9f0595eba67321cdb94195cc1fa767d80b'
            and visual.sha(core.EQUIPMENT) == 'dc48de10c8c58831ed0390019bbdc29f3fbb869bc1ee7722aca53f801beda8db',
            'Unexpected equipment input')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6870 and sum(core.TAG+'CabinetBox' in r['tags'] for r in original.values()) == 1,
            'Incomplete R12 scene')
    visual.audit(u, actors, out, original)
    visual.save(out/'door-before.json', measure(u, actors))
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    files = {Path(__file__).name, 'dom_office_comfort.py', 'dom_kitchen_air.py', 'dom_exterior.py', 'dom-dhw-import.py', 'dom-core-import.py', 'dom_core.py', 'dom_core_service.py',
             'dom-boiler-import.py', 'dom_boiler_walking.py', 'dom_boiler_flue.py', 'dom_fittings.py',
             'visual-upgrade-import.py', 'performance-optimize.py', 'interior-textiles-utility.py',
             *base.hardware.PIPELINE_FILES}
    pins = {f:visual.sha(HERE/f) for f in files}
    product, equipment = visual.sha(office.SOURCE), visual.sha(core.EQUIPMENT)
    kitchen_hash = visual.sha(kitchen.SOURCE)
    previous = dom_fittings.verify(u)
    expected = deepcopy(original)
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    removed, changed_actors = close_window(u, actors, scene, expected)
    update_data(out, content)
    geometry = install_comfort(u, actors, scene, out, expected)
    chair = add_chair_collision(u, actors)
    added = [r['actor'] for r in geometry.values()]
    views = base.boiler.VIEWS
    data = json.loads((content/views).read_bytes())
    require(not {v['id'] for v in data['views']}.intersection(v['id'] for v in VIEWS),
            'Duplicate viewpoints')
    data['views'].extend(VIEWS)
    visual.save(content/views, data)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
            'Could not save office furniture')
    before_reload = visual.witness(u, actors)
    visual.verify_witness(expected, {p:r for p,r in before_reload.items() if p != chair},
                          [dict(addedActors=added)])
    part, = before_reload[chair]['components']
    require(before_reload[chair]['hidden'] and not part['visible'] and not part['navigation']
            and 'QUERY_AND_PHYSICS' in part['collision'] and 'ECR_BLOCK' in part['pawnResponse'],
            'Incorrect chair collision')
    added.append(chair)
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
    measured = measure(u, actors)
    visual.save(out/'door-after.json', measured)
    for key, batch in geometry.items():
        require(all(dist(measured[batch['actor']][side], p) < .002
                    for side,p in zip(('min','max'),batch['bounds'])), 'Incorrect bounds for '+key)
    bindings = dom_fittings.verify(u)
    require(bindings['verifiedActors'] == previous['verifiedActors']-31 == 537
            and bindings['verifiedSwitches'] == previous['verifiedSwitches'] == 15,
            'Unexpected fitting inventory')
    for path in changed_actors:
        b = measured[path]
        require(abs(b['min'][2])<.001 and abs(b['max'][2]-250)<.001, 'Unexpected wall height')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changed = sorted([visual.MAP_FILE, views, core.FILE, 'Data/dom-fittings.json', *assets])
    require(len(assets)==8 and all(p.startswith(prefix) for p in assets) and not baseline.keys()-final.keys()
            and sorted(f for f,h in final.items() if baseline.get(f) != h) == changed,
            'Unexpected authoring change')
    require(all(visual.sha(HERE/f) == h for f,h in pins.items()) and product == visual.sha(office.SOURCE)
            and equipment == visual.sha(core.EQUIPMENT) and kitchen_hash == visual.sha(kitchen.SOURCE),
            'Authoring changed during execution')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),
        verifiedReloadedActors=len(after),addedActors=sorted(added),removedActors=removed,bindings=bindings,
        changedActors=changed_actors,productSha256=product,equipmentSha256=equipment,kitchenSha256=kitchen_hash,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json',
                   'dom2-reloaded-witness.json','door-before.json','door-after.json')},
        passes=[dict(kind='office-comfort',geometry=geometry,views=VIEWS,chairBox=chair)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


if __name__ == '__main__':
    main()
