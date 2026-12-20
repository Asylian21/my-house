"""Coordinate the utility room, bathroom, WC and side approach in the R18 project."""
from copy import deepcopy
from datetime import datetime, timezone
import json
import math
import os
import runpy
import shutil
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_fittings as fittings
import dom_side_approach as side
import dom_rooms as rooms

visual = fittings.sibling('visual-upgrade-import')
base = fittings.sibling('dom-core-import')
proof = fittings.sibling('performance-optimize')
require = visual.require
NAMESPACE = visual.NAMESPACE + '/Dom2/Rooms'
R18_MAP = '25a39059fa914136947f2b4349ec7a6d66f9243fb1e2674d6156edc218091ce7'
MODEL = 'assets/drevnik/model.json'


def measure(u, actors):
    bounds = {}
    for actor in actors.get_all_level_actors():
        component = actor.get_component_by_class(u.StaticMeshComponent)
        if component:
            mid, half, _ = u.SystemLibrary.get_component_bounds(component)
            bounds[actor.get_path_name()] = {
                name: [round(getattr(mid, k) + sign*getattr(half, k), 5) for k in 'xyz']
                for name, sign in (('min', -1), ('max', 1))}
    return bounds


def survey(u, actors):
    readings = {}
    for actor in actors.get_all_level_actors():
        label = actor.get_actor_label().split(' · ')[0]
        if label not in side.EDIT and label not in ['DOM_%05d' % i for i in [132,136,1617,1618,520,521,522,523]]:
            continue
        mesh = actor.get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
        _, points = side._mesh(u, mesh)
        readings[label] = sorted(set(tuple(round(v, 5) for v in p) for p in points))
    return readings


def pose(u, actor, row, xyz, scale):
    actor.modify()
    require(actor.set_actor_location(u.Vector(*xyz), False, True), 'Cannot move '+row['label'])
    actor.set_actor_scale3d(u.Vector(*scale))
    t = proof.transform(actor.get_actor_transform())
    require(math.dist(t[0],xyz)<.001 and math.dist(t[2],scale)<.00001
            and math.dist(t[1],row['transform'][1])<.00001,'Incorrect pose '+row['label'])
    row['transform'] = row['components'][0]['transform'] = t


def install(u, actor, row, mesh):
    c = actor.get_component_by_class(u.StaticMeshComponent)
    mat = c.get_material(0)
    actor.modify()
    c.modify()
    require(c.set_static_mesh(mesh), 'Cannot install '+row['label'])
    if c.get_material(0) != mat:
        c.set_material(0,mat)
    row['components'][0]['mesh'] = mesh.get_path_name()


def reorder(u, actors, scene, expected, out):
    removed = []
    for path,row in list(expected.items()):
        if row['label'] in rooms.RETIRED:
            require(actors.destroy_actor(scene.pop(path)), 'Could not retire '+path)
            removed.append(path)
            del expected[path]
            continue
        affine = rooms.edit(row['label'],row['tags'])
        if affine:
            xyz,_,scale = row['transform']
            require(len(row['components'])==1 and row['components'][0]['transform']==row['transform'],
                    'Local transform in '+row['label'])
            pose(u,scene[path],row,rooms.point(xyz,affine),[scale[0]*affine[2],scale[1]*affine[3],scale[2]])
    require(len(removed)==len(rooms.RETIRED),'Missing retired actors')

    h = base.hardware
    parts,labels = rooms.assemblies(base,out)
    glb,meta = h.export_hardware(out,parts)
    meshes = h.geometry.import_geometry(u,NAMESPACE+'/Plant',glb,meta)
    materials = {}
    for key,label in labels.items():
        path, = [p for p,r in expected.items() if r['label']==label]
        materials[key] = scene[path].get_component_by_class(u.StaticMeshComponent).get_material(0)
        meta[key]['actor'] = path
    for old in (False,True):
        group = [k for k in parts if k.startswith('Old')==old]
        def select(collection):
            return {key.removeprefix('Old'):collection[key] for key in group}
        lods = h.finish_meshes(u,select(meshes),select(materials),select(meta))
        for key in group:
            path = meta[key]['actor']
            install(u,scene[path],expected[path],meshes[key])
            meta[key].update(mesh=meshes[key].get_path_name(),lods=lods[key.removeprefix('Old')])
    return removed,meta


