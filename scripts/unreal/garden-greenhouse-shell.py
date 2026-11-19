"""Build the walk-in garden glasshouse in local Unreal centimetres. Positive Y points away from its door."""
from collections import defaultdict
import importlib.util
import json
import math
from pathlib import Path
import struct

TAG = 'BreziSunkenKitchenGlasshouse'
FLOOR = -48.
EAVE = 150.
RIDGE = 192.
GLASS_SILL = 5.
SILL_BAR = 3.05
# The front gable accommodates the regular 198 cm walking avatar below the lintel.
HEADER = 163.
HINGE = (-41.5, -122.8)
DOOR_ANGLE = 84.
WALL_X = 95.
END_Y = 125.
STATIONS = (-125., -62.5, 0., 62.5, 125.)
UP = (0., 0., 1.)
Y_AXIS = (0., 1., 0.)
X_AXIS = (1., 0., 0.)
PARTS = {
    'Aluminium': 'frame', 'Gaskets': 'gasket', 'Fittings': 'metal',
    'Plinth': 'concrete', 'PaneEdges': 'glass_edge',
    'GlassLeft': 'glass', 'GlassRight': 'glass', 'GlassBack': 'glass',
    'GlassFront': 'glass', 'GlassDoor': 'glass', 'RoofLeft': 'glass',
    'RoofRight': 'glass', 'RoofVent': 'glass',
}


def require(value, message):
    if not value:
        raise ValueError(message)


def sub(a, b):
    return tuple(x-y for x, y in zip(a, b))


def add(a, b):
    return tuple(x+y for x, y in zip(a, b))


def mul(a, k):
    return tuple(x*k for x in a)


def dot(a, b):
    return sum(x*y for x, y in zip(a, b))


def cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


def unit(a):
    return mul(a, 1/math.sqrt(dot(a, a)))


def bounds(points):
    return [[fn(p[i] for p in points) for i in range(3)] for fn in (min, max)]


class Surface:
    def __init__(self):
        self.vertices = []
        self.normals = []
        self.uv = []
        self.pane_data = []
        self.indices = []

    def face(self, points, outward):
        """Convex face, clockwise in the native Unreal frame."""
        a, b, c = points[:3]
        normal = unit(cross(sub(b, a), sub(c, a)))
        if dot(normal, outward) < 0:
            points = points[::-1]
            normal = mul(normal, -1.)
        first = len(self.vertices)
        baseline = unit(sub(points[1], points[0]))
        side = cross(normal, baseline)
        for p in points:
            self.vertices.append(p)
            self.normals.append(normal)
            self.uv.append((dot(p, baseline)/100., dot(p, side)/100.))
        for i in range(1, len(points)-1):
            self.indices.extend((first, first+i+1, first+i))


def extrusion(surface, start, finish, axis_u, section):
    axis = unit(sub(finish, start))
    u = unit(sub(axis_u, mul(axis, dot(axis_u, axis))))
    v = unit(cross(axis, u))
    def ring(p):
        return [add(p, add(mul(u, a), mul(v, b))) for a, b in section]
    r0, r1 = ring(start), ring(finish)
    surface.face(r0, mul(axis, -1))
    surface.face(r1, axis)
    for i in range(len(section)):
        j = (i+1) % len(section)
        radial = add(sub(r0[i], start), sub(r0[j], start))
        surface.face([r0[i], r0[j], r1[j], r1[i]], radial)


def bar(surface, a, b, width, depth, u=Y_AXIS, bevel=None):
    # Eight-sided extrusions produce the narrow edge highlights of mill aluminium.
    w, h = width/2, depth/2
    k = min(w*.32, h*.32, .12) if bevel is None else bevel
    outline = [(w-k, -h), (w, -h+k), (w, h-k), (w-k, h),
               (-w+k, h), (-w, h-k), (-w, -h+k), (-w+k, -h)]
    extrusion(surface, a, b, u, outline)


def tube(surface, a, b, r, sides=16):
    direction = unit(sub(b, a))
    axis_u = X_AXIS if abs(direction[0]) < .85 else Y_AXIS
    section = [(r*math.cos(i*math.tau/sides), r*math.sin(i*math.tau/sides)) for i in range(sides)]
    extrusion(surface, a, b, axis_u, section)


