"""Shared centimetre geometry for the C/B/B garden gate in native Unreal world space."""
from math import cos, sin


GROUND_Z_CM = -6.5
# The scene's house frame has its OBJ origin at (15200,10800) plan mm.
# Unreal's horizontal Y runs toward the street, opposite the plan Y.
GATE_CENTER_CM = (-1086.5, 780., GROUND_Z_CM)
GATE_CLEAR_X_CM = (-1296.5, -876.5)
GATE_AXIS_INWARD = (0., -1.)
RAIL_THRESHOLD_CM = (-1486.5, 762.5, -876., 788.5)  # minX, minY, maxX, maxY
LEFT_SUPPORT_CM = (-1302.5, 775.5)
FRONT_WEST_MITER_CM = (-1529.9830240349885, 780.)
WEST_REAR_MITER_CM = (-1611.9919338646765, -1230.41259533943)
STREET_PARCEL_CORNER_CM = (-1527.7913405454018, 1080.)
STREET_ASPHALT_EDGE_Y_CM = 1390.4
DOMESTIC_POWER_ROUTE_START_CM = (-1527.7913405454018, 730.)  # older C3 design, not a surveyed pillar

# The photographed unit abuts the visible front fence corner. Its front is on
# the street side, and the tall unit is to the left when approached from the road.
CABINET_CENTER_CM = (-1474.5, 811., GROUND_Z_CM)
CABINET_FRONT = (0., 1.)
CABINET_RIGHT = (1., 0.)
CABINET_ENVELOPE_XY_CM = (-1526., 795.5, -1423., 826.5)

# Full grass corridor up to the garage wall at X=-876; tire impressions affect
# only the first five metres of its garden side. The public verge is outside it.
GARDEN_ENTRY_Y_CM = RAIL_THRESHOLD_CM[1]
PRIVATE_STRIP_MIN_Y_CM = -40.
GARAGE_WEST_WALL_X_CM = -876.
TRACK_HALF_SPACING_CM = 78.
TRACK_FADE_START_CM = 298.
TRACK_END_CM = 497.


def cabinet_point(right_cm, depth_cm, height_cm=0.):
    """World point from the pair's centre; positive depth runs away from the street."""
    x, y, z = CABINET_CENTER_CM
    return x+right_cm, y-depth_cm, z+height_cm


def west_fence_x(y):
    front_x, front_y = FRONT_WEST_MITER_CM
    rear_x, rear_y = WEST_REAR_MITER_CM
    return front_x+(y-front_y)*(rear_x-front_x)/(rear_y-front_y)


def in_private_lawn(x, y):
    """Geometric service-strip bounds; existing hardscape and planting clearances still apply."""
    return PRIVATE_STRIP_MIN_Y_CM <= y <= GARDEN_ENTRY_Y_CM and west_fence_x(y) < x < GARAGE_WEST_WALL_X_CM


def _smooth(a, b, x):
    t=max(0., min(1., (x-a)/(b-a)))
    return t*t*(3.-2.*t)


def track_weight(x, y):
    """Continuous compression for both tires, evaluated on world XY at turf level."""
    d=GARDEN_ENTRY_Y_CM-y
    if d<=0. or d>=TRACK_END_CM:
        return 0.
    axis=GATE_CENTER_CM[0]+3.5*sin(d*.0093)+1.4*sin(d*.017)
    side=1. if x>=axis else -1.
    edge=abs(abs(x-axis)-TRACK_HALF_SPACING_CM)
    half=10.7+.53*sin(d*.062+side)+.26*cos(d*.089-side)
    feather=6.4+.8*sin(d*.031+side)
    travelled=(1.-_smooth(TRACK_FADE_START_CM,TRACK_END_CM,d))*_smooth(0.,4.,d)
    patch=.94+.04*sin(d*.042+side*.71)+.02*cos(d*.109-side*.83)
    return (1.-_smooth(half,half+feather,edge))*travelled*patch


def track_code():
    """Equivalent Unreal custom material node, input P = absolute world position in cm."""
    return f"""
float d = {GARDEN_ENTRY_Y_CM:.8f}-P.y;
if (d<=0. || d>={TRACK_END_CM:.8f}) return 0.;
float axis = {GATE_CENTER_CM[0]:.8f}+3.5*sin(d*.0093)+1.4*sin(d*.017);
float side=P.x>=axis ? 1. : -1.;
float edge=abs(abs(P.x-axis)-{TRACK_HALF_SPACING_CM:.8f});
float halfWidth=10.7+.53*sin(d*.062+side)+.26*cos(d*.089-side);
float feather=6.4+.8*sin(d*.031+side);
float travelled=(1.-smoothstep({TRACK_FADE_START_CM:.8f},{TRACK_END_CM:.8f},d))*smoothstep(0.,4.,d);
float patch=.94+.04*sin(d*.042+side*.71)+.02*cos(d*.109-side*.83);
return (1.-smoothstep(halfWidth,halfWidth+feather,edge))*travelled*patch;"""
