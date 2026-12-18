"""Small, native-centimetre assemblies for the Dom 2 courtyard and street.

Generated solids use the same local glTF basis and bevel profile as the installed
glasshouse. Mesh data is shared between the three leaves of the tracked gate.
The opaque shadow pass sees silhouettes, while simple moving boxes serve picking
and player collision, independent of fine handrails or see-through slats.
"""
from collections import defaultdict
from importlib import util
import hashlib
import math
from pathlib import Path
import random


def module(name):
    path = Path(__file__).with_name(name + '.py')
    spec = util.spec_from_file_location('brezi_exterior_' + name.replace('-', '_'), path)
    result = util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


shell = module('garden-greenhouse-shell')
corner = module('garden-corner-layout')
gate = module('garden-gate-layout')
require = shell.require
X, Y, Z = shell.X_AXIS, shell.Y_AXIS, shell.UP
bar, tube = shell.bar, shell.tube
STATIC = 'DomExteriorDetail'
CAR_LEFT, CAR_RIGHT = gate.GATE_CLEAR_X_CM[0], gate.RAIL_THRESHOLD_CM[2]
LAP = 10.
PANEL = (CAR_RIGHT - CAR_LEFT + 2. * LAP) / 3.
RAILS = (764.5, 769., 773.5)
GH_CENTER = corner.world_point(.475, -122.8, 57.3)
GH_HINGE = corner.world_point(*shell.HINGE, 57.3)
PEDESTRIAN_CENTER = (1578.3088, 65.0363, 80.)
PEDESTRIAN_YAW = -math.degrees(math.asin(.4/120.))
PEDESTRIAN_HINGE = (1575.5, 124.4, 80.)
DEPTH = 3.8
GH_TAG = 'DomGreenhouseDoor'
WICKET_TAG = 'DomGatePedestrian'
SHELL_REPLACE = ('Aluminium', 'Gaskets', 'Fittings', 'PaneEdges', 'GlassDoor')
# The physical fence runs, entry and house dimension remain fixed. The static
# study put the west support directly across the sliding tracks. Shift the tracks
# within the same 26 cm threshold and park all three panels behind the fence.
REPLACE_GATE = ('DOM_01840', 'DOM_01841', 'DOM_01842', 'DOM_01843',
                'DOM_01844', 'DOM_01846', 'DOM_01847', 'DOM_01848', 'DOM_01849')


def moving_leaves():
    for index, y in enumerate(RAILS):
        x = CAR_LEFT + PANEL / 2. + index * (PANEL - LAP)
        yield dict(tag='DomGateTrack' + str(index), center=(x,y,80.), yaw=0.,
                   size=(PANEL,DEPTH,153.), moveX=-1397.25-x, parts=['TrackPanel', 'TrackHardware'])
    yield dict(tag=WICKET_TAG, center=PEDESTRIAN_CENTER, yaw=PEDESTRIAN_YAW,
               size=(5.2,118.7,153.), pivot=PEDESTRIAN_HINGE, angle=-96.,
               parts=['Wicket', 'WicketHardware'])
    yield dict(tag=GH_TAG, center=GH_CENTER, yaw=corner.YAW_DEG,
               size=(83.65,3.2,206.2), pivot=GH_HINGE, angle=84.,
               parts=['Door'+s for s in SHELL_REPLACE])


