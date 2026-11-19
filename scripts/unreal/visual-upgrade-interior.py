"""Bounded finish refinement on a fresh clone of the current C/B/B map.

The caller owns map preservation, actor witnesses, map save/reload and package QA.
apply() only creates new material packages and replaces explicitly recorded slots.
It starts no native process, edits no source package and never saves the map.
verify() must be called again after the caller's actual map unload/reload.
"""
import copy
import hashlib
import json
import math
from pathlib import Path
import re

OWNER = 'scripts/unreal/visual-upgrade-interior.py'
TAG = 'BreziVisualUpgradeInterior:'
DESIGN = {'variant': 'C', 'heatingLayout': 'B', 'livingLayout': 'B'}
OAK_NAMES = {'Kitchen 2026 · prírodný dub', 'Living warm oak | real-interior-kitchen-front'}
CLOTH_NAMES = {
    'real-office-chair-fabric', 'real-interior-upholstery', 'real-interior-accent-fabric',
    'C-BOY-109-woven-bed-upholstery', 'C-GIRL-108-woven-bed-upholstery',
    'Living warm sofa | real-interior-upholstery',
    'Living warm accent | real-interior-accent-fabric',
    'Living warm fabric | real-interior-upholstery', 'real-fabric', 'real-upholstery-dark',
}
OAK_PALETTE = [.30, .225, .155]
OAK_CONTRAST = .30
FABRIC_NORMAL_STRENGTH = .62
FABRIC_COLOR_VARIATION = .12
CURTAIN_PERIOD_CM = .12
CURTAIN_SLOPE = .008


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False,
                                    allow_nan=False).encode()).hexdigest()


def actor_list(actors):
    return list(actors.get_all_level_actors()) if hasattr(actors, 'get_all_level_actors') else list(actors)


def normalize(value):
    return re.sub(r'[^a-z0-9]', '', str(value).lower())


def serial(value):
    if isinstance(value, (str, bool, int)) or value is None:
        return value
    if isinstance(value, float):
        require(math.isfinite(value), 'Nonfinite native material value')
        return round(value, 8)
    if hasattr(value, 'r') and hasattr(value, 'g'):
        return [round(float(getattr(value, k)), 8) for k in ('r', 'g', 'b', 'a')]
    if hasattr(value, 'get_path_name'):
        return value.get_path_name()
    return str(value)


def graph_snapshot(u, material):
    """Keep expression names, duplicate roles, connections and active Cloth roots."""
    lib = u.MaterialEditingLibrary
    fields = {
        'MaterialExpressionConstant': ('r',),
        'MaterialExpressionConstant2Vector': ('r', 'g'),
        'MaterialExpressionConstant3Vector': ('constant',),
        'MaterialExpressionCustom': ('code', 'output_type', 'description'),
        'MaterialExpressionTextureSample': ('texture', 'sampler_type', 'mip_value_mode'),
        'MaterialExpressionTextureCoordinate': ('coordinate_index', 'u_tiling', 'v_tiling',
                                               'un_mirror_u', 'un_mirror_v'),
        'MaterialExpressionTransform': ('transform_source_type', 'transform_type'),
        'MaterialExpressionTransformPosition': ('transform_source_type', 'transform_type'),
        'MaterialExpressionComponentMask': ('r', 'g', 'b', 'a'),
    }
    rows = []
    for node in lib.get_material_expressions(material):
        pins = list(lib.get_material_expression_input_names(node))
        inputs = list(lib.get_inputs_for_material_expression(material, node))
        require(len(pins) == len(inputs), 'Material expression input readback differs')
        cls = node.get_class().get_name()
        rows.append({'name': node.get_name(), 'role': str(node.get_editor_property('desc')),
                     'class': cls,
                     'values': {k: serial(node.get_editor_property(k)) for k in fields.get(cls, ())},
                     'inputs': [[str(pin), source.get_name() if source else None,
                                 str(lib.get_input_node_output_name_for_material_expression(node, source))
                                 if source else None] for pin, source in zip(pins, inputs)]})
    roots = {}
    for prop in ('BASE_COLOR', 'NORMAL', 'ROUGHNESS', 'METALLIC', 'SPECULAR',
                 'AMBIENT_OCCLUSION', 'WORLD_POSITION_OFFSET', 'OPACITY', 'OPACITY_MASK',
                 'EMISSIVE_COLOR', 'SUBSURFACE_COLOR', 'MATERIAL_ATTRIBUTES', 'REFRACTION'):
        pid = getattr(u.MaterialProperty, 'MP_' + prop)
        node = lib.get_material_property_input_node(material, pid)
        roots[prop] = [node.get_name(), str(lib.get_material_property_input_node_output_name(material, pid))] if node else None
    return {'nodes': sorted(rows, key=lambda r: r['name']), 'roots': roots,
            'flags': {k: serial(material.get_editor_property(k)) for k in
                      ('blend_mode', 'shading_model', 'two_sided', 'tangent_space_normal',
                       'use_material_attributes', 'refraction_method',
                       'translucency_lighting_mode', 'screen_space_reflections')},
            'naniteUsage': bool(lib.has_material_usage(material, u.MaterialUsage.MATUSAGE_NANITE))}


