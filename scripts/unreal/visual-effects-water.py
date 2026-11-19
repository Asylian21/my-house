"""Owned pool ripples and sunlight-conditioned submerged basin artwork.

The caller clones the installed project, witnesses the scene, saves/reloads the
map and reviews native Metal images. This pass preserves source meshes, optical
coefficients, material assets, collision and pool dimensions. Only the canonical
water plane stops casting an opaque shadow; that render-flag change is witnessed.
Caustics use a bounded analytic wave Jacobian on submerged source geometry.
This approximates refractive focusing; full ray tracing/occlusion is not simulated.
"""
import copy
import hashlib
import importlib.util
import json
import math
from pathlib import Path

OWNER = 'scripts/unreal/visual-effects-water.py'
SOURCE = '/Game/Brezi/Photoreal/Water/M_PoolWater.M_PoolWater'
BASIN_SOURCES = {'real-pool-tile': '/Game/Brezi/ModelRefresh/Materials/M_MAT_0109.M_MAT_0109',
                 'real-pool-basin': '/Game/Brezi/ModelRefresh/Materials/M_MAT_0110.M_MAT_0110'}
PREFIX = '/Game/Brezi/VisualUpgrade/EffectsR9/Water'
TAG = 'BreziVisualEffectsWater:'
DESIGN = {'variant': 'C', 'heatingLayout': 'B', 'livingLayout': 'B'}
FLAGS = ('visible', 'hidden_in_game', 'render_in_main_pass', 'render_in_depth_pass',
         'cast_shadow', 'visible_in_ray_tracing', 'affect_distance_field_lighting',
         'affect_dynamic_indirect_lighting', 'can_ever_affect_navigation', 'mobility')
RENDER_FLAGS = ('render_in_main_pass', 'render_in_depth_pass', 'cast_shadow',
                'visible_in_ray_tracing', 'affect_distance_field_lighting', 'affect_dynamic_indirect_lighting')
# Wavelengths and slopes are visual parameters for a sheltered small pool.
# They affect reflected/refracted light only; no vertex moves or volume changes.
WAVES = [(0.92, .002, .28, .11), (.58, .003, 2.48, .53),
         (.37, .004, -1.03, .79), (.235, .005, 1.57, .31),
         (.151, .006, -2.42, .97), (.097, .007, .82, .43),
         (.062, .006, -1.81, .67), (.044, .004, 2.98, .19),
         (.033, .003, -.43, .89), (.026, .002, 1.94, .59)]


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def load(filename):
    spec = importlib.util.spec_from_file_location('water_' + filename.replace('-', '_'),
                                                Path(__file__).with_name(filename + '.py'))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


I = load('visual-upgrade-interior')
E = load('visual-upgrade-exterior')


def recipe(scene_sha):
    return {'revision': 'filtered-pool-ripple-and-sunlit-submerged-jacobian-caustics-r3',
            'sourceSceneSha256': scene_sha, 'sourceMaterial': SOURCE,
            'normalSpace': 'world', 'coordinateUnits': 'Unreal centimetres to metres',
            'waves': [{'wavelengthMetres': length, 'slope': slope,
                       'angleRadians': angle, 'phaseCycles': phase,
                       'amplitudeMetres': slope * length / (2 * math.pi)}
                      for length, slope, angle, phase in WAVES],
            'dispersion': 'gravity plus surface tension, freshwater 20 C visual approximation',
            'normalFiltering': 'projected derivative footprint; unresolved waves fade to flat',
            'roughness': .04, 'daylightGateLux': [5., 12000.],
            'causticLightIndex': 0, 'opticalCoefficientsRetained': True,
            'causticMethod': 'bounded sinusoidal Hessian refractive concentration on submerged source basin BASE_COLOR',
            'causticAlbedoMultiplierRange': [.824, 1.48],
            'waterLevelCm': -1.2, 'poolInnerBoundsMetres': [-3.46, -5.30, 2.54, -2.60],
            'waterTransmissionMultiplierUntouched': True, 'causticEmissiveAdded': False,
            'canonicalWaterCastShadow': False,
            'waterShadowReason': 'Permit direct sunlight to the basin below opaque SingleLayerWater; native comparison determines visual acceptance.',
            'physicallyTracedCaustics': False, 'geometryDisplacement': False,
            'sourceGeometryModified': False, 'collisionModified': False}


def frequency(length):
    k = 2 * math.pi / length
    return math.sqrt(9.81 * k + .07275 / 1000. * k * k * k) / (2 * math.pi)


