"""Read actual rendered native triangles without changing the isolated map.

The OBJ uses the source millimetre coordinate frame. Visibility includes actor,
component and main-pass state; instanced vegetation is reported separately.
"""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]


def module(filename):
    spec = importlib.util.spec_from_file_location(filename.replace('-', '_'), ROOT / 'scripts/unreal' / filename)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def vec(value):
    return [float(getattr(value, k)) for k in 'xyz']


def coordinate_encoding(label):
    return '%.9g' if label == 'before' else '%.17g'


def read_topology(u, mesh, cache, h):
    if mesh.get_path_name() not in cache:
        dynamic = u.DynamicMesh()
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
            mesh, dynamic, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
        h.require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read active native mesh ' + mesh.get_path_name())
        _, positions, vertex_gaps = u.GeometryScript_MeshQueries.get_all_vertex_positions(dynamic, False)
        _, indices, triangle_gaps = u.GeometryScript_MeshQueries.get_all_triangle_indices(dynamic, False)
        h.require(not vertex_gaps and not triangle_gaps, 'Native topology contains unsupported gaps')
        cache[mesh.get_path_name()] = (list(u.GeometryScript_List.convert_vector_list_to_array(positions)),
                                     list(u.GeometryScript_List.convert_triangle_list_to_array(indices)))
    return cache[mesh.get_path_name()]


def material_rows(u, component, cache, depth):
    result = []
    for slot in range(component.get_num_materials()):
        material = component.get_material(slot)
        if not material:
            continue
        path = material.get_path_name()
        if path not in cache:
            base = material.get_base_material()
            row = {'asset': path, 'blend': str(base.get_editor_property('blend_mode')),
                   'twoSided': bool(base.get_editor_property('two_sided')),
                   'tangentSpaceNormal': bool(base.get_editor_property('tangent_space_normal')),
                   'normalRootConnected': bool(u.MaterialEditingLibrary.get_material_property_input_node(
                       base, u.MaterialProperty.MP_NORMAL)),
                   'depthAudit': depth.material_depth_state(u, material)}
            if row['depthAudit']['materialAttributes'] == 'MaterialExpressionMakeMaterialAttributes':
                row['normalAttributeConnected'] = 'normal' in row['depthAudit'].get('connectedAttributePins', [])
            for property_ in ('WORLD_POSITION_OFFSET', 'MATERIAL_ATTRIBUTES', 'DISPLACEMENT', 'PIXEL_DEPTH_OFFSET'):
                enum = getattr(u.MaterialProperty, 'MP_' + property_, None)
                row[property_] = bool(u.MaterialEditingLibrary.get_material_property_input_node(base, enum)) if enum else False
            cache[path] = row
        result.append(cache[path])
    return result


def export_instanced_props(u, actors, output, label, original, topology, materials, depth, h):
    destination = output / ('native-instanced-props-' + label)
    destination.mkdir(exist_ok=False)
    objects = []
    offset = triangle_count = 0
    groups = set()
    position_format = 'v ' + ' '.join([coordinate_encoding(label)] * 3) + '\n'
    with (destination / 'dom-mm.obj').open('w') as obj:
        obj.write('# Actual world-transformed nonvegetative native instances; read-only diagnostic.\n')
        for actor in actors.get_all_level_actors():
            row = original[actor.get_path_name()]
            for c in actor.get_components_by_class(u.InstancedStaticMeshComponent):
                mesh = c.get_editor_property('static_mesh')
                if not mesh or row['hidden'] or not c.is_visible() or c.get_editor_property('hidden_in_game') or not c.get_editor_property('render_in_main_pass'):
                    continue
                if not any(part in mesh.get_path_name() for part in ('survey_marker_', 'context_boundary_stake', '/NeighborProps20261002R39/')):
                    continue
                vertices, triangles = read_topology(u, mesh, topology, h)
                material_state = material_rows(u, c, materials, depth)
                groups.add(c.get_path_name())
                for index in range(c.get_instance_count()):
                    transform = c.get_instance_transform(index, True)
                    if isinstance(transform, tuple):
                        h.require(transform[0] is True, 'Native prop instance transform unavailable')
                        transform = transform[1]
                    points = []
                    for vertex in vertices:
                        p = transform.transform_location(vertex)
                        points.append([p.x * 10, -p.y * 10, p.z * 10])
                    identity = 'PROP_ISM_%05d' % len(objects)
                    obj.write('o ' + identity + '\n')
                    for p in points:
                        obj.write(position_format % tuple(p))
                    for t in triangles:
                        obj.write('f %d %d %d\n' % (offset + t.x + 1, offset + t.z + 1, offset + t.y + 1))
                    objects.append({'id': identity, 'name': actor.get_actor_label() + ' instance ' + str(index),
                        'enabled': True, 'group': 'NativeInstancedProps', 'metadata': {},
                        'materialNames': [c.get_material(i).get_name() for i in range(c.get_num_materials()) if c.get_material(i)],
                        'boundsMm': {'min': [min(p[i] for p in points) for i in range(3)],
                                     'max': [max(p[i] for p in points) for i in range(3)]},
                        'native': {'actor': actor.get_path_name(), 'component': c.get_path_name(), 'instanceIndex': index,
                                   'mesh': mesh.get_path_name(), 'materials': material_state, 'dynamic': False}})
                    offset += len(vertices)
                    triangle_count += len(triangles)
    h.save(destination / 'scene.json', {'schemaVersion': 1, 'status': 'native-instanced-prop-surfaces-exported',
        'activeDesign': {'variant': 'C', 'heatingLayout': 'B', 'livingLayout': 'B'}, 'materials': [],
        'objects': objects, 'nativeProcessId': os.getpid(), 'generatedAt': datetime.now(timezone.utc).isoformat(),
        'instanceGroups': len(groups), 'instances': len(objects), 'triangleCount': triangle_count,
        'coordinateEncoding': coordinate_encoding(label),
        'objSha256': h.sha(destination / 'dom-mm.obj'), 'scriptSha256': h.sha(__file__)})


