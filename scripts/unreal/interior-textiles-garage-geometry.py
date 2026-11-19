"""House-space workshop assemblies in centimetres. One opaque section per assembly."""
from importlib import util
from math import cos, sin, sqrt, tau, pi
from pathlib import Path
import json


def sibling(name):
    spec = util.spec_from_file_location(name.replace('-', '_'), Path(__file__).with_name(name + '.py'))
    value = util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


base = sibling('garden-greenhouse-beds')
require = base.require
# sRGB pigment swatches, physical roughness, metal surface. A single tiny palette
# serves every pressed, cast, wooden and moulded component in both assemblies.
FINISH = {
    'zinc': ((160,169,168), .43, True), 'edge': ((190,194,191), .32, True),
    'steel': ((182,186,184), .37, True), 'darksteel': ((94,103,105), .47, True),
    'paint': ((65,77,77), .49, False), 'rubber': ((49,51,48), .78, False),
    'back': ((51,49,44), .85, False), 'board': ((171,135,96), .77, False),
    'wood': ((177,132,84), .62, False), 'ply': ((192,158,111), .73, False),
    'kraft': ((172,137,97), .88, False), 'tape': ((158,129,93), .36, False),
    'blue': ((81,105,116), .49, False), 'sage': ((113,128,115), .52, False),
    'ochre': ((164,130,82), .51, False), 'enamel': ((202,199,181), .39, False),
    'red': ((146,75,54), .50, False), 'bristle': ((78,76,64), .84, False),
    'fiber': ((115,105,80), .83, False), 'hose': ((57,83,68), .64, False),
    'ivory': ((209,200,175), .70, False), 'paper': ((188,166,129), .83, False),
}


def minus(p, q):
    return tuple(x-y for x,y in zip(p,q))


def cross(a, b):
    return a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]


def unit(a):
    s = sqrt(sum(x*x for x in a))
    return tuple(x/s for x in a)


def signed(a, b, c):
    return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])


def triangulate(points):
    """Ear clipping supports the concave wrench jaw, pliers and formed handles."""
    indices = list(range(len(points)))
    if sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(points,points[1:]+points[:1])) < 0:
        indices.reverse()
    triangles = []
    while len(indices) > 3:
        for ix,b in enumerate(indices):
            a,c = indices[ix-1],indices[(ix+1)%len(indices)]
            if signed(points[a],points[b],points[c]) <= 1e-8:
                continue
            if any(all(signed(points[i],points[j],points[k]) >= -1e-8
                       for i,j in ((a,b),(b,c),(c,a))) for k in indices if k not in (a,b,c)):
                continue
            triangles.append((a,b,c))
            del indices[ix]
            break
        else:
            raise ValueError('Non-simple outline '+repr(points))
    triangles.append(tuple(indices))
    return triangles


class Assembly(base.Part):
    def __init__(self, name):
        super().__init__(name)
        self.row['id'] = 'Workshop' + name

    def skin(self, role, points, faces):
        idx = list(FINISH).index(role)
        _, rough, metal = FINISH[role]
        # Small per-face UV gradient retains finite tangent derivatives. The
        # entire primitive lies inside its own nearest-filtered palette texel.
        uvs = [((idx+.5+.01*sin(x*.2+y*.1+z*.3))/32,
                (rough+int(metal))*.5+.0001*cos(y*.3+z*.2-x*.11)) for x,y,z in points]
        self.surface(points,faces,uvs)


def join(p, role, a, b, reverse=False):
    n=len(a)
    faces=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    p.skin(role,a+b,[f[::-1] for f in faces] if reverse else faces)


def point(axis, h, u, v):
    return ((h,u,v),(v,h,u),(u,v,h))[axis]


def prism(p, role, axis, lo, hi, outline):
    outline=list(outline)
    if sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(outline,outline[1:]+outline[:1]))<0:
        outline.reverse()
    faces=triangulate(outline)
    a=[point(axis,lo,*q) for q in outline]
    b=[point(axis,hi,*q) for q in outline]
    join(p,role,a,b)
    p.skin(role,a,[f[::-1] for f in faces])
    p.skin(role,b,faces)


def rectangle(x0,x1,y0,y1):
    return [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]


def box(p,role,x0,x1,y0,y1,z0,z1):
    prism(p,role,2,z0,z1,rectangle(x0,x1,y0,y1))


