"""Continue the installed arborvitae into a continuous L along the field edge."""
from importlib import util
import hashlib
import math
from pathlib import Path
import random

HERE = Path(__file__).resolve().parent
LEVEL = '/Game/Brezi/Maps/Brezi.Brezi:PersistentLevel.'
SOURCE = '/Game/Brezi/VisualUpgrade/GardenHarvest/Hedge'
TAG = 'BreziFieldArborvitae'
REAR = ((-1611.9919338646765,-1230.41259533943),(1573.146370031269,-1359.2887263690056))
LENGTH = math.dist(*REAR)
TANGENT = tuple((b-a)/LENGTH for a,b in zip(*REAR))
INWARD = (-TANGENT[1],TANGENT[0])
SHRUBS = {'shrub': (2331,14), 'shoot': (2333,8)}
WEST = ((2348,11), (2349,11), (2350,12))
FARM = ((2303,'context_vine_posts',539), (2304,'context_vine_wires',1040))


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def module(name):
    spec=util.spec_from_file_location(name.replace('-','_'), HERE/(name+'.py'))
    m=util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def patch_path(number):
    return LEVEL+'BreziVegetationPatch_'+str(number)


def frame(x,y):
    offset=(x-REAR[0][0],y-REAR[0][1])
    return sum(a*b for a,b in zip(offset,TANGENT)),sum(a*b for a,b in zip(offset,INWARD))


