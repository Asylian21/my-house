"""Split unit and kitchen extraction in the R11 world frame, in centimetres."""
import json
from math import acos, cos, hypot, sin, tan, tau
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[2] / 'lib/kitchen-air.json'
MATERIALS = {
    'SplitPorcelain': 'Porcelain', 'SplitCloud': 'Cloud', 'SplitCharcoal': 'Charcoal',
    'DuctZinc': 'Zinc', 'DuctCloud': 'Cloud', 'DuctCharcoal': 'Charcoal',
}


def shell(h, part, width, profile):
    """Long injection-moulded case. The profile follows the rounded discharge lip."""
    rings = [[(x,y,z) for y,z in h.rounded(-width+inset, width-inset, low, high, radius, 5)]
             for x,low,high,inset,radius in profile]
    h.rings(part,rings)
    part.face(rings[0][::-1])
    part.face(rings[-1])


def indoor_unit(h, parts, centre_x, wall_y, bottom, width, depth, height):
    # Work in local depth, width and height, then face the unit into the living area.
    white,grey,dark = (parts['Split'+k] for k in ('Porcelain','Cloud','Charcoal'))
    w, d, top = width/2, depth, height
    a,b = d*.43, d*.89
    rise = top*.214
    h.fascia(grey,1.1,1.1,-w+1,w-1,1,top-1,.9,.13)
    shell(h,white,w,[
        (.72,.72,top-.9,.53,1.09), (1.3,.16,top-.43,.12,1.25),
        (1.9,0,top-.35,0,1.35), (a,0,top-.35,0,1.35),
        (b,rise,top-.35,0,1.35), (d-.85,rise+1.85,top-.46,.1,1.22),
        (d-.57,rise+2.6,top-.6,.24,1.15)])
    # A thin reveal below the removable fascia and a curved return at the edges.
    h.fascia(grey,d-.43,.32,-w+.27,w-.27,rise+1.7,top-.5,1.15,.095)
    shell(h,white,w,[
        (b-.4,rise+1.55,top-.21,.08,1.1), (b,rise+.9,top-.05,.035,1.05),
        (d-.81,rise+.9,top,0,1.05), (d-.36,rise+1.04,top-.16,.11,1.),
        (d-.17,rise+1.4,top-.55,.42,.88), (d-.09,rise+1.93,top-1,.8,.67)])

    # Recessed top return and bridging ribs.
    h.box(dark,(2.3,-w+3,top-.55),(b-1.6,w-3,top-.31),.53,.04)
    for i in range(9):
        x = 2.26+i*(b-3.98)/8
        h.box(white,(x,-w+2.85,top-.42),(x+.19,w-2.85,top-.06),.076,.03)
    for i in range(-2,3):
        y = i*(w-3)/2.5
        h.box(white,(2.1,y-.14,top-.4),(b-1.3,y+.14,top-.01),.11,.037)

    # Recess and a pair of swing blades follow the slope of the underside.
    start = {k: len(v.row['verticesCm']) for k,v in parts.items() if k.startswith('Split')}
    length = hypot(b-a,rise)
    h.fascia(dark,.13,.35,-w+2.35,w-2.35,.8,length-.32,.56,.05)
    for i in range(16):
        y = -w+3.45+i*(width-6.9)/15
        h.box(grey,(.1,y-.08,1.35),(.71,y+.08,length-.76),.064,.023)
    for f in (.35,.76):
        z = length*f
        h.fascia(white,1.01,.22,-w+2.57,w-2.57,z-length*.115,z+length*.115,.36,.065,-.24)
    c,s = (b-a)/length,rise/length
    for k,i in start.items():
        points = parts[k].row['verticesCm']
        points[i:] = [(a+s*x+c*z,y,-c*x+s*z) for x,y,z in points[i:]]

    # The small IR window sits flush on the underside of the front panel.
    h.fascia(dark,d-.04,.42,w-9.3,w-3.8,rise+1.46,rise+2.16,.33,.06)
    for y in (w-5.3,w-4.6):
        h.turned(grey,(d-.12,y,rise+1.78),h.X,[(0,.108),(.12,.108)],12)
    for k in start:
        points = parts[k].row['verticesCm']
        points[:] = [(centre_x+y,wall_y-x,bottom+z) for x,y,z in points]


