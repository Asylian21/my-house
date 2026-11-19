"""Lawn-level kitchen garden with a recessed stone aisle and a three-riser entry.

Coordinates use centimetres in the greenhouse frame, with the entrance at Y=-125.
Existing CC0 gravel, granite and farm-soil scans and both Poly Haven props are
shared with the installed scene. The small geometry is baked into one mesh per finish.
"""
import importlib.util
import json
import math
from pathlib import Path
import random

TAG = 'BreziKitchenGardenBeds'
PAD = (-102., -181., 102., 132.)
APPROACH = (-52., -232., 52., -181.)
BED_IN, BED_OUT, BED_FRONT, BED_REAR = 49.15, 93.8, -123., 121.5
AISLE_HALF, AISLE_REAR, AISLE_Z = 41.4, 120.8, -48.
RETAIN_OUT = 49.4
APRON_Z = .30
ENTRY_STONE_TOP = .80
POT = (77., -143.)
CAN = (72., -167.)
# Each planted crown lies at lawn level, including the two low trailing melon vines.
PLANT_ROOTS = (
    (-60.8,-76.),(-59.1,-23.),(-60.8,33.),(-59.1,89.),
    (64.1,-74.),(62.7,-22.),(64.1,34.),(62.7,89.),
    (82.,-50.),(82.,16.),(82.,78.),(-79.,-113.),(76.,-112.),
)
PROPS = '/Game/Brezi/NeighborProps20261002R39'
GROUND = '/Game/Brezi/VisualUpgrade/ExteriorPhoto/GardenGround/'
MATERIALS = {
    'Masonry': GROUND + 'M_step_M_MAT_0112',
    'Mortar': GROUND + 'M_step_M_MAT_0112',
    'Compost': '/Game/Brezi/Exterior20260926/Materials/M_context_garden_soil',
    'Gravel': GROUND + 'M_gravel_M_MAT_0115',
    'Treads': GROUND + 'M_step_M_MAT_0112',
}
LABELS = {
    'Masonry': 'Kitchen garden · stone retaining walls',
    'Mortar': 'Kitchen garden · recessed mortar joints',
    'Compost': 'Kitchen garden · cultivated soil',
    'Gravel': 'Kitchen garden · compacted gravel apron',
    'Treads': 'Kitchen garden · stone aisle',
    'Chives': 'Kitchen garden · fresh chives',
}


def module(filename):
    spec = importlib.util.spec_from_file_location(filename.replace('-', '_'), Path(__file__).with_name(filename+'.py'))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def require(value, message):
    if not value:
        raise RuntimeError(message)


class Part:
    """Independent flat polygons except where a continuous smooth surface is supplied."""
    def __init__(self, key):
        self.row = dict(id='Garden'+key, verticesCm=[], indices=[], uvs=[])

    def surface(self, vertices, faces, uvs=None):
        start = len(self.row['verticesCm'])
        self.row['verticesCm'].extend(vertices)
        self.row['uvs'].extend(uvs if uvs is not None else [(p[0]/100, p[1]/100) for p in vertices])
        # Native space is left handed. The rural GLB writer computes normals in
        # that convention, so supply clockwise triangles for outward normals.
        for face in faces:
            for i in range(1, len(face)-1):
                self.row['indices'].extend((start+face[0],start+face[i+1],start+face[i]))

    def face(self, vertices, uvs=None):
        if uvs is None:
            a,b,c = vertices[:3]
            ab = tuple(b[i]-a[i] for i in range(3))
            ac = tuple(c[i]-a[i] for i in range(3))
            n = (ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0])
            axis = max(range(3),key=lambda i:abs(n[i]))
            uvs = [(p[(axis+1)%3]/100,p[(axis+2)%3]/100) for p in vertices]
        self.surface(vertices, [list(range(len(vertices)))], uvs)


