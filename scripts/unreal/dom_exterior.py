"""Outdoor stage of the isolated Dom 2 C/B/B map import.

The caller owns map save, native shader and reload checks. No external
downloads, extra runtime plugins or changes to shared mesh assets.
"""
from collections import Counter, defaultdict
from pathlib import Path
import math

import dom_exterior_geometry as geo
import dom_exterior_materials as mat

require = geo.require
CUBE = '/Engine/BasicShapes/Cube.Cube'
SHELL_LABEL = 'Sunken garden glasshouse / '
FENCE = frozenset('DOM_%05d' % i for i in (*range(1829,1834),1845))
POOL_LINER = frozenset('DOM_%05d' % i for i in range(1865,1869))
M_WALL = mat.PHOTO+'Pool/M_walls.M_walls'
FINISH = {
    'TrackPanel':'Graphite', 'TrackHardware':'Zinc', 'Wicket':'Graphite',
    'WicketHardware':'Steel', 'Threshold':'Concrete', 'Tracks':'Steel',
    'Support':'Graphite', 'Flashings':'Graphite', 'Fixings':'Steel',
    'TimberEdge':'Fascia', 'Vent':'Graphite', 'Fescue':'Grass',
    'Clover':'Leaf', 'Oxeye':'Petal', 'Pollen':'Pollen',
}


def _invisible(actor, component):
    actor.set_actor_hidden_in_game(True)
    component.set_visibility(False)
    component.set_hidden_in_game(True)
    component.set_render_in_main_pass(False)
    component.set_render_in_depth_pass(False)
    component.set_cast_shadow(False)
    component.set_editor_property('cast_hidden_shadow',False)
    component.set_visible_in_ray_tracing(False)
    component.set_affect_distance_field_lighting(False)
    component.set_affect_dynamic_indirect_lighting(False)
    component.set_affect_indirect_lighting_while_hidden(False)
    component.set_receives_decals(False)


def _prepare(u, original, changed):
    glasshouse, gates = {}, set()
    door = None
    for actor in original:
        label = actor.get_actor_label()
        path = actor.get_path_name()
        role = label[len(SHELL_LABEL):] if label.startswith(SHELL_LABEL) else ''
        gate = set(map(str,actor.get_editor_property('tags'))).intersection(geo.REPLACE_GATE)
        if label == 'Greenhouse fixture | OpenDoor':
            require(path.endswith('.StaticMeshActor_1414') and door is None,
                    'Unexpected greenhouse fixture '+path)
            door = actor.get_component_by_class(u.StaticMeshComponent)
            require(door.get_collision_enabled() == u.CollisionEnabled.QUERY_ONLY,
                    'Unexpected installed greenhouse door collision')
            actor.modify()
            door.modify()
            door.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
            changed[path].add('Replaced fixed open-door proxy by a hinged proxy')
        elif role in geo.SHELL_REPLACE or gate:
            c = actor.get_component_by_class(u.StaticMeshComponent)
            require(c and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,
                    'Expected decorative geometry '+path)
            if role in geo.SHELL_REPLACE:
                location = actor.get_actor_location()
                require(all(abs(getattr(location,k)-v)<.03 for k,v in zip('xyz',geo.corner.CENTER_CM))
                        and abs(math.remainder(actor.get_actor_rotation().yaw-geo.corner.YAW_DEG,360.))<.01,
                        'Unexpected greenhouse placement '+path)
                glasshouse[role] = c.get_material(0)
                changed[path].add('Split moving leaf out of installed greenhouse shell')
            else:
                gates.update(gate)
                changed[path].add('Replaced study gate by mechanical assembly')
            actor.modify()
            c.modify()
            _invisible(actor,c)
    require(door and set(glasshouse)==set(geo.SHELL_REPLACE) and gates==set(geo.REPLACE_GATE),
            'Incomplete mechanical source in this release')
    return glasshouse


