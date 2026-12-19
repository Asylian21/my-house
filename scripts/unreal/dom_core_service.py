"""Room 1.07 impression, centimetres. The casing sizes and ports follow the two product sheets."""
from math import cos, sin, tau

import dom_core as core

# Linear reflectances. A separate powder finish avoids bright metallic highlights on insulation.
FINISHES = {
    'Porcelain': ((.82,.83,.82), .32, .03),
    'Cloud': ((.55,.585,.606), .49, .08),
    'Zinc': ((.41,.45,.48), .37, .72),
    'Charcoal': ((.044,.051,.056), .51, .12),
    'Linen': ((.43,.30,.183), .66, 0.),
    'Blue': ((.029,.184,.37), .38, .08),
    'Red': ((.54,.046,.017), .41, .05),
}
TANK = core.SPEC['dhw']
VENT = core.SPEC['ventilation']
RACK = core.SPEC['rack']
WEST = (TANK['wallXmm']-15200)/10
CY = (10800-TANK['centerYmm'])/10
HALF_WIDTH = TANK['widthMm']/20
BOTTOM = TANK['bottomMm']/10
VY = (10800-VENT['startYmm'])/10
Z0 = VENT['bottomMm']/10
Z1 = Z0 + VENT['caseHeightMm']/10
RX = WEST + RACK['wallGapMm']/10
RY = (10800-RACK['startYmm'])/10
BOXES = {
    TANK['model']: ((WEST,CY-HALF_WIDTH,BOTTOM),
                    (WEST+TANK['depthMm']/10,CY+HALF_WIDTH,BOTTOM+TANK['heightMm']/10)),
    VENT['model']: ((WEST,VY-VENT['widthMm']/10,Z0), (WEST+VENT['depthMm']/10,VY,Z1)),
    'Otvorený regál': ((RX,RY-RACK['widthMm']/10,0), (RX+RACK['depthMm']/10,RY,RACK['heightMm']/10)),
}


def place(parts, first, to_world):
    for key,part in parts.items():
        vertices = part.row['verticesCm']
        start = first[key]
        vertices[start:] = [to_world(*v) for v in vertices[start:]]


def water_heater(h, p):
    # The gauge already faces +X. Keep the port order when seen from the aisle.
    first = {k:len(part.row['verticesCm']) for k,part in p.items()}
    white, grey, dark, zinc = (p[k] for k in ('Porcelain','Cloud','Charcoal','Zinc'))
    wall, front = 0., TANK['depthMm']/10
    y0, y1 = -HALF_WIDTH, HALF_WIDTH
    bottom, top = BOTTOM, BOTTOM + TANK['heightMm']/10
    back = TANK['wallGapMm']/10
    z = top - TANK['bracketFromTopMm']/10
    for sign in (-1,1):
        y = sign*TANK['bracketSpanMm']/20
        h.box(zinc,(wall,y-2.1,z-5),(wall+.62,y+2.1,z+2),.23,.08)
        h.box(zinc,(wall+.4,y-2.1,z-5),(back+4,y+2.1,z-2),.42,.12)
        h.bolt(dark,(wall+.55,y,z),h.X,.73)

    # Rounded enamel jacket, rolled lid and removable underside inspection cover.
    x = front-.74
    h.box(white,(back,y0,bottom+4),(x,y1,top-2.1),9.5,.44)
    h.box(grey,(back+.16,y0+.16,top-2.32),(x-.16,y1-.16,top-1.86),9.34,.08)
    h.box(white,(back,y0,top-1.96),(x,y1,top),9.5,.77)
    h.box(grey,(back+.25,y0+.25,bottom+3.54),(x-.25,y1-.25,bottom+4.22),9.25,.18)
    h.box(dark,(back+17,-13,bottom+.14),(x-2,13,bottom+3.8),6.2,.64)
    for y in (-9,9):
        h.bolt(zinc,(x-7,y,bottom+.33),(0,0,-1),.43)

    # Front pointer thermometer, with the coil concealed inside the enamel vessel.
    z = top-24
    h.fascia(grey,x+.43,1.2,-3.79,3.79,z-1.6,z+6.34,.58,.13)
    h.fascia(dark,x+.54,.31,-3.4,3.4,z-1.01,z+5.95,.32,.052)
    for i in range(11):
        a = (i-5)*.212
        def tip(radius):
            return (x+.56,radius*sin(a),z+.05+radius*cos(a))
        h.rod(white if i<9 else p['Red'],tip(2.94),tip(3.43),.068,7)
    h.rod(white,(x+.62,0,z),(x+.62,-.66,z+2.95),.104,9)
    h.turned(zinc,(x+.53,0,z),h.X,[(0,.33),(.21,.33)],12)
    # From the aisle (+X), left to right is decreasing Y. No external pipes assumed.
    colors = ('Red','Red','Cloud','Blue','Blue')  # coil in, hot, circulation, cold, coil out
    for offset,color in zip(TANK['portOffsetsMm'],colors):
        org = (TANK['portWallOffsetMm']/10,-offset/10,bottom)
        h.turned(p[color],org,h.Z,[(2.72,2.03),(2.98,2.34),(3.75,2.34)],24)
        h.turned(zinc,org,h.Z,[(1.92,1.72),(2.03,1.84),(2.82,1.84)],6,flat=True)
        thread = [(i*.16,1.31 if i%2 else 1.21) for i in range(14)]
        h.turned(zinc,org,h.Z,[(.19,.96),(0,.96),*thread],20,cap=False)
        h.turned(dark,org,h.Z,[(.17,.97),(.28,.97)],20)
    place(p,first,lambda x,y,z: (WEST+x,CY+y,z))


