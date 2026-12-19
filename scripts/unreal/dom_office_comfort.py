"""Upholstered reading chair and wall split in room 1.04. Unreal centimetres."""
import json
from math import cos, exp, radians, sin, tau
from pathlib import Path

import dom_kitchen_air as air

SOURCE = Path(__file__).resolve().parents[2] / 'lib/office-comfort.json'
SPEC = json.loads(SOURCE.read_bytes())
CHAIR = SPEC['armchair']
AC = SPEC['cooling']
CHAIR_BOUNDS = {
    'centerCm': ((CHAIR['centerXmm']-15200)/10, (10800-CHAIR['centerYmm'])/10, CHAIR['heightMm']/20),
    'sizeCm': (CHAIR['depthMm']/10, CHAIR['widthMm']/10, CHAIR['heightMm']/10),
    'yawDegrees': -CHAIR['degreesSouthOfWest'],
}
MATERIALS = {
    'SplitPorcelain': 'Porcelain', 'SplitCloud': 'Cloud', 'SplitCharcoal': 'Charcoal',
    'ChairSand': 'M_Dom2_cloth_eeaff2c9824a2a15', 'ChairOak': 'M_Dom2_oak_8d23772668f6959e',
    'ChairPiping': 'M_Woven_8554e893c605254c', 'ChairOlive': 'M_Woven_2e76371783dc1f00',
}


def cooling(h, parts):
    air.indoor_unit(h, parts, 0, 0, AC['bottomMm']/10,
                    AC['widthMm']/10, AC['depthMm']/10, AC['heightMm']/10)
    wall = (AC['wallXmm']-15200)/10
    centre = (10800-AC['centerYmm'])/10
    for k,part in parts.items():
        if k.startswith('Split'):
            pts = part.row['verticesCm']
            pts[:] = [(wall+y,centre-x,z) for x,y,z in pts]


def rounded(t, power):
    """Superellipse sampled by radial angle, including the nearly flat shoulders."""
    x,y = cos(t),sin(t)
    r = (abs(x)**power+abs(y)**power)**(-1/power)
    return x*r,y*r


def piping(h, part, points, reference, size=.165, closed=True):
    """A narrow stitched welt on the actual upholstery surface."""
    rings = []
    for i,point in enumerate(points):
        a = points[i-1] if i or closed else point
        b = points[(i+1)%len(points)] if closed or i+1<len(points) else point
        t = h.unit(h.minus(b,a))
        u = h.unit(h.cross(t,reference))
        v = h.cross(t,u)
        rings.append([h.plus(point,h.plus(h.scale(u,size*cos(tau*j/8)),
                                         h.scale(v,size*sin(tau*j/8)))) for j in range(8)])
    h.rings(part,rings,closed=closed)
    if not closed:
        part.face(rings[0][::-1])
        part.face(rings[-1])


def cushion(h, part, welt, shape, reference, power, seams, count=64):
    """Plump rectangular cushion with rolled seams and a continuous crown."""
    outline = [rounded(tau*i/count,power) for i in range(count)]
    def ring(angle):
        r,w = rounded(angle,3.55)
        return [shape(r*u,r*v,w) for u,v in outline]
    levels = [ring(i*tau/40) for i in range(-9,10)]
    h.rings(part,levels)
    for sign,edge in ((-1,levels[0]),(1,levels[-1])):
        perimeter = edge if sign>0 else edge[::-1]
        radial = outline if sign>0 else outline[::-1]
        part.surface([shape(0,0,sign),*perimeter],
                     [(0,i+1,(i+1)%count+1) for i in range(count)],
                     [(0.,0.),*radial])
    for phase in seams:
        piping(h,welt,ring(phase),reference)