def role_node(u, material, role, cls=None):
    nodes = [n for n in u.MaterialEditingLibrary.get_material_expressions(material)
             if str(n.get_editor_property('desc')) == role
             and (cls is None or n.get_class().get_name() == cls)]
    require(len(nodes) == 1, 'Missing or ambiguous reviewed material node: ' + role)
    return nodes[0]


def connected_node(u, material, role, pin):
    node = role_node(u, material, role, 'MaterialExpressionCustom')
    lib = u.MaterialEditingLibrary
    pins, sources = list(lib.get_material_expression_input_names(node)), list(lib.get_inputs_for_material_expression(material, node))
    require(len(pins) == len(sources), 'Custom expression input readback differs')
    selected = [source for name, source in zip(pins, sources) if normalize(name) == normalize(pin)]
    require(len(selected) == 1 and selected[0] is not None, 'Missing or ambiguous connected input: ' + role + '/' + pin)
    return selected[0]


def close_value(a, b):
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(close_value(x, y) for x, y in zip(a, b))
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(a - b) < 1e-6
    return a == b


def source_name(u, material, actor, component, slot, records):
    """Recover saved semantic provenance before considering any graph mutation.

    Finish writers keep the source name in recipe metadata. Older linen and
    dining-grain clones lack that field; use their preserved DOM source slot,
    reviewed writer ownership and native baseline graph together in that case.
    """
    assets = u.EditorAssetLibrary
    direct = str(assets.get_metadata_tag(material, 'source_material_name'))
    if direct and direct != 'None':
        return direct
    recipes = []
    for tag in ('BreziRealismRecipe', 'BreziPhotorealInteriorRecipe',
                'BreziPhotorealRecipe', 'BreziFurnitureGrain', 'BreziRealismFabricRecipe'):
        raw = str(assets.get_metadata_tag(material, tag))
        if not raw or raw == 'None':
            continue
        recipe = json.loads(raw)
        require(isinstance(recipe, dict), 'Inherited material recipe is not an object: ' + tag)
        if recipe.get('sourceName'):
            return str(recipe['sourceName'])
        recipes.append((tag, recipe))
    owner = str(assets.get_metadata_tag(material, 'BreziGeneratedBy'))
    oak_writer = owner in ('scripts/unreal/realism-materials.py', 'scripts/unreal/realism-furniture-grain.py')
    cloth_writer = owner in ('scripts/unreal/photoreal-interior.py', 'scripts/unreal/realism-fabric.py')
    if not (oak_writer or cloth_writer):
        return ''
    mesh = component.get_editor_property('static_mesh')
    if not mesh:
        return ''
    identity = str(assets.get_metadata_tag(mesh, 'source_object_id'))
    ids = set(re.findall(r'DOM_[0-9]{5}', identity + ' ' + actor.get_actor_label()
                         + ' ' + mesh.get_name() + ' ' + str(actor.tags)))
    if len(ids) != 1 or next(iter(ids)) not in records:
        return ''
    record = records[next(iter(ids))]
    names = record.get('materialNames', [])
    if slot >= len(names):
        return ''
    semantic = names[slot]
    if semantic in OAK_NAMES and oak_writer:
        grain_axis = str(assets.get_metadata_tag(material, 'BreziFurnitureGrainAxis'))
        require(any(r.get('kind') == 'coherent-natural-oak' for _, r in recipes)
                or owner == 'scripts/unreal/realism-furniture-grain.py' and grain_axis in ('X', 'Y'),
                'Oak source slot has no reviewed finish provenance')
        preflight_material(u, material, 'oak')
        return semantic
    if semantic in CLOTH_NAMES and cloth_writer:
        require(any(r.get('kind') in ('woven-linen', 'source-srgb-cloth-correction') for _, r in recipes),
                'Cloth source slot has no reviewed finish provenance')
        preflight_material(u, material, 'cloth')
        return semantic
    return ''


