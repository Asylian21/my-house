"""Bind authored turf LODs and place a short, persistent basal leaf layer on valid lawn roots."""
import hashlib
import importlib.util
import math
from pathlib import Path
import struct


HERE = Path(__file__).resolve().parent
TAG = 'BreziNaturalTurf'
PREFIX = 'EX_lawn_photo_'
SCREENS = (1., .023, .008)
BASE_SCREENS = (1., .030, .012)
CULL = (1100,1550)


def module(name):
    spec=importlib.util.spec_from_file_location(name.replace('-','_'),HERE/(name+'.py'))
    m=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def require(ok,message):
    if not ok:
        raise RuntimeError(message)


def instance(component,index):
    value=component.get_instance_transform(index,True)
    if isinstance(value,tuple):
        valid,value=value
        require(valid,'Cannot read a turf instance')
    return value


def update_transform_hash(h,t):
    p,q,s=t.translation,t.rotation,t.scale3d
    h.update(struct.pack('<10f',p.x,p.y,p.z,q.x,q.y,q.z,q.w,s.x,s.y,s.z))


def transforms_digest(c):
    digest=hashlib.sha256()
    for i in range(c.get_instance_count()):
        update_transform_hash(digest,instance(c,i))
    return digest.hexdigest()


def hedge_clearance(point,line,west):
    (ax,ay),(bx,by)=line
    vx,vy=bx-ax,by-ay
    cross=(point[0]-ax)*vy-(point[1]-ay)*vx
    return (cross if west else -cross)/math.hypot(vx,vy)


def basal_choice(x,y,scale,wear,pad,approach,radius):
    frame=wear.FRAME
    distance=math.hypot(x-frame.CENTER_CM[0],y-frame.CENTER_CM[1])
    if distance>=800.:
        return None
    radius=radius*scale+.15
    if (hedge_clearance((x,y),frame.WEST_FENCE_CM,True)<75.+radius or
            hedge_clearance((x,y),frame.FIELD_FENCE_CM,False)<82.+radius):
        return None
    local_x,local_y,_=frame.local_point(x,y)
    for x0,y0,x1,y1 in (pad,approach):
        if x0-radius<=local_x<=x1+radius and y0-radius<=local_y<=y1+radius:
            return None
    taper=1.-wear.smooth(670.,800.,distance)
    # Thinning exposes the matching substrate along the established footpath.
    probability=.65*taper*(1.-.96*wear.measure(x,y))
    bits=hashlib.blake2s(struct.pack('<ii',round(x*100.),round(y*100.)),digest_size=8).digest()
    selector,variant=struct.unpack('<II',bits)
    return variant%2 if (selector+.5)/4294967296.<probability else None


def radial_extent(u,mesh):
    radius=0.
    for lod in range(mesh.get_num_lods()):
        desc=mesh.get_static_mesh_description(lod)
        require(desc,'Missing leaf LOD geometry '+mesh.get_name())
        for i in range(desc.get_vertex_count()):
            p=desc.get_vertex_position(u.VertexID(id_value=i))
            radius=max(radius,math.hypot(p.x,p.y))
    return radius


