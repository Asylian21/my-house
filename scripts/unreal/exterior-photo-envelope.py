"""Retune the installed exterior scan graphs on owned material duplicates."""
import hashlib
import importlib.util
import json
from pathlib import Path


def helper(name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), Path(__file__).with_name(name + '.py'))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


E = helper('visual-upgrade-exterior')
I = helper('visual-upgrade-interior')
P = helper('photoreal-exterior')
require = E.require
PHOTO = 'BreziPhotorealExterior:'
MINERAL = 'BreziRealism:'
MATERIALS = (
    ('/Game/Brezi/VisualUpgrade/Exterior/M_mineral_plaster_', 'plaster'),
    ('/Game/Brezi/VisualUpgrade/Exterior/M_standing_seam_coating_', 'roof'),
    ('/Game/Brezi/VisualUpgrade/Exterior/M_exterior_timber_', 'cladding'),
    ('/Game/Brezi/Photoreal/Exterior/Materials/M_deck_', 'deck'),
)

# Use the board basis, origin and exact pitch already serving the scanned UVs.
# Averaging across unresolved planks avoids a crawling pattern in distant views.
WOOD = P.BASIS + '''
float plank=Q.y/PitchCm;
uint h=asuint((int)floor(plank));
h^=h>>16; h*=0x7feb352du; h^=h>>15; h*=0x846ca68bu; h^=h>>16;
float resolved=1.0-smoothstep(0.26,0.85,fwidth(plank));
float board=(float(h & 65535u)/65535.0-.5)*resolved;
float grey=dot(Source,float3(.2126,.7152,.0722));
float silver=saturate(Exposure*(.90+board*.38));
float3 timber=lerp(Source,grey*float3(1.06,1.025,.965),silver);
return saturate(timber*(.96+board*.34)*float3(1.+.045*board,1.,1.-.08*board));
'''


def seam_grid(scene):
    """Recover native world-space sheet edges from the source seam meshes."""
    grids = []
    for family, axis in [('MAIN_FRONT', 0), ('WING_OUTER', 1)]:
        positions = []
        for row in scene['objects']:
            if row['name'].startswith('Orezaný falc · ' + family + '_SEAM_'):
                box = row['boundsMm']
                center = (box['min'][axis] + box['max'][axis]) / 20.
                positions.append(center if axis == 0 else -center)
        positions.sort()
        require(len(positions) > 10, 'Missing architectural standing seams for ' + family)
        diffs = [b - a for a, b in zip(positions, positions[1:])]
        pitch = round(sum(diffs) / len(diffs), 2)
        require(40 < pitch < 85 and all(abs(d - pitch) < .05 for d in diffs), 'Irregular source roof grid')
        grids.append((round(positions[0], 2), pitch))
    return grids


def roof_code(grids):
    main, wing = grids
    return '''
float3 N=normalize(NormalWS);
bool wing=abs(N.x)>abs(N.y);
float3 crossSheet=wing?float3(0,1,0):float3(1,0,0);
float3 downSheet=normalize(cross(N,crossSheet));
float q=(dot(Position,crossSheet)-(wing?%f:%f))/(wing?%f:%f);
float along=dot(Position,downSheet);
float pan=floor(q);
float s=frac(q);
uint h=asuint((int)pan)^uint(wing?241:41);
h^=h>>16; h*=0x7feb352du; h^=h>>15; h*=0x846ca68bu; h^=h>>16;
float phase=float(h & 65535u)*.00009587526;
float grade=float((h>>16)&65535u)/65535.;
float envelope=sin(3.14159265*s);
float broad=sin(along*.025+phase)+.48*sin(along*.041-phase);
float slope=.043*(.55+.45*grade)*sin(6.2831853*s)*broad;
float longitudinal=.013*envelope*envelope*cos(along*.025+phase);
float3 n=normalize(N-crossSheet*slope-downSheet*longitudinal);
float satin=.38+.036*(grade-.5)+.017*envelope*broad;
return float4(n*FaceSign,clamp(satin,.32,.46));
''' % (wing[0], main[0], wing[1], main[1])


def change_scalar(u, material, role, value):
    node = I.role_node(u, material, role, 'MaterialExpressionConstant')
    node.set_editor_property('r', value)