def pane(mesh, role, points, normal):
    """One optical interface and a 4 mm cut edge, retained in a thin EPDM bead."""
    normal = unit(normal)
    pane_surface = mesh[role]
    start = len(pane_surface.vertices)
    pane_surface.face(points, normal)
    # Both channels remain valid when the door swings, the vent tips up, or
    # the roof pitch changes. Height increases uphill from the drainage edge.
    uphill = unit(sub(UP,mul(normal,dot(UP,normal))))
    horizontal = unit(cross(uphill,normal))
    st = [(dot(p,horizontal),dot(p,uphill)) for p in pane_surface.vertices[start:]]
    low_s,low_t = (min(row[i] for row in st) for i in (0,1))
    width = max(s for s,_ in st)-low_s
    seed = list(PARTS).index(role)*7.+start
    pane_surface.uv[start:] = [((s-low_s)/100.,(t-low_t)/100.) for s,t in st]
    pane_surface.pane_data.extend([(width/100.,seed)]*len(st))
    edge = mesh['PaneEdges']
    gasket = mesh['Gaskets']
    for i, p in enumerate(points):
        q = points[(i+1) % len(points)]
        length = math.dist(q, p)
        outward = cross(sub(q, p), normal)
        centre = tuple(sum(v[j] for v in points)/len(points) for j in range(3))
        if dot(outward, sub(p, centre)) < 0:
            outward = mul(outward, -1.)
        outward = unit(outward)
        edge.face([add(p,mul(normal,.2)), add(q,mul(normal,.2)),
                   add(q,mul(normal,-.2)), add(p,mul(normal,-.2))], outward)
        # A minute air gap at corners avoids overlapping long, coplanar gasket caps.
        along = mul(sub(q,p), .09/length)
        offset = add(mul(outward,.34), mul(normal,-.07))
        bar(gasket, add(add(p,along),offset), add(sub(q,along),offset), .48, .62, normal)


def roof_z(x):
    return RIDGE-(RIDGE-EAVE)*abs(x)/WALL_X


def roof_point(side, x, y):
    return (side*x, y, roof_z(x))


def roof_and_sides(mesh):
    frame = mesh['Aluminium']
    metal = mesh['Fittings']
    for side, side_role, roof_role in [(-1,'GlassLeft','RoofLeft'), (1,'GlassRight','RoofRight')]:
        x = side*WALL_X
        normal = (side,0,0)
        bar(frame,(x,-125,SILL_BAR),(x,125,SILL_BAR),4.,4.,X_AXIS)
        bar(frame,(x,-125,EAVE),(x,125,EAVE),3.8,4.4,X_AXIS)
        for y in STATIONS:
            width = 3.2 if abs(y)==125 else 2.4
            bar(frame,(x,y,GLASS_SILL),(x,y,EAVE-1.3),width,3.4,Y_AXIS)
            bar(frame,roof_point(side,94.7,y),roof_point(side,.9,y),width,3.7,Y_AXIS)
        for index, (a,b) in enumerate(zip(STATIONS, STATIONS[1:])):
            # One pane per side bay avoids a horizontal grid through the crop canopy.
            ya, yb = a+1.25, b-1.25
            pane(mesh, side_role, [(x,ya,GLASS_SILL),(x,yb,GLASS_SILL),(x,yb,EAVE-1.5),(x,ya,EAVE-1.5)], normal)
            upper = 41.8 if side==1 and index==2 else 1.7
            pane(mesh, roof_role, [roof_point(side,upper,ya),roof_point(side,upper,yb),
                 roof_point(side,93.4,yb),roof_point(side,93.4,ya)],(side*(RIDGE-EAVE)/WALL_X,0,1))
            # Straps are fixed to the inside face with plated hex nuts.
            if index in (0,3):
                ends = [(x-side*2.1, a+1.3, GLASS_SILL+2.), (x-side*2.1, b-1.3, EAVE-3.)]
                if index==3:
                    ends = [(x-side*2.1, b-1.3, GLASS_SILL+2.), (x-side*2.1, a+1.3, EAVE-3.)]
                bar(metal,*ends,.22,1.25,X_AXIS)
                for ex,ey,ez in ends:
                    tube(metal,(ex-side*.13,ey,ez),(ex-side*.55,ey,ez),.48,6)
        gutter(mesh,side)
    # Ridge cover projects a few mm beyond both gables.
    bar(frame,(0,-126.4,RIDGE+.35),(0,126.4,RIDGE+.35),4.6,2.7,X_AXIS)
    # Two collar ties connect opposing rafters above standing head height.
    for y in (-62.5,62.5):
        h=roof_z(42.)-1.
        tube(metal,(-42.,y,h),(42.,y,h),.28,8)


