"""Compression of the living mown blades inside the two wheel paths of the garden gate."""
from importlib import util
from math import cos, radians, sin
from pathlib import Path
from statistics import mean


HERE = Path(__file__).resolve().parent
ORIGINAL = '/Game/Brezi/VisualUpgrade/GardenNatural/Turf/M_MownGrass'
TAG = 'BreziGateGardenTurf'

# UV1 encodes blade identity and true distance from its root, including on the
# density-independent basal grasses used by the Performance preset. A wheel
# releases each leaf into a curve: the buried collar stays put and only the
# free upper blade combs over in the direction of travel.
BEND = """
if (Pressure <= 0.) return Existing;
float t=saturate(Leaf.y), phase=frac(Leaf.x);
float upper=smoothstep(.06,.98,t);
float h=clamp(P.z+6.15,0.,8.);
float lay=Pressure*upper*(.98+.34*phase)*(.25+1.16*h);
float curl=.14*sin(P.y*.037+9.5*phase)+.075*sin(P.x*.054+Tuft*4.);
return Existing+float3(lay*curl,-lay,-.095*Pressure*upper*h);
"""

PIGMENT = """
if (Pressure <= 0.) return Living;
float t=saturate(Leaf.y), age=frac(Leaf.x);
float face=smoothstep(.10,.92,t);
float3 collar=float3(1.09,1.15,1.05);
float3 tip=float3(1.47,1.40,1.18);
float vigor=.90+.10*sin(5.7*age+Tuft*3.7);
return Living*lerp(1.,lerp(collar,tip,.24+.76*face),saturate(Pressure*vigor));
"""

NORMAL = """
if (Pressure <= 0.) return Upright;
float upper=smoothstep(.08,.95,saturate(Leaf.y)),age=frac(Leaf.x);
float3 folded=normalize(float3(.68*Upright.x+.09*(age-.5),.31+.56*Upright.y,.85+.16*abs(Upright.z)));
return normalize(lerp(Upright,folded,Pressure*(.24+.23*upper)));
"""

ROUGHNESS = """
return Dry-Pressure*(.027+.062*smoothstep(.10,.91,saturate(Leaf.y)));
"""


def module(name):
    spec = util.spec_from_file_location(name.replace('-','_'),HERE/(name+'.py'))
    result = util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def require(value,message):
    if not value:
        raise RuntimeError(message)


def material(u,namespace,layout):
    api = module('visual-upgrade-exterior')
    graph = api.Writer(u,namespace)
    target = namespace+'/M_CombedGateFescue'
    mat = u.EditorAssetLibrary.duplicate_asset(ORIGINAL,target)
    require(mat,'Cannot derive the wheel-path grass material')
    mat.modify(True)
    old_roots = api.roots(u,mat)
    nodes = module('garden-natural-grass-r2').roles(u,mat)
    pos = nodes['world-position-cm']
    leaf = nodes['tiller-pigment-and-height']
    tuft = nodes['individual-tuft']
    weight = graph.custom(mat,'wheel-blade-pressure',layout.track_code(),{'P':(pos,'')},1)
    common = {'Leaf':(leaf,''),'Pressure':(weight,'')}
    original = {k:graph.input(mat,k) for k in ('BASE_COLOR','NORMAL','WORLD_POSITION_OFFSET','ROUGHNESS')}
    color = graph.custom(mat,'wheel-bent-leaf-pigment',PIGMENT,
                         dict(common,Living=original['BASE_COLOR'],Tuft=(tuft,'')),3)
    graph.out(color,'BASE_COLOR')
    # The photographed transmitted pigment must follow the exposed side as well.
    require(u.MaterialEditingLibrary.connect_material_expressions(color,'',nodes['thin-leaf-transmission'],'Color'),
            'Cannot connect the laid leaf transmission')
    graph.out(graph.custom(mat,'wheel-combed-canopy-normal',NORMAL,dict(common,Upright=original['NORMAL']),3),'NORMAL')
    graph.out(graph.custom(mat,'wheel-folded-upper-blade',BEND,
              dict(common,Existing=original['WORLD_POSITION_OFFSET'],P=(pos,''),Tuft=(tuft,'')),3),'WORLD_POSITION_OFFSET')
    graph.out(graph.custom(mat,'wheel-leaf-sheen',ROUGHNESS,dict(common,Dry=original['ROUGHNESS']),1),'ROUGHNESS')
    changed = set(original)
    preserved = {k:v for k,v in old_roots.items() if k not in changed}
    require(all(api.roots(u,mat)[k]==v for k,v in preserved.items()),'The grass coverage network changed')
    errors = list(u.MaterialEditingLibrary.recompile_material(mat) or [])
    require(not errors and u.EditorAssetLibrary.save_loaded_asset(mat,False),'Wheel-grass shader failed: '+str(errors))
    return mat,preserved