def _surfaces(u, original, namespace, changed, finishes):
    bindings, cache = [], {}
    for actor in original:
        if actor.get_editor_property('hidden'):
            continue
        tags = set(map(str,actor.get_editor_property('tags')))
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if (not c.get_editor_property('visible') or c.get_editor_property('hidden_in_game')
                    or not c.get_editor_property('render_in_main_pass')):
                continue
            for slot in range(c.get_num_materials()):
                source = c.get_material(slot)
                if not source:
                    continue
                before = source.get_path_name()
                if FENCE.intersection(tags) and before.endswith('/M_MAT_0006.M_MAT_0006'):
                    kind = 'fence'
                    replacement = finishes['Graphite']
                else:
                    # Clipped wall strips lost the tiled surface when the seam
                    # repair was installed. Use the actual wall scan on them.
                    if POOL_LINER.intersection(tags) and '/Water/M_Submerged_real_pool_basin_' in before:
                        source = u.EditorAssetLibrary.load_asset(M_WALL)
                        require(source,'Missing pool wall scan')
                    address = source.get_path_name()
                    kind = mat.classify(address)
                    if not kind:
                        continue
                    if address not in cache:
                        u.log('Dom exterior finish '+address)
                        cache[address] = mat.recoat(u,namespace,source,kind)
                    replacement = cache[address]
                actor.modify()
                c.modify()
                c.set_material(slot,replacement)
                require(c.get_material(slot)==replacement,'Did not bind '+before)
                path = actor.get_path_name()
                changed[path].add(kind)
                bindings.append(dict(actor=path,component=c.get_path_name(),slot=slot,
                                     before=before,after=replacement.get_path_name(),kind=kind))
    counts = dict(Counter(b['kind'] for b in bindings))
    require(all(counts.get(k,0)>=n for k,n in dict(water=1,tile=9,roof=4,deck=4,solar=6,
                plaster=90,cladding=10,blade=10,leaf=50,drive=3,road=3,wall=50,evergreen=1,
                yard=1,farmland=1,shingles=1,coping=20,fence=1).items()),
            'Missing outdoor surfaces '+str(counts))
    return dict(bindings=bindings,finishCounts=counts,coatedMaterials=len(cache))


def _spawn(u, actors, mesh, key, location, yaw, leaf=None, blocker=False):
    rot = u.Rotator(roll=0.,pitch=0.,yaw=yaw)
    actor = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(*location),rot)
    tags = ['BreziVisualUpgrade20261008',geo.STATIC]
    if leaf:
        tags.append(leaf['tag'])
    actor.set_actor_label('Dom 2 / '+(leaf['tag']+' / ' if leaf else '')+key)
    actor.set_folder_path('Brezi/Dom2/Courtyard')
    actor.set_editor_property('tags',tags)
    c = actor.get_component_by_class(u.StaticMeshComponent)
    c.set_mobility(u.ComponentMobility.MOVABLE if leaf else u.ComponentMobility.STATIC)
    if leaf:
        c.set_editor_property('component_tags',[leaf['tag']])
    c.set_editor_property('can_ever_affect_navigation',False)
    c.set_editor_property('generate_overlap_events',False)
    require(c.set_static_mesh(mesh),'Could not bind detail mesh '+key)
    if blocker:
        _invisible(actor,c)
        actor.set_actor_scale3d(u.Vector(*(v/100. for v in leaf['size'])))
        c.set_collision_profile_name('Custom')
        require(not c.get_editor_property('use_default_collision'),'Proxy inherits cube collision')
        c.set_collision_enabled(u.CollisionEnabled.QUERY_ONLY)
        c.set_collision_object_type(u.CollisionChannel.ECC_WORLD_DYNAMIC)
        c.set_collision_response_to_all_channels(u.CollisionResponseType.ECR_IGNORE)
        for channel in (u.CollisionChannel.ECC_PAWN,u.CollisionChannel.ECC_VISIBILITY):
            c.set_collision_response_to_channel(channel,u.CollisionResponseType.ECR_BLOCK)
        c.set_editor_property('can_character_step_up_on',u.CanBeCharacterBase.ECB_NO)
    else:
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        foliage = key in ('Fescue','Clover','Oxeye','Pollen')
        # A combined row of sub-centimetre fasteners spans the whole house
        # in its bounds. Keep those highlights visible but keep them out of
        # shadow and distance-field passes. The host surfaces still cast.
        tiny = key in ('Vent','Fixings','Flashings','TrackHardware')
        if foliage or tiny or key.endswith(('PaneEdges','GlassDoor')):
            c.set_cast_shadow(False)
            c.set_affect_distance_field_lighting(False)
        if foliage or tiny:
            c.set_visible_in_ray_tracing(False)
            c.set_affect_dynamic_indirect_lighting(False)
    return actor.get_path_name()