def preflight_material(u, material, kind):
    """Reject baseline drift before the first new package is created."""
    if kind == 'oak':
        for role, cls, prop, expected in (
            ('BreziRealism:scan-period', 'MaterialExpressionConstant', 'r', 183.0),
            ('BreziRealism:finish-contrast', 'MaterialExpressionConstant', 'r', .60),
            ('BreziRealism:finish-palette', 'MaterialExpressionConstant3Vector', 'constant', [.32, .235, .157, 1]),
        ):
            node = role_node(u, material, role, cls)
            require(close_value(serial(node.get_editor_property(prop)), expected), 'Oak baseline drift: ' + role)
    elif kind == 'cloth':
        require(material.get_editor_property('shading_model') == u.MaterialShadingModel.MSM_CLOTH
                and material.get_editor_property('use_material_attributes'), 'Fabric active Cloth attributes changed')
        for role, expected in (('BreziPhotorealInterior:fiber-normal', .48),
                               ('BreziPhotorealInterior:palette-linen', .08)):
            node = connected_node(u, material, role, 'Strength')
            require(node.get_class().get_name() == 'MaterialExpressionConstant'
                    and close_value(serial(node.get_editor_property('r')), expected), 'Fabric control baseline drift: ' + role)
    else:
        lib = u.MaterialEditingLibrary
        require(material.get_editor_property('blend_mode') == u.BlendMode.BLEND_TRANSLUCENT
                and lib.get_material_property_input_node(material, u.MaterialProperty.MP_NORMAL) is None
                and lib.get_material_property_input_node(material, u.MaterialProperty.MP_ROUGHNESS) is not None,
                'Curtain baseline has an unreviewed normal, roughness or blend')


def patch_property(node, prop, expected, value, deltas):
    before = serial(node.get_editor_property(prop))
    require(close_value(before, expected), 'Reviewed material baseline changed: ' + node.get_name() + '/' + prop)
    node.set_editor_property(prop, value)
    after = serial(node.get_editor_property(prop))
    deltas.append({'node': node.get_name(), 'role': str(node.get_editor_property('desc')),
                   'property': prop, 'before': before, 'after': after})


def expected_graph(before, deltas):
    result = copy.deepcopy(before)
    by_name = {n['name']: n for n in result['nodes']}
    require(len(by_name) == len(result['nodes']), 'Duplicate expression identity')
    seen = set()
    for delta in deltas:
        key = (delta['node'], delta['property'])
        require(key not in seen, 'Duplicate declared material mutation')
        seen.add(key)
        require(delta['node'] in by_name, 'Declared material mutation has no original node')
        node = by_name[delta['node']]
        require(node['role'] == delta['role'] and close_value(node['values'][delta['property']], delta['before']),
                'Declared material mutation baseline differs')
        node['values'][delta['property']] = delta['after']
    return result