def gutter(mesh, side):
    """Formed half-round aluminium gutter and closed outlet fitting."""
    frame = mesh['Aluminium']
    z, x = EAVE+.6, (WALL_X+2.9)*side
    runs = (-126.3,126.3)
    arcs = [math.pi+i*math.pi/12 for i in range(13)]
    def point(radius,ang,y):
        return (x+side*radius*math.cos(ang),y,z+radius*math.sin(ang))
    for a,b in zip(arcs,arcs[1:]):
        outward = (side*math.cos((a+b)/2),0,math.sin((a+b)/2))
        for r, n in ((3.,outward),(2.86,mul(outward,-1))):
            frame.face([point(r,a,runs[0]),point(r,a,runs[1]),point(r,b,runs[1]),point(r,b,runs[0])],n)
        for y in runs:
            frame.face([point(3.,a,y),point(3.,b,y),point(2.86,b,y),point(2.86,a,y)],(0,y,0))
    for angle in (arcs[0],arcs[-1]):
        tube(frame,point(2.93,angle,runs[0]),point(2.93,angle,runs[1]),.22,8)
    # Closed formed end plates.
    end_outline=[point(2.85,a,0.) for a in arcs]
    for y in runs:
        frame.face([(px,y,pz) for px,_,pz in end_outline],(0,y,0))
    if side==1:
        metal=mesh['Fittings']
        for a,b,r in [((x,111.,EAVE-1.8),(x,111.,EAVE-10.),2.1),
                      ((x,111.,EAVE-10.),(x+.8,115.,EAVE-16.),1.9),
                      ((x+.8,115.,EAVE-16.),(x+.8,115.,13.),1.85),
                      ((x+.8,115.,13.),(x+4.,118.8,7.6),1.85)]:
            tube(frame,a,b,r)
        for h in (45.,EAVE-42.):
            tube(metal,(x+.8,115.,h-.45),(x+.8,115.,h+.45),2.02)
            bar(metal,(94.3,115,h),(x+.8,115,h),1.4,1.2,Y_AXIS)


def roof_vent(mesh):
    frame, hardware = mesh['Aluminium'], mesh['Fittings']
    rad = math.radians(13.)
    y0,y1 = 1.55,60.95
    def sash(x,y):
        # The hinge runs along the ridge. Positive rotation raises the free sash edge.
        dx=x-1.6
        dz=roof_z(x)-roof_z(1.6)
        return (1.6+dx*math.cos(rad)-dz*math.sin(rad), y,
                roof_z(1.6)+1.75+dx*math.sin(rad)+dz*math.cos(rad))
    for y in (y0,y1):
        bar(frame,sash(1.6,y),sash(40.7,y),2.4,2.2,Y_AXIS)
    for x in (1.6,40.7):
        bar(frame,sash(x,y0),sash(x,y1),2.3,2.4,UP)
    pane(mesh,'RoofVent',[sash(2.7,y0+1.15),sash(39.6,y0+1.15),
        sash(39.6,y1-1.15),sash(2.7,y1-1.15)],cross(sub(sash(2.,1.),sash(1.,1.)),Y_AXIS))
    bar(frame,roof_point(1,40.7,.8),roof_point(1,40.7,61.7),2.4,2.7,UP)
    for y in (10.,53.):
        tube(hardware,(1.,y-1.9,RIDGE+.85),(1.,y+1.9,RIDGE+.85),.53)
    # Thermostatic opener, with a thicker cylinder and offset paired scissor links.
    for y in (28.1,29.):
        tube(hardware,(40.7,y,roof_z(40.7)-1.),(31.,y,roof_z(35.)-.7),.33)
        tube(hardware,(31.,y,roof_z(35.)-.7),sash(38.8,y),.33)
    tube(hardware,(40.4,29.,roof_z(40.4)-1.),(35.1,29.,roof_z(35.9)+2.),.78)
    tube(hardware,(35.1,29.,roof_z(35.9)+2.),sash(35.6,29.),.34)