def cutrect(cx,cy,hx,hy,r):
    return [(cx-hx+r,cy-hy),(cx+hx-r,cy-hy),(cx+hx,cy-hy+r),
            (cx+hx,cy+hy-r),(cx+hx-r,cy+hy),(cx-hx+r,cy+hy),
            (cx-hx,cy+hy-r),(cx-hx,cy-hy+r)]


def sweep(p,role,path,radii,n=10):
    """Tube with smooth shared rings and a stable local reference frame."""
    rings=[]
    for i,(at,r) in enumerate(zip(path,radii)):
        direction=unit(minus(path[min(i+1,len(path)-1)],path[max(0,i-1)]))
        ref=(1,0,0) if abs(direction[0])<.87 else (0,1,0)
        # Keep the frame continuous across a curved bail or hook.
        if rings:
            tangent=minus(frames[-1],tuple(sum(a*b for a,b in zip(frames[-1],direction))*x for x in direction))
            if sum(x*x for x in tangent)>.01:
                e1=unit(tangent)
            else:
                e1=unit(cross(ref,direction))
        else:
            frames=[]
            e1=unit(cross(ref,direction))
        frames.append(e1)
        e2=cross(direction,e1)
        rings.append([tuple(at[k]+r*(e1[k]*cos(tau*j/n)+e2[k]*sin(tau*j/n)) for k in range(3)) for j in range(n)])
    verts=[v for ring in rings for v in ring]
    faces=[]
    for j in range(len(rings)-1):
        for i in range(n):
            k=(i+1)%n
            faces.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    p.skin(role,verts,faces)
    for at,ring,reverse in ((path[0],rings[0],True),(path[-1],rings[-1],False)):
        face=[(0,i+1,(i+1)%n+1) for i in range(n)]
        p.skin(role,[at,*ring],[f[::-1] for f in face] if reverse else face)


def rod(p,role,a,b,r,n=8):
    sweep(p,role,[a,b],[r,r],n)


def turned(p, cx, cy, roles, profile, segments=28):
    """Radial outer and inner hoops; profile follows the section bottom to top then inwards."""
    rings=[[(cx+r*cos(i*tau/segments),cy+r*sin(i*tau/segments),z) for i in range(segments)]
           for r,z in profile]
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        join(p,roles[i],a,b)
    for ring,role,reverse in ((rings[0],roles[0],True),(rings[-1],roles[-1],False)):
        middle=(cx,cy,ring[0][2])
        faces=[(0,i+1,(i+1)%segments+1) for i in range(segments)]
        p.skin(role,[middle,*ring],[f[::-1] for f in faces] if reverse else faces)


def punched(p, role, axis, front, back, u0,u1,v0,v1, outline, cavity):
    """A planar quad enclosing a capsule/octagon in both skins and its revealed inner edge."""
    u,v=(u0+u1)/2,(v0+v1)/2
    border=[(u0,v0),(u,v0),(u1,v0),(u1,v),(u1,v1),(u,v1),(u0,v1),(u0,v)]
    for h,sign in ((front,False),(back,True)):
        a=[point(axis,h,*q) for q in border]
        b=[point(axis,h,*q) for q in outline]
        # Connecting two CCW loops from outer to inner faces +axis.
        join(p,role,a,b,not sign)
    a=[point(axis,front,*q) for q in outline]
    b=[point(axis,back,*q) for q in outline]
    join(p,cavity,a,b,True)


