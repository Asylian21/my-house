"""Double-depth wood store for the east fence of the installed C/B/B scene.

All measures are in cm. Local X runs from the open face to the fence, Y points
towards the street. The former centre and yaw belong to the unchanged R4 hull.
"""
from collections import defaultdict
import math
import random

import dom_fittings as fittings

require = fittings.require
Batch = fittings.geo.Batch
OLD = 'BreziFirewoodRack'
TAG = 'BreziWoodStore'
ROOT = (1548.4066009521484, 370.148229598999, 0.)
YAW = -.2099380436959
SIN, COS = math.sin(math.radians(YAW)), math.cos(math.radians(YAW))
POSTS = (-116., 2., 120., 238., 356.)
DECK = 9.
SEED = 440217
VARIANTS = 6
# The new body boxes meet the existing one along its front and street edges.
# No collision is added inside the original store, or in the side passage.
EXTRA = (
    ('Front', (-74., -120., -6.5), (-25., 120., 153.5)),
    ('North', (-74., 120., -6.5), (23., 360., 153.5)),
)


def world(x, y, z):
    return ROOT[0] + x*COS - y*SIN, ROOT[1] + x*SIN + y*COS, z


def top(x):
    return 145. + .074*(x+74.)


def frame():
    """Powder-coated square tube, folded drip edge and raised roof seams."""
    steel = Batch()

    def bar(a, b, edge=.08, role='graphite', pitched=False):
        first = len(steel.vertices)
        steel.box(role, a, b, edge)
        if pitched:
            for i in range(first, len(steel.vertices)):
                x, y, z = steel.vertices[i]
                steel.vertices[i] = (x, y, top(x)+z)

    for y in POSTS:
        for x in (-70., -24., 18.6):
            bar((x-3.68,y-3.68,-6.5), (x+3.68,y+3.68,-5.45), .15)
            bar((x-1.85,y-1.85,-5.45), (x+1.85,y+1.85,top(x)-3.4), .16)
            for s in (-1, 1):
                steel.turn('wire', (x-2.7,y+s*2.7,-5.44), (x-2.7,y+s*2.7,-4.75), .53, 6)
        for z in (4.6, 48., 94., 132.):
            for start,end in ((-68.15,-25.85),(-22.15,16.75)):
                bar((start,y-1.45,z), (end,y+1.45,z+2.9))
            steel.turn('wire', (-72.12,y,z+1.45), (-71.83,y,z+1.45), .52, 8)
        bar((-71.8,y-1.7,-3.9), (20.36,y+1.7,-.38), .12, pitched=True)
    for x in (-70., -54., -38., -24., -10., 4., 18.6):
        bar((x-1.82,-116.,4.7), (x+1.82,356.,DECK), .11)
    for x in (-70., 18.6):
        bar((x-1.79,-117.8,-4.4), (x+1.79,357.8,-.4), .1, pitched=True)
    for z in (26., 70., 113.):
        bar((17.05,-116.,z), (20.15,356.,z+2.45))
    bar((-74.,-120.,-.41), (22.75,360.,.32), .09, pitched=True)
    for x in (-74., 22.15):
        bar((x,-120.,-2.31), (x+.6,360.,.36), .07, pitched=True)
    for i in range(17):
        y = -119.5 + 29.9375*i
        bar((-73.77,y-.44,.32), (22.54,y+.44,1.31), .135, pitched=True)
    return steel


def profile(index):
    """Saw cuts through differently split rounds, rough bark along the arc."""
    rng = random.Random(SEED+index*913)
    cleft = (-.56, -1.72, .82, -.33, 1.09, -.12)[index]
    shoulder = (.60, .16, .89, .32, .51, .28)[index]
    halfwidth = (4.22, 3.75, 4.65, 2.64, 3.57, 4.48)[index]
    split = (0., .95, .18, 1.24, .69, .14)[index]
    ring = [(-halfwidth, -3.1+split), (cleft, -4.5),
            (halfwidth-.35, -3.3+shoulder+split*.8), (5.76, -1.25+shoulder)]
    for j in range(9):
        angle = math.pi*j/8
        side = 6.*math.cos(angle)
        z = .44+4.06*math.sin(angle)
        ring.append((side + (0. if j in (0,8) else rng.uniform(-.135,.135)),
                     z + (0. if j==4 else rng.uniform(-.20,.20))))
    ring.append((-5.7,-1.7+shoulder))
    return ring


