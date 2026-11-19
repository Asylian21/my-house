"""Photographed private turf on a single continuous receiver, with two directional wheel runs."""
from hashlib import sha256
from importlib import util
from pathlib import Path


def sibling(name):
    spec=util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    module=util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


old=sibling('garden-gate-ground')
layout=sibling('garden-wheel-layout')
exterior=sibling('visual-upgrade-exterior')
require=old.require
MATERIALS='/Game/Brezi/VisualUpgrade/GardenGate/Lawn/M_PlayingLawn_'
RAW='/Game/Brezi/Rural20260923/Meshes/rural-context-native/StaticMeshes/parcel_outer_raw_soil_LOD0'
ORIGINAL_COLOR='return lerp(Old,lerp(turf,earth,patch)*lerp(float3(1.,1.,1.),float3(.952,.933,.910),Wheel),Zone.x);'
COLOR="""
// Recover the actual photographed blades that cover one or two screen pixels.
// The two colour samples are registered to the same phase at different mips.
float3 finer=lerp(FineA,FineB,Zone.y);
float3 lower=lerp(LowA,LowB,Zone.y);
float3 micro=clamp(log2(max(finer,.002)/max(lower,.002)),-.62,.59);
turf*=exp2(Detail*1.45*micro);
// Folded green leaves show their lighter face; their already-shaded interstices
// pick up less light. Colour, roughness and normals all recover with pressure.
float lum=dot(finer,float3(.2126,.7152,.0722));
float lit=smoothstep(.025,.092,lum);
float3 pressed=lerp(float3(.92,1.00,.85),float3(1.30,1.34,1.12),lit);
return lerp(Old,lerp(turf,earth,patch)*lerp(float3(1.,1.,1.),pressed,Wheel),Zone.x);"""
NORMAL_SOURCE='normalize(lerp(lerp(lerp(n0,n1,Zone.y),n2,Wear*.34),n,.25*Wheel))'
NORMAL_NEW='normalize(lerp(lerp(lerp(n0,n1,Zone.y),n2,Wear*.34),normalize(n+float3(.012,-.285,0.)),.58*Wheel))'
TOE_PROBES=[(x,y) for x in (-1430.,-1320.,-1175.,-1010.,-915.) for y in (-165.,-42.,-40.,-39.8,-5.,65.,300.,620.,755.)]
REAR_PROBES=[(-1530.+d,y) for d in (-4.,4.) for y in (-1090.,-975.,-894.)]+[(x,-1200.+d) for d in (-4.,4.) for x in (-1350.,-780.,-230.,500.,1200.)]


def pin(u,node,key,source,channel=''):
    custom=u.CustomInput()
    custom.set_editor_property('input_name',key)
    node.modify()
    node.set_editor_property('inputs',[*node.get_editor_property('inputs'),custom])
    require(u.MaterialEditingLibrary.connect_material_expressions(source,channel,node,key),'Cannot connect surface input '+key)