def oak(u, material):
    # Clone retains every current axis/phase/scan/normals and physical scale.
    period = role_node(u, material, 'BreziRealism:scan-period', 'MaterialExpressionConstant')
    require(abs(float(period.get_editor_property('r')) - 183.0) < .0001, 'Oak physical scan period drift')
    deltas = []
    patch_property(role_node(u, material, 'BreziRealism:finish-contrast', 'MaterialExpressionConstant'),
                   'r', .60, OAK_CONTRAST, deltas)
    patch_property(role_node(u, material, 'BreziRealism:finish-palette', 'MaterialExpressionConstant3Vector'),
                   'constant', [.32, .235, .157, 1], u.LinearColor(*OAK_PALETTE, 1), deltas)
    return deltas


def cloth(u, material):
    require(material.get_editor_property('shading_model') == u.MaterialShadingModel.MSM_CLOTH
            and material.get_editor_property('use_material_attributes'), 'Expected active Cloth attributes')
    # Update inputs already consumed by active MakeMaterialAttributes. Preserve
    # palette, Cloth custom-data mask, AO, roughness, UVs and existing color transfer.
    deltas = []
    normal = connected_node(u, material, 'BreziPhotorealInterior:fiber-normal', 'Strength')
    color = connected_node(u, material, 'BreziPhotorealInterior:palette-linen', 'Strength')
    require(normal.get_class().get_name() == color.get_class().get_name() == 'MaterialExpressionConstant',
            'Reviewed fabric controls are no longer connected scalar constants')
    patch_property(normal, 'r', .48, FABRIC_NORMAL_STRENGTH, deltas)
    patch_property(color, 'r', .08, FABRIC_COLOR_VARIATION, deltas)
    return deltas


CURTAIN_BASIS = '''float3 n=normalize(LocalNormal), a=abs(n), T, V;
if(a.x>=a.y && a.x>=a.z){T=float3(0,-sign(n.x),0);V=float3(0,0,-1);}
else if(a.y>=a.z){T=float3(sign(n.y),0,0);V=float3(0,0,-1);}
else{T=float3(0,sign(n.z),0);V=float3(-1,0,0);}
float2 q=float2(dot(LocalPosition,T),dot(LocalPosition,V))/PeriodCm;
float fade=1-smoothstep(.18,.48,max(fwidth(q.x),fwidth(q.y)));
'''
CURTAIN_NORMAL = CURTAIN_BASIS + '''float2 slope=cos(q*6.28318530718)*Slope*fade;
return normalize(n+T*slope.x+V*slope.y);'''
CURTAIN_ROUGHNESS = CURTAIN_BASIS + '''float weave=sin(q.x*6.28318530718)*sin(q.y*6.28318530718)*fade;
return clamp(Base+weave*.012,.80,.99);'''


