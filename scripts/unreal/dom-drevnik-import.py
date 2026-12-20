"""Refit the R16 woodcourt under one continuous L roof, with a paved work area."""
from copy import deepcopy
from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_fittings as fittings
import dom_side_approach as side
import dom_woodcourt_vegetation as vegetation

visual = fittings.sibling('visual-upgrade-import')
woodcourt = fittings.sibling('dom-woodcourt-import')
proof = fittings.sibling('performance-optimize')
require = visual.require
NAMESPACE = visual.NAMESPACE + '/Dom2/Drevnik'
R16_MAP = '32887157801588b55892a87921dce29f1246808db4e586d040c619e1767150b6'
ROOF_VIEW = dict(id='woodcourt-roof', label='Spoločná strecha drevníka',
                 eyeCm=[1370,0,616], targetCm=[1450,493,91], horizontalFovDegrees=70, walking=False)


def repack(u, scene, expected, spec):
    # Keep the six split-beech prototypes, their grain, LODs and instance actors.
    # Seat whole billets in each of the twelve compartments on the new deck.
    stock = fittings.sibling('dom_woodpile')
    require(spec['along']==dict(x=0,y=1) and spec['bays']==6 and spec['depthMm']==970,'Unknown rack geometry')
    x,y = side._plan(spec['centerMm'])
    stock.ROOT = (x+25.5,y,0.)
    stock.DECK = (spec['baseMm']+155)/10
    stock.YAW, stock.SIN, stock.COS = 0., 0., 1.
    stock.POSTS = tuple((spec['widthMm']-80)/10*(i/spec['bays']-.5) for i in range(spec['bays']+1))
    groups = [[] for _ in range(stock.VARIANTS)]
    records = stock.stack()
    for row in records:
        groups[row['index']].append(row)
    require(len({(r['bay'],r['tier']) for r in records})==12, 'Missing firewood')
    instances = []
    for index,records in enumerate(groups):
        path, = [p for p,r in expected.items() if r['label']=='Dom / Drevník / Štiepané drevo %02d'%(index+1)]
        actor = scene[path]
        c = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        row = expected[path]['components'][0]
        require(c and c.get_instance_count()==row['instanceCount']
                and c.get_editor_property('static_mesh').get_name()=='SM_SplitLog_%02d'%index, 'Invalid log group')
        actor.modify()
        c.modify()
        c.clear_instances()
        items = [stock.transform(u,record) for record in records]
        require(list(c.add_instances(items,True,True,False))==list(range(len(items))), 'Incomplete log group')
        actor.synchronize_instance_bounds()
        poses = [proof.instance_value(c,i) for i in range(c.get_instance_count())]
        require(len(poses)==len(items) and all(math.dist(a[0],proof.transform(b)[0])<.001 for a,b in zip(poses,items)),
                'Misplaced billets')
        row.update(instanceCount=len(items),orderedInstanceTransformsSha256=proof.digest(poses))
        instances.append(dict(actor=path,count=len(items),sha256=proof.digest(poses)))
    return instances


