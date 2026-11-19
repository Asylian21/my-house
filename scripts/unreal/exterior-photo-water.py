"""Pool surface, glaze and porcelain edging of the installed C/B/B courtyard."""
import hashlib
import importlib.util
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def module(relative_name):
    path = HERE / relative_name
    spec = importlib.util.spec_from_file_location(path.stem.replace('-', '_'), path)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


water = module('visual-effects-water.py')
coping = module('pool-coping/graph.py')
texture_writer = module('tv-oak/tv_oak.py')
require = water.require
OWNER = 'scripts/unreal/exterior-photo-water.py'
EFFECTS = '/Game/Brezi/VisualUpgrade/EffectsR9/Water/'
FAMILIES = {
    'water': 'M_PoolRipplesCaustics_4a126df11993702a',
    'floor_and_steps': 'M_Submerged_real_pool_tile_4a126df11993702a',
    'walls': 'M_Submerged_real_pool_basin_4a126df11993702a',
}
SOURCE = {key: EFFECTS + name + '.' + name for key, name in FAMILIES.items()}
SOURCE['coping'] = '/Game/Brezi/ModelRefresh/Materials/M_MAT_0112.M_MAT_0112'

# Longer gravity waves survive the lower grazing-angle sampling rate from the
# terrace. At full envelope these add 1.2–2.2 mm individual crest amplitudes.
# Existing short ripples remain the source of fine highlights and basin caustics.
SWELLS = ((.83, .018, .31, .17), (.47, .022, 1.34, .67), (.32, .025, -.52, .39))


def surface_code():
    lines = ['float2 p=Position.xy*.01;',
             'float2 slope=SourceNormal.xy/max(SourceNormal.z,.01);',
             'float packet=.76+.24*cos(dot(p,float2(1.32,-.84))-Time*.47);']
    for index, (length, slope, angle, phase) in enumerate(SWELLS):
        axis = f'float2({math.cos(angle):.9f},{math.sin(angle):.9f})'
        lines += [f'float q{index}=dot(p,{axis})/{length};',
                  f'float fade{index}=1.-smoothstep(.18,.50,fwidth(q{index}));',
                  f'slope-=packet*{axis}*{slope}*fade{index}*cos(6.2831853*'
                  f'(q{index}-Time*{water.frequency(length):.9f}+{phase}));']
    return '\n'.join(lines + ['return normalize(float3(slope,1.));'])


# Integrate the narrow periodic grout line across the pixel footprint. This
# avoids a checkerboard at terrace distance. Coordinates and breaks are shared
# by the basin floor, steps and walls, independent of their inherited UV charts.
TILE_CODE = """float3 p=(Position-float3(-346.,-530.,-141.2))/15.;
float3 a=abs(GeometricNormal);
float2 uv=(a.z>=a.x && a.z>=a.y) ? p.xy : ((a.x>=a.y) ? p.yz : p.xz);
float2 cell=floor(uv), pixel=max(fwidth(uv),.0001);
const float joint=.016; // 2.4 mm across a 150 mm tile
float2 lo=uv+.5*joint-.5*pixel, hi=uv+.5*joint+.5*pixel;
float2 lowIntegral=floor(lo)*joint+min(frac(lo),joint);
float2 highIntegral=floor(hi)*joint+min(frac(hi),joint);
float2 seam=saturate((highIntegral-lowIntegral)/pixel);
float body=(1.-seam.x)*(1.-seam.y);
float glaze=frac(52.9829189*frac(dot(cell,float2(.06711056,.00583715))))-.5;
glaze*=1.-smoothstep(.10,.55,max(pixel.x,pixel.y));
float3 tileColor=float3(.79,.87,.85)*(1.+.065*glaze);
return SourceColor*lerp(float3(.52,.56,.54),tileColor,body);"""


def coping_contract(namespace):
    recipe_file = HERE / 'pool-coping/inputs.json'
    reference = json.loads(recipe_file.read_text())
    for spec in reference['maps'].values():
        require(hashlib.sha256((ROOT / spec['path']).read_bytes()).hexdigest() == spec['sha256'],
                'Pool coping texture changed: ' + spec['path'])
    prefix = namespace + '/Pool/Porcelain'
    return {'reference': reference, 'candidate': {'maps': reference['maps']}, 'prefix': prefix,
            'recipeSha256': hashlib.sha256(recipe_file.read_bytes()).hexdigest(),
            'materialPath': prefix + '/Materials/M_PoolCoping.M_PoolCoping'}


def family_ids(scene):
    surface = water.selected_scene(scene)['id']
    families = {surface: 'water'}
    for identity, (_, family) in water.selected_basin(scene).items():
        families[identity] = 'walls' if family == 'real-pool-basin' else 'floor_and_steps'
    rim = [row for row in scene['objects'] if row['group'] == 'Pool' and row['enabled'] and
           row['metadata'].get('entityId') == 'POOL-COURTYARD-6X27' and
           'porcelánová platňa lemu ' in row['name']]
    require(len(rim) == 28 and all([scene['materials'][k]['name'] for k in row['materialSlots']] ==
            ['real-stone'] for row in rim), 'Courtyard porcelain coping layout changed')
    families.update({row['id']: 'coping' for row in rim})
    return families


