"""Fit greenhouse gravel into the parcel turf and author walking contact for the shell and beds."""
from importlib import util
import json
from math import cos, hypot, radians, sin
from pathlib import Path
from typing import NamedTuple


OWNER = 'scripts/unreal/garden-greenhouse-site.py'
TAG = 'BreziGardenGreenhouseWall'
CUBE = '/Engine/BasicShapes/Cube.Cube'
SOURCE_TURF = '/Game/Brezi/VisualUpgrade/ExteriorPhoto/GardenGround/M_blade_M_lawn_photographic_blade'
PAD = (-102., 102., -181., 132.)
APPROACH = (-52., 52., -232., -181.)


class Box(NamedTuple):
    x: float
    y: float
    width: float
    length: float
    bottom: float = -48.
    top: float = 150.
    yaw: float = 0.


# Wall centers and extents. The inner jamb faces coincide with the 82.8 cm glazed door opening.
WALLS = {
    'West': Box(-95., 0., 2.0, 250.), 'East': Box(95., 0., 2.0, 250.),
    'Rear': Box(0., 125., 190., 2.0),
    'FrontLeft': Box(-68.2, -125., 53.6, 2.0), 'FrontRight': Box(68.2, -125., 53.6, 2.0),
}

# The 84° inward-opening leaf shares the lowered threshold. The lateral
# bed boxes fill the flush planting shelves behind the visible retaining wall.
DOOR_MID = (0.15 + 83.8) / 2.
FIXTURES = {
    'OpenDoor': Box(-41.5 + DOOR_MID*cos(radians(84.)), -122.8 + DOOR_MID*sin(radians(84.)),
                    83.65, 3.2, -45.8, 160.4, 84.),
    'WestBed': Box(-67.45, .5, 52.1, 245., -51., .9),
    'EastBed': Box(67.45, .5, 52.1, 245., -51., .9),
    'WestStairCheek': Box(-45.4, -167.5, 8., 91., -51., .9),
    'EastStairCheek': Box(45.4, -167.5, 8., 91., -51., .9),
}
SUPPORTS = {
    # The top landing's hidden riser touches the intact lawn at the stair lip.
    # Its top sits 1.5 mm beneath the parcel to keep the original outer support.
    'TopLanding': Box(0., -218.5, 92., 11., -54., -.15),
    'UpperTread': Box(0., -197., 92., 32., -54., -16.),
    'MiddleTread': Box(0., -165., 92., 32., -54., -32.),
    'Aisle': Box(0., -13., 92., 272., -54., -48.),
}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def mask_code(layout):
    cx, cy, _ = layout.world_point(0., 0., 0.)
    c, s = cos(radians(layout.YAW_DEG)), sin(radians(layout.YAW_DEG))
    left, right, front, rear = PAD
    return f'''float2 d = P.xy - float2({cx:.9f},{cy:.9f});
float2 q = float2(dot(d,float2({c:.12f},{s:.12f})), dot(d,float2({-s:.12f},{c:.12f})));
bool apron = q.x >= {left:.3f} && q.x <= {right:.3f} && q.y >= {front:.3f} && q.y <= {rear:.3f};
bool approach = q.x >= {APPROACH[0]:.3f} && q.x <= {APPROACH[1]:.3f} && q.y >= {APPROACH[2]:.3f} && q.y <= {APPROACH[3]:.3f};
return (apron || approach) ? 0.0 : Coverage;'''


def clipped_turf(u, source, namespace, layout):
    spec = util.spec_from_file_location('greenhouse_turf_graph', Path(__file__).with_name('visual-upgrade-exterior.py'))
    helper = util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    writer = helper.Writer(u, namespace)
    assets, library = u.EditorAssetLibrary, u.MaterialEditingLibrary
    path = namespace.rstrip('/') + '/Site/M_ParcelTurfAtGreenhouse'
    require(not assets.does_asset_exist(path), 'Greenhouse turf material already exists')
    require(source.get_editor_property('blend_mode') == u.BlendMode.BLEND_MASKED,
            'Expected masked native lawn foliage')
    material = assets.duplicate_asset(source.get_path_name(), path)
    require(material, 'Could not duplicate parcel turf material')
    pos = writer.node(material, 'greenhouse-gravel-ground-position', u.MaterialExpressionWorldPosition)
    previous = writer.input(material, 'OPACITY_MASK')
    mask = writer.custom(material, 'greenhouse-gravel-cutout', mask_code(layout),
                         {'P': (pos, ''), 'Coverage': previous}, 1)
    writer.out(mask, 'OPACITY_MASK')
    usage = next(getattr(u.MaterialUsage, name) for name in dir(u.MaterialUsage)
                 if name.replace('_', '').upper() == 'MATUSAGEINSTANCEDSTATICMESHES')
    library.set_base_material_usage(material, usage, True)
    require(not library.recompile_material(material), 'Could not compile greenhouse turf cutout')
    assets.set_metadata_tag(material, 'BreziGeneratedBy', OWNER)
    require(assets.save_loaded_asset(material, False), 'Could not save greenhouse turf cutout')
    return material