def foundation(mesh):
    stone=mesh['Plinth']
    def edging(a,b,u):
        # Two staggered courses retain the perimeter from the recessed aisle
        # floor to the lawn. Only the narrow coping shows outside the house.
        d=sub(b,a)
        length=math.dist(a,b)
        blocks=math.ceil(length/54.)
        for low,high,shift in ((FLOOR-.8,-23.68,0.),(-23.52,1.8,.5)):
            cuts=[0.]+[(i+shift)/blocks for i in range(blocks) if 0.<(i+shift)/blocks<1.]+[1.]
            for lo,hi in zip(cuts,cuts[1:]):
                start=add(a,mul(d,lo+.13/length))
                finish=add(a,mul(d,hi-.13/length))
                mid=(low+high)/2.
                bar(stone,(start[0],start[1],mid),(finish[0],finish[1],mid),8.4,high-low,u,.30)
    for x in (-WALL_X,WALL_X):
        edging((x,-END_Y-4.2,0.),(x,END_Y+4.2,0.),X_AXIS)
    edging((-90.8,END_Y,0.),(90.8,END_Y,0.),Y_AXIS)
    for a,b in [(-90.8,-43.),(43.,90.8)]:
        edging((a,-END_Y,0.),(b,-END_Y,0.),Y_AXIS)
    # A 10 mm rise above the bottom landing leaves the approach walkable.
    bar(mesh['Fittings'],(-41.4,-125.,FLOOR+.5),(41.4,-125.,FLOOR+.5),6.4,1.,Y_AXIS)
    for y in (-127.1,-126.,-124.9,-123.8):
        tube(mesh['Aluminium'],(-41.4,y,FLOOR+1.02),(41.4,y,FLOOR+1.02),.09,6)


def gables(mesh):
    frame = mesh['Aluminium']
    y = END_Y
    bar(frame,(-94.1,y,SILL_BAR),(94.1,y,SILL_BAR),4.,4.,Y_AXIS)
    for x in (-31.5,31.5):
        bar(frame,(x,y,GLASS_SILL),(x,y,roof_z(x)-1.),2.7,2.45,Y_AXIS)
    for a,b in [(-93.3,-32.8),(-30.2,30.2),(32.8,93.3)]:
        face=[(a,y,GLASS_SILL),(b,y,GLASS_SILL),(b,y,roof_z(b)-1.9)]
        if a<0<b:
            face.append((0.,y,RIDGE-1.9))
        face.append((a,y,roof_z(a)-1.9))
        pane(mesh,'GlassBack',face,Y_AXIS)
    y = -END_Y
    for sign in (-1,1):
        x=43.*sign
        bar(frame,(x,y,FLOOR+.3),(x,y,roof_z(x)-1.8),3.45,3.2,Y_AXIS)
        bar(frame,(x,y,SILL_BAR),(93.9*sign,y,SILL_BAR),4.,4.,Y_AXIS)
        a,b=44.65*sign,93.3*sign
        pane(mesh,'GlassFront',[(a,y,GLASS_SILL),(b,y,GLASS_SILL),(b,y,roof_z(b)-1.9),
                                (a,y,roof_z(a)-1.9)],(0,-1,0))
    bar(frame,(-41.35,y,HEADER),(41.35,y,HEADER),3.45,3.2,Y_AXIS)
    pane(mesh,'GlassFront',[(-41.35,y,HEADER+1.6),(41.35,y,HEADER+1.6),(41.35,y,roof_z(41.35)-1.95),
                           (0.,y,RIDGE-1.95),(-41.35,y,roof_z(41.35)-1.95)],(0,-1,0))