def turf_material(u,source,namespace,key):
    m=u.EditorAssetLibrary.duplicate_asset(source.get_path_name(),namespace+'/Ground/M_PrivateMown_'+key)
    require(m,'Cannot create private lawn material')
    nodes=old.r2.nodes(u,m)
    long=nodes['vehicle-grass-contact']
    old.replace(long,old.wheel_code(),layout.track_code())
    zone=nodes['lawn-blend-world-cm']
    old.replace(zone,'return float3(region,phaseWeight,broad);',layout.APRON_CODE+'return float3(region,phaseWeight,broad);')
    lib=u.MaterialEditingLibrary
    pos=next(n for n in lib.get_inputs_for_material_expression(m,zone) if isinstance(n,u.MaterialExpressionWorldPosition))
    g=exterior.Writer(u,namespace)
    detail=g.custom(m,'private-mown-detail',layout.RECEIVER_CODE,{'P':(pos,'')},1)
    color=nodes['natural-base_color']
    pin(u,color,'Detail',detail)
    texture=u.EditorAssetLibrary.load_asset('/Game/Brezi/VisualUpgrade/GardenNatural/PrivateTurf/Textures/T_TurfColor')
    phases=[n for n in lib.get_material_expressions(m) if isinstance(n,u.MaterialExpressionTextureSample) and n.get_editor_property('texture')==texture]
    require(texture and len(phases)==2,'Expected two registered phases of the original lawn photograph')
    # MipBias is in log2 texels relative to the ordinary per-pixel derivatives.
    for band,bias in [('Fine',-.72),('Low',1.24)]:
        bias_node=g.node(m,band+'-photo-mip',u.MaterialExpressionConstant,r=bias)
        for i,phase in enumerate(('A','B')):
            sample=g.node(m,band+'-registered-photo-'+phase,u.MaterialExpressionTextureSample,
                          texture=texture,sampler_type=u.MaterialSamplerType.SAMPLERTYPE_COLOR,
                          sampler_source=u.SamplerSourceMode.SSM_WRAP_WORLD_GROUP_SETTINGS,
                          mip_value_mode=u.TextureMipValueMode.TMVM_MIP_BIAS)
            names=list(map(str,lib.get_material_expression_input_names(sample)))
            uv_pin=next((name for name in names if name in ('UVs','Coordinates')),None)
            bias_pin=next((name for name in names if name.lower().replace(' ','') in ('mipvalue','mipbias','bias')),None)
            require(uv_pin and bias_pin and lib.connect_material_expressions(nodes['turf-phase-'+str(i)],'',sample,uv_pin)
                    and lib.connect_material_expressions(bias_node,'',sample,bias_pin),'Cannot register photographic detail: '+str(names))
            pin(u,color,band+phase,sample,'RGB')
    old.replace(color,ORIGINAL_COLOR,COLOR)
    old.replace(nodes['natural-normal'],NORMAL_SOURCE,NORMAL_NEW)
    old.replace(nodes['natural-roughness'],'+.021-.043*Wheel+Zone.z','+.021-.109*Wheel+Zone.z')
    old.replace(nodes['natural-roughness'],'.73,.96),Zone.x);','.64,.96),Zone.x);')
    old.replace(nodes['natural-specular'],'.155-.022*Wear+.018*Wheel','.155-.022*Wear+.100*Wheel')
    require(not list(lib.recompile_material(m)) and u.EditorAssetLibrary.save_loaded_asset(m,False),'Cannot save western lawn shader')
    return m


def read_mesh(u,mesh,kind):
    dm=u.DynamicMesh()
    _,ok=u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(mesh,dm,u.GeometryScriptCopyMeshFromAssetOptions(),
                                     u.GeometryScriptMeshReadLOD(lod_type=kind),False)
    require(ok==u.GeometryScriptOutcomePins.SUCCESS,'Cannot load raw shoulder source geometry')
    return dm


def vertex_audit(u,dm,c,adjust=False,edit=False):
    q=u.GeometryScript_MeshQueries
    tr=c.get_world_transform()
    writes=next(getattr(u,n) for n in dir(u) if n.startswith('GeometryScript') and hasattr(getattr(u,n),'set_vertex_position')) if edit else None
    require(not q.get_has_vertex_id_gaps(dm),'Unexpected raw terrain vertex gaps')
    changed=0
    points=set()
    for index in range(q.get_vertex_count(dm)):
        p,valid=q.get_vertex_position(dm,index)
        require(valid,'Unknown render vertex')
        wp=tr.transform_location(p)
        z=layout.vertex_z(wp.x,wp.y,wp.z) if adjust else wp.z
        if abs(z-wp.z)>.00002:
            changed+=1
            if edit:
                _,ok=writes.set_vertex_position(dm,index,tr.inverse_transform_location(u.Vector(wp.x,wp.y,z)),True)
                require(ok,'Cannot grade native vertex')
        points.add((round(wp.x,3),round(wp.y,3),round(z,3)))
    rows=sorted(points)
    return dict(uniquePositionSha256=sha256(repr(rows).encode()).hexdigest(),modifiedSourceVertices=changed,
                uniquePositions=len(rows),triangles=dm.get_triangle_count())