def stone_block(part, x0, x1, y0, y1, bottom, top, bevel):
    """Small arris on horizontal and vertical edges of a sawn mineral unit."""
    def outline(inset,z):
        xa,xb,ya,yb = x0+inset,x1-inset,y0+inset,y1-inset
        r = bevel*(1.-.4*inset/bevel)
        return [(xa+r,ya,z),(xb-r,ya,z),(xb,ya+r,z),(xb,yb-r,z),
                (xb-r,yb,z),(xa+r,yb,z),(xa,yb-r,z),(xa,ya+r,z)]
    rings = (outline(bevel,bottom),outline(0,bottom+bevel),
             outline(0,top-bevel),outline(bevel,top))
    for low, high in zip(rings,rings[1:]):
        for i in range(8):
            k = (i+1)%8
            part.face((low[i],low[k],high[k],high[i]))
    part.face(rings[-1])


def horizontal(part,x0,x1,y0,y1,z):
    part.face(((x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)))


def retaining_walls(parts,rng):
    # Two running-bond courses, a deeper buried footing, and a low coping flush
    # with the cultivated soil. Recessed mortar is visible only through joints.
    for side in (-1.,1.):
        def faces(inner,outer):
            return sorted((side*inner,side*outer))
        inner,outer = faces(AISLE_HALF+.65,RETAIN_OUT-.15)
        stone_block(parts['Mortar'],inner,outer,-213.,121.4,-50.,.35,.15)
        for row,(z0,z1) in enumerate(((-50.,-26.3),(-25.65,-3.3),(-2.8,1.15))):
            start = -213.
            first = (21.+side*2.) if row%2 else (43.+side*5.)
            while start < 121.39:
                end = min(121.4, start+first)
                if 0.<121.4-end<17.5:
                    end = 121.4
                # The top units have weathered, eased edges and project only 2 mm.
                inner_edge = AISLE_HALF if row==2 else AISLE_HALF+rng.uniform(.11,.29)
                a,b = faces(inner_edge,RETAIN_OUT)
                stone_block(parts['Masonry'],a,b,start+.16,end-.16,z0,z1,.20 if row==2 else .13)
                start=end
                first=rng.uniform(38.,54.)


def soil_level(x,y):
    # Gently broken-up earth, with a level planting collar actually touching
    # each crop at lawn grade. This continuous profile also seats the loose clods.
    near = min(math.hypot(x-u,y-v) for u,v in PLANT_ROOTS)
    free = max(0., min(1.,(near-5.)/8.))
    free *= free*(3.-2.*free)
    height = (.40*math.sin(.18*x+.072*y)+.26*math.sin(.184*y-.087*x+.4)
              +.22*math.cos(.29*x+.36*y+1.7)+.105*math.sin(.52*x-.47*y))
    return height*free


def soil_surface(part,limits):
    x1,y1,x2,y2 = limits
    nx,ny = 20,85
    points,faces = [],[]
    rng = random.Random(round(x1*10))
    for j in range(ny+1):
        for i in range(nx+1):
            x = x1+(x2-x1)*i/nx+(rng.uniform(-.46,.46) if 0<i<nx else 0.)
            y = y1+(y2-y1)*j/ny+(rng.uniform(-.46,.46) if 0<j<ny else 0.)
            points.append((x,y,soil_level(x,y)))
    for j in range(ny):
        for i in range(nx):
            a=j*(nx+1)+i
            b,c,d = a+1,a+nx+2,a+nx+1
            faces.extend(((a,b,c),(a,c,d)) if (i+j)%2 else ((a,b,d),(b,c,d)))
    part.surface(points,faces)


def beds(parts, rng):
    retaining_walls(parts,rng)
    for sign in (-1.,1.):
        x1,x2 = sorted((BED_IN*sign,BED_OUT*sign))
        y1,y2 = BED_FRONT,BED_REAR
        soil_surface(parts['Compost'],(x1,y1,x2,y2))
        for _ in range(120):
            x,y = rng.uniform(x1+1.2,x2-1.2), rng.uniform(y1+1.2,y2-1.2)
            low_bump(parts['Compost'],rng,x,y,soil_level(x,y)-.075,rng.uniform(.19,1.17),
                     rng.uniform(.17,.78),rng.uniform(.22,.72))