def pegboard(p,lo,hi):
    x=lo[0]; cy=(lo[1]+hi[1])/2
    # Sheet stands off the wall on the mounting frame. 8 mm through punches on
    # a fixed 40 mm pitch expose the unlit backing and receive real steel pegs.
    ya,yb=cy-32,cy+32
    za,zb=130,194
    box(p,'back',x+1.7,hi[0],ya,yb,lo[2],hi[2])
    for i in range(16):
        for j in range(16):
            y,z=ya+2+4*i,za+2+4*j
            ring=[(y+.42*cos(-3*pi/4+t*tau/8),z+.42*sin(-3*pi/4+t*tau/8)) for t in range(8)]
            punched(p,'board',0,x,x+.32,y-2,y+2,z-2,z+2,ring,'wood')
    for a,b in ((lo[2],za),(zb,hi[2])):
        box(p,'board',x,x+.32,ya,yb,a,b)
    # Four raised washers, set slightly in from the exposed sheet corners.
    for y in (ya+1.1,yb-1.1):
        for z in (za+.9,zb-.9):
            rod(p,'darksteel',(x-.15,y,z),(x+.03,y,z),.40,12)
            rod(p,'zinc',(x-.23,y,z),(x-.14,y,z),.25,8)
    def hook(y,z,drop=0.):
        sweep(p,'zinc',[(x+.22,y,z),(x-1.7,y,z),(x-3.0,y,z-.6-drop),
                        (x-4.1,y,z-.38-drop),(x-4.18,y,z+.5-drop)],[.21]*5,8)
    def tool_profile(role,c,z,depth,profile):
        prism(p,role,0,x-depth-1.,x-depth,[(c+u,z+v) for u,v in profile])
    # Open-jaw/ring combination wrench. The upper eye sits directly on the steel peg.
    y=cy+14; z=184
    hook(y,z)
    xf=x-2.4
    for i in range(16):
        a=tau*i/16; b=tau*(i+1)/16
        outer=[(y+2.3*cos(t),z+2.35*sin(t)) for t in (a,b)]
        # Twelve-point broach represented with a visibly open hexagonal drive.
        def inner(t):
            radius=1.28+.15*cos(6*t)
            return y+radius*cos(t),z+radius*sin(t)
        inn=[inner(t) for t in (a,b)]
        for h,flip in ((xf-.64,True),(xf,False)):
            points=[point(0,h,*q) for q in [*outer,inn[1],inn[0]]]
            p.skin('steel',points,[(3,2,1,0) if flip else (0,1,2,3)])
        for loop,flip in ((outer,False),(inn,True)):
            points=[point(0,hh,*q) for hh,q in ((xf-.64,loop[0]),(xf-.64,loop[1]),(xf,loop[1]),(xf,loop[0]))]
            p.skin('steel',points,[(3,2,1,0) if flip else (0,1,2,3)])
    tool_profile('steel',y,z,2.4,[(-1.18,-1.93),(-.85,-6),(-.78,-18),(-1.93,-20.2),(-2.9,-21.25),
        (-3.0,-23.45),(-1.8,-25.2),(-1.27,-22.64),(.6,-22.08),(1.75,-24.38),
        (2.68,-23.12),(2.42,-20.89),(.86,-18.4),(.80,-7),(1.18,-1.93)])
    # Cross peen hammer, tapered oiled handle plus forged striking face.
    y=cy-2; z=186
    for side in (-4.,4.):
        hook(y+side,z-2)
    sweep(p,'wood',[(xf-.24,y,z-29),(xf-.2,y+.2,z-27.5),(xf,y+.55,z-18),
                    (xf,y+.2,z-8),(xf,y,z-.4)],[1.36,1.52,1.26,.95,1.08],12)
    tool_profile('darksteel',y,z,2.55,[(-5.18,-2.05),(-3.62,-2.10),(-2.65,-1.26),
        (-1.0,-1.50),(1.38,-1.55),(3.,-.86),(5.15,-.50),(5.1,.49),(3.1,.91),
        (1.40,1.58),(-1.18,1.63),(-2.72,1.24),(-3.65,2.12),(-5.18,2.06)])
    box(p,'edge',x-3.71,x-2.40,y-5.48,y-5.16,z-2.0,z+2.0)
    # Slip-joint pliers: separate steel jaws, visible pivot and two dipped grips.
    y=cy-18; z=180
    hook(y,z+4)
    for sign,depth in ((-1.,2.25),(1.,2.82)):
        profile=[(-.44,-1.50),(-1.70,.0),(-2.10,3.0),(-1.65,6.8),(-.37,7.65),
                 (-.32,4.40),(-.68,3.50),(.72,1.07),(.91,-.95)]
        tool_profile('steel',y,z,depth,[(sign*a,b) for a,b in profile])
        sweep(p,'red',[(xf-.37,y+sign*.35,z-1.15),(xf-.45,y+sign*2.15,z-5.0),
                       (xf-.56,y+sign*3.18,z-10.1),(xf-.56,y+sign*3.00,z-13.3)],
              [.66,.91,.83,.67],10)
    rod(p,'edge',(x-4.02,y,z+.1),(x-3.6,y,z+.1),.84,14)