def door(mesh):
    frame, metal = mesh['Aluminium'], mesh['Fittings']
    alpha=math.radians(DOOR_ANGLE)
    along=(math.cos(alpha),math.sin(alpha),0.)
    normal=(math.sin(alpha),-math.cos(alpha),0.)
    def at(t,z,offset=0.):
        return add((*HINGE,FLOOR+z),add(mul(along,t),mul(normal,offset)))
    leaf_top=HEADER-2.6-FLOOR
    for t in (1.65,82.3):
        bar(frame,at(t,2.2),at(t,leaf_top),3.2,3.,normal)
    for z,height in ((4.9,5.4),(87.,2.7),(leaf_top-1.6,3.2)):
        bar(frame,at(3.15,z),at(80.8,z),3.2,height,normal)
    for lo,hi in ((7.65,85.6),(88.4,leaf_top-3.25)):
        pane(mesh,'GlassDoor',[at(3.18,lo),at(80.76,lo),at(80.76,hi),at(3.18,hi)],normal)
    for height in (19.,102.,leaf_top-18.):
        for start,end in ((-2.6,-.72),(-.65,.65),(.72,2.6)):
            tube(metal,(*HINGE,FLOOR+height+start),(*HINGE,FLOOR+height+end),.64)
        bar(metal,(*HINGE,FLOOR+height),(-42.4,-124.3,FLOOR+height),2.6,.44,X_AXIS)
        bar(metal,at(.3,height),at(2.9,height),.42,2.8,normal)
    for sign in (-1,1):
        bar(metal,at(82.3,91.5,1.75*sign),at(82.3,99.,1.75*sign),2.1,.35,along)
        tube(metal,at(82.3,96.3,1.82*sign),at(82.3,96.3,4.7*sign),.64)
        tube(metal,at(82.3,96.3,4.7*sign),at(73.8,96.1,4.7*sign),.78)
    bar(metal,(42.4,-123.1,FLOOR+90.2),(42.4,-123.1,FLOOR+98.4),1.4,.4,X_AXIS)


def build():
    sections=defaultdict(Surface)
    foundation(sections)
    roof_and_sides(sections)
    gables(sections)
    roof_vent(sections)
    door(sections)
    require(set(sections)==set(PARTS),'Incomplete architectural assembly')
    return sections


def write_glb(path, sections):
    binary = bytearray()
    accessors, views, nodes, meshes = [], [], [], []
    def attribute(values, kind, indices=False):
        values = list(values)
        components = 1 if indices else len(values[0])
        coder = struct.Struct('<'+('I' if indices else 'f')*components)
        data=b''.join(coder.pack(i) if indices else coder.pack(*i) for i in values)
        binary.extend(b'\0'*(-len(binary)%4))
        views.append(dict(buffer=0,byteOffset=len(binary),byteLength=len(data),target=34963 if indices else 34962))
        binary.extend(data)
        row=dict(bufferView=len(views)-1,componentType=5125 if indices else 5126,count=len(values),type=kind)
        if kind=='VEC3':
            row['min'],row['max']=bounds(values)
        accessors.append(row)
        return len(accessors)-1
    for key in PARTS:
        surface=sections[key]
        name='GH_Shell_'+key
        attrs={
            'POSITION':attribute([(x/100,z/100,y/100) for x,y,z in surface.vertices],'VEC3'),
            'NORMAL':attribute([(x,z,y) for x,y,z in surface.normals],'VEC3'),
            'TEXCOORD_0':attribute(surface.uv,'VEC2'),
        }
        if surface.pane_data:
            attrs['TEXCOORD_1']=attribute(surface.pane_data,'VEC2')
        meshes.append(dict(name=name,primitives=[dict(attributes=attrs,indices=attribute(surface.indices,'SCALAR',True),mode=4)]))
        nodes.append(dict(name=name,mesh=len(meshes)-1))
    binary.extend(b'\0'*(-len(binary)%4))
    document=dict(asset={'version':'2.0','generator':'Brezi garden glasshouse'},scene=0,
                  scenes=[{'nodes':list(range(len(nodes)))}],nodes=nodes,meshes=meshes,
                  accessors=accessors,bufferViews=views,buffers=[{'byteLength':len(binary)}])
    encoded=json.dumps(document,separators=(',',':'),allow_nan=False).encode()
    encoded+=b' '*(-len(encoded)%4)
    data=struct.pack('<4sII',b'glTF',2,28+len(encoded)+len(binary))
    path.write_bytes(data+struct.pack('<I4s',len(encoded),b'JSON')+encoded+
                     struct.pack('<I4s',len(binary),b'BIN\0')+binary)


