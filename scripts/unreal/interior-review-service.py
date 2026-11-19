"""Closed sanitary shells and registered room finishes on the existing interior fittings."""
from importlib import util
import json
import math
from pathlib import Path
import re


def sibling(name):
    spec = util.spec_from_file_location(name.replace('-', '_'), Path(__file__).with_name(name + '.py'))
    module = util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


geometry = sibling('garden-greenhouse-beds')
require = geometry.require
TAG = 'BreziServiceInterior20261119'
FLAGS = ('render_in_main_pass', 'render_in_depth_pass', 'cast_shadow', 'visible_in_ray_tracing',
         'affect_distance_field_lighting', 'affect_dynamic_indirect_lighting')

# Source IDs identify the shell, decorative solid and cap which previously simulated an interior.
# floor and rim in cm. On the two stone vanities the new hollow bottoms clear the uncut countertop.
FIXTURES = {
    'LaundryBasin': ((927, 928, 929), 929, 91.25, 101.50, 'vessel'),
    'BathBasin': ((996, 997, 998), 998, 82.80, 90.00, 'vessel'),
    'PowderBasin': ((897, 898, 899, 900), 900, 72.80, 86.10, 'tap-deck'),
    'FamilyBath': ((979, 980, 981, 982), 982, 12.2, 58.65, 'bath'),
    'GarageTrough': ((1022, 1023, 1024, 1025, 1026, 1027, 1028, 1034), 1034, 69.4, 95.15, 'trough'),
    'PowderWC': ((894, 895, 896), 895, 29., 43.43, 'wc'),
    'FamilyWC': ((990, 991, 992), 991, 29., 43.50, 'wc'),
}
GRAIN_PANELS = (1108, 1109, 1121, 1122, 1129, 1136, 1143, 1144)
BOILER = (782, 784, 786, 788)


def source_bounds(record):
    lo, hi = record['boundsMm']['min'], record['boundsMm']['max']
    return (lo[0]/10, -hi[1]/10, lo[2]/10), (hi[0]/10, -lo[1]/10, hi[2]/10)


def mid(a, b):
    return [(x+y)*.5 for x, y in zip(a, b)]


def contour(cx, cy, hx, hy, exponent, height, steps=96):
    """A polar superellipse; block-shaped tubs keep a rectangular rim and rolled inner edges."""
    points = []
    for i in range(steps):
        a = math.tau * i / steps
        x, y = math.cos(a), math.sin(a)
        radius = (abs(x)**exponent + abs(y)**exponent)**(-1/exponent)
        points.append((cx + hx*radius*x, cy + hy*radius*y, height))
    return points


def swept(part, rings):
    size = len(rings[0])
    vertices = [p for loop in rings for p in loop]
    faces = []
    for j in range(len(rings)-1):
        a, b = size*j, size*(j+1)
        for i in range(size):
            k = (i+1) % size
            faces.append((a+i, a+k, b+k, b+i))
    part.surface(vertices, faces)


def bottom_cap(part, edge, upward):
    center = tuple(sum(p[i] for p in edge)/len(edge) for i in range(3))
    faces = [(0, i+1, (i+1) % len(edge)+1) for i in range(len(edge))]
    part.surface([center, *edge], faces if upward else [f[::-1] for f in faces])



def wc_outline(half_width, front, back, height, square_back=3.2, samples=64):
    """Oval nose and a flatter D-shaped mounting edge, local +Y towards the cistern."""
    points=[]
    for i in range(samples):
        theta=math.tau*i/samples
        x,y=math.cos(theta),math.sin(theta)
        power=2.06+(square_back-2.06)*max(0.,y)**.7
        r=(abs(x)**power+abs(y)**power)**(-1./power)
        points.append((half_width*x*r,(front+back)*.5+(back-front)*.5*y*r,height))
    return points


