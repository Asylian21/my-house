"""Actual bedding folds in cloned visual meshes; original colliders stay put.

apply(unreal, EditorActorSubsystem, output, namespace) follows the visual-upgrade
master report contract. It saves only owned new mesh packages, never the map.
The master must preserve its whole actor witness and save/reload the map, then
call verify(). No editor process, source export or Blender process is started.
"""
import copy
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import re

OWNER = 'scripts/unreal/visual-upgrade-textiles.py'
TAG = 'BreziVisualUpgrade20261008'
FLAGS = ('render_in_main_pass', 'render_in_depth_pass', 'cast_shadow',
         'visible_in_ray_tracing', 'affect_distance_field_lighting', 'affect_dynamic_indirect_lighting')
ROOMS = ('C-BEDROOM-110', 'C-BOY-109', 'C-GIRL-108')
MATERIAL_TAG = 'BreziVisualUpgradeBedding:'


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def bounds(mesh):
    box = mesh.get_bounding_box()
    return [[float(getattr(v, k)) for k in 'xyz'] for v in (box.min, box.max)]


def points_bounds(points):
    require(points, 'Bedding mesh has no points')
    return [[min(p[k] for p in points) for k in range(3)],
            [max(p[k] for p in points) for k in range(3)]]


def classify(record):
    name = record['name']
    metadata = record.get('metadata', {})
    if (not record.get('enabled') or not name.startswith(ROOMS) or ' · BED · ' not in name
            or any(metadata.get(k) for k in ('doorId', 'doorMotion', 'walkSurface', 'dynamicCameraOccluder'))):
        return None
    if record.get('materialNames') != ['real-bedroom-washed-linen']:
        return None
    if 'prikrývka' in name:
        return 'quilt'
    if 'vankúš' in name:
        return 'pillow'
    return None