def normal_code(plan):
    require(plan == recipe(plan['sourceSceneSha256']), 'Unknown water recipe')
    lines = ['float2 p=Position.xy*.01;', 'float2 slope=float2(0.,0.);']
    for index, (length, slope, angle, phase) in enumerate(WAVES):
        x, y = math.cos(angle), math.sin(angle)
        lines += [f'float2 d{index}=float2({x:.12g},{y:.12g});',
                  f'float q{index}=dot(p,d{index})/{length:.12g};',
                  f'float footprint{index}=max(abs(ddx(q{index})),abs(ddy(q{index})));',
                  f'float fade{index}=1.-smoothstep(.18,.50,footprint{index});',
                  f'float phase{index}=6.283185307179586*(q{index}-Time*{frequency(length):.12g}+{phase:.12g});',
                  f'slope-=d{index}*({slope:.12g}*fade{index}*cos(phase{index}));']
    return '\n'.join(lines + ['return normalize(float3(slope,1.));'])


def caustic_code(plan):
    """Concentration from the wave Hessian, evaluated on actual basin fragments."""
    require(plan == recipe(plan['sourceSceneSha256']), 'Unknown submerged caustic recipe')
    lines = ['float lux=max(dot(SunIlluminance,float3(.2126,.7152,.0722)),0.);',
             'float daylight=smoothstep(5.,12000.,lux);',
             'float3 sunlight=SunDirection/max(length(SunDirection),.001);',
             'float depth=max((-1.2-Position.z)*.01,0.);',
             'float3 ray=refract(-sunlight,float3(0.,0.,1.),1./1.333);',
             'float2 entry=Position.xy*.01-ray.xy*(depth/max(-ray.z,.1));',
             'float2 lo=entry-float2(-3.46,-5.30),hi=float2(2.54,-2.60)-entry;',
             'float inside=smoothstep(-.005,.015,min(min(lo.x,lo.y),min(hi.x,hi.y)));',
             'float sunFacing=smoothstep(.01,.14,sunlight.z);',
             'float submerged=smoothstep(.04,.18,depth);',
             'float3 curvature=float3(0.,0.,0.);']
    for index, (length, slope, angle, phase) in enumerate(WAVES):
        x, y = math.cos(angle), math.sin(angle)
        lines += [f'float2 d{index}=float2({x:.12g},{y:.12g});',
                  f'float q{index}=dot(entry,d{index})/{length:.12g};',
                  f'float footprint{index}=max(abs(ddx(q{index})),abs(ddy(q{index})));',
                  f'float fade{index}=1.-smoothstep(.15,.45,footprint{index});',
                  f'float phase{index}=6.283185307179586*(q{index}-Time*{frequency(length):.12g}+{phase:.12g});',
                  f'float h{index}=-{slope*2*math.pi/length:.12g}*cos(phase{index})*fade{index};',
                  f'curvature+=h{index}*float3(d{index}.x*d{index}.x,d{index}.x*d{index}.y,d{index}.y*d{index}.y);']
    lines += ['float propagation=depth*(1.-1./1.333);',
              'float3 jacobian=float3(1.,0.,1.)+curvature*propagation;',
              'float determinant=jacobian.x*jacobian.z-jacobian.y*jacobian.y;',
              '// Finite soft concentration avoids poles, hard cells and flickering caustic singularities.',
              'float concentration=1./sqrt(determinant*determinant+.16);',
              'float focus=clamp(concentration-1.,-.55,1.5);',
              'float multiplier=1.+daylight*inside*sunFacing*submerged*.32*focus;',
              'return saturate(Source*multiplier);']
    return '\n'.join(lines)


def smooth(a, b, value):
    t = max(0., min(1., (value-a)/(b-a)))
    return t*t*(3.-2.*t)


def sample_normal(x_metres, y_metres, time, footprint_metres=0.):
    """Numeric spectrum witness for bounds, animation and distance filtering."""
    require(all(math.isfinite(v) for v in (x_metres, y_metres, time, footprint_metres))
            and footprint_metres >= 0, 'Invalid water sample')
    result = [0., 0., 1.]
    for length, slope, angle, phase in WAVES:
        d = [math.cos(angle), math.sin(angle)]
        fade = 1.-smooth(.18, .50, footprint_metres/length)
        cycle = (x_metres*d[0]+y_metres*d[1])/length-time*frequency(length)+phase
        value = slope*fade*math.cos(2*math.pi*cycle)
        for k in (0, 1):
            result[k] -= d[k]*value
    norm = math.sqrt(sum(v*v for v in result))
    return [v/norm for v in result]