def shelf_angle(p, x, y, height, sx, sy):
    """Galvanized folded angle. Open punch slots in its wide mounting flange."""
    x0,x1=sorted((x,x+sx*.21)); y0,y1=sorted((y,y+sy*3.55))
    # Web is continuous on the return. Cut 13 mm x 7 mm slots at 50 mm pitch.
    xa,xb=sorted((x,x+sx*3.55)); yp,yq=sorted((y,y+sy*.21))
    box(p,'zinc',xa,xb,yp,yq,0,height)
    for i in range(round(height/5)):
        za=5*i; cy=(y0+y1)/2; cz=za+2.5
        hole=[(cy+.37*cos(-3*pi/4+j*tau/8),cz+.77*sin(-3*pi/4+j*tau/8)) for j in range(8)]
        punched(p,'zinc',0,x0,x1,y0,y1,za,za+5,hole,'darksteel')
    box(p,'rubber',xa,xb,y0,y1,.02,.52)


def rack(p, bounds):
    a,b=bounds(1045)
    x0,y0=a[:2];x1,y1=b[:2]
    for x,sx in ((x0+.17,1),(x1-.17,-1)):
        for y,sy in ((y0+.17,1),(y1-.17,-1)):
            shelf_angle(p,x,y,210,sx,sy)
    for i in range(1045,1049):
        a,b=bounds(i); z0,z1=a[2],b[2]
        # Structural folded perimeter and inset birch deck. Ply surface remains
        # at the original support elevation at all four levels.
        for y,sgn in ((y0,1),(y1,-1)):
            low,high=sorted((y,y+sgn*.32))
            box(p,'zinc',x0,x1,low,high,z0,z1-.92)
            low,high=sorted((y,y+sgn*2.6))
            box(p,'edge',x0+.4,x1-.4,low,high,z0,z0+.20)
        for x,sgn in ((x0,1),(x1,-1)):
            low,high=sorted((x,x+sgn*.33))
            box(p,'zinc',low,high,y0+.34,y1-.34,z0,z1-.92)
            low,high=sorted((x,x+sgn*2.35))
            box(p,'edge',low,high,y0+.34,y1-.34,z0,z0+.2)
        box(p,'ply',x0+.45,x1-.45,y0+.45,y1-.45,z1-1.26,z1)
        for y in (y0+.435,y1-.435):
            box(p,'wood',x0+.5,x1-.5,y-.008,y+.008,z1-.49,z1-.33)
        for x in (x0+.42,x1-.42):
            for y in (y0+1.8,y1-1.8):
                rod(p,'darksteel',(x-.40,y,z0+2.),(x+.40,y,z0+2.),.46,6)
    # Anti-racking flat steel brace sits behind the shelf contents on the north face.
    for xa,xb in ((x0+2,x1-2),(x1-2,x0+2)):
        y=y0+.67
        prism(p,'zinc',1,y,y+.18,[(18.4,xa-.62),(18.4,xa+.62),(187.1,xb+.62),(187.1,xb-.62)])


