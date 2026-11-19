"""Plant the C/B/B garden with layered, collision-free native foliage instances.

Positions are design-space metres, heights are centimetres. A terrace-side
specimen, a second open-crown tree and grouped understory leave the pool, deck,
garden stepping stones, access routes and both house setbacks clear.
"""
from collections import defaultdict
import math
import random

TAG = 'BreziExteriorPhotoGarden'
EXT = '/Game/Brezi/Exterior20260926'
GEOMETRY = EXT + '/Geometry'
MATERIALS = EXT + '/Materials/M_'
FERN = '/Game/Brezi/GardenFernOnly20261002R34'
PERIWINKLE = '/Game/Brezi/GardenPeriwinkle20261002R36'
BURKEA = '/Game/Brezi/OriginalTree20261002R24'


def plant_mesh(family, folder, model, lod):
    return f'{GEOMETRY}/Plants_{family}/{folder}/StaticMeshes/{model}_LOD{lod}'


# These are the local photographic atlases paired with their original UVs.
# The original Nanite master keeps the shaped leaflets. The earlier generic
# 95k reduction collapsed most leaflets to isolated triangles; even a correct
# opacity atlas cannot recover the geometry that reduction removed.
LIBRARY = {
    'specimen': (BURKEA + '/Geometry/source-import-untransformed/StaticMeshes/BezierCurve_002',
                 [BURKEA + '/Materials/M_ph_original_tree_small_02_branches_r24',
                  '/Game/Brezi/BurkeaTransmission20261002R44/Materials/M_burkea_leaf_transmission_r44',
                  BURKEA + '/Materials/M_ph_original_tree_small_02_trunk_r24']),
    'orchard': (plant_mesh(39, 'canopy_fullness_orchard_r1_c', 'canopy_fullness_orchard_r1_c', 0),
                [MATERIALS + 'ph_tree_small_02_branches',
                 '/Game/Brezi/CanopyTransmissionR1/Materials/M_canopy_transmission_green_r1']),
    'shrub': (plant_mesh(4, 'shrub_broadleaf', 'PH_shrub_broadleaf_a', 1), [MATERIALS + 'ph_shrub_04']),
    'shoot': (plant_mesh(3, 'vine_broadleaf', 'PH_vine_broadleaf_b', 1), [MATERIALS + 'ph_shrub_01']),
    'plume': (plant_mesh(15, 'garden_masters_r3', 'garden_feather_r3_c', 1),
              [MATERIALS + 'garden_blade_photo', MATERIALS + 'garden_blade_green', MATERIALS + 'garden_plume_silk']),
    'fern': (FERN + '/Geometry/StaticMeshes/R34_fern_02_c_LOD0',
             [FERN + '/Fern/Materials/M_ph_original_fern_02_b_r25']),
    'groundcover': (PERIWINKLE + '/Geometry/StaticMeshes/periwinkle_plant_02_LOD0',
                    [PERIWINKLE + '/Materials/M_ph_original_periwinkle_r36']),
    'tussock': (plant_mesh(2, 'grass_medium_02', 'PH_grass_medium_02_b', 0), [MATERIALS + 'ph_grass_medium_02']),
}


def planting_plan():
    rng = random.Random(601226)
    groups = defaultdict(list)

    def place(kind, x, y, height, yaw=None, ground=-6.5):
        groups[kind].append((x, y, ground, height, yaw if yaw is not None else rng.uniform(0, 360)))

    place('specimen', 8.75, 21.05, 408, 169)
    place('orchard', 2.65, 8.7, 354, 28)

    # An uneven mixed hedge follows the actual oblique rear fence. Three
    # drifts leave open gaps. Both edges of each drift taper in height.
    for left, right in ((0.7, 6.8), (9.8, 17.9), (20.9, 28.9)):
        x = left
        while x <= right:
            t = (x - left) / (right - left)
            fence_y = 23.2 + (x + 1.024) * 1.297 / 32.055
            y = fence_y - rng.uniform(0.58, 0.82)
            height = 62 + 58 * math.sin(t * math.pi) + rng.uniform(-9, 12)
            place('shrub' if rng.random() < 0.6 else 'shoot', x, y, height, ground=-3)
            if rng.random() < 0.65:
                place('tussock', x + 0.22, y - rng.uniform(0.35, 0.55), rng.uniform(22, 39))
            x += rng.uniform(0.89, 1.25)

    # Feather grass silhouettes emerge from the denser groundcover in three
    # groups across the front. Leave the garage, entrance path and windows open.
    for cx, cy, height in ((12.4, 1.64, 72), (17.9, 1.47, 86), (26.1, 1.55, 68)):
        for dx, dy, size in ((-0.65, 0.21, 0.76), (-0.02, 0.50, 1), (0.63, 0.24, 0.89)):
            place('plume', cx + dx, cy + dy, height * size)
        for dx, dy, size in ((-0.89, -0.05, 31), (-0.36, -0.26, 26),
                             (0.31, -0.13, 39), (0.84, -0.02, 25)):
            place('tussock', cx + dx, cy + dy, size)

    # Understory is concentrated under the open canopy and along the back of
    # the western perennial bed. Keep the mown area between the beds generous.
    for cx, cy, rotation in ((7.85, 20.90, 0.5), (8.42, 21.66, 2.8),
                             (2.51, 9.46, 1.3), (1.99, 8.23, -1.5),
                             (5.96, 16.83, 1.6), (7.20, 16.88, -0.7)):
        for kind, dx, dy, h in (('fern', 0, 0, 46), ('fern', 0.43, 0.20, 34),
                                ('groundcover', -0.27, 0.28, 17),
                                ('groundcover', 0.14, 0.44, 14), ('groundcover', -0.45, -0.11, 19)):
            x = cx + dx * math.cos(rotation) - dy * math.sin(rotation)
            y = cy + dx * math.sin(rotation) + dy * math.cos(rotation)
            place(kind, x, y, h * rng.uniform(0.89, 1.10))

    # These pockets sit inside the two polygonal mulch beds, between the
    # existing taller flowers. A larger frond and two younger plants cast
    # shadows on the mulch and obscure the regular spacing of the low plugs.
    for x, y, height, direction in (
            (4.17, 14.65, 36, 30), (5.52, 15.03, 48, 75), (6.93, 15.41, 51, 128),
            (7.68, 16.21, 42, 209), (29.68, 16.09, 53, 270), (29.76, 18.02, 39, 197),
            (29.77, 19.76, 49, 126), (29.77, 21.30, 45, 54)):
        angle = math.radians(direction)
        place('fern', x, y, height, direction, ground=-2.9)
        place('fern', x + 0.23 * math.cos(angle), y + 0.23 * math.sin(angle),
              height * 0.69, direction + 127, ground=-2.9)
        place('groundcover', x - 0.29 * math.cos(angle), y - 0.29 * math.sin(angle),
              height * 0.40, direction + 61, ground=-2.9)

    return dict(groups)


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def plant_transform(u, row, box):
    x, y, ground, height, yaw = row
    scale = height / (box.max.z - box.min.z)
    half_angle = math.radians(yaw) / 2
    transform = u.Transform()
    transform.set_editor_property('translation', u.Vector((x - 15.2) * 100, (10.8 - y) * 100,
                                                          ground - box.min.z * scale - 0.3))
    transform.set_editor_property('rotation', u.Quat(0, 0, math.sin(half_angle), math.cos(half_angle)))
    transform.set_editor_property('scale3d', u.Vector(scale, scale, scale))
    return transform


