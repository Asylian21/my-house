"""Replace only the solid shared 6012/26–6012/27 fence run with a living conifer hedge."""
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import random

HERE = Path(__file__).resolve().parent
SOURCE = HERE/'garden-greenhouse-hedge-assets'
TAG = 'BreziWestEvergreenHedge'
FENCE = {'DOM_01830': (264,132), 'DOM_01832': (36,12), 'DOM_01833': (300,132), 'DOM_01834': (60,12)}
REPAIRED = {'DOM_01830': (985,270,132), 'DOM_01833': (986,590,260), 'DOM_01834': (996,80,19)}
CAPTIONS = {'DOM_01830': 'Bočný plot · plné veľkoformátové polia RAL 7016',
            'DOM_01832': 'Bočný plot · presné horné krytky', 'DOM_01833': 'Plot · subtílne stĺpiky',
            'DOM_01834': 'Plot · nízky pohľadový sokel'}
LEVEL = '/Game/Brezi/Maps/Brezi.Brezi:PersistentLevel.'
GEOMETRY = '/Game/Brezi/Geometry/brezi-twin/StaticMeshes/'
REPAIR = '/Game/Brezi/VisualUpgrade/SurfaceRepair20261018/'
COLLIDER = 'COLL_b44bb54cddad98828659'


def module(name):
    spec = importlib.util.spec_from_file_location(name.replace('-','_'), HERE/(name+'.py'))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def require(value, message):
    if not value:
        raise RuntimeError(message)


def signature(faces):
    return hashlib.sha256(repr(sorted(faces)).encode()).hexdigest()


def west_faces(faces, west, key):
    """Identify west-run triangles, including the older surface-repair retriangulation."""
    rear, front = west
    dx, dy = front[0]-rear[0], front[1]-rear[1]
    length = math.hypot(dx,dy)
    removed = set()
    for index,face in enumerate(faces):
        if any(abs((p[0]-rear[0])*dy-(p[1]-rear[1])*dx) > 7.*length for p in face):
            continue
        # The rectangular front-post footprint is 8 cm wide. It belongs to
        # the street slats. The remaining posts are spaced over 1.8 m away.
        if key=='DOM_01833' and max(p[1] for p in face)>=front[1]-6.:
            continue
        # Keep the perpendicular end cap of the 12 cm wide street curb.
        # The October repair also split three west top faces very close to
        # x=front.x. Their lower Y coordinates identify the shared side run.
        if key=='DOM_01834' and (min(p[0] for p in face)>=front[0]-.015 and
                                 min(p[1] for p in face)>=front[1]-6.03):
            continue
        removed.add(index)
    return removed


def surface_faces(u, mesh):
    ds = mesh.get_static_mesh_description(0)
    require(ds is not None,'Missing native fence source model')
    faces = []
    for index in range(ds.get_triangle_count()):
        corners=[]
        for j in range(3):
            vi = ds.get_triangle_vertex_instance(u.TriangleID(id_value=index),j)
            p = ds.get_vertex_position(ds.get_vertex_instance_vertex(vi))
            uv = ds.get_vertex_instance_uv(vi,0)
            # Retain winding and per-corner UVs while allowing cyclic reindexing.
            corners.append(tuple(round(float(k),4) for k in (p.x,p.y,p.z,uv.x,uv.y)))
        faces.append(min(tuple(corners[n:]+corners[:n]) for n in range(3)))
    return faces


def dynamic_faces(u, mesh, lod_type):
    model=u.DynamicMesh()
    _,status=u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
        mesh,model,u.GeometryScriptCopyMeshFromAssetOptions(),
        u.GeometryScriptMeshReadLOD(lod_type=lod_type,lod_index=0),False)
    require(status==u.GeometryScriptOutcomePins.SUCCESS,'Unreadable fence representation '+mesh.get_path_name())
    _,vertices,gaps=u.GeometryScript_MeshQueries.get_all_vertex_positions(model,False)
    _,triangles,tri_gaps=u.GeometryScript_MeshQueries.get_all_triangle_indices(model,False)
    require(not gaps and not tri_gaps,'Sparse fence input')
    p=[(v.x,v.y,v.z) for v in u.GeometryScript_List.convert_vector_list_to_array(vertices)]
    return model,[tuple(p[k] for k in (t.x,t.y,t.z)) for t in u.GeometryScript_List.convert_triangle_list_to_array(triangles)]


def compiled_signature(faces):
    # Unreal can rotate the first corner when rebuilding a render triangle.
    rows=[]
    for face in faces:
        corners=tuple(tuple(round(float(v),3) or 0. for v in p) for p in face)
        rows.append(min(corners[i:]+corners[:i] for i in range(3)))
    return signature(rows)