def tote(p, role, a, b):
    cx,cy=(a[0]+b[0])/2,(a[1]+b[1])/2
    hx,hy=(b[0]-a[0])/2,(b[1]-a[1])/2
    z0,z1=a[2],b[2]
    def lip(inset,z):
        return [(x,y,z) for x,y in cutrect(cx,cy,hx-inset,hy-inset,1.3)]
    bottom,top=lip(1.62,z0+.30),lip(.45,z1-1.5)
    bottom_i,top_i=lip(1.99,z0+.78),lip(.82,z1-1.5)
    def map_wall(t,z,side,inside,short):
        shift=1.62-(1.62-.45)*(z-(z0+.30))/((z1-1.5)-(z0+.30))
        inset=shift+(.37 if inside else 0)
        return (cx+side*(hx-inset),cy+t,z) if short else (cx+t,cy+side*(hy-inset),z)
    for i in range(8):
        j=(i+1)%8
        if i%2==0:
            short=i in (2,6)
            side=1 if i in (2,4) else -1
            flip=(side<0) if short else (side>0)
            axis,origin=(1,cy) if short else (0,cx)
            # The bin can be pulled forward by either end or by the grip on its long side.
            for inside in (False,True):
                low,high=(bottom_i,top_i) if inside else (bottom,top)
                za,zb=low[i][2],high[i][2]
                center=z1-5.7
                left0,right0=sorted((low[i][axis]-origin,low[j][axis]-origin))
                left1,right1=sorted((high[i][axis]-origin,high[j][axis]-origin))
                left=(left0+left1)/2; right=(right0+right1)/2
                outline=[(left0,za),(0.,za),(right0,za),(right,(za+zb)/2),(right1,zb),(0.,zb),(left1,zb),(left,(za+zb)/2)]
                hole=[(-4.7,center-.82),(0,center-1.25),(4.7,center-.82),(5.13,center),
                      (4.7,center+.83),(0,center+1.25),(-4.7,center+.83),(-5.13,center)]
                border3=[map_wall(t,z,side,inside,short) for t,z in outline]
                cut3=[map_wall(t,z,side,inside,short) for t,z in hole]
                join(p,role,border3,cut3,flip^inside)
                if not inside:
                    join(p,role,cut3,[map_wall(t,z,side,True,short) for t,z in hole],flip)
        else:
            p.skin(role,[bottom[i],bottom[j],top[j],top[i]],[(0,1,2,3)])
            p.skin(role,[bottom_i[i],bottom_i[j],top_i[j],top_i[i]],[(3,2,1,0)])
    p.skin(role,bottom,[tuple(reversed(range(8)))])
    p.skin(role,bottom_i,[tuple(range(8))])
    levels=[top,lip(.03,z1-1.35),lip(0,z1-.30),lip(.23,z1),lip(.85,z1),top_i]
    for ring,nxt in zip(levels,levels[1:]):
        join(p,role,ring,nxt)
    # Four moulded strakes stiffen the long faces below the stacking rim.
    for side in (-1,1):
        for offset in (-9.8,9.8):
            rod(p,role,(cx+offset,cy+side*(hy-1.40),z0+3.8),
                       (cx+offset,cy+side*(hy-.68),z1-3.3),.27,6)


def cartons(p,bounds):
    for key in (1049,1051,1053,1055):
        a,b=bounds(key)
        x0,y0,z0=a;x1,y1,z1=b; cx=(x0+x1)/2
        outline=cutrect(cx,(y0+y1)/2,(x1-x0)/2,(y1-y0)/2,.19)
        prism(p,'kraft',2,z0,z1-.12,outline)
        for xlo,xhi in ((x0+.08,cx-.15),(cx+.15,x1-.08)):
            box(p,'paper',xlo,xhi,y0+.08,y1-.08,z1-.12,z1)
        # Kraft tape crosses both folded top flaps and wraps onto the carton ends.
        box(p,'tape',cx-2.06,cx+2.06,y0+.03,y1-.03,z1,z1+.035)
        for y in (y0,y1):
            lo,hi=(y-.035,y+.005) if y==y0 else (y-.005,y+.035)
            box(p,'tape',cx-2.06,cx+2.06,lo,hi,z1-6.5,z1)
        # Fold crease just inside the short end, its shadow replaces the original 8 mm tape slab.
        box(p,'paper',x0+.75,x0+1.08,y1,y1+.018,z0+.7,z1-.8)


def cans(p,bounds):
    for key in range(1060,1064):
        a,b=bounds(key); cx,cy=(a[0]+b[0])/2,(a[1]+b[1])/2; z=a[2];r=(b[0]-a[0])/2
        profile=[(r-.42,z),(r,z+.28),(r,z+.64),(r-.28,z+.83),(r-.28,z+18.85),
                 (r-.05,z+19.08),(r-.02,z+19.44),(r-.28,z+19.64),(r-.04,z+19.80),
                 (r,z+20.25),(r-.38,z+20.48),(r-.75,z+20.34),(r-1.00,z+19.95),(r-1.47,z+19.92)]
        roles=['zinc','edge','edge','enamel','zinc','zinc','zinc','edge','edge','edge','edge','zinc','zinc']
        turned(p,cx,cy,roles,profile,20)
        for side in (-1,1):
            rod(p,'zinc',(cx+side*(r-.4),cy,z+15.3),(cx+side*(r+.22),cy,z+15.3),.76,10)
        path=[(cx+(r+.18)*cos(t*pi/14),cy+2.1*sin(t*pi/14),z+15.3-7.3*sin(t*pi/14)) for t in range(15)]
        sweep(p,'edge',path,[.13]*len(path),6)