def wc_geometry(key, ids, records):
    pan,_,seat=ids
    powder=key=='PowderWC'
    panel=889 if powder else 985
    face=1 if powder else 0
    cross=1-face
    body_lo,body_hi=source_bounds(records[pan])
    seat_lo,seat_hi=source_bounds(records[seat])
    tile_lo,_=source_bounds(records[panel])
    front=body_lo[face]
    lateral=(body_lo[cross]+body_hi[cross])*.5
    depth=tile_lo[face]-front
    require(35.<depth<42.,'Unknown WC mounting projection: '+key)
    hw=(body_hi[cross]-body_lo[cross])*.5
    sh=(seat_hi[cross]-seat_lo[cross])*.5
    seat_front=seat_lo[face]-front
    base,top=seat_lo[2],seat_hi[2]
    rim=base-.38
    sump=depth*.555
    water_z=29.0

    def part(suffix):
        p=geometry.Part(key+suffix)
        p.row['id']='Service'+key+suffix
        return p

    shell=part('')
    body=[wc_outline(hw*w,f,depth-back,z,e) for w,f,back,z,e in (
        (.63,depth*.28,.55,body_lo[2]+.12,6),(.71,depth*.24,.25,body_lo[2]+.9,7),
        (.84,depth*.13,.18,body_lo[2]+4.8,8),(.961,depth*.048,.14,rim-9.,9),
        (.995,.18,.14,rim-2.2,10),(1.,0.,.14,rim-.78,10),(.995,.12,.18,rim-.19,10),
        (.982,.31,.26,rim,10))]
    # The wall-side porcelain deck supports two real hinge mounts. The entire airway
    # starts ahead of this deck, so the tile never cuts the seat or the basin opening.
    body.extend(wc_outline(w,f,b,z,e) for w,f,b,z,e in (
        (hw-2.8,3.3,depth-7.,rim-.04,3.1),
        (hw-3.04,3.55,depth-7.23,rim-.36,3.1),
        (hw-3.12,3.78,depth-7.42,rim-.91,3.1),
        (hw-3.32,4.21,depth-7.73,rim-3.86,3.1),
        (hw-4.53,5.62,depth-8.91,rim-7.4,2.8),
        (hw-6.25,8.05,max(depth-10.53,sump+7.07),rim-10.85,2.4),
        (6.2,sump-7.1,sump+6.35,water_z+1.21,2.15),
        (5.36,sump-5.95,sump+5.95,water_z,2.08),
        (4.9,sump-5.36,sump+5.36,water_z-1.1,2.08),
        (3.2,sump-3.62,sump+3.62,water_z-4.5,2.08)))
    swept(shell,body)
    bottom_cap(shell,body[0],False)
    bottom_cap(shell,body[-1],True)

    seat_part=part('Seat')
    # A closed ring with a softly rounded bearing surface and a continuous rear bridge.
    back=depth-4.5
    seat_rings=[wc_outline(w,f,b,z,e) for w,f,b,z,e in (
        (sh-.19,seat_front+.16,back-.12,base,6.),(sh,seat_front,back,base+.36,6.),
        (sh-.04,seat_front+.05,back-.03,top-.69,6.),(sh-.32,seat_front+.29,back-.20,top-.16,6.),
        (sh-.81,seat_front+.72,back-.48,top,6.),(sh-2.55,seat_front+2.6,back-2.6,top-.11,4.),
        (sh-3.37,seat_front+3.48,back-3.50,top-.46,3.4),
        (sh-3.71,seat_front+3.86,back-3.76,top-.85,3.3),
        (sh-3.67,seat_front+3.81,back-3.73,base+.34,3.3),
        (sh-3.37,seat_front+3.52,back-3.49,base+.05,3.3))]
    swept(seat_part,seat_rings+[seat_rings[0]])

    hinges=part('Hinges')
    for x in (-7.6,7.6):
        y=depth-2.65
        flange=[contour(x,y,r,r,2,z,24) for r,z in
                ((1.09,rim-.03),(1.10,rim+.12),(.94,rim+.24))]
        swept(hinges,flange)
        bottom_cap(hinges,flange[-1],True)
        # Offset fixed riser curves toward the barrel. It intersects the moving seat
        # only at its intended hinge pivot, away from the open centre.
        post=[contour(x,cy,.43,.39,2,z,16) for cy,z in
              ((y,rim+.2),(y-.08,rim+.52),(y-.39,base+.60),(depth-4.24,base+1.04))]
        swept(hinges,post)
        barrel=[]
        for ax,r in ((x-1.09,.49),(x-.98,.58),(x+.98,.58),(x+1.09,.49)):
            barrel.append([(ax,depth-4.36+r*math.cos(math.tau*i/24),base+1.03+r*math.sin(math.tau*i/24)) for i in range(24)])
        swept(hinges,barrel)
        bottom_cap(hinges,barrel[-1],True)
        bottom_cap(hinges,barrel[0],False)

    water=part('Water')
    # The thin meniscus enters the glazed wall by less than 0.35 mm. Its optical
    # depth is shaded in the same opaque pass as the room; this surface needs no refraction.
    wet=[wc_outline(5.37,-5.96+sump,5.96+sump,water_z+.015,2.08),
         wc_outline(5.28,-5.87+sump,5.87+sump,water_z-.018,2.08)]
    swept(water,wet)
    bottom_cap(water,wet[-1],True)
    water.row['uvs']=[(.5+x/10.74,.5+(y-sump)/11.92) for x,y,z in water.row['verticesCm']]

    result={key:(shell,pan),key+'Seat':(seat_part,seat),key+'Hinges':(hinges,pan),key+'Water':(water,pan)}
    for name,(p,_) in result.items():
        local=p.row['verticesCm']
        rear=max(y for x,y,z in local)
        require(rear<=depth-.135,'Visual would penetrate tiled cistern: '+name)
        if name.endswith('Seat'):
            require(abs(rear-(depth-4.5))<.00001,'Seat hinge clearance changed')
        p.row['verticesCm']=[(lateral+x,front+y,z) if powder else (front+y,lateral-x,z) for x,y,z in local]
    return result