def populations(u,actors):
    result = {}
    for a in actors.get_all_level_actors():
        if a.actor_has_tag(TAG) and a.get_actor_label().startswith('West garden | '):
            c = a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
            require(c and c.get_instance_count()>0 and c.get_num_materials()==1 and
                    c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and
                    c.get_editor_property('static_mesh').get_num_lods()==3 and
                    not c.get_editor_property('can_ever_affect_navigation'),'Unexpected gate lawn component')
            result[a.get_path_name()]=(a,c)
    require(len(result)==18,'Expected the original 16 mown and two persistent basal grass populations')
    return result


def sample_transform(u,c,index):
    value = c.get_instance_transform(index,False)
    return value[-1] if isinstance(value,tuple) else value


def restage(u,t,weight,basal):
    p = t.translation
    jitter = .5+.5*sin(p.x*1.335+p.y*.783)*cos(p.x*.51-p.y*1.375)
    # Slight rotation around world X keeps the independent individual tuft
    # azimuth. Most of the directional lay is per-blade in the vertex shader,
    # so opposing edges of a multi-root tuft do not rotate far off grade.
    deg = (2.6+1.8*jitter)*weight
    s,c = sin(.5*radians(deg)),cos(.5*radians(deg))
    q = t.rotation
    t.set_editor_property('rotation',u.Quat(c*q.x+s*q.w,c*q.y-s*q.z,c*q.z+s*q.y,c*q.w-s*q.x))
    scale = t.scale3d
    remaining = 1.-weight*((.234 if basal else .315)+.066*jitter)
    t.set_editor_property('scale3d',u.Vector(scale.x,scale.y,scale.z*remaining))
    return remaining


