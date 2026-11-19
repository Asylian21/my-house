"""Upgrade the current rounded RF sink within its five original source sheets.

New visual mesh only, in the existing kitchen sink envelope. The original five
mesh components remain the exact colliders, and the strainer/faucet stay put.
No native process is started, no source asset or map is saved by this module.
"""
import hashlib
import json
import math
from pathlib import Path
import re

OWNER = 'scripts/unreal/visual-upgrade-kitchen.py'
TAG = 'BreziVisualUpgrade20261008'
FLAGS = ('render_in_main_pass', 'render_in_depth_pass', 'cast_shadow',
         'visible_in_ray_tracing', 'affect_distance_field_lighting', 'affect_dynamic_indirect_lighting')
SOURCE_IDS = {f'DOM_{n:05d}' for n in range(759, 764)}
FIXTURE_OWNER = 'scripts/unreal/realism-fixtures-import.py'
FIXTURE_PATH = '/Game/Brezi/Realism/Fixtures/realism-fixtures/StaticMeshes/RF_SINK_BOWL.RF_SINK_BOWL'


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def bounds(mesh):
    b = mesh.get_bounding_box()
    return [[float(getattr(v, k)) for k in 'xyz'] for v in (b.min, b.max)]


def select_source(record):
    return (record.get('enabled') and record['name'].startswith('KITCHEN-RUN · drez · ')
            and record.get('materialNames') == ['Kitchen 2026 · kartáčovaná oceľ']
            and ('zapustené dno' in record['name'] or 'nerezová stena' in record['name']))


def fixture_source_ids(metadata):
    """Use the fixture writer's aggregate provenance, never actor label guesses."""
    raw = metadata.get('BreziFixtureSourceIds', '')
    try:
        identities = json.loads(raw)
    except (TypeError, ValueError):
        identities = None
    require(isinstance(identities, list) and len(identities) == len(set(identities))
            and all(isinstance(v, str) and re.fullmatch(r'DOM_[0-9]{5}', v) for v in identities),
            'Invalid current sink fixture source ID provenance: ' + str(raw))
    exported = metadata.get('INTERCHANGE.RF_SINK_BOWL.fixture_source_ids', '')
    require(set(identities) == set(exported.split(',')), 'Sink fixture aggregate metadata disagrees')
    return set(identities)


def source_snapshot(c, mesh):
    return {'component': c.get_path_name(), 'mesh': mesh.get_path_name(), 'boundsCm': bounds(mesh),
            'material': c.get_material(0).get_path_name(), 'visible': bool(c.is_visible()),
            'hiddenInGame': bool(c.get_editor_property('hidden_in_game')),
            'renderFlags': {name: bool(c.get_editor_property(name)) for name in FLAGS},
            'collisionEnabled': str(c.get_collision_enabled()),
            'navigation': bool(c.get_editor_property('can_ever_affect_navigation')),
            'overlapEvents': bool(c.get_editor_property('generate_overlap_events'))}


def assert_baked_component(u, c, label):
    require(c.get_editor_property('mobility') == u.ComponentMobility.STATIC
            and c.get_num_materials() == 1 and c.get_material(0) is not None,
            'Sink component mobility/material contract changed: ' + label)
    t = c.get_world_transform()
    require(max(abs(float(getattr(t.translation, k))) for k in 'xyz') < .0001
            and max(abs(float(getattr(t.scale3d, k)) - 1) for k in 'xyz') < .0001
            and max(abs(float(getattr(t.rotation, k))) for k in 'xyz') < .0001
            and abs(abs(float(t.rotation.w)) - 1) < .0001,
            'Sink component must use baked world centimeter coordinates: ' + label)


