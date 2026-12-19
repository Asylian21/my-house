"""Rebuild the heating-B service hardware around the signed installation's fixed axes, in cm."""
from importlib import util
import json
import math
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
PIPELINE_FILES = ('interior-textiles-utility-instruments.py','interior-textiles-assets/utility-instruments.png',
                  'interior-textiles-utility-metal.py','interior-textiles-assets/utility-zinc-roughness.png',
                  'interior-review-service.py','garden-greenhouse-beds.py','garden-gate-cabinet-geometry.py',
                  'rural-import.py','visual-upgrade-exterior.py','photoreal-interior.py','lawn-geometry.py')
TAG = 'BreziHeatingBHardware20261119'
HIDE = (785,787,789,*range(790,805),810,811,812,814,819,828,829,834,835,836)
X,Y,Z = (1.,0.,0.),(0.,1.,0.),(0.,0.,1.)
TAU = math.tau


def sibling(name):
    spec = util.spec_from_file_location(name.replace('-','_'), HERE/(name+'.py'))
    result = util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


service = sibling('interior-review-service')
geometry = service.geometry
rounded = sibling('garden-gate-cabinet-geometry').rounded
require = geometry.require


def plus(a,b):
    return tuple(i+j for i,j in zip(a,b))


def minus(a,b):
    return tuple(i-j for i,j in zip(a,b))


def scale(a,t):
    return tuple(v*t for v in a)


def cross(a,b):
    return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])


def length(a):
    return math.sqrt(sum(v*v for v in a))


def unit(a):
    return scale(a,1/length(a))


def basis(axis):
    n=unit(axis)
    u=unit(cross(Z if abs(n[2])<.9 else X,n))
    return u,cross(n,u)


def rings(part,levels,closed=False):
    """Use periodic vertices for smooth radial normals; longitudinal UVs stay nondegenerate."""
    ns=len(levels[0])
    points=[p for ring in levels for p in ring]
    uv=[(j/ns,i/max(1,len(levels)-1)) for i in range(len(levels)) for j in range(ns)]
    faces=[]
    for i in range(len(levels) if closed else len(levels)-1):
        a=i*ns
        b=((i+1)%len(levels))*ns
        for j in range(ns):
            k=(j+1)%ns
            faces.append((a+j,a+k,b+k,b+j))
    part.surface(points,faces,uv)


def turned(part, origin, direction, profile, segments=20, flat=False, cap=True):
    """Lathe with a true hexagonal cross-section when used for union and bolt flats."""
    u,v=basis(direction)
    axis=unit(direction)
    levels=[]
    for depth,radius in profile:
        center=plus(origin,scale(axis,depth))
        levels.append([plus(center,plus(scale(u,radius*math.cos(TAU*j/segments)),
                                        scale(v,radius*math.sin(TAU*j/segments)))) for j in range(segments)])
    if flat:
        for left,right in zip(levels,levels[1:]):
            for j in range(segments):
                k=(j+1)%segments
                part.face((left[j],left[k],right[k],right[j]))
    else:
        rings(part,levels)
    if cap:
        part.face(levels[0][::-1])
        part.face(levels[-1])


def rod(part,a,b,r,segments=12):
    d=minus(b,a)
    turned(part,a,d,[(0,r),(length(d),r)],segments)


def bolt(part,pos,axis,radius=.48):
    turned(part,pos,axis,[(0,radius*.88),(.05,radius),(.27,radius),(.33,radius*.84)],6,True)


def fascia(part, x, depth, y0,y1,z0,z1, radius, bevel, slope=0):
    """Rounded service cover, chamfered at both lips. Positive X is the viewing side."""
    zm=(z0+z1)/2
    levels=[]
    for dx,inset in ((-depth,bevel),(-depth+bevel,0),(-bevel,0),(0,bevel)):
        outline=rounded(y0+inset,y1-inset,z0+inset,z1-inset,radius-inset,3)
        levels.append([(x+dx-slope*(z-zm),y,z) for y,z in outline])
    part.face(levels[0][::-1])
    for a,b in zip(levels,levels[1:]):
        for j in range(len(a)):
            k=(j+1)%len(a)
            part.face((a[j],a[k],b[k],b[j]))
    part.face(levels[-1])