def billet(index, coarse=False):
    """A closed split log. UV units are decimetres relative to the pith.

    The same bark remains on the two ends of the outside arc. Changing the UV
    basis at the cleft lets the shader distinguish sawn and split fibres without
    another material section. Each prototype can be turned upside down.
    """
    loop = profile(index)
    if coarse:
        loop = [loop[j] for j in (0,1,3,4,6,8,10,12,13)]
    part = Batch()
    tint = ((.53,.309,.139), (.47,.251,.127), (.42,.225,.096),
            (.57,.346,.166), (.477,.295,.154), (.50,.271,.134))[index]
    core = (loop[1][0], -4.93 - .7*(index%3))

    def face(points, uv, signal, strength=1.):
        n = len(points)
        part.face('case',points)
        part.uv[-n:] = [(a*.1,b*.1) for a,b in uv]
        part.colors[-n:] = [(*(strength*c for c in tint),signal)]*n

    # Short, oblique end cuts leave a chipped chamfer on the sunward face.
    def cut(y,z):
        return -.29 + (.022*math.cos(3.*index))*y + (.041*math.sin(5.*index))*z

    edge = [(cut(y,z)+.29,y,z) for y,z in loop]
    inset = edge if coarse else [(cut(y,z),y*.928,z*.92) for y,z in loop]
    back = [(38.,y,z) for y,z in loop]
    circum = 0.
    for j,a in enumerate(edge):
        k = (j+1)%len(loop)
        bark = 3<=j<7 if coarse else 4<=j<12
        dist = math.dist(loop[j],loop[k])
        u0, u1 = circum, circum + dist
        circum = u1
        face([a,edge[k],back[k],back[j]], [(0.,u0),(0.,u1),(38.,u1),(38.,u0)],
             .85 if bark else .54, .82+.16*math.cos(j*2.29+index))
        if not coarse:
            sawn = [inset[j],inset[k],edge[k],edge[j]]
            face(sawn,[(0.,u0),(0.,u1),(.4,u1),(.4,u0)], .85 if bark else .54, .81)
        cap = [(0. if coarse else cut(0.,0.),0.,0.),inset[k],inset[j]]
        face(cap,[(y-core[0],z-core[1]) for _,y,z in cap],.18)
        end = [(38.,0.,0.),back[j],back[k]]
        face(end,[(y-core[0],z-core[1]) for _,y,z in end],.18,.79)
    return part


def height_span(points, y):
    """Vertical interval occupied by a cleft section at a given lateral cut."""
    hits = []
    for (a,b),(c,d) in zip(points,points[1:]+points[:1]):
        if min(a,c)-1.e-7 <= y <= max(a,c)+1.e-7 and abs(a-c)>1.e-8:
            hits.append(b+(y-a)*(d-b)/(c-a))
    require(hits, 'Invalid section interval')
    return min(hits),max(hits)


def landing_height(shape, lo, hi, under):
    # For piecewise linear boundaries the limiting clearance occurs directly
    # below a vertex. Seat each piece against the deck or a real lower log.
    z = DECK - min(p[1] for p in shape)
    for a,b,section in under:
        if b<=lo or a>=hi:
            continue
        tests = [y for y,_ in shape if a<=y<=b]+[y for y,_ in section if lo<=y<=hi]
        for y in tests:
            z = max(z,height_span(section,y)[1]-height_span(shape,y)[0])
    return z


