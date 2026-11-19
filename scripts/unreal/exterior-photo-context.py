"""Exterior joinery and finishes on the three detailed neighborhood houses.

Window apertures, facade frames and door positions come from the existing
authored neighborhood geometry in Unreal centimetres. Fixtures are render-only.
"""
from collections import defaultdict
import importlib.util
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WINDOW_GEOMETRY = ROOT / 'output/unreal/exterior-neighbor-finish-20261001-r18-study/neighbor-finish-geometry.json'
NEIGHBOR = '/Game/Brezi/NeighborFinish20261001R18/Materials/'
CLAY = '/Game/Brezi/ClayRoofPhoto20261002R45/Materials/M_clay_roof_photo_r45'
R18 = 'BreziNeighborR18:'
TAG = 'BreziExteriorPhotoNeighborhoodJoinery'
IDS = ('BU_572063', 'BU_3800911', 'BU_3852341')
MATERIALS = {
    'metal': NEIGHBOR + 'M_neighbor_frame_paint',
    'joinery': NEIGHBOR + 'M_neighbor_frame_paint',
    'blind': NEIGHBOR + 'M_neighbor_frame_paint',
    'concrete': '/Game/Brezi/Rural20260923/Materials/M_Rural_curb_463db4234ff2',
    'timber': '/Game/Brezi/VisualUpgrade/Exterior/M_exterior_timber_ed77c994120c5ec5',
}
PLINTH = """
float h=Position.z-Ground;
float band=1.0-smoothstep(32.0,32.4,h);
float grey=dot(Source,float3(.2126,.7152,.0722));
float damp=(1.0-smoothstep(0.,15.,h))*.09;
return lerp(Source,lerp(Source,grey*float3(.99,.98,.94),.55)*.48,band)*(1.0-damp);
"""
CURTAIN = """
float3 N=normalize(NormalWS);
float along=dot(Position.xy,float2(-N.y,N.x));
float phase=along*.92+.14*sin(Position.z*.017+along*.11);
float fade=1.-smoothstep(.8,3.0,fwidth(phase));
float daylight=.68+fade*(.15*cos(phase)+.055*cos(2.*phase-.4));
return Source*daylight;
"""
ROOF = """
float y=dot(Source,float3(.25,.62,.13));
float3 fired=lerp(y.xxx,Source,.71);
return saturate((fired*.78+float3(.030,.018,.013))*.90);
"""

# The low-resolution village massing has planar XY UVs on every triangle.
# Recover the eave and up-slope directions for each roof facet so the three
# maps use the same physical course spacing as the existing detailed tiles.
TILE_BASIS = """
float3 N=normalize(Face);
float2 eave=float2(-N.y,N.x);
float3 U=dot(eave,eave)>.000025?float3(normalize(eave),0):float3(1,0,0);
float3 V=normalize(cross(N,U));
"""


def secondary_roof(label, material):
    m = re.fullmatch(r'EX_village_(m?\d+)_(m?\d+)_(roof|darkroof)', label)
    if not m or material != '/Game/Brezi/Exterior20260926/Materials/M_context_village_'+m[3]:
        return None
    x, y = [int(i.replace('m','-')) * 10000 for i in (m[1],m[2])]
    dx = max(x-5900, 5900-(x+10000), 0.)
    dy = max(y-24700, 24700-(y+10000), 0.)
    return ('secondary_clay' if m[3]=='roof' else 'secondary_slate') if math.hypot(dx,dy)<18000. else None