def caustic_multiplier_range(lux, depth_metres=1.4):
    require(math.isfinite(lux) and lux >= 0 and math.isfinite(depth_metres)
            and depth_metres >= 0, 'Invalid caustic energy sample')
    light = smooth(5., 12000., lux)
    submerged = smooth(.04, .18, depth_metres)
    return [1.-light*.176*submerged, 1.+light*.48*submerged]


def sample_basin_focus(x_metres, y_metres, time, depth_metres=1.4, lux=90000., footprint_metres=0.):
    """Numeric concentration witness, evaluated at an already backtraced water entry."""
    require(all(math.isfinite(v) for v in (x_metres, y_metres, time, depth_metres, lux, footprint_metres))
            and min(depth_metres, lux, footprint_metres) >= 0, 'Invalid submerged focus sample')
    curvature = [0., 0., 0.]
    for length, slope, angle, phase in WAVES:
        d = [math.cos(angle), math.sin(angle)]
        fade = 1.-smooth(.15, .45, footprint_metres/length)
        cycle = (x_metres*d[0]+y_metres*d[1])/length-time*frequency(length)+phase
        h = -slope*2*math.pi/length*math.cos(2*math.pi*cycle)*fade
        for k, value in enumerate([d[0]*d[0], d[0]*d[1], d[1]*d[1]]):
            curvature[k] += h*value
    propagation = depth_metres*(1.-1./1.333)
    jacobian = [1.+curvature[0]*propagation, curvature[1]*propagation, 1.+curvature[2]*propagation]
    determinant = jacobian[0]*jacobian[2]-jacobian[1]*jacobian[1]
    concentration = 1./math.sqrt(determinant*determinant+.16)
    focus = max(-.55, min(1.5, concentration-1.))
    return 1.+smooth(5., 12000., lux)*smooth(.04, .18, depth_metres)*.32*focus


def selected_scene(scene):
    require(scene.get('activeDesign') == DESIGN, 'Water source is not current C/B/B')
    selected = []
    for record in scene['objects']:
        names = [scene['materials'][slot]['name'] for slot in record['materialSlots']]
        if 'real-pool-water' not in names:
            continue
        size = [b-a for a, b in zip(record['boundsMm']['min'], record['boundsMm']['max'])]
        require(record['enabled'] is True and record['group'] == 'Pool'
                and record['metadata'].get('entityId') == 'POOL-COURTYARD-6X27'
                and record['metadata'].get('babylonCheckCollisions') is False
                and names == ['real-pool-water'] and record['instances'] == 1
                and max(abs(a-b) for a, b in zip(size, [6000., 2700., 0.])) < .002,
                'Unreviewed water source dimensions, semantics or collision')
        selected.append(record)
    require(len(selected) == 1, 'Expected one canonical pool water surface')
    return selected[0]


def selected_basin(scene):
    require(scene.get('activeDesign') == DESIGN, 'Basin source is not C/B/B')
    result = {}
    for record in scene['objects']:
        name = record['name']
        if not name.startswith('Bazén 6,0 × 2,7 m · '):
            continue
        if not any(text in name for text in ('konštrukčné dno', 'svetlá vnútorná stena', 'plný ponorený stupeň')):
            continue
        names = [scene['materials'][slot]['name'] for slot in record['materialSlots']]
        require(len(names) == 1 and names[0] in BASIN_SOURCES and record['group'] == 'Pool'
                and record['enabled'] is True and record['instances'] == 1
                and record['boundsMm']['max'][2] <= -11.9,
                'Unreviewed submerged basin source')
        result[record['id']] = (record, names[0])
    require(len(result) == 9 and sum(kind == 'real-pool-tile' for _, kind in result.values()) == 5,
            'Expected one source floor, four submerged steps and four basin walls')
    return result


def graph_snapshot(u, material):
    graph = I.graph_snapshot(u, material)
    nodes = {n.get_name(): n for n in u.MaterialEditingLibrary.get_material_expressions(material)}
    fields = {'MaterialExpressionScalarParameter': ('parameter_name', 'default_value'),
              'MaterialExpressionVectorParameter': ('parameter_name', 'default_value'),
              'MaterialExpressionTime': ('ignore_pause', 'override_period', 'period'),
              'MaterialExpressionSkyAtmosphereLightIlluminanceOnGround': ('light_index',)}
    for row in graph['nodes']:
        row['values'].update({k: I.serial(nodes[row['name']].get_editor_property(k))
                              for k in fields.get(row['class'], ())})
    graph['flags']['has_pixel_animation'] = bool(material.get_editor_property('has_pixel_animation'))
    return graph


