"""Illustrative front gardens for the three detailed cottages, in Unreal centimetres."""
from collections import defaultdict
import importlib.util
import json
import math
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parents[2]
YARDS = ROOT/'output/unreal/exterior-context-yard-20261002-r28-study/yard-layout.json'
BUILDINGS = ROOT/'output/unreal/exterior-buildings-20260926-r2/building-plan.json'
TAG = 'BreziPhotoCottageGardens'
TURF = '/Game/Brezi/Photoreal/Lawn/Textures/T_Grass004_albedo_2494e4ea560c'
SOIL = '/Game/Brezi/ContextYardSoftCoherence20261002R38/Materials/'


def helper(name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), Path(__file__).with_name(name+'.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


G = helper('exterior-photo-planting')
E = helper('visual-upgrade-exterior')
require = G.require


def ring_clearance(x, y, ring):
    inside = False
    closest = float('inf')
    for (a,b), (c,d) in zip(ring, ring[1:]):
        dx,dy = c-a,d-b
        if (b > y) != (d > y) and x < (c-a)*(y-b)/(d-b)+a:
            inside = not inside
        t = max(0.,min(1.,((x-a)*dx+(y-b)*dy)/max(dx*dx+dy*dy,1e-10)))
        closest = min(closest,math.hypot(x-a-t*dx,y-b-t*dy))
    return -closest if inside else closest


def polygon_rings(geometry):
    rings = geometry['coordinates']
    return [rings[0]] if geometry['type']=='Polygon' else [p[0] for p in rings]


def layout():
    yard_data = json.loads(YARDS.read_text())
    buildings = json.loads(BUILDINGS.read_text())['buildings']
    groups = defaultdict(list)
    turf = []
    reserved = []
    for index,yard in enumerate(yard_data['yards']):
        ident = yard['buildingSourceId']
        require(min(yard['maskDistancesCm'].values()) > 2400, 'Recheck neighboring road or parcel clearance')
        face = yard['entrance']
        o = face['edgeOriginCm']
        t,n = face['tangent'],face['outward']
        length = face['edgeLengthCm']
        home = next(b for b in buildings if b['id']==ident)
        ground = sum(home['groundRangeCm'])/2
        feet = [r[0] for b in buildings for r in b['polygonsCm']
                if any(math.dist(v,o)<5000 for v in r[0])]
        hard = [r for surface in yard_data['surfaces'] if surface['role'] in ('entry_walk','service_court','worn_edge')
                and surface['buildingSourceId']==ident for r in polygon_rings(surface['domainCm'])]
        old = [p for p in yard_data['planting'] if p['buildingSourceId']==ident]
        rng = random.Random(94823+index)
        def xy(s,d):
            return (o[0]+t[0]*s+n[0]*d, o[1]+t[1]*s+n[1]*d)
        def place(kind,s,d,h):
            x,y = xy(s,d)
            radius = h*(.69 if kind=='orchard' else .81 if kind in ('shrub','shoot') else .60)
            if any(ring_clearance(x,y,ring) < radius+16 for ring in feet+hard):
                return False
            if any(math.hypot(x-p['positionCm'][0],y-p['positionCm'][1]) <
                   .56*(radius+p['radialEnvelopeCm']) for p in old):
                return False
            if any(math.hypot(x-rx,y-ry)<.53*(radius+rr) for rx,ry,rr in reserved):
                return False
            groups[kind].append((x,y,ground,h,rng.uniform(0,360)))
            reserved.append((x,y,radius))
            return True

        # Keep low groups beneath the sill line. Leave the left-hand door open.
        for s in range(243, int(length-45), 39):
            place(rng.choice(('shrub','tussock','plume')),s+rng.uniform(-9,9),
                  rng.uniform(75,148),rng.uniform(35,68))
        # Two offset mixed hedge runs frame each drive. Ends descend to lawn level.
        flank = length + (203,225,205)[index]
        for start,finish in ((-565,-138),(33,(598,500,450)[index])):
            depth = start
            while depth < finish:
                profile = math.sin(math.pi*(depth-start)/(finish-start))
                place(rng.choice(('shrub','shrub','shoot')),flank+rng.uniform(-26,26),depth,
                      89+58*profile+rng.uniform(-8,7))
                depth += rng.uniform(76,100)
        # An informal outer group across one corner, clear of the access court.
        for ds,dd,kind,h in ((0,0,'shrub',71),(64,12,'shoot',89),(-65,37,'plume',71),
                             (100,61,'tussock',44),(-86,91,'tussock',38),(36,92,'plume',66)):
            place(kind,length*.85+ds,725+dd,h*rng.uniform(.9,1.1))
        # A small open orchard crown sits off one gable, leaving the street view through the front.
        for s,d in ((-365,-165),(-430,-375),(length+475,-255),(length+415,550)):
            if place('orchard',s,d,(352,406,320)[index]):
                break
        center = xy(length*.5,170)
        turf.append((center[0],center[1],t[0],t[1],n[0],n[1],length*.5+520,970))
    require(len(turf)==3 and len(groups['orchard'])==3 and len(groups['shrub'])>=16, 'Cottage planting layout incomplete')
    return groups,turf


def turf_material(u,source,namespace,plots):
    """Both contiguous backdrop meshes receive the same world-space scan and mask."""
    path = namespace+'/CottageGardens/M_'+source.get_name().removeprefix('M_')
    assets,lib = u.EditorAssetLibrary,u.MaterialEditingLibrary
    require(not assets.does_asset_exist(path), 'Cottage turf already exists')
    m = assets.duplicate_asset(source.get_path_name(),path)
    w = E.Writer(u,namespace)
    p = w.node(m,'turf-world-cm',u.MaterialExpressionWorldPosition)
    # The scan covers about two metres. Rotate its axes and offset the secondary
    # sample to keep broad areas of grass from repeating the little brown patches.
    a = w.custom(m,'turf-grain-scale','return float2(P.x*.91+P.y*.414,-P.x*.414+P.y*.91)/196.;',{'P':(p,'')},2)
    b = w.custom(m,'turf-grain-offset','return float2(P.y*.92-P.x*.392,P.x*.92+P.y*.392)/258.+.33;',{'P':(p,'')},2)
    tex = assets.load_asset(TURF)
    require(tex,'Missing Grass004 grass photograph')
    def sample(uv,role):
        node = w.node(m,role,u.MaterialExpressionTextureSample,texture=tex,
                      sampler_type=u.MaterialSamplerType.SAMPLERTYPE_COLOR,
                      sampler_source=u.SamplerSourceMode.SSM_WRAP_WORLD_GROUP_SETTINGS)
        require(lib.connect_material_expressions(uv,'',node,'UVs'),'Cottage turf UV connection failed')
        return (node,'RGB')
    code = ['float mask=0.; float2 delta,shape;']
    for x,y,tx,ty,nx,ny,sr,dr in plots:
        code.append('delta=P.xy-float2(%.3f,%.3f); shape=float2(dot(delta,float2(%.8f,%.8f))/%.4f,dot(delta,float2(%.8f,%.8f))/%.4f);'
                    'mask=max(mask,1.-smoothstep(.48,1.24,length(shape)));' % (x,y,tx,ty,sr,nx,ny,dr))
    code.append('float blend=.5+.35*sin(P.x*.006+P.y*.003)*sin(P.y*.004-P.x*.002);'
                'float3 grass=lerp(A,B,blend); float lum=dot(grass,float3(.2126,.7152,.0722));'
                'grass=lerp(lum.xxx,grass,.40)*float3(.63,.62,.52); return lerp(Original,grass,mask*.78);')
    color = w.custom(m,'feathered-cottage-lawns','\n'.join(code),{
        'P':(p,''), 'A':sample(a,'grass-photo-a'),'B':sample(b,'grass-photo-b'), 'Original':w.input(m,'BASE_COLOR')},3)
    w.out(color,'BASE_COLOR')
    require(not list(lib.recompile_material(m)) and assets.save_loaded_asset(m,False), 'Cottage turf shader failed')
    return m


def apply(u,actors,output,namespace):
    groups,turf = layout()
    assets = u.EditorAssetLibrary
    all_actors = actors.get_all_level_actors()
    require(not any(a.actor_has_tag(TAG) for a in all_actors), 'Cottage planting already installed')
    report = {'stage':'cottage-gardens','groups':{},'addedActors':[],'bindings':[]}
    cache = {}
    for actor in all_actors:
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if not c.is_visible() or c.get_editor_property('hidden_in_game') or not c.get_editor_property('render_in_main_pass'):
                continue
            for slot in range(c.get_num_materials()):
                original=c.get_material(slot)
                if not original or original.get_path_name().split('.')[0] not in (
                        SOIL+'M_backdrop_soft_r38', SOIL+'M_substrate_soft_r38'):
                    continue
                before=original.get_path_name()
                if before not in cache: cache[before]=turf_material(u,original,namespace,turf)
                c.set_material(slot,cache[before])
                report['bindings'].append(dict(actor=actor.get_path_name(),component=c.get_path_name(),
                                               slot=slot,before=before,after=cache[before].get_path_name()))
    require(len(cache)==2,'Cottage lawn ground coverage incomplete')
    patch = u.load_class(None,'/Script/BreziTwin.BreziVegetationPatch')
    for kind,rows in groups.items():
        mesh_path,slots = G.LIBRARY[kind]
        mesh = assets.load_asset(mesh_path)
        mats = [assets.load_asset(p) for p in slots]
        require(patch and mesh and all(mats),'Missing cottage plant asset '+kind)
        a = actors.spawn_actor_from_class(patch,u.Vector(),u.Rotator())
        a.set_actor_label('Cottage gardens | '+kind)
        a.set_editor_property('tags',['BreziGenerated','BreziVisualUpgrade20261008',TAG])
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('generate_overlap_events',False)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('affect_distance_field_lighting',False)
        c.set_component_tick_enabled(False)
        require(c.set_static_mesh(mesh) and c.get_num_materials()==len(slots), 'Cottage plant mesh slots differ')
        for slot,mat in enumerate(mats):c.set_material(slot,mat)
        c.set_cull_distances(*( (16000,22000) if kind=='orchard' else (8500,11500)))
        box = mesh.get_bounding_box()
        poses=[G.plant_transform(u,(x/100.+15.2,10.8-y/100.,z,height,rot),box) for x,y,z,height,rot in rows]
        require(len(c.add_instances(poses,True,False,False))==len(rows), 'Lost cottage plant instance')
        a.synchronize_instance_bounds()
        path=a.get_path_name()
        report['addedActors'].append(path)
        report['groups'][path]=len(rows)
    return report


def verify(u,actors,report):
    all_actors = actors.get_all_level_actors()
    groups = {a.get_path_name():a for a in all_actors if a.actor_has_tag(TAG)}
    require(set(groups)==set(report['addedActors']), 'Saved cottage plant census differs')
    for path,a in groups.items():
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c.get_instance_count()==report['groups'][path] and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,
                'Saved cottage plant group differs')
    comps={c.get_path_name():c for a in all_actors for c in a.get_components_by_class(u.StaticMeshComponent)}
    for b in report['bindings']:
        require(comps[b['component']].get_material(b['slot']).get_path_name()==b['after'],'Saved cottage turf differs')