def curtain(u, material):
    lib = u.MaterialEditingLibrary
    require(material.get_editor_property('blend_mode') == u.BlendMode.BLEND_TRANSLUCENT,
            'Curtain translucent baseline changed')
    require(lib.get_material_property_input_node(material, u.MaterialProperty.MP_NORMAL) is None,
            'Curtain already has a normal; do not replace an unknown graph')
    base_rough = lib.get_material_property_input_node(material, u.MaterialProperty.MP_ROUGHNESS)
    require(base_rough is not None, 'Curtain has no explicit source roughness')
    base_channel = str(lib.get_material_property_input_node_output_name(material, u.MaterialProperty.MP_ROUGHNESS))
    if base_channel == 'None':
        base_channel = ''

    def node(role, cls, **props):
        n = lib.create_material_expression(material, cls, -850, 0)
        require(n is not None, 'Curtain microstructure node creation failed')
        n.set_editor_property('desc', TAG + role)
        for key, value in props.items():
            n.set_editor_property(key, value)
        return n

    def connect(a, channel, b, pin):
        require(lib.connect_material_expressions(a, channel, b, pin), 'Curtain microstructure connection failed: ' + pin)

    def custom(role, code, inputs, output_type):
        pins = []
        for name in inputs:
            pin = u.CustomInput()
            pin.set_editor_property('input_name', name)
            pins.append(pin)
        n = node(role, u.MaterialExpressionCustom, code=code, description=TAG + role,
                 inputs=pins, output_type=output_type)
        for key, (source, channel) in inputs.items():
            connect(source, channel, n, key)
        return n

    position = node('curtain-world-position', u.MaterialExpressionWorldPosition)
    local = node('curtain-local-position', u.MaterialExpressionTransformPosition,
                 transform_source_type=u.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_WORLD,
                 transform_type=u.MaterialPositionTransformSource.TRANSFORMPOSSOURCE_LOCAL)
    connect(position, '', local, '')
    normal = node('curtain-world-geometric-normal', u.MaterialExpressionVertexNormalWS)
    local_normal = node('curtain-local-geometric-normal', u.MaterialExpressionTransform,
                        transform_source_type=u.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_WORLD,
                        transform_type=u.MaterialVectorCoordTransform.TRANSFORM_LOCAL)
    connect(normal, '', local_normal, '')
    period = node('curtain-weave-period-cm', u.MaterialExpressionConstant, r=CURTAIN_PERIOD_CM)
    slope = node('curtain-weave-slope', u.MaterialExpressionConstant, r=CURTAIN_SLOPE)
    inputs = {'LocalPosition': (local, ''), 'LocalNormal': (local_normal, ''), 'PeriodCm': (period, '')}
    detail = custom('curtain-weave-normal', CURTAIN_NORMAL, {**inputs, 'Slope': (slope, '')},
                    u.CustomMaterialOutputType.CMOT_FLOAT3)
    world = node('curtain-normal-to-world', u.MaterialExpressionTransform,
                 transform_source_type=u.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_LOCAL,
                 transform_type=u.MaterialVectorCoordTransform.TRANSFORM_WORLD)
    connect(detail, '', world, '')
    sign = node('curtain-face-sign', u.MaterialExpressionTwoSidedSign)
    facing = node('curtain-facing-normal', u.MaterialExpressionMultiply)
    connect(world, '', facing, 'A')
    connect(sign, '', facing, 'B')
    rough = custom('curtain-weave-roughness', CURTAIN_ROUGHNESS,
                   {**inputs, 'Base': (base_rough, base_channel)}, u.CustomMaterialOutputType.CMOT_FLOAT1)
    require(lib.connect_material_property(facing, '', u.MaterialProperty.MP_NORMAL)
            and lib.connect_material_property(rough, '', u.MaterialProperty.MP_ROUGHNESS),
            'Curtain microstructure output connection failed')
    material.set_editor_property('tangent_space_normal', False)
    return []


def curtain_expected(before, after):
    """Verify all old nodes and output roots except the declared normal/roughness."""
    added = [n for n in after['nodes'] if n['role'].startswith(TAG)]
    old = {n['name']: n for n in before['nodes']}
    require(len(added) == 11 and not any(n['role'].startswith(TAG) for n in before['nodes']),
            'Curtain owned node population differs')
    require({n['name']: n for n in after['nodes'] if not n['role'].startswith(TAG)} == old,
            'Curtain microstructure changed a source graph node')
    expected = copy.deepcopy(before)
    expected['nodes'] = sorted(before['nodes'] + added, key=lambda n: n['name'])
    expected['roots']['NORMAL'] = after['roots']['NORMAL']
    expected['roots']['ROUGHNESS'] = after['roots']['ROUGHNESS']
    expected['flags']['tangent_space_normal'] = False
    require(after == expected, 'Curtain changed opacity, palette, emission, other root or shader flag')
    roles = {n['name']: n['role'] for n in added}
    require(roles[after['roots']['NORMAL'][0]] == TAG + 'curtain-facing-normal'
            and roles[after['roots']['ROUGHNESS'][0]] == TAG + 'curtain-weave-roughness',
            'Curtain microstructure roots are not the authored outputs')
    return expected


