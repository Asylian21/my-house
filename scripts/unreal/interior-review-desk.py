"""A compact wireless keyboard and wheel mouse on the source office desktop, in one draw."""
from importlib import util
import json
import math
from pathlib import Path


HERE = Path(__file__).resolve().parent
ATLAS = HERE/'interior-review-assets'/'desk-key-legends.png'
TAG = 'BreziOfficePeripherals20261119'
PITCH = 1.90
COLS, ROWS = 16, 8
ROWS_OF_KEYS = [
    [('Esc',1.25), *[(f'F{i}',1.) for i in range(1,13)], ('Del',1.25)],
    [('~',1.), *[(s,1.) for s in '1234567890-='], ('Back',2.), ('Home',1.)],
    [('Tab',1.5), *[(s,1.) for s in 'QWERTZUIOP[]'], ('\\',1.5), ('PgUp',1.)],
    [('Caps',1.75), *[(s,1.) for s in "ASDFGHJKL;'"], ('Enter',2.25), ('PgDn',1.)],
    [('Shift',2.25), *[(s,1.) for s in 'YXCVBNM,./'], ('Shift',1.75), ('↑',1.), ('End',1.)],
    [('Ctrl',1.25),('Fn',1.25),('Alt',1.25),('',6.25),('Alt',1.),('Fn',1.),('Ctrl',1.),('←',1.),('↓',1.),('→',1.)],
]
LABELS = sorted({s for row in ROWS_OF_KEYS for s,_ in row if s})
# All surfaces use one small color texture. The last row holds uniform finish swatches.
COLORS = {'cap':(77,80,84),'base':(98,102,108),'gap':(32,34,37),'mouse':(74,78,83),'wheel':(41,43,46),'tread':(56,59,63)}
SWATCH = {name:i for i,name in enumerate(COLORS)}


def require(ok,message):
    if not ok:
        raise RuntimeError(message)


def sibling(name):
    spec=util.spec_from_file_location(name.replace('-','_'), HERE/(name+'.py'))
    m=util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def make_atlas():
    from PIL import Image, ImageDraw, ImageFont
    image=Image.new('RGB',(1024,512),COLORS['cap'])
    draw=ImageDraw.Draw(image)
    for i, label in enumerate(LABELS):
        x, y = i%COLS*64,i//COLS*64
        size=18 if len(label)<=1 else 13 if len(label)<=3 else 11
        face=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',size=size)
        draw.text((x+32,y+30),label,font=face,anchor='mm',fill=(225,226,225),stroke_width=0)
    for name,i in SWATCH.items():
        draw.rectangle((i*64,448,i*64+63,511),fill=COLORS[name])
    ATLAS.parent.mkdir(exist_ok=True)
    image.save(ATLAS,optimize=True)


def swatch(name):
    return ((SWATCH[name]+.5)/COLS,7.5/ROWS)


def perimeter(cx,cy,hx,hy,radius,steps):
    pts=[]
    for x,y,a in ((cx+hx-radius,cy-hy+radius,-math.pi/2),
                  (cx+hx-radius,cy+hy-radius,0.),(cx-hx+radius,cy+hy-radius,math.pi/2),
                  (cx-hx+radius,cy-hy+radius,math.pi)):
        for i in range(steps+1):
            t=a+i*math.pi*.5/steps
            pts.append((x+radius*math.cos(t),y+radius*math.sin(t)))
    return pts


def full_surface(part, rings, shade):
    n=len(rings[0])
    verts=[p for ring in rings for p in ring]
    faces=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j)
           for i in range(len(rings)-1) for j in range(n)]
    part.surface(verts,faces,[swatch(shade)]*len(verts))


