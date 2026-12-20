"""Model of the technical-room side discharge and a graphite wall stack. Units are UE cm.

The flue follows the existing rear spigot. The tee, hatch, shelf and wall ties
are a visual study of the supplied reference, not a penetration specification.
"""
from math import cos, sin, pi, tau
from dom_boiler_walking import REAR

TILE, FACADE, GUTTER = 1230., 1284., 1296.16
X, Y = REAR[0], REAR[1] + 13.9 + 10.
OUTLET, BRANCH = 101.4, 187.
STACK_X, BASE, TOP = 1311.5, 44., 616.
R, OUTER = 7.95, 11.5
FINISHES = {
    # local name: label, linear reflectance, roughness, metallic
    'Connector': ('Dymovod s bočným kolenom', (.038, .040, .043), .48, .13),
    'Jacket': ('Čierny plášť a odbočka', (.046, .048, .052), .49, .15),
    'Mounts': ('Nástenná konzola, revízia a objímky', (.024, .026, .029), .45, .22),
    'Rims': ('Spoje a kovania', (.085, .087, .09), .38, .44),
}


def elbow_rings(x=X):
    """Sweep frames (centre, u, v); u cross v follows the tube, including both elbows."""
    for i in range(25):
        a = i*pi/48
        yield ((x, Y-10+10*sin(a), OUTLET+10*(1-cos(a))), (1,0,0), (0,sin(a),-cos(a)))
    for i in range(25):
        a = i*pi/48
        yield ((x+12*(1-cos(a)), Y, BRANCH-12+12*sin(a)), (cos(a),0,-sin(a)), (0,1,0))
    yield ((FACADE+1, Y, BRANCH), (0,0,-1), (0,1,0))


def connector(h, p, x=X, trim=12.35):
    levels = []
    for c,u,v in elbow_rings(x):
        levels.append([h.plus(c,h.plus(h.scale(u,R*cos(tau*j/56)),h.scale(v,R*sin(tau*j/56))))
                       for j in range(56)])
    h.rings(p,levels)
    # Couplers before/after the bend and the spun inner wall trim.
    band = [(0,R-.06),(.12,R+.18),(.22,R+.22),(1.72,R+.22),(1.84,R-.06)]
    for z in (113.,168.5):
        h.turned(p,(x,Y,z),h.Z,band,56,cap=False)
    h.turned(p,(x,REAR[1]+10.,OUTLET),h.Y,band,56,cap=False)
    h.turned(p,(x+14.,Y,BRANCH),h.X,band,56,cap=False)
    h.turned(p,(TILE-1.6,Y,BRANCH),h.X,
             [(0,R-.1),(.1,8.35),(.68,8.6),(.98,trim-.3),(1.12,trim),(1.72,trim)],64,cap=False)


def gusset(part,y):
    # The triangular plates sit directly under the horizontal support shelf.
    a,b = FACADE+.44, STACK_X+14.
    points = [(a,BASE-1),(a,BASE-27),(a+1.6,BASE-27),(b,BASE-2),(b,BASE-1)]
    left,right = [[(x,y+offset,z) for x,z in points] for offset in (-.26,.26)]
    part.face(left)
    part.face(right[::-1])
    for i in range(len(points)):
        k=(i+1)%len(points)
        part.face((left[i],right[i],right[k],left[k]))


def support(h, dark, rim):
    h.box(dark,(FACADE-.1,Y-17,BASE-1),(STACK_X+16,Y+17,BASE),.45,.12)
    for side in (-1,1):
        cy=Y+side*11.7
        h.fascia(dark,FACADE+.55,.65,cy-2.85,cy+2.85,BASE-28,BASE-1,.46,.075)
        gusset(dark,cy)
        for z in (BASE-4,BASE-24):
            h.bolt(rim,(FACADE+.52,cy+side*1.52,z),h.X,.73)
    for z in (247.,293.):
        # Paired standoffs and a band with lugs at the seam.
        h.fascia(dark,FACADE+.72,.81,Y-9,Y+9,z-3.1,z+3.1,.56,.11)
        for d in (-1,1):
            cy=Y+5*d
            h.box(dark,(FACADE+.62,cy-.46,z-1.5),(STACK_X-9.,cy+.46,z+1.5),.18,.06)
            h.bolt(rim,(FACADE+.69,Y+7.6*d,z),h.X,.6)
            cy=Y+12.5*d
            h.box(dark,(STACK_X-.56,cy-1.45,z-1.43),(STACK_X+.56,cy+1.45,z+1.43),.14,.055)
            h.bolt(rim,(STACK_X+.53,cy+d*.53,z),h.X,.57)
        h.turned(dark,(STACK_X,Y,z),h.Z,[(-1.7,11.44),(-1.59,11.96),(1.59,11.96),(1.7,11.44)],64,cap=False)