def apply(u, actors, output, namespace='/Game/Brezi/VisualUpgrade'):
    output = Path(output).resolve()
    scene_path = output / 'geometry/scene.json'
    require(scene_path.is_file(), 'Current preserved geometry/scene.json is required')
    scene_bytes = scene_path.read_bytes()
    scene = json.loads(scene_bytes)
    require(scene['activeDesign'] == DESIGN, 'Visual interior requires C/B/B')
    records = {record['id']: record for record in scene['objects']}
    require(namespace.startswith('/Game/Brezi/') and re.fullmatch(r'/Game/Brezi/[A-Za-z0-9_/]+', namespace),
            'Interior material namespace is outside Brezi or contains unsafe characters')
    require(not namespace.startswith(('/Game/Brezi/ModelRefresh', '/Game/Brezi/Realism',
                                      '/Game/Brezi/Photoreal', '/Game/Brezi/Archviz')),
            'A new distinct visual-upgrade namespace is required')
    assets = u.EditorAssetLibrary
    planned, unique = [], {}
    for actor in actor_list(actors):
        for component in actor.get_components_by_class(u.StaticMeshComponent):
            for slot in range(component.get_num_materials()):
                original = component.get_material(slot)
                if not original:
                    continue
                semantic = source_name(u, original, actor, component, slot, records)
                kind = 'oak' if semantic in OAK_NAMES else 'cloth' if semantic in CLOTH_NAMES else 'curtain' if semantic == 'real-curtain' else None
                if not kind:
                    continue
                source = original.get_path_name()
                require(not source.startswith(namespace + '/'), 'Interior upgrade already applied')
                require(source.startswith(('/Game/Brezi/ModelRefresh/', '/Game/Brezi/Realism/',
                                           '/Game/Brezi/Photoreal/')), 'Unknown inherited interior material namespace: ' + source)
                if source not in unique:
                    preflight_material(u, original, kind)
                    graph = graph_snapshot(u, original)
                    recipe = {'kind': kind, 'sourceName': semantic,
                              'oakContrast': OAK_CONTRAST, 'oakPaletteLinear': OAK_PALETTE} if kind == 'oak' else {
                                  'kind': kind, 'sourceName': semantic,
                                  **({'normalStrength': FABRIC_NORMAL_STRENGTH, 'colorVariation': FABRIC_COLOR_VARIATION}
                                     if kind == 'cloth' else {'weavePeriodCm': CURTAIN_PERIOD_CM, 'weaveSlope': CURTAIN_SLOPE})}
                    target = namespace + '/Interior/Materials/M_' + kind + '_' + digest({'source': source, 'graph': graph, 'recipe': recipe})[:16]
                    require(not assets.does_asset_exist(target), 'Fresh interior material package required: ' + target)
                    unique[source] = {'object': original, 'graph': graph, 'kind': kind,
                                      'sourceName': semantic, 'recipe': recipe, 'target': target}
                planned.append((actor, component, slot, source))
    require({v['sourceName'] for v in unique.values() if v['kind'] == 'oak'} == OAK_NAMES,
            'Kitchen and living/dining oak coverage incomplete')
    require(any(v['kind'] == 'cloth' for v in unique.values()) and any(v['kind'] == 'curtain' for v in unique.values()),
            'Fabric or curtain material coverage is missing')

    report = {'schemaVersion': 1, 'owner': OWNER, 'status': 'authored-reload-pending',
              'sourceManifestSha256': hashlib.sha256(scene_bytes).hexdigest(),
              'scriptSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
              'namespace': namespace, 'bindings': [], 'materials': [],
              'geometryModified': False, 'collisionModified': False, 'nativeRenderedVerified': False,
              'limitations': ['Palette and weave response are authored finishes, not measured products.',
                             'Less oak contrast suppresses repetition; existing phase and physical mapping remain unchanged.',
                             'Curtain microstructure does not change fabric folds, opacity or transmission.',
                             'Native matched-camera Metal images and moving performance remain required.']}
    clones = {}
    for source, item in sorted(unique.items()):
        clone = assets.duplicate_asset(source, item['target'])
        require(clone is not None and graph_snapshot(u, clone) == item['graph'], 'Interior material clone differs before editing')
        deltas = {'oak': oak, 'cloth': cloth, 'curtain': curtain}[item['kind']](u, clone)
        after = graph_snapshot(u, clone)
        expected = curtain_expected(item['graph'], after) if item['kind'] == 'curtain' else expected_graph(item['graph'], deltas)
        require(after == expected, 'Interior edit changed an undeclared node, mapping or graph connection')
        errors = list(u.MaterialEditingLibrary.recompile_material(clone))
        require(not errors, 'Interior material native compile failed: ' + str(errors))
        require(graph_snapshot(u, clone) == expected, 'Material recompile changed authored graph')
        assets.set_metadata_tag(clone, 'BreziGeneratedBy', OWNER)
        assets.set_metadata_tag(clone, 'BreziVisualUpgradeInteriorRecipe', json.dumps(item['recipe'], sort_keys=True))
        require(assets.save_loaded_asset(clone, only_if_is_dirty=False), 'Cannot save owned interior material')
        clones[source] = clone
        additions = [n for n in after['nodes'] if n['name'] not in {old['name'] for old in item['graph']['nodes']}]
        report['materials'].append({'source': source, 'asset': clone.get_path_name(), 'sourceName': item['sourceName'],
                                    'kind': item['kind'], 'recipe': item['recipe'], 'nodeDeltas': deltas,
                                    'addedNodes': additions, 'beforeGraph': item['graph'], 'afterGraph': expected,
                                    'rootDeltas': {k: {'before': item['graph']['roots'][k], 'after': after['roots'][k]}
                                                   for k in after['roots'] if after['roots'][k] != item['graph']['roots'][k]},
                                    'flagDeltas': {k: {'before': item['graph']['flags'][k], 'after': after['flags'][k]}
                                                   for k in after['flags'] if after['flags'][k] != item['graph']['flags'][k]}})
    # No component binding changes occur until every candidate material has
    # compiled, saved and passed exact graph-delta checks.
    for actor, component, slot, source in planned:
        require(component.get_material(slot).get_path_name() == source, 'Interior binding changed during preparation')
        component.set_material(slot, clones[source])
        report['bindings'].append({'actor': actor.get_path_name(), 'component': component.get_path_name(),
                                   'slot': slot, 'before': source, 'after': clones[source].get_path_name()})
    verify(u, actors, report)
    return report


