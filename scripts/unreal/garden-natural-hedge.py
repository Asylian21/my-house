"""Organic crown forms, nursery cohorts and restrained wind lean on the two existing hedge arms."""
import hashlib
from importlib import util
from math import cos, dist, hypot, radians, sin, sqrt
from pathlib import Path
import random


HERE = Path(__file__).resolve().parent
LEVEL = '/Game/Brezi/Maps/Brezi.Brezi:PersistentLevel.BreziVegetationPatch_'
DONOR = '/Game/Brezi/VisualUpgrade/GardenHarvest/Hedge'
ORIGINAL_MATERIAL = DONOR+'/M_EvergreenSprays.M_EvergreenSprays'
GROUPS = ((2348,11),(2349,11),(2350,12),(2351,18),(2352,17),(2353,18))
# Smooth patches of different nursery stock and locally vigorous growth. Boundaries
# share a cohort at the corner, while individual plants still vary within each patch.
HEIGHT_CURVES = (
    ((0,190),(2.3,198),(4.1,179),(6.8,173),(9.1,206),(11.3,218),
     (13.4,193),(15.9,181),(18.2,199),(20.2,190)),
    ((0,194),(1.8,174),(4.1,180),(6.5,202),(8.6,213),(11.2,187),
     (13.6,178),(16.3,203),(18.4,191),(20.9,176),(23.6,203),
     (25.7,218),(28.2,194),(30.3,179),(32.0,188)),
)


def module(name):
    spec = util.spec_from_file_location(name.replace('-','_'), HERE/(name+'.py'))
    value = util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def require(value,message):
    if not value:
        raise RuntimeError(message)


def clamp(x,low,high):
    return max(low,min(high,x))


def sample(cohorts,s):
    for (p,a),(q,b) in zip(cohorts,cohorts[1:]):
        if s <= q:
            t = clamp((s-p)/(q-p),0.,1.)
            return a+(b-a)*t*t*(3.-2.*t)
    return cohorts[-1][1]


def rectangle_distance(lx,ly,width,near,far):
    return hypot(max(0.,abs(lx)-width),max(0.,near-ly,ly-far))


def plan(arm,index,row,stats,layout):
    x,y,z = row[:3]
    a,b = (layout.WEST_FENCE_CM,layout.FIELD_FENCE_CM)[arm]
    dx,dy = b[0]-a[0],b[1]-a[1]
    station = ((x-a[0])*dx+(y-a[1])*dy)/hypot(dx,dy)/100.
    rng = random.Random(348201+arm*99991+round(station*1000.))
    cohort = sample(HEIGHT_CURVES[arm],station)
    # Preserve the trunk on the bank. The top can lean independently with
    # 1-4 degrees of inherited asymmetry and prevailing exposure.
    yaw = rng.uniform(-180.,180.)
    pitch = rng.uniform(-2.9,3.4)+.7*sin(station*.86)
    roll = rng.uniform(-2.8,3.0)+.5*cos(station*.53)
    height = cohort+rng.uniform(-10.8,11.3)
    width = .979+.045*sin(station*1.58+arm*1.73)+rng.uniform(-.067,.087)
    sx = width*rng.uniform(.956,1.075)
    sy = width*rng.uniform(.95,1.075)
    sz = height/stats['bounds'][1][2]
    warm_stock = .45+.23*sin(station*.84+.4+arm*.9)+.12*sin(station*1.75+arm)
    warmth = clamp(warm_stock+rng.uniform(-.24,.24),.025,.97)
    flush = clamp(.18+.43*warmth+(205.-height)*.0028+.085*cos(station*1.19-arm*1.1)+
                  rng.uniform(-.19,.25),.03,.95)
    lx,ly,_ = layout.local_point(x,y,z)
    # Keep an actual walkable aisle beside the greenhouse, including the
    # side-facing sprays and top displacement when a crown leans inward.
    clearance_to_glass = rectangle_distance(lx,ly,95.,-125.,125.)
    max_sway = height*sqrt(sin(radians(pitch))**2+sin(radians(roll))**2)
    cap = (clearance_to_glass-46.-max_sway)/stats['maxRadiusCm']
    sx,sy = min(sx,cap),min(sy,cap)
    radius = stats['maxRadiusCm']*max(sx,sy)+max_sway
    require(min(sx,sy)>.78 and clearance_to_glass-radius>=45.99,'Hedge would enter greenhouse access')
    return dict(index=index, trunk=[x,y,z], rotation=[pitch,yaw,roll], size=[sx,sy,sz],
                pigment=[warmth,flush], station=station, arm=arm,
                height=height, clearance=clearance_to_glass-radius,
                privacy=stats['privacyRadiusCm']*min(sx,sy)-max_sway*.47)


def census(u,actors):
    live = {a.get_path_name():a for a in actors.get_all_level_actors()}
    for i,(number,count) in enumerate(GROUPS):
        path = LEVEL+str(number)
        a = live[path]
        c = a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c and c.get_instance_count()==count and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION
                and c.get_editor_property('cast_shadow') and not c.get_editor_property('can_ever_affect_navigation'),
                'Unexpected living boundary at '+path)
        yield i,path,a,c


def custom(c):
    return [round(float(v),6) for v in c.get_editor_property('per_instance_sm_custom_data')]