def toolbox(p, bounds):
    a,b=bounds(1064)
    # Original case and carton 2 overlap by 16 cm; a clear 40.8 cm bay remains
    # between the two cartons on this same level. Align the case within that gap.
    left=bounds(1049)[1][0]; right=bounds(1051)[0][0]
    cx=(left+right)/2;cy=(a[1]+b[1])/2;z=a[2]
    hx=(b[0]-a[0])/2;hy=(b[1]-a[1])/2
    require(cx-hx>left+3 and cx+hx<right-3,'Case does not clear adjacent cartons')
    def ring(x,y,h): return [(xx,yy,z+h) for xx,yy in cutrect(cx,cy,x,y,1.6)]
    rings=[ring(hx-1.3,hy-1.3,0),ring(hx-.26,hy-.26,.8),ring(hx,hy,10.55),
           ring(hx+.08,hy+.08,10.85),ring(hx-.02,hy-.02,11.38),ring(hx-.02,hy-.02,12.7),ring(hx-.79,hy-.79,14.4)]
    for role,bottom,top in zip(('paint','paint','rubber','rubber','red','red'),rings,rings[1:]):
        join(p,role,bottom,top)
    p.skin('red',rings[-1],[tuple(range(8))])
    for s in (-1,1):
        x=cx+s*9.4
        box(p,'darksteel',x-1.12,x+1.12,cy+hy-.08,cy+hy+.28,z+9.2,z+12.6)
        box(p,'zinc',x-.88,x+.88,cy+hy+.28,cy+hy+.51,z+9.52,z+11.73)
    path=[(cx-5.7,cy,z+14.2),(cx-5.7,cy,z+15.0),(cx-4.7,cy,z+16.1),
          (cx+4.7,cy,z+16.1),(cx+5.7,cy,z+15.0),(cx+5.7,cy,z+14.2)]
    sweep(p,'rubber',path,[.64,.63,.75,.75,.63,.64],10)


def floor_tools(p, bounds):
    _,b=bounds(1092);y=(bounds(1092)[0][1]+b[1])*.5+2.7
    head=-244.5
    prism(p,'wood',2,6.35,8.45,cutrect(head,y,4.1,8.0,.8))
    # Tufts lean away from the head and visibly meet the floor plane.
    for column in range(3):
        for row in range(16):
            x=head+(column-1)*2.2; yy=y+(row-7.5)*.89
            dy=(row-7.5)*.12;dx=(column-1)*.56
            rod(p,'fiber' if (row+column)%4==0 else 'bristle',(x+dx,yy+dy,.13+(row%3)*.065),
                (x,yy,6.5),.53,5)
    broom_top=(-239.25,y,166.9); base=(head,y,8.2)
    rod(p,'wood',base,broom_top,1.36,12)
    rod(p,'darksteel',base,(head+.29,y,16.0),1.66,12)
    # Formed shovel bowl has a dished centre, heel turns and a pointed cutting edge.
    a,b=bounds(1094); y=(a[1]+b[1])*.5-1.7
    shape=[(-7.2,19.1),(-8.8,18.5),(-9.,14.5),(-8.1,7.3),(-5.5,3.5),
           (-2.2,.95),(0,.16),(2.2,.95),(5.5,3.5),(8.1,7.3),(9.,14.5),(8.8,18.5),(7.2,19.1)]
    # One stamped skin plus a narrow rolled edge, closed at the rear.
    front=[(-247.25+z*.105+abs(s)*.11,y+s,z) for s,z in shape]
    back=[(x+.23,yy,z+.045) for x,yy,z in front]
    center=(-247.65,y,12.4)
    n=len(shape);faces=[(0,i+1,(i+1)%n+1) for i in range(n)]
    p.skin('steel',[center,*front],[f[::-1] for f in faces])
    p.skin('steel',[(center[0]+.23,y,12.44),*back],faces)
    join(p,'edge',front,back,True)
    shaft0=(-244.15,y,17.35); shaft1=(-240.25,y,150.4)
    rod(p,'zinc',shaft0,shaft1,1.26,12)
    sweep(p,'steel',[(-246.2,y,8.3),shaft0,(-243.90,y,25.8)],[.70,1.7,1.44],10)
    sweep(p,'paint',[(shaft1[0],y,149.9),(-240.,y,155.1),(-240.0,y-4.85,163.7),
          (-240.0,y-4.14,165.5),(-240.,y+4.14,165.5),(-240.0,y+4.85,163.7),(-240.,y,155.1)],
          [1.45,1.45,.97,.99,1.03,.97,1.33],10)


