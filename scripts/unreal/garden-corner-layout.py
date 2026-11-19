"""Glasshouse at the west/field hedge junction in the installed C/B/B garden.

Coordinates are in Unreal centimetres. Fence centreline vertices come from
scene.json / fence.physicalFixedRuns, relative to the native scene origin.
"""
from math import atan2, cos, degrees, hypot, radians, sin


GROUND_Z_CM = -6.5
JUNCTION_CM = (-1611.9919338646765, -1230.41259533943)
WEST_FENCE_CM = (JUNCTION_CM, (-1529.9830240349885, 780.0000000000003))
FIELD_FENCE_CM = (JUNCTION_CM, (1573.146370031269, -1359.2887263690057))
WEST_OFFSET_CM = 235.
FIELD_OFFSET_CM = 262.


def _direction(line):
    dx = line[1][0]-line[0][0]
    dy = line[1][1]-line[0][1]
    length = hypot(dx,dy)
    return dx/length,dy/length


_wx,_wy = _direction(WEST_FENCE_CM)
_fx,_fy = _direction(FIELD_FENCE_CM)
# Positive offsets face into the garden from each physical fence. Solve the two
# oblique line offsets instead of rounding or treating the parcel as a rectangle.
_a,_b = _wy,-_wx
_c,_d = -_fy,_fx
_det = _a*_d-_b*_c
CENTER_CM = (
    JUNCTION_CM[0]+(WEST_OFFSET_CM*_d-_b*FIELD_OFFSET_CM)/_det,
    JUNCTION_CM[1]+(_a*FIELD_OFFSET_CM-WEST_OFFSET_CM*_c)/_det,
    GROUND_Z_CM,
)
# The original ridge followed west rear-to-front. Reversing its directed axis
# places the door (local -Y) and the exterior steps towards the street.
YAW_DEG = degrees(atan2(-_wx,_wy))+180.
_COS,_SIN = cos(radians(YAW_DEG)),sin(radians(YAW_DEG))


def world_point(x,y,z=0.):
    return (CENTER_CM[0]+x*_COS-y*_SIN, CENTER_CM[1]+x*_SIN+y*_COS, GROUND_Z_CM+z)


def local_point(x,y,z=GROUND_Z_CM):
    dx,dy = x-CENTER_CM[0],y-CENTER_CM[1]
    return dx*_COS+dy*_SIN,-dx*_SIN+dy*_COS,z-GROUND_Z_CM