def apply(u,actors,output,namespace):
    layout = module('garden-wheel-layout')
    perf = module('performance-optimize')
    grass = module('garden-natural-grass-native')
    mat,preserved = material(u,namespace,layout)
    groups = {}
    bindings = []
    changes = []
    stats = {'left':[],'right':[],'basal':[],'ordinary':[]}
    counts = {'left':0,'right':0}
    persistent = 0
    for path,(a,c) in populations(u,actors).items():
        require(c.get_material(0).get_path_name().split('.')[0]==ORIGINAL,'Unexpected grass donor at '+path)
        before = [perf.instance_value(c,i) for i in range(c.get_instance_count())]
        policy = grass.detail_policy(a,c)
        basal = not policy['densityScaling']
        persistent += int(basal)
        touched = []
        for i,row in enumerate(before):
            x,y,_ = row[0]
            w = layout.track_weight(x,y)
            if w>.006:
                touched.append((i,w))
        a.modify()
        c.modify()
        cases = {}
        for pos,(index,weight) in enumerate(touched):
            t = sample_transform(u,c,index)
            p=t.translation
            side = 'left' if p.x<layout.CENTER else 'right'
            counts[side]+=1
            remaining = restage(u,t,weight,basal)
            require(c.update_instance_transform(index,t,False,pos==len(touched)-1,True),'Cannot lay native fescue blades')
            if weight>.78:
                stats[side].append(remaining)
                name = 'basal' if basal else 'ordinary'
                stats[name].append(remaining)
                cases.setdefault(side,index)
        old_mat = c.get_material(0).get_path_name()
        c.set_material(0,mat)
        a.synchronize_instance_bounds()
        after = [perf.instance_value(c,i) for i in range(c.get_instance_count())]
        # Reprocessing one native float32 matrix can round its decomposed axes.
        # Every established root and every center outside the pressure stay exact.
        changed = {i for i,(b,v) in enumerate(zip(before,after)) if v!=b}
        require(changed=={i for i,_ in touched} and all(b[0]==v[0] for b,v in zip(before,after)),
                'A turf center or a blade outside the wheel contact was moved')
        modified = (perf.digest(before),perf.digest(after))
        groups[path]=dict(count=len(after),afterDigest=modified[1],movedTufts=len(touched),basal=basal,policy=policy,
                          sampleIndices=cases,mesh=c.get_editor_property('static_mesh').get_path_name())
        row = dict(actor=path,component=c.get_path_name())
        bindings.append(dict(row,slot=0,before=old_mat,after=mat.get_path_name()))
        if touched:
            changes.append(dict(row,before={'orderedInstanceTransformsSha256':modified[0]},
                                after={'orderedInstanceTransformsSha256':modified[1]}))
    require(persistent==2 and min(counts.values())>900 and min(map(len,stats.values()))>300,
            'Insufficient rooted vegetation on one wheel path or detail level')
    means = {k:round(mean(v),4) for k,v in stats.items()}
    require(means['ordinary']<.73 and means['basal']<.80,'Insufficient cut-grass compression')
    return dict(bindings=bindings,renderChanges=changes,groups=groups,addedActors=[],
                pathPressureCounts=counts,coreMeanRemainingHeight=means,material=mat.get_path_name(),
                preservedMaterialRoots=preserved)


def verify(u,actors,report):
    layout = module('garden-wheel-layout')
    perf = module('performance-optimize')
    grass = module('garden-natural-grass-native')
    api = module('visual-upgrade-exterior')
    mat = u.EditorAssetLibrary.load_asset(report['material'])
    nodes = module('garden-natural-grass-r2').roles(u,mat)
    for name,expected in [('wheel-blade-pressure',layout.track_code()),('wheel-bent-leaf-pigment',PIGMENT),
                         ('wheel-folded-upper-blade',BEND),('wheel-combed-canopy-normal',NORMAL),
                         ('wheel-leaf-sheen',ROUGHNESS)]:
        require(nodes[name].get_editor_property('code')==expected,'Saved wheel response differs: '+name)
    require(all(api.roots(u,mat)[k]==v for k,v in report['preservedMaterialRoots'].items()),
            'Saved coverage graph differs')
    sample_count=0
    groups = populations(u,actors)
    require(set(groups)==set(report['groups']),'A private-gate grass population is missing')
    for path,(a,c) in groups.items():
        g=report['groups'][path]
        values=[perf.instance_value(c,i) for i in range(c.get_instance_count())]
        require(len(values)==g['count'] and perf.digest(values)==g['afterDigest'] and
                c.get_material(0)==mat and c.get_editor_property('static_mesh').get_path_name()==g['mesh'] and
                g['policy']==grass.detail_policy(a,c),'Saved grass or detail selection differs: '+path)
        for i in g['sampleIndices'].values():
            x,y,_=values[i][0]
            require(layout.track_weight(x,y)>.78,'Saved wheel sampling point outside live wheel contact')
            sample_count+=1
    return dict(verifiedGrassGroups=len(groups),nativeTuftsPressed=sum(v['movedTufts'] for v in report['groups'].values()),
                preservedRootPositions=sum(v['count'] for v in report['groups'].values()),
                wheelRootCounts=report['pathPressureCounts'],coreMeanRemainingHeight=report['coreMeanRemainingHeight'],
                persistentPerformanceGroups=2,reloadedCoreSamples=sample_count,bladeMaterial=report['material'])
