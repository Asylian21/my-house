"""Photo-matched twin service pillars at the physical street/shared fence corner."""
from importlib import util
from math import dist
from pathlib import Path


HERE = Path(__file__).resolve().parent
TAG = 'BreziGateElectricalCabinets'
COLLISION_TAG = 'BreziGateElectricalCabinetCollision'
ROOT = 'Brezi/StreetGate/ServiceCabinets'
CUBE = '/Engine/BasicShapes/Cube.Cube'


def module(name):
    spec = util.spec_from_file_location(name.replace('-','_'),HERE/(name+'.py'))
    value = util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def require(ok,msg):
    if not ok:
        raise RuntimeError(msg)


def xyz(v):
    return [float(v.x),float(v.y),float(v.z)]


def add_hull(u,actors,name,bounds,layout):
    xmin,xmax,ymin,ymax,top = bounds
    bottom = -3.5
    center = layout.cabinet_point((xmin+xmax)/2.,-(ymin+ymax)/2.,(bottom+top)/2.)
    size = (xmax-xmin,ymax-ymin,top-bottom)
    a = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(*center),u.Rotator())
    a.set_actor_label('Street service pillar | '+name+' physical body')
    a.set_folder_path(ROOT+'/Collision')
    a.set_actor_hidden_in_game(True)
    a.set_editor_property('tags',['BreziGenerated','BreziVisualUpgrade20261008',TAG,COLLISION_TAG])
    c = a.get_component_by_class(u.StaticMeshComponent)
    c.set_mobility(u.ComponentMobility.STATIC)
    c.set_visibility(False)
    c.set_hidden_in_game(True)
    c.set_render_in_main_pass(False)
    c.set_render_in_depth_pass(False)
    c.set_cast_shadow(False)
    c.set_editor_property('cast_hidden_shadow',False)
    c.set_visible_in_ray_tracing(False)
    c.set_affect_distance_field_lighting(False)
    c.set_affect_dynamic_indirect_lighting(False)
    c.set_affect_indirect_lighting_while_hidden(False)
    c.set_editor_property('can_ever_affect_navigation',False)
    c.set_editor_property('generate_overlap_events',False)
    c.set_editor_property('can_character_step_up_on',u.CanBeCharacterBase.ECB_NO)
    require(c.set_static_mesh(u.EditorAssetLibrary.load_asset(CUBE)),'Cannot bind cabinet walker hull')
    a.set_actor_scale3d(u.Vector(*(v/100. for v in size)))
    c.set_collision_profile_name('Custom')
    require(not c.get_editor_property('use_default_collision'),'Physical cabinet still inherits cube defaults')
    c.set_collision_enabled(u.CollisionEnabled.QUERY_ONLY)
    c.set_collision_object_type(u.CollisionChannel.ECC_WORLD_STATIC)
    c.set_collision_response_to_all_channels(u.CollisionResponseType.ECR_IGNORE)
    c.set_collision_response_to_channel(u.CollisionChannel.ECC_PAWN,u.CollisionResponseType.ECR_BLOCK)
    return dict(actor=a.get_path_name(),name=name,center=list(center),size=list(size))


def apply(u,actors,output,namespace):
    layout = module('garden-gate-layout')
    forms = module('garden-gate-cabinet-geometry')
    finish = module('garden-gate-finishes')
    require(not any(a.actor_has_tag(TAG) for a in actors.get_all_level_actors()),
            'Cabinets already exist in the selected scene')
    require(layout.CABINET_RIGHT==(1.,0.) and layout.CABINET_FRONT==(0.,1.),
            'Confirm photo-left and service-front directions at the physical gate')
    glb,stats = forms.prepare(output)
    folder = namespace+'/ServicePillars'
    meshes = module('garden-greenhouse-beds').import_geometry(u,folder,glb,stats)
    materials = finish.create(u,namespace)
    require(set(materials)==set(meshes)==set(forms.ROLES),'Cabinet finish and geometry differ')
    origin = layout.cabinet_point(0.,0.,0.)
    renderers = {}
    for role in forms.ROLES:
        mesh = meshes[role]
        material = materials[role]
        mesh.set_material(0,material)
        mesh.set_editor_property('has_navigation_data',False)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save cabinet '+role)
        a = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(*origin),u.Rotator())
        a.set_actor_label('Street service pillars | '+role)
        a.set_folder_path(ROOT)
        a.set_editor_property('tags',['BreziGenerated','BreziVisualUpgrade20261008',TAG])
        c = a.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        require(c.set_static_mesh(mesh),'Failed to place '+role)
        c.set_material(0,material)
        c.set_cast_shadow(role not in ('label','badge','warning'))
        renderers[role] = dict(actor=a.get_path_name(),mesh=mesh.get_path_name(),material=material.get_path_name(),
                               triangles=stats[role]['triangles'])
    physical = [add_hull(u,actors,tag,bounds,layout) for tag,bounds in (('distribution',forms.TALL),('service',forms.LOW))]
    return dict(addedActors=[*[r['actor'] for r in renderers.values()],*[r['actor'] for r in physical]],
                physicalActors=[r['actor'] for r in physical],collisionActors=[r['actor'] for r in physical],
                renderers=renderers,hulls=physical,origin=list(origin),namespace=namespace,
                tallWidthCm=forms.TALL[1]-forms.TALL[0],tallHeightCm=forms.TALL[4],
                lowWidthCm=forms.LOW[1]-forms.LOW[0],lowHeightCm=forms.LOW[4])


