"""Garden fescue and ryegrass with ochre-green cut surfaces and shaded leaf collars."""
from importlib import util
from pathlib import Path


def module(name):
    spec = util.spec_from_file_location(name.replace('-', '_'), Path(__file__).with_name(name + '.py'))
    result = util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


donor = module('garden-natural-grass')
wear = module('garden-natural-wear-r2')
OWNER = 'scripts/unreal/garden-natural-grass-r2.py'
NATIVE = 'garden-natural-grass-native-r2'

# The Interchange GLTF mesh factory copies TEXCOORD_1 verbatim. In these ribbons
# V=0 is the sheath buried in the turf, and V=.93–1 is the highest station.
PIGMENT = """
float t=saturate(Leaf.y), age=frac(Leaf.x);
float tuft=saturate(Tuft);
float blade=saturate((age-.08)/.82);
float soilPatch=.5+.23*sin(dot(P.xy,float2(.0093,.0131))+.9*sin(P.y*.021))
                 +.17*sin(dot(P.xy,float2(-.026,.017))+.5)+.09*sin(P.x*.054-P.y*.037);
float vigor=smoothstep(.18,.82,.52*blade+.27*tuft+.21*soilPatch);
float3 sheath=lerp(float3(.018,.034,.0040),float3(.034,.058,.0090),vigor);
float3 lamina=lerp(float3(.028,.061,.0052),float3(.063,.109,.0190),vigor);
float3 foliage=lerp(sheath,lamina,smoothstep(.15,.82,t));
float distal=smoothstep(.51,.98,t);
float older=smoothstep(.64,.96,blade)*(.54+.46*tuft);
foliage=lerp(foliage,float3(.108,.123,.021),distal*(.12+.63*older));
float grain=dot(Photo,float3(.21,.71,.08));
foliage*=clamp(.85+.62*grain,.85,1.16);
foliage*=lerp(.82,1.15,soilPatch);
foliage=lerp(foliage,float3(.055,.065,.011),Wear*(.14+.15*t));
if(Leaf.x>=2.) {
    foliage=lerp(float3(.025,.053,.008),float3(.054,.091,.016),smoothstep(.06,.85,t))
          *(1.+.12*(1.-smoothstep(.04,.17,abs(t-.60))));
}
return foliage;"""

NORMAL = """
float t=saturate(Leaf.y), age=frac(Leaf.x);
float bending=.80+.48*age+.31*(1.-smoothstep(.24,.89,t));
float z=max(.23,abs(N.z));
return normalize(float3(N.xy*(2.08*bending),z*.94));"""

HEIGHT = """
float d=clamp(P.z+6.5,0.,8.);
float growth=.067*sin(P.x*.036+P.y*.021)+.04*sin(P.y*.088-P.x*.056);
return float3(0.,0.,(growth-.48*Wear)*d);"""


def roles(u, material):
    return {str(node.get_editor_property('desc')).rsplit(':', 1)[-1]: node
            for node in u.MaterialEditingLibrary.get_material_expressions(material)}