def tree_metrics(groups):
    arm_rows = [[],[]]
    for g in groups.values():
        for p in g['planting']:
            arm_rows[p['arm']].append(p)
    minimum_overlap = 1e5
    heights = []
    for arm in arm_rows:
        arm.sort(key=lambda p:p['station'])
        for a,b in zip(arm,arm[1:]):
            minimum_overlap = min(minimum_overlap,a['privacy']+b['privacy']-dist(a['trunk'],b['trunk']))
        heights.append([round(func(p['height'] for p in arm),1) for func in (min,max)])
    corner = sum(arm[0]['privacy'] for arm in arm_rows) - dist(arm_rows[0][0]['trunk'],arm_rows[1][0]['trunk'])
    minimum_overlap = min(minimum_overlap,corner)
    require([len(a) for a in arm_rows]==[34,53] and minimum_overlap>4. and all(b-a>40. for a,b in heights),
            'A hedge arm has lost privacy or distinct plant heights')
    plants = arm_rows[0]+arm_rows[1]
    clearance = min(p['clearance'] for p in plants)
    require(clearance>=45.9,'Insufficient greenhouse service space')
    return dict(plants=87,west=34,field=53,crownHeightRangesCm=heights,
                narrowestCrownOverlapCm=round(minimum_overlap,2),
                conservativeGlassClearanceCm=round(clearance,2),
                pigmentRanges=[[round(func(p['pigment'][i] for p in plants),4) for func in (min,max)] for i in (0,1)])


def apply(u,actors,output,namespace):
    corner = module('garden-corner-hedge')
    layout = module('garden-corner-layout')
    models = module('garden-natural-crowns')
    assets = u.EditorAssetLibrary
    glb,stats = models.prepare(output)
    imported = module('garden-greenhouse-beds').import_geometry(u,namespace+'/Arborvitae',glb,stats)
    groups = {}
    changes = []
    for i,path,a,c in census(u,actors):
        old = c.get_editor_property('static_mesh')
        donor_name = 'Evergreen'+str(1+i%3)+'_LOD0'
        donor_path = DONOR+'/Geometry/GardenEvergreens/StaticMeshes/'+donor_name+'.'+donor_name
        tag = ('BreziWestEvergreenHedge','BreziFieldArborvitae')[i//3]
        require(a.actor_has_tag(tag) and old.get_path_name()==donor_path and c.get_material(0).get_path_name()==ORIGINAL_MATERIAL
                and not custom(c),'Source evergreen cohort differs: '+path)
        before = corner.transform_rows(c)
        name = models.HABITS[i][0]
        mesh = imported[name]
        mesh.set_editor_property('has_navigation_data',False)
        mesh.set_material(0,c.get_material(0))
        require(assets.save_loaded_asset(mesh,False),'Cannot save natural crown')
        plants = [plan(i//3,j,row,stats[name],layout) for j,row in enumerate(before)]
        a.modify()
        c.modify()
        require(c.set_static_mesh(mesh),'Cannot bind new arborvitae')
        c.set_num_custom_data_floats(2)
        for p in plants:
            j = p['index']
            trans = c.get_instance_transform(j,True)
            pitch,yaw,roll = p['rotation']
            trans.set_editor_property('rotation',u.Rotator(roll=roll,pitch=pitch,yaw=yaw).quaternion())
            trans.set_editor_property('scale3d',u.Vector(*p['size']))
            last = j==len(plants)-1
            require(c.update_instance_transform(j,trans,True,last,True),'Cannot update the arborvitae at '+str(j))
            for k,v in enumerate(p['pigment']):
                require(c.set_custom_data_value(j,k,v,last and k==1),'Cannot save botanical pigment')
        a.synchronize_instance_bounds()
        updated = corner.transform_rows(c)
        require(all(row[:3]==pre[:3] for row,pre in zip(updated,before)) and
                all(abs(got-want)<.00001 for got,want in zip(custom(c),[v for p in plants for v in p['pigment']])),
                'Changed established roots or lost botanical data')
        groups[path] = dict(mesh=mesh.get_path_name(),sourceMesh=old.get_path_name(),name=name,
                            planting=plants,transforms=hashlib.sha256(repr(updated).encode()).hexdigest(),
                            custom=custom(c),triangles=mesh.get_num_triangles(0))
        changes.append(dict(actor=path,component=c.get_path_name(),before={'mesh':old.get_path_name()},after={'mesh':mesh.get_path_name()}))
    return dict(renderChanges=changes,groups=groups,metrics=tree_metrics(groups),geometry=stats,sourceMaterial=ORIGINAL_MATERIAL)


def verify(u,actors,report):
    old = module('garden-corner-hedge')
    for _,path,_,c in census(u,actors):
        group = report['groups'][path]
        mesh = c.get_editor_property('static_mesh')
        rows = old.transform_rows(c)
        require(mesh.get_path_name()==group['mesh'] and mesh.get_num_triangles(0)==group['triangles'] and
                hashlib.sha256(repr(rows).encode()).hexdigest()==group['transforms'] and
                c.get_editor_property('num_custom_data_floats')==2 and custom(c)==group['custom'] and
                len(group['custom'])==2*len(rows) and all(list(t[:3])==p['trunk'] for t,p in zip(rows,group['planting'])),
                'Saved crown, established roots or pigment streams differ on '+path)
    metrics = tree_metrics(report['groups'])
    require(metrics==report['metrics'],'Saved crown metric differs')
    return dict(**metrics,crownForms=len(report['geometry']),unchangedRoots=87,pigmentValues=174)
