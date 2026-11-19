"""Continue the established photographic turf through the private western playing lawn."""
from importlib import util
from pathlib import Path
from math import hypot, isclose


def module(name):
    spec=util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    value=util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


r2=module('garden-natural-ground-r2')
layout=module('garden-gate-layout')
corner=module('garden-corner-layout')
require=r2.base.require
DONOR='/Game/Brezi/VisualUpgrade/GardenNatural/PrivateTurf/M_Turf_'
SURVEY_STATIONS=((-1086.5,750.),(-1164.5,690.),(-1008.5,550.),(-1086.5,350.),
                 (-1110.,-145.),(-1045.,-225.),(-975.,-302.),(-910.,-382.),
                 (-1010.,-428.),(-832.,-448.),(-720.,-504.),(-735.,-1010.))


def boundary_normal(line,side):
    (ax,ay),(bx,by)=line
    dx,dy=bx-ax,by-ay
    length=hypot(dx,dy)
    return -side*dy/length,side*dx/length


WEST_INWARD=boundary_normal(corner.WEST_FENCE_CM,-1.)
FIELD_INWARD=boundary_normal(corner.FIELD_FENCE_CM,1.)


def smooth(a,b,x):
    t=min(1.,max(0.,(x-a)/(b-a)))
    return t*t*(3.-2.*t)


def corridor_weight(x,y):
    """World cm; actual parcel/street masks and the recessed greenhouse remain with their components."""
    widen=smooth(85.,230.,-y)
    east=-876.5+481.5*widen
    east_fade=1.-smooth(east-113.*widen-.10,east+1.25,x)
    front=1.-smooth(774.,780.,y)
    dx,dy=x-corner.JUNCTION_CM[0],y-corner.JUNCTION_CM[1]
    west=dx*WEST_INWARD[0]+dy*WEST_INWARD[1]
    field=dx*FIELD_INWARD[0]+dy*FIELD_INWARD[1]
    return east_fade*front*smooth(0.,14.,min(west,field))


CORRIDOR=f"""
float widen=smoothstep(85.,230.,-P.y);
float east=-876.5+481.5*widen;
float eastFade=1.-smoothstep(east-113.*widen-.10,east+1.25,P.x);
float2 fromCorner=P.xy-float2({corner.JUNCTION_CM[0]:.10f},{corner.JUNCTION_CM[1]:.10f});
float westInset=dot(fromCorner,float2({WEST_INWARD[0]:.12f},{WEST_INWARD[1]:.12f}));
float fieldInset=dot(fromCorner,float2({FIELD_INWARD[0]:.12f},{FIELD_INWARD[1]:.12f}));
float playingLawn=eastFade*(1.-smoothstep(774.,780.,P.y))*smoothstep(0.,14.,min(westInset,fieldInset));
region=max(region,playingLawn);
"""


def wheel_code():
    return layout.track_code()


def wheel_contact(x,y):
    return layout.track_weight(x,y)


def contact_input(u,g,m,target,wheel):
    pin=u.CustomInput()
    pin.set_editor_property('input_name','Wheel')
    target.modify()
    target.set_editor_property('inputs',[*target.get_editor_property('inputs'),pin])
    require(u.MaterialEditingLibrary.connect_material_expressions(wheel,'',target,'Wheel'),'Could not bind tyre compression')


def replace(node,source,revised):
    code=node.get_editor_property('code')
    require(code.count(source)==1,'Unexpected installed turf shader shape')
    node.modify()
    node.set_editor_property('code',code.replace(source,revised))


def material(u,src,namespace,key):
    path=namespace+'/Lawn/M_PlayingLawn_'+key
    m=u.EditorAssetLibrary.duplicate_asset(src.get_path_name(),path)
    require(m,'Could not duplicate the private lawn material')
    nodes=r2.nodes(u,m)
    zone=nodes['lawn-blend-world-cm']
    require(nodes['natural-base_color'].get_editor_property('code')==r2.COLOR and
            nodes['natural-specular'].get_editor_property('code')==r2.SPECULAR,'Expected approved garden R2 turf')
    pos=next(n for n in u.MaterialEditingLibrary.get_inputs_for_material_expression(m,zone)
             if isinstance(n,u.MaterialExpressionWorldPosition))
    replace(zone,'return float3(region,phaseWeight,broad);',CORRIDOR+'return float3(region,phaseWeight,broad);')
    g=module('visual-upgrade-exterior').Writer(u,namespace)
    wheel=g.custom(m,'vehicle-grass-contact',wheel_code(),{'P':(pos,'')},1)
    for k in ('natural-base_color','natural-normal','natural-roughness','natural-specular'):
        contact_input(u,g,m,nodes[k],wheel)
    # The turf is compressed, with no exposed soil or tyre-tread print. The
    # photograph, subtle changes to the leaf normal and dielectric response all
    # contribute to the track; straight tracks can be read in grazing sunlight.
    replace(nodes['natural-base_color'],'return lerp(Old,lerp(turf,earth,patch),Zone.x);',
            'return lerp(Old,lerp(turf,earth,patch)*lerp(float3(1.,1.,1.),float3(.952,.933,.910),Wheel),Zone.x);')
    replace(nodes['natural-normal'],'normalize(lerp(lerp(n0,n1,Zone.y),n2,Wear*.34))',
            'normalize(lerp(lerp(lerp(n0,n1,Zone.y),n2,Wear*.34),n,.25*Wheel))')
    replace(nodes['natural-roughness'],'+.021+Zone.z','+.021-.043*Wheel+Zone.z')
    replace(nodes['natural-specular'],'.155-.022*Wear','.155-.022*Wear+.018*Wheel')
    require(not list(u.MaterialEditingLibrary.recompile_material(m)),'Turf shader compilation failed '+key)
    require(u.EditorAssetLibrary.save_loaded_asset(m,False),'Could not save pitch substrate')
    return m