def build_gates(p):
    frame, details = p['TrackPanel'], p['TrackHardware']
    half = PANEL * .5
    for z in (-73.5, 73.5):
        bar(frame, (-half,0,z), (half,0,z), DEPTH, 6.)
    for sign in (-1,1):
        x = sign*(half-2.6)
        bar(frame,(x,0,-70.5),(x,0,70.5),DEPTH,5.2)
        # Recessed rollers with hub caps and fasteners.
        x = sign*(half-11.)
        tube(details,(x,-1.34,-76.55),(x,1.34,-76.55),3.22,18)
        tube(details,(x,-1.53,-76.55),(x,1.53,-76.55),1.2,12)
        for z in (-73.5,73.5):
            tube(details,(sign*(half-2.6),-1.96,z),(sign*(half-2.6),1.96,z),.38,8)
    for i in range(-6,7):
        x=10.4*i
        bar(frame,(x,0.,-70.5),(x,0.,70.5),2.5,6.)

    # Maintain the hidden flush RAL 7016 wicket, with 1.3 mm reveals on the
    # cover strips and narrow heels between the reinforcement and the handle.
    wicket, handle = p['Wicket'], p['WicketHardware']
    bar(wicket,(0,-59.35,0),(0,59.35,0),5.2,153.,X)
    for side in (-1.,1.):
        x=side*2.7
        for y in (-57.3,57.3):
            bar(wicket,(x,y,-76.45),(x,y,76.45),.22,3.8,X)
        for z in (-74.6,74.6):
            bar(wicket,(x,-55.3,z),(x,55.3,z),.22,3.5,X)
        for z in (10.,34.):
            tube(handle,(side*2.61,-38.,z),(side*6.92,-38.,z),.86)
        tube(handle,(side*6.9,-38.,7.),(side*6.9,-38.,37.),1.3,24)
    for z in (-56.,0.,56.):
        tube(handle,(-2.61,59.3,z-3.1),(-2.61,59.3,z+3.1),.98,16)
        bar(wicket,(-2.75,54.,z),(-2.75,59.,z),.3,4.,X)

    bed, rail, post = p['Threshold'], p['Tracks'], p['Support']
    left, low, right, high=gate.RAIL_THRESHOLD_CM
    # Channels are recessed in the threshold with a small steel crown. Leave
    # isolated gaps between rail strips and the edges of the concrete channels.
    bar(bed,(left,775.5,-3.45),(right,775.5,-3.45),26.,3.1)
    for bottom, top in zip((low, *(y+1.45 for y in RAILS)), (*(y-1.45 for y in RAILS),high)):
        bar(bed,(left,(bottom+top)/2,-.95),(right,(bottom+top)/2,-.95),top-bottom,1.9)
    for y in RAILS:
        bar(rail,(left,y,-1.33),(right,y,-1.33),2.8,1.1)
        bar(rail,(left,y,-.28),(right,y,-.28),1.2,1.12)
    bar(post,(-1302.5,781.85,-8.5),(-1302.5,781.85,156.5),11.7,12.)
    bar(post,(-1302.5,781.85,156.5),(-1302.5,781.85,157.2),12.,12.3)
    # Pad the receiver at the house, without protruding into the passage.
    bar(post,(-876.45,771.,9.),(-876.45,771.,152.),15.2,.9)
    for z in (12.,149.):
        bar(post,(-878.6,776.3,z),(-876.3,776.3,z),.8,5.8)


def build_glasshouse(p):
    # Rebuild only the source sections which previously fused the open leaf
    # to the shell. Keep every other mesh from the measured November project.
    body = defaultdict(shell.Surface)
    for build in (shell.foundation,shell.roof_and_sides,shell.gables,shell.roof_vent):
        build(body)
    fixed = body['Fittings']
    door = {role:p['Door'+role] for role in SHELL_REPLACE}
    # In the moving mesh local frame, X points from hinge to handle.
    center=41.975
    def at(x,z,offset=0.):
        return x-center,-offset,z-105.3
    frame=door['Aluminium']
    metal=door['Fittings']
    for x in (1.65,82.3):
        bar(frame,at(x,2.2),at(x,208.4),3.2,3.)
    for z,height in ((4.9,5.4),(87.,2.7),(206.8,3.2)):
        bar(frame,at(3.15,z),at(80.8,z),3.2,height)
    for lo,hi in ((7.65,85.6),(88.4,205.15)):
        shell.pane(door,'GlassDoor',[at(3.18,lo),at(80.76,lo),at(80.76,hi),at(3.18,hi)],(0.,-1.,0.))
    for height in (19.,102.,190.4):
        for start,end in ((-2.6,-.72),(-.65,.65),(.72,2.6)):
            tube(metal,at(0,height+start),at(0,height+end),.64)
        bar(fixed,(*shell.HINGE,height-48.),(-42.4,-124.3,height-48.),2.6,.44,X)
        bar(metal,at(.3,height),at(2.9,height),.42,2.8)
    for sign in (-1.,1.):
        bar(metal,at(82.3,91.5,1.75*sign),at(82.3,99.,1.75*sign),2.1,.35,X)
        tube(metal,at(82.3,96.3,1.82*sign),at(82.3,96.3,4.7*sign),.64)
        tube(metal,at(82.3,96.3,4.7*sign),at(73.8,96.1,4.7*sign),.78)
    bar(fixed,(42.4,-123.1,42.2),(42.4,-123.1,50.4),1.4,.4,X)
    for key in SHELL_REPLACE[:-1]:
        p['Fixed'+key]=body[key]