def box(part,lo,hi,r=.36,bevel=.12):
    sibling_slab(part,lo[0],hi[0],lo[1],hi[1],lo[2],hi[2],r,bevel)


sibling_slab=sibling('garden-gate-cabinet-geometry').slab


def link(part,center,angle):
    """Welded 2.0 mm wire; consecutive elliptical links interlock at their tips."""
    radial=(math.cos(angle),math.sin(angle),0)
    axis=cross(radial,Z)
    levels=[]
    for i in range(12):
        t=TAU*i/12
        c=plus(center,plus(scale(radial,.43*math.cos(t)),scale(Z,.89*math.sin(t))))
        tangent=unit(plus(scale(radial,-.43*math.sin(t)),scale(Z,.89*math.cos(t))))
        ortho=cross(tangent,axis)
        levels.append([plus(c,plus(scale(axis,.10*math.cos(TAU*j/5)),
                                   scale(ortho,.10*math.sin(TAU*j/5)))) for j in range(5)])
    rings(part,levels,closed=True)


def boiler(p, records, atlas):
    steel,black,coat=p['Steel'],p['Graphite'],p['Enamel']
    for identity in (785,787,789):
        a,b=service.source_bounds(records[identity])
        y=(a[1]+b[1])/2
        lower,upper=a[2]+1.8,b[2]-1.8
        for z in (lower,upper):
            turned(steel,(1073.85,y,z),X,[(0,1.00),(.18,1.06),(.50,.84),(1.43,.66)],16)
        turned(black,(1075.75,y,lower-.65),Z,[(0,.48),(.28,.74),(.8,.84),(upper-lower+.53,.84),
                                                (upper-lower+1.03,.73),(upper-lower+1.3,.47)],16)
        for z in (a[2]+1.6,b[2]-1.6):
            # Two-part rolled hinges on the opposite side of each door.
            turned(steel,(1073.74,219.73,z-.85),Z,[(0,.52),(.08,.61),(1.63,.61),(1.76,.50)],12)
    fascia(black,1074.0,3.8,176.7,224.3,112.5,125.5,.76,.22)
    fascia(black,1069.55,8.55,197.0,204.0,125.6,132.2,.8,.20)
    fascia(black,1074.95,15.5,188.7,212.3,130.35,143.8,1.35,.52,.14)
    cy,cz=200.5,137.1
    def front(z): return 1074.95-.14*(z-(130.35+143.8)/2)
    fascia(steel,front(cz)+.10,1.20,191.78,209.22,133.22,140.98,.64,.17,.14)
    fascia(black,front(cz)+.23,.47,191.93,209.07,133.37,140.83,.49,.11,.14)
    u0,v0,u1,v1=atlas('lcd')
    y0,y1=cy-8.12,cy+8.12
    z0,z1=cz-3.32,cz+3.32
    points=[(front(z)+.265,y,z) for y,z in ((y1,z1),(y0,z1),(y0,z0),(y1,z0))]
    p['Instruments'].face(points,((u0,v0),(u1,v0),(u1,v1),(u0,v1)))
    for y in (190.18,210.82):
        for z in (131.82,142.29):
            bolt(steel,(front(z)-.03,y,z),X,.26)
    # Panel controls occupy the donor's two factory apertures.
    lamp=(1073.95,183.5,119.5)
    turned(steel,lamp,X,[(0,1.88),(.20,1.97),(.44,1.9),(.55,1.64)],24)
    turned(black,lamp,X,[(.52,1.64),(.62,1.68),(.78,1.53)],24)
    turned(p['Amber'],lamp,X,[(.76,1.46),(.92,1.46),(1.20,1.35),(1.38,.96),(1.48,.55)],28)
    dial=(1073.97,217.5,119.5)
    turned(steel,dial,X,[(0,2.5),(.17,2.64),(.42,2.51),(.47,2.23)],24)
    turned(black,dial,X,[(.40,1.96),(.69,2.06),(1.51,2.05),(1.78,1.87)],24)
    rod(steel,(1075.79,217.5,120.03),(1075.79,217.5,121.08),.11,7)
    for j in range(9):
        t=math.radians(-133+j*33.25)
        v=(0,math.sin(t),math.cos(t))
        rod(steel,plus(plus(dial,(.03,0,0)),scale(v,2.92)),
            plus(plus(dial,(.03,0,0)),scale(v,3.23 if j%2==0 else 3.09)),.070,6)
    for i in range(41):
        t=i/40
        c=(1075.5+1.6*t,222.1,113.-57.6*t)
        link(steel,c,math.radians(18+90*(i%2)))
    for center,target in (((1075.5,222.1,113.55),(1073.7,222.1,113.55)),
                          ((1077.1,222.1,54.83),(1073.7,220.52,54.0))):
        rod(steel,center,target,.29)
    for y in (178.25,222.75):
        for z in (114.13,123.91):
            bolt(steel,(1074.01,y,z),X,.34)
    # The signed R8 body already has pressed corners. Retain its doors and place a service
    # panel on the exposed side, over the older uninterrupted expanse of enamel.
    a,b=service.source_bounds(records[782])
    bp=sibling('garden-gate-cabinet-geometry')
    # plate() faces +Y; mirror the coordinates through the vessel's near side.
    proxy=geometry.Part('TemporaryPanel')
    bp.plate(proxy,1008.6,1067.1,19.2,120.2,0,.30,1.03,.10)
    def paste_reflected_y(dst,src,side):
        row=src.row; ofs=len(dst.row['verticesCm'])
        dst.row['verticesCm'].extend((x,side-y,z) for x,y,z in row['verticesCm'])
        dst.row['uvs'].extend(row['uvs'])
        for i in range(0,len(row['indices']),3):
            a,b,c=row['indices'][i:i+3]
            dst.row['indices'].extend((ofs+a,ofs+c,ofs+b))
    paste_reflected_y(coat,proxy,a[1]+.045)
    for x in (1010.2,1065.4):
        for z in (21.0,68.6,118.45):
            bolt(steel,(x,a[1]-.253,z),(0,-1,0),.37)
    # Sheet return above the upper edge; front-side fixings remain on removable skin.
    for x in (1013.5,1062.9):
        for j in range(3):
            box(black,(x-2.1,177.5+j*1.02,126.275),(x+2.1,177.93+j*1.02,126.322),.14,.012)