def material(u, namespace):
    # Build this pass's own private material with the established coverage and
    # geometry inputs, then calibrate the crease shading and the grass pigments.
    m = donor.material(u, namespace)
    graph = donor.mod('visual-upgrade-exterior').Writer(u, namespace)
    nodes = roles(u, m)
    m.modify(True)
    leaf = nodes['tiller-pigment-and-height']
    normal = nodes['canopy-oriented-lighting']
    pin = u.CustomInput()
    pin.set_editor_property('input_name', 'Leaf')
    normal.set_editor_property('inputs', [*normal.get_editor_property('inputs'), pin])
    donor.require(u.MaterialEditingLibrary.connect_material_expressions(nodes['smooth-fold-normal'], '', normal, 'N') and
                  u.MaterialEditingLibrary.connect_material_expressions(leaf, '', normal, 'Leaf'),
                  'Cannot bind per-leaf normal rotation')
    x, y = wear.FRAME.CENTER_CM[:2]
    bounds = f'if(any(abs(P.xy-float2({x:.8f},{y:.8f}))>float2(560.,560.))) return 0.;\n'
    coverage = nodes['trampled-and-hedge-roots'].get_editor_property('code')
    donor.require('.77*Wear' in coverage, 'Expected the existing hedge/entrance coverage graph')
    for role, code in {
        'fresh-rye-and-fescue': PIGMENT,
        'canopy-oriented-lighting': NORMAL,
        'pressed-leaf-height': HEIGHT,
        'foot-traffic-wear': bounds+wear.code(),
        'trampled-and-hedge-roots': coverage.replace('.77*Wear', '.39*Wear'),
        'thin-leaf-transmission': 'return Color*float3(.21,.32,.08);',
    }.items():
        nodes[role].set_editor_property('code', code)
    nodes['cuticle-roughness'].set_editor_property('r', .875)
    nodes['restrained-wax-reflection'].set_editor_property('r', .10)
    collar = graph.custom(m, 'light-inside-sward',
                         'return lerp(.49,1.,smoothstep(.10,.73,Leaf.y));', {'Leaf': (leaf,'')}, 1)
    graph.out(collar, 'AMBIENT_OCCLUSION')
    donor.require(not u.MaterialEditingLibrary.recompile_material(m), 'Cannot compile calibrated turf')
    u.EditorAssetLibrary.set_metadata_tag(m, 'BreziGeneratedBy', OWNER)
    donor.require(u.EditorAssetLibrary.save_loaded_asset(m, False), 'Cannot save calibrated turf')
    return m


def stations(u, masters):
    """Check the imported UV convention against actual heights on every LOD of one tuft."""
    master = masters['SM_lawn_photo_0_0_LOD0']
    mesh = u.EditorAssetLibrary.load_asset(master['mesh'])
    evidence = []
    for lod in range(3):
        desc = mesh.get_static_mesh_description(lod)
        zs = ([], [])
        for i in range(mesh.get_num_triangles(lod)):
            for corner in range(3):
                vi = desc.get_triangle_vertex_instance(u.TriangleID(id_value=i), corner)
                uv = desc.get_vertex_instance_uv(vi, 1)
                if uv.y < .10 or uv.y > .90:
                    vertex = desc.get_vertex_instance_vertex(vi)
                    zs[int(uv.y > .90)].append(desc.get_vertex_position(vertex).z)
        roots, tips = (sum(group)/len(group) for group in zs)
        donor.require(abs(roots)<.16 and tips>roots+1.4, f'Blade pigment UV1 heights reversed in LOD {lod}')
        evidence.append({'lod': lod, 'meanRootCm': roots, 'meanTipCm': tips})
    return evidence


def apply(u, actors, output, namespace):
    folder, rows, sets = donor.prepare(output)
    m = material(u, namespace)
    report = module(NATIVE).apply(u, actors, namespace, folder, rows, sets, m)
    report.update(sourceSha256=donor.SOURCE_SHA, bladePhotograph=donor.PHOTO, stations=stations(u,report['masters']),
                  biologicalDetail='Ryegrass and fescue with shaded collars, folded laminae, ochre mown tips and sparse clover.')
    return report


def verify(u, actors, report):
    proven = module(NATIVE).verify(u, actors, report)
    m = u.EditorAssetLibrary.load_asset(report['material'])
    nodes = roles(u, m)
    donor.require(nodes['fresh-rye-and-fescue'].get_editor_property('code')==PIGMENT and
                  nodes['canopy-oriented-lighting'].get_editor_property('code')==NORMAL and
                  u.MaterialEditingLibrary.get_material_property_input_node(m, u.MaterialProperty.MP_AMBIENT_OCCLUSION)
                  ==nodes['light-inside-sward'], 'Saved leaf lighting or collar gradient differs')
    evidence = stations(u,report['masters'])
    donor.require(report['stations']==evidence, 'Saved foliage UV1 heights differ')
    return dict(**proven, verifiedRootTipStations=evidence)