def inspect_retained(u, mesh, west, key, expected):
    counts={}
    geo=u.GeometryScript_AssetUtils
    types=['SOURCE_MODEL','RENDER_DATA']
    if geo.get_num_static_mesh_lods_of_type(mesh,u.GeometryScriptLODType.HI_RES_SOURCE_MODEL):
        types.append('HI_RES_SOURCE_MODEL')
    for name in types:
        _,faces=dynamic_faces(u,mesh,getattr(u.GeometryScriptLODType,name))
        require(len(faces)==expected['triangles'] and not west_faces(faces,west,key),
                'Residual west fence in '+mesh.get_path_name()+' '+name)
        if name=='RENDER_DATA':
            require(compiled_signature(faces)==expected['renderGeometry'],
                    'Retained render geometry changed '+mesh.get_path_name())
        counts[name]=len(faces)
    require(signature(surface_faces(u,mesh))==expected['fingerprint'],
            'Protected UVs or fence face changed '+mesh.get_path_name())
    return counts


def strip_west(u, actors, parent, west):
    changes,retained=[],{}
    assets,geo=u.EditorAssetLibrary,u.GeometryScript_AssetUtils
    live={a.get_path_name():a for a in actors.get_all_level_actors()}
    for key,(count,remove_count) in FENCE.items():
        label=key+' · '+CAPTIONS[key]
        sources=[('brezi-twin_node_'+str(int(key[4:])),label,GEOMETRY+key,
                  'SM_'+key,count,remove_count,False)]
        if key in REPAIRED:
            number,total,remove_repaired=REPAIRED[key]
            name='SM_Clipped_'+key
            sources.append(('StaticMeshActor_'+str(number),'VU_Clipped_'+key+' · '+label,REPAIR+name,
                            name,total,remove_repaired,True))
        for actor_id,display,donor,name,total,n,repaired in sources:
            actor=live[LEVEL+actor_id]
            comp=actor.get_component_by_class(u.StaticMeshComponent)
            old=comp.get_editor_property('static_mesh')
            tags=set(map(str,actor.tags))
            require(actor.get_actor_label()==display and key in tags and old and
                    old.get_path_name()==donor+'.'+donor.split('/')[-1] and old.get_num_lods()==1 and
                    comp.get_path_name()==actor.get_path_name()+'.StaticMeshComponent0' and
                    comp.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,
                    'Unexpected native fence donor '+name)
            if repaired:
                require(tags=={'BreziVisualUpgrade20261008','BreziStrictCoplanarRepair',key} and
                        'BreziStrictCoplanarRepair' in list(map(str,comp.get_editor_property('component_tags')))
                        and comp.get_editor_property('render_in_main_pass'),'Missing live repaired fence '+name)
            original=surface_faces(u,old)
            selected=west_faces(original,west,key)
            require((len(original),len(selected))==(total,n),'Unexpected donor west footprint '+name)
            _,render=dynamic_faces(u,old,u.GeometryScriptLODType.RENDER_DATA)
            render_selected=west_faces(render,west,key)
            require((len(render),len(render_selected))==(total,n),'Render donor differs from source '+name)
            info=dict(id=key,originalFaces=total,removed=n,triangles=total-n,
                      fingerprint=signature([f for i,f in enumerate(original) if i not in selected]),
                      renderGeometry=compiled_signature([f for i,f in enumerate(render) if i not in render_selected]))
            m=assets.duplicate_asset(old.get_path_name(),parent+'/Retained/'+name)
            require(m,'Cannot scope native fence '+name)
            has_hires=geo.get_num_static_mesh_lods_of_type(old,u.GeometryScriptLODType.HI_RES_SOURCE_MODEL)>0
            targets=[(u.GeometryScriptLODType.SOURCE_MODEL,u.GeometryScriptMeshWriteLOD(lod_index=0))]
            if has_hires:
                targets.append((u.GeometryScriptLODType.HI_RES_SOURCE_MODEL,u.GeometryScriptMeshWriteLOD(write_hi_res_source=True)))
            for kind,write in targets:
                model,faces=dynamic_faces(u,old,kind)
                drop=west_faces(faces,west,key)
                require((len(faces),len(drop))==(total,n),'Incomplete authored west section')
                ids=u.GeometryScript_List.convert_array_to_index_list(sorted(drop))
                _,deleted=u.GeometryScript_MeshEdits.delete_triangles_from_mesh(model,ids)
                require(deleted==n,'Incomplete physical fence removal '+name)
                options=u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_normals=False,
                    enable_recompute_tangents=True,enable_remove_degenerates=False)
                _,result=geo.copy_mesh_to_static_mesh(model,m,options,write,False)
                require(result==u.GeometryScriptOutcomePins.SUCCESS,'Cannot write '+name)
            info['readback']=inspect_retained(u,m,west,key,info)
            require(assets.save_loaded_asset(m,False),'Cannot save clipped native fence')
            mats=[comp.get_material(i) for i in range(comp.get_num_materials())]
            actor.modify()
            comp.modify()
            require(comp.set_static_mesh(m) and [comp.get_material(i) for i in range(comp.get_num_materials())]==mats,
                    'Retained fence material changed')
            info['mesh']=m.get_path_name()
            retained[name]=info
            changes.append(dict(actor=actor.get_path_name(),component=comp.get_path_name(),
                                before={'mesh':old.get_path_name()},after={'mesh':m.get_path_name()}))
    require(len(retained)==7,'Incomplete native fence donor census')
    return changes,retained


