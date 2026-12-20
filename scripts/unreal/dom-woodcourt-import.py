"""Extend the R15 firewood store inside the right front fence."""
from datetime import datetime, timezone
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_fittings as fittings
import dom_side_approach as side

visual = fittings.sibling('visual-upgrade-import')
require = visual.require
NAMESPACE = visual.NAMESPACE + '/Dom2/Woodcourt'
R15_MAP = '7ed5ac45d5b0dcc1a7c808c96a560e8374b4561a08462887e4199aac121a4938'
FENCE = {'DOM_01829', 'DOM_01831', 'VU_Clipped_DOM_01831', 'DOM_01833', 'DOM_01834', 'DOM_01832'}


def capture(u, scene, out, stage):
    records = {}
    for path, actor in scene.items():
        name = actor.get_actor_label().split(' · ')[0]
        if name not in FENCE:
            continue
        c = actor.get_component_by_class(u.StaticMeshComponent)
        asset = c.get_editor_property('static_mesh')
        dynamic, points = side._mesh(u, asset)
        _, triangles, _ = u.GeometryScript_MeshQueries.get_all_triangle_indices(dynamic, False)
        faces = [(v.x, v.y, v.z) for v in u.GeometryScript_List.convert_triangle_list_to_array(triangles)]
        records[name] = dict(actor=path, asset=asset.get_path_name(), levels=asset.get_num_lods(),
                             points=points, faces=faces)
    require(records.keys() == FENCE, 'Missing front corner')
    visual.save(out/('fence-'+stage+'.json'), records)


VIEWS = [
    dict(id='woodcourt', label='Drevník do L', eyeCm=[1335,352,184], targetCm=[1405,666,65],
         horizontalFovDegrees=76, walking=False),
    dict(id='chopping-block', label='Klát so sekerou', eyeCm=[1313,455,96], targetCm=[1359,580,47],
         horizontalFovDegrees=58, walking=False),
    dict(id='front-privacy', label='Plný plot pri pracovni', eyeCm=[1520,1210,156], targetCm=[1405,780,91],
         horizontalFovDegrees=65, walking=False),
]


def batch(parts):
    result = fittings.geo.Batch()
    for part in parts:
        start = len(result.vertices)
        result.vertices.extend(part['points'])
        result.tris.extend(tuple(start+i for i in tri) for tri in part['faces'])
        result.colors.extend([part['color']]*len(part['points']))
        # Pick the least foreshortened UV plane for each face. A fixed world
        # projection collapses the ends of the posts and slats onto a line.
        uv = [None]*len(part['points'])
        for tri in part['faces']:
            a,b,c = (part['points'][i] for i in tri)
            p,q = ([x-y for x,y in zip(v,a)] for v in (b,c))
            normal = [p[i-2]*q[i-1]-p[i-1]*q[i-2] for i in range(3)]
            axis = max(range(3),key=lambda j:abs(normal[j]))
            require(abs(normal[axis])>1.e-8,'Degenerate woodcourt triangle')
            for i in tri:
                v = part['points'][i]
                uv[i] = uv[i] or (v[1 if axis==0 else 0]/100., -v[1 if axis==2 else 2]/100.)
        require(all(uv),'Unused vertices in woodcourt')
        result.uv.extend(uv)
    return result