def slab(part,x,y,w,h,base,top,radius,bevel,shade,label=None):
    rings=[]
    for inset,z in ((bevel,base),(0.,base+bevel),(0.,top-bevel),(bevel,top)):
        rings.append([(a,b,z) for a,b in perimeter(x,y,w/2-inset,h/2-inset,radius-inset,2)])
    full_surface(part,rings,shade)
    top_ring=rings[-1]
    if label:
        i=LABELS.index(label)
        uvs=[((i%COLS+.5+(px-x)/w*.88)/COLS,(i//COLS+.5+(py-y)/h*.88)/ROWS) for px,py,_ in top_ring]
    else:
        uvs=[swatch(shade)]*len(top_ring)
    part.face(top_ring,uvs)


def keyboard(part):
    width=max(sum(units for _,units in row) for row in ROWS_OF_KEYS)*PITCH+.84
    height=len(ROWS_OF_KEYS)*PITCH+.70
    slab(part,0,0,width-.34,height-.34,.005,.26,.56,.045,'gap')
    slab(part,0,0,width,height,.23,.72,.61,.10,'base')
    slab(part,0,0,width-.39,height-.38,.68,.78,.49,.04,'gap')
    for ri,row in enumerate(ROWS_OF_KEYS):
        spacing=.18 if ri==0 else 0.
        row_width=sum(w*PITCH for _,w in row)+spacing*(len(row)-1)
        edge=-row_width/2
        y=(ri-(len(ROWS_OF_KEYS)-1)/2)*PITCH
        for label,units in row:
            w=units*PITCH
            slab(part,edge+w/2,y,w-.20,PITCH-.20,.755,1.19+.019*(5-ri),.22,.093,'cap',label)
            edge+=w+spacing
    return width,height


def mouse(part):
    # Low asymmetrical shell, two independent front button surfaces and a true wheel recess.
    cx,cy=25.5,-.65
    def coord(u,t):
        w=.48+2.86*math.sin(math.pi*t)**.53*(.95+.16*t)
        h=.70+2.96*math.sin(math.pi*t)**.58*(.78+.45*t)
        return (cx+u*w+.18*(t-.5),cy+(t-.5)*11.2,.27+(h-.27)*max(0.,1.-abs(u)**2.5)**.52)
    rows=24
    xi=(-1.,-.90,-.72,-.48,-.26,-.126,-.012,.012,.126,.26,.48,.72,.90,1.)
    verts=[coord(u,i/rows) for i in range(rows+1) for u in xi]
    n=len(xi)
    faces=[]
    for i in range(rows):
        for j in range(n-1):
            if (j==6 and i<14) or (5<=j<=7 and 5<=i<=9):
                continue
            a=i*n+j
            faces.append((a,a+1,a+n+1,a+n))
    part.surface(verts,faces,[swatch('mouse')]*len(verts))
    edge=[coord(-1.,i/rows) for i in reversed(range(rows+1))]+[coord(1.,i/rows) for i in range(rows+1)]
    base=[(cx+(x-cx)*.97,cy+(y-cy)*.97,.008) for x,y,_ in edge]
    full_surface(part,[base,edge],'gap')
    for i,stop in ((0,False),(rows,True)):
        perimeter_points=[coord(u,i/rows) for u in xi]
        polygon=perimeter_points+[(perimeter_points[-1][0],perimeter_points[-1][1],.20),
                                  (perimeter_points[0][0],perimeter_points[0][1],.20)]
        if not stop:polygon.reverse()
        part.face(polygon,[swatch('mouse')]*len(polygon))
    # The rubber wheel has 24 individually ridged lands; its hidden half stays inside the shell.
    wheel_y=cy-2.10
    wheel_z=coord(0.,.31)[2]-.58
    rings=[]
    for x,radius in ((-.35,.79),(-.29,.88),(.29,.88),(.35,.79)):
        rings.append([(cx+x-.04,wheel_y+math.cos(math.tau*i/96)*(radius+(.035 if i%4<2 else 0.)),
                       wheel_z+math.sin(math.tau*i/96)*(radius+(.035 if i%4<2 else 0.))) for i in range(96)])
    full_surface(part,rings,'tread')
    part.face(rings[-1],[swatch('wheel')]*96)
    part.face(rings[0][::-1],[swatch('wheel')]*96)


def prepare(output):
    scene=json.loads((Path(output)/'geometry/scene.json').read_bytes())
    desk=next(row for row in scene['objects'] if row['id']=='DOM_01347')
    require('1400 × 800' in desk['name'] and abs(desk['boundsMm']['max'][2]-750)<.1,'Office desktop changed')
    geo=sibling('garden-greenhouse-beds')
    part=geo.Part('InputDevices')
    part.row['id']='OfficeInputDevices'
    width,height=keyboard(part)
    mouse(part)
    # Occupant looks west. Local X goes right toward world -Y; local +Y is toward the occupant.
    xmin,ymin,_=desk['boundsMm']['min']
    xmax,ymax,top=desk['boundsMm']['max']
    cx=xmax/10-16.0
    cy=-(ymin+ymax)/20+1.8
    verts=[(cx+y,cy-x,top/10+z) for x,y,z in part.row['verticesCm']]
    require(all(xmin/10<x<xmax/10 and -ymax/10<y<-ymin/10 for x,y,z in verts),'Input device overhang')
    part.row['verticesCm']=verts
    folder=Path(output)/'assets'/'office-input'
    folder.mkdir(parents=True,exist_ok=True)
    glb=folder/'WirelessInput.glb'
    sibling('rural-import').write_glb(glb,{'meshes':[part.row]})
    stats={'InputDevices':dict(id=part.row['id']+'_LOD0',triangles=len(part.row['indices'])//3,
                               bounds=[[op(p[k] for p in verts) for k in range(3)] for op in (min,max)])}
    return glb,stats,dict(keys=sum(map(len,ROWS_OF_KEYS)),keyboardSizeCm=[width,height],desktopTopCm=top/10)


def apply(u,actors,output,namespace):
    folder=namespace+'/OfficeInput'
    glb,stats,dimensions=prepare(output)
    mesh=sibling('garden-greenhouse-beds').import_geometry(u,folder,glb,stats)['InputDevices']
    task=u.AssetImportTask()
    for key,val in dict(filename=str(ATLAS),destination_path=folder,destination_name='T_KeyLegends',automated=True,
                        replace_existing=False,save=False,factory=u.TextureFactory()).items():
        task.set_editor_property(key,val)
    tools=u.AssetToolsHelpers.get_asset_tools()
    tools.import_asset_tasks([task])
    texture,=task.get_objects()
    texture.set_editor_property('srgb',True)
    texture.set_editor_property('mip_gen_settings',u.TextureMipGenSettings.TMGS_FROM_TEXTURE_GROUP)
    require(u.EditorAssetLibrary.save_loaded_asset(texture,False),'Cannot save key legend atlas')
    material=tools.create_asset('M_OfficeInput',folder,u.Material,u.MaterialFactoryNew())
    graph=sibling('visual-upgrade-exterior').Writer(u,folder)
    sample=graph.node(material,'legends-and-enclosure-pigments',u.MaterialExpressionTextureSample,texture=texture,
                      sampler_type=u.MaterialSamplerType.SAMPLERTYPE_COLOR)
    require(u.MaterialEditingLibrary.connect_material_property(sample,'RGB',u.MaterialProperty.MP_BASE_COLOR),
            'Cannot bind printed legends')
    graph.out(graph.scalar(material,'moulded-ABS-roughness',.53),'ROUGHNESS')
    graph.out(graph.scalar(material,'dielectric-specular',.41),'SPECULAR')
    require(not list(u.MaterialEditingLibrary.recompile_material(material) or [])
            and u.EditorAssetLibrary.save_loaded_asset(material,False),'Cannot save peripheral surface')
    mesh.set_material(0,material)
    mesh.set_editor_property('has_navigation_data',False)
    require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save workstation mesh')
    actor=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator())
    actor.set_actor_label('Office desk | wireless keyboard and mouse')
    actor.set_folder_path('Brezi/Interior/Office')
    actor.set_editor_property('tags',['BreziVisualUpgrade20261008',TAG])
    c=actor.get_component_by_class(u.StaticMeshComponent)
    c.set_mobility(u.ComponentMobility.STATIC)
    c.set_collision_profile_name('NoCollision')
    c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    c.set_editor_property('can_ever_affect_navigation',False)
    c.set_editor_property('generate_overlap_events',False)
    require(c.set_static_mesh(mesh),'Cannot place desk essentials')
    c.set_material(0,material)
    return dict(kind='office-peripherals',addedActors=[actor.get_path_name()],geometry=stats,**dimensions,
                material=material.get_path_name(),mesh=mesh.get_path_name())


def verify(u,actors,report):
    actor,=[a for a in actors.get_all_level_actors() if a.actor_has_tag(TAG)]
    c=actor.get_component_by_class(u.StaticMeshComponent)
    mesh=c.get_editor_property('static_mesh')
    require(mesh.get_path_name()==report['mesh'] and c.get_material(0).get_path_name()==report['material']
            and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Office peripheral readback')
    return dict(keys=report['keys'],triangles=mesh.get_num_triangles(0),sections=c.get_num_materials(),groundedAtCm=report['desktopTopCm'])
