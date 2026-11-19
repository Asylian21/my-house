"""Molded street service cabinets in UE centimetres. World +Y faces the street."""
from importlib import util
from math import cos, pi, sin, tau
from pathlib import Path


HERE = Path(__file__).resolve().parent
ROLES = ('shell','frame','trim','black','metal','warning','label','badge')
TALL = (-51.1,-9.63,-13.7,11.25,170.8)
LOW = (-8.84,51.18,-15.12,13.58,89.25)


def module(name):
    spec = util.spec_from_file_location(name.replace('-','_'),HERE/(name+'.py'))
    value = util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def rounded(x0,x1,v0,v1,r,n=6):
    """A convex, CCW rounded-rectangle perimeter without repeated vertices."""
    coords = []
    for cx,cv,angle in ((x1-r,v0+r,-pi/2),(x1-r,v1-r,0),(x0+r,v1-r,pi/2),(x0+r,v0+r,pi)):
        for i in range(n+1):
            t = angle+pi*.5*i/n
            coords.append((cx+r*cos(t),cv+r*sin(t)))
    return coords


def edges(a,b,part,reverse=False):
    for j in range(len(a)):
        k = (j+1)%len(a)
        corners = (a[j],a[k],b[k],b[j])
        part.face(corners[::-1] if reverse else corners)


def slab(part,x0,x1,y0,y1,z0,z1,r=.65,b=.115):
    def ring(inset,z):
        return [(x,y,z) for x,y in rounded(x0+inset,x1-inset,y0+inset,y1-inset,r-inset)]
    levels = (ring(b,z0),ring(0.,z0+b),ring(0.,z1-b),ring(b,z1))
    part.face(levels[0][::-1])
    for a,c in zip(levels,levels[1:]):
        edges(a,c,part)
    part.face(levels[-1])


def planar(loop,y):
    return [(x,y,z) for x,z in loop]


def button(part,x,z,r,back,front):
    loop = [(x+r*cos(tau*i/16),z+r*sin(tau*i/16)) for i in range(16)]
    a,b = planar(loop,back),planar(loop,front)
    edges(a,b,part,True)
    part.face(b[::-1])


def plate(part,x0,x1,z0,z1,back,front,r=.4,b=.12):
    loop = rounded(x0,x1,z0,z1,r)
    front_loop = rounded(x0+b,x1-b,z0+b,z1-b,r-b)
    a = planar(loop,back)
    c = planar(loop,front-b)
    d = planar(front_loop,front)
    edges(a,c,part,True)
    edges(c,d,part,True)
    part.face(d[::-1])


def print_quad(part,x,z,w,h,y):
    # Positive X is right when viewed from the street. Atlas origin is top-left.
    points = ((x-w/2,y,z-h/2),(x-w/2,y,z+h/2),(x+w/2,y,z+h/2),(x+w/2,y,z-h/2))
    part.face(points,((0,1),(0,0),(1,0),(1,1)))


def courses(parts,bounds,levels):
    x0,x1,y0,y1,_ = bounds
    # A continuous body behind the individual molded bases prevents light leaks.
    # Actual narrow seam recesses turn the corner onto the side of each unit.
    slab(parts['frame'],x0+.29,x1-.29,y0+.29,y1-.29,-4.5,levels[-1]-.16,.51,.09)
    for a,b in zip(levels,levels[1:]):
        slab(parts['shell'],x0,x1,y0,y1,a+.085,b-.085,.7,.115)


def upper_door(parts):
    x0,x1,y0,front,top = TALL
    slab(parts['shell'],x0,x1,y0,front,86.65,top-.5,.76,.15)
    slab(parts['frame'],x0-.17,x1+.17,y0-.24,front+.32,top-.65,top,.5,.16)
    # Full gasket peeks through only at the outer edge of the door.
    plate(parts['trim'],x0+.62,x1-.64,87.09,169.83,front-.02,11.44,.51,.07)
    rim = rounded(x0+.85,x1-.85,87.36,169.57,.61)
    face = rounded(x0+1.02,x1-1.02,87.54,169.39,.47)
    pocket = rounded(-40.56,-18.20,90.62,167.38,2.36)
    inner = rounded(-40.26,-18.50,90.96,167.05,2.15)
    floor = rounded(-40.06,-18.70,91.15,166.86,1.97)
    edges(planar(rim,11.40),planar(rim,11.90),parts['shell'],True)
    edges(planar(rim,11.90),planar(face,12.07),parts['shell'],True)
    for a,b,role,ya,yb in ((face,pocket,'shell',12.07,12.07),
                           (pocket,inner,'frame',12.07,11.56),(inner,floor,'shell',11.56,11.72)):
        edges(planar(a,ya),planar(b,yb),parts[role],True)
    parts['shell'].face(planar(floor,11.72)[::-1])
    # The quarter-turn teardrop latch has a physical contoured spindle and keyway.
    x,z = -46.07,129.48
    outline = [(-.15,-2.46),(.71,-2.40),(1.34,-1.92),(1.65,-1.25),
               (1.63,-.76),(1.28,.04),(.77,.83),(.65,1.78),(.48,2.31),
               (.12,2.56),(-.30,2.56),(-.67,2.24),(-.76,1.69),(-.85,.84),
               (-1.24,.08),(-1.62,-.66),(-1.68,-1.36),(-1.32,-1.98),(-.79,-2.35)]
    layers = [[(x+dx*s,y,z+dz*s) for dx,dz in outline] for s,y in ((1.,12.08),(1.,12.42),(.93,13.04),(.81,13.13))]
    for a,b in zip(layers,layers[1:]):
        edges(a,b,parts['trim'],True)
    parts['trim'].face(layers[-1][::-1])
    button(parts['metal'],x,131.02,.31,13.10,13.17)
    plate(parts['trim'],x-.052,x+.052,130.84,131.21,13.15,13.19,.03,.012)
    # Small exposed hardware around the perimeter, as on the reference enclosure.
    for px,pz in ((-49.85,165.95),(-11.,93.2),(-49.8,94.25)):
        button(parts['frame'],px,pz,.19,12.07,12.12)
    print_quad(parts['warning'],-29.61,127.52,10.25,10.25,11.78)
    print_quad(parts['label'],-44.85,163.52,6.00,2.74,12.11)
    print_quad(parts['badge'],-15.79,160.81,4.75,9.15,12.11)
    print_quad(parts['label'],-15.73,42.00,5.94,2.69,11.29)