def material(u, parent):
    assets=u.EditorAssetLibrary
    tools=u.AssetToolsHelpers.get_asset_tools()
    graph=module('visual-upgrade-exterior').Writer(u,parent)
    info=json.loads((SOURCE/'source.json').read_text())
    m=tools.create_asset('M_EvergreenSprays',parent,u.Material,u.MaterialFactoryNew())
    require(m,'Could not create conifer material')
    m.set_editor_property('blend_mode',u.BlendMode.BLEND_MASKED)
    m.set_editor_property('two_sided',True)
    foliage=next(getattr(u.MaterialShadingModel,n) for n in dir(u.MaterialShadingModel)
                 if n.replace('_','').replace('MSM','').upper()=='TWOSIDEDFOLIAGE')
    m.set_editor_property('shading_model',foliage)
    m.set_editor_property('opacity_mask_clip_value',.29)
    m.set_editor_property('used_with_instanced_static_meshes',True)
    samples={}
    for role,compression,sampler in [('Color','DEFAULT','COLOR'),('Normal','NORMALMAP','NORMAL'),('Roughness','MASKS','MASKS')]:
        name='T_Conifer'+role
        src=SOURCE/(name+'.png')
        require(hashlib.sha256(src.read_bytes()).hexdigest()==info['files'][src.name],'The registered conifer atlas differs')
        task=u.AssetImportTask()
        for k,v in dict(filename=str(src),destination_path=parent+'/Textures',destination_name=name,automated=True,
                        save=False,replace_existing=False,factory=u.TextureFactory()).items():
            task.set_editor_property(k,v)
        tools.import_asset_tasks([task])
        tex,=task.get_objects()
        tex.set_editor_property('compression_settings',getattr(u.TextureCompressionSettings,'TC_'+compression))
        tex.set_editor_property('srgb',role=='Color')
        if role=='Color':
            tex.set_editor_property('do_scale_mips_for_alpha_coverage',True)
            tex.set_editor_property('alpha_coverage_thresholds',u.Vector4(0.,0.,0.,.29))
        elif role=='Normal':
            tex.set_editor_property('flip_green_channel',True)
        require(assets.save_loaded_asset(tex,False),'Could not save scanned evergreen map')
        samples[role]=graph.node(m,role,u.MaterialExpressionTextureSample,texture=tex,
                                 sampler_type=getattr(u.MaterialSamplerType,'SAMPLERTYPE_'+sampler))
    lib=u.MaterialEditingLibrary
    for role,channel,prop in [('Color','A','OPACITY_MASK'),('Roughness','R','ROUGHNESS'),('Normal','RGB','NORMAL')]:
        require(lib.connect_material_property(samples[role],channel,getattr(u.MaterialProperty,'MP_'+prop)),'Could not bind '+prop)
    random_value=graph.node(m,'individual-growth',u.MaterialExpressionPerInstanceRandom)
    uv=graph.node(m,'spray-position',u.MaterialExpressionTextureCoordinate)
    color=graph.custom(m,'new-growth-and-seasoned-needles',
        'float bark=step(.75,UV.y); float tip=1.-frac(UV.y*4.); '
        'float3 cool=lerp(float3(.72,1.00,.79),float3(.92,1.10,.70),Age); '
        'float3 tint=lerp(cool,float3(1.08,1.18,.82),tip*.22); '
        'return Source*lerp(tint,float3(.85,.86,.83),bark);',
        {'Source':(samples['Color'],'RGB'),'Age':(random_value,''),'UV':(uv,'')},3)
    graph.out(color,'BASE_COLOR')
    sub=graph.custom(m,'needle-transmission','return Source*.34*(1.-step(.75,UV.y));',
                     {'Source':(color,''),'UV':(uv,'')},3)
    graph.out(sub,'SUBSURFACE_COLOR')
    graph.out(graph.scalar(m,'needle-wax',.28),'SPECULAR')
    require(not list(lib.recompile_material(m) or []) and assets.save_loaded_asset(m,False),'Cannot compile conifer material')
    return m,info