def feed_path(t):
    # Same mounted B control points and 13 sampled sections as buildTechnicalHeatingFitout().
    points=((1113.05,214.2,114.),(1079.1,167.5,108.),(1090.2,200.5,54.))
    def at(s):
        return tuple((1-s)**2*a+2*(1-s)*s*b+s*s*c for a,b,c in zip(*points))
    i=min(11,int(t*12))
    return plus(at(i/12),scale(minus(at((i+1)/12),at(i/12)),t*12-i))


def feed_frame(t, path=feed_path):
    n=unit(minus(path(min(1,t+.0002)),path(max(0,t-.0002))))
    u=unit(cross(X,n))
    return n,u,cross(n,u)


def hopper_and_drive(p,records,path=feed_path):
    steel,black,coat=p['Steel'],p['Graphite'],p['Enamel']
    a,b=service.source_bounds(records[810])
    box(coat,a,b,.63,.18)
    a,b=service.source_bounds(records[811])
    box(black,(a[0]+.08,a[1]+.08,138.45),(b[0]-.08,b[1]-.08,139.12),.46,.15)
    box(coat,(a[0],a[1],139.0),b,.70,.24)
    # Continuous folded flanges and lid knuckles. The flanges sit on the bin, not the fill path.
    for y in (234.4,294.0):
        box(coat,(998.85,y-.26,75.1),(1058.8,y+.26,76.65),.17,.08)
        for x in (1003.0,1054.0):
            bolt(steel,(x,y-.25 if y==234.4 else y+.25,76.0),(0,-1 if y==234.4 else 1,0),.28)
    for y in (244.3,283.2):
        turned(steel,(999.2,y-2.28,141.9),Y,[(0,.43),(.16,.56),(4.31,.56),(4.48,.41)],16)
    for y in (256.35,272.05):
        turned(steel,(1051.9,y,142.58),Z,[(0,.77),(.16,.82),(.51,.67),(1.10,.57)],14)
    turned(black,(1051.9,255.68,143.75),Y,[(0,.47),(.30,.65),(16.73,.65),(17.03,.47)],16)
    # Painted gear reducer and ribbed motor shell around the original auger/discharge head.
    center=(1106.0,221.7,112.8)
    box(black,(1105.55,214.05,103.35),(1116.4,226.1,118.85),.96,.42)
    turned(black,center,X,[(0,5.57),(.46,6.14),(2.68,6.14),(2.96,5.69),(12.58,5.69),
                           (13.18,6.12),(13.58,5.93),(14.17,4.91),(14.54,3.80)],30)
    for j in range(12):
        a=TAU*j/12+math.pi/12
        n=(0,math.cos(a),math.sin(a))
        side=(0,-math.sin(a),math.cos(a))
        rings_at=[]
        for sx in (3.13,12.32):
            origin=plus(center,scale(X,sx))
            # Cross section follows the cylinder. The raised fin tapers to its rounded end.
            rings_at.append([plus(origin,plus(scale(n,h),scale(side,w))) for h,w in
                             ((5.54,-.27),(6.43,-.15),(6.43,.15),(5.54,.27))])
        rings(black,rings_at)
        black.face(rings_at[0][::-1])
        black.face(rings_at[-1])
    for k in range(4):
        t=TAU*(k+.5)/4
        bolt(steel,(1119.32,221.7+5.45*math.cos(t),112.8+5.45*math.sin(t)),X,.37)
    # Fine external spiral is part of the opaque hose surface. Both original centres and
    # end tangents are retained. There is one shell and one section for its entire length.
    ns,coils=20,42
    levels=[]
    for i in range(-1,3*coils+2):
        ring=[]
        for j in range(ns):
            rad=3.63 if i<0 or i>3*coils else (3.87 if i%3==1 else 3.64)
            t=0. if i<0 else 1. if i>3*coils else (i+.90*j/ns+.10)/(3*coils+1.2)
            c=path(t)
            _,u,v=feed_frame(t,path)
            t0=TAU*j/ns
            ring.append(plus(c,plus(scale(u,rad*math.cos(t0)),scale(v,rad*math.sin(t0)))))
        levels.append(ring)
    rings(p['Amber'],levels)
    p['Amber'].face(levels[0][::-1])
    p['Amber'].face(levels[-1])
    for t in (.025,.966):
        n,u,v=feed_frame(t,path)
        c=path(t)
        turned(steel,c,n,[(0,3.83),(.10,3.98),(1.09,3.98),(1.21,3.84)],24,cap=False)
        worm=plus(plus(c,scale(u,3.86)),scale(n,.58))
        rod(steel,plus(worm,scale(v,-.61)),plus(worm,scale(v,.61)),.30,9)


