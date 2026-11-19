"""Clip declared competing render faces while preserving native collision.

The plan contains barycentric triangles in the audited OBJ corner order. Existing
mesh assets remain byte-identical; each changed static render component receives
an owned, collision-free visual. Door fixes replace stale contract digest tags.
"""
import copy
import hashlib
import importlib.util
import json
import os
import re
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
MAP = '/Game/Brezi/Maps/Brezi'
MAP_FILE = 'Brezi/Maps/Brezi.umap'
NAMESPACE = '/Game/Brezi/VisualUpgrade/SurfaceRepair20261018'
FLAGS = ('render_in_main_pass', 'render_in_depth_pass', 'cast_shadow',
         'visible_in_ray_tracing', 'affect_distance_field_lighting', 'affect_dynamic_indirect_lighting',
         'visible_in_reflection_captures', 'visible_in_real_time_sky_captures', 'render_custom_depth')
RENDER_SETTINGS = ('receives_decals', 'use_as_occluder', 'bounds_scale', 'min_draw_distance',
    'ld_max_draw_distance', 'never_distance_cull', 'allow_cull_distance_volume', 'cast_static_shadow',
    'cast_dynamic_shadow', 'cast_contact_shadow', 'cast_far_shadow', 'cast_inset_shadow',
    'cast_hidden_shadow', 'cast_shadow_as_two_sided', 'cast_volumetric_translucent_shadow',
    'cast_cinematic_shadow', 'translucency_sort_priority', 'translucency_sort_distance_offset',
    'lighting_channels', 'evaluate_world_position_offset', 'world_position_offset_disable_distance',
    'evaluate_world_position_offset_in_ray_tracing', 'reverse_culling',
    'custom_depth_stencil_value', 'custom_depth_stencil_write_mask',
    'affect_indirect_lighting_while_hidden', 'cast_distance_field_indirect_shadow',
    'distance_field_indirect_shadow_min_visibility', 'override_distance_field_self_shadow_bias',
    'distance_field_self_shadow_bias', 'disallow_nanite', 'force_nanite_for_masked',
    'forced_lod_model', 'override_min_lod', 'min_lod', 'streaming_distance_multiplier')


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def module(filename):
    spec = importlib.util.spec_from_file_location(filename.replace('-', '_'), ROOT / 'scripts/unreal' / filename)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def tuple_values(value, axes='xyz'):
    return [float(getattr(value, k)) for k in axes]


def interpolate(values, weights, axes):
    return [sum(getattr(values[i], key) * weights[i] for i in range(3)) for key in axes]


def native_weights(obj_weights):
    # Export reverses Y and the native triangle corner order (a,c,b).
    require(len(obj_weights) == 3 and all(-1e-6 <= w <= 1.000001 for w in obj_weights)
            and abs(sum(obj_weights) - 1) < 1e-6, 'Invalid clipping barycentric weights')
    return [obj_weights[0], obj_weights[2], obj_weights[1]]


def witness(u, actors, h):
    result = h.witness(u, actors)
    for actor in actors.get_all_level_actors():
        components = {c.get_path_name(): c for c in actor.get_components_by_class(u.PrimitiveComponent)}
        for row in result[actor.get_path_name()]['components']:
            if row['path'] in components:
                c = components[row['path']]
                row['renderFlags'] = {flag: bool(c.get_editor_property(flag)) for flag in FLAGS}
                if isinstance(c, u.StaticMeshComponent):
                    row['surfaceRenderSettings'] = render_settings(c)
    return result


def render_settings(component):
    values = {}
    for key in RENDER_SETTINGS:
        value = component.get_editor_property(key)
        if key == 'lighting_channels':
            values[key] = {channel: bool(value.get_editor_property(channel)) for channel in ('channel0', 'channel1', 'channel2')}
        else:
            values[key] = value if isinstance(value, (str, int, float, bool)) else str(value)
    return values


def copy_render_settings(source, target):
    for key in FLAGS + RENDER_SETTINGS:
        target.set_editor_property(key, source.get_editor_property(key))
    before, after = render_settings(source), render_settings(target)
    require(before == after, 'Clipped visual rendering settings differ: ' + str(
        {key: [before[key], after[key]] for key in before if before[key] != after[key]}))