def trap_water_material(u,folder):
    material=u.AssetToolsHelpers.get_asset_tools().create_asset('M_TrapWater',folder,u.Material,u.MaterialFactoryNew())
    require(material,'Cannot create standing water finish')
    graph=sibling('visual-upgrade-exterior').Writer(u,folder)
    uv=graph.node(material,'trap-depth-coordinates',u.MaterialExpressionTextureCoordinate)
    pigment=graph.custom(material,'shallow-clear-rim-deep-trap',
        'float2 q=UV*2.-1.; float rim=smoothstep(.19,1.,dot(q,q)); '
        'return lerp(float3(.036,.054,.057),float3(.245,.270,.259),rim);',{'UV':(uv,'')},3)
    graph.out(pigment,'BASE_COLOR')
    graph.out(graph.scalar(material,'water-index-of-refraction-reflectance',.255),'SPECULAR')
    graph.out(graph.scalar(material,'quiet-water',.067),'ROUGHNESS')
    require(not list(u.MaterialEditingLibrary.recompile_material(material) or [])
            and u.EditorAssetLibrary.save_loaded_asset(material,False),'Cannot save standing water finish')
    return material


def bowl_geometry(key, spec, records):
    ids, outlet_id, floor, rim, kind = spec
    if kind == 'wc':
        return wc_geometry(key,ids,records)
    lo, hi = source_bounds(records[ids[0]])
    cx, cy, _ = mid(lo, hi)
    hx, hy = (hi[0]-lo[0])*.5, (hi[1]-lo[1])*.5
    drain = mid(*source_bounds(records[outlet_id]))
    dx, dy = drain[0]-cx, drain[1]-cy
    p = geometry.Part(key)
    p.row['id'] = 'Service' + key
    if kind in ('bath', 'trough'):
        e = 18 if kind == 'bath' else 10
        side = .988 if kind == 'bath' else .91
        inner = .89 if kind == 'bath' else .83
        outer = [(side, lo[2]+.1), (.996, lo[2]+.45), (1., rim-1.05), (.999, rim-.30), (.994, rim-.08)]
    else:
        e = 2.20 if kind == 'tap-deck' else 2.48
        side = .50
        inner = .915
        outer = [(side, lo[2]+.1), (side+.10, lo[2]+.7), (.83, lo[2]+(rim-lo[2])*.32),
                 (.957, rim-(rim-lo[2])*.30), (.993, rim-1.9), (1., rim-.74), (.998, rim-.30)]
    rings = [contour(cx, cy, hx*r, hy*r, e, z) for r,z in outer]
    rings.append(contour(cx, cy, hx*.988, hy*.988, e, rim))
    # The compact wall-mounted basin has a flat ledge behind the bowl for its standing mixer.
    ix, iy = ((-.21*hx, 0.) if kind == 'tap-deck' else (0.,0.))
    sx = .65 if kind == 'tap-deck' else inner
    sy = .86 if kind == 'tap-deck' else inner
    inner_exp = 3.8 if kind in ('bath','trough') else 2.08
    depth = rim-floor
    for radius, t, z in (
        (1., 0., rim-.02), (.978, 0., rim-.40), (.956, 0., rim-.90),
        (.927, .012, rim-.18*depth), (.853,.070,rim-.57*depth),
        (.754,.160,floor+.12*depth), (.666,.27,floor+.037*depth),
        (.44,.54,floor+.014*depth)):
        # A shallow converging floor slopes to the original waste on the side of the tub.
        # Shift the ring toward the waste continuously to retain one watertight surface.
        if kind == 'bath':
            t = 1-radius
        ox = ix*(1-t) + dx*t
        oy = iy*(1-t) + dy*t
        rings.append(contour(cx+ox, cy+oy, hx*sx*radius, hy*sy*radius, inner_exp, z))
    plug_radius = min(2.5, hx*.10, hy*.10)
    # At the outlet the floor is continuous under a raised stopper; the narrow annulus is in shadow.
    # Stop at the drain ring before the last loop could cross a very offset bathtub outlet.
    rings.append(contour(drain[0], drain[1], plug_radius*1.14, plug_radius*1.14, 2, floor))
    rings.append(contour(drain[0], drain[1], plug_radius*.92, plug_radius*.92, 2, floor-.25))
    swept(p, rings)
    bottom_cap(p, rings[0], False)
    bottom_cap(p, rings[-1], True)
    result = {key: (p, ids[0])}
    cap = geometry.Part(key+'Waste')
    cap.row['id'] = p.row['id'] + 'Waste'
    rings = [contour(drain[0],drain[1],plug_radius*s,plug_radius*s,2,floor+z,32)
             for s,z in ((1.,-.10),(.99,.04),(.90,.15),(.55,.20))]
    swept(cap, rings)
    bottom_cap(cap,rings[-1],True)
    result[key+'Waste'] = (cap,outlet_id)
    return result