def near_pad(u, component, layout):
    # Native HISM broad phase limits the search to the garden corner. The test
    # below includes whole tuft bounds even when its root is just outside the pad.
    left, right, _, rear = PAD
    front = APPROACH[2]
    center = u.Vector(*layout.world_point((left + right) / 2., (front + rear) / 2., 0.))
    radius = hypot((right - left) / 2., (rear - front) / 2.)
    mesh_bounds = component.get_editor_property('static_mesh').get_bounds()
    matches = 0
    for index in component.get_instances_overlapping_sphere(center, radius + 50., True):
        transform = component.get_instance_transform(index, True)
        if isinstance(transform, tuple):
            require(transform[0], 'Unreadable garden turf instance transform')
            transform = transform[1]
        origin = transform.transform_location(mesh_bounds.origin)
        x, y, _ = layout.local_point(origin.x, origin.y, origin.z)
        scale = transform.scale3d
        reach = mesh_bounds.sphere_radius * max(abs(scale.x), abs(scale.y), abs(scale.z))
        if any(hypot(max(a - x, 0., x - b), max(c - y, 0., y - d)) <= reach
               for a, b, c, d in (PAD, APPROACH)):
            matches += 1
    return matches


def turf_bindings(u, actors, namespace, layout):
    material, bindings = None, []
    for actor in actors.get_all_level_actors():
        if not actor.get_actor_label().startswith('EX_lawn_photo_'):
            continue
        component = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(component and component.get_num_materials() == 1, 'Unexpected parcel turf cluster')
        if not component.is_visible() or component.get_editor_property('hidden_in_game'):
            continue
        matches = near_pad(u, component, layout)
        if not matches:
            continue
        source = component.get_material(0)
        require(source and source.get_path_name().split('.')[0] == SOURCE_TURF,
                'Unexpected garden turf source on ' + actor.get_actor_label())
        if material is None:
            material = clipped_turf(u, source, namespace, layout)
        actor.modify()
        component.modify()
        component.set_material(0, material)
        require(component.get_material(0) == material, 'Greenhouse turf cutout binding failed')
        bindings.append(dict(actor=actor.get_path_name(), component=component.get_path_name(), slot=0,
                             before=source.get_path_name(), after=material.get_path_name(),
                             overlappingTuftBounds=matches, instances=component.get_instance_count()))
    require(bindings, 'Greenhouse footprint does not overlap the expected managed turf')
    return bindings


def add_box(u, actors, mesh, name, box, layout):
    location = u.Vector(*layout.world_point(box.x, box.y, (box.bottom + box.top) / 2.))
    rotation = u.Rotator(roll=0., pitch=0., yaw=layout.YAW_DEG + box.yaw)
    actor = actors.spawn_actor_from_class(u.StaticMeshActor, location, rotation)
    require(actor, 'Could not add greenhouse ' + name)
    role = 'wall' if name in WALLS else ('floor' if name in SUPPORTS else 'fixture')
    actor.set_actor_label('Greenhouse ' + role + ' | ' + name)
    actor.set_folder_path('Brezi/GardenGreenhouse/Collision')
    actor.set_actor_hidden_in_game(True)
    tag = {'wall': TAG, 'floor': 'BreziGardenGreenhouseFloor', 'fixture': 'BreziGardenGreenhouseFixture'}[role]
    actor.set_editor_property('tags', ['BreziGenerated', 'BreziVisualUpgrade20261008', tag])
    c = actor.get_component_by_class(u.StaticMeshComponent)
    c.set_mobility(u.ComponentMobility.STATIC)
    c.set_visibility(False)
    c.set_hidden_in_game(True)
    c.set_render_in_main_pass(False)
    c.set_render_in_depth_pass(False)
    c.set_cast_shadow(False)
    c.set_editor_property('cast_hidden_shadow', False)
    c.set_visible_in_ray_tracing(False)
    c.set_affect_distance_field_lighting(False)
    c.set_affect_dynamic_indirect_lighting(False)
    c.set_affect_indirect_lighting_while_hidden(False)
    c.set_receives_decals(False)
    c.set_editor_property('can_ever_affect_navigation', False)
    c.set_editor_property('generate_overlap_events', False)
    require(c.set_static_mesh(mesh), 'Could not bind standard collision cube')
    actor.set_actor_scale3d(u.Vector(box.width / 100., box.length / 100., (box.top - box.bottom) / 100.))
    # StaticMeshActor inherits the cube's BlockAll profile on load until an
    # explicit component profile disconnects it from the mesh's body setup.
    c.set_collision_profile_name('Custom')
    require(not c.get_editor_property('use_default_collision'), 'Wall still inherits cube collision')
    c.set_collision_enabled(u.CollisionEnabled.QUERY_ONLY)
    c.set_collision_object_type(u.CollisionChannel.ECC_WORLD_STATIC)
    c.set_collision_response_to_all_channels(u.CollisionResponseType.ECR_IGNORE)
    c.set_collision_response_to_channel(u.CollisionChannel.ECC_PAWN, u.CollisionResponseType.ECR_BLOCK)
    if name in SUPPORTS:
        c.set_editor_property('component_tags', ['BreziWalkSurface', 'BreziSourceObjectId=DOM_00001',
                                                 'BreziWalkSurfaceId=garden-greenhouse-' + name])
        c.set_editor_property('can_character_step_up_on', u.CanBeCharacterBase.ECB_YES)
    elif name in FIXTURES:
        c.set_editor_property('can_character_step_up_on', u.CanBeCharacterBase.ECB_NO)
    return actor.get_path_name()


