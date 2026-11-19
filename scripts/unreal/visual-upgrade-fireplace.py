"""Animate only the three proven, existing noncolliding C/B/B flame cones.

One owned additive/unlit duplicate uses actual primitive bounds and world time.
This is a surface flame appearance inside the retained cone envelope, not a
volumetric simulation. The caller saves/reloads the map and accepts native QA.
No meshes, transforms, lights, component flags or source assets are modified.
"""
import copy
import hashlib
import importlib.util
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OWNER = 'scripts/unreal/visual-upgrade-fireplace.py'
TAG = 'BreziVisualUpgradeFireplace:'
SOURCE = '/Game/Brezi/ModelRefresh/Materials/M_MAT_0035.M_MAT_0035'
IDS = ('DOM_00564', 'DOM_00565', 'DOM_00566')
HEIGHTS_MM = (200., 290., 170.)
DIAMETERS_MM = (55., 70., 48.)
FLAGS = ('visible', 'hidden_in_game', 'render_in_main_pass', 'render_in_depth_pass',
         'cast_shadow', 'visible_in_ray_tracing', 'affect_distance_field_lighting',
         'affect_dynamic_indirect_lighting', 'can_ever_affect_navigation', 'mobility')


def load(name):
    spec = importlib.util.spec_from_file_location('fireplace_' + name.replace('-', '_'),
                                                Path(__file__).with_name(name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


I = load('visual-upgrade-interior')
E = load('visual-upgrade-exterior')
require, digest = I.require, I.digest


def selected_scene(scene):
    require(scene.get('activeDesign') == I.DESIGN, 'Fireplace source is not C/B/B')
    records = {row['id']: row for row in scene['objects'] if row['id'] in IDS}
    require(len(records) == 3, 'Expected exactly three source flame cones')
    # Reject additional semantic flames rather than silently leaving coverage incomplete.
    semantic = [row for row in scene['objects'] if 'FIREPLACE-STOVE-B-' in row['name']
                and ' · FLAME-' in row['name']]
    require(len(semantic) == 3, 'Unreviewed flame source coverage')
    for index, identity in enumerate(IDS):
        row = records[identity]
        name = f'FIREPLACE-STOVE-B-2026-09-11 · FLAME-{index + 1} · plameň'
        require(row['name'] == row['sourceId'] == name and row['group'] == 'Interior'
                and row['enabled'] is True and row['instances'] == 1 and row['triangles'] == 96
                and row['materialNames'] == ['real-interior-fireplace-ember']
                and row['materialSlots'] == ['MAT_0035']
                and row['metadata'] == {'entityId': 'HOUSE-DESIGN', 'babylonCheckCollisions': False},
                'Unreviewed source flame identity or collision: ' + identity)
        sizes = [b - a for a, b in zip(row['boundsMm']['min'], row['boundsMm']['max'])]
        require(max(abs(a - b) for a, b in zip(sizes, [DIAMETERS_MM[index]] * 2 + [HEIGHTS_MM[index]])) < .001,
                'Source flame dimensions changed: ' + identity)
    return records


def recipe(scene_sha):
    return {'revision': 'retained-bounds-soft-animated-flame-r1', 'kind': 'retained-fireplace-flame',
            'sourceSceneSha256': scene_sha, 'sourceMaterial': SOURCE, 'sourceIds': list(IDS),
            'boundsInput': 'ObjectBounds world BoxExtent (half extent) plus ObjectPositionWS',
            'projection': 'world-space view lateral and normalized actual primitive height',
            'noiseOctaves': 2, 'riseCyclesPerSecond': .72, 'emissiveScale': 48.,
            'emissiveMaximumLinear': 48., 'warmPaletteLinear': [[1., .16, .015], [1., .68, .20]],
            'changedRoots': ['EMISSIVE_COLOR', 'OPACITY'],
            'changedMaterialFlags': ['blend_mode', 'shading_model'],
            'geometryModified': False, 'collisionModified': False, 'componentFlagsModified': False,
            'lightsModified': False, 'sourceMaterialModified': False, 'texturesAdded': False,
            'volumetricSimulation': False, 'historicalFlameAtlasRestored': False}


def flame_code(plan):
    """Finite two-octave rising density; premultiplied emission softens additive edges."""
    require(plan == recipe(plan['sourceSceneSha256']), 'Unreviewed fireplace recipe')
    return """float3 q=(Position-BoundsCenter)/max(BoundsExtent,float3(.001,.001,.001));
float v=saturate(q.z*.5+.5);
float2 eye=Camera.xy-BoundsCenter.xy;
eye=eye/max(length(eye),.001);
float lateral=dot(q.xy,float2(-eye.y,eye.x));
float phase=frac(BoundsCenter.x*.13+BoundsCenter.y*.071)*6.283185307;
float2 p=float2(lateral*3.1+phase,v*4.6-Time*.72);
float densityNoise=0.;
for(int octave=0;octave<2;++octave){
    float2 cell=floor(p), f=frac(p); f=f*f*(3.-2.*f);
    float a=frac(sin(dot(cell,float2(127.1,311.7)))*43758.5453);
    float b=frac(sin(dot(cell+float2(1,0),float2(127.1,311.7)))*43758.5453);
    float c=frac(sin(dot(cell+float2(0,1),float2(127.1,311.7)))*43758.5453);
    float d=frac(sin(dot(cell+float2(1,1),float2(127.1,311.7)))*43758.5453);
    densityNoise+=lerp(lerp(a,b,f.x),lerp(c,d,f.x),f.y)*(octave==0?.666666667:.333333333);
    p=p*2.03+float2(5.7,2.1);
}
float bend=.11*v*(1.-v)*sin(Time*2.1+phase+v*5.);
float width=.70*pow(max(1.-v,0.),1.30)+.025;
float edge=max(fwidth(lateral)*1.5,.035+width*.18);
float body=1.-smoothstep(max(width-edge,0.),width+edge,abs(lateral-bend));
float top=.79+.13*densityNoise;
float tip=1.-smoothstep(top-.16,top,v);
float root=smoothstep(.015,.11,v);
float density=saturate(body*tip*root*(.60+.40*densityNoise));
float core=saturate(1.-abs(lateral-bend)/max(width*.72,.001));
float heat=core*(1.-v)*(.73+.27*densityNoise);
float3 color=lerp(float3(1.,.16,.015),float3(1.,.68,.20),heat);
return color*(48.*density);"""


def frac(x):
    return x - math.floor(x)


def smooth(a, b, x):
    t = max(0., min(1., (x - a) / (b - a)))
    return t*t*(3. - 2.*t)


def sample_emission(position, center, extents, camera, time, lateral_footprint=0.):
    """CPU counterpart for coverage, finite bounds, source phase and animation tests."""
    require(all(math.isfinite(x) for x in [*position, *center, *extents, *camera, time, lateral_footprint])
            and min(extents) > 0 and lateral_footprint >= 0, 'Invalid flame sample')
    q = [(p - c) / max(e, .001) for p, c, e in zip(position, center, extents)]
    v = max(0., min(1., q[2]*.5+.5))
    eye = [camera[k] - center[k] for k in (0, 1)]
    length = max(math.hypot(*eye), .001)
    lateral = (q[0]*-eye[1] + q[1]*eye[0]) / length
    phase = frac(center[0]*.13 + center[1]*.071)*2*math.pi
    p = [lateral*3.1+phase, v*4.6-time*.72]
    noise = 0.
    for octave in range(2):
        cell = [math.floor(x) for x in p]
        f = [frac(x) for x in p]
        f = [x*x*(3-2*x) for x in f]
        a, b, c, d = [frac(math.sin((cell[0]+x)*127.1+(cell[1]+y)*311.7)*43758.5453)
                      for x, y in ((0, 0), (1, 0), (0, 1), (1, 1))]
        noise += ((a*(1-f[0])+b*f[0])*(1-f[1]) + (c*(1-f[0])+d*f[0])*f[1]) * (2/3 if octave == 0 else 1/3)
        p = [p[0]*2.03+5.7, p[1]*2.03+2.1]
    bend = .11*v*(1-v)*math.sin(time*2.1+phase+v*5)
    width = .70*max(1-v, 0)**1.30+.025
    edge = max(lateral_footprint*1.5, .035+width*.18)
    body = 1-smooth(max(width-edge, 0), width+edge, abs(lateral-bend))
    top = .79+.13*noise
    density = max(0., min(1., body*(1-smooth(top-.16, top, v))*smooth(.015, .11, v)*(.60+.40*noise)))
    core = max(0., min(1., 1-abs(lateral-bend)/max(width*.72, .001)))
    heat = core*(1-v)*(.73+.27*noise)
    return [(a+(b-a)*heat)*48*density for a, b in zip((1., .16, .015), (1., .68, .20))]


def graph_snapshot(u, material):
    graph = I.graph_snapshot(u, material)
    native = {node.get_name(): node for node in u.MaterialEditingLibrary.get_material_expressions(material)}
    for row in graph['nodes']:
        if row['class'] == 'MaterialExpressionTime':
            row['values'].update({k: I.serial(native[row['name']].get_editor_property(k))
                                  for k in ('ignore_pause', 'override_period', 'period')})
    return graph


def assert_graph_delta(before, after, entry):
    old, new = ({n['name']: n for n in graph['nodes']} for graph in (before, after))
    require(len(old) == len(before['nodes']) and len(new) == len(after['nodes']), 'Duplicate flame graph nodes')
    require(all(new.get(name) == row for name, row in old.items()), 'Protected source flame node changed')
    added = sorted(new.keys() - old.keys())
    require(len(added) == 7 and added == entry['nodeDelta']['addedNodes'], 'Flame owned node coverage differs')
    roles = [new[name]['role'] for name in added]
    require(len(set(roles)) == 7 and all(role.startswith(TAG) for role in roles), 'Flame node ownership differs')
    require(sorted(new[name]['class'] for name in added) == sorted([
        'MaterialExpressionWorldPosition', 'MaterialExpressionObjectPositionWS', 'MaterialExpressionObjectBounds',
        'MaterialExpressionCameraPositionWS', 'MaterialExpressionTime', 'MaterialExpressionCustom', 'MaterialExpressionConstant']),
        'Flame owned node classes differ')
    for key in before['roots']:
        if key not in ('EMISSIVE_COLOR', 'OPACITY'):
            require(after['roots'][key] == before['roots'][key], 'Protected flame root changed: ' + key)
    for key in before['flags']:
        if key not in ('blend_mode', 'shading_model'):
            require(after['flags'][key] == before['flags'][key], 'Protected flame flag changed: ' + key)
    require(all(before[k] == after[k] for k in before if k not in ('nodes', 'roots', 'flags')),
            'Protected flame usage changed')
    custom = [new[name] for name in added if new[name]['class'] == 'MaterialExpressionCustom'][0]
    clock = [new[name] for name in added if new[name]['class'] == 'MaterialExpressionTime'][0]
    opacity = [new[name] for name in added if new[name]['class'] == 'MaterialExpressionConstant'][0]
    require(custom['values']['code'] == flame_code(entry['recipe']) and len(custom['inputs']) == 5,
            'Flame shader code or input count differs')
    inputs = {pin: source for pin, source, _ in custom['inputs']}
    require(set(inputs) == {'Position', 'BoundsCenter', 'BoundsExtent', 'Camera', 'Time'}
            and all(source in added for source in inputs.values()), 'Flame shader input coverage differs')
    for pin, cls in (('Position', 'MaterialExpressionWorldPosition'), ('BoundsCenter', 'MaterialExpressionObjectPositionWS'),
                     ('BoundsExtent', 'MaterialExpressionObjectBounds'), ('Camera', 'MaterialExpressionCameraPositionWS'),
                     ('Time', 'MaterialExpressionTime')):
        require(new[inputs[pin]]['class'] == cls, 'Wrong flame coordinate/time input: ' + pin)
    require(clock['values'] == {'ignore_pause': False, 'override_period': False, 'period': 0.},
            'Flame clock changed')
    require(opacity['values']['r'] == 1. and after['roots']['EMISSIVE_COLOR'][0] == custom['name']
            and after['roots']['OPACITY'][0] == opacity['name'], 'Flame additive outputs differ')


def source_snapshot(u, actor, component):
    mesh = component.get_editor_property('static_mesh')
    box, transform = mesh.get_bounding_box(), component.get_world_transform()
    vectors = lambda v: [I.serial(v.x), I.serial(v.y), I.serial(v.z)]
    return {'actor': actor.get_path_name(), 'component': component.get_path_name(), 'mesh': mesh.get_path_name(),
            'sourceId': str(u.EditorAssetLibrary.get_metadata_tag(mesh, 'source_object_id')),
            'sourceName': str(u.EditorAssetLibrary.get_metadata_tag(mesh, 'source_name')),
            'sourceGroup': str(u.EditorAssetLibrary.get_metadata_tag(mesh, 'source_group')),
            'meshOwner': str(u.EditorAssetLibrary.get_metadata_tag(mesh, 'BreziGeneratedBy')),
            'boundsCm': {'min': vectors(box.min), 'max': vectors(box.max)},
            'worldTransform': {'translation': vectors(transform.translation), 'rotation': vectors(transform.rotation)
                              + [I.serial(transform.rotation.w)], 'scale': vectors(transform.scale3d)},
            'triangles': mesh.get_num_triangles(0), 'collision': I.serial(component.get_collision_enabled()),
            'flags': {key: I.serial(component.get_editor_property(key)) for key in FLAGS},
            'actorHidden': bool(actor.get_editor_property('hidden')),
            'materials': [component.get_material(slot).get_path_name() if component.get_material(slot) else None
                          for slot in range(component.get_num_materials())]}


def preflight(u, snapshot, record):
    identity = record['id']
    require(snapshot['sourceId'] == identity and snapshot['sourceName'] == record['name']
            and snapshot['sourceGroup'] == 'Interior' and snapshot['meshOwner'] == 'scripts/unreal/model-refresh-import.py'
            and snapshot['mesh'] == f'/Game/Brezi/Geometry/brezi-twin/StaticMeshes/{identity}.{identity}'
            and snapshot['triangles'] == 96 and snapshot['materials'] == [SOURCE]
            and snapshot['collision'] == I.serial(u.CollisionEnabled.NO_COLLISION),
            'Native flame source identity, collision or material changed: ' + identity)
    lo, hi = record['boundsMm']['min'], record['boundsMm']['max']
    expected = [lo[0]/10, -hi[1]/10, lo[2]/10, hi[0]/10, -lo[1]/10, hi[2]/10]
    actual = snapshot['boundsCm']['min'] + snapshot['boundsCm']['max']
    require(max(abs(a-b) for a, b in zip(actual, expected)) < .005, 'Native flame bounds changed')
    t = snapshot['worldTransform']
    require(max(abs(x) for x in t['translation'] + t['rotation'][:3]) < .0001
            and abs(abs(t['rotation'][3])-1) < .0001 and max(abs(x-1) for x in t['scale']) < .0001,
            'Native flame baked transform changed')
    require(snapshot['flags']['visible'] is True and snapshot['flags']['hidden_in_game'] is False
            and snapshot['flags']['render_in_main_pass'] is True and snapshot['actorHidden'] is False,
            'Native flame is hidden')


class Writer(E.Writer):
    def __init__(self, u, namespace):
        super().__init__(u, namespace)
        self.namespace = namespace.rstrip('/') + '/Fireplace/Materials'

    def snapshot(self, material):
        return graph_snapshot(self.u, material)

    def node(self, material, role, cls, **properties):
        node = super().node(material, role, cls, **properties)
        node.set_editor_property('desc', TAG + f'{self.serial:03d}:' + role)
        return node

    def material(self, original, plan):
        u = self.u
        require(isinstance(original, u.Material) and original.get_path_name() == SOURCE
                and original.get_editor_property('blend_mode') == u.BlendMode.BLEND_OPAQUE
                and not original.get_editor_property('use_material_attributes'), 'Unreviewed flame source material')
        before = self.snapshot(original)
        require(len(before['nodes']) == 4 and all(row['class'] in ('MaterialExpressionConstant',
                'MaterialExpressionConstant3Vector') for row in before['nodes']), 'Source flame already animated or changed')
        path = self.namespace + '/M_AnimatedFlame_' + digest({'source': SOURCE, 'recipe': plan})[:16]
        require(not self.assets.does_asset_exist(path), 'Use a fresh fireplace namespace')
        material = self.assets.duplicate_asset(SOURCE, path)
        require(material is not None and self.snapshot(material) == before, 'Flame duplicate changed source graph')
        self.serial = 0
        position = self.node(material, 'retained-world-position', u.MaterialExpressionWorldPosition)
        center = self.node(material, 'actual-primitive-center', u.MaterialExpressionObjectPositionWS)
        bounds = self.node(material, 'actual-primitive-half-extent', u.MaterialExpressionObjectBounds)
        camera = self.node(material, 'native-camera-position', u.MaterialExpressionCameraPositionWS)
        clock = self.node(material, 'native-world-time', u.MaterialExpressionTime,
                          ignore_pause=False, override_period=False, period=0.)
        color = self.custom(material, 'soft-rising-premultiplied-emission', flame_code(plan),
            {'Position': (position, ''), 'BoundsCenter': (center, ''), 'BoundsExtent': (bounds, ''),
             'Camera': (camera, ''), 'Time': (clock, '')}, 3)
        color.set_editor_property('description', TAG + 'soft-rising-premultiplied-emission')
        opacity = self.scalar(material, 'additive-premultiplied-opacity', 1.)
        material.set_editor_property('blend_mode', u.BlendMode.BLEND_ADDITIVE)
        material.set_editor_property('shading_model', u.MaterialShadingModel.MSM_UNLIT)
        self.out(color, 'EMISSIVE_COLOR'); self.out(opacity, 'OPACITY')
        errors = list(self.lib.recompile_material(material))
        require(not errors, 'Flame shader native compile failed: ' + str(errors))
        after = self.snapshot(material)
        entry = {'source': SOURCE, 'before': SOURCE, 'asset': material.get_path_name(), 'recipe': plan,
                 'sourceGraph': before, 'graph': after,
                 'nodeDelta': {'preservedNodes': len(before['nodes']),
                     'addedNodes': sorted({n['name'] for n in after['nodes']} - {n['name'] for n in before['nodes']}),
                     'changedRoots': ['EMISSIVE_COLOR', 'OPACITY'], 'changedFlags': ['blend_mode', 'shading_model']}}
        assert_graph_delta(before, after, entry)
        require(after['flags']['blend_mode'] == I.serial(u.BlendMode.BLEND_ADDITIVE)
                and after['flags']['shading_model'] == I.serial(u.MaterialShadingModel.MSM_UNLIT), 'Flame rendering mode differs')
        self.assets.set_metadata_tag(material, 'BreziGeneratedBy', OWNER)
        self.assets.set_metadata_tag(material, 'BreziVisualUpgradeRecipe', json.dumps(plan, sort_keys=True))
        self.assets.set_metadata_tag(material, 'BreziVisualUpgradeSource', SOURCE)
        require(self.assets.save_loaded_asset(material, only_if_is_dirty=False), 'Flame material save failed')
        require(self.snapshot(original) == before, 'Protected source flame graph changed')
        return material, entry


def apply(u, actors, output, namespace='/Game/Brezi/VisualUpgrade'):
    require(namespace == '/Game/Brezi/VisualUpgrade' or namespace.startswith('/Game/Brezi/VisualUpgrade/'),
            'Fireplace namespace escaped')
    require('..' not in namespace, 'Fireplace namespace traversal')
    scene_path = Path(output) / 'geometry/scene.json'
    scene = json.loads(scene_path.read_text())
    records = selected_scene(scene)
    planned = []
    for actor in I.actor_list(actors):
        for component in actor.get_components_by_class(u.StaticMeshComponent):
            mesh = component.get_editor_property('static_mesh')
            if not mesh or str(u.EditorAssetLibrary.get_metadata_tag(mesh, 'source_object_id')) not in records:
                continue
            require(not isinstance(component, u.InstancedStaticMeshComponent), 'Instanced flame source unsupported')
            snapshot = source_snapshot(u, actor, component)
            preflight(u, snapshot, records[snapshot['sourceId']])
            planned.append((actor, component, snapshot))
    require(len(planned) == 3 and {row[2]['sourceId'] for row in planned} == set(IDS), 'Native flame coverage differs')
    plan = recipe(hashlib.sha256(scene_path.read_bytes()).hexdigest())
    original = u.EditorAssetLibrary.load_asset(SOURCE)
    material, entry = Writer(u, namespace).material(original, plan)
    report = {'schemaVersion': 1, 'owner': OWNER, 'status': 'authored-reload-pending', 'materials': [entry],
              'bindings': [], 'sourceComponents': [], 'renderChanges': [], 'addedActors': [],
              'geometryModified': False, 'collisionModified': False, 'originalMeshMaterialSlotsModified': False,
              'lightsModified': False, 'componentFlagsModified': False, 'mapSaved': False,
              'nativeVisualAccepted': False, 'performanceAccepted': False,
              'limits': ['Retains three source cone silhouettes; appearance is not a volumetric simulation.',
                         'Authored emission requires native Metal visual review; bloom/exposure/lights untouched.']}
    for actor, component, before in planned:
        require(source_snapshot(u, actor, component) == before, 'Flame source changed before binding')
        component.set_material(0, material)
        after = source_snapshot(u, actor, component)
        expected = copy.deepcopy(before); expected['materials'] = [material.get_path_name()]
        require(after == expected, 'Flame binding changed protected geometry, placement or flags')
        report['sourceComponents'].append({'before': before, 'after': after})
        report['bindings'].append({'actor': actor.get_path_name(), 'component': component.get_path_name(),
                                  'slot': 0, 'before': SOURCE, 'after': material.get_path_name(),
                                  'sourceId': before['sourceId']})
    verify(u, actors, report)
    return report


def validate_report(report):
    require(report.get('owner') == OWNER and len(report.get('materials', [])) == 1
            and len(report.get('bindings', [])) == len(report.get('sourceComponents', [])) == 3,
            'Invalid fireplace graph or binding coverage')
    entry = report['materials'][0]
    require(entry['source'] == entry['before'] == SOURCE
            and entry['asset'].startswith('/Game/Brezi/VisualUpgrade/Fireplace/Materials/'), 'Invalid fireplace asset scope')
    require(entry['recipe'] == recipe(entry['recipe']['sourceSceneSha256']), 'Invalid fireplace recipe')
    assert_graph_delta(entry['sourceGraph'], entry['graph'], entry)
    require({row['sourceId'] for row in report['bindings']} == set(IDS), 'Invalid fireplace source ID coverage')
    expected = {row['after']['component']: row for row in report['sourceComponents']}
    require(len(expected) == 3, 'Duplicate fireplace component')
    for binding in report['bindings']:
        require(binding['component'] in expected and binding['slot'] == 0
                and binding['before'] == SOURCE and binding['after'] == entry['asset'], 'Invalid fireplace binding scope')
        before, after = expected[binding['component']]['before'], expected[binding['component']]['after']
        require(before['actor'] == after['actor'] == binding['actor']
                and before['sourceId'] == after['sourceId'] == binding['sourceId']
                and before['materials'] == [SOURCE] and after['materials'] == [entry['asset']], 'Invalid flame identity chain')
        protected = copy.deepcopy(before); protected['materials'] = after['materials']
        require(protected == after, 'Fireplace protected source component changed')
    require(all(report.get(k) is False for k in ('geometryModified', 'collisionModified', 'lightsModified',
                'componentFlagsModified', 'originalMeshMaterialSlotsModified'))
            and report.get('renderChanges') == [] and report.get('addedActors') == [], 'Unreviewed fireplace scene edits')
    return entry


def verify(u, actors, report):
    entry = validate_report(report)
    original, material = (u.EditorAssetLibrary.load_asset(entry[key]) for key in ('source', 'asset'))
    require(original is not None and graph_snapshot(u, original) == entry['sourceGraph'], 'Source flame graph changed')
    require(material is not None and graph_snapshot(u, material) == entry['graph'], 'Owned flame graph changed')
    require(material.get_editor_property('blend_mode') == u.BlendMode.BLEND_ADDITIVE
            and material.get_editor_property('shading_model') == u.MaterialShadingModel.MSM_UNLIT,
            'Saved flame additive/unlit mode differs')
    assets = u.EditorAssetLibrary
    require(str(assets.get_metadata_tag(material, 'BreziGeneratedBy')) == OWNER
            and str(assets.get_metadata_tag(material, 'BreziVisualUpgradeRecipe')) == json.dumps(entry['recipe'], sort_keys=True)
            and str(assets.get_metadata_tag(material, 'BreziVisualUpgradeSource')) == SOURCE, 'Flame ownership metadata differs')
    components = {c.get_path_name(): (a, c) for a in I.actor_list(actors)
                  for c in a.get_components_by_class(u.StaticMeshComponent)}
    for row in report['sourceComponents']:
        expected = row['after']
        require(expected['component'] in components, 'Saved flame component missing')
        actor, component = components[expected['component']]
        require(source_snapshot(u, actor, component) == expected, 'Saved flame geometry, binding or flags differ')
    return {'status': 'fireplace-source-owned-graphs-and-three-bindings-validated',
            'materialCount': 1, 'bindingCount': 3, 'sourceGeometryUnchanged': True,
            'componentFlagsUnchanged': True, 'lightsUnchanged': True}