def make_masters(u,namespace,folder,rows,sets,material,beds,mesh_tools):
    native=beds.import_geometry(u,namespace+'/Turf',Path(folder)/'NaturalLawn.glb',rows)
    all_keys=[id for group in sets.values() for id in group]
    require(set(all_keys)==set(native) and len(all_keys)==len(set(all_keys)),
            'Turf LOD source nodes must belong to exactly one master')
    subsystem=mesh_tools.static_mesh_subsystem(u)
    assets=u.EditorAssetLibrary
    masters={}
    for name,keys in sets.items():
        require(len(keys)==3,'Expected three authored turf LODs '+name)
        meshes=[native[k] for k in keys]
        for mesh in meshes:
            mesh.set_material(0,material)
            mesh.set_editor_property('has_navigation_data',False)
        master=meshes[0]
        for level in (1,2):
            require(subsystem.set_lod_from_static_mesh(master,level,meshes[level],0,True)==level,
                    'Cannot attach turf LOD '+keys[level])
        masters[name]=master
    # Wait once after all links, before reading render data or committing screen sizes.
    mesh_tools.finish_static_mesh_compilation(u)
    proof={}
    for name,keys in sets.items():
        master=masters[name]
        screens=BASE_SCREENS if name in ('Base0','Base1') else SCREENS
        master.modify(True)
        require(subsystem.set_lod_screen_sizes(master,list(screens)), 'Cannot set turf screen sizes '+name)
        triangles=[rows[k]['triangles'] for k in keys]
        require(master.get_num_lods()==3 and len(master.get_editor_property('static_materials'))==1
                and [master.get_num_triangles(i) for i in range(3)]==triangles,
                'Unexpected native turf LOD geometry or material slot count '+name)
        require(assets.save_loaded_asset(master,False),'Could not save turf master '+name)
        proof[name]={'mesh':master.get_path_name(),'triangles':triangles,'screens':list(screens)}
    for mesh in native.values():
        require(assets.save_loaded_asset(mesh,False),'Could not save imported turf prototype '+mesh.get_name())
    return masters,proof


def detail_policy(actor,c):
    return {'densityScaling':actor.get_detail_density_scaling(),'castShadow':c.get_editor_property('cast_shadow'),
            'rayTracing':c.get_editor_property('visible_in_ray_tracing'),
            'distanceField':c.get_editor_property('affect_distance_field_lighting'),
            'cull':[c.get_editor_property(k) for k in ('instance_start_cull_distance','instance_end_cull_distance')]}


def apply(u,actors,namespace,folder,rows,sets,material):
    beds=module('garden-greenhouse-beds')
    wear=module('garden-natural-wear')
    mesh_tools=module('lawn-geometry')
    sources=sorted((a for a in actors.get_all_level_actors() if a.get_actor_label().startswith(PREFIX)),
                   key=lambda a:a.get_path_name())
    require(len(sources)==40 and len(sets)==22 and {'Base0','Base1'}<=set(sets),'Unexpected lawn census')
    masters,proof=make_masters(u,namespace,folder,rows,sets,material,beds,mesh_tools)
    parent_path=material.get_path_name()
    require(parent_path.startswith(namespace+'/'),'Natural turf material must belong to this pass')
    base_radius=max(radial_extent(u,masters[k]) for k in ('Base0','Base1'))
    require(0.<base_radius<=3.41,'Basal blade geometry escapes its allotted root footprint')
    report={'addedActors':[],'renderChanges':[],'bindings':[],'groups':{},'basal':{},'masters':proof,
            'material':parent_path,'basalRadiusCm':base_radius,'baseScreens':list(BASE_SCREENS)}
    basals=[[],[]]
    used=set()
    for actor in sources:
        c=actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c and c.get_num_materials()==1 and c.get_instance_count()>0,'Missing original turf HISM')
        source=c.get_editor_property('static_mesh')
        mat=c.get_material(0)
        key=source.get_name()
        require(key in masters and key not in ('Base0','Base1') and mat,'Unrecognized original turf master '+key)
        edge='_edge_' in key
        if not edge and key not in used:
            # The existing placement compiler guaranteed all roots a clear disk
            # enclosing their entire original mesh at every LOD, including path
            # and planting-bed exclusions. Basal meshes use the same root/scale.
            require(radial_extent(u,source)>=base_radius,'Basal source exceeds its inherited allowed disk '+key)
        used.add(key)
        total=c.get_instance_count()
        digest=hashlib.sha256()
        for i in range(total):
            t=instance(c,i)
            update_transform_hash(digest,t)
            if edge:
                continue
            p,s=t.translation,t.scale3d
            pick=basal_choice(p.x,p.y,max(abs(s.x),abs(s.y)),wear,beds.PAD,beds.APPROACH,base_radius)
            if pick is not None:
                basals[pick].append(t)
        path=actor.get_path_name()
        report['groups'][path]={'master':key,'count':total,'orderedWorldTransformsSha256':digest.hexdigest(),
                                'policy':detail_policy(actor,c)}
        actor.modify()
        c.modify()
        require(c.set_static_mesh(masters[key]),'Could not replace turf master '+path)
        c.set_material(0,material)
        actor.synchronize_instance_bounds()
        report['renderChanges'].append({'actor':path,'component':c.get_path_name(),
                                        'before':{'mesh':source.get_path_name()},'after':{'mesh':masters[key].get_path_name()}})
        report['bindings'].append({'actor':path,'component':c.get_path_name(),'slot':0,'before':mat.get_path_name(),'after':parent_path})
    require(used==set(sets)-{'Base0','Base1'},'The full existing family of lawn meshes was not rebound')
    patch_class=u.load_class(None,'/Script/BreziTwin.BreziVegetationPatch')
    require(patch_class,'Missing native vegetation patch class')
    for index,transforms in enumerate(basals):
        key='Base'+str(index)
        require(transforms,'No suitable basal root positions for '+key)
        actor=actors.spawn_actor_from_class(patch_class,u.Vector(),u.Rotator())
        actor.set_actor_label('Garden lawn | basal leaves '+str(index+1))
        actor.set_editor_property('tags',['BreziGenerated','BreziVisualUpgrade20261008',TAG])
        c=actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        for prop in ('can_ever_affect_navigation','generate_overlap_events','cast_shadow','visible_in_ray_tracing',
                     'affect_distance_field_lighting','affect_dynamic_indirect_lighting'):
            c.set_editor_property(prop,False)
        require(actor.set_detail_density_scaling(False),'Cannot set basal density policy')
        require(c.set_static_mesh(masters[key]),'Could not attach basal master')
        c.set_material(0,material)
        c.set_cull_distances(*CULL)
        indices=c.add_instances(transforms,True,True,False)
        require(list(indices)==list(range(len(transforms))),'Native basal instance placement failed')
        actor.synchronize_instance_bounds()
        path=actor.get_path_name()
        report['addedActors'].append(path)
        report['basal'][path]={'master':key,'count':c.get_instance_count(),
                                'orderedWorldTransformsSha256':transforms_digest(c),'policy':detail_policy(actor,c)}
    return report