def ventilation(h,p):
    # Local X goes right when facing the controls. Local Y is depth from the wall.
    first = {k:len(part.row['verticesCm']) for k,part in p.items()}
    white, grey, dark, zinc = (p[k] for k in ('Porcelain','Cloud','Charcoal','Zinc'))
    x, y = (VENT['widthMm']-VENT['caseWidthMm'])/10, VENT['depthMm']/10
    end = x + VENT['caseWidthMm']/10
    # Back rail, rolled corners and removable front service panel, facing the aisle.
    for mount in (x+7,end-10):
        h.box(zinc,(mount,0.,Z0+4),(mount+3,1.6,Z1-3),.31,.11)
    h.box(white,(x,1.2,Z0),(end,y-1.84,Z1),1.25,.34)
    h.box(dark,(x+.6,y-2.1,Z0+.43),(end-.6,y-.9,Z1-.46),.32,.08)
    h.box(white,(x+.13,y-1.49,Z0+.13),(end-.13,y-.3,Z1-.13),.42,.16)
    h.box(grey,(0.,4,Z0+4),(x+.01,y-7,Z0+49),.86,.19)
    for z in (Z0+1.75,Z1-1.75):
        for xc in (x+2.25,end-2.25):
            h.bolt(zinc,(xc,y-.32,z),h.Y,.46)
    # Raised letter outlines and a small blue maker's plate.
    h.box(dark,(end-23,y-.42,Z1-6.7),(end-4,y-.06,Z1-3.3),.11,.036)
    h.box(p['Blue'],(end-23,y-.14,Z1-7.1),(end-5,y+.02,Z1-6.24),.053,.021)
    for k in range(5):
        h.box(white,(end-21+k*3.1,y-.12,Z1-5.86),(end-19+k*3.1,y+.01,Z1-4.03),.05,.013)
    mid = Z0+31
    def stroke(points):
        for (a,b),(c,d) in zip(points,points[1:]):
            h.rod(grey,(x+a,y-.48,mid+b),(x+c,y-.48,mid+d),.42,8)
    stroke([(26+9.6*cos(i*tau/32),9.6*sin(i*tau/32)) for i in range(33)])
    stroke([(35.5,9.5),(35.5,-9.6)])
    stroke([(48,9.5),(48,-9.6)])
    stroke([(48,14),(48,16.5)])
    stroke([(59,-9.6),(59,9.6)])
    stroke([(59,4.2),(63,8.5),(66,9.54),(70,9.54)])
    # Four Ø198 top ports. Runs end at the ceiling, with no outside intake assumed.
    r = VENT['neckDiameterMm']/20
    high = VENT['ceilingMm']/10
    for i,(dx,dy) in enumerate(VENT['portsFromCaseRearLeftMm']):
        origin = (x+dx/10,dy/10,Z1)
        h.turned(zinc,origin,h.Z,[(-.14,r+.6),(.27,r+.6),(.39,r),(6,r)],44,cap=False)
        h.turned(dark,origin,h.Z,[(1.2,r+.42),(1.9,r+.42),(2.1,r+.1)],40,cap=False)
        h.turned(grey,origin,h.Z,[(2.4,10.1),(2.8,10.55),(high-Z1,10.55)],48,cap=False)
        for z in (3.4,12.5,high-Z1-3):
            h.turned(zinc,origin,h.Z,[(z,10.53),(z+.18,10.72),(z+1.16,10.72),(z+1.27,10.52)],44,cap=False)
        h.turned(p['Blue' if i in (0,3) else 'Red'], origin,h.Z,
                 [(6.6,10.57),(7.7,10.57)],44,cap=False)
        h.turned(white,origin,h.Z,[(high-Z1-.7,11.3),(high-Z1-.08,11.8)],44,cap=False)
    # Removable trap and drain drop behind the free-standing rack.
    cx = x+45.9
    for a,b in (((cx,24.2,Z0),(cx,24.2,105)),((cx,24.2,105),(cx,24.2,96)),
                ((cx,24.2,96),(cx,14.2,96)),((cx,14.2,96),(cx,14.2,103)),
                ((cx,14.2,103),(cx,3.2,102)),((cx,3.2,102),(cx,3.2,10))):
        h.rod(grey,a,b,1.58,18)
        h.turned(white,b,h.Z,[(-1.73,1.79),(1.7,1.79)],18)
    h.rod(grey,(cx,3.2,10),(cx,0.,10),1.6,18)
    h.turned(white,(cx,0.,10),h.Y,[(0,3.8),(.65,3.8)],26)
    place(p,first,lambda x,y,z: (WEST+y,VY-x,z))