def author(u, source, kind, namespace, grids):
    short = hashlib.sha256(source.get_path_name().encode()).hexdigest()[:12]
    path = namespace + '/Envelope/M_' + kind + '_' + short
    assets = u.EditorAssetLibrary
    require(not assets.does_asset_exist(path), 'Envelope material already exists: ' + path)
    material = assets.duplicate_asset(source.get_path_name(), path)
    require(material, 'Missing envelope material duplicate')
    writer = E.Writer(u, namespace)

    if kind == 'plaster':
        # Current finish suppresses the scanned chroma and structure to 1.2%.
        # Keep a chalk-white matrix and fine normalling for a newly rendered house.
        change_scalar(u, material, MINERAL+'finish-contrast', .115)
        change_scalar(u, material, MINERAL+'normal-strength', .16)
        change_scalar(u, material, MINERAL+'roughness-amplitude', .22)
        tint = I.role_node(u, material, MINERAL+'finish-palette', 'MaterialExpressionConstant3Vector')
        tint.set_editor_property('constant', u.LinearColor(.725, .713, .687, 1.))
    elif kind == 'roof':
        coating = I.role_node(u, material, PHOTO+'satin-coating', 'MaterialExpressionCustom')
        coating.set_editor_property('code', roof_code(grids))
    else:
        # Preserve all four texture maps, their registered bands and original board joints.
        # Only outdoor horizontal boards use the stronger sun-bleached tone.
        change_scalar(u, material, PHOTO+'scalar-7', .77)
        change_scalar(u, material, PHOTO+'scalar-8', .44)
        role_inputs = {'Position': 'position', 'NormalWS': 'vertex-normal', 'Grain': 'vector-1',
                       'AnchorCm': 'vector-2', 'PitchCm': 'scalar-3'}
        inputs = {pin: (I.role_node(u, material, PHOTO+role), '') for pin, role in role_inputs.items()}
        inputs['Source'] = writer.input(material, 'BASE_COLOR')
        exposure = .45 if kind == 'deck' else .21
        inputs['Exposure'] = (writer.scalar(material, 'wood-exposure', exposure), '')
        wood = writer.custom(material, 'individual-sawn-boards', WOOD, inputs, 3)
        writer.out(wood, 'BASE_COLOR')

    errors = list(u.MaterialEditingLibrary.recompile_material(material))
    require(not errors, 'Envelope shader compilation error: ' + str(errors))
    require(assets.save_loaded_asset(material, only_if_is_dirty=False), 'Could not save ' + path)
    return material


def apply(u, actors, output, namespace):
    scene = json.loads((Path(output)/'geometry/scene.json').read_text())
    require(scene['activeDesign'] == {'variant':'C','heatingLayout':'B','livingLayout':'B'}, 'Unexpected house design')
    grids = seam_grid(scene)
    cache, bindings, counts = {}, [], {}
    for actor in E.actor_list(actors):
        if actor.actor_has_tag('BreziWalkSupportProxy'):
            continue
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if not c.is_visible() or c.get_editor_property('hidden_in_game') or not c.get_editor_property('render_in_main_pass'):
                continue
            for slot in range(c.get_num_materials()):
                source = c.get_material(slot)
                if not source:
                    continue
                before = source.get_path_name()
                kind = next((name for prefix, name in MATERIALS if before.startswith(prefix)), None)
                if kind is None:
                    continue
                if before not in cache:
                    cache[before] = author(u, source, kind, namespace, grids)
                c.set_material(slot, cache[before])
                counts[kind] = counts.get(kind, 0) + 1
                bindings.append(dict(actor=actor.get_path_name(), component=c.get_path_name(), slot=slot,
                                     before=before, after=cache[before].get_path_name(), kind=kind))
    require(counts.get('roof') == 4 and all(counts.get(k, 0) > 0 for k in ('plaster','deck','cladding')),
            'Installed exterior finish selection incomplete: ' + str(counts))
    return dict(bindings=bindings, finishCounts=counts, roofSeamGridsCm=grids, materialCount=len(cache))


def verify(u, actors, report):
    components = {c.get_path_name(): c for a in E.actor_list(actors) for c in a.get_components_by_class(u.StaticMeshComponent)}
    for row in report['bindings']:
        material = components[row['component']].get_material(row['slot'])
        require(material and material.get_path_name() == row['after'], 'Envelope binding failed to persist')
    return dict(verifiedBindings=len(report['bindings']))