def flue_supports(p):
    steel=p['Steel']
    # Joint sleeves on the real vertical flue. Rear bracket fixings lie in the verified tile
    # plane x=963.10 cm (DOM_01616); the source elbow and flue terminals remain unchanged.
    for z in (144.,189.,246.):
        turned(steel,(981.20,200.50,z),Z,[(0,7.91),(.10,8.10),(.22,8.13),(1.58,8.13),(1.69,7.92)],
               32,cap=False)
    box(steel,(963.08,197.65,186.0),(963.67,203.35,193.72),.20,.065)
    box(steel,(963.58,199.8,189.28),(973.38,201.2,190.56),.22,.08)
    for y in (198.68,202.32):
        for z in (187.05,192.63):
            bolt(steel,(963.65,y,z),X,.44)
    turned(steel,(994.65,200.5,101.4),X,[(0,7.92),(.14,8.08),(1.53,8.08),(1.67,7.92)],32,cap=False)


def tank(p,records,atlas):
    steel,brass,black=p['Steel'],p['Brass'],p['Graphite']
    n=(math.sqrt(3)/2,.5,0)
    r=47.9
    root=math.sqrt(r*r-24.5**2)-.5
    nozzle_len=r+18-root
    for i in (830,831,832,833):
        a,b=service.source_bounds(records[i])
        c=service.mid(a,b)
        s=minus(c,scale(n,nozzle_len/2))
        # A flexible skirt follows the intersection at the oblique tank wall; the flat metal
        # fitting is seated beyond the jacket, around the intact source copper tube.
        turned(black,s,n,[(-.25,3.78),(.1,3.94),(.68,3.93),(1.01,3.41),(1.36,3.14)],24)
        turned(brass,s,n,[(1.20,3.08),(1.43,3.43),(2.82,3.43),(3.12,2.93)],6,True)
        turned(brass,s,n,[(5.87,2.72),(6.12,3.23),(7.73,3.23),(7.94,2.91)],24)
        turned(black,s,n,[(7.85,2.93),(8.02,2.98),(8.26,2.98)],20)
        turned(brass,s,n,[(8.17,3.29),(8.43,3.77),(11.42,3.77),(11.75,3.24)],6,True)
        turned(brass,s,n,[(11.55,2.90),(11.85,3.18),(12.63,3.18),(12.88,2.72)],24)
        e=nozzle_len
        # Removable blanking plug covers the originally closed unconnected stub tip.
        turned(brass,s,n,[(e-2.9,2.73),(e-2.63,3.15),(e-1.12,3.15),(e-.95,2.95)],22)
        turned(black,s,n,[(e-1.03,2.83),(e-.79,2.88)],20)
        turned(brass,s,n,[(e-.89,2.84),(e-.70,3.06),(e-.12,3.06),(e+.06,2.75)],6,True)
    body_a,body_b=service.source_bounds(records[826])
    center=service.mid(body_a,body_b)
    for i in (828,829):
        a,b=service.source_bounds(records[i]); z=a[2]
        turned(steel,(center[0],center[1],z),Z,
               [(0,r-.08),(.1,r+.09),(.23,r+.14),(b[2]-z-.17,r+.14),(b[2]-z,r-.06)],64,cap=False)
        c=(center[0]+r+.09,center[1],z+.26)
        box(steel,(c[0]-.10,c[1]-1.97,c[2]),(c[0]+.52,c[1]+1.97,z+2.52),.19,.06)
        for y in (c[1]-1.2,c[1]+1.2):
            bolt(steel,(c[0]+.49,y,z+1.39),X,.29)
    # Air separator and cap are confined to the donor vent height.
    a,b=service.source_bounds(records[834])
    c=(center[0],center[1],a[2])
    turned(brass,c,Z,[(0,1.73),(.48,2.10),(2.24,2.10),(2.56,1.72)],6,True)
    turned(brass,c,Z,[(2.45,1.49),(3.02,1.57),(3.73,2.27),(7.65,2.27),(8.33,2.02),
                      (8.62,1.32),(9.42,1.00)],24)
    turned(black,c,Z,[(9.35,.95),(9.62,1.12),(11.47,1.12),(11.88,.84)],18)
    # Fixed 13 cm dial housing on its original azimuth and center elevation.
    a,b=service.source_bounds(records[835]); c=service.mid(a,b)
    turned(black,c,n,[(-2.25,5.15),(-2.00,5.84),(-1.52,6.20),(1.59,6.20),(1.88,5.95)],36)
    turned(steel,c,n,[(1.48,5.92),(1.75,6.36),(2.07,6.49),(2.53,6.42),(2.82,6.01),(2.84,5.48),
                      (2.61,5.30)],44,cap=False)
    f=plus(c,scale(n,2.57)); right=(n[1],-n[0],0.)
    u0,v0,u1,v1=atlas('gauge')
    pts=[];uv=[]
    for j in range(48):
        ang=-TAU*j/48
        x,z=math.cos(ang),math.sin(ang)
        pts.append(plus(f,plus(scale(right,5.42*x),scale(Z,5.42*z))))
        uv.append((u0+(x+1)*.5*(u1-u0),v0+(1-z)*.5*(v1-v0)))
    p['Instruments'].face(pts,uv)
    # Needle rests at the printed stop with no invented operating temperature.
    pointer=plus(f,scale(n,.10))
    sweep=unit(plus(scale(right,-1),scale(Z,-1)))
    side=unit(cross(n,sweep))
    needle=[plus(pointer,plus(scale(sweep,d),scale(side,w))) for d,w in ((3.96,0),(.5,.17),(-.90,.22),(-.90,-.22),(.5,-.17))]
    black.face(needle)
    turned(steel,pointer,n,[(-.05,.36),(.09,.42),(.19,.34)],20)