def stack():
    """Pack the front and back of four bays independently, preserving air gaps."""
    rng = random.Random(SEED)
    loops = [profile(i) for i in range(VARIANTS)]
    records = []
    for bay,(start,end) in enumerate(zip(POSTS,POSTS[1:])):
        for tier,(xmin,limit) in enumerate(((-70.2,139.5),(-22.4,143.0))):
            under = []
            for row in range(23):
                n = rng.choice((8,9,9,10,10))
                weights = [rng.uniform(.8,1.23) for _ in range(n)]
                step = (end-start-4.45)/sum(weights)
                left = start+2.225
                accepted = 0
                for weight in weights:
                    index = rng.randrange(VARIANTS)
                    cell = weight*step
                    sy = (cell-.16)/12.
                    sz = rng.uniform(.86,1.16)
                    roll = (math.pi if rng.random()<.5 else 0.)+rng.uniform(-.105,.105)
                    c,s = math.cos(roll),math.sin(roll)
                    points = [(c*y*sy-s*z*sz,s*y*sy+c*z*sz) for y,z in loops[index]]
                    low,high = min(y for y,_ in points),max(y for y,_ in points)
                    fit = (cell-.17)/(high-low)
                    sy,sz = sy*fit,sz*fit
                    y0 = left + .085 - low*fit
                    shape = [(y0+y*fit,z*fit) for y,z in points]
                    lo,hi = left+.085, left+cell-.085
                    left += cell
                    z0 = landing_height(shape,lo,hi,under)
                    section = [(y,z0+z) for y,z in shape]
                    if max(z for _,z in section)>limit:
                        continue
                    under.append((lo,hi,section))
                    x0 = xmin + rng.uniform(.08,4.35)
                    length = rng.uniform(34.15,39.2)
                    if tier:
                        length = min(length,16.7-x0)
                    records.append(dict(index=index, bay=bay, tier=tier, row=row, position=(x0,y0,z0),
                                        scale=(length/38.,sy,sz), roll=roll))
                    accepted += 1
                if not accepted:
                    break
    return records


def quaternion(roll):
    # Q(fence yaw) * Q(local log roll)
    c,s = math.cos(math.radians(YAW)*.5),math.sin(math.radians(YAW)*.5)
    x,w = math.sin(roll*.5),math.cos(roll*.5)
    return c*x,s*x,s*w,c*w


def transform(u,row):
    result = u.Transform()
    result.set_editor_property('translation',u.Vector(*world(*row['position'])))
    result.set_editor_property('rotation',u.Quat(*quaternion(row['roll'])))
    result.set_editor_property('scale3d',u.Vector(*row['scale']))
    return result


# Centimetre-scaled growth rings, radial checks and sawn fibres blend towards
# their average tone as footprints exceed the width of the corresponding mark.
# PerInstanceRandom varies colour and grain spacing within each prototype.
WOOD = """
float2 p=GrainUV*10.;
float seed=Variation*97.51;
float pix=max(fwidth(p.x),fwidth(p.y));
float fine=1.-smoothstep(.035,.22,pix);
float mid=1.-smoothstep(.11,.64,pix);
float3 wood=Heart.rgb*lerp(.72,1.15,frac(seed*.713));
wood*=lerp(float3(1.,.94,.83),float3(.88,1.02,1.21),frac(seed*.327));
if (Surface < .36) {
    float2 q=p*float2(1.,.94+.10*Variation);
    float r=length(q);
    float phase=seed+q.x*.57+q.y*1.35;
    float run=r+.13*sin(phase)+.051*sin(phase*3.1+q.x*.87);
    float annual=run*(1.71+frac(seed)*.82)+.11*sin(run*2.+seed);
    float latewood=1.-smoothstep(.03,.20,abs(frac(annual)-.5));
    float rays=sin(21.*q.x-11.*q.y+.3*sin(6.*q.x));
    float saw=sin(39.*q.x+5.*q.y+seed);
    float grain=1.+mid*(.095*sin(annual*6.283185)-.23*latewood)+fine*(.044*rays+.061*saw);
    float a=frac(seed+.53)*2.21+.46;
    float b=frac(seed*.53)*2.61+.28;
    float fissure=abs(dot(q,float2(cos(a),-sin(a)))+.052*sin(6.*run+seed));
    float check2=abs(dot(q,float2(cos(b),-sin(b)))+.023*sin(14.*r));
    float crack=(1.-smoothstep(.025,.081+pix*.3,fissure))*smoothstep(2.,6.,r);
    crack=max(crack,(1.-smoothstep(.012,.049+pix*.23,check2))*smoothstep(5.,8.,r));
    float3 age=lerp(float3(.79,.71,.64),float3(1.05,1.08,1.13),smoothstep(2.,8.,run));
    return wood*age*grain*(1.-.78*mid*crack);
}
float fibre=p.y+.15*sin(.87*p.y+seed+.42*p.x)+.05*sin(.92*p.x+seed);
float grain=sin(fibre*22.+.5*sin(p.x*3.1))+.64*sin(fibre*41.+p.x*.33);
if (Surface < .72)
    return wood*(.84+.07*grain*fine+.085*mid*sin(7.*fibre));
float2 t=float2(p.x*.33,fibre*1.67)+seed;
float2 f=frac(t);
f=f*f*(3.-2.*f);
float h=dot(floor(t),float2(11.13,71.19));
float4 hash=frac(sin(h+float4(0.,11.13,71.19,82.32))*1747.27);
float scales=lerp(lerp(hash.x,hash.y,f.x),lerp(hash.z,hash.w,f.x),f.y);
float groove=smoothstep(.18,.67,scales+.22*sin(fibre*9.));
float3 bark=lerp(float3(.062,.041,.025),float3(.185,.146,.119),frac(seed*.84));
return bark*(.95+mid*(groove-.5)*.82+fine*(.089*grain+.091*sin(scales*21.)));
"""