def source_snapshot(u, actor, component):
    mesh = component.get_editor_property('static_mesh')
    box, transform = mesh.get_bounding_box(), component.get_world_transform()
    vector = lambda value: [I.serial(getattr(value, k)) for k in 'xyz']
    return {'actor': actor.get_path_name(), 'component': component.get_path_name(),
            'mesh': mesh.get_path_name(), 'triangles': mesh.get_num_triangles(0),
            'sourceId': str(u.EditorAssetLibrary.get_metadata_tag(mesh, 'source_object_id')),
            'boundsCm': {'min': vector(box.min), 'max': vector(box.max)},
            'transform': {'translation': vector(transform.translation),
                          'rotation': vector(transform.rotation)+[I.serial(transform.rotation.w)],
                          'scale': vector(transform.scale3d)},
            'collision': I.serial(component.get_collision_enabled()),
            'flags': {key: I.serial(component.get_editor_property(key)) for key in FLAGS},
            'actorHidden': bool(actor.get_editor_property('hidden')),
            'meshMaterials': [mesh.get_material(k).get_path_name() if mesh.get_material(k) else None
                              for k in range(component.get_num_materials())],
            'materials': [component.get_material(k).get_path_name() if component.get_material(k) else None
                          for k in range(component.get_num_materials())]}


def expected_component(before, asset, kind):
    expected = copy.deepcopy(before)
    expected['materials'] = [asset]
    if kind == 'water':
        require(before['flags']['cast_shadow'] is True, 'Canonical source water shadow flag differs')
        expected['flags']['cast_shadow'] = False
    return expected


def water_shadow_change(before):
    require(before['flags']['cast_shadow'] is True, 'Canonical source water must cast the baseline opaque shadow')
    original = {key: before['flags'][key] for key in RENDER_FLAGS}
    after = copy.deepcopy(original); after['cast_shadow'] = False
    return {'actor': before['actor'], 'component': before['component'],
            'before': {'renderFlags': original}, 'after': {'renderFlags': after}}


def assert_graph_delta(before, after, plan):
    old, new = ({r['name']: r for r in graph['nodes']} for graph in (before, after))
    require(len(old) == len(before['nodes']) and len(new) == len(after['nodes']), 'Water node names ambiguous')
    outputs = [r for r in before['nodes'] if r['class'] == 'MaterialExpressionSingleLayerWaterMaterialOutput']
    require(len(outputs) == 1, 'Water needs one original optical volume output')
    for name, node in old.items():
        require(name in new and new[name] == node, 'Original water expression mutated: '+name)
    added = sorted(set(new)-set(old))
    require(len(added) == 4, 'Unexpected owned water node coverage')
    require(all(new[n]['role'].startswith(TAG) for n in added), 'Water node ownership differs')
    require(sorted(new[n]['class'] for n in added) == sorted([
        'MaterialExpressionWorldPosition', 'MaterialExpressionTime',
        'MaterialExpressionCustom', 'MaterialExpressionConstant']),
        'Water node classes differ')
    require(before['flags'] == after['flags'] and before['naniteUsage'] == after['naniteUsage'],
            'Water shading, refraction or rendering flags changed')
    for prop in before['roots']:
        if prop not in ('NORMAL', 'ROUGHNESS'):
            require(after['roots'][prop] == before['roots'][prop], 'Protected water root changed: '+prop)
    require(before['roots']['WORLD_POSITION_OFFSET'] is None and after['roots']['WORLD_POSITION_OFFSET'] is None,
            'Water geometry displacement is forbidden')
    customs = {r['values']['description']: r for n, r in new.items() if n in added and r['class'] == 'MaterialExpressionCustom'}
    normal = customs[TAG+'filtered-metric-gravity-capillary-ripples']
    require(normal['values']['code'] == normal_code(plan),
            'Water reviewed shader source changed')
    require(after['roots']['NORMAL'][0] == normal['name'], 'Water normal root differs')
    roughness = new[after['roots']['ROUGHNESS'][0]]
    require(roughness['class'] == 'MaterialExpressionConstant' and I.close_value(roughness['values']['r'], plan['roughness']),
            'Water roughness differs')
    normal_inputs = {p: s for p, s, _ in normal['inputs']}
    require(set(normal_inputs) == {'Position', 'Time'}, 'Water coordinate/time chain changed')
    require(new[normal_inputs['Position']]['class'] == 'MaterialExpressionWorldPosition'
            and new[normal_inputs['Time']]['values'] == {'ignore_pause': False, 'override_period': False, 'period': 0.},
            'Water native inputs changed')
    return added