def deformed_points(points, box, kind, phase, source_contour='ellipse'):
    """Cm displacement. Quilt X/Y and bottom support planes remain unchanged.

    The blanket gets asymmetric transverse ridges, a loose diagonal fold and a
    broad central sag. Pillows retain their existing puffed silhouettes with a
    shallow irregular compression and finer wrinkles. The displacement tapers
    to zero at every boundary and cannot escape the original mesh envelope.
    """
    lo, hi = box
    extent = [b - a for a, b in zip(lo, hi)]
    require(all(math.isfinite(x) and x > 0 for x in extent), 'Degenerate bedding bounds')
    require(20 < extent[0] < 250 and 20 < extent[1] < 250 and 3 < extent[2] < 30,
            'Unexpected source bedding dimensions in cm')
    output, changes, xy_changes = [], [], []
    for p in points:
        x, y, z = [float(v) for v in p]
        sx, sy, h = [(v - a) / length for v, a, length in zip((x, y, z), lo, extent)]
        sx, sy, h = [max(0., min(1., v)) for v in (sx, sy, h)]
        # Keep the physical outer envelope and lower support plane pinned.
        envelope = (4 * sx * (1 - sx) * 4 * sy * (1 - sy)) ** .7
        upper = max(0., (h - .20) / .80) ** 1.6
        if kind == 'quilt':
            main = .60 * math.sin(2 * math.pi * (x / 25. + .20 * math.sin(y / 31.) + phase))
            cross = .40 * math.sin(2 * math.pi * (y / 18. + x / 57. + .37 * phase))
            sag = 1.20 * math.exp(-((sx - .53) / .28) ** 2 - ((sy - .42) / .33) ** 2)
            delta = envelope * upper * (-1.00 + main + cross - sag)
        else:
            crease = .45 * math.sin(2 * math.pi * (x / 11. + y / 33. + phase))
            secondary = .20 * math.sin(2 * math.pi * (y / 8. + .24 * phase))
            pressure = .55 * math.exp(-((sx - .58) / .24) ** 2 - ((sy - .49) / .25) ** 2)
            delta = envelope * upper * (-.25 + crease + secondary - pressure)
        nx, ny = x, y
        if kind == 'pillow':
            # Convert the existing oval cushion into a rounded rectangular
            # superellipse. The outer X/Y dimensions stay exactly the same.
            ax, ay = 2 * sx - 1, 2 * sy - 1
            theta = math.atan2(ay, ax)
            tension = 1 - .015 * abs(math.sin(2 * theta)) * (.5 + .5 * math.sin(theta + phase))
            cx, cy = math.cos(theta), math.sin(theta)
            if source_contour == 'rectangle':
                # childBedding is already a rectangular lofted grid. A max-norm
                # radius gives a bijective square→superellipse mapping; clipping
                # its Euclidean radius would collapse the corner vertices.
                radius = max(abs(ax), abs(ay))
                radial_scale = (abs(cx) ** 3.5 + abs(cy) ** 3.5) ** (-1 / 3.5)
                rx, ry = radius * radial_scale * cx * tension, radius * radial_scale * cy * tension
            else:
                require(source_contour == 'ellipse', 'Unknown bedding source contour')
                radius = min(1., math.hypot(ax, ay))
                rx = radius * math.copysign(abs(cx) ** (2 / 3.5), cx) * tension
                ry = radius * math.copysign(abs(cy) ** (2 / 3.5), cy) * tension
            nx = (lo[0] + hi[0]) / 2 + rx * extent[0] / 2
            ny = (lo[1] + hi[1]) / 2 + ry * extent[1] / 2
        nz = max(lo[2], min(hi[2], z + delta))
        changes.append(nz - z)
        xy_changes.append(math.hypot(nx - x, ny - y))
        output.append((nx, ny, nz))
    raw_bounds = points_bounds(output)
    axes = (0, 1, 2) if kind == 'pillow' else (2,)
    envelope_scales = {}
    for axis in axes:
        current_lo, current_hi = raw_bounds[0][axis], raw_bounds[1][axis]
        require(current_hi > current_lo, 'Bedding deformation collapsed a source dimension')
        scale = extent[axis] / (current_hi - current_lo)
        require(.75 <= scale <= 1.80, 'Bedding envelope normalization exceeds the authoring budget')
        envelope_scales['xyz'[axis]] = scale
        output = [tuple(lo[axis] + (v - current_lo) * scale if k == axis else v
                        for k, v in enumerate(p)) for p in output]
    changes = [q[2] - p[2] for p, q in zip(points, output)]
    xy_changes = [math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip(points, output)]
    require(all(all(a - 1e-6 <= v <= b + 1e-6 for v, a, b in zip(p, lo, hi)) for p in output),
            'Bedding deformation escaped source bounds')
    return output, {'changedVertices': sum(abs(v) > .001 for v in changes),
                    'maxDisplacementMm': max(abs(v) for v in changes) * 10,
                    'meanAbsoluteDisplacementMm': sum(abs(v) for v in changes) / len(changes) * 10,
                    'xySurfaceModified': kind == 'pillow',
                    'sourceContour': source_contour if kind == 'pillow' else 'retained-quilt-outline',
                    'maxXYSurfaceDisplacementMm': max(xy_changes) * 10,
                    'rawDeformedBoundsCm': raw_bounds, 'envelopeNormalizationScales': envelope_scales,
                    'authoredPointBoundsCm': points_bounds(output)}


LINEN_BASIS = '''float3 n=normalize(LocalNormal), a=abs(n), T, V;
if(a.x>=a.y && a.x>=a.z){T=float3(0,-sign(n.x),0);V=float3(0,0,-1);}
else if(a.y>=a.z){T=float3(sign(n.y),0,0);V=float3(0,0,-1);}
else{T=float3(0,sign(n.z),0);V=float3(-1,0,0);}
float2 q=float2(dot(LocalPosition,T)/.085,dot(LocalPosition,V)/.105);
float2 filt=exp(-19.7392088*fwidth(q)*fwidth(q));
float2 thread=sin(q*6.28318530718)*filt;
float macro=sin(dot(LocalPosition,float3(.13,.19,.07)))*sin(dot(LocalPosition,float3(.09,-.11,.03)));
'''
LINEN_NORMAL = LINEN_BASIS + '''float2 slope=cos(q*6.28318530718)*float2(.026,.019)*filt;
float3 halfBox=max((BoundsMax-BoundsMin)*.5,float3(.001,.001,.001));
float3 centered=(LocalPosition-(BoundsMax+BoundsMin)*.5)/halfBox;
float radial=pow(pow(abs(centered.x),3.5)+pow(abs(centered.y),3.5),1/3.5);
float d=(1-radial)*min(halfBox.x,halfBox.y);
float seamWidth=max(.11,2*fwidth(d));
float seam=exp(-pow((d-.9)/seamWidth,2));
float stitchQ=(LocalPosition.x+LocalPosition.y)/.32;
float stitch=.5+.5*cos(stitchQ*6.28318530718)*exp(-19.7392088*fwidth(stitchQ)*fwidth(stitchQ));
float pillow=step(.12,halfBox.z/min(halfBox.x,halfBox.y));
float3 radialN=normalize(float3(centered.x,centered.y,.001));
float3 normal=n+T*slope.x+V*slope.y+radialN*(.035*seam*stitch*pillow);
return normalize(normal);'''
LINEN_COLOR = LINEN_BASIS + '''return Base*(1+macro*.012+thread.x*thread.y*.004);'''
LINEN_ROUGHNESS = LINEN_BASIS + '''return clamp(Base-.06+thread.x*thread.y*.025+macro*.008,.82,.98);'''