def triangle_attribute_witness(u, component, identity, h):
    mesh = component.get_editor_property('static_mesh')
    dynamic = u.DynamicMesh()
    _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
        mesh, dynamic, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
    h.require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read opposite-face attribute witness')
    uv_channels = u.GeometryScript_MeshQueries.get_num_uv_sets(dynamic)
    transform = component.get_world_transform()
    def world_direction(vector, inverse_scale=False):
        v = u.Vector(*(getattr(vector, axis) / getattr(transform.scale3d, axis) if inverse_scale
                       else getattr(vector, axis) * getattr(transform.scale3d, axis) for axis in 'xyz'))
        v = u.MathLibrary.transform_direction(transform, v)
        length = (v.x ** 2 + v.y ** 2 + v.z ** 2) ** .5
        return [v.x / length, -v.y / length, v.z / length] if length else None

    triangles = []
    for index in range(dynamic.get_triangle_count()):
        valid, a, b, c = u.GeometryScript_MeshQueries.get_triangle_positions(dynamic, index)
        h.require(valid, 'Sparse triangle IDs in opposite-face witness')
        points = []
        for v in (a, c, b):
            p = transform.transform_location(v)
            points.append([p.x * 10, -p.y * 10, p.z * 10])
        _, n1, n2, n3, valid_normals = u.GeometryScript_MeshQueries.get_triangle_normals(dynamic, index)
        h.require(valid_normals, 'Missing opposite-face split normals')
        normals = [world_direction(v, True) for v in (n1, n3, n2)]
        _, valid_tangents, _, tangents, bitangents = u.GeometryScript_MeshQueries.get_triangle_normal_tangents(dynamic, index)
        tangent_rows = {'validAuthoredTangents': valid_tangents}
        if valid_tangents:
            tangent_rows['tangents'] = [world_direction(getattr(tangents, 'vector' + str(i))) for i in (0, 2, 1)]
            tangent_rows['bitangents'] = [world_direction(getattr(bitangents, 'vector' + str(i))) for i in (0, 2, 1)]
        uvs = []
        for channel in range(uv_channels):
            a, b, c, valid_uv = u.GeometryScript_MeshQueries.get_triangle_u_vs(dynamic, channel, index)
            h.require(valid_uv, 'Missing opposite-face UV channel')
            uvs.append([[v.x, v.y] for v in (a, c, b)])
        material, valid_material = u.GeometryScript_Materials.get_triangle_material_id(dynamic, index)
        h.require(valid_material, 'Missing opposite-face material slot')
        triangles.append({'triangleIndex': index, 'pointsMm': points, 'normals': normals, 'uvs': uvs,
                          'materialId': material, **tangent_rows})
    materials = []
    for slot in range(component.get_num_materials()):
        material = component.get_material(slot)
        if not material:
            continue
        base = material.get_base_material()
        normal = u.MaterialEditingLibrary.get_material_property_input_node(base, u.MaterialProperty.MP_NORMAL)
        attributes = u.MaterialEditingLibrary.get_material_property_input_node(base, u.MaterialProperty.MP_MATERIAL_ATTRIBUTES)
        row = {'asset': material.get_path_name(), 'twoSided': bool(base.get_editor_property('two_sided')),
               'tangentSpaceNormal': bool(base.get_editor_property('tangent_space_normal')),
               'normalRootConnected': bool(normal), 'materialAttributesConnected': bool(attributes)}
        if attributes and attributes.get_class().get_name() == 'MaterialExpressionMakeMaterialAttributes':
            pins = list(u.MaterialEditingLibrary.get_material_expression_input_names(attributes))
            nodes = list(u.MaterialEditingLibrary.get_inputs_for_material_expression(base, attributes))
            h.require(len(pins) == len(nodes), 'Opposite-face normal attribute inputs differ')
            row['normalAttributeConnected'] = any(str(pin).lower() == 'normal' and node for pin, node in zip(pins, nodes))
        materials.append(row)
    return {'id': identity, 'actorLabel': component.get_owner().get_actor_label(),
            'mesh': mesh.get_path_name(), 'component': component.get_path_name(), 'triangles': triangles,
            'materials': materials}