def current_components(u, actors, selected):
    originals, fixtures, extras = {}, [], []
    library = u.EditorAssetLibrary
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if isinstance(c, u.InstancedStaticMeshComponent):
                continue
            mesh = c.get_editor_property('static_mesh')
            if not mesh:
                continue
            mesh_path = mesh.get_path_name()
            id_ = str(library.get_metadata_tag(mesh, 'source_object_id'))
            if id_ in selected and mesh_path == '/Game/Brezi/Geometry/brezi-twin/StaticMeshes/' + id_ + '.' + id_:
                require(id_ not in originals, 'Duplicate original sink source: ' + id_)
                require(str(library.get_metadata_tag(mesh, 'BreziGeneratedBy')) == 'scripts/unreal/model-refresh-import.py'
                        and str(library.get_metadata_tag(mesh, 'source_name')) == selected[id_]['name'],
                        'Original sink semantic provenance changed: ' + id_)
                assert_baked_component(u, c, id_)
                originals[id_] = (actor, c, mesh)
            raw_ids = str(library.get_metadata_tag(mesh, 'BreziFixtureSourceIds'))
            if raw_ids:
                ids = set(re.findall(r'DOM_[0-9]{5}', raw_ids))
                if not ids.intersection(selected):
                    continue
                metadata = {key: str(library.get_metadata_tag(mesh, key)) for key in
                            ('BreziFixtureSourceIds', 'INTERCHANGE.RF_SINK_BOWL.fixture_source_ids',
                             'INTERCHANGE.RF_SINK_BOWL.visual_only', 'BreziGeneratedBy')}
                ids = fixture_source_ids(metadata)
                require(ids == set(selected) and mesh_path == FIXTURE_PATH
                        and metadata['BreziGeneratedBy'] == FIXTURE_OWNER
                        and metadata['INTERCHANGE.RF_SINK_BOWL.visual_only'] == 'true'
                        and 'BreziRealismFixtures20260926' in [str(t) for t in actor.tags],
                        'Unexpected current sink replacement: ' + json.dumps({'mesh': mesh_path, 'sourceIds': sorted(ids)}))
                assert_baked_component(u, c, 'RF_SINK_BOWL')
                require(c.is_visible() and not c.get_editor_property('hidden_in_game')
                        and c.get_editor_property('render_in_main_pass'), 'Current RF sink is not active')
                require(c.get_collision_enabled() == u.CollisionEnabled.NO_COLLISION
                        and not c.get_editor_property('can_ever_affect_navigation')
                        and not c.get_editor_property('generate_overlap_events'),
                        'Current RF sink must remain a visual-only component')
                fixtures.append((actor, c, mesh))
            elif (c.is_visible() and not c.get_editor_property('hidden_in_game')
                  and c.get_editor_property('render_in_main_pass')):
                ids = set(re.findall(r'DOM_[0-9]{5}', actor.get_actor_label() + ' ' + mesh.get_name() + ' ' + str(actor.tags)))
                if ids.intersection(selected):
                    extras.append({'component': c.get_path_name(), 'mesh': mesh_path, 'sourceIds': sorted(ids)})
    require(set(originals) == set(selected) and len(fixtures) == 1 and not extras,
            'Current sink coverage differs: ' + json.dumps({'missingOriginalIds': sorted(set(selected) - set(originals)),
                'fixtureCount': len(fixtures), 'extraVisibleTargets': extras}, sort_keys=True))
    require(all(not c.is_visible() or c.get_editor_property('hidden_in_game') for _, c, _ in originals.values()),
            'Original sink collision/source components must remain hidden under the RF visual')
    return originals, fixtures[0]


def rounded_ring(center, half, radius, z, segments=16):
    cx, cy = center
    hx, hy = half
    require(0 < radius < min(hx, hy), 'Invalid sink corner radius')
    values = []
    for corner, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for step in range(segments):
            angle = corner * math.pi / 2 + step * math.pi / (2 * segments)
            values.append((cx + sx * (hx - radius) + radius * math.cos(angle),
                           cy + sy * (hy - radius) + radius * math.sin(angle), z))
    return values