def visual_transform(u, source, object_):
    transform = source.get_world_transform()
    patch = object_.get('visualGeometryTransform')
    if not patch:
        return transform
    scale = patch['scale']
    translation = patch['translationCm']
    require(len(scale) == len(translation) == 3 and all(0 < value < 2 for value in scale),
            'Invalid focused native visual affine transform')
    if max(scale) - min(scale) > 1e-12:
        require(max(abs(getattr(transform.rotation, key)) for key in 'xyz') < 1e-12,
                'World-axis visual scaling requires an unrotated source')
    transform.translation = u.Vector(*(getattr(transform.translation, key) * scale[i] + translation[i]
                                       for i, key in enumerate('xyz')))
    transform.scale3d = u.Vector(*(getattr(transform.scale3d, key) * scale[i]
                                   for i, key in enumerate('xyz')))
    return transform


def material_depth_state(u, material):
    base = material.get_base_material()
    library = u.MaterialEditingLibrary
    result = {'base': base.get_path_name(), 'dynamicDepthRoots': []}
    for name in ('WORLD_POSITION_OFFSET', 'DISPLACEMENT', 'PIXEL_DEPTH_OFFSET'):
        enum = getattr(u.MaterialProperty, 'MP_' + name, None)
        if enum and library.get_material_property_input_node(base, enum):
            result['dynamicDepthRoots'].append(name)
    attributes = library.get_material_property_input_node(base, u.MaterialProperty.MP_MATERIAL_ATTRIBUTES)
    result['materialAttributes'] = attributes.get_class().get_name() if attributes else None
    result['attributesDepthKnownStatic'] = attributes is None
    if attributes and attributes.get_class().get_name() == 'MaterialExpressionMakeMaterialAttributes':
        pins = list(library.get_material_expression_input_names(attributes))
        nodes = list(library.get_inputs_for_material_expression(base, attributes))
        require(len(pins) == len(nodes), 'Material attribute input readback differs')
        connected = [re.sub(r'[^a-z0-9]', '', str(pin).lower()) for pin, node in zip(pins, nodes) if node]
        result['connectedAttributePins'] = connected
        depth = [name for name in connected if name in ('worldpositionoffset', 'displacement', 'pixeldepthoffset')]
        result['dynamicDepthRoots'].extend(depth)
        result['attributesDepthKnownStatic'] = not depth
    result['staticDepthVerified'] = not result['dynamicDepthRoots'] and result['attributesDepthKnownStatic']
    return result


def nanite_state(mesh):
    settings = mesh.get_editor_property('nanite_settings')
    return {key: settings.get_editor_property(key) for key in ('enabled', 'keep_percent_triangles',
        'trim_relative_error', 'fallback_percent_triangles', 'fallback_relative_error')}


def write_visual_mesh(u, dynamic, replacement, has_hi_res):
    options = u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_normals=False,
        enable_recompute_tangents=True, enable_remove_degenerates=False)
    targets = [u.GeometryScriptMeshWriteLOD()]
    if has_hi_res:
        targets.append(u.GeometryScriptMeshWriteLOD(write_hi_res_source=True))
    for target in targets:
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(dynamic, replacement, options, target, False)
        require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot write declared clipped native source LOD')
    counts = {}
    for label, requested in (
        ('primarySourceLodTriangles', u.GeometryScriptMeshReadLOD(lod_type=u.GeometryScriptLODType.SOURCE_MODEL)),
        ('maxAvailableSourceTriangles', u.GeometryScriptMeshReadLOD())):
        readback = u.DynamicMesh()
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
            replacement, readback, u.GeometryScriptCopyMeshFromAssetOptions(), requested, False)
        require(outcome == u.GeometryScriptOutcomePins.SUCCESS and readback.get_triangle_count() == dynamic.get_triangle_count(),
                'Saved clipped native source triangle count differs: ' + label)
        counts[label] = readback.get_triangle_count()
    counts['renderTriangles'] = replacement.get_num_triangles(0)
    counts['hiResSourceReplaced'] = has_hi_res
    counts['renderSourceCountsEqual'] = counts['renderTriangles'] == counts['maxAvailableSourceTriangles']
    if not counts['renderSourceCountsEqual']:
        counts['renderSourceCountDifference'] = 'Native compiled render topology differs from source topology; exact edited primary and optional HiRes sources were independently read back.'
    return counts


