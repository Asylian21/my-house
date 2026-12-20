"""Approved R21 plant. Existing meshes are baked in the original east-facing UE frame (cm)."""
import json
from math import dist
from pathlib import Path

import dom_boiler_flue as flue
import dom_boiler_walking as walking
import dom_core as core

ROOT = Path(__file__).resolve().parents[2]
SOURCES = ['lib/technical-equipment.json', 'lib/archive/technical-equipment-r20.json']
NEW, OLD = [json.loads((ROOT / path).read_bytes()) for path in SOURCES]
UNIT, TANK = NEW['boiler'], NEW['buffer']
REAR = flue.TILE - UNIT['rearGapMm']/10
AXIS = (10800-UNIT['centerYmm'])/10
BRANCH = UNIT['branchElevationMm']/10
TANK_X, TANK_Y = (TANK['centerXmm']-15200)/10, (10800-TANK['centerYmm'])/10
DHW_DY = (OLD['dhw']['centerYmm']-NEW['dhw']['centerYmm'])/10
OLD_REAR = 10800-(7741+OLD['showerPartitionShiftMm']+10+OLD['boiler']['rearGapMm'])
STACK_DY = AXIS - (OLD_REAR+139+100)/10
LOWER_JOINT = 122.
CONNECTOR = 'Dom / Technická miestnosť / Priamy dymovod cez fasádu'
COUNTS = dict(Unit=49, Proxy=4, Buffer=13, Service=6, ServiceBox=1, Wall=9)

# Map each original mesh directly. This undoes the R20 feed reflection
# without mirroring the instruments or the door hardware.
BODY = (REAR+1005.1, AXIS+200.5, 180.)
BUFFER = (TANK_X-1021., TANK_Y-67.7, 0.)
# The original nozzles point 30 degrees clockwise. A further 90 degrees
# points them diagonally to the heater, counterclockwise azimuth 240 in plan.
PORTS = (TANK_X+67.7, TANK_Y-1021., 90.)
assert UNIT['front']=='WEST' and TANK['connectionAzimuthDegrees']==240
assert NEW['dhw']['centerYmm']==UNIT['centerYmm'] and BRANCH==flue.OUTLET
assert OLD['dhw']['wallXmm']==NEW['dhw']['wallXmm'] and NEW['condensers']==OLD['condensers']


def role(row):
    return next((t[len(core.TAG):] for t in row['tags'] if t.startswith(core.TAG)), None)


def pose(row):
    """Only these roles are part of the new layout. Pôvodné remains installed."""
    key = role(row)
    if key not in COUNTS:
        return None
    xyz, _, scale = row['transform']
    name = row['label'].split(' · ')[0]
    if key=='Proxy' and name==walking.STACK:
        return [xyz[0],xyz[1]+STACK_DY,xyz[2]], 0., scale
    if key in ('Service', 'ServiceBox'):
        return [xyz[0],xyz[1]+DHW_DY,xyz[2]], 0., scale
    if key=='Wall':
        # The whole batch (including moved brackets) uses world-space vertices.
        return [0.,0.,0.], 0., [1.,1.,1.]
    if key=='Buffer':
        ident = core.dom_id(name)
        if ident in (825,826,827,828,829,834):
            placement = BUFFER
        elif ident in (830,831,832,833,835,836) or name=='Heating B | Brass':
            placement = PORTS
        else:
            raise ValueError('Unknown buffer part '+name)
    else:
        if key=='Proxy' and name not in walking.OFFSETS_CM:
            raise ValueError('Unknown equipment proxy '+name)
        placement = BODY
    return [placement[0],placement[1],0.], placement[2], [1.,1.,1.]