NORMAL = """
float2 p=GrainUV*10.;
float fade=1.-smoothstep(.045,.32,max(fwidth(p.x),fwidth(p.y)));
float angle=p.y*11.+1.7*sin(p.x*.45+Variation*67.);
float relief=sin(angle)+.35*sin(2.4*angle);
if(Surface<.36) return normalize(float3(.023*fade*sin(p.x*32.+p.y),.034*fade*sin(length(p)*21.),1.));
return normalize(float3(.04*fade*sin(p.x*4.+p.y),fade*relief*(Surface>.72 ? .32 : .08),1.));
"""


def materials(u,folder):
    graph = fittings.sibling('visual-upgrade-exterior').Writer(u,folder)
    lib = u.MaterialEditingLibrary
    def new(name):
        mat = u.AssetToolsHelpers.get_asset_tools().create_asset(name,folder,u.Material,u.MaterialFactoryNew())
        require(mat,'Cannot create '+name)
        return mat
    def save(mat):
        errors = list(lib.recompile_material(mat) or [])
        require(not errors,'Wood store graph failed '+str(errors))
        require(u.EditorAssetLibrary.save_loaded_asset(mat,False),'Cannot save '+mat.get_name())

    wood = new('M_SeasonedBeech')
    usage = next(getattr(u.MaterialUsage,k) for k in dir(u.MaterialUsage)
                 if k.replace('_','').upper()=='MATUSAGEINSTANCEDSTATICMESHES')
    lib.set_base_material_usage(wood,usage,True)
    vc = graph.node(wood,'crosscut-cleft-bark',u.MaterialExpressionVertexColor)
    uv = graph.node(wood,'growth-axis',u.MaterialExpressionTextureCoordinate)
    seed = graph.node(wood,'log-seed',u.MaterialExpressionPerInstanceRandom)
    params = {'GrainUV':(uv,''),'Variation':(seed,''),'Surface':(vc,'A')}
    graph.out(graph.custom(wood,'seasoned-wood',WOOD,dict(params,Heart=(vc,'')),3),'BASE_COLOR')
    graph.out(graph.custom(wood,'split-fibre-relief',NORMAL,params,3),'NORMAL')
    graph.out(graph.custom(wood,'porous-bark','return .69+.26*Surface;',{'Surface':(vc,'A')},1),'ROUGHNESS')
    graph.out(graph.scalar(wood,'weathered-fibres',.24),'SPECULAR')
    save(wood)
    require(lib.has_material_usage(wood,usage),'Missing log instancing permutation')
    steel = new('M_WoodStoreAnthracite')
    color = graph.node(steel,'powdercoat-and-bolts',u.MaterialExpressionVertexColor)
    graph.out(color,'BASE_COLOR')
    graph.out(graph.custom(steel,'galvanised-fasteners','return .08+.84*step(.5,Coat);',{'Coat':(color,'A')},1),'METALLIC')
    graph.out(graph.scalar(steel,'satin',.52),'ROUGHNESS')
    save(steel)
    return wood,steel