def main():
    import unreal as u
    h = module('visual-upgrade-import.py')
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    h.require(Path(u.Paths.project_dir()).resolve() == project, 'Wrong isolated native surface project')
    label = os.environ.get('DOM_SURFACE_PHASE', 'before')
    position_format = 'v ' + ' '.join([coordinate_encoding(label)] * 3) + '\n'
    destination = output / ('native-surfaces-' + label)
    destination.mkdir(exist_ok=False)
    baseline = h.inventory(project / 'Content')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    h.require(levels.load_level('/Game/Brezi/Maps/Brezi'), 'Cannot load house map')
    original = h.witness(u, actors)
    h.save(destination / 'witness.json', original)
    objects, skipped, topology = [], [], {}
    materials_cache = {}
    depth = module('surface-repair-import.py')
    source_representations, duplicate_mesh_transforms = {}, {}
    opposite_attributes = []
    used_identities = set()
    vertex_offset = 0
    total_triangles = 0
    with (destination / 'dom-mm.obj').open('w') as obj:
        obj.write('# Native rendered LOD0 triangles, source millimetre axes; original pixels are not modified.\n')
        for actor in actors.get_all_level_actors():
            actor_row = original[actor.get_path_name()]
            for c in actor.get_components_by_class(u.StaticMeshComponent):
                mesh = c.get_editor_property('static_mesh')
                if not mesh:
                    continue
                component_row = next(row for row in actor_row['components'] if row['path'] == c.get_path_name())
                active = not actor_row['hidden'] and c.is_visible() and not c.get_editor_property('hidden_in_game') and c.get_editor_property('render_in_main_pass')
                if not active:
                    continue
                if isinstance(c, u.InstancedStaticMeshComponent):
                    skipped.append({'actor': actor.get_path_name(), 'mesh': mesh.get_path_name(),
                                    'instances': c.get_instance_count(), 'reason': 'instanced-exterior-vegetation-reported-separately'})
                    continue
                metadata = {str(k): str(v) for k, v in u.EditorAssetLibrary.get_metadata_tag_values(mesh).items()}
                source_id = metadata.get('source_object_id') or metadata.get('photoreal_source_id')
                if not source_id:
                    label_ = actor.get_actor_label()
                    if label_.startswith('VU_Rounded_DOM_'):
                        candidate = label_.removeprefix('VU_Rounded_')
                        expected_mesh = '/Game/Brezi/VisualUpgrade/Geometry/SM_Rounded_' + candidate + '.SM_Rounded_' + candidate
                        h.require(mesh.get_path_name() == expected_mesh, 'Rounded source identity escaped its owned mesh namespace')
                        source_id = candidate
                if source_id:
                    source_representations.setdefault(source_id, []).append(c.get_path_name())
                if source_id in {'DOM_00199', 'DOM_00062', 'DOM_00480', 'DOM_00061', 'DOM_00208',
                                 'DOM_00478', 'DOM_00055', 'DOM_00057', 'DOM_00059', 'DOM_00063',
                                 'DOM_00479', 'DOM_00207', 'DOM_00738', 'DOM_00739', 'DOM_00740',
                                 'DOM_01863', 'DOM_00691', 'DOM_01741', 'DOM_01740', 'DOM_01857'} \
                        or actor.get_actor_label() == 'VU_Patio_DOM_02017':
                    opposite_attributes.append(triangle_attribute_witness(u, c, source_id or 'DOM_02017', h))
                identity = source_id if source_id and source_id not in used_identities else 'NATIVE_%05d' % len(objects)
                serial = 0
                while identity in used_identities:
                    serial += 1
                    identity = 'NATIVE_UNBOUND_%05d_%d' % (len(objects), serial)
                used_identities.add(identity)
                transform = c.get_world_transform()
                duplicate_key = mesh.get_path_name() + json.dumps(component_row['transform'])
                duplicate_mesh_transforms.setdefault(duplicate_key, []).append(c.get_path_name())
                vertices, triangles = read_topology(u, mesh, topology, h)
                world = [transform.transform_location(v) for v in vertices]
                points = [[v.x * 10, -v.y * 10, v.z * 10] for v in world]
                materials = [c.get_material(i) for i in range(c.get_num_materials())]
                material_state = material_rows(u, c, materials_cache, depth)
                bounds = {'min': [min(v[axis] for v in points) for axis in range(3)],
                          'max': [max(v[axis] for v in points) for axis in range(3)]}
                objects.append({'id': identity, 'name': actor.get_actor_label(), 'enabled': True,
                    'boundsMm': bounds, 'group': metadata.get('source_group', 'Native'),
                    'materialNames': [m.get_name() for m in materials if m], 'metadata': metadata,
                    'native': {'actor': actor.get_path_name(), 'component': c.get_path_name(),
                        'mesh': mesh.get_path_name(), 'transform': component_row['transform'],
                        'materials': material_state, 'sourceId': source_id, 'triangles': len(triangles),
                        'mobility': component_row['mobility'], 'tags': actor_row['tags'],
                        'dynamic': 'MOVABLE' in component_row['mobility'] or 'BreziDoorMovable' in actor_row['tags']}})
                obj.write('o ' + identity + '\n')
                for p in points:
                    obj.write(position_format % tuple(p))
                for tri in triangles:
                    # Y changes handedness, so flip winding to preserve outward normals.
                    obj.write('f %d %d %d\n' % (vertex_offset + tri.x + 1, vertex_offset + tri.z + 1, vertex_offset + tri.y + 1))
                vertex_offset += len(points)
                total_triangles += len(triangles)
                if len(objects) % 200 == 0:
                    u.log('BREZI_NATIVE_SURFACES_EXPORTED %d %d' % (len(objects), total_triangles))
    export_instanced_props(u, actors, output, label, original, topology, materials_cache, depth, h)
    h.require(h.inventory(project / 'Content') == baseline, 'Read-only native audit changed Content')
    scene = {'schemaVersion': 1, 'activeDesign': {'variant': 'C', 'heatingLayout': 'B', 'livingLayout': 'B'},
        'house': {'placement': {'streetSetbackMm': 3000, 'eastSetbackMm': 3000}}, 'objects': objects,
        'materials': [], 'coordinateSystem': 'SOURCE_XY_Z_MM', 'status': 'native-rendered-surfaces-exported',
        'coordinateEncoding': coordinate_encoding(label),
        'nativeProcessId': os.getpid(), 'generatedAt': datetime.now(timezone.utc).isoformat(),
        'sourceMapSha256': h.sha(project / 'Content/Brezi/Maps/Brezi.umap'),
        'scriptSha256': h.sha(__file__), 'objSha256': h.sha(destination / 'dom-mm.obj'),
        'vertexCount': vertex_offset, 'triangleCount': total_triangles,
        'skippedInstancedVegetation': skipped,
        'multipleSourceRepresentations': {k: v for k, v in source_representations.items() if len(v) > 1},
        'duplicateStaticMeshTransforms': [v for v in duplicate_mesh_transforms.values() if len(v) > 1],
        'contentByteIdentical': True}
    h.save(destination / 'scene.json', scene)
    h.save(destination / 'opposite-face-attributes.json', {'status': 'native-opposite-face-attributes-read',
        'sourceMapSha256': scene['sourceMapSha256'], 'nativeProcessId': os.getpid(),
        'coordinateSystem': 'Source millimetre axes; triangle corners match the OBJ order.', 'objects': opposite_attributes})
    u.log('BREZI_NATIVE_SURFACES_INSPECTED ' + str(len(objects)))


if __name__ == '__main__':
    main()