def prepare(output, records):
    for i in (*HIDE,782,830,831,832,833):
        require(records[i]['sourceId'].startswith('TECHNICAL-PLUS15-DBOS800 · '),
                'Unexpected technical fitout '+records[i]['sourceId'])
    a,b=service.source_bounds(records[782])
    require(abs(b[0]-1070.7)<.015 and abs(a[1]-176.1)<.015, 'Heating-B installation moved')
    atlas=sibling('interior-textiles-utility-instruments').uv_rect
    parts={key:geometry.Part(key) for key in ('Steel','Brass','Graphite','Enamel','Amber','Instruments')}
    boiler(parts,records,atlas)
    hopper_and_drive(parts,records)
    flue_supports(parts)
    tank(parts,records,atlas)
    return export_hardware(output,parts)


def export_hardware(output,parts):
    assets=Path(output)/'assets/utility-hardware'
    assets.mkdir(parents=True,exist_ok=True)
    meta={}
    for k,part in parts.items():
        row=part.row
        row['id']='Utility'+k
        pts=row['verticesCm']
        count=len(row['indices'])//3
        for j in range(0,len(row['indices']),3):
            a,b,c=[pts[n] for n in row['indices'][j:j+3]]
            require(length(cross(minus(b,a),minus(c,a)))>1e-8,'Degenerate utility '+k+' '+str(j//3))
        meta[k]=dict(id=row['id']+'_LOD0',triangles=count,
                     bounds=[[op(v[i] for v in pts) for i in range(3)] for op in (min,max)])
    path=assets/'HeatingBHardware.glb'
    sibling('rural-import').write_glb(path,dict(meshes=[p.row for p in parts.values()]))
    (assets/'geometry.json').write_text(json.dumps(meta,indent=2)+'\n')
    return path,meta


def apply(u, actors, output, namespace):
    folder=namespace+'/Utility'
    source=service.source_records(json.loads((Path(output)/'geometry/scene.json').read_bytes()))
    glb,meta=prepare(output,source)
    meshes=geometry.import_geometry(u,folder,glb,meta)
    matches={}
    enamel=None
    for actor in actors.get_all_level_actors():
        label=actor.get_actor_label()
        if label=='Interior finish | BoilerEnamel':
            enamel=actor.get_component_by_class(u.StaticMeshComponent).get_material(0)
        ids=set(map(int,re.findall(r'DOM_(\d{5})',label))).intersection(HIDE)
        if len(ids)!=1: continue
        identity=ids.pop()
        for component in actor.get_components_by_class(u.StaticMeshComponent):
            if not(component.is_visible() and not component.get_editor_property('hidden_in_game')
                   and component.get_editor_property('render_in_main_pass')): continue
            require(identity not in matches and component.get_editor_property('mobility')==u.ComponentMobility.STATIC,
                    'Ambiguous static heating-B identity '+str(identity))
            matches[identity]=(actor,component)
    require(set(matches)==set(HIDE) and enamel, 'Source hardware missing '+str(sorted(set(HIDE)-set(matches))))
    authored=service.authored_material
    materials=dict(Steel=sibling('interior-textiles-utility-metal').make_material(u,folder),
                   Graphite=authored(u,folder,'M_GraphiteCastAndCoat',(.051,.056,.061),.325,.08),
                   Brass=authored(u,folder,'M_MachinedBrass',(.625,.417,.177),.323,.93),Enamel=enamel,
                   Amber=authored(u,folder,'M_AmberPolymer',(.370,.155,.042),.37,0.),
                   Instruments=sibling('interior-textiles-utility-instruments').make_material(u,folder))
    report=dict(kind='utility-heating-b',bindings=[],addedActors=[],renderChanges=[],geometry={},
                beforeVisualTriangles=sum(c.get_editor_property('static_mesh').get_num_triangles(0) for a,c in matches.values()),
                afterVisualTriangles=sum(r['triangles'] for r in meta.values()))
    lods=finish_meshes(u,meshes,materials,meta)
    for key,mesh in meshes.items():
        material=materials[key]
        counts=lods[key]
        a=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0.,0.,0.),u.Rotator())
        a.set_actor_label('Heating B | '+key)
        a.set_folder_path('Brezi/Interior/Technical')
        a.set_editor_property('tags',['BreziVisualUpgrade20261008',TAG])
        c=a.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        require(c.set_static_mesh(mesh),'Cannot bind heating '+key)
        c.set_material(0,material)
        report['addedActors'].append(a.get_path_name())
        report['geometry'][key]=dict(actor=a.get_path_name(),mesh=mesh.get_path_name(),
                                    material=material.get_path_name(),triangles=counts[0],lods=counts)
    for i,(a,c) in sorted(matches.items()):
        before={f:bool(c.get_editor_property(f)) for f in service.FLAGS}
        for f in service.FLAGS:
            c.set_editor_property(f,False)
        report['renderChanges'].append(dict(actor=a.get_path_name(),component=c.get_path_name(),sourceId=i,
                    before=dict(renderFlags=before),after=dict(renderFlags=dict.fromkeys(service.FLAGS,False))))
    return report


