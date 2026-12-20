"""Paired R19/R20 coordinates for the east entrance. Measurements are in UE cm."""
import json
import math
from pathlib import Path

import dom_side_approach as side


ROOT = Path(__file__).resolve().parents[2]
SOURCES = ['lib/side-access.json', 'lib/archive/side-access-r19.json', 'lib/technical-equipment.json',
           'lib/archive/technical-equipment-r19.json', 'lib/office-comfort.json']
SITE, OLD_SITE, NEW, OLD, OFFICE = [json.loads((ROOT / key).read_bytes()) for key in SOURCES]
AC = NEW['condensers']
AXIS = (10800 - SITE['axisYmm']) / 10
EDGE = OLD_SITE['widthMm'] / 20
INSET = (OLD_SITE['widthMm'] - SITE['widthMm']) / 20
STUMP = side._plan(SITE['choppingBlock']['centerMm'])
STUMP_MOVE = [a-b for a,b in zip(STUMP,side._plan(OLD_SITE['choppingBlock']['centerMm']))]
GATE = SITE['gate']
SKEW = -GATE['along']['x'] / GATE['along']['y']
RACK = SITE['firewoodRack']
PAD = SITE['woodcourtPaving']
CHANGES = {'DOM_00001', 'parcel_outer_raw_soil', 'DOM_00007', 'DOM_00008', 'verge_DOM_00007',
           'verge_DOM_00008', 'DOM_00051', 'DOM_00052', 'DOM_00053', 'DOM_00058', 'DOM_00059',
           'VU_Clipped_DOM_00051', 'VU_Clipped_DOM_00052', 'VU_SurfaceRoundtripR1_DOM_00059'}
HARDWARE = {'DOM_00385', 'DOM_00386', 'DOM_00387', 'DOM_00388'}
assert AXIS == 85 and INSET == 10 and GATE['hingeAtEnd'] and GATE['openingDeg'] == 96
assert SITE['axisYmm'] == OLD_SITE['axisYmm'] and SITE['firewoodRack'] == OLD_SITE['firewoodRack']
assert RACK['centerMm']['y'] + RACK['widthMm']/2 == PAD['y1'] == SITE['boundaryStartMm']['y']
assert OLD['exteriorDoorShiftMm'] == NEW['exteriorDoorShiftMm'] and AC['centerHeightsMm'] == [550]


def reshape(name, point, spec):
    """Taper the 10 cm shoulder change to zero at the next unchanged vertex."""
    x, y, z = point
    if name in side.TERRAIN:
        if x < 1283.75 or y < -400 or y > 640:
            return point
        # The donor has a 1 mm lip inside the pavement. Keep the buried return.
        if y < AXIS-EDGE:
            dy = INSET * (y+400.) / (AXIS-EDGE+400.)
        elif y > AXIS+EDGE:
            dy = -INSET * (640.-y) / (640.-AXIS-EDGE)
        else:
            dy = (AXIS-y) * INSET/EDGE
        return x, y+dy, z
    base = name.removeprefix('VU_Clipped_').removeprefix('VU_SurfaceRoundtripR1_').removeprefix('verge_')
    if base in ('DOM_00058', 'DOM_00059'):
        return side._adapt(name, point, spec)
    if base in ('DOM_00007', 'DOM_00008'):
        anchor, edge, delta = (780., AXIS+EDGE, -INSET) if base == 'DOM_00007' else (-1369.7, AXIS-EDGE, INSET)
        dy = delta * max(0., min(1., (y-anchor)/(edge-anchor)))
        return x+SKEW*dy, y+dy, z
    if base in ('DOM_00051', 'DOM_00052', 'DOM_00053'):
        if x > 1880 and AXIS-EDGE-51 <= y <= AXIS+EDGE+51:
            dy = INSET if y < AXIS else -INSET
            return x+SKEW*dy, y+dy, z
        return point
    raise ValueError('Unexpected entrance mesh ' + name)


def unit_pose(office, bounds):
    """Centre the full installed width including the asymmetric pipe boots."""
    lo, hi = bounds
    y = OFFICE['cooling']['centerYmm'] if office else AC['centerYmm']
    z = AC['officeCenterHeightMm'] if office else AC['centerHeightsMm'][0]
    x = (AC['wallXmm'] - 15200)/10
    origin = [x, (10800-y)/10 - (lo[1]+hi[1])/2, z/10]
    size = [b-a for a,b in zip(lo,hi)]
    center = [o+(a+b)/2 for o,a,b in zip(origin,lo,hi)]
    if office and abs(origin[2]+lo[2]-PAD['topMm']/10) > .002:
        raise ValueError('Office feet do not meet the gravel and paving')
    return origin, dict(centerCm=center, sizeCm=size)


def views(document):
    indexed = {v['id']:v for v in document['views']}
    cameras = {
        'office-east': ([1460, 384, 133], [1301, 516, 64]),
        'chopping-block': ([1448, 460, 126], [*STUMP, 46]),
        'climate': ([1510, 88, 123], [1309, -18, 83]),
        'hood-outlet': ([1540, 92, 151], [1284, 33, 142]),
    }
    for key, (eye,target) in cameras.items():
        indexed[key].update(eyeCm=eye, targetCm=target)
    return list(cameras)


def walk_bounds(document, original, before, after):
    paths = {r['label'].split(' · ')[0]:k for k,r in original.items()}
    counters = {}
    for key in ('walkSurfaces', 'staticBlockers', 'capturedClosedBlockers'):
        counters[key] = []
        for record in document[key]:
            name = record['objectId']
            if name not in CHANGES | HARDWARE:
                continue
            path = paths[name]
            if any(math.dist(before[path][b],record['nativeBoundsCm'][b]) > .1 for b in ('min','max')):
                raise ValueError('Changed donor collision ' + name)
            record['nativeBoundsCm'] = after[path]
            counters[key].append(name)
    return counters