def exterior(u, scene, expected, data):
    changes = {}
    for path,row in expected.items():
        name = row['label'].split(' · ')[0]
        if name in side.EDIT:
            c = scene[path].get_component_by_class(u.StaticMeshComponent)
            require(row['components'][0]['transform']==[[0,0,0],[0,0,0,1],[1,1,1]], 'Expected world coordinates')
            mesh = side._write(u,c.get_editor_property('static_mesh'),name,rooms.SITE,
                               adapt=rooms.outside,namespace=NAMESPACE+'/Side')
            install(u,scene[path],row,mesh)
            changes[name] = path
    require(set(changes)==side.EDIT,'Missing walkway or verge')
    clear = runpy.run_path(str(HERE/'garden-gate-clear.py'))['filter_roots']
    roots = {}
    for path,c,rows in side._roots(u,scene):
        indices = [i for i,x,y,_ in rows if side._in_path(x,y-rooms.DOOR)]
        if indices:
            record = clear(c,scene[path],indices)
            row, = expected[path]['components']
            require(all(row[k]==v for k,v in record['before'].items()),'Changed original vegetation')
            row.update(record['after'])
            roots[path] = len(indices)

    store = fittings.sibling('dom-drevnik-import')
    batch = fittings.sibling('dom-woodcourt-import').batch
    spec = rooms.SITE['firewoodRack']
    body, = [p for p,r in expected.items() if r['label']=='Firewood store | walking collision']
    pose(u,scene[body],expected[body],(*side._plan(spec['centerMm']),spec['baseMm']/10+spec['heightMm']/20),
         [spec['depthMm']/1000,spec['widthMm']/1000,spec['heightMm']/1000])
    parts = {}
    for key in ('Frame','Paving','Roof'):
        label = 'Dom / Drevník / '+('Stojan a strecha' if key=='Frame' else key)
        path, = [p for p,r in expected.items() if r['label']==label]
        c = scene[path].get_component_by_class(u.StaticMeshComponent)
        part = batch(data['parts'][key])
        mesh = fittings.create_mesh(u,NAMESPACE,c.get_editor_property('static_mesh'),key,part,c.get_material(0))
        install(u,scene[path],expected[path],mesh)
        parts[key] = dict(actor=path,mesh=mesh.get_path_name(),triangles=len(part.tris))
    logs = store.repack(u,scene,expected,spec)
    return dict(approach=changes,roots=roots,body=body,wood=parts,billets=logs)


def metadata(out, content, original, measured):
    final = out/'final-geometry'
    final.mkdir(exist_ok=False)
    shutil.copyfile(out/'geometry/scene.json',final/'scene.json')
    before = json.loads((out/'rooms-before.json').read_bytes())
    summary = {}
    for name in ('walking','hidden-collision','dom-fittings','viewpoints'):
        path = content/'Data'/(name+'.json')
        source = path.read_bytes()
        doc = json.loads(source)
        if name in ('walking','hidden-collision'):
            require(source==(out/'geometry'/path.name).read_bytes(),'Stale collision data')
            summary.update(rooms.walk_bounds(doc,original,before,measured))
        elif name=='dom-fittings':
            summary['fittings'] = rooms.fittings_data(doc)
        else:
            summary['views'] = rooms.viewpoints(doc)
        visual.save(path,doc)
        if name in ('walking','hidden-collision'):
            shutil.copyfile(path,final/path.name)
    return summary