def basin_geometry(box, drain_center):
    """Centimeter sheet profile with rounded corners, lower fillet and drain hole."""
    lo, hi = box
    half = [(hi[k] - lo[k]) / 2 for k in (0, 1)]
    center = [(hi[k] + lo[k]) / 2 for k in (0, 1)]
    require(55 < half[0] * 2 < 65 and 35 < half[1] * 2 < 45 and 18 < hi[2] - lo[2] < 22,
            'Sink source is no longer a600x400x200mm basin')
    # Keep the rim under the source countertop top. The underside is entirely
    # inside the old sheet envelope; the source strainer remains over the hole.
    top = hi[2]
    floor = lo[2] + .30
    thickness = .15
    corner = 4.5
    lower_radius = 3.0
    # A near-rectangular outer rim covers the existing rectangular countertop
    # cutout corners. The actual basin opening and walls carry the45mm radius.
    profile = [(half[0], half[1], .30, top),
               (half[0] - .35, half[1] - .35, corner, top),
               (half[0] - .45, half[1] - .45, corner - .10, top - .15)]
    wall_half = profile[-1][:2]
    wall_corner = profile[-1][2]
    profile.append((*wall_half, wall_corner, floor + lower_radius))
    for step in range(1, 9):
        theta = step * math.pi / 16
        inset = lower_radius * (1 - math.cos(theta))
        z = floor + lower_radius * (1 - math.sin(theta))
        profile.append((wall_half[0] - inset, wall_half[1] - inset, wall_corner - inset, z))
    inside = [rounded_ring(center, (hx, hy), radius, z) for hx, hy, radius, z in profile]
    bottom_outline = inside[-1]
    hole = []
    for p in bottom_outline:
        angle = math.atan2(p[1] - center[1], p[0] - center[0])
        hole.append((drain_center[0] + 3.5 * math.cos(angle),
                     drain_center[1] + 3.5 * math.sin(angle), floor - .025))
    inside.append(hole)
    # Outer sheet follows the wall with actual outward thickness, and drops
    # below the floor. Join at the drain edge and rolled outer rim to close it.
    outside = []
    for index, (hx, hy, radius, z) in enumerate(profile):
        if index == 0:
            outside.append(rounded_ring(center, (hx, hy), radius, z - thickness))
        else:
            outside.append(rounded_ring(center, (hx + thickness, hy + thickness),
                                        radius + thickness, z - thickness))
    outside.append([(p[0], p[1], p[2] - thickness) for p in hole])
    rings = inside + list(reversed(outside))
    count = len(rings[0])
    vertices = [p for ring in rings for p in ring]
    triangles = []
    for level in range(len(rings)):
        next_level = (level + 1) % len(rings)
        for i in range(count):
            j = (i + 1) % count
            a, b = level * count + i, level * count + j
            c, d = next_level * count + i, next_level * count + j
            triangles.extend(((a, b, d), (a, d, c)))
    require(all(all(a - 1e-6 <= v <= b + 1e-6 for v, a, b in zip(p, lo, hi)) for p in vertices),
            'Authored stainless sheet leaves the source sink envelope')
    return vertices, triangles