def fittings(p,bounds):
    for shelf in (1065,1068):
        a,b=bounds(shelf);x0,y0,z0=a;x1,y1,z1=b
        # The folded edges form a much thinner catchlight than the old solid 40 mm plate.
        top= [(x,y,z1) for x,y in cutrect((x0+x1)/2,(y0+y1)/2,(x1-x0)/2,(y1-y0)/2,.65)]
        under=[(x,y,z1-.22) for x,y,_ in top]
        p.skin('zinc',top,[tuple(range(8))]); p.skin('zinc',under,[tuple(reversed(range(8)))])
        join(p,'zinc',under,top)
        for x in (x0+.12,x1-.12):
            box(p,'zinc',x-.12,x+.12,y0+.65,y1-.65,z0+1.0,z1-.22)
        for y in (y0+.12,y1-.12):
            box(p,'zinc',x0+.65,x1-.65,y-.12,y+.12,z0+1.0,z1-.22)
        # Mounted wall straps, a fastener at either end and horizontal support under the shelf.
        for y in (y0+7,y1-7):
            xx=x1-2.55
            box(p,'paint',xx-.35,xx,y-1.13,y+1.13,z0-22,z1-.22)
            box(p,'paint',x0+1.20,xx,y-1.13,y+1.13,z1-.68,z1-.23)
            rod(p,'paint',(xx-.19,y,z0-19),(x0+2,y,z1-1.15),.49,8)
            for h in (z0-20.2,z0-2.7):
                rod(p,'zinc',(xx-.62,y,h),(xx-.33,y,h),.52,6)
    # Rolled pail rim, hollow interior, reinforcement bead and folding wire bail.
    a,b=bounds(1040);cx,cy=(a[0]+b[0])/2,(a[1]+b[1])/2
    prof=[(11.6,.05),(12.03,.35),(12.05,.64),(14.42,28.7),(14.72,28.95),(14.7,29.4),
          (14.49,29.65),(14.63,30.7),(15.,30.92),(15.01,31.75),(14.70,32.),
          (14.13,31.8),(14.05,30.86),(11.76,1.04),(11.03,.79)]
    turned(p,cx,cy,['blue']*(len(prof)-1),prof,32)
    for s in (-1,1):
        rod(p,'zinc',(cx,cy+s*14.38,28.7),(cx,cy+s*15.04,28.7),.70,12)
    path=[(cx-7.5*sin(i*pi/18),cy+14.8*cos(i*pi/18),28.7-10.7*sin(i*pi/18)) for i in range(19)]
    sweep(p,'edge',path,[.20]*len(path),8)
    rod(p,'rubber',path[7],path[11],.45,8)