def assert_grade_precision(u,src,dest,c):
    """Read actual float32 authoring coordinates; preserve every triangle and its projected vertices."""
    q=u.GeometryScript_MeshQueries
    tr=c.get_world_transform()
    def positions(dm):
        coords={}
        for i in range(q.get_vertex_count(dm)):
            local,valid=q.get_vertex_position(dm,i)
            require(valid,'Invalid raw-soil vertex')
            wp=tr.transform_location(local)
            key=(round(wp.x,4),round(wp.y,4))
            coords.setdefault(key,set()).add(wp.z)
        return coords
    def topology(dm):
        faces=[]
        for i in range(dm.get_triangle_count()):
            valid,a,b,d=q.get_triangle_positions(dm,i)
            require(valid,'Missing raw-soil face')
            faces.append(tuple(sorted((round(p.x,3),round(p.y,3)) for p in (a,b,d))))
        return sorted(faces)
    before,after=positions(src),positions(dest)
    require(before.keys()==after.keys() and topology(src)==topology(dest),'Original private terrain triangulation changed')
    greatest=0.
    for (x,y),old_heights in before.items():
        a=sorted({round(layout.vertex_z(x,y,z),5) for z in old_heights})
        b=sorted({round(z,5) for z in after[x,y]})
        err=max(max(min(abs(z-v) for v in b) for z in a),max(min(abs(z-v) for v in a) for z in b))
        greatest=max(err,greatest)
    require(greatest<.0002,'Saved upper lawn differs from the analytic grade: '+str(greatest))
    return greatest