def hatch(h, coat, dark, rim):
    # Inspection box is tangent to the front of the jacket; the recessed
    # service lid, hinge pins and triangular lock are separate surfaces.
    x=STACK_X+15.35
    h.fascia(dark,x-1.,9.,Y-9.15,Y+9.15,56.,88.,.94,.18)
    h.fascia(rim,x-.76,.42,Y-8.2,Y+8.2,57.6,86.4,.74,.12)
    h.fascia(dark,x-.48,.47,Y-7.9,Y+7.9,57.9,86.1,.59,.12)
    h.fascia(coat,x,.78,Y-7.42,Y+7.42,58.4,85.6,.48,.125)
    for z in (61.4,79.8):
        h.turned(dark,(x-.33,Y-7.67,z),h.Z,[(0,.4),(.16,.54),(3.47,.54),(3.6,.4)],16)
    h.turned(rim,(x-.03,Y+5.25,72),h.X,[(0,.93),(.18,.93),(.27,.78)],20)
    h.turned(dark,(x+.24,Y+5.25,72),h.X,[(0,.47),(.14,.47)],3,flat=True)


def stack(h, coat, dark, rim, *, branch=BRANCH, lower_joint=94.):
    axis=(STACK_X,Y,0.)
    h.turned(coat,axis,h.Z,[(BASE,11.18),(BASE+.42,OUTER),(TOP-12.,OUTER),
                             (TOP-11.78,11.37),(TOP-10.72,8.28),(TOP-10.3,8.1),
                             (TOP-10.3,7.77),(TOP-16.,7.77)],72,cap=False)
    # A recessed dark well below the rain cap.
    h.turned(dark,axis,h.Z,[(TOP-16.5,7.8),(TOP-15.98,7.8)],56)
    for z in (BASE+1.35,lower_joint,150.,213.,282.,376.,470.,564.,TOP-15):
        h.turned(coat,axis,h.Z,[(z-1.37,11.43),(z-1.22,11.73),(z+1.21,11.73),(z+1.36,11.43)],64,cap=False)
        h.turned(dark,axis,h.Z,[(z-1.51,11.46),(z-1.47,11.55),(z-1.28,11.56)],64,cap=False)
    # A plate flush to the rendered façade and a horizontal tee. Its end
    # lies inside the jacket and cannot peek out of the opposite face.
    h.turned(dark,(FACADE-.15,Y,branch),h.X,
             [(0,16.75),(.88,16.75),(1.1,16.46),(1.4,12.2),(1.74,11.82),(2.,10.8)],72,cap=False)
    h.turned(coat,(FACADE,Y,branch),h.X,[(.5,10.96),(STACK_X-FACADE,10.96)],64,cap=False)
    h.turned(dark,(FACADE,Y,branch),h.X,[(2.,10.9),(2.18,11.25),(5.5,11.25),(5.7,10.9)],64,cap=False)
    for a in range(4):
        t=tau*(a+.5)/4
        h.bolt(rim,(FACADE+1,Y+14.25*cos(t),branch+14.25*sin(t)),h.X,.48)
        x,y=STACK_X+9.6*cos(t),Y+9.6*sin(t)
        h.rod(dark,(x,y,TOP-12),(x,y,TOP-.84),.46)
    h.turned(dark,axis,h.Z,[(TOP-2.1,14.55),(TOP-1.92,14.78),(TOP-1.55,14.78),
                             (TOP-1.34,14.6),(TOP-.12,1.8),(TOP,1.31)],72)
    support(h,dark,rim)
    hatch(h,coat,dark,rim)


def geometry(h):
    if not (STACK_X-OUTER > GUTTER and Y+12.35 < 304.9 and X+12+R < TILE and BRANCH+R < 210):
        raise ValueError('Flue does not fit between the tiled wall, shower partition and gutter')
    parts = {k:h.geometry.Part(k) for k in FINISHES}
    connector(h,parts['Connector'])
    stack(h,parts['Jacket'],parts['Mounts'],parts['Rims'])
    return parts


def install(u, actors, h, meshes, materials, meta):
    report=dict(kind='side-outlet', illustrative=True, branchHeightCm=BRANCH, axisCm=[STACK_X,Y],
                diameterCm=OUTER*2, topCm=TOP, addedActors=[], geometry={})
    for key,(label,*_) in FINISHES.items():
        actor=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator())
        actor.set_actor_label('Dom / Technická miestnosť / '+label)
        actor.set_folder_path('Brezi/Interior/Technical/Flue')
        actor.set_editor_property('tags',['BreziVisualUpgrade20261008','BreziBoilerFlue','BoilerPart='+key])
        c=actor.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        h.require(c.set_static_mesh(meshes[key]), 'Cannot bind '+key)
        c.set_material(0,materials[key])
        report['addedActors'].append(actor.get_path_name())
        report['geometry'][key]=meta[key]
    return report