def source_triangle_binding(vertices, transform, declared):
    """Bind the exact face using the audited OBJ's declared decimal encoding."""
    require(isinstance(declared, list) and len(declared) == 3
            and all(isinstance(p, list) and len(p) == 3 for p in declared),
            'Original triangle binding must contain three source-space positions')
    exported = []
    for vertex in (vertices[0], vertices[2], vertices[1]):
        p = transform.transform_location(vertex)
        exported.append([p.x * 10, -p.y * 10, p.z * 10])
    # surface-native-inspect.py emits %.9g. At the 30 km backdrop this
    # decimal serialization rounds X/Y by more than the plane tolerance.
    # Reproduce that encoding exactly rather than weakening face identity.
    encoded = [[float('%.9g' % value) for value in point] for point in exported]
    require(encoded == declared,
            'Declared original triangle differs from the exactly encoded native source face')
    return max(abs(a - b) for pa, pb in zip(exported, declared) for a, b in zip(pa, pb))


def clipped_mesh(u, source, edits, transform=None):
    dynamic = u.DynamicMesh()
    _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
        source, dynamic, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
    require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read declared native mesh')
    require(not u.GeometryScript_MeshQueries.get_has_triangle_id_gaps(dynamic), 'Source native triangle indexing has gaps')
    triangle_count = dynamic.get_triangle_count()
    uv_sets = u.GeometryScript_MeshQueries.get_num_uv_sets(dynamic)
    require(uv_sets <= 8, 'Unsupported source UV channel count')
    has_normals = u.GeometryScript_MeshQueries.get_has_triangle_normals(dynamic)
    has_colors = u.GeometryScript_MeshQueries.get_has_vertex_colors(dynamic)
    require(has_normals, 'Native render mesh must provide its authored split normals')
    patches, deletion = {}, []
    maximum_serialization_error = 0.0
    for edit in edits:
        index = edit['triangleIndex']
        require(isinstance(index, int) and 0 <= index < triangle_count and index not in deletion,
                'Invalid or duplicate original triangle edit')
        valid, v1, v2, v3 = u.GeometryScript_MeshQueries.get_triangle_positions(dynamic, index)
        require(valid, 'Original clipping triangle is missing')
        if transform is not None:
            maximum_serialization_error = max(maximum_serialization_error,
                source_triangle_binding((v1, v2, v3), transform, edit.get('originalTriangleMm')))
        _, n1, n2, n3, valid_normals = u.GeometryScript_MeshQueries.get_triangle_normals(dynamic, index)
        require(valid_normals, 'Original triangle split normals missing')
        material, valid_material = u.GeometryScript_Materials.get_triangle_material_id(dynamic, index)
        require(valid_material, 'Original triangle material binding missing')
        uv_values = []
        for channel in range(uv_sets):
            uv1, uv2, uv3, valid_uv = u.GeometryScript_MeshQueries.get_triangle_u_vs(dynamic, channel, index)
            require(valid_uv, 'Original triangle UV channel missing')
            uv_values.append((uv1, uv2, uv3))
        color_values = None
        if has_colors:
            _, c1, c2, c3, valid_colors = u.GeometryScript_MeshQueries.get_triangle_vertex_colors(dynamic, index)
            require(valid_colors, 'Original triangle vertex colors missing')
            color_values = (c1, c2, c3)
        patch = patches.setdefault(material, {'vertices': [], 'normals': [], 'colors': [],
                                             'uvs': [[] for _ in range(uv_sets)], 'triangles': []})
        for triangle in edit['barycentricTriangles']:
            require(len(triangle) == 3, 'Clipping fragment is not a triangle')
            start = len(patch['vertices'])
            for weights in triangle:
                weights = native_weights(weights)
                patch['vertices'].append(u.Vector(*interpolate((v1, v2, v3), weights, 'xyz')))
                normal = interpolate((n1, n2, n3), weights, 'xyz')
                length = sum(k * k for k in normal) ** .5
                require(length > 1e-9, 'Clipped normal is degenerate')
                patch['normals'].append(u.Vector(*(k / length for k in normal)))
                for channel, values in enumerate(uv_values):
                    patch['uvs'][channel].append(u.Vector2D(*interpolate(values, weights, 'xy')))
                if color_values:
                    patch['colors'].append(u.LinearColor(*interpolate(color_values, weights, 'rgba')))
            patch['triangles'].append(u.IntVector(start, start + 2, start + 1))
        deletion.append(index)
    indices = u.GeometryScript_List.convert_array_to_index_list(deletion)
    _, deleted = u.GeometryScript_MeshEdits.delete_triangles_from_mesh(dynamic, indices, True)
    require(deleted == len(deletion), 'Clipping did not remove exactly the declared triangles')
    added = 0
    for material, patch in patches.items():
        if not patch['triangles']:
            continue
        buffers = u.GeometryScriptSimpleMeshBuffers(vertices=patch['vertices'], normals=patch['normals'],
                                                    triangles=patch['triangles'], vertex_colors=patch['colors'])
        for channel, values in enumerate(patch['uvs']):
            buffers.set_editor_property('uv' + str(channel), values)
        _, indices = u.GeometryScript_MeshEdits.append_buffers_to_mesh(dynamic, buffers, material, True)
        added_ids = list(u.GeometryScript_List.convert_index_list_to_array(indices))
        require(len(added_ids) == len(patch['triangles']), 'Clipped triangle interpolation was incomplete')
        added += len(added_ids)
    require(dynamic.get_triangle_count() == triangle_count - deleted + added,
            'Unexpected clipped triangle count')
    return dynamic, {'beforeTriangles': triangle_count, 'deletedTriangles': deleted,
                     'addedTriangles': added, 'afterTriangles': triangle_count - deleted + added,
                     'uvChannelsPreserved': uv_sets, 'splitNormalsInterpolated': True,
                     'vertexColorsInterpolated': has_colors, 'materialSlotsPreserved': True,
                     'sourceFaceBinding': 'Exact native triangle ID, corner order, transform and audited %.9g OBJ encoding',
                     'maxObjCoordinateSerializationErrorMm': maximum_serialization_error}