def verify(u, actors, report):
    """Read every clone and original after the caller reloads the saved map."""
    require(report['owner'] == OWNER and report['materials'] and report['bindings'], 'Invalid interior upgrade report')
    components = {c.get_path_name(): (a, c) for a in actor_list(actors)
                  for c in a.get_components_by_class(u.StaticMeshComponent)}
    for row in report['bindings']:
        require(row['component'] in components, 'Saved interior component missing')
        actor, component = components[row['component']]
        require(actor.get_path_name() == row['actor'] and component.get_material(row['slot']) is not None
                and component.get_material(row['slot']).get_path_name() == row['after'], 'Saved interior material binding differs')
    for entry in report['materials']:
        original = u.EditorAssetLibrary.load_asset(entry['source'])
        material = u.EditorAssetLibrary.load_asset(entry['asset'])
        require(original is not None and graph_snapshot(u, original) == entry['beforeGraph'], 'Original interior material graph changed')
        require(material is not None and graph_snapshot(u, material) == entry['afterGraph'], 'Saved owned interior graph differs')
        require(u.EditorAssetLibrary.get_metadata_tag(material, 'BreziGeneratedBy') == OWNER
                and u.EditorAssetLibrary.get_metadata_tag(material, 'BreziVisualUpgradeInteriorRecipe')
                == json.dumps(entry['recipe'], sort_keys=True), 'Saved interior ownership or recipe differs')
    return {'status': 'interior-material-graphs-and-bindings-validated',
            'materialCount': len(report['materials']), 'bindingCount': len(report['bindings'])}