def assert_basin_delta(before, after, plan):
    old, new = ({r['name']: r for r in graph['nodes']} for graph in (before, after))
    require(all(new.get(name) == node for name, node in old.items()), 'Protected basin source expression changed')
    added = sorted(set(new)-set(old))
    require(len(added) == 5 and all(new[n]['role'].startswith(TAG) for n in added), 'Basin node ownership differs')
    require(sorted(new[n]['class'] for n in added) == sorted([
        'MaterialExpressionWorldPosition', 'MaterialExpressionTime', 'MaterialExpressionAtmosphericLightVector',
        'MaterialExpressionSkyAtmosphereLightIlluminanceOnGround', 'MaterialExpressionCustom']),
        'Basin node classes differ')
    for prop in before['roots']:
        if prop != 'BASE_COLOR':
            require(after['roots'][prop] == before['roots'][prop], 'Protected basin root changed: '+prop)
    flags = copy.deepcopy(after['flags']); flags['has_pixel_animation'] = before['flags']['has_pixel_animation']
    require(flags == before['flags'] and after['flags']['has_pixel_animation'] is True
            and before['naniteUsage'] == after['naniteUsage'], 'Basin material flags changed')
    custom = new[after['roots']['BASE_COLOR'][0]]
    require(custom['class'] == 'MaterialExpressionCustom' and custom['values']['code'] == caustic_code(plan),
            'Basin Hessian shader code or root changed')
    inputs = {p: s for p, s, _ in custom['inputs']}
    require(set(inputs) == {'Position', 'Time', 'SunDirection', 'SunIlluminance', 'Source'}
            and inputs['Source'] == before['roots']['BASE_COLOR'][0], 'Basin caustic input chain changed')
    require(new[inputs['Position']]['class'] == 'MaterialExpressionWorldPosition'
            and new[inputs['SunDirection']]['class'] == 'MaterialExpressionAtmosphericLightVector'
            and new[inputs['SunIlluminance']]['values'] == {'light_index': 0}
            and new[inputs['Time']]['values'] == {'ignore_pause': False, 'override_period': False, 'period': 0.},
            'Basin world-position/light/time inputs differ')
    return added