def apply(u, actors, output, namespace):
    groups = planting_plan()
    existing = [a for a in actors.get_all_level_actors() if a.actor_has_tag(TAG)]
    require(not existing, 'The garden is already present in the selected map.')
    assets = u.EditorAssetLibrary
    patch_class = u.load_class(None, '/Script/BreziTwin.BreziVegetationPatch')
    require(patch_class, 'Missing BreziVegetationPatch.')
    # Resolve every input before placing anything in the isolated map.
    resolved = {}
    for kind, (mesh_path, material_paths) in LIBRARY.items():
        mesh = assets.load_asset(mesh_path)
        materials = [assets.load_asset(p) for p in material_paths]
        require(mesh and all(materials), 'Missing native plant assets for ' + kind)
        box = mesh.get_bounding_box()
        require(box.max.z > box.min.z, 'Invalid plant bounds for ' + kind)
        if kind == 'specimen':
            require(mesh.get_num_sections(0) == 3 and mesh.get_num_nanite_triangles() >= 2_000_000,
                    'The near tree needs the original high-resolution Nanite crown.')
        resolved[kind] = (mesh, materials, box)

    report = {'stage': 'garden-planting', 'addedActors': [], 'groups': {}, 'plants': sum(map(len, groups.values()))}
    for kind, rows in groups.items():
        mesh, materials, box = resolved[kind]
        actor = actors.spawn_actor_from_class(patch_class, u.Vector(), u.Rotator())
        require(actor, 'Cannot create garden group ' + kind)
        actor.set_actor_label('Photo garden | ' + kind)
        actor.set_editor_property('tags', ['BreziGenerated', 'BreziVisualUpgrade20261008', TAG])
        component = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        component.set_mobility(u.ComponentMobility.STATIC)
        component.set_collision_profile_name('NoCollision')
        component.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        component.set_editor_property('generate_overlap_events', False)
        component.set_editor_property('can_ever_affect_navigation', False)
        component.set_component_tick_enabled(False)
        component.set_editor_property('affect_distance_field_lighting', False)
        component.set_editor_property('cast_shadow', True)
        if kind == 'specimen':
            component.set_editor_property('disallow_nanite', False)
        require(component.set_static_mesh(mesh) and component.get_num_materials() == len(materials),
                'Unexpected native mesh slots for ' + kind)
        for slot, material in enumerate(materials):
            component.set_material(slot, material)
        cull_range = (20000, 26000) if kind in ('orchard', 'specimen') else (8500, 11000)
        component.set_cull_distances(*cull_range)
        transforms = [plant_transform(u, row, box) for row in rows]
        indices = list(component.add_instances(transforms, True, False, False))
        require(indices == list(range(len(rows))), 'Missing garden instances for ' + kind)
        actor.synchronize_instance_bounds()
        path = actor.get_path_name()
        report['addedActors'].append(path)
        report['groups'][kind] = {'actor': path, 'count': len(rows), 'mesh': mesh.get_path_name(),
                                  'materials': [m.get_path_name() for m in materials]}
    return report


def verify(u, actors, report):
    found = {a.get_path_name(): a for a in actors.get_all_level_actors() if a.actor_has_tag(TAG)}
    require(set(found) == set(report['addedActors']), 'Garden actor census changed after save.')
    for kind, expected in report['groups'].items():
        c = found[expected['actor']].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c and c.get_instance_count() == expected['count'] and
                c.get_editor_property('static_mesh').get_path_name() == expected['mesh'] and
                [c.get_material(i).get_path_name() for i in range(c.get_num_materials())] == expected['materials'] and
                c.get_collision_enabled() == u.CollisionEnabled.NO_COLLISION and
                not c.get_editor_property('can_ever_affect_navigation'), 'Saved garden group differs: ' + kind)
    return {'verifiedGroups': len(found), 'verifiedPlants': report['plants']}