def elbow(h, metal, a, corner, b, bend, radius):
    """True tangent bend in the plane of the two sloping runs."""
    incoming = h.unit(h.minus(corner,a))
    outgoing = h.unit(h.minus(b,corner))
    angle = acos(sum(x*y for x,y in zip(incoming,outgoing)))
    trim = bend*tan(angle/2)
    start = h.minus(corner,h.scale(incoming,trim))
    end = h.plus(corner,h.scale(outgoing,trim))
    axis = h.unit(h.cross(incoming,outgoing))
    inward = h.cross(axis,incoming)
    centre = h.plus(start,h.scale(inward,bend))
    levels = []
    for i in range(17):
        t = i*angle/16
        outward = h.minus(h.scale(incoming,sin(t)),h.scale(inward,cos(t)))
        levels.append([h.plus(centre,h.plus(h.scale(axis,radius*cos(tau*j/40)),
                                          h.scale(outward,bend+radius*sin(tau*j/40)))) for j in range(40)])
    h.rings(metal,levels)
    return start,end


def duct_run(h, metal, grey, points, bend, radius):
    """Smooth sheet-metal runs with rolled couplers over the elbow joints."""
    joints = [elbow(h,metal,a,c,b,bend,radius) for a,c,b in zip(points,points[1:],points[2:])]
    starts = [points[0]] + [end for _,end in joints]
    ends = [start for start,_ in joints] + [points[-1]]
    for i,(a,b) in enumerate(zip(starts,ends)):
        direction = h.minus(b,a)
        length = h.length(direction)
        h.require(length>3 and sum(x*y for x,y in zip(direction,h.minus(points[i+1],points[i])))>0,
                  'Overlapping extractor bends')
        h.turned(metal,a,direction,[(0,radius),(length,radius)],40,cap=False)
        for joint in (a,b):
            h.turned(grey,joint,direction,[(-.95,radius-.07),(-.83,radius+.18),
                                         (.83,radius+.18),(.95,radius-.07)],40,cap=False)


def wall_terminal(h, metal, dark, exhaust, outlet):
    """Folded cover with a closed backplate, recessed throat and rain-shedding blades."""
    x,y,z = outlet
    w = exhaust['terminalWidthMm']/20
    a = exhaust['terminalHeightMm']/20
    d = exhaust['terminalDepthMm']/10
    h.fascia(dark,x+.81,.81,y-w,y+w,z-a,z+a,.82,.16)
    h.fascia(metal,x+1.12,.47,y-w+1.35,y+w-1.35,z-a+1.35,z+a-1.35,.67,.085)
    h.fascia(dark,x+1.33,.36,y-w+1.86,y+w-1.86,z-a+1.86,z+a-1.86,.52,.064)
    for sign in (-1,1):
        for height in (-a+1.1,a-1.1):
            h.bolt(metal,(x+.75,y+sign*(w-1.1),z+height),h.X,.41)
        # Side cheeks taper towards the lower half of the grille.
        side = y+sign*(w-.61)
        points = dark.row['verticesCm']
        start = len(points)
        h.box(dark,(x+.6,side-.16,z-a+3.1),(x+d-.31,side+.16,z+a-.6),.13,.052)
        for i in range(start,len(points)):
            u,v,t = points[i]
            ratio = (u-x-.6)/(d-.91)
            points[i] = (u-.447*ratio*(z+a-.6-t),v,t-2.42*ratio)
    # Overhanging lid falls away from the render, with a returned drip edge.
    start = len(points)
    h.box(dark,(x+.43,y-w,z+a-.42),(x+d,y+w,z+a),.33,.08)
    for i in range(start,len(points)):
        u,v,t = points[i]
        points[i] = (u,v,t-2.63*(u-x-.43)/(d-.43))
    h.box(dark,(x+d-.34,y-w+.23,z+a-4.1),(x+d,y+w-.23,z+a-2.76),.135,.059)
    for i in range(6):
        level = z-a+2.3+i*(2*a-8.4)/5
        h.fascia(dark,x+4.4,2.88,y-w+1.25,y+w-1.25,level,level+.36,.17,.052,0)
        h.fascia(metal,x+4.47,.15,y-w+1.36,y+w-1.36,level+.07,level+.23,.074,.034,0)


