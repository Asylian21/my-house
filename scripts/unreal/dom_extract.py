"""V1 hood and separate V2 sanitary extraction, in Unreal world centimetres."""
import json
from math import sqrt

import dom_fittings as fittings
import dom_kitchen_air as air

h = fittings.sibling('interior-textiles-utility')
SOURCE = air.SOURCE
FINISHES = {
    'V1Zinc': 'Zinc', 'V1Cloud': 'Cloud',
    'V2WC': 'Porcelain', 'V2Bath': 'Porcelain', 'V2Common': 'Porcelain',
    'V2Cloud': 'Cloud', 'V2Charcoal': 'Charcoal',
    **{k+'Terminal'+s: s for k in ('V1', 'V2') for s in ('Zinc', 'Charcoal')},
}


def axes(spec):
    return [((x-15200)/10, (10800-y)/10, z/10) for x, y, z in spec['axisMm']]


def at(a, b, axis, coordinate):
    t = (coordinate-a[axis])/(b[axis]-a[axis])
    h.require(0 < t < 1, 'Support or sleeve outside duct')
    return h.plus(a, h.scale(h.minus(b, a), t))


def sleeve(part, a, b, axis, wall, sign, r):
    normal = h.scale((h.X, h.Y)[axis], sign)
    h.turned(part, at(a,b,axis,wall), normal,
             [(-.12,r+2.35),(.22,r+2.35),(.39,r+2.22),(.56,r+.6),
              (.94,r+.38),(1.02,r+.14),(.95,r-.1)], 48, cap=False)


def hangers(metal, trim, a, b, axis, stations, r):
    direction = h.minus(b,a)
    for pos in stations:
        x,y,z = at(a,b,axis,pos)
        h.require(z+r+1 < 260, 'Pipe hanger intersects the ceiling')
        h.turned(trim,(x,y,z),direction,[(-1.22,r-.05),(-1.1,r+.34),
                                         (1.1,r+.34),(1.22,r-.05)],40,cap=False)
        h.turned(trim,(x,y,260),h.Z,[(-.74,1.),(-.52,2.1),(0,2.1)],24)
        h.rod(metal,(x,y,z+r),(x,y,259.6),.33,12)
        for side in (-1,1):
            xc = x+axis*side*(r+.84)
            yc = y+(1-axis)*side*(r+.84)
            h.box(trim,(xc-.98,yc-.98,z-.2),(xc+.98,yc+.98,z+.2),.2,.06)
            h.bolt(metal,(xc,yc,z+.17),h.Z,.43)


def terminal(parts, key, spec):
    # The wall cassette, canted cheeks, folded drip edge and six blades
    # retain the same family of finishes as the previous east grille.
    air.wall_terminal(h, parts[key+'TerminalZinc'], parts[key+'TerminalCharcoal'],
                      spec, axes(spec)[-1])


def hood(parts, spec):
    metal, trim = parts['V1Zinc'], parts['V1Cloud']
    route = axes(spec)
    r = spec['diameterMm']/20
    # Keep the existing Miele filter and the fan housing inside the cabinet.
    x,y,z = route[0]
    h.box(trim,(x-18,y-11,160),(x+18,y+11,z-7),1.2,.26)
    h.turned(metal,(x,y,z),h.Z,[(-7.3,10.5),(-6.3,10.5),(-3,r),(.2,r)],40,cap=False)
    air.duct_run(h,metal,trim,route,spec['bendRadiusMm']/10,r)
    a,b,c = route[1:]
    for wall,sign in ((-21.2,-1),(8.8,1)):
        sleeve(trim,a,b,1,wall,sign,r)
    sleeve(trim,b,c,0,1231,-1,r)
    hangers(metal,trim,a,b,1,(32,127,226),r)
    hangers(metal,trim,b,c,0,(1016,1106,1196),r)
    terminal(parts,'V1',spec)


def intake(white, grey, dark, point, r):
    """Down-facing slotted diffuser at the open end of a short drop."""
    x,y,z = point
    # Turn back the inner edge of the flared rim and recess the throat.
    h.turned(white,point,h.Z,[(.84,r-.45),(.12,r-.45),(0,r-.29),(0,r+1.86),
             (.13,r+2.04),(.58,r+2.04),(.76,r+1.94),(1.14,r+.67),
             (1.45,r+.29),(2.28,r+.29),(2.4,r+.19),(2.4,r-.09)],48,cap=False)
    h.turned(dark,point,h.Z,[(.9,r-.09),(1.07,r-.09)],48)
    h.turned(grey,point,h.Z,[(.06,r+.83),(-.02,r+.9),(.06,r+.97)],48,cap=False)
    # Vary each louvre length with the chord, keeping the seams under the lip.
    count = int((r-.7)/.81)
    for i in range(-count,count+1):
        offset = .81*i
        half = sqrt((r-.14)**2-offset**2)
        h.box(white,(x-half,y+offset-.16,z+.13),(x+half,y+offset+.16,z+.72),.113,.046)
    for sign in (-1,1):
        h.turned(grey,(x+sign*(r+1.42),y,z),h.Z,[(-.04,.168),(.09,.21)],12)