def planting(u, actors, mesh, mat, rows, key):
    cls = u.load_class(None,'/Script/BreziTwin.BreziVegetationPatch')
    a = actors.spawn_actor_from_class(cls,u.Vector(),u.Rotator())
    a.set_actor_label('Shared boundary · evergreen conifers '+key[-1])
    a.set_editor_property('tags',['BreziGenerated','BreziVisualUpgrade20261008',TAG])
    c = a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
    c.set_mobility(u.ComponentMobility.STATIC)
    c.set_collision_profile_name('NoCollision')
    c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    c.set_editor_property('can_ever_affect_navigation',False)
    c.set_editor_property('generate_overlap_events',False)
    c.set_editor_property('cast_shadow',True)
    c.set_editor_property('affect_distance_field_lighting',False)
    c.set_component_tick_enabled(False)
    c.set_cull_distances(18000,24000)
    require(c.set_static_mesh(mesh),'Could not bind living conifers')
    c.set_material(0,mat)
    transforms=[]
    for x,y,z,angle,sx,sy,sz in rows:
        t=u.Transform()
        t.set_editor_property('translation',u.Vector(x,y,z))
        t.set_editor_property('scale3d',u.Vector(sx,sy,sz))
        t.set_editor_property('rotation',u.Quat(0,0,math.sin(angle*.5),math.cos(angle*.5)))
        transforms.append(t)
    require(list(c.add_instances(transforms,True,False,False))==list(range(len(rows))),'Incomplete live hedge')
    a.synchronize_instance_bounds()
    return a.get_path_name()


def positions(west, ground):
    rear,front=west
    dx,dy=front[0]-rear[0],front[1]-rear[1]
    length=math.hypot(dx,dy)
    rng=random.Random(261018)
    result={k:[] for k in ('Evergreen1','Evergreen2','Evergreen3')}
    for index in range(34):
        t=(38.+(length-80.)*index/33+rng.uniform(-2.9,2.9))/length
        inset=rng.uniform(12,18)
        x=rear[0]+dx*t+dy/length*inset
        y=rear[1]+dy*t-dx/length*inset
        key=list(result)[(index+index//4)%3]
        row=[x,y,ground-.8,rng.uniform(0,math.tau),rng.uniform(.90,1.03),rng.uniform(.93,1.05),
             rng.uniform(.958,1.075)-.03*(t>.92)]
        result[key].append(row)
    return result


def apply(u, actors, output, namespace):
    import greenhouse_layout as layout
    root=namespace+'/Hedge'
    glb,stats=module('garden-greenhouse-hedge-geometry').prepare(output)
    meshes=module('garden-greenhouse-beds').import_geometry(u,root,glb,stats)
    mat,info=material(u,root)
    changes,retained=strip_west(u,actors,root,layout.WEST_FENCE_CM)
    rows=positions(layout.WEST_FENCE_CM,layout.GROUND_Z_CM)
    groups={}
    for key,mesh in meshes.items():
        mesh.set_material(0,mat)
        mesh.set_editor_property('has_navigation_data',False)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Could not save evergreen crown')
        path=planting(u,actors,mesh,mat,rows[key],key)
        groups[path]=dict(mesh=mesh.get_path_name(),count=len(rows[key]),positions=rows[key])
    ground=module('garden-greenhouse-hedge-ground').apply(u,actors,output,namespace)
    return dict(addedActors=[*groups,*ground['addedActors']],groups=groups,groundSeam=ground,
                renderChanges=changes,retainedFaces=retained,
                collider=COLLIDER,boundary='FENCE-PHYSICAL-WEST',material=mat.get_path_name(),credit=info)


def verify(u, actors, report):
    lookup={a.get_path_name():a for a in actors.get_all_level_actors()}
    for change in report['renderChanges']:
        c=lookup[change['actor']].get_component_by_class(u.StaticMeshComponent)
        m=c.get_editor_property('static_mesh')
        info=report['retainedFaces'][m.get_name()]
        require(m.get_path_name()==change['after']['mesh'] and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,
                'Saved fence binding differs')
        import greenhouse_layout as layout
        require(inspect_retained(u,m,layout.WEST_FENCE_CM,info['id'],info)==info['readback'],
                'Saved source or compiled fence LOD differs')
    for path,group in report['groups'].items():
        c=lookup[path].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c.get_instance_count()==group['count'] and c.get_editor_property('static_mesh').get_path_name()==group['mesh']
                and c.get_material(0).get_path_name()==report['material'] and c.get_editor_property('cast_shadow'),
                'Saved conifer hedge differs')
    ground=module('garden-greenhouse-hedge-ground').verify(u,actors,report['groundSeam'])
    return dict(conifers=sum(g['count'] for g in report['groups'].values()),protectedFenceParts=7,
                removedWestTriangles=sum(r['removed'] for r in report['retainedFaces'].values()),
                sourceAndRenderRepresentationsChecked=True,groundSeam=ground)
