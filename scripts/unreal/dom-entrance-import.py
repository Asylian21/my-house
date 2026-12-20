"""Hand the door and gate together, narrow the approach, separate the outdoor AC units."""
from copy import deepcopy
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_climate as climate
import dom_core as core
import dom_entrance as layout
import dom_fittings as fittings
import dom_side_approach as side

tools = fittings.sibling('dom-rooms-import')
visual, require = tools.visual, tools.require
NAMESPACE = visual.NAMESPACE + '/Dom2/Entrance'
R19_MAP = '365611c453d644709ac7da72d6be6b94df04e6cee33989377ea8f54e9161634f'
GROUND_BODY = 'Office condenser / walking clearance'
STORE = 'Dom / Drevník / '


def update_paving(u, scene, expected, data):
    changes = {}
    for path, row in expected.items():
        name = row['label'].split(' · ')[0]
        if name not in layout.CHANGES and name != STORE+'Paving':
            continue
        c = scene[path].get_component_by_class(u.StaticMeshComponent)
        require(row['components'][0]['transform']==[[0,0,0],[0,0,0,1],[1,1,1]], 'Expected world coordinates')
        old = c.get_editor_property('static_mesh')
        if name == STORE+'Paving':
            part = fittings.sibling('dom-woodcourt-import').batch(data['parts']['Paving'])
            mesh = fittings.create_mesh(u, NAMESPACE, old, 'Paving', part, c.get_material(0))
        else:
            mesh = side._write(u,old,name,layout.SITE,adapt=layout.reshape,namespace=NAMESPACE+'/Side')
        tools.install(u, scene[path], row, mesh)
        changes[name] = path
    require(set(changes) == layout.CHANGES | {STORE+'Paving'}, 'Missing path or verge')
    return changes


def rehang(u, scene, expected, before):
    changed = {}
    for path, row in expected.items():
        name = row['label'].split(' · ')[0]
        xyz, _, scale = row['transform']
        xyz, scale = list(xyz), list(scale)
        if name in layout.HARDWARE:
            require('BreziDoorId=EAST-03' in row['tags'], 'Wrong handle')
            # The vertical handles and round rosettes are symmetric. Keep their finish.
            xyz[1] += 2*layout.AXIS - before[path]['min'][1] - before[path]['max'][1]
        elif name == side.GATE+'WicketHardware':
            # Mirror the local fence axis only. The slab and the moving collision
            # box are symmetric and retain their positive component scales.
            scale[1] *= -1
        elif name in [STORE+k for k in ('BlockAxe','BlockBody','Handle')]:
            xyz[0] += layout.STUMP_MOVE[0]
            xyz[1] += layout.STUMP_MOVE[1]
        else:
            continue
        tools.pose(u,scene[path],row,xyz,scale)
        changed[name] = path
    require(len(changed) == 8, 'Missing wicket, door grip or block')
    return changed