def chimney(h):
    """One straight Ø159 pipe and an 8 mm interior trim in the 11 mm gap."""
    parts = {k:h.geometry.Part(k) for k in flue.FINISHES}
    start = REAR+13.9
    if flue.TILE-start<=.8 or BRANCH-10.96<=88. or BRANCH+10.96>=LOWER_JOINT-1.51:
        raise ValueError('Check the branch, trim, inspection hatch and first joint')
    h.turned(parts['Connector'],(start,AXIS,BRANCH),h.X,
             [(0.,flue.R),(flue.FACADE+1.-start,flue.R)],64,cap=False)
    h.turned(parts['Connector'],(flue.TILE-.8,AXIS,BRANCH),h.X,
             [(0.,flue.R-.04),(.06,8.35),(.22,8.6),(.45,11.98),(.64,12.25),(.86,12.25)],64,cap=False)
    # Keep the original cap, standoffs and access cover at their elevations.
    # The old joint at 94 cm would intersect the lowered branch.
    flue.stack(h,parts['Jacket'],parts['Mounts'],parts['Rims'],branch=BRANCH,lower_joint=LOWER_JOINT)
    for k in ('Jacket','Mounts','Rims'):
        v = parts[k].row['verticesCm']
        v[:] = [(x,y-flue.Y+AXIS,z) for x,y,z in v]
    return parts


def assemblies(base, records):
    """Rebuild only the material batches shared by the boiler and the tank."""
    h = base.hardware
    parts = {k:h.geometry.Part(k) for k in (*base.boiler.KEYS,'Brass')}
    atlas = base.visual.module('interior-textiles-utility-instruments.py').uv_rect
    h.boiler(parts,records,atlas)
    start, end = h.feed_path(0.), h.feed_path(1.)
    h.hopper_and_drive(parts,records,lambda t:h.plus(start,h.scale(h.minus(end,start),t)))
    stops = {k:len(p.row['verticesCm']) for k,p in parts.items()}
    h.tank(parts,records,atlas)
    del parts['Brass']  # All brass is already on an independently moving actor.
    for k,p in parts.items():
        v = p.row['verticesCm']
        n = stops[k]
        v[:n] = [(BODY[0]-x,BODY[1]-y,z) for x,y,z in v[:n]]
        v[n:] = [(PORTS[0]-y,PORTS[1]+x,z) for x,y,z in v[n:]]
    parts.update(chimney(h))
    return parts


def walk_bounds(document, original, before, after):
    paths = {r['label'].split(' · ')[0]:k for k,r in original.items()}
    proxies = set(walking.OFFSETS_CM) | {walking.STACK}
    updates = {}
    for key in ('walkSurfaces','staticBlockers','capturedClosedBlockers','objects'):
        if key not in document:
            continue
        required = proxies if key=='objects' else {'DOM_00826'} if key=='staticBlockers' else set()
        updates[key] = []
        for record in document[key]:
            name = record.get('objectId') or record['id']
            if name not in required:
                continue
            actor = paths[name]
            if any(dist(before[actor][b],record['nativeBoundsCm'][b])>.01 for b in ('min','max')):
                raise ValueError('Stale R20 collision '+name)
            record['nativeBoundsCm'] = after[actor]
            updates[key].append(name)
        if sorted(updates[key]) != sorted(required):
            raise ValueError('Missing or duplicate collision in '+key)
    return updates


CAMERAS = {
    'room-1-07': ([1119,62,165],[1100,235,114],102),
    'boiler': ([1127,19,159],[1113,223,105],93),
    'boiler-cabinet': ([1092,123,128],[1206,85,110],96),
    'boiler-facade': ([1490,112,139],[1307,233,108],94),
    'boiler-stack': ([1510,-201,306],[1307,233,304],102),
    'core-service': ([1202,93,154],[1001,148,128],106),
    'core-air': ([1123,126,150],[997,230,158],94),
    'hood-duct': ([1122,131,150],[1112,18,202],99),
}


def views(document):
    indexed = {v['id']:v for v in document['views']}
    indexed['room-1-07']['presentation']['intent'] = 'West-facing boiler opposite the suspended water heater'
    indexed['boiler']['label'] = 'Kotol a priamy dymovod'
    indexed['core-service']['label'] = 'Akumulačná nádrž a bojler'
    indexed['core-air']['label'] = 'Závesný bojler pri kúpeľni'
    for k,(eye,target,fov) in CAMERAS.items():
        indexed[k].update(eyeCm=eye,targetCm=target,horizontalFovDegrees=fov)
    return list(CAMERAS)