def prepare(output):
    sections=build()
    folder=Path(output)/'geometry'/'shell'
    folder.mkdir(parents=True,exist_ok=True)
    source=folder/'GardenGlasshouse.glb'
    write_glb(source,sections)
    metrics={}
    for key,mesh in sections.items():
        require(len(mesh.indices)%3==0 and len(mesh.vertices)==len(mesh.normals)==len(mesh.uv),'Malformed shell mesh '+key)
        if PARTS[key]=='glass':
            require(len(mesh.pane_data)==len(mesh.uv) and all(
                -.00001 <= s <= width+.00001 and t >= -.00001 for (s,t),(width,_) in zip(mesh.uv,mesh.pane_data)),
                'Invalid sill-relative glazing coordinates '+key)
        for j in range(0,len(mesh.indices),3):
            ia,ib,ic=mesh.indices[j:j+3]
            a,b,c=(mesh.vertices[i] for i in (ia,ib,ic))
            require(dot(cross(sub(c,a),sub(b,a)),mesh.normals[ia])>1e-8,'Inverted or degenerate '+key+' triangle '+str(j//3))
        metrics[key]=dict(triangles=len(mesh.indices)//3,localBoundsCm=bounds(mesh.vertices))
    return dict(file=str(source.resolve()),parts=metrics,footprintCm=[190,250],eaveCm=EAVE,ridgeCm=RIDGE,
                lawnCm=0.,floorCm=FLOOR,floorToRidgeCm=RIDGE-FLOOR,recessFraction=-FLOOR/(RIDGE-FLOOR),
                exteriorGlassSillCm=GLASS_SILL,clearPortalWidthCm=82.8,clearDoorHeightAboveThresholdCm=HEADER-1.6-(FLOOR+1.11),
                doorAngleDegrees=DOOR_ANGLE,doorOpens='inward',openingRoofAngleDegrees=13)


def load_finishes():
    path=Path(__file__).with_name('garden-greenhouse-finishes.py')
    spec=importlib.util.spec_from_file_location('brezi_glasshouse_finishes',path)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def import_geometry(u, source, parent):
    a=u.EditorAssetLibrary
    pipeline=a.duplicate_asset('/Game/Brezi/Pipeline/GLTFSceneAssets',parent+'/ImportSettings')
    require(pipeline,'Could not create greenhouse geometry import settings')
    pipeline.set_editor_property('use_source_name_for_asset',False)
    mp=pipeline.get_editor_property('mesh_pipeline')
    for key,value in {'combine_static_meshes_behavior':u.InterchangeCombineStaticMeshesBehavior.DO_NOT_COMBINE,
                      'collision':False,'build_nanite':False,'generate_lightmap_u_vs':False}.items():
        mp.set_editor_property(key,value)
    common=pipeline.get_editor_property('common_meshes_properties')
    for key,value in {'remove_degenerates':False,'recompute_normals':False,
                      'recompute_tangents':True,'use_full_precision_u_vs':True}.items():
        common.set_editor_property(key,value)
    materials=pipeline.get_editor_property('material_pipeline')
    materials.set_editor_property('import_materials',False)
    materials.get_editor_property('texture_pipeline').set_editor_property('import_textures',False)
    params=u.ImportAssetParameters()
    for key,value in {'is_automated':True,'force_show_dialog':False,'replace_existing':False,
                      'override_pipelines':[u.SoftObjectPath(pipeline.get_path_name())]}.items():
        params.set_editor_property(key,value)
    manager=u.InterchangeManager.get_interchange_manager_scripted()
    destination=parent+'/Geometry'
    require(manager.import_asset(destination,manager.create_source_data(source),params),'Greenhouse import failed')
    u.AssetRegistryHelpers.get_asset_registry().scan_paths_synchronous([destination],force_rescan=True)
    result={}
    for path in a.list_assets(destination,recursive=True,include_folder=False):
        obj=a.load_asset(path)
        if isinstance(obj,u.StaticMesh):
            matching=[key for key in PARTS if obj.get_name().endswith('GH_Shell_'+key)]
            require(len(matching)==1 and matching[0] not in result,'Unrecognized greenhouse mesh '+obj.get_name())
            result[matching[0]]=obj
    require(set(result)==set(PARTS),'Missing native shell geometry '+str(set(PARTS)-set(result)))
    return result


def apply(u, actors, output, namespace):
    import greenhouse_layout as layout
    info=prepare(output)
    meshes=import_geometry(u,info['file'],namespace+'/Shell')
    finishes=load_finishes().materials(u,namespace)
    origin=layout.world_point(0.,0.,0.)
    rotation=u.Rotator(roll=0.,pitch=0.,yaw=layout.YAW_DEG)
    report={'addedActors':[],'geometry':info,'actors':{},'origin':list(origin),'yaw':layout.YAW_DEG}
    for key,role in PARTS.items():
        mesh=meshes[key]
        metrics=info['parts'][key]
        require(mesh.get_num_triangles(0)==metrics['triangles'],'Unexpected native triangle count '+key)
        box=mesh.get_bounding_box()
        for actual,expected in zip((box.min,box.max),metrics['localBoundsCm']):
            require(all(abs(getattr(actual,axis)-v)<.035 for axis,v in zip('xyz',expected)),
                    'Native basis or placement differs for '+key+' '+str(box)+' vs '+str(expected))
        mat=finishes[role]
        mesh.set_material(0,mat)
        mesh.set_editor_property('has_navigation_data',False)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Could not persist '+key)
        actor=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(*origin),rotation)
        actor.set_actor_label('Sunken garden glasshouse / '+key)
        actor.set_editor_property('tags',['BreziVisualUpgrade20261008',TAG])
        c=actor.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_static_mesh(mesh)
        c.set_material(0,mat)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        if role in ('glass','glass_edge'):
            c.set_editor_property('cast_shadow',False)
            c.set_editor_property('affect_distance_field_lighting',False)
        path=actor.get_path_name()
        report['addedActors'].append(path)
        report['actors'][path]=dict(key=key,mesh=mesh.get_path_name(),material=mat.get_path_name(),role=role)
    return report


def verify(u, actors, report):
    lookup={a.get_path_name():a for a in actors.get_all_level_actors()}
    require(len(report['addedActors'])==len(PARTS),'Missing greenhouse actor manifest')
    for path in report['addedActors']:
        item=report['actors'][path]
        actor=lookup[path]
        c=actor.get_component_by_class(u.StaticMeshComponent)
        require(c.get_editor_property('static_mesh').get_path_name()==item['mesh'] and
                c.get_material(0).get_path_name()==item['material'] and
                c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and
                not c.get_editor_property('can_ever_affect_navigation'),'Saved greenhouse component differs '+path)
        require(TAG in [str(t) for t in actor.get_editor_property('tags')],'Shell tag lost '+path)
        require(all(abs(getattr(actor.get_actor_location(),k)-v)<.03 for k,v in zip('xyz',report['origin'])) and
                abs(math.remainder(actor.get_actor_rotation().yaw-report['yaw'],360))<.01,'Saved greenhouse placement differs '+path)
        if item['role'] in ('glass','glass_edge'):
            require(not c.get_editor_property('cast_shadow'),'Opaque shadow from glazing '+path)
    return dict(verifiedShellActors=len(report['addedActors']),glazingGroups=8)


if __name__=='__main__':
    import sys
    if len(sys.argv)!=3 or sys.argv[1]!='--prepare':
        raise SystemExit('Usage: --prepare <pass-output>')
    print(json.dumps(prepare(sys.argv[2]),indent=2))