def detail_rays(u,mesh,targets):
    dyn = u.DynamicMesh()
    _,success = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
        mesh,dyn,u.GeometryScriptCopyMeshFromAssetOptions(),
        u.GeometryScriptMeshReadLOD(lod_type=u.GeometryScriptLODType.RENDER_DATA),False)
    require(success==u.GeometryScriptOutcomePins.SUCCESS,'Missing compiled cabinet surface')
    sp = next(getattr(u,n) for n in dir(u) if n.startswith('GeometryScript') and
              hasattr(getattr(u,n),'find_nearest_ray_intersection_with_mesh'))
    _,bvh = sp.build_bvh_for_mesh(dyn)
    opts = u.GeometryScriptSpatialQueryOptions()
    result = {}
    for name,(x,z,expected) in targets.items():
        _,hit,_ = sp.find_nearest_ray_intersection_with_mesh(dyn,bvh,u.Vector(x,35.,z),u.Vector(0.,-1.,0.),opts)
        require((expected is None and not hit.hit) or
                (expected is not None and hit.hit and abs(hit.hit_position.y-expected)<.16),
                'Compiled cabinet detail differs at '+name)
        result[name] = round(hit.hit_position.y,3) if hit.hit else None
    return result


def verify(u,actors,stage):
    layout = module('garden-gate-layout')
    found = {a.get_path_name():a for a in actors.get_all_level_actors() if a.actor_has_tag(TAG)}
    require(set(found)==set(stage['addedActors']) and len(found)==10,'Incomplete twin utility pillar assembly')
    targets = {
        'shell':{'lowerServiceDoor':(20.76,51.5,13.58),'recessedDoor':(-29.5,146.,11.72),
                 'pressedPerimeter':(-45.4,151.,12.07)},
        'trim':{'tallLock':(-46.07,129.7,13.13)},
        'black':{'firstCover':(8.16,52.2,14.95),
                 'secondCover':(33.65,52.2,14.95),'centreGap':(20.9,52.2,None)},
        'warning':{'warningCenter':(-29.61,127.52,11.78)},
        'label':{'upperLabel':(-44.85,163.52,12.11),'plinthLabel':(-15.73,42.,11.29),
                 'serviceLabel':(-2.42,85.17,13.615)},
        'badge':{'handwrittenMark':(-15.79,160.81,12.11)}}
    details = {}
    low,near,high,far = layout.CABINET_ENVELOPE_XY_CM
    for role,r in stage['renderers'].items():
        a = found[r['actor']]
        c = a.get_component_by_class(u.StaticMeshComponent)
        mesh = c.get_editor_property('static_mesh')
        require(dist(xyz(a.get_actor_location()),stage['origin'])<.005 and
                dist(xyz(a.get_actor_scale3d()),(1.,1.,1.))<.001 and abs(a.get_actor_rotation().yaw)<.001 and
                c.is_visible() and not c.get_editor_property('hidden_in_game') and
                c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and mesh.get_path_name()==r['mesh'] and
                mesh.get_num_triangles(0)==r['triangles'] and c.get_material(0).get_path_name()==r['material'],
                'Saved physical finish differs: '+role)
        bounds = mesh.get_bounding_box()
        x0,y0,_ = layout.CABINET_CENTER_CM
        require(low-.1<=x0+bounds.min.x and x0+bounds.max.x<=high+.1 and
                near-.1<=y0+bounds.min.y and y0+bounds.max.y<=far+.1,
                'Cabinet extends past physical corner allocation')
        if role in targets:
            details.update(detail_rays(u,mesh,targets[role]))
    for h in stage['hulls']:
        a=found[h['actor']]
        c=a.get_component_by_class(u.StaticMeshComponent)
        require(a.actor_has_tag(COLLISION_TAG) and c.get_editor_property('static_mesh').get_path_name()==CUBE and
                dist(xyz(a.get_actor_location()),h['center'])<.01 and
                dist([v*100 for v in xyz(a.get_actor_scale3d())],h['size'])<.01 and
                not c.is_visible() and c.get_editor_property('hidden_in_game') and not c.get_editor_property('cast_shadow') and
                not c.get_editor_property('render_in_main_pass') and c.get_collision_enabled()==u.CollisionEnabled.QUERY_ONLY and
                c.get_collision_response_to_channel(u.CollisionChannel.ECC_PAWN)==u.CollisionResponseType.ECR_BLOCK,
                'Saved cabinet collision differs: '+h['name'])
    materials = module('garden-gate-finishes').verify(u,stage['namespace'])
    return dict(pillars=2,pawnHulls=2,renderers=len(stage['renderers']),keptInsidePhysicalFenceCorner=True,
                matchedDetails=details,materials=materials,heightsCm=[stage['tallHeightCm'],stage['lowHeightCm']])