def planting_rows():
    rng=random.Random(601426)
    rows={'Evergreen1':[],'Evergreen2':[],'Evergreen3':[]}
    count=53
    for i in range(count):
        # Leave one ordinary inter-plant spacing to the last western trunk.
        station=71.+(LENGTH-71.-32.)*i/(count-1)+rng.uniform(-1.65,1.65)
        inset=16.+2.2*math.sin(station*.013)+rng.uniform(-1.05,1.05)
        x,y=(REAR[0][a]+TANGENT[a]*station+INWARD[a]*inset for a in (0,1))
        key='Evergreen'+str(1+(i*2+i//5)%3)
        rows[key].append([x,y,-7.3,rng.uniform(0,math.tau),rng.uniform(.92,1.045),
                          rng.uniform(.91,1.055),rng.uniform(.96,1.07)+.008*math.sin(station*.022)])
    return rows


def transform_rows(c):
    rows=[]
    for i in range(c.get_instance_count()):
        t=c.get_instance_transform(i,True)
        rows.append(tuple(round(v,5) for v in (
            t.translation.x,t.translation.y,t.translation.z,
            t.rotation.x,t.rotation.y,t.rotation.z,t.rotation.w,
            t.scale3d.x,t.scale3d.y,t.scale3d.z)))
    return rows


def witness(c):
    mesh=c.get_editor_property('static_mesh')
    return {'mesh':mesh.get_path_name(),'count':c.get_instance_count(),
            'transforms':hashlib.sha256(repr(transform_rows(c)).encode()).hexdigest(),
            'materials':[c.get_material(i).get_path_name() for i in range(c.get_num_materials())]}


def actual_trunks(c):
    return [(r[0],r[1]) for r in transform_rows(c)]


def arc_metrics(points, west_trunks):
    ordered=sorted(points,key=lambda p:frame(*p)[0])
    pitch=[math.dist(a,b) for a,b in zip(ordered,ordered[1:])]
    corner=min(math.dist(ordered[0],p) for p in west_trunks)
    require(len(ordered)==53 and len(west_trunks)==34 and 53.<min(pitch)<=max(pitch)<65.
            and 54.<corner<66. and all(12.<frame(*p)[1]<20. for p in ordered),
            'Rear crowns do not form a continuous run into the existing west hedge')
    return {'planted':len(points),'physicalRunCm':round(LENGTH,3),'minSpacingCm':round(min(pitch),3),
            'maxSpacingCm':round(max(pitch),3),'cornerSpacingCm':round(corner,3),
            'eastEndClearanceCm':round(LENGTH-frame(*ordered[-1])[0],3)}


def apply(u, actors, output, namespace):
    live={a.get_path_name():a for a in actors.get_all_level_actors()}
    require(not any(a.actor_has_tag(TAG) for a in live.values()), 'Rear arborvitae already present')
    old_planting=module('exterior-photo-planting')
    hedge=module('garden-greenhouse-hedge')
    rows=planting_rows()
    western, vineyard, retire, resolved, west_trunks={}, {}, [], {}, []
    material=u.EditorAssetLibrary.load_asset(SOURCE+'/M_EvergreenSprays')
    require(material,'Original two-sided Thuja material missing')
    for key,(number,n) in zip(rows,WEST):
        path=patch_path(number)
        a=live[path]
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        mesh=c.get_editor_property('static_mesh')
        expected=SOURCE+'/Geometry/GardenEvergreens/StaticMeshes/'+key+'_LOD0'
        require(a.actor_has_tag(hedge.TAG) and c.get_instance_count()==n and c.get_material(0)==material and
                mesh.get_path_name().split('.')[0]==expected,'The installed western arborvitae has changed')
        western[path]=witness(c)
        resolved[key]=mesh
        west_trunks+=actual_trunks(c)
    for number,label,n in FARM:
        path=patch_path(number)
        a=live[path]
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(a.get_actor_label()==label and c.get_instance_count()==n,'Unexpected vineyard trellis')
        vineyard[path]=witness(c)
    for key,(number,n) in SHRUBS.items():
        path=patch_path(number)
        a=live[path]
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(a.get_actor_label()=='Photo garden | '+key and a.actor_has_tag(old_planting.TAG) and
                c.get_instance_count()==n and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and
                c.get_editor_property('static_mesh').get_path_name().split('.')[0]==old_planting.LIBRARY[key][0],
                'Refusing to remove unrecognized rear planting')
        require(all(60.<s<LENGTH-40. and 45.<d<75. for s,d in
                    (frame(x,y) for x,y in actual_trunks(c))),
                'The mixed hedge includes growth outside the new crown corridor')
        retire.append(path)
    joins=arc_metrics([r[:2] for group in rows.values() for r in group],west_trunks)
    bank=module('garden-corner-hedge-bank').apply(u,actors,output,namespace)
    for path in retire:
        require(actors.destroy_actor(live[path]),'Cannot retire former rear hedge '+path)
    groups={}
    for key,mesh in resolved.items():
        # Reuse the installed author's native HISM setup, including shadow,
        # culling and bounds. Its temporary editor label and tags are replaced
        # before the actor is saved, so west and rear remain identifiable.
        path=hedge.planting(u,actors,mesh,material,rows[key],key)
        a=next(v for v in actors.get_all_level_actors() if v.get_path_name()==path)
        a.set_actor_label('Field boundary · arborvitae '+key[-1])
        a.set_editor_property('tags',['BreziGenerated','BreziVisualUpgrade20261008',TAG])
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        groups[path]=witness(c)
    return dict(addedActors=[*groups,*bank.get('addedActors',[])],groups=groups,removedActors=retire,
                bindings=bank.get('bindings',[]),renderChanges=bank.get('renderChanges',[]),
                ground=bank,west=western,vineyard=vineyard,spacing=joins,boundary='FENCE-PHYSICAL-REAR',
                material=material.get_path_name())


def verify(u,actors,report):
    live={a.get_path_name():a for a in actors.get_all_level_actors()}
    require(not set(report['removedActors']).intersection(live),'The superseded mixed rear hedge still renders')
    require({p for p,a in live.items() if a.actor_has_tag(TAG)}==set(report['groups']),'Rear hedge census changed')
    for path,evidence in {**report['west'],**report['vineyard'],**report['groups']}.items():
        c=live[path].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c and witness(c)==evidence, 'Saved hedge or agricultural trellis binding differs '+path)
        if path in report['groups']:
            require(c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and
                    c.get_editor_property('cast_shadow') and not c.get_editor_property('can_ever_affect_navigation') and
                    c.get_material(0).get_path_name()==report['material'],'Unexpected new rear hedge component')
    def trunks(collection):
        return [p for k in collection for p in actual_trunks(
            live[k].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent))]
    result=arc_metrics(trunks(report['groups']),trunks(report['west']))
    require(all(abs(result[k]-v)<.01 for k,v in report['spacing'].items()),'Saved rear planting spacing changed')
    result['soil']=module('garden-corner-hedge-bank').verify(u,actors,report['ground'])
    result['vineyardTrellisInstancesPreserved']=sum(v['count'] for v in report['vineyard'].values())
    return result