def add_lod(u,editor,asset,coarse):
    """Distant silhouette retains identical support points and a closed body."""
    buf = u.GeometryScriptSimpleMeshBuffers()
    buf.set_editor_property('vertices',[u.Vector(*v) for v in coarse.vertices])
    buf.set_editor_property('triangles',[u.IntVector(*t) for t in coarse.tris])
    buf.set_editor_property('uv0',[u.Vector2D(*p) for p in coarse.uv])
    buf.set_editor_property('vertex_colors',[u.LinearColor(*v) for v in coarse.colors])
    dyn = u.DynamicMesh()
    u.GeometryScript_MeshEdits.append_buffers_to_mesh(dyn,buf)
    u.GeometryScript_Normals.compute_split_normals(dyn,u.GeometryScriptSplitNormalsOptions(opening_angle_deg=33.),
                                                   u.GeometryScriptCalculateNormalsOptions())
    _,status = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(dyn,asset,
                   u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True),
                   u.GeometryScriptMeshWriteLOD(lod_index=1),False)
    require(status==u.GeometryScriptOutcomePins.SUCCESS,'Cannot author distant billet')
    require(asset.get_num_triangles(1)==len(coarse.tris),'Billet LOD lost its silhouette')
    asset.modify(True)
    require(editor.set_lod_screen_sizes(asset,[1.,.049]),'Could not set billet LOD distance')


def new_actor(u,actors,cls,label,position=(0.,0.,0.),yaw=0.):
    actor = actors.spawn_actor_from_class(cls,u.Vector(*position),u.Rotator(roll=0.,pitch=0.,yaw=yaw))
    require(actor,'Cannot place wood store '+label)
    actor.set_actor_label('Dom / Drevník / '+label)
    actor.set_folder_path('Brezi/Dom2/Weather/WoodStore')
    actor.set_editor_property('tags',[TAG])
    c = actor.get_component_by_class(u.StaticMeshComponent)
    c.set_mobility(u.ComponentMobility.STATIC)
    c.set_collision_profile_name('NoCollision')
    c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    c.set_editor_property('can_ever_affect_navigation',False)
    c.set_editor_property('generate_overlap_events',False)
    c.set_editor_property('affect_distance_field_lighting',False)
    return actor,c


def conceal(c):
    c.modify()
    c.set_visibility(False)
    c.set_hidden_in_game(True)
    for flag in fittings.FLAGS:
        c.set_editor_property(flag,False)
    c.set_editor_property('cast_hidden_shadow',False)


def new_blocker(u,actors,name,a,b):
    center = world(*fittings.geo.midpoint(a,b))
    size = tuple(v-p for p,v in zip(a,b))
    actor,c = new_actor(u,actors,u.StaticMeshActor,'Passage / '+name,center,YAW)
    require(c.set_static_mesh(u.EditorAssetLibrary.load_asset('/Engine/BasicShapes/Cube.Cube')),
            'Missing wood store walking body')
    actor.set_actor_scale3d(u.Vector(*(k/100. for k in size)))
    actor.set_actor_hidden_in_game(True)
    conceal(c)
    c.set_editor_property('can_character_step_up_on',u.CanBeCharacterBase.ECB_NO)
    c.set_collision_profile_name('Custom')
    c.set_collision_enabled(u.CollisionEnabled.QUERY_ONLY)
    c.set_collision_object_type(u.CollisionChannel.ECC_WORLD_STATIC)
    c.set_collision_response_to_all_channels(u.CollisionResponseType.ECR_IGNORE)
    c.set_collision_response_to_channel(u.CollisionChannel.ECC_PAWN,u.CollisionResponseType.ECR_BLOCK)
    return dict(actor=actor.get_path_name(),center=center,size=size,yaw=YAW)