def wraparound(h, cloth, welt):
    # One curved shell from the left arm to the right, with a higher, raked back.
    # Each station stores centre, outward normal, thickness scale, and arm height.
    side = []
    for j in range(7):
        t = (j-6)*.23
        side.append((-34+7.5*sin(t),-36.,0.,-1.,cos(t),58.))
    for j in range(1,17):
        u = j/16
        side.append((-34+56*u,-36.,0.,-1.,1.,58.+3.6*u+8*u**3))
    for j in range(1,11):
        t = j*tau/40
        side.append((22+11*sin(t),-25-11*cos(t),sin(t),-cos(t),1.,69.6+7.9*sin(t)))
    for j in range(1,8):
        u = j/8
        side.append((33.,-25*(1-u),1.,0.,1.,77.5+1.5*u*(2-u)))
    stations = side+[(33.,0.,1.,0.,1.,79.)]+[(x,-y,nx,-ny,q,z) for x,y,nx,ny,q,z in reversed(side)]
    def section(station,angle):
        x,y,nx,ny,scale,high = station
        u,v = rounded(angle,3.7)
        z = (high+16.8)/2-scale*v*(high-16.8)/2
        thickness = 7*scale*u
        return x+nx*(thickness+.119*(z-27)), y+ny*thickness, z
    levels = [[section(s,tau*j/36) for j in range(36)] for s in stations]
    h.rings(cloth,levels)
    cloth.face(levels[0][::-1])
    cloth.face(levels[-1])
    piping(h,welt,[section(s,-.75) for s in stations],h.Z,.155,False)


def frame(h, oak):
    # Splayed, tapered legs, flush-cut at floor level, supporting an eased oak apron.
    for side in (-1,1):
        for end in (-1,1):
            rings = []
            for z,r in ((0,1.66),(.25,1.9),(1.2,1.96),(12.3,2.52),(14.6,2.58)):
                cx,cy = end*(34-z*.204),side*(33-z*.185)
                rings.append([(cx+r*cos(tau*i/20),cy+r*sin(tau*i/20),z) for i in range(20)])
            h.rings(oak,rings)
            oak.face(rings[0][::-1])
    h.box(oak,(-37.1,-38.9,13.4),(36.5,38.9,17.4),8.6,.47)


def chair(h, parts):
    sand,oak,welt,olive = (parts['Chair'+key] for key in ('Sand','Oak','Piping','Olive'))
    frame(h,oak)
    wraparound(h,sand,welt)
    cushion(h,sand,welt,lambda u,v,w: (-1.6+38*u,38.4*v,22+5.9*w),h.Z,6.2,())
    def seat(u,v,w):
        # A gentle rearward seat pitch with the crown just behind the leading edge.
        return -10.6+34.4*u,29.8*v,34.7+8.3*w-.94*u-.32*v*v
    start = len(sand.row['verticesCm'])
    cushion(h,sand,welt,seat,h.Z,5.4,(-.59,.61))
    crown = max(p[2] for p in sand.row['verticesCm'][start:])
    def back(u,v,w):
        # The lower edge sinks into the seat. Two shallow pulls relieve the back cushion.
        tuft = exp(-((abs(u)-.414)**2*95+(v-.07)**2*80))
        crease = .46*sin(14*u+.3)*abs(v)**5
        x = 22.8+5.35*v-10.15*w-2.25*u*u+2.01*tuft*max(0,w)+crease
        return x,-29.3*u,61.1+26.9*v-.43*u*u
    cushion(h,sand,welt,back,h.X,4.2,(.48,))
    def lumbar(u,v,w):
        # Soft linen bolster, set slightly off-centre, with pinched corners.
        crinkle = .46*cos(14*u+v)*v**4
        return (7.4+1.9*v-6.95*w-.86*u*u+crinkle,
                1.8-21.7*u+.64*v,52+10.7*v+.75*u-.62*w*w)
    cushion(h,olive,welt,lumbar,h.X,3.85,(0.,))
    # Fit the sculpted piece in the nominal proxy, retaining the specified seat crown.
    batches = [p for k,p in parts.items() if k.startswith('Chair')]
    pts = [v for part in batches for v in part.row['verticesCm']]
    front,left,_ = [min(v[i] for v in pts) for i in range(3)]
    rear,right,high = [max(v[i] for v in pts) for i in range(3)]
    depth,width,height = CHAIR_BOUNDS['sizeCm']
    cx,cy,_ = CHAIR_BOUNDS['centerCm']
    t = radians(CHAIR_BOUNDS['yawDegrees'])
    seat_z = CHAIR['seatHeightMm']/10
    def position(x,y,z):
        x = depth*((x-front)/(rear-front)-.5)
        y = width*((y-left)/(right-left)-.5)
        z = z*seat_z/crown if z<=crown else seat_z+(z-crown)*(height-seat_z)/(high-crown)
        return cx+x*cos(t)-y*sin(t), cy+x*sin(t)+y*cos(t), z
    for part in batches:
        points = part.row['verticesCm']
        points[:] = [position(*p) for p in points]


def build(h):
    parts = {k:h.geometry.Part(k) for k in MATERIALS}
    cooling(h,parts)
    chair(h,parts)
    return parts