def short_enclosure(parts):
    x0,x1,y0,y1,top = LOW
    courses(parts,LOW,(-5.,8.9,27.0,45.1,63.2,80.98,top-.77))
    # The construction photograph shows the open rebate around the top.
    # A fitted lid just under that original rim weatherproofs the finished enclosure.
    outer = rounded(x0,x1,y0,y1,.60)
    inner = rounded(x0+2.0,x1-2.0,y0+2.0,y1-2.0,.6)
    def level(contour,z):
        return [(x,y,z) for x,y in contour]
    edges(level(outer,top-.89),level(outer,top-.16),parts['frame'])
    bevel = rounded(x0+.13,x1-.13,y0+.13,y1-.13,.49)
    edges(level(outer,top-.16),level(bevel,top),parts['shell'])
    edges(level(bevel,top),level(inner,top),parts['shell'])
    edges(level(inner,top),level(inner,top-.58),parts['frame'])
    slab(parts['trim'],x0+2.0,x1-2.0,y0+2.,y1-2.,top-.75,top-.49,.51,.08)
    slab(parts['shell'],x0+2.22,x1-2.22,y0+2.22,y1-2.22,top-.61,top-.29,.48,.075)
    # Four captive fasteners flank the removable sealed cover.
    for px in (x0+1.03,x1-1.03):
        for py in (y0+2.3,y1-2.3):
            loop = [(px+.32*cos(tau*i/14),py+.32*sin(tau*i/14),top+.018) for i in range(14)]
            parts['metal'].face(loop)
    # Separate dark housings, graphite sloping cover faces and lower lips.
    for cx in (x0+17.00,x0+42.49):
        ax,bx = cx-11.69,cx+11.69
        plate(parts['trim'],ax,bx,49.5,55.56,y1-.02,y1+.54,.33,.10)
        plate(parts['black'],ax+.16,bx-.16,49.7,55.37,y1+.49,y1+.87,.24,.10)
        outline = rounded(ax+.32,bx-.32,50.12,54.97,.21)
        back = planar(outline,y1+.76)
        front = [(x,y1+1.10+.62*(z-50.12)/4.85,z) for x,z in outline]
        edges(back,front,parts['black'],True)
        parts['black'].face(front[::-1])
        lip = [(ax+.33,y1+.93,50.14),(bx-.33,y1+.93,50.14),(bx-.33,y1+1.16,50.14),(ax+.33,y1+1.16,50.14)]
        parts['trim'].face(lip[::-1])
    print_quad(parts['label'],x0+6.42,85.17,6.21,2.68,y1+.035)


def prepare(output):
    geometry = module('garden-greenhouse-beds')
    parts = {key:geometry.Part('Service'+key.title()) for key in ROLES}
    courses(parts,TALL,(-5.,8.5,23.7,42.8,53.2,72.2,82.4,86.75))
    upper_door(parts)
    short_enclosure(parts)
    rows = [p.row for p in parts.values()]
    stats = {}
    for role,part in parts.items():
        row = part.row
        stats[role] = dict(id=row['id']+'_LOD0',triangles=len(row['indices'])//3,
                          bounds=[[fn(p[i] for p in row['verticesCm']) for i in range(3)] for fn in (min,max)])
    folder = Path(output)/'assets'/'service-cabinets'
    folder.mkdir(parents=True,exist_ok=True)
    glb = folder/'StreetServicePillars.glb'
    module('rural-import').write_glb(glb,{'meshes':rows})
    return glb,stats