class Writer(E.Writer):
    def __init__(self, u):
        super().__init__(u, PREFIX)
        self.namespace = PREFIX

    def snapshot(self, material):
        return graph_snapshot(self.u, material)

    def node(self, material, role, cls, **properties):
        node = super().node(material, role, cls, **properties)
        node.set_editor_property('desc', TAG+f'{self.serial:03d}:'+role)
        return node

    def material(self, original, plan):
        u = self.u
        require(isinstance(original, u.Material) and original.get_path_name() == SOURCE
                and original.get_editor_property('shading_model') == u.MaterialShadingModel.MSM_SINGLE_LAYER_WATER
                and original.get_editor_property('blend_mode') == u.BlendMode.BLEND_OPAQUE
                and original.get_editor_property('tangent_space_normal') is False,
                'Unreviewed current water material')
        before = self.snapshot(original)
        require(sum(n['class'] == 'MaterialExpressionCosine' for n in before['nodes']) == 12,
                'Current source ripple graph changed')
        path = self.namespace+'/M_PoolRipplesCaustics_'+I.digest(plan)[:16]
        require(not self.assets.does_asset_exist(path), 'Use fresh owned water namespace')
        material = self.assets.duplicate_asset(SOURCE, path)
        require(material is not None and self.snapshot(material) == before, 'Water copy changed source graph')
        self.serial = 0
        position = self.node(material, 'world-position-cm', u.MaterialExpressionWorldPosition)
        clock = self.node(material, 'native-world-time', u.MaterialExpressionTime,
                          ignore_pause=False, override_period=False, period=0.)
        normal = self.custom(material, 'filtered-metric-gravity-capillary-ripples', normal_code(plan),
                             {'Position': (position, ''), 'Time': (clock, '')}, 3)
        normal.set_editor_property('description', TAG+'filtered-metric-gravity-capillary-ripples')
        self.out(normal, 'NORMAL')
        self.out(self.scalar(material, 'clear-sheltered-pool-roughness', plan['roughness']), 'ROUGHNESS')
        errors = list(self.lib.recompile_material(material))
        require(not errors, 'Native water shader compilation failed: '+str(errors))
        after = self.snapshot(material)
        added = assert_graph_delta(before, after, plan)
        for tag, value in [('BreziGeneratedBy', OWNER), ('BreziVisualUpgradeSource', SOURCE),
                           ('BreziVisualUpgradeRecipe', json.dumps(plan, sort_keys=True))]:
            self.assets.set_metadata_tag(material, tag, value)
        require(self.assets.save_loaded_asset(material, only_if_is_dirty=False), 'Water material save failed')
        require(self.snapshot(original) == before and self.snapshot(material) == after, 'Water save mutated a graph')
        return material, {'kind': 'water', 'source': SOURCE, 'before': SOURCE, 'asset': material.get_path_name(),
                          'recipe': plan, 'sourceGraph': before, 'graph': after,
                          'nodeDelta': {'addedNodes': added, 'changedRoots': ['NORMAL', 'ROUGHNESS'],
                                        'changedCustomOutputPins': []}}

    def basin_material(self, original, kind, plan):
        u = self.u
        source = BASIN_SOURCES[kind]
        require(isinstance(original, u.Material) and original.get_path_name() == source
                and original.get_editor_property('blend_mode') == u.BlendMode.BLEND_OPAQUE
                and not original.get_editor_property('use_material_attributes'), 'Unsupported source basin graph')
        before = self.snapshot(original)
        path = self.namespace+'/M_Submerged_'+kind.replace('-', '_')+'_'+I.digest(plan)[:16]
        require(not self.assets.does_asset_exist(path), 'Use fresh owned basin namespace')
        material = self.assets.duplicate_asset(source, path)
        require(material is not None and self.snapshot(material) == before, 'Basin duplicate changed source graph')
        self.serial = 0
        position = self.node(material, 'actual-submerged-world-position-cm', u.MaterialExpressionWorldPosition)
        clock = self.node(material, 'native-world-time', u.MaterialExpressionTime,
                          ignore_pause=False, override_period=False, period=0.)
        direction = self.node(material, 'actual-sun-direction', u.MaterialExpressionAtmosphericLightVector)
        sunlight = self.node(material, 'actual-sun-illuminance', u.MaterialExpressionSkyAtmosphereLightIlluminanceOnGround,
                             light_index=0)
        color = self.custom(material, 'submerged-sun-refractive-jacobian', caustic_code(plan),
                            {'Position': (position, ''), 'Time': (clock, ''), 'SunDirection': (direction, ''),
                             'SunIlluminance': (sunlight, ''), 'Source': self.input(material, 'BASE_COLOR')}, 3)
        color.set_editor_property('description', TAG+'submerged-sun-refractive-jacobian')
        self.out(color, 'BASE_COLOR')
        material.set_editor_property('has_pixel_animation', True)
        errors = list(self.lib.recompile_material(material))
        require(not errors, 'Native basin shader compilation failed: '+str(errors))
        after = self.snapshot(material); added = assert_basin_delta(before, after, plan)
        for tag, value in [('BreziGeneratedBy', OWNER), ('BreziVisualUpgradeSource', source),
                           ('BreziVisualUpgradeRecipe', json.dumps(plan, sort_keys=True))]:
            self.assets.set_metadata_tag(material, tag, value)
        require(self.assets.save_loaded_asset(material, only_if_is_dirty=False), 'Basin material save failed')
        require(self.snapshot(original) == before and self.snapshot(material) == after, 'Basin save mutated a graph')
        return material, {'kind': kind, 'source': source, 'before': source, 'asset': material.get_path_name(),
                          'recipe': plan, 'sourceGraph': before, 'graph': after,
                          'nodeDelta': {'addedNodes': added, 'changedRoots': ['BASE_COLOR'],
                                        'changedFlags': ['has_pixel_animation']}}


