"""Clear the western play lawn of its decorative bed, slabs and outlying ornamental clumps."""
from collections import defaultdict, deque
from importlib import util
from pathlib import Path


HERE = Path(__file__).resolve().parent


def module(name):
    spec = util.spec_from_file_location(name.replace('-', '_'), HERE / (name+'.py'))
    m = util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


layout = module('garden-corner-layout')
performance = module('performance-optimize')
require = performance.require
HARDSCAPE_IDS = tuple(f'DOM_{n:05}' for n in range(1961, 1966))
CARD_IDS = tuple(f'DOM_{n:05}' for n in (*range(1967, 1976), *range(1982, 1991)))
SOURCE_IDS = set(HARDSCAPE_IDS + CARD_IDS)
FERNS = ('Photo garden | fern', 'Photo garden | groundcover', 'Photo garden | tussock')
ORNAMENTALS = ('plants_', 'EX_ornamental_', 'EX_groundcover_', 'EX_shrub_', 'EX_nettle_', 'EX_grass_',
               'R34_fern_', 'R36_periwinkle_')
CHECK_POINTS = ((-1110.,-145.),(-1045.,-225.),(-975.,-302.),(-910.,-382.),
                (-1100.,-398.),(-950.,-453.),(-743.,-526.),(-1100.,370.),(-1086.5,530.))


def on_lawn(x, y):
    # The 4.2 m gate is in the front fence at Y=780. The private side of
    # the garage/deck and the open lawn behind it have different east edges.
    if y >= 780. or x >= (-395. if y <= -230. else -876.):
        return False
    (x0,y0),(x1,y1) = layout.WEST_FENCE_CM
    (x2,y2),(x3,y3) = layout.FIELD_FENCE_CM
    west = x0+(y-y0)*(x1-x0)/(y1-y0)
    rear = y2+(x-x2)*(y3-y2)/(x3-x2)
    return x > west and y > rear


def relevant(label):
    return label in FERNS or label.startswith(ORNAMENTALS)


def old_source(actor):
    values = SOURCE_IDS.intersection(map(str, actor.get_editor_property('tags')))
    require(len(values)<=1, 'Mixed ornamental source IDs')
    return next(iter(values),None)


def indices(c):
    result = []
    for i in range(c.get_instance_count()):
        t = c.get_instance_transform(i,True)
        if isinstance(t, tuple):
            require(t[0], 'Missing world-space ornamental transform')
            t = t[1]
        if on_lawn(t.translation.x,t.translation.y):
            result.append(i)
    return result


def record(values):
    return {'instanceCount':len(values),'orderedInstanceTransformsSha256':performance.digest(values)}


def filter_roots(c, actor, remove):
    values = [performance.instance_value(c,i) for i in range(c.get_instance_count())]
    drop = set(remove)
    wanted = [v for i,v in enumerate(values) if i not in drop]
    stride = int(c.get_editor_property('num_custom_data_floats'))
    src = list(c.get_editor_property('per_instance_sm_custom_data'))
    require(len(src)==len(values)*stride, 'Unrecognized ornamental per-instance data layout')
    actor.modify()
    c.modify()
    require(c.remove_instances(remove), 'Cannot remove selected ornamentals in '+actor.get_actor_label())
    # UE's HISM removes with swaps. Restore the original survivor order from
    # its own post-removal native matrices; no matrix decompositions are written.
    left = [performance.instance_value(c,i) for i in range(c.get_instance_count())]
    position = defaultdict(deque)
    for j,value in enumerate(left):
        position[repr(value)].append(j)
    order = [position[repr(value)].popleft() for value in wanted]
    raw = c.get_editor_property('per_instance_sm_data')
    c.set_editor_property('per_instance_sm_data',[raw[i] for i in order])
    if stride:
        kept_data = [v for i in range(len(values)) if i not in drop for v in src[i*stride:(i+1)*stride]]
        c.set_editor_property('per_instance_sm_custom_data',kept_data)
    actor.synchronize_instance_bounds()
    actual = [performance.instance_value(c,i) for i in range(c.get_instance_count())]
    require(actual==wanted, 'Surviving plant transforms or root order changed')
    return {'actor':actor.get_path_name(),'component':c.get_path_name(),'before':record(values),'after':record(actual)}