def snapshot_helper():
    # Reuse the already native-validated complete graph reader. This only reads
    # the pinned interior module; it does not modify it or call its apply().
    path = Path(__file__).with_name('visual-upgrade-interior.py')
    spec = importlib.util.spec_from_file_location('brezi_bedding_graph_readback', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.graph_snapshot


def linen_material(u, source, namespace, snapshot):
    assets, lib = u.EditorAssetLibrary, u.MaterialEditingLibrary
    before = snapshot(u, source)
    roots = before['roots']
    require(len(before['nodes']) == 3 and roots['BASE_COLOR'] and roots['ROUGHNESS'] and roots['METALLIC']
            and not roots['NORMAL'] and not roots['SPECULAR'] and not roots['MATERIAL_ATTRIBUTES']
            and source.get_editor_property('blend_mode') == u.BlendMode.BLEND_OPAQUE
            and not source.get_editor_property('use_material_attributes'), 'Bedroom linen baseline graph changed')
    base_color = lib.get_material_property_input_node(source, u.MaterialProperty.MP_BASE_COLOR)
    base_rough = lib.get_material_property_input_node(source, u.MaterialProperty.MP_ROUGHNESS)
    metal = lib.get_material_property_input_node(source, u.MaterialProperty.MP_METALLIC)
    color = base_color.get_editor_property('constant')
    require(base_color.get_class().get_name() == 'MaterialExpressionConstant3Vector'
            and max(abs(float(getattr(color, k)) - v) for k, v in zip('rgb', (.933333333333, .913725490196, .882352941176))) < 1e-6
            and abs(float(base_rough.get_editor_property('r')) - .94) < 1e-6
            and float(metal.get_editor_property('r')) == 0, 'Bedroom linen palette/PBR baseline drift')
    path = namespace + '/Textiles/Materials/M_WashedLinen'
    require(not assets.does_asset_exist(path), 'Fresh shared linen material package is required')
    clone = assets.duplicate_asset(source.get_path_name().split('.')[0], path)
    require(clone is not None and snapshot(u, clone) == before, 'Linen clone changed before authoring')
    color_node = lib.get_material_property_input_node(clone, u.MaterialProperty.MP_BASE_COLOR)
    rough_node = lib.get_material_property_input_node(clone, u.MaterialProperty.MP_ROUGHNESS)

    def node(role, cls, **props):
        value = lib.create_material_expression(clone, cls, -1000, 0)
        require(value is not None, 'Cannot create linen material expression')
        value.set_editor_property('desc', MATERIAL_TAG + role)
        for key, item in props.items():
            value.set_editor_property(key, item)
        return value

    def connect(a, channel, b, pin):
        require(lib.connect_material_expressions(a, channel, b, pin), 'Linen material connection failed: ' + pin)

    def custom(role, code, inputs, output_type):
        pins = []
        for key in inputs:
            value = u.CustomInput()
            value.set_editor_property('input_name', key)
            pins.append(value)
        value = node(role, u.MaterialExpressionCustom, code=code, description=MATERIAL_TAG + role,
                     inputs=pins, output_type=output_type)
        for key, (item, channel) in inputs.items():
            connect(item, channel, value, key)
        return value

    position = node('world-position-cm', u.MaterialExpressionWorldPosition)
    local = node('local-position-cm', u.MaterialExpressionTransformPosition,
        transform_source_type=u.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_WORLD,
        transform_type=u.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_LOCAL)
    connect(position, '', local, '')
    normal = node('world-geometric-normal', u.MaterialExpressionVertexNormalWS)
    local_normal = node('local-geometric-normal', u.MaterialExpressionTransform,
        transform_source_type=u.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_WORLD,
        transform_type=u.MaterialVectorCoordTransform.TRANSFORM_LOCAL)
    connect(normal, '', local_normal, '')
    box = node('local-envelope', u.MaterialExpressionObjectLocalBounds)
    inputs = {'LocalPosition': (local, ''), 'LocalNormal': (local_normal, '')}
    detail = custom('linen-weave-seam-normal', LINEN_NORMAL,
        {**inputs, 'BoundsMin': (box, 'Min'), 'BoundsMax': (box, 'Max')}, u.CustomMaterialOutputType.CMOT_FLOAT3)
    world = node('normal-to-world', u.MaterialExpressionTransform,
        transform_source_type=u.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_LOCAL,
        transform_type=u.MaterialVectorCoordTransform.TRANSFORM_WORLD)
    connect(detail, '', world, '')
    sign = node('face-sign', u.MaterialExpressionTwoSidedSign)
    facing = node('facing-normal', u.MaterialExpressionMultiply)
    connect(world, '', facing, 'A')
    connect(sign, '', facing, 'B')
    color_out = custom('linen-subdued-color', LINEN_COLOR, {**inputs, 'Base': (color_node, '')}, u.CustomMaterialOutputType.CMOT_FLOAT3)
    rough_out = custom('linen-roughness', LINEN_ROUGHNESS, {**inputs, 'Base': (rough_node, '')}, u.CustomMaterialOutputType.CMOT_FLOAT1)
    specular = node('dielectric-specular', u.MaterialExpressionConstant, r=.30)
    outputs = {'NORMAL': facing, 'BASE_COLOR': color_out, 'ROUGHNESS': rough_out, 'SPECULAR': specular}
    for prop, value in outputs.items():
        require(lib.connect_material_property(value, '', getattr(u.MaterialProperty, 'MP_' + prop)), 'Linen material output failed')
    clone.set_editor_property('tangent_space_normal', False)
    after = snapshot(u, clone)
    added = [n for n in after['nodes'] if n['role'].startswith(MATERIAL_TAG)]
    require(len(added) == 12 and [n for n in after['nodes'] if not n['role'].startswith(MATERIAL_TAG)] == before['nodes'],
            'Linen authoring changed original graph nodes')
    expected = copy.deepcopy(before)
    expected['nodes'] = sorted(before['nodes'] + added, key=lambda n: n['name'])
    for prop in outputs:
        expected['roots'][prop] = after['roots'][prop]
    expected['flags']['tangent_space_normal'] = False
    require(after == expected, 'Linen authoring changed alpha, palette node, metal or an undeclared shader property')
    errors = list(lib.recompile_material(clone))
    require(not errors, 'Linen native material compilation failed: ' + str(errors))
    recipe = {'sourceName': 'real-bedroom-washed-linen', 'periodsMm': [.85, 1.05],
              'worldPositionUnits': 'cm', 'filter': 'Gaussian pixel derivatives fwidth', 'roughnessMean': .88,
              'colorVariation': .012, 'pillowContourExponent': 3.5, 'seamInsetMm': 9, 'stitchPeriodMm': 3.2}
    assets.set_metadata_tag(clone, 'BreziGeneratedBy', OWNER)
    assets.set_metadata_tag(clone, 'BreziVisualUpgradeBeddingRecipe', json.dumps(recipe, sort_keys=True))
    require(assets.save_loaded_asset(clone, only_if_is_dirty=False), 'Cannot save authored linen material')
    require(snapshot(u, source) == before, 'Linen authoring changed the original source material')
    return clone, {'source': source.get_path_name(), 'asset': clone.get_path_name(), 'recipe': recipe,
                   'beforeGraph': before, 'afterGraph': after, 'addedNodes': added,
                   'rootDeltas': {p: {'before': roots[p], 'after': after['roots'][p]} for p in outputs},
                   'flagDeltas': {'tangent_space_normal': {'before': before['flags']['tangent_space_normal'], 'after': False}}}


def scene_input(output):
    output = Path(output).resolve()
    path = output / 'geometry/scene.json'
    require(path.is_file(), 'Staged scene.json is required for bedding source identities')
    pin = json.loads((output / 'source-clone.json').read_text()).get('geometry', {})
    sha = hashlib.sha256(path.read_bytes()).hexdigest()
    require(Path(pin.get('directory', '')).resolve() == path.parent.resolve()
            and pin.get('inputHashes', {}).get('scene.json') == sha, 'Bedding source geometry pin changed')
    scene = json.loads(path.read_text())
    require(scene.get('activeDesign') == {'variant': 'C', 'livingLayout': 'B', 'heatingLayout': 'B'}, 'Bedding requires C/B/B')
    placement = scene['house']['placement']
    require(placement['streetSetbackMm'] == placement['eastSetbackMm'] == 3000, 'Bedding source setback contract changed')
    return scene, path, sha


def apply(u, actors, output, namespace='/Game/Brezi/VisualUpgrade'):
    scene, scene_path, scene_sha = scene_input(output)
    require(namespace.startswith('/Game/Brezi/') and re.fullmatch(r'/Game/Brezi/[A-Za-z0-9_/]+', namespace),
            'Bedding namespace is outside owned Brezi assets')
    selected = {r['id']: (r, classify(r)) for r in scene['objects'] if classify(r)}
    require(len(selected) == 9 and sum(kind == 'quilt' for _, kind in selected.values()) == 3,
            'Expected one quilt and two pillows in each of the three bedrooms')
    require(all(sum(r['name'].startswith(room) for r, _ in selected.values()) == 3 for room in ROOMS),
            'Bedding source rooms differ')
    for api in ('GeometryScript_AssetUtils', 'GeometryScript_MeshQueries', 'GeometryScript_List',
                'GeometryScript_MeshEdits', 'GeometryScript_MeshSubdivide', 'GeometryScript_MeshRepair', 'GeometryScript_Normals'):
        require(hasattr(u, api), 'Required GeometryScripting API is unavailable: ' + api)
    library = u.EditorAssetLibrary
    targets = {}
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if (isinstance(c, u.InstancedStaticMeshComponent) or not c.is_visible()
                    or c.get_editor_property('hidden_in_game') or not c.get_editor_property('render_in_main_pass')
                    or c.get_editor_property('mobility') != u.ComponentMobility.STATIC):
                continue
            mesh = c.get_editor_property('static_mesh')
            if not mesh:
                continue
            identity = str(library.get_metadata_tag(mesh, 'source_object_id'))
            ids = set(re.findall(r'DOM_[0-9]{5}', identity + ' ' + actor.get_actor_label() + ' '
                                + mesh.get_name() + ' ' + str(actor.tags)))
            if len(ids) != 1 or next(iter(ids)) not in selected:
                continue
            id_ = next(iter(ids))
            require(id_ not in targets and c.get_num_materials() == 1 and c.get_material(0) is not None,
                    'Ambiguous live bedding source component: ' + id_)
            require(not mesh.get_path_name().startswith(namespace + '/Textiles/'), 'Bedding already refined')
            scale = c.get_world_transform().scale3d
            require(max(abs(float(getattr(scale, k)) - 1) for k in 'xyz') < .0001,
                    'Bedding local geometry must use authored cm without scaling')
            targets[id_] = (actor, c, mesh)
    require(set(targets) == set(selected), 'Live bedding components are incomplete: ' + str(sorted(set(selected) - set(targets))))
    source_materials = {c.get_material(0).get_path_name(): c.get_material(0) for _, c, _ in targets.values()}
    require(len(source_materials) == 1, 'The nine bed visuals must share the reviewed original linen material')
    snapshot = snapshot_helper()
    linen, material_report = linen_material(u, next(iter(source_materials.values())), namespace, snapshot)
    report = {'kind': 'bedding-macro-folds', 'owner': OWNER, 'status': 'authored-reload-pending',
              'scenePath': str(scene_path), 'sceneSha256': scene_sha,
              'bindings': [], 'materials': [material_report], 'renderChanges': [], 'addedActors': [], 'meshes': [],
              'collisionModified': False, 'footprintModified': False, 'footprintBoundsPreserved': True,
              'pillowXYSurfaceModified': True,
              'recipe': {'units': 'cm', 'quiltWrinklesMm': [6, 4], 'broadSagMm': 22,
                         'quiltDisplacementLimitMm': 32, 'pillowWrinklesMm': [4.5, 2],
                         'pillowContour': 'Rounded rectangular superellipse3.5 with asymmetric corner tension in original envelope',
                         'envelopePolicy': 'Normalize deformed Z range to original bounds; pillow X/Y likewise preserve original dimensions',
                         'densityPolicy': 'Uniform tessellation32 only for source<512triangles; retain existing dense geometry',
                         'supportPolicy': 'Original collider retained; visual is NoCollision and excluded from navigation'}}
    for actor, component, _ in targets.values():
        previous_material = component.get_material(0).get_path_name()
        component.set_material(0, linen)
        report['bindings'].append({'actor': actor.get_path_name(), 'component': component.get_path_name(), 'slot': 0,
                                   'before': previous_material, 'after': linen.get_path_name()})
    for id_ in sorted(targets):
        actor, c, original = targets[id_]
        record, kind = selected[id_]
        before = bounds(original)
        dynamic = u.DynamicMesh()
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
            original, dynamic, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
        require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read source bedding mesh: ' + id_)
        _, copied_list, _ = u.GeometryScript_MeshQueries.get_all_vertex_positions(dynamic, True)
        copied_vectors = list(u.GeometryScript_List.convert_vector_list_to_array(copied_list))
        copied_bounds = points_bounds([(float(v.x), float(v.y), float(v.z)) for v in copied_vectors])
        require(max(abs(a - b) for aa, bb in zip(before, copied_bounds) for a, b in zip(aa, bb)) < .02,
                'Bedding copied source bounds differ: id=' + id_ + ' source=' + str(before) + ' copied=' + str(copied_bounds))
        u.GeometryScript_MeshRepair.weld_mesh_edges(dynamic,
            u.GeometryScriptWeldEdgesOptions(tolerance=.0001, only_unique_pairs=True))
        u.GeometryScript_MeshRepair.compact_mesh(dynamic)
        source_triangles = original.get_num_triangles(0)
        if source_triangles < 512:
            u.GeometryScript_MeshSubdivide.apply_uniform_tessellation(dynamic, 32)
        u.GeometryScript_MeshRepair.compact_mesh(dynamic)
        _, vector_list, gaps = u.GeometryScript_MeshQueries.get_all_vertex_positions(dynamic, False)
        require(not gaps, 'Bedding vertex ID gaps must be compacted before deformation')
        vectors = list(u.GeometryScript_List.convert_vector_list_to_array(vector_list))
        points = [(float(v.x), float(v.y), float(v.z)) for v in vectors]
        require(500 < len(points) < 100000, 'Bedding vertex density is outside the bounded authoring budget')
        input_bounds = points_bounds(points)
        require(max(abs(a - b) for aa, bb in zip(before, input_bounds) for a, b in zip(aa, bb)) < .02,
                'Bedding source point bounds differ: id=' + id_ + ' source=' + str(before) + ' input=' + str(input_bounds))
        phase = (int(id_.split('_')[1]) * .61803398875) % 1
        source_contour = 'rectangle' if 's mäkkým lemom' in record['name'] else 'ellipse'
        changed, delta = deformed_points(points, before, kind, phase, source_contour)
        require(delta['changedVertices'] > 100 and delta['maxDisplacementMm'] > (4 if kind == 'pillow' else 12),
                'Bedding did not receive substantial surface folds')
        require(delta['maxDisplacementMm'] <= 32.001, 'Bedding folds exceed authoring radius')
        positions = u.GeometryScript_List.convert_array_to_vector_list([u.Vector(*p) for p in changed])
        u.GeometryScript_MeshEdits.set_all_mesh_vertex_positions(dynamic, positions)
        u.GeometryScript_Normals.compute_split_normals(dynamic,
            u.GeometryScriptSplitNormalsOptions(opening_angle_deg=60.), u.GeometryScriptCalculateNormalsOptions())
        path = namespace + '/Textiles/SM_Draped_' + id_
        require(not library.does_asset_exist(path), 'Fresh bedding mesh package is required: ' + path)
        mesh = library.duplicate_asset(original.get_path_name().split('.')[0], path)
        require(mesh is not None, 'Cannot create owned bedding mesh')
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(dynamic, mesh,
            u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True), u.GeometryScriptMeshWriteLOD(), False)
        require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot write authored bedding mesh')
        after = bounds(mesh)
        require(max(abs(a - b) for aa, bb in zip(before, after) for a, b in zip(aa, bb)) < .02,
                'Bedding envelope changed: id=' + id_ + ' source=' + str(before) + ' input=' + str(input_bounds)
                + ' authored=' + str(delta['authoredPointBoundsCm']) + ' static=' + str(after))
        require(mesh.get_num_triangles(0) >= source_triangles and mesh.get_num_triangles(0) < 100000,
                'Bedding surface density changed outside authoring budget')
        require(library.save_loaded_asset(mesh, only_if_is_dirty=False), 'Cannot save bedding mesh')
        visual = actors.spawn_actor_from_class(u.StaticMeshActor, actor.get_actor_location(), actor.get_actor_rotation())
        require(visual is not None, 'Cannot create bedding visual actor')
        visual.set_actor_label('VU_Draped_' + id_)
        visual.set_editor_property('tags', [u.Name(TAG)])
        visual.set_folder_path('Brezi/VisualUpgrade/Bedding')
        vc = visual.get_component_by_class(u.StaticMeshComponent)
        vc.set_mobility(u.ComponentMobility.STATIC)
        vc.set_static_mesh(mesh)
        vc.set_world_transform(c.get_world_transform(), False, False)
        vc.set_material(0, c.get_material(0))
        vc.set_collision_profile_name('NoCollision')
        vc.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        vc.set_editor_property('can_ever_affect_navigation', False)
        vc.set_editor_property('generate_overlap_events', False)
        previous = {name: bool(c.get_editor_property(name)) for name in FLAGS}
        for name in FLAGS:
            c.set_editor_property(name, False)
        report['renderChanges'].append({'actor': actor.get_path_name(), 'component': c.get_path_name(),
            'before': {'renderFlags': previous}, 'after': {'renderFlags': {name: False for name in FLAGS}}})
        report['addedActors'].append(visual.get_path_name())
        report['meshes'].append({'id': id_, 'kind': kind, 'sourceName': record['name'],
            'source': original.get_path_name(), 'visual': mesh.get_path_name(), 'actor': visual.get_path_name(),
            'material': vc.get_material(0).get_path_name(), 'vertices': len(points), **delta,
            'copiedPointBoundsCm': copied_bounds, 'tessellatedPointBoundsCm': input_bounds,
            'beforeTriangles': source_triangles, 'afterTriangles': mesh.get_num_triangles(0),
            'beforeBoundsCm': before, 'afterBoundsCm': after})
    require(len(report['meshes']) == 9, 'Incomplete authored bedding coverage')
    return report