def apply(u, actors, output, namespace='/Game/Brezi/VisualUpgrade'):
    require(namespace.rstrip('/') in ('/Game/Brezi/VisualUpgrade', '/Game/Brezi/VisualUpgrade/EffectsR9'),
            'Water caller namespace differs from its owned EffectsR9 namespace')
    scene_path = Path(output)/'geometry/scene.json'
    scene = json.loads(scene_path.read_text())
    record = selected_scene(scene)
    basin = selected_basin(scene)
    selected = {record['id']: (record, 'water'), **basin}
    plan = recipe(hashlib.sha256(scene_path.read_bytes()).hexdigest())
    planned = []
    for actor in I.actor_list(actors):
        for component in actor.get_components_by_class(u.StaticMeshComponent):
            mesh = component.get_editor_property('static_mesh')
            identity = str(u.EditorAssetLibrary.get_metadata_tag(mesh, 'source_object_id')) if mesh else ''
            if identity not in selected:
                continue
            row, kind = selected[identity]
            source = SOURCE if kind == 'water' else BASIN_SOURCES[kind]
            require(not isinstance(component, u.InstancedStaticMeshComponent), 'Instanced pool surface unsupported')
            snapshot = source_snapshot(u, actor, component)
            lo, hi = row['boundsMm']['min'], row['boundsMm']['max']
            expected = [lo[0]/10., -hi[1]/10., lo[2]/10., hi[0]/10., -lo[1]/10., hi[2]/10.]
            actual = snapshot['boundsCm']['min']+snapshot['boundsCm']['max']
            require(snapshot['materials'] == [source] and snapshot['triangles'] == row['triangles']
                    and max(abs(a-b) for a, b in zip(actual, expected)) < .005, 'Current native pool geometry/material changed')
            if kind == 'water':
                require(snapshot['collision'] == I.serial(u.CollisionEnabled.NO_COLLISION), 'Current water collision changed')
            t = snapshot['transform']
            require(max(abs(v) for v in t['translation']+t['rotation'][:3]) < .0001
                    and abs(abs(t['rotation'][3])-1.) < .0001 and max(abs(v-1.) for v in t['scale']) < .0001,
                    'Native water baked placement changed')
            require(snapshot['flags']['visible'] and not snapshot['flags']['hidden_in_game']
                    and snapshot['flags']['render_in_main_pass'] and not snapshot['actorHidden'], 'Pool water is hidden')
            planned.append((actor, component, snapshot, kind))
    require(len(planned) == 10 and {r[2]['sourceId'] for r in planned} == set(selected), 'Native pool/basin coverage differs')
    writer = Writer(u); materials = {}; entries = []
    for kind in ['water', *BASIN_SOURCES]:
        source = SOURCE if kind == 'water' else BASIN_SOURCES[kind]
        original = u.EditorAssetLibrary.load_asset(source)
        material, entry = writer.material(original, plan) if kind == 'water' else writer.basin_material(original, kind, plan)
        materials[kind] = material; entries.append(entry)
    report = {'schemaVersion': 1, 'owner': OWNER, 'status': 'authored-reload-pending', 'materials': entries,
              'bindings': [], 'sourceComponents': [], 'renderChanges': [], 'addedActors': [],
              'geometryModified': False, 'collisionModified': False, 'originalMeshMaterialSlotsModified': False,
              'componentFlagsModified': True, 'lightsModified': False, 'mapSaved': False,
              'nativeVisualAccepted': False, 'performanceAccepted': False,
              'limits': ['Ripple spectrum and roughness are authored visual parameters for a sheltered pool.',
                         'Submerged caustics approximate wave-Hessian concentration with finite bounded albedo modulation; full refractive ray tracing is not simulated.',
                         'Artistic focusing is bound to existing basin/floor/steps, actual depth and sun irradiance; water reflections and transmission multiplier remain untouched.',
                         'The actual atmosphere light irradiance fades modulation at night; pool lights and optical attenuation are preserved.',
                         'Canonical opaque water stops casting an opaque shadow; transmitted sunlight attenuation and caustic rays remain approximations.',
                         'Original reflection/refraction screen-depth limitations remain. Native Metal close-up/motion review is required.']}
    for actor, component, before, kind in planned:
        material = materials[kind]
        source = SOURCE if kind == 'water' else BASIN_SOURCES[kind]
        require(source_snapshot(u, actor, component) == before, 'Pool source changed before override')
        component.set_material(0, material)
        if kind == 'water':
            report['renderChanges'].append(water_shadow_change(before))
            component.set_editor_property('cast_shadow', False)
        after = source_snapshot(u, actor, component)
        expected = expected_component(before, material.get_path_name(), kind)
        require(after == expected, 'Water binding changed source geometry/collision/flags')
        report['sourceComponents'].append({'before': before, 'after': after})
        report['bindings'].append({'actor': actor.get_path_name(), 'component': component.get_path_name(),
                                  'slot': 0, 'before': source, 'after': material.get_path_name(), 'sourceId': before['sourceId'], 'kind': kind})
    verify(u, actors, report)
    return report


