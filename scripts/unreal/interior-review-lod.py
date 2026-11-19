"""Distance LODs for the visible, non-colliding upholstery in the C/B/B house."""

from collections import Counter
import hashlib
from importlib import util
from pathlib import Path
import struct

spec = util.spec_from_file_location('brezi_lod_tools', Path(__file__).with_name('lawn-geometry.py'))
mesh_tools = util.module_from_spec(spec)
spec.loader.exec_module(mesh_tools)


# Screen size is UE's projected bounds diameter. Viewpoint, not an absolute
# distance, determines when detail can be discarded. Meshes nearest the camera
# always use their original, unsimplified LOD0.
LEVELS = ((1.0, 1.0), (0.50, 0.26), (0.20, 0.11))
OWNED_FAMILIES = (
    ('VU_Seating_', '/Game/Brezi/VisualUpgrade/Seating/Geometry/SM_Shaped_'),
    ('VU_Sculpted_', '/Game/Brezi/VisualUpgrade/BeddingSculpture/SM_Sculpted_'),
)
MATTRESSES = {
    'DOM_01185': 'DOM_01178', 'DOM_01186': 'DOM_01178',
    'DOM_01208': 'DOM_01204', 'DOM_01209': 'DOM_01204',
    'DOM_01275': 'DOM_01271', 'DOM_01276': 'DOM_01271',
}


def require(condition, description):
    if not condition:
        raise RuntimeError(description)


def selected_source(label):
    for prefix, folder in OWNED_FAMILIES:
        if label.startswith(prefix):
            identity = label[len(prefix):]
            # The folded throw and its supporting double-bed quilt have an
            # authored 2 mm gap. Keep the conforming pair at native resolution.
            # The living-room pass has already replaced the sofa's dense meshes.
            if identity.startswith('DOM_') and identity[4:].isdigit() and identity != 'DOM_01183' and not 1443 <= int(identity[4:]) <= 1452:
                return folder + identity
    return None


def materials(component):
    return [component.get_material(slot).get_path_name() for slot in range(component.get_num_materials())]


def lod_zero(mesh, editor):
    import unreal as u
    # GetBoundingBox spans every LOD; a far-level reduction can legitimately
    # expand it by a fraction of a millimetre. Compare LOD0 positions directly.
    desc = mesh.get_static_mesh_description(0)
    positions = hashlib.sha256()
    for index in range(desc.get_vertex_count()):
        vertex = u.VertexID(id_value=index)
        require(desc.is_vertex_valid(vertex), 'Sparse vertex IDs in ' + mesh.get_name())
        point = desc.get_vertex_position(vertex)
        positions.update(struct.pack('<3f', point.x, point.y, point.z))
    return {
        'triangles': mesh.get_num_triangles(0),
        'vertices': editor.get_number_verts(mesh, 0),
        'uvChannels': editor.get_num_uv_channels(mesh, 0),
        'sections': mesh.get_num_sections(0),
        'sourcePositionHash': positions.hexdigest(),
    }