def apply(u, actors, output, namespace):
    import greenhouse_layout as layout
    spec = util.spec_from_file_location('greenhouse_excavation',Path(__file__).with_name('garden-greenhouse-terrain.py'))
    terrain = util.module_from_spec(spec)
    spec.loader.exec_module(terrain)
    changes, ground = terrain.bindings(u,actors,namespace,layout)
    bindings = turf_bindings(u, actors, namespace, layout)
    mesh = u.EditorAssetLibrary.load_asset(CUBE)
    require(mesh, 'Cannot load engine cube with simple collision')
    walls = {name: add_box(u, actors, mesh, name, box, layout) for name, box in WALLS.items()}
    fixtures = {name: add_box(u, actors, mesh, name, box, layout) for name, box in FIXTURES.items()}
    supports = {name: add_box(u, actors, mesh, name, box, layout) for name, box in SUPPORTS.items()}
    colliders = [*walls.values(), *fixtures.values(), *supports.values()]
    return dict(owner=OWNER, bindings=bindings, walls=walls, fixtures=fixtures, supports=supports,
                supportActors=list(supports.values()), collisionActors=colliders, addedActors=colliders,
                renderChanges=changes, terrain=ground, padLocalBoundsCm=list(PAD),
                approachLocalBoundsCm=list(APPROACH), clearDoorWidthCm=82.8)


def sphere_hit(u, component, layout, start, end, radius):
    result = component.sphere_trace_component(u.Vector(*layout.world_point(*start)),
                                               u.Vector(*layout.world_point(*end)), radius, False, False, False)
    if isinstance(result, tuple) and result and isinstance(result[0], bool):
        return result[0]
    return bool(result)


def capsule_trace(u, context, layout, start, end, radius, half_height):
    hit = u.SystemLibrary.capsule_trace_single_by_profile(
        context, u.Vector(*layout.world_point(*start)), u.Vector(*layout.world_point(*end)),
        radius, half_height, 'Pawn', False, [], u.DrawDebugTrace.NONE, False)
    return hit.to_dict() if hit else None