def source_records(scene):
    require(scene['activeDesign'] == {'variant':'C','heatingLayout':'B','livingLayout':'B'}, 'Expected C/B/B')
    return {int(r['id'][4:]):r for r in scene['objects'] if r['enabled']}


def prepare(output, records):
    parts = {}
    for key, spec in FIXTURES.items():
        parts.update(bowl_geometry(key, spec, records))
    # Group boiler casing and door skins into one draw while keeping the working clearances,
    # protruding hinges and handles. Soft pressed-steel edges catch real highlights in the room.
    p = geometry.Part('BoilerEnamel')
    p.row['id'] = 'ServiceBoilerEnamel'
    slab = sibling('garden-gate-cabinet-geometry').slab
    for identity in BOILER:
        a,b = source_bounds(records[identity])
        inset = .03
        slab(p,a[0]+inset,b[0]-inset,a[1]+inset,b[1]-inset,a[2]+inset,b[2]-inset,
             .35 if identity==782 else .30,.14)
    parts['BoilerEnamel']=(p,782)
    metadata = {}
    for name, (part, identity) in parts.items():
        row = part.row
        points = row['verticesCm']
        metadata[name] = dict(id=row['id']+'_LOD0',triangles=len(row['indices'])//3,
                              bounds=[[op(pt[k] for pt in points) for k in range(3)] for op in (min,max)],
                              materialSource=identity)
    folder = Path(output)/'assets'/'service-interior'
    folder.mkdir(parents=True,exist_ok=True)
    glb = folder/'SanitaryAndUtility.glb'
    sibling('rural-import').write_glb(glb,{'meshes':[part.row for part,_ in parts.values()]})
    return glb,metadata