def low_bump(part, rng, x, y, z, rx, ry, height):
    sides = 7
    angle = rng.uniform(0,math.tau)
    c,s = math.cos(angle),math.sin(angle)
    points = []
    for i in range(sides):
        a = math.tau*i/sides
        v,w = rx*math.cos(a)*rng.uniform(.86,1.1),ry*math.sin(a)*rng.uniform(.86,1.1)
        points.append((x+c*v-s*w,y+s*v+c*w,z))
    points.append((x+rx*.13,y+ry*.14,z+height))
    part.surface(points,[(i,(i+1)%sides,sides) for i in range(sides)])


def paved_aisle(parts,rng):
    gravel, treads = parts['Gravel'], parts['Treads']
    # Separate grade-level shoulders around the glass and around the exterior
    # stair. This mesh has no face spanning the excavated aisle or cultivated soil.
    patches = [
        (-102.,-93.4,-122.5,132.),(93.4,102.,-122.5,132.),
        (-93.4,93.4,122.2,132.),
        (-102.,-49.2,-181.,-122.5),(49.2,102.,-181.,-122.5),
        (-52.,-49.2,-213.,-181.),(49.2,52.,-213.,-181.),
        (-52.,-41.4,-224.,-213.),(41.4,52.,-224.,-213.),
        (-52.,52.,-232.,-224.),
    ]
    for x0,x1,y0,y1 in patches:
        horizontal(gravel,x0,x1,y0,y1,APRON_Z)
        for _ in range(round((x1-x0)*(y1-y0)/60.)):
            x,y = rng.uniform(x0+.6,x1-.6),rng.uniform(y0+.6,y1-.6)
            low_bump(gravel,rng,x,y,APRON_Z-.04,rng.uniform(.2,.72),rng.uniform(.2,.55),rng.uniform(.08,.25))
    horizontal(gravel,-AISLE_HALF,AISLE_HALF,-224.,-213.,APRON_Z)

    # The outward-facing approach stays at lawn level. Each inner riser faces
    # the lower yard, so its full sixteen centimetres are visible from inside.
    # The outermost stone is bedded above the intact parcel and gravel by
    # five millimetres, including its bevel. Walk contact stays at lawn datum.
    x0,x1 = -AISLE_HALF-.10,AISLE_HALF+.10
    for start,end,top in ((-224.,-213.,ENTRY_STONE_TOP),(-213.,-181.,-16.),(-181.,-149.,-32.)):
        stone_block(treads,x0,x1,start,end,top-16.7,top,.22)
    # All level floor treads, including the lower landing, sit in compacted
    # screenings. Flat stone, fine joints and the hidden walk proxy share datum.
    horizontal(gravel,x0,x1,-149.,AISLE_REAR,AISLE_Z-.28)
    ranges = [(-148.9,-125.),(-124.2,-85.),(-84.1,-45.),(-44.2,-4.),
              (-3.2,39.),(39.8,78.3),(79.1,AISLE_REAR)]
    for j,(front,rear) in enumerate(ranges):
        seam = -12. if j%2 else 9.
        for xa,xb in ((x0+.36,seam-.32),(seam+.32,x1-.36)):
            stone_block(treads,xa,xb,front,rear,AISLE_Z-2.6,AISLE_Z,.18)


def chives(parts,rng):
    x,y = POT
    ground = APRON_Z+20.55
    pot_soil = [(x+11.45*math.cos(math.tau*i/48),y+11.45*math.sin(math.tau*i/48),ground)
                for i in range(48)]
    parts['Compost'].face(pot_soil)
    # Clusters share bulbs, then separate into bent, tubular allium blades.
    for cluster in range(18):
        theta = cluster*2.39996
        spread = 7.3*math.sqrt((cluster+.2)/18)
        cx,cy = x+spread*math.cos(theta),y+spread*math.sin(theta)
        for _ in range(rng.randint(5,9)):
            t = rng.uniform(0,math.tau)
            reach = rng.uniform(2.9,11.2)
            height = rng.uniform(12.5,26.8)
            radius = rng.uniform(.105,.215)
            tone = rng.random()
            vertices,uvs,faces = [], [], []
            px,py = cx+rng.uniform(-.4,.4),cy+rng.uniform(-.4,.4)
            for j in range(8):
                f = j/7
                delta = reach*(.23*f+.77*f*f)
                rad = radius*max(.028,1-f**3.2)
                z = ground-.14+height*(f-.115*f**3)
                for k in range(6):
                    phi = math.tau*k/6
                    vertices.append((px+math.cos(t)*delta+math.cos(phi)*rad,
                                     py+math.sin(t)*delta+math.sin(phi)*rad,z))
                    uvs.append((tone*.985+.012*k/6,f))
            for j in range(7):
                for k in range(6):
                    k2=(k+1)%6
                    faces.append((j*6+k,j*6+k2,(j+1)*6+k2,(j+1)*6+k))
            parts['Chives'].surface(vertices,faces,uvs)