def secondary_material(u, kind, namespace, writer):
    assets, lib = u.EditorAssetLibrary, u.MaterialEditingLibrary
    path = namespace+'/Neighborhood/M_'+kind
    require(not assets.does_asset_exist(path), 'Secondary roof namespace is already populated')
    m = assets.duplicate_asset(CLAY, path)
    require(m, 'Missing photographic roof source')
    nodes = {str(n.get_editor_property('desc')):n for n in lib.get_material_expressions(m)}
    face = writer.node(m, 'roof-face', u.MaterialExpressionVertexNormalWS)
    pos = writer.node(m, 'roof-position', u.MaterialExpressionWorldPosition)
    uv = writer.custom(m, 'tile-projection', TILE_BASIS + """
float3 p=Position-float3(5900,24700,0);
return float2(dot(p,U),-dot(p,V))*.0025;
""", {'Face':(face,''),'Position':(pos,'')}, 2)
    for key in ('diffuse','normalGL','roughness'):
        sample = nodes['BreziClayRoofPhotoR45:'+key]
        require(lib.connect_material_expressions(uv,'',sample,'UVs'), 'Cannot bind '+key+' roof projection')
    # The original scanned tangent normal already undoes the reflected V
    # coordinate. Transform using our slope frame, independent of planar UV0
    # and its unrelated mesh tangents. The coating remains a dry dielectric.
    normal = writer.custom(m, 'tile-world-normal', TILE_BASIS + """
return normalize(N*max(.20,Tile.z)+.58*(U*Tile.x+V*Tile.y));
""", {'Face':(face,''),'Tile':writer.input(m,'NORMAL')}, 3)
    m.set_editor_property('tangent_space_normal',False)
    writer.out(normal,'NORMAL')
    color_code = ROOF if kind=='secondary_clay' else """
float y=dot(Source,float3(.25,.62,.13));
return float3(.028,.032,.034)*(.63+2.9*y);
"""
    color = writer.custom(m, 'tile-finish', color_code, {'Source':writer.input(m,'BASE_COLOR')}, 3)
    writer.out(color,'BASE_COLOR')
    require(not lib.recompile_material(m) and assets.save_loaded_asset(m,False),'Cannot save '+path)
    return m


def load(name):
    path = Path(__file__).with_name(name + '.py')
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def require(condition, message):
    if not condition:
        raise ValueError(message)


def role(u, m, name):
    nodes = u.MaterialEditingLibrary.get_material_expressions(m)
    return next(n for n in nodes if str(n.get_editor_property('desc')) == R18 + name)


def new_material(u, source, kind, namespace, writer):
    lib = u.EditorAssetLibrary
    path = namespace + '/Neighborhood/M_' + kind
    require(not lib.does_asset_exist(path), 'Expected a fresh neighborhood asset ' + path)
    m = lib.duplicate_asset(source.get_path_name(), path)
    require(m, 'Failed to duplicate ' + path)

    def scalar(n, v):
        role(u, m, n).set_editor_property('r', v)

    def rgb(n, color):
        role(u, m, n).set_editor_property('constant', u.LinearColor(*color, 1.))

    def mod(code, extras):
        inputs = {'Source': writer.input(m, 'BASE_COLOR'), **extras}
        writer.out(writer.custom(m, kind, code, inputs, 3), 'BASE_COLOR')

    if kind.startswith('stucco_'):
        scalar('photographic-contrast', .36)
        scalar('normal-strength', .30)
        scalar('roughness-map-amplitude', .21)
        mod(PLINTH, {'Position': (role(u, m, 'source-ground-aging-position'), ''),
                     'Ground': (role(u, m, 'source-sampled-ground-z'), '')})
    elif kind == 'clay':
        mod(ROOF, {})
    elif kind == 'curtain':
        mod(CURTAIN, {'Position': (writer.node(m, 'drape-position', u.MaterialExpressionWorldPosition), ''),
                      'NormalWS': (writer.node(m, 'drape-normal', u.MaterialExpressionVertexNormalWS), '')})
    elif kind == 'glass':
        # A single surface represents two parallel panes. Nearly zero net
        # refraction avoids displacing the whole recess as one thick prism.
        scalar('proposed-glass-ior', 1.005)
        scalar('roughness-base', .065)
        scalar('proposed-thin-glass-opacity', .065)
        scalar('surface-specular', .50)
        rgb('authored-color', (.48, .59, .64))
    elif kind == 'backing':
        rgb('authored-color', (.015, .019, .021))
    elif kind == 'blind':
        rgb('authored-color', (.27, .28, .26))
        scalar('roughness-base', .49)
    elif kind == 'joinery':
        rgb('authored-color', (.17, .158, .127))
        scalar('roughness-base', .56)
    if kind in MATERIALS:
        usage = next(getattr(u.MaterialUsage, n) for n in dir(u.MaterialUsage)
                     if n.replace('_','').upper()=='MATUSAGEINSTANCEDSTATICMESHES')
        u.MaterialEditingLibrary.set_base_material_usage(m, usage, True)
        require(u.MaterialEditingLibrary.has_material_usage(m, usage), 'Missing instanced fixture shader '+kind)
    errors = u.MaterialEditingLibrary.recompile_material(m)
    require(not errors, 'Neighborhood shader errors: ' + str(errors))
    require(lib.save_loaded_asset(m, False), 'Could not save ' + path)
    return m