def verify(u, actors, report):
    require(report.get('owner') == OWNER and len(report.get('materials', [])) == 3
            and len(report.get('bindings', [])) == len(report.get('sourceComponents', [])) == 10,
            'Water report coverage differs')
    entries = {e['kind']: e for e in report['materials']}
    require(set(entries) == {'water', *BASIN_SOURCES}, 'Pool material family coverage differs')
    require(all(report.get(k) is False for k in ('geometryModified', 'collisionModified', 'lightsModified',
                'originalMeshMaterialSlotsModified')) and report.get('componentFlagsModified') is True
            and len(report.get('renderChanges', [])) == 1 and report.get('addedActors') == [], 'Unreviewed water scene edits')
    for kind, entry in entries.items():
        source = SOURCE if kind == 'water' else BASIN_SOURCES[kind]
        plan = entry['recipe']
        require(plan == recipe(plan['sourceSceneSha256']) and entry['source'] == entry['before'] == source
                and entry['asset'].startswith(PREFIX+'/'), 'Pool recipe or owned namespace differs')
        check = assert_graph_delta if kind == 'water' else assert_basin_delta
        require(check(entry['sourceGraph'], entry['graph'], plan) == entry['nodeDelta']['addedNodes'],
                'Pool graph declaration differs')
        original, material = (u.EditorAssetLibrary.load_asset(entry[k]) for k in ('source', 'asset'))
        require(original is not None and graph_snapshot(u, original) == entry['sourceGraph'], 'Protected source pool graph changed')
        require(material is not None and graph_snapshot(u, material) == entry['graph'], 'Saved owned pool graph changed')
        require(str(u.EditorAssetLibrary.get_metadata_tag(material, 'BreziGeneratedBy')) == OWNER
                and str(u.EditorAssetLibrary.get_metadata_tag(material, 'BreziVisualUpgradeSource')) == source
                and str(u.EditorAssetLibrary.get_metadata_tag(material, 'BreziVisualUpgradeRecipe')) == json.dumps(plan, sort_keys=True),
                'Pool ownership metadata differs')
    components = {c.get_path_name(): (a, c) for a in I.actor_list(actors)
                  for c in a.get_components_by_class(u.StaticMeshComponent)}
    rows = {r['after']['component']: r for r in report['sourceComponents']}
    require(len(rows) == 10 and len({b['component'] for b in report['bindings']}) == 10, 'Pool component bindings ambiguous')
    counts = {'water': 0, 'real-pool-tile': 0, 'real-pool-basin': 0}
    for binding in report['bindings']:
        require(binding['kind'] in entries and binding['component'] in rows, 'Unknown pool component/material family')
        entry = entries[binding['kind']]; source = entry['source']; row = rows[binding['component']]
        before, after = row['before'], row['after']
        expected = expected_component(before, entry['asset'], binding['kind'])
        require(expected == after and binding['actor'] == before['actor'] == after['actor']
                and binding['component'] == before['component'] == after['component']
                and binding['slot'] == 0 and binding['before'] == source and binding['after'] == entry['asset']
                and binding['sourceId'] == before['sourceId'] == after['sourceId']
                and before['materials'] == [source], 'Pool binding and protected-component witness chain differs')
        require(after['component'] in components, 'Saved pool component missing')
        actor, component = components[after['component']]
        require(source_snapshot(u, actor, component) == after, 'Saved pool geometry, flags or material binding differ')
        if binding['kind'] == 'water':
            require(report['renderChanges'] == [water_shadow_change(before)], 'Declared canonical water shadow witness differs')
        counts[binding['kind']] += 1
    require(counts == {'water': 1, 'real-pool-tile': 5, 'real-pool-basin': 4}, 'Pool binding family counts differ')
    return {'status': 'water-refined-normals-and-submerged-basin-jacobian-validated',
            'materialCount': 3, 'bindingCount': 10, 'geometryUnchanged': True,
            'collisionUnchanged': True, 'opticalCoefficientsUnchanged': True,
            'onlyComponentFlagChange': 'canonical water cast_shadow true to false',
            'nativeVisualAccepted': False}