def build_flashing(p):
    roof, steel = p['Flashings'],p['Fixings']
    # Four short hanger bands per downpipe. Match IO01 pipe centre lines and
    # the existing gutter geometry. The narrow gap avoids coplanar caps.
    for x,y,dx,dy in ((-760.,-46.5,0.,1.),(1290.5,-1090.,-1.,0.)):
        for z in (24.,121.,218.,293.):
            tube(roof,(x,y,z-1.1),(x,y,z+1.1),5.28,32)
            tube(steel,(x+4.9*dx,y+4.9*dy,z),(x+6.6*dx,y+6.6*dy,z),.69,10)
            for s in (-1.,1.):
                px,py=x+dy*s*5.45,y-dx*s*5.45
                tube(steel,(px-dx*.74,py-dy*.74,z),(px+dx*.74,py+dy*.74,z),.42,8)
        tube(roof,(x,y,-.15),(x,y,5.45),5.5,32)
        tube(steel,(x,y,5.45),(x,y,6.16),5.66,32)
    for a,b,y,sign in ((-881.,1289.,786.,1.),(-881.,589.,-46.,-1.)):
        for j in range(1,math.ceil((b-a)/102.)):
            x = a+j*102.
            bar(roof,(x,y+5.35*sign,302.15),(x,y+5.35*sign,312.35),1.7,.32,X)
            tube(steel,(x,y+5.46*sign,309.5),(x,y+5.7*sign,309.5),.34,8)
    # Two short catches along either side of each of the six solar panels,
    # seated just proud of the brushed side rails.
    tilt=math.atan2(.571099,.820881)
    def clamp(x,y,z):
        t=(math.cos(tilt),0.,math.sin(tilt))
        normal=(-t[2],0.,t[0])
        root=(x,y,z)
        bar(roof,shell.add(root,shell.mul(t,-2.5)),shell.add(root,shell.mul(t,2.5)),2.65,.68,Y)
        tube(steel,root,shell.add(root,shell.mul(normal,.72)),.43,8)
    for side in (0,1):
        for row in (0,1,2):
            for frac in (.18,.82):
                x=590.4+155*side+143.2*frac
                z=322.18+155*side*math.tan(tilt)+(x-590.4-155*side)*math.tan(tilt)
                for y in (-438.-110*row,-542.-110*row):
                    clamp(x,y,z)


def build_terrace(p):
    trim, shadow=p['TimberEdge'],p['Vent']
    # Terminate exposed joists with a ventilated fascia, including recessed
    # graphite strip and a thin drip edge. Leave the podorys footprint intact.
    edges=((( -876.,-230.),(-876.,154.5),(-1.,0.)),
           (( -876.,-230.),(-476.,-230.),(0.,-1.)),
           (( -476.,-760.),(-476.,-230.),(-1.,0.)),
           (( -476.,-760.),( 284.,-760.),(0.,-1.)),
           ((  284.,-1123.5),(284.,-760.),(-1.,0.)),
           ((  284.,-1123.5),(1234.,-1123.5),(0.,-1.)))
    for a,b,n in edges:
        def end(q,z,d):
            return q[0]+n[0]*d,q[1]+n[1]*d,z
        axis=(*n,0.)
        bar(trim,end(a,-3.85,-.68),end(b,-3.85,-.68),1.36,4.6,axis)
        bar(shadow,end(a,-1.2,-.38),end(b,-1.2,-.38),.53,.68,axis)
        for t in range(15, int(math.dist(a,b)), 82):
            q=tuple(x+(y-x)*t/math.dist(a,b) for x,y in zip(a,b))
            tube(shadow,end(q,-3.8,-.13),end(q,-3.8,.07),.29,8)