def front_fence(u, scene, expected, before, spec):
    # The left and right slats are one actor. Keep the left triangles, posts,
    # curb, two concealed horizontal rails and collision. Replace only 27 slats.
    row = before['DOM_01829']
    actor = scene[row['actor']]
    c = actor.get_component_by_class(u.StaticMeshComponent)
    xyz = row['points']
    keep = [i for i,p in enumerate(xyz) if p[0]<0]
    index = {n:i for i,n in enumerate(keep)}
    left = [[index[i] for i in f] for f in row['faces'] if f[0] in index]
    require(len(keep)==504 and len(left)==252 and len(row['faces'])==576, 'Unexpected slat topology')
    part = batch([dict(points=[xyz[n] for n in keep],faces=left,color=[1.,1.,1.,1.])])
    a,b = map(side._plan, spec['points'])
    s = spec['style']
    require(spec['treatment']=='SOLID_ALUMINIUM' and a==(1284.,780.) and b[1]==a[1], 'Wrong fence')
    x0,x1,y = a[0],b[0],a[1]
    mid = (x0+x1)/2
    half = s['solidPanelDepthMm']/20
    reveal = s['solidPanelJointMm']/20
    bottom,top = -3.5+s['curbHeightMm']/10, -3.5+s['proposedHeightMm']/10
    for start,end in ((x0,mid-reveal),(mid+reveal,x1-reveal)):
        part.box('graphite',(start,y-half,bottom),(end,y+half,top),.09)
    part.box('graphite',(x0,y-half-1.2,top-1.4),(x1,y+half+1.2,top+1.4),.15)
    target = fittings.create_mesh(u,NAMESPACE,c.get_editor_property('static_mesh'),'FrontFence',part,c.get_material(0))
    actor.modify()
    c.modify()
    require(c.set_static_mesh(target), 'Cannot install solid front panels')
    expected[row['actor']]['components'][0]['mesh'] = target.get_path_name()
    return row['actor']