def apply(u, actors, output, namespace='/Game/Brezi/VisualUpgrade'):
    output = Path(output).resolve()
    path = output / 'geometry/scene.json'
    pin = json.loads((output / 'source-clone.json').read_text()).get('geometry', {})
    sha = hashlib.sha256(path.read_bytes()).hexdigest()
    require(Path(pin.get('directory', '')).resolve() == path.parent.resolve()
            and pin.get('inputHashes', {}).get('scene.json') == sha, 'Kitchen source geometry pin changed')
    scene = json.loads(path.read_text())
    require(scene.get('activeDesign') == {'variant': 'C', 'livingLayout': 'B', 'heatingLayout': 'B'}, 'Kitchen detail requires C/B/B')
    placement = scene['house']['placement']
    require(placement['streetSetbackMm'] == placement['eastSetbackMm'] == 3000, 'Kitchen source setback contract changed')
    require(namespace.startswith('/Game/Brezi/') and re.fullmatch(r'/Game/Brezi/[A-Za-z0-9_/]+', namespace),
            'Kitchen detail requires an owned Brezi namespace')
    for api in ('GeometryScript_List', 'GeometryScript_MeshEdits', 'GeometryScript_UVs',
                'GeometryScript_Normals', 'GeometryScript_AssetUtils'):
        require(hasattr(u, api), 'Required kitchen geometry API unavailable: ' + api)
    selected = {r['id']: r for r in scene['objects'] if select_source(r)}
    require(set(selected) == SOURCE_IDS, 'Expected the original sink bottom and four side sheets')
    targets, current = current_components(u, actors, selected)
    original_witness = [{'id': id_, 'actor': actor.get_path_name(), **source_snapshot(c, mesh)}
                        for id_, (actor, c, mesh) in sorted(targets.items())]
    materials = {c.get_material(0).get_path_name(): c.get_material(0) for _, c, _ in targets.values()}
    require(len(materials) == 1, 'Original sink sheets do not share one brushed stainless material')
    require(current[1].get_material(0).get_path_name() in materials,
            'Current RF sink brushed stainless binding differs from its source sheets')
    source_bounds = [bounds(m) for _, _, m in targets.values()]
    envelope = [[min(b[0][k] for b in source_bounds) for k in range(3)],
                [max(b[1][k] for b in source_bounds) for k in range(3)]]
    drain = [(envelope[0][k] + envelope[1][k]) / 2 for k in (0, 1)]
    vertices, triangles = basin_geometry(envelope, drain)
    dynamic = u.DynamicMesh()
    points = u.GeometryScript_List.convert_array_to_vector_list([u.Vector(*p) for p in vertices])
    _, indices = u.GeometryScript_MeshEdits.add_vertices_to_mesh(dynamic, points)
    require(list(u.GeometryScript_List.convert_index_list_to_array(indices)) == list(range(len(vertices))),
            'New sink mesh vertex indexing changed')
    triangle_list = u.GeometryScript_List.convert_array_to_triangle_list([u.IntVector(*p) for p in triangles])
    _, triangle_ids = u.GeometryScript_MeshEdits.add_triangles_to_mesh(dynamic, triangle_list)
    require(len(u.GeometryScript_List.convert_index_list_to_array(triangle_ids)) == len(triangles), 'Sink sheet topology did not import completely')
    u.GeometryScript_UVs.set_num_uv_sets(dynamic, 1)
    u.GeometryScript_UVs.set_mesh_u_vs_from_box_projection(dynamic, 0, u.Transform(), u.GeometryScriptMeshSelection())
    u.GeometryScript_Normals.compute_split_normals(dynamic,
        u.GeometryScriptSplitNormalsOptions(opening_angle_deg=60.), u.GeometryScriptCalculateNormalsOptions())
    bottom = next(value for id_, value in targets.items() if 'zapustené dno' in selected[id_]['name'])
    library = u.EditorAssetLibrary
    mesh_path = namespace + '/Kitchen/SM_DeepDrawnStainlessBasin'
    require(not library.does_asset_exist(mesh_path), 'Fresh kitchen detail mesh required')
    mesh = library.duplicate_asset(bottom[2].get_path_name().split('.')[0], mesh_path)
    require(mesh is not None, 'Cannot clone owned sink mesh')
    _, outcome = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(dynamic, mesh,
        u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True), u.GeometryScriptMeshWriteLOD(), False)
    require(outcome == u.GeometryScriptOutcomePins.SUCCESS and mesh.get_num_triangles(0) == len(triangles), 'Rounded sink mesh write differs')
    final = bounds(mesh)
    require(all(envelope[0][k] - .005 <= final[0][k] <= final[1][k] <= envelope[1][k] + .005 for k in range(3)),
            'Rounded sink static mesh leaves source bounds')
    require(library.save_loaded_asset(mesh, only_if_is_dirty=False), 'Cannot save rounded stainless basin')
    visual = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(), u.Rotator())
    require(visual is not None, 'Cannot create rounded sink visual')
    visual.set_actor_label('VU_DeepDrawnStainlessBasin')
    visual.set_editor_property('tags', [u.Name(TAG)])
    visual.set_folder_path('Brezi/VisualUpgrade/Kitchen')
    c = visual.get_component_by_class(u.StaticMeshComponent)
    c.set_mobility(u.ComponentMobility.STATIC)
    c.set_static_mesh(mesh)
    c.set_material(0, next(iter(materials.values())))
    c.set_collision_profile_name('NoCollision')
    c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    c.set_editor_property('can_ever_affect_navigation', False)
    c.set_editor_property('generate_overlap_events', False)
    report = {'kind': 'deep-drawn-stainless-kitchen-basin', 'owner': OWNER, 'sceneSha256': sha,
              'bindings': [], 'materials': [], 'renderChanges': [], 'addedActors': [visual.get_path_name()],
              'recipe': {'cornerRadiusMm': 45, 'bottomFilletMm': 30, 'sheetThicknessMm': 1.5,
                         'previousVisual': {'kind': 'RF_SINK_BOWL', 'cornerRadiusMm': [20, 22],
                                            'bottomFilletMm': 24, 'triangles': current[2].get_num_triangles(0)},
                         'drainHoleDiameterMm': 70, 'originalFaucetAndStrainerPreserved': True,
                         'rimPolicy': '3mm radius outer rim covers the original rectangular countertop cutout;45mm rounded basin opening'},
              'sourceEnvelopeCm': envelope, 'visualBoundsCm': final, 'vertices': len(vertices),
              'triangles': len(triangles), 'mesh': mesh.get_path_name(), 'actor': visual.get_path_name(),
              'material': c.get_material(0).get_path_name(), 'collisionsModified': False,
              'preservedOriginalSources': original_witness,
              'replacedVisual': {'actor': current[0].get_path_name(), 'component': current[1].get_path_name(),
                                 'mesh': current[2].get_path_name(), 'sourceIds': sorted(selected)}}
    for actor, c, _ in [current]:
        before = {name: bool(c.get_editor_property(name)) for name in FLAGS}
        for name in FLAGS:
            c.set_editor_property(name, False)
        report['renderChanges'].append({'sourceIds': sorted(selected), 'actor': actor.get_path_name(), 'component': c.get_path_name(),
            'before': {'renderFlags': before}, 'after': {'renderFlags': {name: False for name in FLAGS}}})
    require(original_witness == [{'id': id_, 'actor': actor.get_path_name(), **source_snapshot(c, mesh)}
                                 for id_, (actor, c, mesh) in sorted(targets.items())],
            'Original sink geometry/collision/render state changed while replacing its visual')
    return report