def verify(u,actors,report):
    live={a.get_path_name():a for a in actors.get_all_level_actors()}
    subsystem=module('lawn-geometry').static_mesh_subsystem(u)
    for row in report['masters'].values():
        mesh=u.EditorAssetLibrary.load_asset(row['mesh'])
        screens=list(subsystem.get_lod_screen_sizes(mesh))
        require(mesh and mesh.get_num_lods()==3 and [mesh.get_num_triangles(i) for i in range(3)]==row['triangles']
                and len(screens)==3 and all(abs(a-b)<1e-5 for a,b in zip(screens,row['screens']))
                and mesh.get_material(0).get_path_name()==report['material'],'Saved grass LODs differ '+row['mesh'])
    for path,row in {**report['groups'],**report['basal']}.items():
        actor=live[path]
        c=actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c.get_editor_property('static_mesh').get_path_name()==report['masters'][row['master']]['mesh']
                and c.get_material(0).get_path_name()==report['material'] and c.get_instance_count()==row['count']
                and transforms_digest(c)==row['orderedWorldTransformsSha256'] and detail_policy(actor,c)==row['policy'],
                'Reloaded turf group differs '+path)
        if path in report['basal']:
            require(actor.actor_has_tag(TAG) and not actor.get_detail_density_scaling() and not row['policy']['castShadow']
                    and not row['policy']['rayTracing'] and not row['policy']['distanceField'] and row['policy']['cull']==list(CULL)
                    and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and not c.get_editor_property('can_ever_affect_navigation'),
                    'Native basal layer affected collision or detail scaling')
    return {'verifiedOriginalGroups':len(report['groups']),'verifiedOriginalInstances':sum(x['count'] for x in report['groups'].values()),
            'verifiedBasalGroups':len(report['basal']),'verifiedBasalInstances':sum(x['count'] for x in report['basal'].values()),
            'verifiedThreeLodMasters':len(report['masters'])}