def verify(u, actors, report):
    """Readback after the master's map unload/reload; no mutation."""
    all_actors = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    snapshot = snapshot_helper()
    require(len(report['materials']) == 1 and len(report['bindings']) == 9, 'Saved linen material coverage differs')
    material_entry = report['materials'][0]
    material = u.EditorAssetLibrary.load_asset(material_entry['asset'])
    source_material = u.EditorAssetLibrary.load_asset(material_entry['source'])
    require(material and source_material and snapshot(u, material) == material_entry['afterGraph']
            and snapshot(u, source_material) == material_entry['beforeGraph'], 'Saved linen material graph or source changed')
    require(u.EditorAssetLibrary.get_metadata_tag(material, 'BreziGeneratedBy') == OWNER
            and u.EditorAssetLibrary.get_metadata_tag(material, 'BreziVisualUpgradeBeddingRecipe')
                == json.dumps(material_entry['recipe'], sort_keys=True), 'Saved linen material ownership/recipe changed')
    require(len(report['meshes']) == 9, 'Saved bedding report is incomplete')
    for entry in report['meshes']:
        actor = all_actors.get(entry['actor'])
        require(actor is not None and u.Name(TAG) in actor.tags, 'Reloaded bedding visual is missing')
        c = actor.get_component_by_class(u.StaticMeshComponent)
        mesh = c.get_editor_property('static_mesh')
        require(mesh and mesh.get_path_name() == entry['visual'] and bounds(mesh) == entry['afterBoundsCm']
                and mesh.get_num_triangles(0) == entry['afterTriangles']
                and c.get_material(0).get_path_name() == entry['material'], 'Reloaded bedding mesh/material differs')
        require(c.get_collision_enabled() == u.CollisionEnabled.NO_COLLISION
                and not c.get_editor_property('can_ever_affect_navigation'), 'Reloaded bedding visual affects movement')
    return {'status': 'saved-bedding-meshes-and-linen-readback-passed', 'visuals': 9, 'sharedLinenMaterials': 1}