def revise(u, actors, levels, scene, out, content, baseline, original, prefix):
    files = [Path(__file__).name,'dom_side_approach.py','dom_fittings.py','dom_fittings_geometry.py',
             'visual-upgrade-import.py','performance-optimize.py','performance_scene_policy.py','dom_woodpile.py',
             'dom-woodcourt-import.py','garden-firewood-import.py','dom-drevnik-export.mjs',
             'garden-gate-clear.py','dom_woodcourt_vegetation.py']
    pins = {f:visual.sha(HERE/f) for f in files}
    product = json.loads(side.SOURCE.read_bytes())
    data = json.loads((out/'assets/drevnik/model.json').read_bytes())
    require(all(visual.sha(visual.ROOT/k)==v for k,v in data['sources'].items()),'Outdated store geometry')
    previous = fittings.verify(u)
    expected = deepcopy(original)
    plants = vegetation.clear(u,scene,expected,out)

    def label(name):
        key, = [p for p,r in original.items() if r['label']==name]
        return key

    def place(path, center, scale, rotation=None):
        actor = scene[path]
        actor.modify()
        require(actor.set_actor_location_and_rotation(u.Vector(*center),rotation or u.Rotator(yaw=0.),False,True),
                'Cannot place '+path)
        actor.set_actor_scale3d(u.Vector(*scale))
        row = expected[path]
        pose = proof.transform(actor.get_actor_transform())
        require(math.dist(pose[0],center)<.001 and math.dist(pose[2],scale)<.00001,'Incorrect placement')
        row['transform'] = row['components'][0]['transform'] = pose

    stem = 'Dom / Drevník / '
    rack, arm = product['firewoodRack'],product['returnRack']
    base = rack['baseMm']/10
    bodies = dict(Long=label('Firewood store | walking collision'),Short=label(stem+'ReturnBody'))
    for path,spec,size in [(bodies['Long'],rack,(rack['depthMm'],rack['widthMm'])),
                           (bodies['Short'],arm,(arm['widthMm'],arm['depthMm']))]:
        place(path,(*side._plan(spec['centerMm']),base+rack['heightMm']/20),
              (size[0]/1000,size[1]/1000,rack['heightMm']/1000))
    block = [label(stem+n) for n in ('BlockAxe','BlockBody','Handle')]
    for path in block:
        (x,y,z),_,scale = original[path]['transform']
        place(path,(x,y,z+base+6.5),scale,scene[path].get_actor_rotation())
    existing = dict(Frame=label(stem+'Stojan a strecha'),ReturnFrame=label(stem+'ReturnFrame'),
                    ReturnLogs=label(stem+'ReturnLogs'))
    place(existing['Frame'],(0.,0.,0.),(1.,1.,1.))
    donor = scene[existing['Frame']].get_component_by_class(u.StaticMeshComponent)
    shell = donor.get_editor_property('static_mesh')
    steel = donor.get_material(0)
    colors = scene[existing['ReturnLogs']].get_component_by_class(u.StaticMeshComponent).get_material(0)
    require(colors.get_name()=='M_Fittings' and steel.get_name()=='M_WoodStoreAnthracite','Missing finishes')
    wood = visual.module('garden-firewood-import.py')
    wood.TAG = 'DomDrevnik'
    detail,added = {},[]
    for key,parts in data['parts'].items():
        mat = colors if key in ('ReturnLogs','Paving') else steel
        part = woodcourt.batch(parts)
        mesh = fittings.create_mesh(u,NAMESPACE,shell,key,part,mat)
        if key in existing:
            actor = scene[existing[key]]
            c = actor.get_component_by_class(u.StaticMeshComponent)
            actor.modify()
            c.modify()
            expected[existing[key]]['components'][0]['mesh'] = mesh.get_path_name()
        else:
            require(key in ('Roof','Paving'),'Unknown additional mesh')
            actor,c = wood.place(u,actors,stem+key,[0.,0.,0.])
            c.set_collision_profile_name('NoCollision')
            c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
            added.append(actor.get_path_name())
        require(c.set_static_mesh(mesh), 'Cannot install '+key)
        c.set_material(0,mat)
        detail[key] = dict(actor=actor.get_path_name(),mesh=mesh.get_path_name(),triangles=len(part.tris))
    logs = repack(u,scene,expected,rack)
    changed = sorted([*existing.values(),*bodies.values(),*block,*plants,*[r['actor'] for r in logs]])
    views = 'Data/viewpoints.json'
    cameras = json.loads((content/views).read_bytes())
    require(len(cameras['views'])==55 and all(v['id']!=ROOF_VIEW['id'] for v in cameras['views']), 'Unexpected cameras')
    cameras['views'].append(ROOF_VIEW)
    visual.save(content/views,cameras)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE,only_if_is_dirty=True,recursive=True),'Cannot save store')
    before = visual.witness(u,actors)
    for path in added:
        expected[path] = before[path]
    visual.verify_witness(expected,before,[])
    scene.clear()
    require(levels.save_current_level(),'Cannot save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),'Cannot reload Dom')
    after = visual.witness(u,actors)
    visual.save(out/'dom2-reloaded-witness.json',after)
    visual.verify_witness(expected,after,[])
    saved = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    vegetation.verify(u,saved,out)
    boxes = {}
    for path in [*existing.values(),*added,*bodies.values(),*block]:
        c = saved[path].get_component_by_class(u.StaticMeshComponent)
        center,extent,_ = u.SystemLibrary.get_component_bounds(c)
        boxes[path] = {key:[getattr(center,i)+sign*getattr(extent,i) for i in 'xyz']
                       for key,sign in [('min',-1),('max',1)]}
    visual.save(out/'drevnik-bounds.json',boxes)
    bindings = fittings.verify(u)
    require(bindings==previous and bindings['verifiedActors']==537,'Changed fittings')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changes = sorted([visual.MAP_FILE,views,*assets])
    require(len(assets)==5 and all(k.startswith(prefix) for k in assets) and not baseline.keys()-final.keys()
            and sorted(k for k in final if baseline.get(k)!=final[k])==changes, 'Unexpected asset change')
    require(all(visual.sha(HERE/f)==h for f,h in pins.items()),'Source changed during execution')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changes,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),verifiedReloadedActors=len(after),
        addedActors=sorted(added),removedActors=[],changedActors=changed,bindings=bindings,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json','dom2-reloaded-witness.json',
                   'woodcourt-grass-before.json','woodcourt-grass-after.json','assets/drevnik/model.json','drevnik-bounds.json')},
        passes=[dict(kind='drevnik',geometry=detail,bodies=bodies,block=block,logs=logs,view=ROOF_VIEW)],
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
    require(baseline[visual.MAP_FILE] == R16_MAP and visual.inventory(content) == baseline
            and not (out/'visual-package.json').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R16 donor')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    original = visual.witness(u, actors)
    require(len(original) == 6832, 'Incomplete R16 scene')
    visual.audit(u, actors, out, original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') != '1':
        revise(u, actors, levels, scene, out, content, baseline, original, prefix)


if __name__ == '__main__':
    main()