def verify(u, actors, report):
    level_actors = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    matches = [a for path, a in level_actors.items() if path == report['actor']]
    require(len(matches) == 1, 'Rounded sink actor missing after reload')
    c = matches[0].get_component_by_class(u.StaticMeshComponent)
    mesh = c.get_editor_property('static_mesh')
    require(mesh and mesh.get_path_name() == report['mesh'] and bounds(mesh) == report['visualBoundsCm']
            and mesh.get_num_triangles(0) == report['triangles'] and c.get_material(0).get_path_name() == report['material'],
            'Rounded sink mesh/material changed after reload')
    require(c.get_collision_enabled() == u.CollisionEnabled.NO_COLLISION
            and not c.get_editor_property('can_ever_affect_navigation'), 'Rounded sink visual changes movement')
    for expected in report['preservedOriginalSources']:
        actor = level_actors.get(expected['actor'])
        require(actor is not None, 'Original sink source actor missing after reload: ' + expected['id'])
        components = [c for c in actor.get_components_by_class(u.StaticMeshComponent)
                      if c.get_path_name() == expected['component']]
        require(len(components) == 1, 'Original sink source component missing: ' + expected['id'])
        c = components[0]
        actual = {'id': expected['id'], 'actor': actor.get_path_name(),
                  **source_snapshot(c, c.get_editor_property('static_mesh'))}
        require(actual == expected, 'Original sink source witness differs after reload: ' + expected['id'])
    previous = report['replacedVisual']
    actor = level_actors.get(previous['actor'])
    require(actor is not None, 'Previous RF sink visual actor missing after reload')
    components = [c for c in actor.get_components_by_class(u.StaticMeshComponent)
                  if c.get_path_name() == previous['component']]
    require(len(components) == 1 and components[0].get_editor_property('static_mesh').get_path_name() == previous['mesh']
            and all(not components[0].get_editor_property(name) for name in FLAGS),
            'Previous RF sink visual was not consistently retired after reload')
    return {'status': 'rounded-stainless-basin-saved-readback-passed'}