def prepare(output):
    folder = Path(output)/'assets/greenhouse-beds'
    folder.mkdir(parents=True,exist_ok=True)
    parts = {key:Part(key) for key in LABELS}
    rng = random.Random(60121811)
    beds(parts,rng)
    paved_aisle(parts,rng)
    chives(parts,rng)
    rows = [part.row for part in parts.values()]
    module('rural-import').write_glb(folder/'GardenBeds.glb',dict(meshes=rows))
    data = {}
    for key,part in parts.items():
        points = part.row['verticesCm']
        bounds = [[op(p[i] for p in points) for i in range(3)] for op in (min,max)]
        data[key] = dict(id=part.row['id']+'_LOD0',triangles=len(part.row['indices'])//3,bounds=bounds)
    (folder/'geometry.json').write_text(json.dumps(data,indent=2)+'\n')
    return folder,data


def import_geometry(u,parent,glb,geometry):
    assets = u.EditorAssetLibrary
    pipeline = assets.duplicate_asset('/Game/Brezi/Pipeline/GLTFSceneAssets',parent+'/ImportSettings')
    require(pipeline,'Could not create garden-bed import settings')
    pipeline.set_editor_property('use_source_name_for_asset',False)
    mesh_pipeline = pipeline.get_editor_property('mesh_pipeline')
    for key,value in dict(combine_static_meshes_behavior=u.InterchangeCombineStaticMeshesBehavior.DO_NOT_COMBINE,
                          collision=False,build_nanite=False,generate_lightmap_u_vs=False).items():
        mesh_pipeline.set_editor_property(key,value)
    common = pipeline.get_editor_property('common_meshes_properties')
    for key,value in dict(remove_degenerates=False,recompute_normals=False,recompute_tangents=True,use_full_precision_u_vs=True).items():
        common.set_editor_property(key,value)
    material = pipeline.get_editor_property('material_pipeline')
    material.set_editor_property('import_materials',False)
    material.get_editor_property('texture_pipeline').set_editor_property('import_textures',False)
    params = u.ImportAssetParameters()
    for key,value in dict(is_automated=True,force_show_dialog=False,replace_existing=False,
                          override_pipelines=[u.SoftObjectPath(pipeline.get_path_name())]).items():
        params.set_editor_property(key,value)
    manager = u.InterchangeManager.get_interchange_manager_scripted()
    dst = parent+'/Geometry'
    require(manager.import_asset(dst,manager.create_source_data(str(glb)),params),'Garden-bed geometry import failed')
    u.AssetRegistryHelpers.get_asset_registry().scan_paths_synchronous([dst],force_rescan=True)
    meshes = [m for path in assets.list_assets(dst,recursive=True,include_folder=False)
              if isinstance(m:=assets.load_asset(path),u.StaticMesh)]
    result = {}
    for key,row in geometry.items():
        matches = [m for m in meshes if row['id'] in m.get_name() or m.get_name()=='Garden'+key]
        require(len(matches)==1,'Missing imported garden bed mesh '+key+' in '+str([m.get_name() for m in meshes]))
        mesh = matches[0]
        box = mesh.get_bounding_box()
        dims = [[p.x,p.y,p.z] for p in (box.min,box.max)]
        require(all(abs(a-b)<.08 for side,expected in zip(dims,row['bounds']) for a,b in zip(side,expected)),
                'Native position differs for '+key+' '+str(dims))
        require(mesh.get_num_triangles(0)==row['triangles'],'Unexpected native triangle count for '+key)
        result[key] = mesh
    return result


def chive_material(u,parent):
    graph = module('visual-upgrade-exterior').Writer(u,parent)
    asset_tools = u.AssetToolsHelpers.get_asset_tools()
    m = asset_tools.create_asset('M_Chives',parent,u.Material,u.MaterialFactoryNew())
    require(m,'Could not build chive leaf material')
    uv = graph.node(m,'blade-age-and-height',u.MaterialExpressionTextureCoordinate)
    tint = graph.custom(m,'allium-cuticle',
                        'float3 leaf=lerp(float3(.036,.100,.031),float3(.106,.218,.091),UV.x);'
                        'return lerp(float3(.050,.074,.024),leaf,smoothstep(0.,.29,UV.y))'
                        '*lerp(.82,1.13,UV.y);',{'UV':(uv,'')},3)
    graph.out(tint,'BASE_COLOR')
    graph.out(graph.scalar(m,'bloom-on-surface',.57),'ROUGHNESS')
    graph.out(graph.scalar(m,'cuticle-reflection',.34),'SPECULAR')
    require(not u.MaterialEditingLibrary.recompile_material(m) and u.EditorAssetLibrary.save_loaded_asset(m,False),
            'Cannot compile or save the chive material')
    return m


def substrate_finishes(u,parent,materials,layout):
    ground = module('exterior-photo-ground')
    context = ground.Finishes(u,parent)
    g = context.graph
    assets = u.EditorAssetLibrary
    cx,cy,_ = layout.world_point(0.,0.,0.)
    c = math.cos(math.radians(layout.YAW_DEG))
    s = math.sin(math.radians(layout.YAW_DEG))
    coords = f'''float2 d=P.xy-float2({cx:.5f},{cy:.5f});
return float2(dot(d,float2({c:.10f},{s:.10f})),dot(d,float2({-s:.10f},{c:.10f})));'''
    # Irrigate by plant rather than shading the entire box as wet. Grit around
    # the collar breaks the boundary and the watered patches diffuse into dry soil.
    root_distances = '\n'.join(
        f'd=min(d,length((q-float2({x:.3f},{y:.3f}))*float2(.98,.85))/{scale:.3f});'
        for (x,y),scale in zip(PLANT_ROOTS,(1.02,.91,1.09,.98,.88,1.13,.94,1.03,.91,.96,.84,1.10,1.12)))
    moisture_code = ground.NOISE + '''
float2 q=Q+float2(n.value(Q/5.8+9.)-.5,n.value(Q/6.4-2.)-.5)*3.8;
float d=1000.;''' + root_distances + '''
float coarse=n.value(Q/19.+3.8);
float wet=(1.-smoothstep(3.4,14.8,d+(coarse-.5)*4.5));
float mask=saturate(wet*.83+.19*(1.-smoothstep(2.,9.,d)));
return float2(mask,.67*coarse+.33*n.value(Q/4.1+.72));'''
    for key,name in (('Compost','M_WorkedKitchenGardenSoil'),('Gravel','M_CompactedGardenGravel'),
                     ('Treads','M_GardenGraniteTreads'),('Masonry','M_SunkenCourseStone'),
                     ('Mortar','M_SunkenLimeMortar')):
        m = assets.duplicate_asset(materials[key].get_path_name(),parent+'/'+name)
        require(m,'Could not duplicate '+key+' garden surface')
        pos = g.node(m,'position-centimetres',u.MaterialExpressionWorldPosition)
        local = g.custom(m,'bed-local-centimetres',coords,{'P':(pos,'')},2)
        q = {'Q':(local,'')}
        color,rough = g.input(m,'BASE_COLOR'),g.input(m,'ROUGHNESS')
        if key=='Compost':
            water = g.custom(m,'irrigation-at-stems',moisture_code,q,2)
            response = g.custom(m,'worked-soil-and-moisture',
                '''float3 dry=Source*float3(.54,.60,.68)*(.88+.23*Soil.y);
float3 damp=dry*float3(.53,.58,.63);
return lerp(dry,damp,Soil.x);''',{'Source':color,'Soil':(water,'')},3)
            micro = g.custom(m,'moist-and-dry-soil-roughness',
                'return clamp(R*(.97-.17*Soil.x)+.017*Soil.y,.51,.98);',{'R':rough,'Soil':(water,'')},1)
        elif key=='Gravel':
            # Packed mineral fines on the outside edge have their own colour;
            # the lawn cards are clipped to the full footprint of these shoulders.
            edge = g.custom(m,'compacted-margin',ground.NOISE+'''
float apron=min(min(Q.x+102.,102.-Q.x),min(Q.y+181.,132.-Q.y));
float entry=min(min(Q.x+52.,52.-Q.x),min(Q.y+232.,-155.-Q.y));
float rim=max(apron,entry);
float broad=n.value(Q/10.+7.);
float grit=n.value(Q/.91+4.);
float loam=(1.-smoothstep(1.5,9.5,rim-5.*(broad-.5)))*(.51+.42*grit);
return float2(loam,.48*broad+.52*n.value(Q/29.+6.));''',q,2)
            soil_uv = g.custom(m,'fine-soil-coordinate','return Q/142.+float2(.24,.67);',q,2)
            earth = context.sample(m,ground.FARM_SOIL,'albedo',soil_uv)
            response = g.custom(m,'buff-crushed-aggregate',
                '''float3 aggregate=Source*float3(.53,.48,.395)*(.83+.28*Edge.y);
return lerp(aggregate,Earth*float3(.53,.59,.62),saturate(.055+.085*Edge.y+.76*Edge.x));''',
                {'Source':color,'Earth':(earth,'RGB'),'Edge':(edge,'')},3)
            micro = g.custom(m,'packed-stone-roughness',
                'return clamp(.08+.86*R+.06*Edge.x,.53,.99);',{'R':rough,'Edge':(edge,'')},1)
            m.set_editor_property('blend_mode',u.BlendMode.BLEND_OPAQUE)
        elif key in ('Masonry','Mortar'):
            h = g.custom(m,'height-above-aisle',
                         f'return P.z-({layout.world_point(0.,0.,AISLE_Z)[2]:.4f});',{'P':(pos,'')},1)
            if key=='Masonry':
                code = ground.NOISE+'''float grain=dot(Source,float3(.2126,.7152,.0722));
float wet=(1.-smoothstep(1.,15.,H+4.*n.value(Q/12.)))*.28;
float wear=.91+.16*n.value(float2(Q.y*.049,H*.061));
return lerp(grain.xxx,Source,.40)*float3(.54,.49,.408)*wear*(1.-wet);'''
            else:
                code = '''float grain=dot(Source,float3(.2126,.7152,.0722));
return (grain*.25+.035)*float3(.66,.61,.53)*(.86+.14*saturate(H/28.));'''
            response = g.custom(m,'sawn-stone' if key=='Masonry' else 'lime-mortar',code,
                                {**q,'Source':color,'H':(h,'')},3)
            micro = g.custom(m,'mineral-surface-roughness','return clamp(.23+.70*R,.58,.98);',{'R':rough},1)
        else:
            # Quarry-grey speckled treads are darker than pale screenings; keep
            # the existing measured granite height/normal and grain responses.
            response = g.custom(m,'quarry-grey-granite',ground.NOISE+'''
float dusty=n.value(Q/14.+float2(-.8,3.));
return Source*lerp(float3(.287,.303,.316),float3(.345,.349,.347),dusty);''',
                                 {**q,'Source':color},3)
            micro = g.custom(m,'honed-stone-roughness','return .13+.78*R;',{'R':rough},1)
        g.out(response,'BASE_COLOR')
        g.out(micro,'ROUGHNESS')
        require(not u.MaterialEditingLibrary.recompile_material(m) and assets.save_loaded_asset(m,False),
                'Could not save greenhouse substrate '+key)
        materials[key] = m


def apply(u,actors,output,namespace):
    import greenhouse_layout as layout
    folder,geometry = prepare(output)
    parent = namespace.rstrip('/')+'/Beds'
    meshes = import_geometry(u,parent,folder/'GardenBeds.glb',geometry)
    materials = {key:u.EditorAssetLibrary.load_asset(path) for key,path in MATERIALS.items()}
    materials['Chives'] = chive_material(u,parent)
    require(all(materials.values()),'Missing a native garden finish')
    substrate_finishes(u,parent,materials,layout)
    report = dict(addedActors=[],placements=[],geometry=geometry,soilTopCm=0.,
                  bedFootprintsCm=[[-BED_OUT,BED_FRONT,-BED_IN,BED_REAR],[BED_IN,BED_FRONT,BED_OUT,BED_REAR]],
                  gravelFootprintCm=PAD, entryApronCm=APPROACH, aisleWidthCm=2*AISLE_HALF,
                  aisleFloorCm=AISLE_Z,descentCm=[[-213.,-16.],[-181.,-32.],[-149.,AISLE_Z]],
                  plantedRootsCm=list(PLANT_ROOTS))

    def place(label,mesh,material,local=(0,0,0),angle=0.):
        origin = layout.world_point(*local)
        rot = u.Rotator(roll=0.,pitch=0.,yaw=layout.YAW_DEG+angle)
        actor = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(*origin),rot)
        actor.set_actor_label(label)
        actor.set_editor_property('tags',['BreziVisualUpgrade20261008',TAG])
        component = actor.get_component_by_class(u.StaticMeshComponent)
        component.set_mobility(u.ComponentMobility.STATIC)
        component.set_static_mesh(mesh)
        component.set_material(0,material)
        component.set_collision_profile_name('NoCollision')
        component.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        component.set_editor_property('generate_overlap_events',False)
        component.set_editor_property('can_ever_affect_navigation',False)
        report['addedActors'].append(actor.get_path_name())
        report['placements'].append(dict(actor=actor.get_path_name(),label=label,local=list(local),
                                         origin=list(origin),yaw=layout.YAW_DEG+angle,
                                         mesh=mesh.get_path_name(),material=material.get_path_name()))

    for key,mesh in meshes.items():
        place(LABELS[key],mesh,materials[key])
    for name,label,center,angle in (
        ('planter_pot_clay','Kitchen garden · terracotta pot',POT,11.),
        ('watering_can_metal_01','Kitchen garden · galvanised watering can',CAN,79.)):
        mesh = u.EditorAssetLibrary.load_asset(PROPS+'/Geometry/StaticMeshes/'+name+'_part_0')
        material = u.EditorAssetLibrary.load_asset(PROPS+'/'+name+'/Materials/M_'+name)
        require(mesh and material,'Missing source CC0 prop '+name)
        box = mesh.get_bounding_box()
        cx,cy = (box.min.x+box.max.x)/2,(box.min.y+box.max.y)/2
        c,s = math.cos(math.radians(angle)),math.sin(math.radians(angle))
        place(label,mesh,material,(center[0]-cx*c+cy*s,center[1]-cx*s-cy*c,APRON_Z-box.min.z),angle)
    return report