def generate():
    parts=defaultdict(shell.Surface)
    build_gates(parts)
    build_glasshouse(parts)
    build_flashing(parts)
    build_terrace(parts)
    build_verge(parts)
    return parts


def export(path, parts):
    # The helper enumerates its own section names. Load a private copy to
    # avoid changing the canonical author's table for any other editor pass.
    writer = module('garden-greenhouse-shell')
    writer.PARTS=tuple(parts)
    writer.write_glb(path,parts)
    return writer,hashlib.sha256(path.read_bytes()).hexdigest()


def build_verge(parts):
    """Blades, clover and occasional daisies in the short uncut fringe of the lawn.

    Growing edges never cross the terrace or driveway. Two solid meshes instead
    of thousands of alpha-tested cards. Blade bends are real, even without WPO.
    """
    rng=random.Random(65279)
    narrow=parts['Fescue']
    clover=parts['Clover']
    flower=parts['Oxeye']
    heart=parts['Pollen']
    # Segment start and end, unit inward normal into turf, number of tufts.
    edges = [((-477.,-754.),(-477.,-235.),(-1.,0.),86),
             ((-471.,-761.),(278.,-761.),(0.,-1.),108),
             ((283.,-1110.),(283.,-767.),(-1.,0.),38),
             ((-869.,-231.),(-485.,-231.),(0.,-1.),46),
             ((-877.,-219.),(-877.,319.),(-1.,0.),40),
             ((612.,788.),(612.,1055.),(-1.,0.),42)]
    def polar(x,y,z,phi,r): return x+math.cos(phi)*r,y+math.sin(phi)*r,z
    for a,b,n,count in edges:
        for i in range(count):
            frac = (i+rng.random())/count
            dist = 3.9 + rng.random()**3 * 14.
            x,y = (low+(high-low)*frac+d*dist for low,high,d in zip(a,b,n))
            z = -6.68
            length = rng.uniform(3.2, 6.1)
            for _ in range(9):
                az = rng.random()*math.tau
                h = length*rng.uniform(.64,1.14)
                d = rng.uniform(1.,3.4)
                base = polar(x,y,z,az,.15*d)
                mid = polar(x,y,z+h*.66,az,.54*d)
                tip = polar(x,y,z+h,az,d)
                normal = (-math.cos(az),-math.sin(az),.5)
                left,right = az-math.pi*.5,az+math.pi*.5
                pa,pb = polar(*mid,left,.124),polar(*mid,right,.124)
                narrow.face([polar(*base,left,.115),polar(*base,right,.115),pb,pa],normal)
                narrow.face([pa,pb,tip],normal)
            if rng.random() < .74: continue
            node=(x,y,z+length*.84)
            for j in range(3):
                phi=j*math.tau/3 + .08*rng.random()
                w=rng.uniform(.53,.69)
                a0=polar(*node,phi,.06)
                axis=polar(x,y,node[2]+.45,phi,1.15)
                end=polar(x,y,node[2]+.18,phi,2.1)
                for side in (-1,1):
                    edge=polar(*axis,phi+side*math.pi*.5,w)
                    edge1=polar(*edge,phi,.58)
                    clover.face([a0,axis,edge],Z)
                    clover.face([axis,edge,edge1,end],Z)
            if rng.random() < .45: continue
            # A restrained scattering of small flowers, firmly rooted.
            h = z + length + rng.uniform(.0,1.05)
            tube(clover,(x,y,z),(x,y,h),.068,5)
            tube(heart,(x,y,h-.05),(x,y,h+.12),.36,8)
            for j in range(11):
                phi = j*math.tau/11.+.05*rng.random()
                apex = h + rng.uniform(.06,.32)
                flower.face([polar(x,y,h,phi-.17,.29),polar(x,y,apex,phi-.16,.86),
                             polar(x,y,apex+.025,phi,1.03),polar(x,y,apex,phi+.16,.86),
                             polar(x,y,h,phi+.17,.29)],Z)