def floor(u, actors):
    # The commandlet does not create the game's physics scene. Read the real
    # LOD0 triangles used by complex-as-simple collision and intersect them in
    # world space; the field test through the packaged pawn is independent.
    parcel, = [a for a in actors.get_all_level_actors() if a.actor_has_tag('DOM_00001')]
    c = parcel.get_component_by_class(u.StaticMeshComponent)
    mesh = c.get_editor_property('static_mesh')
    require(c.get_collision_enabled()==u.CollisionEnabled.QUERY_AND_PHYSICS and
            c.get_collision_response_to_channel(u.CollisionChannel.ECC_PAWN)==u.CollisionResponseType.ECR_BLOCK and
            mesh.get_editor_property('body_setup').get_editor_property('collision_trace_flag')==
            u.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE, 'Unexpected parcel walk collision')
    geometry = u.DynamicMesh()
    _,outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(mesh,geometry,
        u.GeometryScriptCopyMeshFromAssetOptions(),u.GeometryScriptMeshReadLOD(lod_type=u.GeometryScriptLODType.RENDER_DATA),False)
    require(outcome==u.GeometryScriptOutcomePins.SUCCESS,'Cannot read parcel collision geometry')
    spatial = next(getattr(u,n) for n in dir(u) if n.startswith('GeometryScript') and
                   hasattr(getattr(u,n),'find_nearest_ray_intersection_with_mesh'))
    _,tree = spatial.build_bvh_for_mesh(geometry)
    opts = u.GeometryScriptSpatialQueryOptions()
    t = c.get_world_transform()
    proof = []
    for x,y in CHECK_POINTS:
        start = t.inverse_transform_location(u.Vector(x,y,35.))
        direction = t.inverse_transform_location(u.Vector(x,y,-25.))-start
        _,hit,_ = spatial.find_nearest_ray_intersection_with_mesh(geometry,tree,start,direction,opts)
        require(hit.hit, 'No underlying parcel collision triangle at '+str((x,y)))
        z = t.transform_location(hit.hit_position).z
        require(abs(z+6.5)<.15, 'Wrong parcel collision grade at '+str((x,y,z)))
        proof.append([x,y,round(z,4),parcel.get_path_name()])
    return proof


def apply(u, actors, output, namespace):
    sources, groups = {}, []
    for actor in actors.get_all_level_actors():
        source = old_source(actor)
        if source:
            require(source not in sources and actor.get_actor_label().startswith(source+' ·'), 'Duplicate target '+source)
            sources[source] = actor
        elif relevant(actor.get_actor_label()):
            c = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
            if not c:
                continue
            selected = indices(c)
            if selected:
                require(c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Unexpected ornamental collision')
                groups.append((actor,c,selected))
    require(set(sources)==SOURCE_IDS and len(groups)==44 and sum(len(g[2]) for g in groups)==503,
            'Unexpected map census for western planting')
    report = {'addedActors':[],'bindings':[],'removedActors':[],'renderChanges':[],'nativeSources':{},
              'ornamentalRoots':{},'retiredWalkIds':list(HARDSCAPE_IDS)}
    for source, actor in sorted(sources.items()):
        c = actor.get_component_by_class(u.StaticMeshComponent)
        require(c and (source in HARDSCAPE_IDS)==(c.get_collision_enabled()!=u.CollisionEnabled.NO_COLLISION),
                'Source collision classification differs for '+source)
        path = actor.get_path_name()
        report['nativeSources'][source] = path
        report['removedActors'].append(path)
        require(actors.destroy_actor(actor),'Cannot retire decorative source '+source)
    for actor,c,remove in groups:
        path = actor.get_path_name()
        report['ornamentalRoots'][path] = {'label':actor.get_actor_label(),'original':c.get_instance_count(),
                                           'removed':remove}
        if len(remove)==c.get_instance_count():
            report['removedActors'].append(path)
            require(actors.destroy_actor(actor), 'Cannot retire empty ornamental group')
        else:
            report['renderChanges'].append(filter_roots(c,actor,remove))
    report['floorTraces'] = floor(u, actors)
    return report


def verify(u, actors, report):
    live = {a.get_path_name():a for a in actors.get_all_level_actors()}
    # New turf patches can reuse the object names of destroyed HISM actors.
    # Match their authored identities; a fixture or an original plant must never survive.
    reused = set(report['removedActors']).intersection(live)
    require(all(old_source(a) is None for a in live.values())
            and all(p in report['ornamentalRoots'] and live[p].actor_has_tag('BreziGateGardenTurf')
                    and live[p].get_actor_label() != report['ornamentalRoots'][p]['label'] for p in reused),
            'A western slab, planting card or removed group survived')
    changed = {r['actor']:r['after'] for r in report['renderChanges']}
    for path,actor in live.items():
        if not relevant(actor.get_actor_label()):
            continue
        c = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        if c:
            require(not indices(c), 'A decorative plant remains on the football lawn: '+path)
            if path in changed:
                require(record([performance.instance_value(c,i) for i in range(c.get_instance_count())])==changed[path],
                        'Reloaded ornamental survivors changed')
    traces = floor(u, actors)
    require(traces==report['floorTraces'], 'The parcel walk surface changed on reload')
    return {'removedNativeSources':len(report['nativeSources']),'removedOrnamentalRoots':sum(len(g['removed'])
            for g in report['ornamentalRoots'].values()),'partiallyFilteredGroups':len(changed),
            'removedActors':len(report['removedActors']),'nativeFloorTraces':traces}