def seat_pillow(u, mesh, support_height):
    """Lower the case to its actual mattress and softly flatten the contact patch."""
    dynamic = u.DynamicMesh()
    _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
        mesh, dynamic, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
    require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read pillow ' + mesh.get_name())
    u.GeometryScript_MeshRepair.compact_mesh(dynamic)
    _, vector_list, gaps = u.GeometryScript_MeshQueries.get_all_vertex_positions(dynamic, False)
    require(not gaps, 'Noncompact pillow ' + mesh.get_name())
    points = u.GeometryScript_List.convert_vector_list_to_array(vector_list)
    bottom = min(point.z for point in points)
    gap = bottom - support_height
    require(0.7 < gap < 1.6, 'Unexpected source pillow-to-mattress gap on ' + mesh.get_name())
    contact_z = support_height - 0.5
    next_points = []
    for point in points:
        height = point.z - bottom
        # Monotonic soft compression of the lowest 3 cm. Its slope and height
        # join the unchanged profile continuously at the top of the contact band.
        height -= 0.60 * height * max(0, 1 - height / 3.0) ** 2
        next_points.append(u.Vector(point.x, point.y, contact_z + height))
    u.GeometryScript_MeshEdits.set_all_mesh_vertex_positions(
        dynamic, u.GeometryScript_List.convert_array_to_vector_list(next_points))
    u.GeometryScript_Normals.compute_split_normals(dynamic,
        u.GeometryScriptSplitNormalsOptions(opening_angle_deg=60.), u.GeometryScriptCalculateNormalsOptions())
    _, outcome = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(dynamic, mesh,
        u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True), u.GeometryScriptMeshWriteLOD(), False)
    require(outcome == u.GeometryScriptOutcomePins.SUCCESS and abs(mesh.get_bounding_box().min.z - contact_z) < 0.01,
            'Pillow did not reach its mattress ' + mesh.get_name())
    return {'sourceGapCm': gap, 'mattressTopCm': support_height, 'pillowBottomCm': contact_z,
            'contactVertices': sum(point.z < support_height for point in next_points)}


def read_lods(mesh, editor, original):
    observed = lod_zero(mesh, editor)
    require(observed == original,
            f'Upholstery LOD0 differs on {mesh.get_name()}: expected {original!r}, got {observed!r}')
    require(editor.get_lod_count(mesh) == len(LEVELS), 'Missing saved geometry LOD on ' + mesh.get_name())
    sizes = list(editor.get_lod_screen_sizes(mesh))
    require(len(sizes) >= len(LEVELS) and all(abs(actual - target) < 1e-4 for actual, (_, target) in zip(sizes, LEVELS)),
            'Unexpected screen size on ' + mesh.get_name() + ': ' + repr(sizes))
    triangles = [mesh.get_num_triangles(i) for i in range(len(LEVELS))]
    require(0 < triangles[2] < triangles[1] < triangles[0], 'Mesh reduction produced empty or redundant levels on ' + mesh.get_name())
    require(all(mesh.get_num_sections(i) == original['sections'] for i in range(len(LEVELS))),
            'A reduced upholstery LOD changed material sections on ' + mesh.get_name())
    return triangles