def joinery_plan(windows):
    """Derive facade furniture from each source window in its local frame."""
    groups, edges = defaultdict(list), defaultdict(lambda: defaultdict(list))

    def box(row, family, along, depth, z, width, reach, height, tilt=0.):
        p, t, n = row['originCm'], row['tangent'], row['outward']
        xyz = [p[k]+t[k]*along+n[k]*depth for k in (0,1)] + [z]
        groups[family].append([xyz, math.degrees(math.atan2(t[1], t[0])), tilt, [width, reach, height]])

    for w in windows:
        ordinal, identity = w['sourceWindowIndex'], w['buildingSourceId']
        l, r, top, bottom = (w[k] for k in ('leftCm','rightCm','topCm','bottomCm'))
        center = (l+r)/2
        edges[identity][tuple(w['originCm'])].append((center, w))
        # Aluminum drip edge meets the source's recessed sash and the raised sill.
        box(w, 'metal', center, 13.8, bottom-.75, r-l+20., 1.7, 1.5)
        # A selection of occupied rooms have partially lowered external blinds.
        # Each blade sits behind the facade plane; top and guide rails remain
        # attached to the jambs. Others keep an unobstructed recessed glazing.
        count = (0, 6, 0, 14, 4, 0, 0, 9)[ordinal % 8]
        if count:
            box(w, 'blind', center, -4., top-3.8, r-l-1.8, 8., 7.4)
            for side in (l+1.4, r-1.4):
                box(w, 'metal', side, -4.8, (top+bottom)*.5, 1.7, 2.4, top-bottom-1.)
            for blade in range(count):
                box(w, 'blind', center, -5.1, top-10.-blade*5.8, r-l-5., 6.4, .48, 27.)
        elif ordinal % 3 == 0:
            box(w, 'joinery', center, -13.7, top-34., r-l-8.5, 2., 2.8)

    for identity, runs in edges.items():
        # The original entrance is on the longest facade. Initial and final
        # bay centers are symmetric about the wall midpoint, recovering length.
        _, row = max(((min(v)[0]+max(v)[0], v[0][1]) for v in runs.values()),
                     key=lambda item: item[0])
        floor = row['bottomCm']-90.
        center = 77.5
        # Visible door furniture replaces the featureless plane, retaining its
        # 85 cm width and original position beside the existing wall opening.
        box(row, 'timber', center, 8.8, floor+110., 84., 1.4, 207.)
        box(row, 'metal', 44., 10.2, floor+111., 5.4, 1.2, 18.)
        box(row, 'metal', 45., 14., floor+114., 3.4, 6.4, 3.4)
        box(row, 'metal', 51.2, 17., floor+114., 14.6, 2.5, 2.3)
        box(row, 'concrete', center, 32., floor+2., 115., 64., 6.8)
        for edge in (29., 126.):
            box(row, 'metal', edge, 17., floor+223., 3., 30., 4.5)
        # A slim standing-seam metal hood, with a folded drip flashing.
        box(row, 'metal', center, 35., floor+226.8, 129., 70., 3.)
        box(row, 'metal', center, 69.5, floor+224.9, 129., 1.6, 4.)
    return dict(groups)


def make_joinery(u, actors, groups, namespace, writer):
    lib = u.EditorAssetLibrary
    cube = lib.load_asset('/Engine/BasicShapes/Cube')
    patch = u.load_class(None, '/Script/BreziTwin.BreziVegetationPatch')
    require(cube and patch, 'Missing instancing primitives')
    out = {}
    for family, rows in groups.items():
        material = lib.load_asset(MATERIALS[family])
        require(material, 'Missing installed detail material ' + family)
        # A native HISM draw needs a matching cooked shader permutation.
        # A wall-cladding Material created solely for static architectural
        # surfaces can appear as the engine's checkerboard on an instanced door.
        material = new_material(u, material, family, namespace, writer)
        actor = actors.spawn_actor_from_class(patch, u.Vector(), u.Rotator())
        actor.set_actor_label('Neighborhood | ' + family)
        actor.set_editor_property('tags', ['BreziGenerated', 'BreziVisualUpgrade20261008', TAG])
        c = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation', False)
        c.set_editor_property('generate_overlap_events', False)
        c.set_editor_property('affect_distance_field_lighting', False)
        c.set_component_tick_enabled(False)
        require(c.set_static_mesh(cube), 'Unable to assign joinery mesh')
        c.set_material(0, material)
        c.set_cull_distances(9500, 12500)
        transforms = []
        for p, yaw, roll, size in rows:
            t = u.Transform()
            t.set_editor_property('translation', u.Vector(*p))
            t.set_editor_property('rotation', u.Rotator(roll=roll, pitch=0., yaw=yaw).quaternion())
            t.set_editor_property('scale3d', u.Vector(*[d/100. for d in size]))
            transforms.append(t)
        require(len(c.add_instances(transforms, True, False, False)) == len(rows), 'Lost joinery instances')
        actor.synchronize_instance_bounds()
        out[family] = dict(actor=actor.get_path_name(), count=len(rows), material=material.get_path_name())
    return out