def verify(u,actors,report):
    known = {a.get_path_name():a for a in actors.get_all_level_actors()}
    require(len(report['addedActors'])==len(LABELS)+2,'Incomplete greenhouse beds')
    for row in report['placements']:
        actor = known[row['actor']]
        c = actor.get_component_by_class(u.StaticMeshComponent)
        v = actor.get_actor_location()
        require(actor.actor_has_tag(TAG) and actor.get_actor_label()==row['label']
                and c.get_editor_property('static_mesh').get_path_name()==row['mesh']
                and c.get_material(0).get_path_name()==row['material']
                and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION
                and not c.get_editor_property('can_ever_affect_navigation') and not c.get_editor_property('generate_overlap_events')
                and math.dist((v.x,v.y,v.z),row['origin'])<.04
                and abs((actor.get_actor_rotation().yaw-row['yaw']+180)%360-180)<.02,
                'Saved kitchen garden placement differs: '+row['label'])
    require(report['soilTopCm']==0. and report['aisleFloorCm']==-48.
            and all(soil_level(x,y)==0. for x,y in report['plantedRootsCm']),
            'Garden planting collars or sunken aisle differ from the lawn datum')
    return dict(verifiedActors=len(report['placements']),soilSurfaceCm=0.,aisleWidthCm=2*AISLE_HALF,
                aisleFloorCm=AISLE_Z,plantedCrownsAtGrade=len(PLANT_ROOTS))


if __name__=='__main__':
    import sys
    _,records = prepare(sys.argv[1])
    print(json.dumps(records,indent=2))