def revise(u, actors, levels, out, content, baseline, original):
    files = {Path(__file__).name,'dom_rooms.py','dom_door.py','dom_facade.py','dom_side_approach.py',
             'dom_fittings.py','dom_fittings_geometry.py','dom-woodcourt-import.py','dom-drevnik-import.py',
             'dom_woodpile.py','dom-drevnik-export.mjs','garden-gate-clear.py','dom_kitchen_air.py',
             'dom-core-import.py','dom_core.py','dom_core_service.py','dom-boiler-import.py','dom_boiler_walking.py',
             'dom_boiler_flue.py','visual-upgrade-import.py','performance-optimize.py','performance_scene_policy.py',
             'interior-textiles-utility.py',*base.hardware.PIPELINE_FILES}
    pins = {f:visual.sha(HERE/f) for f in files}
    data = json.loads((out/MODEL).read_bytes())
    sources = {**{k:visual.sha(visual.ROOT/k) for k in rooms.SOURCES}, **data['sources']}
    require(all(visual.sha(visual.ROOT/k)==v for k,v in sources.items()),'Stale room inputs')
    previous = fittings.verify(u)
    expected = deepcopy(original)
    scene = {a.get_path_name():a for a in actors.get_all_level_actors()}
    side.capture(u,scene,out,'before')
    removed,plant = reorder(u,actors,scene,expected,out)
    yard = exterior(u,scene,expected,data)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE,only_if_is_dirty=True,recursive=True),'Cannot save rooms')
    visual.verify_witness(expected,visual.witness(u, actors),[])
    del scene
    require(levels.save_current_level(),'Cannot save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),'Cannot reload Dom')
    after = visual.witness(u,actors)
    if expected!=after:
        visual.save(out/'dom2-reload-diff.json',{p:[expected.get(p),after.get(p)]
                    for p in expected.keys()|after.keys() if expected.get(p)!=after.get(p)})
    visual.verify_witness(expected,after,[])
    visual.save(out/'dom2-reloaded-witness.json',after)
    measured = measure(u,actors)
    visual.save(out/'rooms-after.json',measured)
    side.capture(u,{a.get_path_name():a for a in actors.get_all_level_actors()},out,'after')
    changes = metadata(out,content,original,measured)
    bindings = fittings.verify(u)
    require(bindings['verifiedActors']==previous['verifiedActors']==537 and
            bindings['verifiedSwitches']==previous['verifiedSwitches']==15,'Changed fitting inventory')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    updates = ['Data/'+name+'.json' for name in ('viewpoints','walking','hidden-collision','dom-fittings')]
    changed_assets = sorted([visual.MAP_FILE,*updates,*assets])
    require(assets and all(p.startswith(NAMESPACE.removeprefix('/Game/')+'/') for p in assets)
            and not baseline.keys()-final.keys() and sorted(f for f,h in final.items() if baseline.get(f)!=h)==changed_assets,
            'Unexpected authoring change')
    require(all(visual.sha(HERE/k)==h for k,h in pins.items())
            and all(visual.sha(visual.ROOT/k)==v for k,v in sources.items()),'Inputs changed while editing')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed_assets,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),verifiedReloadedActors=len(after),
        addedActors=[],removedActors={k:original[k]['label'] for k in removed},changedActors=sorted(k for k in expected if original[k]!=expected[k]),
        bindings=bindings,productHashes=sources,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json','dom2-reloaded-witness.json',
                   'rooms-before.json','rooms-after.json','side-before.json','side-after.json','side-grass-before.json',
                   'side-grass-after.json',MODEL)},
        passes=[dict(kind='rooms',geometry=plant,exterior=yard,metadata=changes)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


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
    require(baseline[visual.MAP_FILE] == R18_MAP and visual.inventory(content) == baseline
            and not (out/'visual-package.json').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R18 donor')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6834, 'Incomplete R18 scene')
    visual.audit(u, actors, out, original)
    visual.save(out/'rooms-before.json', measure(u, actors))
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        visual.save(out/'rooms-survey.json', survey(u, actors))
    else:
        revise(u, actors, levels, out, content, baseline, original)


if __name__ == '__main__':
    main()
