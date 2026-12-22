"""Author the shared furniture in an isolated R33 workshop and retain the lawn under the covers."""
from copy import deepcopy
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_fittings as fittings
import dom_salon_materials as materials

visual = fittings.sibling('visual-upgrade-import')
require = visual.require
FOLDER = visual.NAMESPACE + '/Dom2/Salon'
MAP = 'ae9a31889e4fb0e041c89f05c65a3dd232debaf64c171c74fac8dcb9776216c7'
DONOR = 'f5086af87fbb2dc399f298bcdde3acf34268b00aa814c5100d17f01635612b61'
COLLISION = 'Data/hidden-collision.json'
GUARD = 'COLL_25d4c91ce80e70e34fd8'
VIEWS = 'Data/viewpoints.json'
TAG = 'BreziVisualUpgrade20261008'


def resize_guard(u, scene, expected, target, content):
    path, = [p for p, r in expected.items() if 'BreziSourceObjectId='+GUARD in r['tags']]
    actor, row = scene[path], expected[path]
    c = actor.get_component_by_class(u.StaticMeshComponent)
    part, = row['components']
    require(row['hidden'] and not part['visible'] and part['collisionProfile'] == 'BlockAll'
            and row['transform'] == [[0,0,0],[0,0,0,1],[1,1,1]], 'Unexpected coffee table guard')
    data = json.loads((content/COLLISION).read_bytes())
    original, = [r for r in data['objects'] if r['id'] == GUARD]
    old = original['nativeBoundsCm']
    scale = [(b-a)/(d-c) for a,b,c,d in zip(target['min'],target['max'],old['min'],old['max'])]
    offset = [v-k*x for v,k,x in zip(target['min'],scale,old['min'])]
    actor.modify()
    actor.set_actor_scale3d(u.Vector(*scale))
    require(actor.set_actor_location(u.Vector(*offset),False,True), 'Cannot move table guard')
    pose = visual.module('performance-optimize.py').transform(actor.get_actor_transform())
    part['transform'] = row['transform'] = pose
    center, extent, _ = u.SystemLibrary.get_component_bounds(c)
    for side, sign in [('min',-1),('max',1)]:
        actual = [getattr(center,k)+sign*getattr(extent,k) for k in 'xyz']
        require(all(abs(a-b)<.01 for a,b in zip(actual,target[side])), 'Incorrect table guard '+str(actual))
    original['nativeBoundsCm'] = target
    visual.save(content/COLLISION,data)
    return path


def install(u, actors, expected, model, content):
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    shell, = [scene[p].get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
              for p, r in expected.items() if r['label'].startswith('DOM_00199 · ')]
    # Select only the last *visible* layer. Original hidden meshes, the rug,
    # dining set and interaction anchors are left alone.
    names = {'DOM_%05d'%i for i in range(1438,1442)} | {'PH_DOM_01442',
             'Interior_Chaise_Square','Interior_Chaise_Lumbar','Dom2 | Interior | Living','Dom2 | Interior | Throw'}
    names.update('VU_Seating_DOM_%05d'%i for i in range(1443,1453))
    names.update('PH_DOM_%05d'%i for i in range(1453,1457))
    names.update(('ManholeRims','Keyholes','Covers','DeckCovers'))
    hidden, sources = [], {}
    for path, row in expected.items():
        key = next((t[14:] for t in row['tags'] if t.startswith('RainwaterPart=')),row['label'].split(' · ')[0])
        if key not in names:
            continue
        actor = scene[path]
        part, = row['components']
        c = actor.get_component_by_class(u.StaticMeshComponent)
        require(not row['hidden'] and part['visible'] and not part['hiddenInGame']
                and part['renderFlags']['render_in_main_pass'] and 'NO_COLLISION' in part['collision'],
                'Unexpected visible layer '+key)
        source = {'VU_Seating_DOM_01443':'Cloth','DOM_01438':'Oak','PH_DOM_01453':'Stone'}.get(key,key)
        sources[source] = c.get_material(0)
        actor.modify()
        c.modify()
        actor.set_actor_hidden_in_game(True)
        c.set_visibility(False)
        c.set_hidden_in_game(True)
        row['hidden'] = part['hiddenInGame'] = True
        part['visible'] = False
        hidden.append(path)
        names.remove(key)
    require(not names and len(hidden) == 27,'Incomplete donor layer '+str(names))
    moved = resize_guard(u, scene, expected, model['guard'], content)
    coats = materials.make(u, FOLDER, model, sources)
    geometry = {}
    for key, part in model['pieces'].items():
        material = coats[part['finish']]
        indices = part['indices']
        batch = fittings.geo.Batch()
        batch.vertices, batch.uv = part['vertices'], part['uvs']
        batch.colors = [(v,v,v,1.) for v in part['shade']]
        batch.tris = [indices[i:i+3] for i in range(0,len(indices),3)]
        mesh = fittings.create_mesh(u, FOLDER, shell, key, batch, material)
        actor = fittings.spawn(u, actors, "Salon " + key, batch, mesh, material)
        exterior = key.startswith('Drive')
        actor.set_folder_path('Brezi/Exterior/Drive' if exterior else 'Brezi/Interior/Salon')
        actor.set_actor_label(('Dom / Vjazd / ' if exterior else 'Dom / Obývačka / ')+part['label']+' · '+key)
        actor.set_editor_property('tags', [TAG, 'SalonPart=' + key])
        if key.startswith(('Seat','Body','Arm','Back','Frame','Travertine','Tray','Tambour','Plinth')):
            actor.get_component_by_class(u.StaticMeshComponent).set_editor_property('affect_distance_field_lighting',True)
        geometry[key] = dict(actor=actor.get_path_name(), mesh=mesh.get_path_name(),
                             material=material.get_path_name(), triangles=len(batch.tris),
                             bounds=[[fn(p[i] for p in batch.vertices) for i in range(3)] for fn in (min, max)])
    return dict(kind='salon', hidden=hidden, moved=moved, geometry=geometry)