def hangers(h, metal, grey, a, b, radius):
    """Split clamps on short ceiling drops, following the pitched duct."""
    direction = h.minus(b,a)
    for x in (1069.,1128.1,1198.):
        y = a[1]
        z = a[2]+(x-a[0])*(b[2]-a[2])/(b[0]-a[0])
        h.turned(grey,(x,y,z),direction,[(-1.35,radius-.08),(-1.2,radius+.43),
                                        (1.2,radius+.43),(1.35,radius-.08)],40,cap=False)
        h.turned(grey,(x,y,260),h.Z,[(-.86,1.02),(-.58,2.4),(0,2.4)],24)
        h.rod(metal,(x,y,z+radius),(x,y,259.6),.41,12)
        for sign in (-1,1):
            yc = y+sign*(radius+.91)
            h.box(grey,(x-1.15,yc-1.12,z-.28),(x+1.15,yc+1.12,z+.28),.19,.084)
            h.bolt(metal,(x,yc,z+.24),h.Z,.5)


def duct(h, parts, spec):
    exhaust = spec['exhaust']
    metal,grey,dark = (parts['Duct'+k] for k in ('Zinc','Cloud','Charcoal'))
    points = [((x-15200)/10,(10800-y)/10,z/10) for x,y,z in exhaust['axisMm']]
    radius = exhaust['diameterMm']/20
    # The fan housing rests on the existing filter cassette, 1600 mm above the floor.
    x,y,z = points[0]
    h.box(grey,(x-18,y-11,160),(x+18,y+11,z-7),1.2,.26)
    h.turned(metal,(x,y,z),h.Z,[(-7.3,10.5),(-6.3,10.5),(-3,radius),(.2,radius)],40,cap=False)
    duct_run(h,metal,grey,points,exhaust['bendRadiusMm']/10,radius)
    # Collars sit on the partition faces and on the inside of the east wall.
    a,b = points[2:4]
    for wall,sign in ((-21.2,-1),(8.8,1)):
        height = a[2]+(wall-a[1])*(b[2]-a[2])/(b[1]-a[1])
        h.turned(grey,(a[0],wall,height),(0,sign,0),
                 [(-.1,11.1),(.26,11.1),(.58,10.8),(.74,8.5),(1.2,8.2),(1.4,7.41)],48,cap=False)
    a,b = points[-2:]
    height = a[2]+(1231-a[0])*(b[2]-a[2])/(b[0]-a[0])
    h.turned(grey,(1231,b[1],height),(-1,0,0),
             [(-.12,11.7),(.26,11.7),(.58,11.3),(.72,8.2),(1.3,7.42)],48,cap=False)
    hangers(h,metal,grey,a,b,radius)
    wall_terminal(h,metal,dark,exhaust,b)


def build(h):
    spec = json.loads(SOURCE.read_bytes())
    parts = {k: h.geometry.Part(k) for k in MATERIALS}
    ac = spec['cooling']
    indoor_unit(h, parts, (ac['centerXmm']-15200)/10, (10800-ac['wallYmm'])/10,
                ac['bottomMm']/10, ac['widthMm']/10, ac['depthMm']/10, ac['heightMm']/10)
    duct(h, parts, spec)
    return parts