def revise(u, actors, levels, scene, out, content, baseline, original, prefix):
    from copy import deepcopy
    from math import cos, sin, radians
    files = [Path(__file__).name,'dom_side_approach.py','dom_fittings.py','dom_fittings_geometry.py',
             'visual-upgrade-import.py','performance-optimize.py','performance_scene_policy.py',
             'interior-textiles-utility.py','garden-firewood-import.py','dom-woodcourt-export.mjs']
    pins = {f:visual.sha(HERE/f) for f in files}
    product = json.loads(side.SOURCE.read_bytes())
    payload = out/'assets/woodcourt/model.json'
    data = json.loads(payload.read_bytes())
    require(all(visual.sha(visual.ROOT/k)==v for k,v in data['sources'].items()),'Outdated woodcourt geometry')
    previous = fittings.verify(u)
    expected = deepcopy(original)
    front = front_fence(u, scene, expected, json.loads((out/'fence-before.json').read_bytes()), data['fence'])
    frame, = [scene[k] for k,r in original.items() if r['label']=='Dom / Drevník / Stojan a strecha']
    donor = frame.get_component_by_class(u.StaticMeshComponent)
    colors = u.EditorAssetLibrary.load_asset(visual.NAMESPACE+'/Dom2/Fittings/M_Fittings.M_Fittings')
    require(colors and donor.get_material(0).get_name()=='M_WoodStoreAnthracite','Missing finishes')
    wood = visual.module('garden-firewood-import.py')
    wood.TAG = 'DomWoodcourt'
    detail = {}
    for key,parts in data['parts'].items():
        mat = donor.get_material(0) if key=='ReturnFrame' else colors
        part = batch(parts)
        mesh = fittings.create_mesh(u,NAMESPACE,donor.get_editor_property('static_mesh'),key,part,mat)
        actor,c = wood.place(u, actors,'Dom / Drevník / '+key,[0.,0.,0.])
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        require(c.set_static_mesh(mesh), 'Cannot bind '+key)
        c.set_material(0,mat)
        detail[key] = dict(actor=actor.get_path_name(),mesh=mesh.get_path_name(),triangles=len(part.tris))
    arm, block = product['returnRack'],product['choppingBlock']
    ground = product['firewoodRack']['baseMm']/10
    x,y = side._plan(block['centerMm'])
    d,h = block['diameterMm']/10,block['heightMm']/10
    yaw = -block['axeYawDeg']
    axis = radians(yaw)
    reach = block['axeLengthMm']*cos(radians(block['axeLiftDeg']))/10
    height = product['firewoodRack']['heightMm']/10
    hulls = {}
    for key,center,size,angle in [
        ('ReturnBody',[*side._plan(arm['centerMm']),ground+height/2],[arm['widthMm']/10,arm['depthMm']/10,height],0),
        ('BlockBody',[x,y,ground+h/2],[d,d,h],0),
        ('Handle',[x+reach*.7*cos(axis),y+reach*.7*sin(axis),ground+h+29],[reach*.62,6,25],yaw),
    ]:
        path = wood.add_hull(u, actors, dict(center=center,size=size,yaw=angle))
        actor, = [a for a in actors.get_all_level_actors() if a.get_path_name()==path]
        actor.set_actor_label('Dom / Drevník / '+key)
        c = actor.get_component_by_class(u.StaticMeshComponent)
        if key=='BlockBody':
            require(c.set_static_mesh(u.EditorAssetLibrary.load_asset('/Engine/BasicShapes/Cylinder.Cylinder')),
                    'Cannot shape chopping block collision')
        require(c.get_collision_enabled()==u.CollisionEnabled.QUERY_ONLY and
                c.get_collision_response_to_channel(u.CollisionChannel.ECC_PAWN)==u.CollisionResponseType.ECR_BLOCK,
                'Missing walking collision for '+key)
        hulls[key] = path

    views = 'Data/viewpoints.json'
    cameras = json.loads((content/views).read_bytes())
    require(len(cameras['views'])==52 and not {v['id'] for v in cameras['views']}.intersection(v['id'] for v in VIEWS),
            'Unexpected viewpoints')
    cameras['views'].extend(VIEWS)
    visual.save(content/views,cameras)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE,only_if_is_dirty=True,recursive=True),'Cannot save store')
    added = sorted([row['actor'] for row in detail.values()]+list(hulls.values()))
    before_reload = visual.witness(u, actors)
    require(set(before_reload)==set(expected)|set(added),'Unexpected actor edits')
    for path in added:
        expected[path] = before_reload[path]
    visual.verify_witness(expected,before_reload,[])
    scene.clear()
    require(levels.save_current_level(),'Cannot save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),'Cannot reload Dom')
    after = visual.witness(u,actors)
    visual.save(out/'dom2-reloaded-witness.json',after)
    visual.verify_witness(expected,after,[])
    saved = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    capture(u,saved,out,'after')
    boxes = {}
    for path in added:
        c = saved[path].get_component_by_class(u.StaticMeshComponent)
        center,extent,_ = u.SystemLibrary.get_component_bounds(c)
        boxes[path] = {key:[getattr(center,i)+sign*getattr(extent,i) for i in 'xyz']
                       for key,sign in [('min',-1),('max',1)]}
    visual.save(out/'woodcourt-bounds.json',boxes)
    bindings = fittings.verify(u)
    require(bindings==previous and bindings['verifiedActors']==537,'Changed fittings')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changes = sorted([visual.MAP_FILE,views,*assets])
    require(len(assets)==4 and all(k.startswith(prefix) for k in assets) and not baseline.keys()-final.keys()
            and sorted(k for k in final if baseline.get(k)!=final[k])==changes, 'Unexpected asset change')
    require(all(visual.sha(HERE/f)==h for f,h in pins.items()),'Source changed during execution')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changes,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),verifiedReloadedActors=len(after),
        addedActors=added,removedActors=[],changedActors=[front],bindings=bindings,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json','dom2-reloaded-witness.json',
                   'fence-before.json','fence-after.json','assets/woodcourt/model.json','woodcourt-bounds.json')},
        passes=[dict(kind='woodcourt',geometry=detail,hulls=hulls,views=VIEWS)],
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
    require(baseline[visual.MAP_FILE] == R15_MAP and visual.inventory(content) == baseline
            and not (out/'visual-package.json').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R15 donor')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    original = visual.witness(u, actors)
    require(len(original) == 6826, 'Incomplete R15 scene')
    visual.audit(u, actors, out, original)
    capture(u, scene, out, 'before')
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') != '1':
        revise(u, actors, levels, scene, out, content, baseline, original, prefix)


if __name__ == '__main__':
    main()