def revise(u, actors, levels, out, baseline, original):
    content = out/'Project/BreziTwin/Content'
    files = {Path(__file__).name, 'dom_salon_materials.py','dom-salon-views.json','dom-salon-export.mjs',
             'dom-joinery-import.py', 'dom_side_approach.py', 'dom_fittings.py', 'dom_fittings_geometry.py',
             'visual-upgrade-import.py','performance-optimize.py','visual-upgrade-exterior.py',
             'visual-upgrade-seating.py','photoreal-interior.py'}
    pins = {k: visual.sha(HERE/k) for k in sorted(files)}
    model = json.loads((out/'salon.json').read_bytes())
    sources = model['sources']
    require(all(visual.sha(visual.ROOT/k) == v for k,v in sources.items()), 'Export changed')
    expected = deepcopy(original)
    result = install(u, actors, expected, model, content)
    added = [m['actor'] for m in result['geometry'].values()]
    require(u.EditorAssetLibrary.save_directory(FOLDER, only_if_is_dirty=True, recursive=True), 'Cannot save furniture')
    live = visual.witness(u, actors)
    require(len(added) == len(set(added)) and set(live)-set(original) == set(added), 'Unexpected new actor')
    visual.verify_witness(expected, {p: r for p, r in live.items() if p in original}, [])
    for path in added:
        c, = live[path]['components']
        require(not live[path]['hidden'] and c['visible'] and not c['hiddenInGame'] and not c['navigation']
                and 'NO_COLLISION' in c['collision'] and 'STATIC' in c['mobility'], 'Unexpected new component ' + path)
    require(levels.save_current_level(), 'Cannot save map')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP), 'Cannot reload map')
    after = visual.witness(u, actors)
    visual.verify_witness(live, after, [])
    visual.save(out/'dom2-reloaded-witness.json', after)
    fittings.sibling('dom-joinery-import').verify_meshes(u, actors, result['geometry'])

    cameras = json.loads((content/VIEWS).read_bytes())
    extra = json.loads((HERE/'dom-salon-views.json').read_bytes())
    by_id = {v['id']: v for v in cameras['views']}
    require(len(by_id) == len(cameras['views']) == 90 and len(extra) == 5
            and not {v['id'] for v in extra} & by_id.keys(), 'Unexpected views')
    by_id['rain-tank']['label'] = 'Záhrada · trávnik pri terase'
    cameras['views'].extend(extra)
    visual.save(content/VIEWS, cameras)
    bindings = fittings.verify(u)
    require(bindings['verifiedActors'] == 543 and bindings['verifiedSwitches'] == 15, 'Unexpected bindings')
    final_inputs = out/'final-geometry'
    final_inputs.mkdir(exist_ok=False)
    for name in ('scene.json', 'hidden-collision.json', 'walking.json'):
        source = out/'geometry'/name if name == 'scene.json' else content/'Data'/name
        shutil.copyfile(source, final_inputs/name)
    final = visual.inventory(content)
    folder = FOLDER.removeprefix('/Game/') + '/'
    assets = {folder+'SM_'+key+'.uasset' for key in result['geometry']}
    assets.update(folder+'M_Salon'+key+'.uasset' for key in model['finishes'])
    changed = sorted(assets | {VIEWS, COLLISION, visual.MAP_FILE})
    actual = sorted(k for k, v in final.items() if baseline.get(k) != v)
    require(not baseline.keys()-final.keys() and actual == changed,
            'Unexpected authoring change ' + str(set(actual) ^ set(changed)))
    visual.save(out/'visual-import-report.json', dict(
        schemaVersion=1, activeDesign='C/B/B', streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated', nativeProcessId=os.getpid(), savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True, pipelineFiles=pins, productHashes=sources,
        baselineContentHashes=baseline, finalContentHashes=final, changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE], verifiedOriginalActors=len(original), verifiedReloadedActors=len(after),
        addedActors=added, removedActors=[], changedActors=result['hidden']+[result['moved']], bindings=bindings,
        witnesses={name: visual.sha(out/name) for name in ('visual-baseline-witness.json', 'dom2-reloaded-witness.json')},
        passes=[result], generatedAt=datetime.now(timezone.utc).isoformat()))


def main():
    import unreal as u
    out = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = out/'Project/BreziTwin'
    clone = json.loads((out/'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project
            and clone['project'] == str(project) and Path(clone['sourceProject']) != project
            and clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000
            and clone['packageReceiptSha256'] == DONOR, 'Expected isolated R33')
    baseline = clone['sourceHashes']['Content']
    require(visual.inventory(project/'Content') == baseline and baseline[visual.MAP_FILE] == MAP
            and not (out/'visual-package.json').exists() and not (out/'final-geometry').exists(),
            'Expected clean R33 content')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Cannot load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6937, 'Incomplete donor')
    visual.audit(u, actors, out, original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') != '1':
        revise(u, actors, levels, out, baseline, original)


if __name__ == '__main__':
    main()