def _assembly(u, actors, namespace, glasshouse, finishes):
    parts = geo.generate()
    root = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_saved_dir())).resolve()/'Dom2'
    root.mkdir(exist_ok=True,parents=True)
    file = root/'Exterior.glb'
    writer, digest = geo.export(file,parts)
    meshes = writer.import_geometry(u,str(file),namespace+'/Exterior/Mechanical')
    metrics = {}
    for key, part in parts.items():
        mesh = meshes[key]
        triangles = len(part.indices)//3
        require(mesh.get_num_triangles(0)==triangles,'Native triangle count differs '+key)
        box = mesh.get_bounding_box()
        bounds = geo.shell.bounds(part.vertices)
        for actual, expected in zip((box.min,box.max),bounds):
            require(all(abs(getattr(actual,axis)-v)<.04 for axis,v in zip('xyz',expected)),
                    'Native basis differs '+key)
        if key in FINISH:
            finish = finishes[FINISH[key]]
        else:
            finish = glasshouse[key.removeprefix('Fixed').removeprefix('Door')]
        mesh.set_material(0,finish)
        mesh.set_editor_property('has_navigation_data',False)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Could not save '+key)
        metrics[key] = dict(triangles=triangles,localBoundsCm=bounds,mesh=mesh.get_path_name(),
                            material=finish.get_path_name())
    cube = u.EditorAssetLibrary.load_asset(CUBE)
    require(cube,'Missing collision cube')
    additions, moving = [], list(geo.moving_leaves())
    dynamic = {key for leaf in moving for key in leaf['parts']}
    for key,mesh in meshes.items():
        if key not in dynamic:
            location,yaw = (geo.corner.CENTER_CM,geo.corner.YAW_DEG) if key.startswith('Fixed') else ((0.,0.,0.),0.)
            additions.append(_spawn(u,actors,mesh,key,location,yaw))
    for leaf in moving:
        placement = (leaf['center'],leaf['yaw'],leaf)
        leaf['actors'] = [_spawn(u,actors,meshes[key],key,*placement) for key in leaf['parts']]
        leaf['proxy'] = _spawn(u,actors,cube,'Collision',*placement,blocker=True)
        additions.extend([*leaf['actors'],leaf['proxy']])
    return dict(addedActors=additions,mechanisms=moving,geometry=metrics,geometrySha256=digest,
                meshTriangles=sum(m['triangles'] for m in metrics.values()),
                railCentresYcm=geo.RAILS)


def run(u, namespace):
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    original = list(actors.get_all_level_actors())
    changed = defaultdict(set)
    glasshouse = _prepare(u,original,changed)
    finishes = {k:mat.fresh(u,namespace,k) for k in sorted(mat.FINISHES)}
    surfaces = _surfaces(u,original,namespace,changed,finishes)
    assembly = _assembly(u,actors,namespace,glasshouse,finishes)
    return dict(changedActors=sorted(changed),changeReasons={k:sorted(v) for k,v in changed.items()},
                waterChannels=mat.CHANNELS,detailMaterials=len(finishes),**surfaces,**assembly)