def separate(u, actors, scene, expected, out):
    labels = {row['label']:path for path,row in expected.items()}
    lower, upper = [labels[core.AC+str(i)] for i in (1,2)]
    proxy = labels[core.AC_BOX]
    ground = layout.PAD['topMm'] - layout.AC['officeCenterHeightMm']
    unit, _ = climate.build(ground)
    file = out/'assets/OfficeUnit.glb'
    writer, digest = climate.geo.export(file,dict(OfficeUnit=unit))
    mesh = writer.import_geometry(u,str(file),NAMESPACE+'/Cooling')['OfficeUnit']
    mat = scene[upper].get_component_by_class(u.StaticMeshComponent).get_material(0)
    mesh.set_material(0,mat)
    mesh.set_editor_property('has_navigation_data',False)
    require(mesh.get_num_triangles(0)==len(unit.indices)//3,'Unit topology changed')
    require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save floor unit')
    tools.install(u,scene[upper],expected[upper],mesh)
    bodies = {}
    for actor, surface in ((lower,climate.build()[0]),(upper,unit)):
        origin, box = layout.unit_pose(actor==upper,climate.shell.bounds(surface.vertices))
        tools.pose(u,scene[actor],expected[actor],origin,[1.,1.,1.])
        if actor==lower:
            tools.pose(u,scene[proxy],expected[proxy],box['centerCm'],[v/100 for v in box['sizeCm']])
            bodies[actor] = proxy
        else:
            bodies[actor] = climate.collision(u,actors,box,GROUND_BODY)['actor']
    return dict(bodies=bodies,added=bodies[upper],office=upper,groundMeshSha256=digest)


def metadata(out, content, original, before, measured):
    final = out/'final-geometry'
    final.mkdir(exist_ok=False)
    for file in ('scene.json','hidden-collision.json'):
        shutil.copyfile(out/'geometry'/file,final/file)
    path = content/core.FILE
    require(path.read_bytes()==(out/'geometry/walking.json').read_bytes(), 'Walking baseline differs')
    doc = json.loads(path.read_bytes())
    summary = layout.walk_bounds(doc,original,before,measured)
    visual.save(path,doc)
    shutil.copyfile(path,final/path.name)
    path = content/core.VIEWS
    doc = json.loads(path.read_bytes())
    summary['views'] = layout.views(doc)
    visual.save(path,doc)
    return summary


def revise(u, actors, levels, out, content, baseline, original, before):
    files = [Path(__file__).name,'dom_entrance.py','dom_climate.py','dom_exterior_geometry.py',
             'garden-greenhouse-shell.py','dom-rooms-import.py','dom_rooms.py','dom_core.py',
             'dom_side_approach.py','dom_fittings.py','dom-woodcourt-import.py','dom-drevnik-export.mjs',
             'performance-optimize.py','visual-upgrade-import.py']
    pins = {f:visual.sha(HERE/f) for f in files}
    data = json.loads((out/tools.MODEL).read_bytes())
    sources = {**{k:visual.sha(visual.ROOT/k) for k in layout.SOURCES}, **data['sources']}
    require(all(visual.sha(visual.ROOT/k)==v for k,v in sources.items()),'Stale entrance inputs')
    previous = fittings.verify(u)
    expected = deepcopy(original)
    scene = {a.get_path_name():a for a in actors.get_all_level_actors()}
    side.capture(u,scene,out,'before')
    paving = update_paving(u,scene,expected,data)
    moves = rehang(u,scene,expected,before)
    ac = separate(u,actors,scene,expected,out)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE,only_if_is_dirty=True,recursive=True),'Cannot save entrance')
    current = visual.witness(u,actors)
    added = ac['added']
    require(added not in expected and current[added]['label']=='Dom 2 / '+GROUND_BODY, 'Missing ground collider')
    expected[added] = current[added]
    visual.verify_witness(expected,current,[])
    del scene
    require(levels.save_current_level(),'Cannot save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),'Cannot reload Dom')
    after = visual.witness(u,actors)
    if expected!=after:
        visual.save(out/'dom2-reload-diff.json',{p:[expected.get(p),after.get(p)]
                    for p in expected.keys()|after.keys() if expected.get(p)!=after.get(p)})
    visual.verify_witness(expected,after,[])
    visual.save(out/'dom2-reloaded-witness.json',after)
    measured = tools.measure(u,actors)
    visual.save(out/'entrance-after.json',measured)
    pavement, = [a for a in actors.get_all_level_actors() if a.get_actor_label()==STORE+'Paving']
    _, points = side._mesh(u,pavement.get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh'))
    visual.save(out/'paving-edge.json',[p for p in points if p[1]<166])
    side.capture(u,{a.get_path_name():a for a in actors.get_all_level_actors()},out,'after')
    changes = metadata(out,content,original,before,measured)
    bindings = fittings.verify(u)
    require(bindings == previous and bindings['verifiedActors']==537, 'Changed fitting inventory')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changed = sorted([visual.MAP_FILE,core.VIEWS,core.FILE,*assets])
    require(assets and all(p.startswith(NAMESPACE.removeprefix('/Game/')+'/') for p in assets)
            and not baseline.keys()-final.keys() and sorted(f for f,h in final.items() if baseline.get(f)!=h)==changed,
            'Unexpected authoring change')
    require(all(visual.sha(HERE/k)==h for k,h in pins.items())
            and all(visual.sha(visual.ROOT/k)==v for k,v in sources.items()),'Inputs changed while editing')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),verifiedReloadedActors=len(after),
        addedActors=[added],removedActors=[],changedActors=sorted(k for k in original if original[k]!=expected[k]),
        bindings=bindings,productHashes=sources,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json','dom2-reloaded-witness.json',
                   'entrance-before.json','entrance-after.json','side-before.json','side-after.json','side-grass-before.json',
                   'side-grass-after.json','paving-edge.json',tools.MODEL,'assets/OfficeUnit.glb')},
        passes=[dict(kind='entrance',paving=paving,moved=moves,cooling=ac,metadata=changes)],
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
    require(baseline[visual.MAP_FILE] == R19_MAP and visual.inventory(content) == baseline
            and not (out/'visual-package.json').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R19 project')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u,actors)
    require(len(original)==6831, 'Incomplete R19 scene')
    visual.audit(u,actors,out,original)
    before = tools.measure(u,actors)
    visual.save(out/'entrance-before.json',before)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') != '1':
        revise(u,actors,levels,out,content,baseline,original,before)


if __name__ == '__main__':
    main()