def apply(u, actors, output, namespace):
    editor = mesh_tools.static_mesh_subsystem(u)
    mesh_tools.finish_static_mesh_compilation(u, synchronous=True)
    assets = u.EditorAssetLibrary
    options = u.StaticMeshReductionOptions()
    options.set_editor_property('auto_compute_lod_screen_size', False)
    options.set_editor_property('reduction_settings', [
        u.StaticMeshReductionSettings(percent_triangles=fraction, screen_size=screen) for fraction, screen in LEVELS
    ])
    stage = {'kind': 'interior-upholstery-distance-lods', 'screenSizes': [s for _, s in LEVELS],
             'meshes': [], 'renderChanges': []}
    all_actors = actors.get_all_level_actors()
    mattress_tops = {}
    for actor in all_actors:
        for mattress in set(MATTRESSES.values()):
            if mattress + ' · ' not in actor.get_actor_label():
                continue
            c = actor.get_component_by_class(u.StaticMeshComponent)
            if c and c.is_visible() and c.get_editor_property('render_in_main_pass'):
                # These source meshes already contain house-space coordinates.
                mattress_tops[mattress] = c.get_editor_property('static_mesh').get_bounding_box().max.z
    require(len(mattress_tops) == 3, 'The three visible mattress surfaces were not found')
    for actor in all_actors:
        source_path = selected_source(actor.get_actor_label())
        if not source_path:
            continue
        component = actor.get_component_by_class(u.StaticMeshComponent)
        source = component.get_editor_property('static_mesh')
        require(source and source.get_path_name().split('.')[0] == source_path,
                'Unexpected upholstery donor for ' + actor.get_actor_label())
        require(component.is_visible() and component.get_editor_property('render_in_main_pass')
                and component.get_collision_enabled() == u.CollisionEnabled.NO_COLLISION,
                'Expected visible non-colliding upholstery for ' + source_path)
        identity = source_path[-9:]
        nanite = source.get_editor_property('nanite_settings').get_editor_property('enabled')
        if editor.get_lod_count(source) != 1 or (nanite and identity not in MATTRESSES):
            continue
        original = lod_zero(source, editor)
        destination = namespace + '/UpholsteryLODs/' + source.get_name()
        require(not assets.does_asset_exist(destination), 'LOD destination already exists: ' + destination)
        mesh = assets.duplicate_asset(source_path, destination)
        require(mesh, 'Could not duplicate ' + source_path)
        contact = None
        if identity in MATTRESSES:
            contact = seat_pillow(u, mesh, mattress_tops[MATTRESSES[identity]])
            require(contact['contactVertices'] > 0 and mesh.get_num_triangles(0) == original['triangles'],
                    'Pillow support or topology changed unexpectedly on ' + source_path)
        detail = lod_zero(mesh, editor)
        if not contact:
            require(detail == original, 'Duplicated chair differs at native resolution')
        counts = [detail['triangles']]
        if not nanite:
            require(editor.set_lods(mesh, options) == len(LEVELS), 'Unreal could not build upholstery LODs for ' + source_path)
            mesh_tools.finish_static_mesh_compilation(u)
            mesh.modify(True)
            require(editor.set_lod_screen_sizes(mesh, stage['screenSizes']), 'Could not set LOD distances for ' + source_path)
            counts = read_lods(mesh, editor, detail)
        require(assets.save_loaded_asset(mesh, False), 'Could not save reduced mesh ' + destination)
        previous_materials = materials(component)
        component.set_static_mesh(mesh)
        require(materials(component) == previous_materials, 'LOD substitution changed material on ' + actor.get_actor_label())
        stage['renderChanges'].append({'actor': actor.get_path_name(), 'component': component.get_path_name(),
                                       'before': {'mesh': source.get_path_name()}, 'after': {'mesh': mesh.get_path_name()}})
        stage['meshes'].append({'actor': actor.get_path_name(), 'label': actor.get_actor_label(),
                                'source': source.get_path_name(), 'mesh': mesh.get_path_name(), 'lod0': detail,
                                'sourceLod0': original, 'pillowContact': contact, 'nanite': nanite, 'triangles': counts,
                                'materials': previous_materials})
    require(stage['meshes'], 'No single-LOD upholstery was found in the native map')
    return stage


def verify(u, actors, stage):
    editor = mesh_tools.static_mesh_subsystem(u)
    mesh_tools.finish_static_mesh_compilation(u)
    by_path = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    totals = Counter()
    for row in stage['meshes']:
        component = by_path[row['actor']].get_component_by_class(u.StaticMeshComponent)
        mesh = component.get_editor_property('static_mesh')
        require(mesh.get_path_name() == row['mesh'] and materials(component) == row['materials']
                and component.get_collision_enabled() == u.CollisionEnabled.NO_COLLISION,
                'Reload changed the material, mesh or collision for ' + row['label'])
        if row['nanite']:
            require(mesh.get_editor_property('nanite_settings').get_editor_property('enabled')
                    and lod_zero(mesh, editor) == row['lod0'], 'Pillow lost Nanite or changed on reload')
            continue
        counts = read_lods(mesh, editor, row['lod0'])
        require(counts == row['triangles'], 'Reload changed reduced mesh ' + row['label'])
        totals.update(dict(enumerate(counts)))
    return {'status': 'saved-upholstery-lods-verified', 'meshCount': sum(not row['nanite'] for row in stage['meshes']),
            'nanitePillowsSeated': sum(bool(row['pillowContact']) for row in stage['meshes']),
            'trianglesAcrossSelectedMeshesByLOD': [totals[i] for i in range(len(LEVELS))],
            'screenSizes': stage['screenSizes']}