def authored_material(u, folder, name, color, roughness, metallic):
    m = u.AssetToolsHelpers.get_asset_tools().create_asset(name,folder,u.Material,u.MaterialFactoryNew())
    require(m,'Cannot create '+name)
    graph = sibling('visual-upgrade-exterior').Writer(u, folder)
    graph.out(graph.vector(m,'surface-reflectance',color),'BASE_COLOR')
    graph.out(graph.scalar(m,'finish-roughness',roughness),'ROUGHNESS')
    graph.out(graph.scalar(m,'surface-metallic',metallic),'METALLIC')
    require(not list(u.MaterialEditingLibrary.recompile_material(m) or [])
            and u.EditorAssetLibrary.save_loaded_asset(m,False), 'Cannot save '+name)
    return m


def hall_veneer(u, folder, source, record):
    # Unwrap the existing registered scan about each leaf's centre, matching alternate
    # leaves at the cut. The current generic world-axis shader samples every panel in sequence.
    m = u.EditorAssetLibrary.duplicate_asset(source.get_path_name(), folder+'/M_Veneer_'+record['id'])
    require(m,'Cannot copy cabinet material')
    nodes = u.MaterialEditingLibrary.get_material_expressions(m)
    uv, = [n for n in nodes if str(n.get_editor_property('desc'))=='BreziArchvizDetail:physical-uv']
    a,b = source_bounds(record)
    axis = 'y' if b[0]-a[0] < b[1]-a[1] else 'x'
    index = 1 if axis=='y' else 0
    width = b[index]-a[index]
    mirrored = record['metadata']['panelIndex']%2
    span = f'{b[index]:.6f}-LocalPosition.{axis}' if mirrored else f'LocalPosition.{axis}-({a[index]:.6f})'
    # Retain existing horizontal-face projection on the thin edge band.
    old = uv.get_editor_property('code')
    uv.set_editor_property('code', '''
if (abs(normalize(LocalNormal).z)<.35) {
    return float2((SPAN)+17.0,-LocalPosition.z+4.0)/PeriodCm;
}
'''.replace('SPAN',span)+old)
    palette, = [n for n in nodes if str(n.get_editor_property('desc'))=='BreziArchvizDetail:palette-grain']
    palette.set_editor_property('code', '''
float luma=dot(Scan,float3(.2126,.7152,.0722));
float ratio=clamp(luma/max(MeanLuminance,.001),.35,2.6);
return PALETTE*(.60+.40*ratio);
'''.replace('PALETTE','float3(.173,.099,.057)' if 'smoked' in record['materialNames'][0]
            else 'float3(.310,.209,.128)'))
    require(width>25 and not list(u.MaterialEditingLibrary.recompile_material(m) or [])
            and u.EditorAssetLibrary.save_loaded_asset(m,False), 'Cannot save veneer for '+record['id'])
    return m