def verify(u, actors, report):
    import greenhouse_layout as layout
    world = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    for binding in report['bindings']:
        c = world[binding['actor']].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        material = c.get_material(binding['slot'])
        require(material.get_path_name() == binding['after'] and c.get_instance_count() == binding['instances'],
                'Saved greenhouse turf differs')
        root = u.MaterialEditingLibrary.get_material_property_input_node(material, u.MaterialProperty.MP_OPACITY_MASK)
        require(root and root.get_editor_property('code') == mask_code(layout), 'Saved turf cutout differs from pad')
    contract = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_content_dir())) / 'Data/walking.json'
    walking = json.loads(contract.read_text())
    radius, half_height = float(walking['capsuleRadiusCm']), float(walking['capsuleHalfHeightCm'])
    require(radius > 0. and 2. * radius < report['clearDoorWidthCm'], 'Walker capsule does not fit greenhouse door')
    paths = {**report['walls'], **report['fixtures'], **report['supports']}
    for name, path in paths.items():
        actor = world[path]
        c = actor.get_component_by_class(u.StaticMeshComponent)
        require(actor.get_editor_property('hidden') and not c.is_visible() and c.get_editor_property('hidden_in_game')
                and not c.get_editor_property('render_in_main_pass') and not c.get_editor_property('render_in_depth_pass')
                and c.get_editor_property('static_mesh').get_path_name() == CUBE
                and not c.get_editor_property('use_default_collision') and str(c.get_collision_profile_name()) == 'Custom'
                and c.get_collision_enabled() == u.CollisionEnabled.QUERY_ONLY
                and not c.get_editor_property('can_ever_affect_navigation') and not c.get_editor_property('generate_overlap_events'),
                'Saved greenhouse wall visibility or collision policy differs: ' + name)
        for channel_name in dir(u.CollisionChannel):
            if not channel_name.startswith('ECC_') or channel_name in ('ECC_MAX', 'ECC_OVERLAP_ALL_DEPRECATED'):
                continue
            channel = getattr(u.CollisionChannel, channel_name)
            response = u.CollisionResponseType.ECR_BLOCK if channel == u.CollisionChannel.ECC_PAWN else u.CollisionResponseType.ECR_IGNORE
            require(c.get_collision_response_to_channel(channel) == response, 'Unexpected wall response on ' + channel_name)
        if name in SUPPORTS:
            require(c.component_has_tag('BreziWalkSurface') and c.component_has_tag('BreziSourceObjectId=DOM_00001')
                    and c.get_editor_property('can_character_step_up_on') == u.CanBeCharacterBase.ECB_YES,
                    'Greenhouse stair lost its parcel support identity: ' + name)
            continue
        if name in FIXTURES:
            require(c.get_editor_property('can_character_step_up_on') == u.CanBeCharacterBase.ECB_NO,
                    'Greenhouse fixture can be stepped onto: ' + name)
            continue
        box = WALLS[name]
        x, y = box.x, box.y
        dx, dy = (50., 0.) if box.width < box.length else (0., 50.)
        require(sphere_hit(u, c, layout, (x-dx, y-dy, 90.), (x+dx, y+dy, 90.), radius),
                'Cannot sweep walker radius into greenhouse wall: ' + name)
        require(not sphere_hit(u, c, layout, (0., -235., 90.), (0., 80., 90.), radius),
                'Wall obstructs greenhouse door or aisle: ' + name)
    context = world[report['walls']['West']]
    probes = {'OpenDoor': ((0., -76., -48.),(-74., -76., -48.)),
              'WestBed': ((0., 8., -48.), (-75., 8., -48.)), 'EastBed': ((0., 8., -48.), (75., 8., -48.)),
              'WestStairCheek': ((0., -187., -16.),(-68., -187., -16.)),
              'EastStairCheek': ((0., -187., -16.),(68., -187., -16.))}
    def level(xyz):
        x,y,h = xyz
        return x,y,h+half_height+2.15
    for name,(start,end) in probes.items():
        hit = capsule_trace(u,context,layout,level(start),level(end),radius,half_height)
        require(hit and hit['hit_actor'] == world[paths[name]], 'Standing capsule missed fixture ' + name + ': ' + str(hit))
    parcel_path = next(r['actor'] for r in report['terrain'] if r['id']=='DOM_00001')
    stations = [(-241.,0.,parcel_path), (-187.,-16.,paths['UpperTread']),
                (-155.,-32.,paths['MiddleTread']), (-122.,-48.,paths['Aisle']), (94.,-48.,paths['Aisle'])]
    measurements = []
    for x in (-3.,0.,3.):
        previous = None
        for y,top,expected in stations:
            # Sweep vertically from above grade; a residual polygon across the
            # opening would intercept the full standing capsule before the tread.
            hit = capsule_trace(u,context,layout,(x,y,half_height+35.),(x,y,half_height-56.),radius,half_height)
            require(hit and hit['hit_actor']==world[expected], f'Wrong support under standing capsule at ({x},{y}): {hit}')
            actual_z = layout.local_point(hit['impact_point'].x,hit['impact_point'].y,hit['impact_point'].z)[2]
            require(abs(actual_z-top)<.35 and hit['impact_normal'].z>.98,'Unlevel stair support or incorrect height')
            measurements.append(dict(x=x,y=y,z=round(actual_z,3),actor=expected))
            if previous:
                py,pz = previous
                # Move across the lip, then lower the capsule on device-sized
                # steps. The reverse path is within the native 22 cm step limit.
                require(pz-top<=walking['maxStepHeightCm'], 'Stair exceeds walking contract step height')
                horiz = capsule_trace(u,context,layout,level((x,py,pz)),level((x,y,pz)),radius,half_height)
                require(horiz is None, 'Horizontal approach or aisle obstructed: ' + str(horiz))
                if top != pz:
                    lower = capsule_trace(u,context,layout,level((x,y,pz)),level((x,y,top)),radius,half_height)
                    require(lower is None, 'Capsule descent blocked above a stair: ' + str(lower))
            previous = y,top
    return dict(wallsVerified=len(report['walls']), sweptWallContacts=len(report['walls']),
                fixtureCapsuleContacts=list(probes),clearStandingCapsuleRoutes=3,walkerHalfHeightCm=half_height,
                clearDoorAndAisleSweeps=len(report['walls']),walkerRadiusCm=radius,measuredSupports=measurements,
                turfComponentsVerified=len(report['bindings']),
                overlappingTuftBounds=sum(b['overlappingTuftBounds'] for b in report['bindings']))