def grade(u,a,c,namespace):
    src=c.get_editor_property('static_mesh')
    require(src.get_path_name().split('.')[0]==RAW and src.get_num_lods()==1 and
            c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Unexpected cosmetic soil shoulder')
    mesh=u.EditorAssetLibrary.duplicate_asset(src.get_path_name(),namespace+'/Ground/SM_PrivateLawnShoulder')
    geo=u.GeometryScript_AssetUtils
    kinds=[(u.GeometryScriptLODType.SOURCE_MODEL,u.GeometryScriptMeshWriteLOD(lod_index=0))]
    if geo.get_num_static_mesh_lods_of_type(src,u.GeometryScriptLODType.HI_RES_SOURCE_MODEL):
        kinds.append((u.GeometryScriptLODType.HI_RES_SOURCE_MODEL,u.GeometryScriptMeshWriteLOD(write_hi_res_source=True)))
    audit={}
    for kind,target in kinds:
        dm=read_mesh(u,src,kind)
        expected=vertex_audit(u,dm,c,True,True)
        require(50<expected['modifiedSourceVertices']<.55*u.GeometryScript_MeshQueries.get_vertex_count(dm),
                'Unconfirmed western receiver extent: '+str(expected))
        _,ok=geo.copy_mesh_to_static_mesh(dm,mesh,u.GeometryScriptCopyMeshToAssetOptions(
             enable_recompute_normals=False,enable_recompute_tangents=False,enable_remove_degenerates=False),target,False)
        require(ok==u.GeometryScriptOutcomePins.SUCCESS,'Cannot save new cosmetic shoulder')
        audit[str(kind)]=expected
    require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save native western grade')
    a.modify()
    c.modify()
    require(c.set_static_mesh(mesh),'Cannot bind private lawn shoulder')
    return dict(actor=a.get_path_name(),component=c.get_path_name(),before={'mesh':src.get_path_name()},after={'mesh':mesh.get_path_name()}),audit


def apply(u,actors,output,namespace):
    bindings=[]
    render=[]
    audit={}
    for key,(a,c) in old.r2.base.owners(u,actors).items():
        src=c.get_material(0)
        require(src.get_path_name().split('.')[0]==MATERIALS+key,'Expected installed Gate R2 lawn')
        if key=='edge':
            delta,audit=grade(u,a,c,namespace)
            render.append(delta)
        material=turf_material(u,src,namespace,key)
        a.modify()
        c.modify()
        c.set_material(0,material)
        bindings.append(dict(actor=a.get_path_name(),component=c.get_path_name(),slot=0,before=src.get_path_name(),after=material.get_path_name()))
    return dict(bindings=bindings,renderChanges=render,addedActors=[],meshSources=audit)


def verify(u,actors,stage):
    actual=old.r2.base.owners(u,actors)
    stations=TOE_PROBES+REAR_PROBES+[(x,832.) for x in (-1430.,-1320.,-1175.,-1010.,-915.)]+[(-1100.,y) for y in (856.,903.,940.,978.,1000.,1040.,1079.,1081.)]
    counts={p:[] for p in stations}
    tolerances={}
    ray=next(getattr(u,n) for n in dir(u) if n.startswith('GeometryScript') and hasattr(getattr(u,n),'find_nearest_ray_intersection_with_mesh'))
    for key,(a,c) in actual.items():
        mat=c.get_material(0)
        ref,=[b for b in stage['bindings'] if b['actor']==a.get_path_name()]
        nodes=old.r2.nodes(u,mat)
        require(ref['after']==mat.get_path_name() and layout.track_code()==nodes['vehicle-grass-contact'].get_editor_property('code')
                and layout.RECEIVER_CODE==nodes['private-mown-detail'].get_editor_property('code') and layout.APRON_CODE in nodes['lawn-blend-world-cm'].get_editor_property('code')
                and COLOR in nodes['natural-base_color'].get_editor_property('code') and NORMAL_NEW in nodes['natural-normal'].get_editor_property('code'),'Reopened turf material differs')
        mesh=c.get_editor_property('static_mesh')
        if key=='edge':
            require(mesh.get_path_name()==stage['renderChanges'][0]['after']['mesh'] and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Changed native grade/collision')
            donor=u.EditorAssetLibrary.load_asset(RAW)
            for kind in (u.GeometryScriptLODType.SOURCE_MODEL,u.GeometryScriptLODType.HI_RES_SOURCE_MODEL):
                if str(kind) in stage['meshSources']:
                    original=stage['meshSources'][str(kind)]
                    dm=read_mesh(u,mesh,kind)
                    require(dm.get_triangle_count()==original['triangles'],'Reopened raw-soil topology differs')
                    tolerances[str(kind)]=assert_grade_precision(u,read_mesh(u,donor,kind),dm,c)
        dm=read_mesh(u,mesh,u.GeometryScriptLODType.RENDER_DATA)
        _,tree=ray.build_bvh_for_mesh(dm)
        tr=c.get_world_transform()
        for x,y in stations:
            p=tr.inverse_transform_location(u.Vector(x,y,3.));v=tr.inverse_transform_location(u.Vector(x,y,-14.))-p
            _,h,_=ray.find_nearest_ray_intersection_with_mesh(dm,tree,p,v,u.GeometryScriptSpatialQueryOptions())
            if h.hit:
                z=tr.transform_location(h.hit_position).z
                if -11.<z<0.:
                    counts[x,y].append((round(z,3),key))
    sampled={}
    interpolator=layout.GroundHeight()
    for p,hits in counts.items():
        if not hits and p[1]>1080.:
            continue
        require(hits,'Uncovered private turf at '+str(p))
        z,receiver=max(hits)
        require(abs(interpolator.elevation(*p)-z)<.08,'Grass roots differ from actual height at '+str(p))
        if p in TOE_PROBES+REAR_PROBES:
            require(receiver=='parcel' and abs(z+6.5)<.02,'A second lawn layer survived the join at '+str(p))
        sampled[str(p)]=dict(z=z,receiver=receiver)
    return dict(receiverSamples=sampled,maxSavedGradeErrorCm=tolerances,sharedTrackGaugeCm=layout.GAUGE,originalPhotographRegisteredMipBias=[-.72,1.24],
                fullySupportedMainJoinSamples=len(TOE_PROBES),fullySupportedHedgeToeSamples=len(REAR_PROBES))