def finish_meshes(u,meshes,materials,meta):
    lods={}
    tools=sibling('lawn-geometry')
    editor=tools.static_mesh_subsystem(u)
    screens=[1.,.48,.18]
    options=u.StaticMeshReductionOptions()
    options.set_editor_property('auto_compute_lod_screen_size',False)
    options.set_editor_property('reduction_settings',[
        u.StaticMeshReductionSettings(percent_triangles=f,screen_size=s)
        for f,s in zip((1.,.47,.17),screens)])
    for key,mesh in meshes.items():
        material=materials[key]
        mesh.set_material(0,material)
        mesh.set_editor_property('has_navigation_data',False)
        counts=[meta[key]['triangles']]
        if key not in ('Instruments','Enamel'):
            require(editor.set_lods(mesh,options)==3,'Cannot build heating LODs for '+key)
            tools.finish_static_mesh_compilation(u)
            mesh.modify(True)
            require(editor.set_lod_screen_sizes(mesh,screens),'Cannot set LOD screens for '+key)
            counts=[mesh.get_num_triangles(i) for i in range(3)]
            require(counts[0]==meta[key]['triangles'] and counts[0]>counts[1]>counts[2]>0,
                    'Unexpected heating LOD counts '+key+' '+str(counts))
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save utility '+key)
        lods[key]=counts
    return lods


def verify(u, actors, report):
    found={a.get_path_name():a for a in actors.get_all_level_actors() if a.actor_has_tag(TAG)}
    require(set(found)==set(report['addedActors']), 'Reloaded heating-B actor set differs')
    for key,row in report['geometry'].items():
        c=found[row['actor']].get_component_by_class(u.StaticMeshComponent)
        m=c.get_editor_property('static_mesh')
        require(m.get_path_name()==row['mesh'] and m.get_num_triangles(0)==row['triangles']
                and m.get_num_sections(0)==1 and c.get_material(0).get_path_name()==row['material']
                and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and c.is_visible(),
                'Heating B persisted geometry, material or collision differs for '+key)
        require(all(m.get_num_triangles(i)==n and m.get_num_sections(i)==1 for i,n in enumerate(row['lods'])),
                'Heating LOD readback differs '+key)
    return dict(addedRenderers=len(found),concealedRenderers=len(report['renderChanges']),articulatedDraftLinks=41,
                terminalPortsRetained=4,workingInstrumentFaces=2,beforeTriangles=report['beforeVisualTriangles'],
                afterTriangles=report['afterVisualTriangles'])