def original_store(u,actors):
    replace = {}
    original_hull = None
    shell = None
    for actor in actors.get_all_level_actors():
        require(not actor.actor_has_tag(TAG),'This map already has an expanded wood store')
        if actor.actor_has_tag('DOM_00652'):
            shell = actor.get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
        if not actor.actor_has_tag(OLD):
            continue
        c = actor.get_component_by_class(u.StaticMeshComponent)
        loc = actor.get_actor_location()
        require(abs(loc.x-ROOT[0])<.01 and abs(loc.y-ROOT[1])<.01,'Source rack has moved')
        if c.get_collision_enabled()!=u.CollisionEnabled.NO_COLLISION:
            require(not original_hull and not c.is_visible() and
                    c.get_collision_enabled()==u.CollisionEnabled.QUERY_ONLY and
                    c.get_collision_response_to_channel(u.CollisionChannel.ECC_PAWN)==u.CollisionResponseType.ECR_BLOCK,
                    'Unexpected wood store collision')
            original_hull = actor.get_path_name()
        else:
            require(c.is_visible() and not c.get_editor_property('hidden_in_game'),'Already hidden firewood')
            mesh = c.get_editor_property('static_mesh')
            require(mesh and '/GardenFirewood/' in mesh.get_path_name(),'Unexpected wood store donor')
            replace[actor.get_path_name()] = c
    require(shell and shell.get_num_sections(0)==1,'Expected single-section Dom mesh donor')
    require(original_hull and len(replace)==6,'Expected six R4 rack visuals and a single walking hull')
    return replace,original_hull,shell


def run(u,namespace):
    folder = namespace.rstrip('/')+'/Weather/WoodStore'
    require(folder=='/Game/Brezi/VisualUpgrade/Dom2/Weather/WoodStore','Unexpected wood store namespace')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    prior,hull,donor = original_store(u,actors)
    tools = fittings.sibling('lawn-geometry')
    editor = tools.static_mesh_subsystem(u)
    tools.finish_static_mesh_compilation(u,synchronous=True)
    records = stack()
    require(len(records)>1000,'Rack underfilled')
    grouped = defaultdict(list)
    for record in records:
        grouped[record['index']].append(record)
    u.EditorAssetLibrary.make_directory(folder)
    wood,steel = materials(u,folder)
    def mesh(name,body,material,low=None):
        value = fittings.create_mesh(u,folder,donor,name,body,material)
        if low:
            add_lod(u,editor,value,low)
        value.set_material(0,material)
        value.set_editor_property('has_navigation_data',False)
        u.EditorAssetLibrary.set_metadata_tag(value,'BreziGeneratedBy','scripts/unreal/dom_woodpile.py')
        require(u.EditorAssetLibrary.save_loaded_asset(value,False),'Could not save '+name)
        require(value.get_num_sections(0)==1 and value.get_num_triangles(0)==len(body.tris),'Invalid rack mesh '+name)
        return value

    structure = mesh('WoodStore',frame(),steel)
    rack,c = new_actor(u,actors,u.StaticMeshActor,'Stojan a strecha',ROOT,YAW)
    require(c.set_static_mesh(structure),'Could not install roof')
    c.set_material(0,steel)
    cls = u.load_class(None,'/Script/BreziTwin.BreziVegetationPatch')
    require(cls,'Missing native HISM host')
    groups = []
    for i in range(VARIANTS):
        master = mesh('SplitLog_%02d'%i,billet(i),wood,billet(i,True))
        actor,c = new_actor(u,actors,cls,'Štiepané drevo %02d'%(i+1))
        require(actor.set_detail_density_scaling(False),'Wood cannot be thinned with foliage density')
        require(c.set_static_mesh(master),'Cannot bind split log prototype')
        c.set_material(0,wood)
        c.set_editor_property('visible_in_ray_tracing',False)
        items = [transform(u,row) for row in grouped[i]]
        require(list(c.add_instances(items,True,True,False))==list(range(len(items))),'Incomplete firewood batch')
        actor.synchronize_instance_bounds()
        require(c.get_instance_count()==len(items),'Firewood instance count changed')
        groups.append(dict(actor=actor.get_path_name(),count=len(items),mesh=master.get_path_name(),
                           triangles=[master.get_num_triangles(level) for level in (0,1)]))
    boxes = [new_blocker(u,actors,*box) for box in EXTRA]
    for component in prior.values():
        conceal(component)
    return dict(originalBody=hull,retiredRenderers=sorted(prior),originCm=ROOT,yaw=YAW,additionalBodies=boxes,
                frameActor=rack.get_path_name(),frameMesh=structure.get_path_name(),instances=groups,
                billets=len(records),bays=4,rowsDeep=2,materials=[wood.get_path_name(),steel.get_path_name()])