def rack(h,p):
    first = {k:len(part.row['verticesCm']) for k,part in p.items()}
    frame, timber, zinc = (p[k] for k in ('Charcoal','Linen','Zinc'))
    x, y = 0., 0.
    end, front, top = (RACK[k]/10 for k in ('widthMm','depthMm','heightMm'))
    for a in (x+.91,end-.91):
        for b in (y+.91,front-.91):
            h.box(frame,(a-.91,b-.91,.52),(a+.91,b+.91,top),.29,.073)
            h.turned(frame,(a,b,0),h.Z,[(0,.89),(1,.89)],12)
            for z in RACK['shelfHeightsMm']:
                h.bolt(zinc,(a,b+.89,z/10-.9),h.Y,.31)
    for a,b in ((x+1.4,end-1.4),(end-1.4,x+1.4)):
        h.rod(frame,(a,y+1.05,9),(b,y+1.05,68.9),.29)
    for zmm in RACK['shelfHeightsMm']:
        z = zmm/10
        for b in (y+1,front-2.2):
            h.box(frame,(x+1.,b,z-1.96),(end-1,b+1.2,z-.3),.2,.047)
        for j in range(5):
            b = y+.63+5.44*j
            h.box(timber,(x+1.9,b,z-.65),(end-1.9,b+4.92,z+.6),.21,.067)
    place(p,first,lambda x,y,z: (RX+y,RY-x,z))


def build(h):
    parts = {k:h.geometry.Part(k) for k in FINISHES}
    water_heater(h,parts)
    ventilation(h,parts)
    rack(h,parts)
    return parts