def pool_material(u, writer, source, kind, namespace):
    path = namespace + '/Pool/M_' + kind
    assets, lib = u.EditorAssetLibrary, u.MaterialEditingLibrary
    require(not assets.does_asset_exist(path), 'Expected a fresh pool material path: ' + path)
    mat = assets.duplicate_asset(source, path)
    require(mat is not None, 'Could not duplicate installed pool surface: ' + source)
    position = writer.node(mat, 'world-centimetres', u.MaterialExpressionWorldPosition)
    if kind == 'water':
        require(mat.get_editor_property('shading_model') == u.MaterialShadingModel.MSM_SINGLE_LAYER_WATER
                and not mat.get_editor_property('tangent_space_normal'), 'Unexpected pool shading model')
        time = writer.node(mat, 'world-time', u.MaterialExpressionTime)
        normal = writer.custom(mat, 'sheltered-gravity-wave-packets', surface_code(),
                               {'SourceNormal': writer.input(mat, 'NORMAL'), 'Position': (position, ''),
                                'Time': (time, '')}, 3)
        writer.out(normal, 'NORMAL')
        scatter = [n for n in lib.get_material_expressions(mat) if isinstance(n, u.MaterialExpressionVectorParameter)
                   and str(n.get_editor_property('parameter_name')) == 'ScatteringPerMetre']
        require(len(scatter) == 1, 'Pool scattering parameter missing')
        # A slightly greater in-scattering makes the water body legible at
        # shallow viewing angles. Coefficients are per metre before conversion.
        scatter[0].set_editor_property('default_value', u.LinearColor(.007, .016, .019, 1.))
    else:
        geometric = writer.node(mat, 'face-normal', u.MaterialExpressionVertexNormalWS)
        color = writer.custom(mat, 'pale-glazed-ceramic-joints', TILE_CODE,
                              {'SourceColor': writer.input(mat, 'BASE_COLOR'),
                               'Position': (position, ''), 'GeometricNormal': (geometric, '')}, 3)
        writer.out(color, 'BASE_COLOR')
    errors = list(lib.recompile_material(mat))
    require(not errors, 'Pool material compile errors: ' + str(errors))
    assets.set_metadata_tag(mat, 'BreziGeneratedBy', OWNER)
    require(assets.save_loaded_asset(mat), 'Could not save pool material: ' + path)
    return mat


def apply(u, actors, output, namespace):
    families = family_ids(json.loads((Path(output) / 'geometry/scene.json').read_text()))
    selected = []
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            mesh = c.get_editor_property('static_mesh')
            if not mesh or mesh.get_name() not in families:
                continue
            kind = families[mesh.get_name()]
            require(str(u.EditorAssetLibrary.get_metadata_tag(mesh, 'source_object_id')) == mesh.get_name()
                    and c.get_num_materials() == 1 and c.get_material(0).get_path_name() == SOURCE[kind],
                    'Unreviewed pool binding: ' + mesh.get_name())
            selected.append((actor, c, mesh.get_name(), kind))
    require(len(selected) == len(families) == len(set(row[2] for row in selected)), 'Pool component selection changed')

    contract = coping_contract(namespace)
    coping_path, _ = coping.create_material(u, contract, texture_writer)
    materials = {'coping': u.EditorAssetLibrary.load_asset(coping_path)}
    writer = water.E.Writer(u, namespace)
    for kind in FAMILIES:
        materials[kind] = pool_material(u, writer, SOURCE[kind], kind, namespace)
    bindings = []
    for actor, component, identity, kind in selected:
        actor.modify()
        component.modify()
        component.set_material(0, materials[kind])
        bindings.append({'actor': actor.get_path_name(), 'component': component.get_path_name(),
                         'slot': 0, 'sourceId': identity, 'kind': kind, 'before': SOURCE[kind],
                         'after': materials[kind].get_path_name()})
    return {'owner': OWNER, 'namespace': namespace, 'bindings': bindings,
            'materials': {k: v.get_path_name() for k, v in materials.items()}, 'addedActors': [],
            'waterIor': 1.333, 'waterScatteringPerMetre': [.007, .016, .019],
            'copingSource': contract['reference']['source'], 'tilePitchCm': 15.,
            'copingSlabs': 28, 'underwaterSurfaces': 9}


def verify(u, actors, report):
    assets, lib = u.EditorAssetLibrary, u.MaterialEditingLibrary
    contract = coping_contract(report['namespace'])
    coping.material_proof(u, assets.load_asset(report['materials']['coping']), contract, texture_writer)
    for kind in FAMILIES:
        mat = assets.load_asset(report['materials'][kind])
        prop = u.MaterialProperty.MP_NORMAL if kind == 'water' else u.MaterialProperty.MP_BASE_COLOR
        node = lib.get_material_property_input_node(mat, prop)
        require(node and node.get_editor_property('code') == (surface_code() if kind == 'water' else TILE_CODE)
                and str(assets.get_metadata_tag(mat, 'BreziGeneratedBy')) == OWNER,
                'Saved pool material readback differs: ' + kind)
    paths = {row['actor']: row for row in report['bindings']}
    checked = set()
    for actor in actors.get_all_level_actors():
        row = paths.get(actor.get_path_name())
        if row:
            components = [c for c in actor.get_components_by_class(u.StaticMeshComponent)
                          if c.get_path_name() == row['component']]
            require(len(components) == 1 and components[0].get_material(0).get_path_name() == row['after'],
                    'Saved pool binding differs: ' + row['sourceId'])
            checked.add(row['sourceId'])
    require(len(checked) == len(report['bindings']) == 38, 'Expected 38 saved pool bindings')