def add_laundry_glazing(u, actors, folder, report):
    """A smoke-tinted transparent lens reveals the fixed pressed drum when closed or open."""
    graph = sibling('visual-upgrade-exterior').Writer(u,folder)
    assets = u.AssetToolsHelpers.get_asset_tools()
    glass = assets.create_asset('M_SmokedPorthole',folder,u.Material,u.MaterialFactoryNew())
    glass.set_editor_property('blend_mode',u.BlendMode.BLEND_TRANSLUCENT)
    glass.set_editor_property('translucency_lighting_mode',u.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    graph.out(graph.vector(glass,'smoked-blue-grey',(.052,.065,.068)),'BASE_COLOR')
    graph.out(graph.scalar(glass,'lens-gloss',.078),'ROUGHNESS')
    graph.out(graph.scalar(glass,'lens-reflection',.53),'SPECULAR')
    graph.out(graph.scalar(glass,'smoke-density',.36),'OPACITY')
    steel = assets.create_asset('M_PressedDrumBack',folder,u.Material,u.MaterialFactoryNew())
    pos = graph.node(steel,'registered-drum-position',u.MaterialExpressionWorldPosition)
    center = graph.node(steel,'stationary-body-centre',u.MaterialExpressionObjectPositionWS)
    pattern = graph.custom(steel,'pressed-drum-perforations', """
float2 q=P.xz-C.xz+float2(0.,.50);
float r=length(q), phi=atan2(q.y,q.x);
float rib=smoothstep(.13,.35,r/18.)*(1.-smoothstep(.73,.90,r/18.))*pow(.5+.5*cos(phi*3.),15.);
float2 cell=q/1.08;
cell.x+=.5*fmod(abs(floor(cell.y)),2.);
float hole=length(frac(cell)-.5);
float aa=max(.028,max(fwidth(cell.x),fwidth(cell.y))*.65);
float perforation=(1.-smoothstep(.10-aa,.16+aa,hole))*(1.-smoothstep(.24,.65,aa));
perforation*=smoothstep(3.0,3.9,r)*(1.-smoothstep(14.1,15.0,r))*(1.-rib);
float bead=smoothstep(.12,.01,abs(r-3.15))+smoothstep(.27,.04,abs(r-14.7));
return saturate(.23+.12*rib+.13*bead-.19*perforation);
""".replace('smoothstep(.12,.01,abs(r-3.15))','(1.-smoothstep(.01,.12,abs(r-3.15)))')
       .replace('smoothstep(.27,.04,abs(r-14.7))','(1.-smoothstep(.04,.27,abs(r-14.7)))'),
       {'P':(pos,''),'C':(center,'')},1)
    graph.out(pattern,'BASE_COLOR')
    graph.out(graph.scalar(steel,'brushed-sheet',.39),'ROUGHNESS')
    graph.out(graph.scalar(steel,'die-formed-stainless',.83),'METALLIC')
    for mat in (glass,steel):
        require(not list(u.MaterialEditingLibrary.recompile_material(mat) or [])
                and u.EditorAssetLibrary.save_loaded_asset(mat,False),'Could not save '+mat.get_name())
    by_label = {a.get_actor_label():a for a in actors.get_all_level_actors()}
    for machine in ('WASHER','DRYER'):
        for suffix,slot,material in (('DOOR_GLASS',0,glass),('BODY',2,steel)):
            a=by_label['RD_'+machine+'_'+suffix]
            c=a.get_component_by_class(u.StaticMeshComponent)
            before=c.get_material(slot).get_path_name()
            require('M_black_glass_' in before,'Unexpected source finish on '+a.get_actor_label())
            c.set_material(slot,material)
            report['bindings'].append(dict(actor=a.get_path_name(),component=c.get_path_name(),slot=slot,
                                           before=before,after=material.get_path_name()))



def apply(u, actors, output, namespace):
    folder = namespace+'/Service'
    scene = json.loads((Path(output)/'geometry/scene.json').read_bytes())
    records = source_records(scene)
    glb, data = prepare(output,records)
    meshes = geometry.import_geometry(u,folder,glb,data)
    hide = set(BOILER).union(*(spec[0] for spec in FIXTURES.values()))
    # Semantic finish corrections in the garage: the mower and hose were pink children's
    # furniture laminate, the shovel orange and the packing tape was oak.
    finishes = {'Kraft': ((1049,1051,1053,1055), (.315,.203,.115), .89, 0.),
                'PackingTape': ((1050,1052,1054,1056), (.271,.168,.081), .28, 0.),
                'MowerEnamel': ((1096,), (.040,.166,.073), .30, .025),
                'HoseRubber': ((1091,), (.026,.080,.053), .62, 0.),
                'SpadeSteel': ((1095,), (.38,.39,.39), .46, .95)}
    need = hide | set(GRAIN_PANELS) | {i for ids,*_ in finishes.values() for i in ids}
    sources = {}
    for actor in actors.get_all_level_actors():
        ids = set(map(int,re.findall(r'DOM_(\d{5})',actor.get_actor_label()))) & need
        if len(ids)!=1:
            continue
        identity = next(iter(ids))
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if not (c.is_visible() and not c.get_editor_property('hidden_in_game') and c.get_editor_property('render_in_main_pass')):
                continue
            require(identity not in sources and c.get_editor_property('mobility')==u.ComponentMobility.STATIC,
                    'Ambiguous or non-static '+records[identity]['id'])
            sources[identity] = actor,c
    require(set(sources)==need, 'Missing service source '+str(sorted(need-sources.keys())))
    report = dict(kind='service-interior',addedActors=[],renderChanges=[],bindings=[],geometry={})

    service_finishes={
        'Water':trap_water_material(u,folder),
        'Seat':authored_material(u,folder,'M_SanitarySeat',(.73,.747,.74),.29,0.),
        'Hinges':authored_material(u,folder,'M_SeatHinges',(.63,.64,.62),.275,.96),
    }
    for name, mesh in meshes.items():
        row = data[name]
        material = sources[row['materialSource']][1].get_material(0)
        for suffix, finish in service_finishes.items():
            if name.endswith(suffix):
                material=finish
        if name == 'BoilerEnamel':
            material = authored_material(u,folder,'M_BoilerPowderCoat',(.445,.465,.481),.34,.015)
        mesh.set_material(0,material)
        mesh.set_editor_property('has_navigation_data',False)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save service mesh '+name)
        a = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator())
        a.set_actor_label('Interior finish | '+name)
        a.set_folder_path('Brezi/Interior/Service')
        a.set_editor_property('tags',['BreziVisualUpgrade20261008',TAG])
        c = a.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        require(c.set_static_mesh(mesh),'Cannot bind fixture '+name)
        c.set_material(0,material)
        report['addedActors'].append(a.get_path_name())
        report['geometry'][name] = dict(actor=a.get_path_name(),mesh=mesh.get_path_name(),material=material.get_path_name(),
                                        triangles=row['triangles'])
    for identity in sorted(hide):
        a,c = sources[identity]
        before = {flag:bool(c.get_editor_property(flag)) for flag in FLAGS}
        for flag in FLAGS:
            c.set_editor_property(flag,False)
        report['renderChanges'].append(dict(actor=a.get_path_name(),component=c.get_path_name(),sourceId=identity,
                                           before={'renderFlags':before},after={'renderFlags':dict.fromkeys(FLAGS,False)}))
    def bind(identity, material):
        a,c = sources[identity]
        before = c.get_material(0).get_path_name()
        c.set_material(0,material)
        report['bindings'].append(dict(actor=a.get_path_name(),component=c.get_path_name(),slot=0,
                                       before=before,after=material.get_path_name()))
    for name, (ids,color,rough,metal) in finishes.items():
        material = authored_material(u,folder,'M_'+name,color,rough,metal)
        for identity in ids:
            bind(identity,material)
    for identity in GRAIN_PANELS:
        bind(identity,hall_veneer(u,folder,sources[identity][1].get_material(0),records[identity]))
    add_laundry_glazing(u,actors,folder,report)
    report['beforeVisualTriangles'] = sum(sources[i][1].get_editor_property('static_mesh').get_num_triangles(0) for i in hide)
    report['afterVisualTriangles'] = sum(row['triangles'] for row in data.values())
    return report


def verify(u, actors, report):
    found = {a.get_path_name():a for a in actors.get_all_level_actors() if a.actor_has_tag(TAG)}
    require(set(found)==set(report['addedActors']),'Service finish actors changed')
    for name,row in report['geometry'].items():
        c = found[row['actor']].get_component_by_class(u.StaticMeshComponent)
        mesh = c.get_editor_property('static_mesh')
        require(mesh.get_path_name()==row['mesh'] and mesh.get_num_triangles(0)==row['triangles']
                and c.get_material(0).get_path_name()==row['material'] and c.is_visible()
                and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Fixture readback failed: '+name)
    return dict(fixtures=list(FIXTURES),closedSanitaryShells=len(FIXTURES),materialBindings=len(report['bindings']),
                concealedRenderers=len(report['renderChanges']),addedRenderers=len(found),
                beforeTriangles=report['beforeVisualTriangles'],afterTriangles=report['afterVisualTriangles'])