def classify(label, source):
    if 'neighbor_r18_' not in label:
        return None
    if source.startswith(CLAY+'.'):
        return 'clay'
    name = source.rsplit('/', 1)[-1].split('.')[0]
    if '_window_sill_' in label:
        return None
    if name.startswith('M_neighbor_plaster_') and name.removeprefix('M_neighbor_plaster_') in IDS:
        return 'stucco_' + name.removeprefix('M_neighbor_plaster_')
    return {'M_neighbor_window_dielectric':'glass', 'M_neighbor_curtain':'curtain',
            'M_neighbor_interior_shadow':'backing'}.get(name)


def apply(u, actors, output, namespace):
    exterior = load('visual-upgrade-exterior')
    writer = exterior.Writer(u, namespace)
    windows = json.loads(WINDOW_GEOMETRY.read_text())['windows']
    require(len(windows) == 35 and not any(a.actor_has_tag(TAG) for a in exterior.actor_list(actors)),
            'Unexpected neighborhood window source or previously applied joinery')
    materials, bindings, shifted = {}, [], []
    for actor in exterior.actor_list(actors):
        label = actor.get_actor_label()
        if ('neighbor_r18_' not in label and not label.startswith('EX_village_')) or actor.get_editor_property('hidden'):
            continue
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if not c.is_visible() or c.get_editor_property('hidden_in_game'):
                continue
            if '_window_sill_neighbor_plaster_' in label:
                p = actor.get_actor_location()
                require(abs(p.z)<.001, 'Window sill position differs from installed donor')
                actor.set_actor_location(u.Vector(p.x, p.y, p.z+8.), False, True)
                shifted.append(actor.get_path_name())
            for slot in range(c.get_num_materials()):
                src = c.get_material(slot)
                kind = classify(label, src.get_path_name()) if src else None
                if not kind and src:
                    kind = secondary_roof(label, src.get_path_name().split('.')[0])
                if not kind:
                    continue
                if kind not in materials:
                    materials[kind] = (secondary_material(u, kind, namespace, writer) if kind.startswith('secondary_')
                                       else new_material(u, src, kind, namespace, writer))
                c.set_material(slot, materials[kind])
                bindings.append(dict(actor=actor.get_path_name(), component=c.get_path_name(), slot=slot,
                                     before=src.get_path_name(), after=materials[kind].get_path_name()))
    require(len(shifted)==3 and {'clay','curtain','glass','backing','secondary_clay','secondary_slate'}.issubset(materials),
            'Installed neighborhood details do not match the source')
    fixtures = make_joinery(u, actors, joinery_plan(windows), namespace, writer)
    vines = load('exterior-photo-vines').apply(u, actors, output, namespace)
    return dict(bindings=bindings+vines['bindings'], renderChanges=vines['renderChanges'], sillActors=shifted, fixtures=fixtures,
                addedActors=[v['actor'] for v in fixtures.values()] + vines.get('addedActors',[]), vines=vines)


def verify(u, actors, report):
    all_actors = {a.get_path_name():a for a in actors.get_all_level_actors()}
    for path in report['sillActors']:
        require(abs(all_actors[path].get_actor_location().z-8.)<.001, 'Detached sill after reload')
    for row in report['fixtures'].values():
        c = all_actors[row['actor']].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c.get_instance_count() == row['count'] and c.get_material(0).get_path_name()==row['material'],
                'Joinery changed after reload')
    relevant = [a for a in all_actors.values() if 'neighbor_r18_' in a.get_actor_label() or a.get_actor_label().startswith(('EX_vine_', 'EX_village_'))]
    components = {c.get_path_name():c for a in relevant for c in a.get_components_by_class(u.StaticMeshComponent)}
    for row in report['bindings']:
        require(components[row['component']].get_material(row['slot']).get_path_name()==row['after'],
                'Neighborhood finish changed after reload')
    return dict(bindings=len(report['bindings']), joineryInstances=sum(f['count'] for f in report['fixtures'].values()),
                sillAssemblies=len(report['sillActors']), vines=load('exterior-photo-vines').verify(u,actors,report['vines']))
