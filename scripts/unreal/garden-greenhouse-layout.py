"""Placement of the kitchen greenhouse beside the specimen tree, in Unreal cm."""
from math import atan2, cos, degrees, radians, sin


CENTER_CM = (-970.0, -800.0, -6.5)
GROUND_Z_CM = CENTER_CM[2]
# FENCE-PHYSICAL-WEST endpoints on the shared 6012/26–6012/27 edge, in
# world cm, rear to front. Local +Y follows the ridge away from the door.
WEST_FENCE_CM = ((-1611.9919338646765, -1230.41259533943),
                 (-1529.9830240349885, 780.0000000000003))
_DX = WEST_FENCE_CM[1][0] - WEST_FENCE_CM[0][0]
_DY = WEST_FENCE_CM[1][1] - WEST_FENCE_CM[0][1]
YAW_DEG = degrees(atan2(-_DX, _DY))
_COS = cos(radians(YAW_DEG))
_SIN = sin(radians(YAW_DEG))


def world_point(x, y, z=0.0):
    return (CENTER_CM[0] + x * _COS - y * _SIN,
            CENTER_CM[1] + x * _SIN + y * _COS,
            GROUND_Z_CM + z)


def local_point(x, y, z=GROUND_Z_CM):
    dx, dy = x - CENTER_CM[0], y - CENTER_CM[1]
    return (dx * _COS + dy * _SIN, -dx * _SIN + dy * _COS, z - GROUND_Z_CM)