def repair_door_bindings(u, actors, project, expected):
    data = project / 'Content/Data'
    contract_bytes = (data / 'doors.json').read_bytes()
    contract = json.loads(contract_bytes)
    digest = hashlib.sha256(contract_bytes).hexdigest()
    runtime_digest = hashlib.sha1(contract_bytes).hexdigest()
    hidden = json.loads((data / 'hidden-collision.json').read_text())
    require(contract['status'] == 'source-door-motion-validated' and contract['initialState'] == 'CLOSED',
            'Unvalidated native door contract')
    require(contract['sourceManifestSha256'] == hidden['sourceManifestSha256']
            and contract['sourceObjSha256'] == hidden['mainObjSha256']
            and contract['hiddenCollisionSha256'] == hashlib.sha256((data / 'hidden-collision.json').read_bytes()).hexdigest(),
            'Native door provenance differs from existing collision data')
    by_tag = {}
    for actor in actors.get_all_level_actors():
        for tag in map(str, actor.tags):
            if tag.startswith('BreziDoorMember='):
                require(tag not in by_tag, 'Duplicate stable door member')
                by_tag[tag] = actor
    members = [m for door in contract['doors'] for m in door['members']]
    require(len(by_tag) == len(members) == contract['memberCount'], 'Door member inventory differs')
    changes, maximum = [], 0
    measure = module('doors.py').measure
    for door in contract['doors']:
        for member in door['members']:
            actor = by_tag[member['runtimeTag']]
            require(actor.actor_has_tag('BreziDoorMovable') and actor.actor_has_tag('BreziDoorId=' + door['id']),
                    'Door source identity differs')
            components = list(actor.get_components_by_class(u.StaticMeshComponent))
            require(len(components) == 1, 'Door source component count differs')
            component = components[0]
            require(component.get_editor_property('mobility') == u.ComponentMobility.MOVABLE
                    and component.component_has_tag(member['runtimeTag']), 'Door mobility/member tags differ')
            maximum = max(maximum, measure(u, component, member))
            for target, property_, expected_row in (
                (actor, 'tags', expected[actor.get_path_name()]),
                (component, 'component_tags', next(row for row in expected[actor.get_path_name()]['components']
                                                  if row['path'] == component.get_path_name()))):
                before = list(map(str, target.get_editor_property(property_)))
                require(sum(t.startswith('BreziDoorContract=') for t in before) == 1
                        and sum(t.startswith('BreziDoorContractSha1=') for t in before) == 1,
                        'Expected exactly one original native door digest pair')
                after = ['BreziDoorContract=' + digest if t.startswith('BreziDoorContract=') else
                         'BreziDoorContractSha1=' + runtime_digest if t.startswith('BreziDoorContractSha1=') else t
                         for t in before]
                require(expected_row['tags'] == sorted(before), 'Expected door witness tags differ')
                target.set_editor_property(property_, [u.Name(t) for t in after])
                expected_row['tags'] = sorted(after)
                changes.append({'target': target.get_path_name(), 'before': before, 'after': after})
    return {'status': 'native-door-digests-rebound', 'contractSha256': digest, 'contractSha1': runtime_digest,
            'doorCount': len(contract['doors']), 'memberCount': len(members), 'tagTargets': len(changes),
            'maxClosedBoundsErrorCm': maximum, 'geometryCollisionMotionAndMaterialsUnchanged': True,
            'changes': changes}