def fan(white, grey, dark, point, direction, spec, r):
    """Inline fan with tapered sockets, removable centre and two split bands."""
    length = spec['fanLengthMm']/10
    body = spec['fanDiameterMm']/20
    n = h.unit(direction)
    origin = h.minus(point,h.scale(n,length/2))
    front = [(0,r-.08),(.24,r+.37),(3.14,r+.37),(3.39,r+.26),
             (5.76,body-.24),(6.06,body)]
    h.turned(white,origin,n,front+[(length-x,y) for x,y in reversed(front)],48,cap=False)
    for t in (7.2,length-7.2):
        p = h.plus(origin,h.scale(n,t))
        x,y,z = p
        h.turned(dark,p,n,[(-.98,body-.1),(-.91,body+.06),(.91,body+.06),
                           (.98,body-.1)],48,cap=False)
        h.turned(grey,p,n,[(-.75,body),(-.67,body+.28),(.67,body+.28),(.75,body)],48,cap=False)
        # Latches face the room. A short standoff connects each band to the soffit.
        h.box(white,(x-1.28,y+body-.32,z-1.34),(x+1.28,y+body+.69,z+1.34),.39,.11)
        h.bolt(dark,(x,y+body+.61,z),h.Y,.43)
        h.box(grey,(x-1.62,y-2.8,z+body-.44),(x+1.62,y+2.8,259.8),.54,.12)
        h.box(white,(x-2.4,y-4.,259.53),(x+2.4,y+4.,260),.61,.12)


def sanitary(parts, spec):
    wc, bath, common = (spec[k] for k in ('wc','bath','common'))
    grey, dark = parts['V2Cloud'], parts['V2Charcoal']
    body = parts['V2Common']
    start,end = axes(common)
    r = common['diameterMm']/20
    # Both branches terminate inside the reducer or branch socket. The
    # lower grilles are in room air, with clear wall and ceiling space.
    for data,key,trim in ((wc,'V2WC',16.), (bath,'V2Bath',13.)):
        route = axes(data)
        h.require(route[-1] == start, 'Detached sanitary branch')
        radius = data['diameterMm']/20
        route[-1] = h.plus(start,h.scale(h.unit(h.minus(route[-2],start)),trim))
        intake(parts[key],grey,dark,route[0],radius)
        # The collar on the intake already covers the start of the drop.
        route[0] = h.plus(route[0],h.scale(h.Z,1.35))
        air.duct_run(h,parts[key],grey,route,data['bendRadiusMm']/10,radius)
    _,wc_elbow,wc_corner,_ = axes(wc)
    for wall,sign in ((188.8,-1),(202.8,1)):
        sleeve(grey,wc_elbow,wc_corner,1,wall,sign,wc['diameterMm']/20)
    hangers(parts['V2WC'],grey,wc_elbow,wc_corner,1,(247,),wc['diameterMm']/20)
    hangers(parts['V2WC'],grey,wc_corner,start,0,(933,),wc['diameterMm']/20)
    hangers(parts['V2Bath'],grey,*axes(bath)[1:],1,(352,),bath['diameterMm']/20)

    direction = h.minus(end,start)
    # A tapered socket on the WC leg, then a short tee into the shared
    # Ø160 run. The bath branch seats through a raised saddle on its side.
    small = wc['diameterMm']/20
    side = bath['diameterMm']/20
    h.turned(body,start,direction,[(-16.4,small-.05),(-14.6,small+.15),
             (-9.8,r-.08),(-9.45,r+.16),(9.38,r+.16),(9.7,r),
             (h.length(direction),r)],48,cap=False)
    h.turned(body,start,h.minus(axes(bath)[1],start),[(3,side+.85),(7.65,side+.85),
             (8.31,side+.52),(9.12,side+.21),(12.47,side+.21),(13.35,side-.08)],40,cap=False)
    for offset in (-9.5,9.5):
        p = h.plus(start,h.scale(h.unit(direction),offset))
        h.turned(grey,p,direction,[(-.62,r-.34),(-.5,r+.32),(.5,r+.32),(.62,r-.34)],48,cap=False)
    centre = at(start,end,0,(common['fanCenterXmm']-15200)/10)
    fan(body,grey,dark,centre,direction,common,r)
    hangers(body,grey,start,end,0,(1104,1197),r)
    sleeve(grey,start,end,0,1231,-1,r)
    terminal(parts,'V2',common)


def build():
    spec = json.loads(SOURCE.read_bytes())
    parts = {k: h.geometry.Part(k) for k in FINISHES}
    hood(parts,spec['exhaust'])
    sanitary(parts,spec['sanitary'])
    batches = {}
    for key, part in parts.items():
        # Both utility hardware and the native fittings writer use clockwise
        # face indices in the same centimetre frame. Keep the welded bend rings.
        row = part.row
        batch = fittings.geo.Batch(FINISHES[key])
        batch.vertices, batch.uv = row['verticesCm'], row['uvs']
        batch.colors = [(1.,1.,1.,1.)] * len(batch.vertices)
        idx = row['indices']
        batch.tris = [tuple(idx[i:i+3]) for i in range(0,len(idx),3)]
        h.require(batch.tris and len(batch.vertices) == len(batch.uv), 'Incomplete vent mesh ' + key)
        batches[key] = batch
    return batches
