"""R4 to R5. Source meshes are in centimetres, with their world coordinates baked in."""
from collections import Counter
import json
from math import sqrt
from pathlib import Path
import re
import shutil

from dom_boiler_walking import OFFSETS_CM

EQUIPMENT = Path(__file__).resolve().parents[2] / 'lib/archive/technical-equipment-r18.json'
SPEC = json.loads(EQUIPMENT.read_bytes())
SHIFT = SPEC['partitionShiftMm']/10
NEW_WEST = 962.1 - SHIFT
TANK = (NEW_WEST + 1 + 10 + 47.9, 304.9 - 10 - 47.9)
AXIS = 1135.5
BODY = (AXIS - 200.5, 1272., -90., 1.)
LAUNDRY_BOX = 'COLL_ab233af6391bb40f9aa3'
WC_BOX = 'COLL_e3d24f4bebfb35444c0a'
AC = 'Dom 2 / Vonkajšia klimatizačná jednotka '
AC_BOX = 'Dom 2 / Outdoor condensers / walking clearance'
AC_DY = (10800 - SPEC['condensers']['centerYmm'])/10 + 49
FILE = 'Data/walking.json'
HIDDEN = 'Data/hidden-collision.json'
FITTINGS = 'Data/dom-fittings.json'
VIEWS = 'Data/viewpoints.json'
TAG = 'BreziTechMove='
IDENTITY = (0.,0.,0.,1.)
BUFFER_OFFSET = (TANK[0]-1021,TANK[1]-67.7,0.,1.)
PORT_ROTATION = (TANK[0]-sqrt(.75)*1021-.5*67.7,TANK[1]+.5*1021-sqrt(.75)*67.7,-30.,1.)


def narrow(anchor, width, delta=-SHIFT):
    factor = 1 + delta / width
    return (anchor * (1-factor), 0., 0., factor)


VANITY = narrow(758.3,121.3)
TOWER = (-SHIFT,0.,0.,1.)
HALF = (-SHIFT/2,0.,0.,1.)
ROOM = narrow(758.3,189.9)
WING = narrow(1234.1,285.9,SHIFT)
UTILITY = narrow(1231.,268.9,SHIFT)
# Apply the same change to the original shadow geometry and clipped/rounded visible surfaces.
POSES = {
    **dict.fromkeys((485,486,489,490,958,1600,1608,1609),ROOM),
    **dict.fromkeys((487,488,521,1605),WING),
    **dict.fromkeys((491,492,1613),UTILITY),
    1614: narrow(1088.1,126.,SHIFT),
    522: narrow(758.3,203.8),
    **dict.fromkeys((520,523,1603,1612,1616, *range(897,906), *range(935,958)),TOWER),
    **dict.fromkeys((924,925,926,930,931,934),VANITY),
    **dict.fromkeys((927,928,929,932,933),HALF),
    **dict.fromkeys((825,826,827,828,829,834),BUFFER_OFFSET),
    **dict.fromkeys((830,831,832,833,835,836),PORT_ROTATION),
}


def dom_id(label):
    match = re.search(r'(?:^|_|\s)DOM_(\d{5})\b', label)
    return int(match[1]) if match else -1


def pose_for(label, tags):
    key = label.split(' · ')[0]
    if key == 'DOM_00819':  # preserve the old curved hose exclusively for Pôvodné
        return IDENTITY
    if TAG+'Unit' in tags or key in OFFSETS_CM:
        return BODY
    if label == 'Heating B | Brass':
        return PORT_ROTATION
    if key == LAUNDRY_BOX:
        return ROOM
    if label.startswith(('Dom | PULL-924-', 'Dom | LAUNDRY-TOP-')) or label == 'Dom2 | Interior | Washstand':
        return VANITY
    if label.startswith('Interior finish | LaundryBasin'):
        return HALF
    if key == WC_BOX or label.startswith(('Dom | LAUNDRY-VENT-', 'Interior finish | PowderBasin',
                                         'RD_WASHER_', 'RD_DRYER_')):
        return TOWER
    if key.startswith(('DOM_', 'VU_')):
        return POSES.get(dom_id(label))
    return None


def role_for(label):
    if label.startswith('DOM_00819 · '):
        return 'Old'
    if 825 <= dom_id(label) <= 836 or label == 'Heating B | Brass':
        return 'Buffer'
    return None


def move_fittings(data):
    count = 0
    for entry in data:
        if entry['id'].startswith(('PULL-924-', 'LAUNDRY-TOP-', 'LAUNDRY-VENT-')):
            dx,_,_,sx = pose_for('Dom | ' + entry['id'], [])
            for point in (entry['point'], *(p['pivot'] for p in entry['parts'] if 'pivot' in p)):
                point[0] = round(dx + sx*point[0],6)
            count += 1
    if count != 7:
        raise ValueError('Expected four drawers and three overhead cabinet doors')


def change_bounds(documents):
    bounds = {}
    regular, hidden = documents
    for key in ('staticBlockers','walkSurfaces','capturedClosedBlockers'):
        for row in regular[key]:
            name = row['objectId']
            pose = POSES.get(dom_id(name))
            if pose is None:
                continue
            dx,dy,angle,sx = pose
            if angle:
                raise ValueError('Unexpected rotated source collider '+name)
            for point in row['nativeBoundsCm'].values():
                point[0] = dx + sx*point[0]
                point[1] += dy
            bounds[name] = row['nativeBoundsCm']
    for row in hidden['objects']:
        name = row['id']
        if name in OFFSETS_CM:
            dx,sx = (57.4,1.) if name.startswith('COLL_f9a4') else (-70.,1.)
        elif name in (LAUNDRY_BOX, WC_BOX):
            dx,_,_,sx = pose_for(name, [])
        else:
            continue
        for point in row['nativeBoundsCm'].values():
            point[0] = dx + sx*point[0]
        bounds[name] = row['nativeBoundsCm']
    required = {f'DOM_{i:05}' for i in (*range(485,493), *range(520,524),826,934,935,941,942,947,948)}
    if set(bounds) != required | {LAUNDRY_BOX, WC_BOX, *OFFSETS_CM}:
        raise ValueError('Unexpected set of walking bounds '+str(sorted(bounds)))
    return bounds


def update(out, content, save):
    source, final = out/'geometry', out/'final-geometry'
    files = [content/FILE, content/HIDDEN]
    documents = [json.loads(p.read_bytes()) for p in files]
    bounds = change_bounds(documents)
    final.mkdir(exist_ok=False)
    shutil.copyfile(source/'scene.json', final/'scene.json')
    for path, document in zip(files,documents):
        if path.read_bytes() != (source/path.name).read_bytes():
            raise ValueError('Unexpected walking input '+path.name)
        save(path, document)
        shutil.copyfile(path, final/path.name)
    return bounds


def verify_roles(rows, service_count):
    counts = Counter()
    for path, row in rows.items():
        roles = [t[len(TAG):] for t in row['tags'] if t.startswith(TAG)]
        if not roles:
            continue
        role, = roles
        counts[role] += 1
        part, = row['components']
        if row['hidden'] != (role in ('Old','Proxy','ServiceBox')):
            raise ValueError('Invalid technical layout visibility '+path)
        if role in ('Old','Service','Wall') and 'NO_COLLISION' not in part['collision']:
            raise ValueError('Unplanned walking collision '+path)
    expected = dict(Unit=49, Proxy=5, Cabinet=42, Old=27, Wall=9, Buffer=13, Service=service_count, ServiceBox=3)
    if counts != expected:
        raise ValueError('Unexpected layout roles '+str(counts))
    return dict(default='Wall',counts=dict(counts))