def apply(u,actors,output,namespace):
    bindings=[]
    preserved={}
    for key,(a,c) in r2.base.owners(u,actors).items():
        src=c.get_material(0)
        require(src.get_path_name().split('.')[0]==DONOR+key,'The installed photographic turf binding changed')
        source_graph=module('visual-upgrade-exterior').roots(u,src)
        preserved[key]={k:v for k,v in source_graph.items() if k not in r2.base.ROOT_PROPERTIES}
        m=material(u,src,namespace,key)
        a.modify()
        c.modify()
        c.set_material(0,m)
        bindings.append(dict(actor=a.get_path_name(),component=c.get_path_name(),slot=0,before=src.get_path_name(),after=m.get_path_name()))
    return dict(bindings=bindings,addedActors=[],originalRoots=preserved,
                capturedContactWidthCm=21.,trackGaugeCm=156.,thresholdCenterCm=[-1086.5,780.],
                vehicleType='secondary garden gate',thresholdInsideEdgeYCm=762.5)


def verify(u,actors,report):
    raylib=next(getattr(u,n)for n in dir(u) if n.startswith('GeometryScript') and
                hasattr(getattr(u,n),'find_nearest_ray_intersection_with_mesh'))
    coverage={p:[] for p in SURVEY_STATIONS}
    for key,(actor,c) in r2.base.owners(u,actors).items():
        b,=[v for v in report['bindings'] if v['actor']==actor.get_path_name()]
        m=c.get_material(0)
        nodes=r2.nodes(u,m)
        require(m.get_path_name()==b['after'] and CORRIDOR in nodes['lawn-blend-world-cm'].get_editor_property('code')
                and nodes['vehicle-grass-contact'].get_editor_property('code')==wheel_code(),'Reopened turf region/track differs')
        roots=module('visual-upgrade-exterior').roots(u,m)
        require(all(roots[k]==v for k,v in report['originalRoots'][key].items()),'Lawn opacity/collision footprint changed')
        for k in ('natural-base_color','natural-normal','natural-roughness','natural-specular'):
            require(nodes['vehicle-grass-contact'] in u.MaterialEditingLibrary.get_inputs_for_material_expression(m,nodes[k]),
                    'Missing vehicle contact in saved '+k)
        mesh=c.get_editor_property('static_mesh')
        dyn=u.DynamicMesh()
        _,res=u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(mesh,dyn,u.GeometryScriptCopyMeshFromAssetOptions(),
                   u.GeometryScriptMeshReadLOD(lod_type=u.GeometryScriptLODType.RENDER_DATA),False)
        require(res==u.GeometryScriptOutcomePins.SUCCESS,'Cannot verify native turf triangles')
        _,bvh=raylib.build_bvh_for_mesh(dyn)
        opts=u.GeometryScriptSpatialQueryOptions()
        transform=c.get_world_transform()
        for x,y in coverage:
            start=transform.inverse_transform_location(u.Vector(x,y,7.))
            end=transform.inverse_transform_location(u.Vector(x,y,-24.))
            _,hit,_=raylib.find_nearest_ray_intersection_with_mesh(dyn,bvh,start,end-start,opts)
            if hit.hit:
                z=transform.transform_location(hit.hit_position).z
                if -8.<z<-4.:
                    coverage[x,y].append((round(z,3),key))
    require(all(coverage.values()),'Native turf missing under a former paver/bed or inside vehicle gate')
    checks={str(p):wheel_contact(*p) for p in [(-1086.5,730.),(-1164.5,730.),(-1008.5,730.),
                                                 (-1164.5,795.),(-1008.5,200.)]}
    require(checks['(-1086.5, 730.0)']<.03 and max(checks['(-1164.5, 730.0)'],checks['(-1008.5, 730.0)'])>.3
            and checks['(-1164.5, 795.0)']==checks['(-1008.5, 200.0)']==0.,'Tire contacts escaped the grass lane')
    require(corridor_weight(-1086.5,780.)==0. and corridor_weight(-720.,-504.)==1.
            and isclose(corridor_weight(-1086.5,752.),1.),'Gate or grass surface extent differs')
    protected={str(p):corridor_weight(*p) for p in ((layout.west_fence_x(500.)-2.,500.),(-1100.,-1260.),
                                               (-1086.5,795.),(-850.,500.),corner.JUNCTION_CM)}
    require(all(weight==0. for weight in protected.values()),'Playing lawn escaped the west, field, street or garage limits')
    return dict(groundRenderSamples=[dict(x=x,y=y,uppermost=max(v)) for (x,y),v in coverage.items()],
                wheelSamples=checks,protectedOutsideSamples=protected,privateGroundOverrides=2,terrainGeometryAndPavingPreserved=True)