def verify_doors(u, actors, project, report):
    contract = json.loads((project / 'Content/Data/doors.json').read_text())
    current = {str(tag): actor for actor in actors.get_all_level_actors() for tag in actor.tags
               if str(tag).startswith('BreziDoorMember=')}
    measure = module('doors.py').measure
    count = 0
    for door in contract['doors']:
        for member in door['members']:
            actor = current[member['runtimeTag']]
            component = actor.get_component_by_class(u.StaticMeshComponent)
            for target, property_ in ((actor, 'tags'), (component, 'component_tags')):
                tags = list(map(str, target.get_editor_property(property_)))
                require([t for t in tags if t.startswith('BreziDoorContract=')] == ['BreziDoorContract=' + report['contractSha256']]
                        and [t for t in tags if t.startswith('BreziDoorContractSha1=')] == ['BreziDoorContractSha1=' + report['contractSha1']],
                        'Saved door digest pair differs')
            measure(u, component, member)
            count += 1
    require(count == report['memberCount'], 'Saved door inventory differs')
    report['savedReloaded'] = True


def main():
    import unreal as u
    h = module('visual-upgrade-import.py')
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    require(Path(u.Paths.project_dir()).resolve() == project, 'Wrong isolated surface repair project')
    plan_path = output / 'native-surface-repair-plan.json'
    plan = json.loads(plan_path.read_text())
    require(plan['status'] == 'native-coplanar-surface-repair-plan-validated', 'Validated native clipping plan required')
    clone = json.loads((output / 'source-clone.json').read_text())
    require(h.sha(output / 'geometry/scene.json') == clone['geometry']['inputHashes']['scene.json'],
            'Pinned source semantic names changed')
    source_scene = json.loads((output / 'geometry/scene.json').read_text())
    source_names = {row['id']: row['name'] for row in source_scene['objects']}
    content = project / 'Content'
    baseline = h.inventory(content)
    require(baseline == clone['sourceHashes']['Content'], 'Fresh native Content clone required')
    require(h.sha(content / MAP_FILE) == plan['sourceMapSha256'], 'Clipping plan map is stale')
    require(h.sha(plan['sourceScenePath']) == plan['sourceSceneSha256']
            and h.sha(plan['sourceObjPath']) == plan['sourceObjSha256'], 'Clipping plan native export is stale')
    for name, digest in plan['pipelineFiles'].items():
        require(h.sha(ROOT / name) == digest, 'Clipping authoring pipeline changed: ' + name)
    require(not (output / 'visual-import-report.json').exists(), 'Fresh import report required')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    require(levels.load_level(MAP), 'Cannot load native surface map')
    original = witness(u, actors, h)
    h.audit(u, actors, output, original)
    by_path = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    report = {'schemaVersion': 1, 'status': 'pending', 'nativeProcessId': os.getpid(), 'project': str(project),
        'activeDesign': 'C/B/B', 'streetAndRightSetbackMm': 3000, 'baselineContentHashes': baseline,
        'planSha256': h.sha(plan_path), 'visualQualityAccepted': False, 'surfaceRepairs': [],
        'protectedGeometryDefinition': 'Original source meshes, collision, transforms, materials, walking and door motion; only declared owned render-face replacements and door contract digest tags change.',
        'pipelineFiles': {str(ROOT / name): digest for name, digest in plan['pipelineFiles'].items()},
        'renderProxyPolicy': 'Original closed mesh retains distance-field and dynamic-indirect lighting flags; owned clipped raster/ray-tracing visual disables distance-field and dynamic-indirect contribution.'}
    for name in ('surface-repair-import.py', 'visual-upgrade-import.py', 'doors.py', 'kitchen-wall-fit-import.py'):
        path = ROOT / 'scripts/unreal' / name
        report['pipelineFiles'][str(path)] = h.sha(path)
    passes = [{'pass': 'strict-coplanar-render-face-clipping', 'bindings': [], 'renderChanges': [], 'addedActors': []}]
    try:
        for object_ in plan['objects']:
            native = object_['native']
            actor = by_path[native['actor']]
            component = next(c for c in actor.get_components_by_class(u.StaticMeshComponent)
                             if c.get_path_name() == native['component'])
            mesh = component.get_editor_property('static_mesh')
            require(mesh.get_path_name() == native['mesh'], 'Declared native mesh binding changed')
            require(mesh.get_num_lods() == 1, 'Clipped asset with secondary render LOD requires an explicit per-LOD plan')
            source_nanite = nanite_state(mesh)
            source_hi_res = u.GeometryScript_AssetUtils.get_num_static_mesh_lods_of_type(
                mesh, u.GeometryScriptLODType.HI_RES_SOURCE_MODEL) > 0
            require(component.get_editor_property('mobility') == u.ComponentMobility.STATIC
                    and not actor.actor_has_tag('BreziDoorMovable'), 'Animated geometry cannot be clipped')
            require(not original[actor.get_path_name()]['hidden'] and component.is_visible()
                    and not component.get_editor_property('hidden_in_game')
                    and component.get_editor_property('render_in_main_pass'), 'Declared clipping source is not rendered')
            edits = object_['edits']
            require(edits or object_.get('visualGeometryTransform'), 'Empty native face repair')
            material_depth = [material_depth_state(u, component.get_material(slot))
                              for slot in range(component.get_num_materials()) if component.get_material(slot)]
            require(all(state['staticDepthVerified'] for state in material_depth),
                    'Animated or unresolved material depth cannot receive a static face repair')
            dynamic, proof = clipped_mesh(u, mesh, edits, component.get_world_transform())
            visual_actor = None
            if proof['afterTriangles']:
                asset_path = NAMESPACE + '/SM_Clipped_' + object_['id']
                require(not u.EditorAssetLibrary.does_asset_exist(asset_path), 'Fresh surface repair asset required')
                replacement = u.EditorAssetLibrary.duplicate_asset(mesh.get_path_name(), asset_path)
                require(replacement is not None, 'Cannot preserve native source as visual copy')
                proof['nativeSourceAndRenderReadback'] = write_visual_mesh(u, dynamic, replacement, source_hi_res)
                require(nanite_state(replacement) == source_nanite, 'Clipped asset changed native Nanite settings')
                for key in list(u.EditorAssetLibrary.get_metadata_tag_values(replacement)):
                    u.EditorAssetLibrary.remove_metadata_tag(replacement, key)
                source_id = native.get('sourceId')
                if not source_id:
                    source_id, _ = module('kitchen-wall-fit-import.py').source_identity(u, actor, component)
                source_id = source_id or object_.get('focusedRepair', {}).get('sourceId') or object_['id']
                for key, value in {'photoreal_source_id': source_id,
                                   'source_name': source_names.get(source_id, object_.get('name', object_['id'])), 'visual_only': 'true',
                                   'BreziSurfaceRepairPlanSha256': report['planSha256']}.items():
                    u.EditorAssetLibrary.set_metadata_tag(replacement, key, value)
                require(actor.get_class() == u.StaticMeshActor.static_class()
                        and len(actor.get_components_by_class(u.StaticMeshComponent)) == 1,
                        'Only a single-component static mesh actor may receive a clipped visual')
                # EditorActorSubsystem.duplicate_actor dereferences GUnrealEd in
                # UE5.8 commandlets; a fresh actor plus witnessed settings is safe.
                visual_actor = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(0, 0, 0))
                require(visual_actor is not None, 'Cannot create clipped native visual actor')
                visual_actor.set_actor_label('VU_Clipped_' + object_['id'] + ' · ' + object_.get('name', ''))
                visual_actor.tags = ['BreziVisualUpgrade20261008', 'BreziStrictCoplanarRepair', object_['id']]
                visual = visual_actor.get_component_by_class(u.StaticMeshComponent)
                visual.set_editor_property('component_tags', [u.Name('BreziStrictCoplanarRepair')])
                visual.set_mobility(u.ComponentMobility.STATIC)
                visual.set_static_mesh(replacement)
                visual.set_world_transform(visual_transform(u, component, object_), False, True)
                for slot in range(component.get_num_materials()):
                    visual.set_material(slot, component.get_material(slot))
                copy_render_settings(component, visual)
                visual.set_editor_property('affect_distance_field_lighting', False)
                visual.set_editor_property('affect_dynamic_indirect_lighting', False)
                visual.set_collision_profile_name('NoCollision')
                visual.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
                visual.set_editor_property('can_ever_affect_navigation', False)
                visual.set_editor_property('generate_overlap_events', False)
                passes[0]['addedActors'].append(visual_actor.get_path_name())
            before = {'renderFlags': {flag: bool(component.get_editor_property(flag)) for flag in FLAGS}}
            after_flags = {flag: before['renderFlags'][flag] if flag in
                           ('affect_distance_field_lighting', 'affect_dynamic_indirect_lighting') else False
                           for flag in FLAGS}
            for flag in FLAGS:
                component.set_editor_property(flag, after_flags[flag])
            passes[0]['renderChanges'].append({'actor': actor.get_path_name(), 'component': component.get_path_name(),
                'before': before, 'after': {'renderFlags': after_flags}})
            report['surfaceRepairs'].append({'id': object_['id'], 'native': native, **proof,
                'replacementActor': visual_actor.get_path_name() if visual_actor else None,
                'nativeMaterialDepth': material_depth, 'sourceNaniteSettingsPreserved': source_nanite,
                'sourceAndVisualLodCount': 1})
        expected = h.expected_witness(original, passes)
        report['doorBindings'] = repair_door_bindings(u, actors, project, expected)
        before_save = witness(u, actors, h)
        h.verify_witness(expected, before_save, passes)
        require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True), 'Cannot save clipped surface assets')
        require(levels.save_current_level(), 'Cannot save clipped surface map')
        require(u.EditorLoadingAndSavingUtils.new_blank_map(False), 'Cannot unload clipped surface map')
        require(levels.load_level(MAP), 'Cannot reload clipped surface map')
        reloaded = witness(u, actors, h)
        h.verify_witness(expected, reloaded, passes)
        # Existing transforms are exact; only added visual actor serialization
        # may introduce the same harmless double roundtrip seen in sill repair.
        additions = {c['path']: path for path in passes[0]['addedActors'] for c in before_save[path]['components']}
        roundtrip = module('kitchen-wall-fit-import.py').verify_saved_witness(before_save, reloaded, additions)
        verify_doors(u, actors, project, report['doorBindings'])
        after = h.inventory(content)
        require(baseline.keys() <= after.keys(), 'Original native asset removed')
        changed = [name for name in baseline if baseline[name] != after[name]]
        added = sorted(after.keys() - baseline.keys())
        require(changed == [MAP_FILE], 'Unexpected original asset delta: ' + str(changed))
        require(all(name.startswith('Brezi/VisualUpgrade/SurfaceRepair20261018/') for name in added), 'Unexpected new native asset')
        require(h.inventory(Path(clone['sourceProject']) / 'Content') == baseline, 'Read-only native donor changed')
        require(all(h.sha(path) == digest for path, digest in report['pipelineFiles'].items()),
                'Native authoring pipeline changed during import')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True,
            protectedGeometryCollisionAndPlacementPreserved=True, passes=passes,
            actorCountBefore=len(original), actorCountAfter=len(reloaded), changedAssets=changed + added,
            finalContentHashes=after, sourceMapSha256=h.sha(content / MAP_FILE), addedAssets=len(added),
            originalCollisionWalkingDoorMotionAndMaterialsByteIdentical=True,
            maximumTransformRoundtripError=roundtrip)
        h.save(output / 'visual-final-witness.json', reloaded)
        u.log('BREZI_STRICT_SURFACE_REPAIR_VALIDATED')
    except Exception as error:
        report.update(status='failed', error=str(error), failedContentHashes=h.inventory(content))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        h.save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