def hose_and_tap(p,bounds):
    a,b=bounds(1091)
    cy,cz=(a[1]+b[1])/2,(a[2]+b[2])/2
    x=(a[0]+b[0])/2
    # A loose four-turn coil hangs over a bent steel cradle. Both ends terminate
    # at real fittings instead of forming the original single closed torus.
    box(p,'paint',x+1.9,x+3.8,cy-3.1,cy+3.1,cz+8,cz+18)
    sweep(p,'zinc',[(x+2,cy,cz+14),(x-.7,cy,cz+15),(x-7.7,cy,cz+15),
                    (x-8.35,cy,cz+16.2)],[.46]*4,8)
    path=[]
    count=128
    for i in range(count+1):
        t=i/count
        rot=tau*(t*3.8+.38)
        radius=17.7+1.9*t+.66*sin(rot*.52)
        path.append((x+1.-6.15*t,cy+radius*cos(rot),cz+radius*sin(rot)-.36*t))
    start=path[0]; end=path[-1]
    first=(start[0],start[1]+1.45,start[2]-8.6)
    last=(end[0]-1.05,end[1]+2.2,end[2]-11.0)
    path=[first,(start[0],start[1]+.45,start[2]-4.1),*path,
          (end[0]-.3,end[1]+1.4,end[2]-3.1),last]
    sweep(p,'hose',path,[1.06]*len(path),8)
    for v in (first,last):
        h0=(v[0],v[1],v[2]-1.5);h1=(v[0],v[1],v[2]+.6)
        rod(p,'ochre',h0,h1,1.33,10)
        rod(p,'darksteel',(v[0],v[1],v[2]-2.65),h0,.87,10)

    # The R8 functional stainless trough, drain, legs, siphon, spout and riser stay
    # in place. Connect both handwheels to their mixer rather than leaving loose rings.
    a,b=bounds(1029); wall=a[0]
    ca,cb=bounds(1036);mx,my=(ca[0]+cb[0])/2,(ca[1]+cb[1])/2
    centers=[]
    for source in (1038,1039):
        a,b=bounds(source);y=(a[1]+b[1])/2;z=(a[2]+b[2])/2
        centers.append(y)
        rod(p,'edge',(wall-.4,y,z),(wall+.08,y,z),2.58,20)
        rod(p,'steel',(wall-3.7,y,z),(wall-.32,y,z),1.36,16)
        rod(p,'darksteel',(wall-4.55,y,z),(wall-3.7,y,z),1.03,12)
        rod(p,'edge',(wall-5.1,y,z),(wall-4.2,y,z),.82,14)
        for sign in (-1,1):
            rod(p,'paint',(wall-4.68,y,z),(wall-4.68,y+sign*2.49,z+sign*1.6),.43,10)
            rod(p,'paint',(wall-4.68,y,z),(wall-4.68,y+sign*1.60,z-sign*2.49),.43,10)
        rod(p,'blue' if y>my else 'red',(wall-5.18,y,z),(wall-5.11,y,z),.49,12)
    rod(p,'steel',(mx,min(centers),118),(mx,max(centers),118),1.13,16)
    a,b=bounds(1037);tip=a[0];z=(a[2]+b[2])/2
    sweep(p,'steel',[(tip+.7,my,z),(tip,my,z-.04),(tip-.57,my,z-.5),(tip-.72,my,z-1.28)],
          [1.32,1.32,1.27,1.13],16)
    rod(p,'edge',(tip-.72,my,z-2.03),(tip-.72,my,z-1.17),1.28,16)
    rod(p,'darksteel',(tip-.72,my,z-2.07),(tip-.72,my,z-1.97),.88,16)


def build(scene):
    require(scene['activeDesign']=={'variant':'C','heatingLayout':'B','livingLayout':'B'},'Expected C/B/B garage')
    records={int(row['id'][4:]):row for row in scene['objects'] if row['enabled']}
    def bounds(i):
        row=records[i]; a,b=row['boundsMm']['min'],row['boundsMm']['max']
        require(row['name'].startswith('C-GARAGE-FITOUT'), 'Expected active garage record')
        return (a[0]/10,-b[1]/10,a[2]/10),(b[0]/10,-a[1]/10,b[2]/10)
    rackpart=Assembly('StorageRack')
    x0,y0,_=bounds(1045)[0];x1,y1,_=bounds(1045)[1]
    require(abs(x1-x0-183.9)<.05 and abs(y1-y0-50)<.05,'Approved rack envelope changed')
    rack(rackpart,bounds); cartons(rackpart,bounds); cans(rackpart,bounds); toolbox(rackpart,bounds)
    for i,role in enumerate(('blue','ochre','sage')):
        tote(rackpart,role,*bounds(1057+i))
    wall=Assembly('WallEquipment')
    pegboard(wall,*bounds(1071));fittings(wall,bounds);floor_tools(wall,bounds);hose_and_tap(wall,bounds)
    return {'StorageRack':rackpart,'WallEquipment':wall}


def prepare(output):
    output=Path(output)
    parts=build(json.loads((output/'geometry/scene.json').read_bytes()))
    folder=output/'assets'/'garage-workshop'
    folder.mkdir(exist_ok=True,parents=True)
    destination=folder/'Workshop.glb'
    data={}
    for name,part in parts.items():
        row=part.row;points=row['verticesCm']
        count=len(row['indices'])//3
        require(0<count<30000,'Workshop draw budget exceeded')
        for i in range(0,len(row['indices']),3):
            a,b,c=[points[k] for k in row['indices'][i:i+3]]
            require(sum(n*n for n in cross(minus(a,b),minus(a,c)))>1e-16,'Degenerate workshop triangle')
        data[name]=dict(id=row['id']+'_LOD0',triangles=count,
                        bounds=[[f(p[k] for p in points) for k in range(3)] for f in (min,max)])
    sibling('rural-import').write_glb(destination,{'meshes':[part.row for part in parts.values()]})
    (folder/'geometry.json').write_text(json.dumps(data,indent=2)+'\n')
    return destination,data
