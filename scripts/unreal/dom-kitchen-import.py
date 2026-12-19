"""Extend R11 with the ducted cooker hood, east wall terminal and living room split."""
from copy import deepcopy
from datetime import datetime, timezone
from importlib import util
import json
from math import dist
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_dhw', HERE / 'dom-dhw-import.py')
dhw = util.module_from_spec(spec)
spec.loader.exec_module(dhw)
base, core, visual, service = dhw.base, dhw.core, dhw.visual, dhw.service
import dom_fittings
import dom_kitchen_air as air
require = visual.require

NAMESPACE = visual.NAMESPACE + '/Dom2/Kitchen'
R11_MAP = '425802d653d7d3dc81411626736de0512466ab180acd79d0c2b46dd60a51dc7d'
VIEWS = [
    dict(id='kitchen-air',label='Klimatizácia nad dverami',eyeCm=[1059,-289,155],
         targetCm=[1051,-30,177],horizontalFovDegrees=80,walking=False),
    dict(id='hood-duct',label='Odťah v technickej miestnosti',eyeCm=[1122,177,150],
         targetCm=[1121,22,187],horizontalFovDegrees=99,walking=False),
    dict(id='hood-outlet',label='Vyústenie digestora na fasáde',eyeCm=[1540,112,151],
         targetCm=[1284,58,139],horizontalFovDegrees=90,walking=False),
]


def remove_recirculation(u, scene, expected):
    hidden = []
    for index in range(710,720):
        path = visual.MAP+'.Brezi:PersistentLevel.brezi-twin_node_'+str(index)
        row = expected[path]
        part, = row['components']
        require(part['visible'] and not row['hidden'] and not part['hiddenInGame']
                and 'NO_COLLISION' in part['collision'], 'Unexpected grille: '+path)
        actor = scene[path]
        component = actor.get_component_by_class(u.StaticMeshComponent)
        actor.modify()
        component.modify()
        actor.set_actor_hidden_in_game(True)
        component.set_visibility(False)
        component.set_hidden_in_game(True)
        row['hidden'] = part['hiddenInGame'] = True
        part['visible'] = False
        hidden.append(path)
    return hidden


def install_air(u, actors, scene, out, expected):
    hardware = dhw.hardware
    glb, meta = hardware.export_hardware(out, air.build(hardware))
    meshes = hardware.geometry.import_geometry(u, NAMESPACE, glb, meta)
    finishes = {r['label'].split(' / ')[-1]: scene[path].get_component_by_class(u.StaticMeshComponent)
                for path,r in expected.items() if core.TAG+'Service' in r['tags']}
    require(set(finishes) == set(service.FINISHES), 'Unexpected service equipment')
    materials = {k:finishes[v].get_material(0) for k,v in air.MATERIALS.items()}
    lods = hardware.finish_meshes(u, meshes, materials, meta)
    for key in air.MATERIALS:
        actor = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(0,0,0), u.Rotator())
        actor.set_actor_label('Dom / Kuchyňa / '+key)
        actor.set_folder_path('Brezi/Interior/Kitchen/Air')
        actor.set_editor_property('tags',['BreziVisualUpgrade20261008','DomKitchenAir='+key])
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
    require(baseline[visual.MAP_FILE] == R11_MAP and visual.inventory(content) == baseline
            and not (out/'visual-package.json').exists()
            and not (out/'final-geometry').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R11 donor')
    require(visual.sha(air.SOURCE) == '0098a6f7fd4759ca574396b339161f9f0595eba67321cdb94195cc1fa767d80b'
            and visual.sha(core.EQUIPMENT) == 'dc48de10c8c58831ed0390019bbdc29f3fbb869bc1ee7722aca53f801beda8db',
            'Unexpected equipment input')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6864 and sum(core.TAG+'CabinetBox' in r['tags'] for r in original.values()) == 1,
            'Incomplete R11 scene')
    visual.audit(u, actors, out, original)
    visual.save(out/'door-before.json', base.measure(u, actors))
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    files = {Path(__file__).name, 'dom_kitchen_air.py', 'dom-dhw-import.py', 'dom-core-import.py', 'dom_core.py', 'dom_core_service.py',
             'dom-boiler-import.py', 'dom_boiler_walking.py', 'dom_boiler_flue.py', 'dom_fittings.py',
             'visual-upgrade-import.py', 'performance-optimize.py', 'interior-textiles-utility.py',
             *base.hardware.PIPELINE_FILES}
    pins = {f:visual.sha(HERE/f) for f in files}
    product, equipment = visual.sha(air.SOURCE), visual.sha(core.EQUIPMENT)
    previous = dom_fittings.verify(u)
    expected = deepcopy(original)
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    hidden = remove_recirculation(u, scene, expected)
    geometry = install_air(u, actors, scene, out, expected)
    added = sorted(r['actor'] for r in geometry.values())
    views = base.boiler.VIEWS
    data = json.loads((content/views).read_bytes())
    require(not {v['id'] for v in data['views']}.intersection(v['id'] for v in VIEWS),
            'Duplicate viewpoints')
    data['views'].extend(VIEWS)
    visual.save(content/views, data)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
            'Could not save kitchen air equipment')
    before_reload = visual.witness(u, actors)
    visual.verify_witness(expected, before_reload, [dict(addedActors=added)])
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
    measured = base.measure(u, actors)
    visual.save(out/'door-after.json', measured)
    for key, batch in geometry.items():
        require(all(dist(measured[batch['actor']][side], p) < .002
                    for side,p in zip(('min','max'),batch['bounds'])), 'Incorrect bounds for '+key)
    bindings = dom_fittings.verify(u)
    require(previous == bindings, 'Fitting inventory changed')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changed = sorted([visual.MAP_FILE, views, *assets])
    require(len(assets)==7 and all(p.startswith(prefix) for p in assets) and not baseline.keys()-final.keys()
            and sorted(f for f,h in final.items() if baseline.get(f) != h) == changed,
            'Unexpected authoring change')
    require(all(visual.sha(HERE/f) == h for f,h in pins.items()) and product == visual.sha(air.SOURCE)
            and equipment == visual.sha(core.EQUIPMENT),
            'Authoring changed during execution')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),
        verifiedReloadedActors=len(after),addedActors=added,removedActors={},bindings=bindings,
        changedActors=sorted(hidden),productSha256=product,equipmentSha256=equipment,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json',
                   'dom2-reloaded-witness.json','door-before.json','door-after.json')},
        passes=[dict(kind='kitchen-air',geometry=geometry,views=VIEWS,hiddenGrille=sorted(hidden))],
        generatedAt=datetime.now(timezone.utc).isoformat()))


if __name__ == '__main__':
    main()
