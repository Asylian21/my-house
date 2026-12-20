"""R19 room coordinates. The existing editor map uses UE centimetres from X 15200, Y 10800."""
import json
import math
from pathlib import Path
import dom_core as core
import dom_door as east
import dom_side_approach as side


ROOT = Path(__file__).resolve().parents[2]
SOURCES = ['lib/archive/technical-equipment-r19.json', 'lib/archive/technical-equipment-r18.json',
           'lib/archive/side-access-r19.json', 'lib/archive/side-access-r18.json', 'lib/shower-column.json',
           'lib/archive/shower-column-r18.json', 'lib/kitchen-air.json']
PRODUCT, DONOR, SITE, OLD_SITE, SHOWER, OLD_SHOWER, AIR = [
    json.loads((ROOT / path).read_bytes()) for path in SOURCES]
X = (DONOR['partitionShiftMm'] - PRODUCT['partitionShiftMm']) / 10
Y = -PRODUCT['showerPartitionShiftMm'] / 10
DOOR = (DONOR['exteriorDoorShiftMm'] - PRODUCT['exteriorDoorShiftMm']) / 10
TANK = ((PRODUCT['dhw']['wallXmm'] + PRODUCT['buffer']['wallGapMm'] + 479 - 25260) / 10,
        (DONOR['buffer']['centerYmm'] - PRODUCT['buffer']['centerYmm']) / 10)
BOILER = ((1 - PRODUCT['boiler']['eastGapMm']) / 10, Y + (380 - PRODUCT['boiler']['rearGapMm']) / 10)
HEATER = (X, (DONOR['dhw']['centerYmm'] - PRODUCT['dhw']['centerYmm']) / 10)
REVEAL = east.poses(-PRODUCT['exteriorDoorShiftMm']/10)
NEW_WICKET = (SITE['gate']['physicalStartMm']['x'] - OLD_SITE['gate']['physicalStartMm']['x']) / 10
GLASS = 'COLL_c7d28eee1c5886c8c6a5'
SHARED = 'COLL_3bd96fa0a2e3cd88f0fa'
GATE_DELTA = (NEW_WICKET, DOOR)
TECH = 'Dom / Technická miestnosť / '
RETIRED = [TECH+'Priechod / '+key for key in ('DEFRO Air DRX 300 V','Otvorený regál')] + [TECH+'Vybavenie / Linen']
assert all(SHOWER[k] == OLD_SHOWER[k]-10*Y for k in ('riserYmm','wallYmm','mixerYmm','headYmm'))
assert SITE['axisYmm'] == 9450+PRODUCT['exteriorDoorShiftMm'] == 9950
assert PRODUCT['condensers']['centerYmm'] == DONOR['condensers']['centerYmm'] - DOOR*10
assert PRODUCT['dhw']['wallXmm'] == DONOR['dhw']['wallXmm'] + X*10
assert TANK == (17., -27.4) and math.dist(BOILER, (-11.1, -20.9)) < 1e-8


def axis(fixed, ends, delta):
    factor = 1. + delta/(ends-fixed)
    return fixed*(1.-factor), factor


def stretch(x=None, y=None, dx=0., dy=0.):
    """Affine edit in the donor's *world* frame. Do not apply a second native scale."""
    tx, sx = x or (dx, 1.)
    ty, sy = y or (dy, 1.)
    return tx, ty, sx, sy


def translate(dx, dy=0.):
    return stretch(dx=dx,dy=dy)


WEST = axis(758.3,933.2,X)
VANITY = axis(758.3,864.6,X)
GLAZING = axis(414.8,384.8,-20.)
UTILITY = axis(1231.,947.1,X)
DEPTH = axis(8.8,305.9,Y)
DIMS = {
    **dict.fromkeys((485,486,489,490,958,1600,1608,1609),stretch(WEST)),
    **dict.fromkeys((487,488),stretch(axis(1234.1,933.2,X),axis(424.8,319.9,Y))),
    **dict.fromkeys((491,492),stretch(UTILITY,DEPTH)),
    520: stretch(y=axis(202.8,305.9,Y),dx=X),
    521: stretch(axis(1234.1,933.2,X),dy=Y),
    522: stretch(axis(758.3,947.1,X)),
    523: translate(X),
    **dict.fromkeys((906,908),stretch(y=axis(414.8,324.8,Y))),
    907: stretch(y=axis(410.8,328.8,Y)),
    **dict.fromkeys(range(909,916),translate(0,Y/2)),
    916: stretch(y=GLAZING), 918: translate(0,-20.), 919: stretch(y=GLAZING),
    **dict.fromkeys(range(920,924),translate(0,Y)),
    1603: stretch(y=axis(202.8,319.9,Y),dx=X),
    1605: stretch(axis(1234.1,933.2,X),dy=Y),
    1607: stretch(y=axis(339.85,319.9,Y)),
    1613: stretch(UTILITY,dy=Y),
    1614: stretch(axis(1088.1,947.1,X)),
    1616: stretch(y=DEPTH,dx=X),
    1617: stretch(y=(130.-150.*(279.9-130.)/(305.9-150.),(279.9-130.)/(305.9-150.))),
    **dict.fromkeys((1612,*range(897,906),*range(935,958)),translate(X)),
    **dict.fromkeys((924,925,926,930,931,934),stretch(VANITY)),
    **dict.fromkeys((927,928,929,932,933),translate(X/2)),
}


def edit(label, tags):
    name = label.split(' · ')[0]
    ident = core.dom_id(label)
    role = next((t.split('=')[1] for t in tags if t.startswith(core.TAG)), None)
    if name.startswith(side.GATE):
        return translate(*GATE_DELTA)
    if label.startswith(core.AC) or label == core.AC_BOX:
        return translate(0,DOOR)
    if role in ('Cabinet','CabinetBox'):
        return translate(0,Y)
    if role == 'Old':
        if 877 <= ident <= 888 or label == 'Dom2 | Interior | Utility':
            return stretch(y=axis(10.8,55.8,DOOR))
        if ident in (819,822):
            return translate(7,Y)
    if role == 'Buffer':
        return translate(*TANK)
    if role == 'Unit' or role == 'Proxy' and name != SHARED:
        return translate(*BOILER)
    if name == SHARED or role == 'Wall' and label.startswith(TECH) and 'BoilerPart=Connector' not in tags:
        return translate(0,BOILER[1])
    if role == 'ServiceBox' and PRODUCT['dhw']['model'] in label:
        return translate(*HEATER)
    if label == 'Dom / Kúpeľňa / ShowerMounts':
        return translate(0,Y)
    if name == GLASS:
        return stretch(y=GLAZING)
    if name == core.LAUNDRY_BOX:
        return stretch(WEST)
    if name == core.WC_BOX or label.startswith(('Dom | LAUNDRY-VENT-', 'Interior finish | PowderBasin',
                                               'RD_WASHER_', 'RD_DRYER_')):
        return translate(X)
    if label.startswith(('Dom | PULL-924-', 'Dom | LAUNDRY-TOP-')) or label=='Dom2 | Interior | Washstand':
        return stretch(VANITY)
    if label.startswith('Interior finish | LaundryBasin'):
        return translate(X/2)
    if not name.startswith(('DOM_', 'VU_')):
        return None
    if ident in REVEAL and ident != 1617:
        old, scale = east.POSES[ident]
        new, factor = REVEAL[ident]
        return stretch(y=(new-old*factor/scale, factor/scale))
    return DIMS.get(ident)


def point(p, affine):
    dx,dy,sx,sy = affine
    return [dx+sx*p[0], dy+sy*p[1], p[2]]


def outside(name, p, spec):
    """Shift the road cut, gate, kerb and both ends of the path together on the sloping boundaries."""
    x,y,z = p
    if name in side.TERRAIN:
        if x < 1283.75 or y < -400 or y > 640:
            return p
        w = min(1., (y+400.)/415., (640.-y)/445.)
        return x, y+DOOR*w, z
    base = name.removeprefix('VU_Clipped_').removeprefix('VU_SurfaceRoundtripR1_').removeprefix('verge_')
    if base in ('DOM_00058','DOM_00059'):
        return side._adapt(name,p,spec)
    if base in ('DOM_00007','DOM_00008'):
        anchor, edge = (780.,195.) if base == 'DOM_00007' else (-1369.7,15.)
        w = max(0.,min(1., (y-anchor)/(edge-anchor)))
        return x+NEW_WICKET*w, y+DOOR*w, z
    if base in ('DOM_00051','DOM_00052','DOM_00053'):
        moving = x > 1880 and -36. <= y <= 246.
    else:
        moving = x > 1550 and 30. <= y <= 180.
    return (x+NEW_WICKET,y+DOOR,z) if moving else p


def fittings_data(items):
    found = set()
    for item in items:
        key = item['id']
        affine = translate(0,Y) if key == 'TECH-STORE' else edit('Dom | '+key,[])
        if affine:
            found.add(key)
            for q in (item['point'], *(p['pivot'] for p in item['parts'] if 'pivot' in p)):
                q[:] = [round(n,6) for n in point(q,affine)]
    if len(found) != 8 or 'TECH-STORE' not in found:
        raise ValueError('Incomplete laundry and shutter inventory')
    return sorted(found)

def assemblies(base, out):
    """Split the two old shared finishes by construction stage, never by a bounding-box cut."""
    import dom_facade as facade
    import dom_kitchen_air as kitchen

    h = base.hardware
    records = h.service.source_records(json.loads((out/'geometry/scene.json').read_bytes()))
    parts = facade.hardware_parts(base, records, unit=BOILER, buffer=TANK, trim=8.65)
    labels = {key:'Heating B | '+key for key in parts}
    labels['Connector'] = TECH + 'Dymovod s bočným kolenom'

    old = {key:h.geometry.Part('Old'+key) for key in (*base.boiler.KEYS, 'Brass')}
    atlas = base.visual.module('interior-textiles-utility-instruments.py').uv_rect
    h.boiler(old, records, atlas)
    h.hopper_and_drive(old, records)
    h.flue_supports(old)
    stops = {k:len(p.row['verticesCm']) for k,p in old.items()}
    h.tank(old, records, atlas)
    del old['Brass']  # Buffer's movable nozzle batch already travels with the tank.
    for key,p in old.items():
        vs = p.row['verticesCm']
        vs[:] = [(x+7., y+(Y if i<stops[key] else 0.), z) for i,(x,y,z) in enumerate(vs)]
        parts['Old'+key] = p
        labels['Old'+key] = TECH+'Pôvodná zostava / '+key

    dhw = {key:h.geometry.Part(key) for key in base.service.FINISHES if key!='Linen'}
    base.service.water_heater(h,dhw)
    for key,p in dhw.items():
        vs = p.row['verticesCm']
        vs[:] = [(x+HEATER[0],y+HEATER[1],z) for x,y,z in vs]
        parts[key] = p
        labels[key] = TECH+'Vybavenie / '+key
    for key,p in kitchen.build(h).items():
        if key.startswith('Duct'):
            parts[key] = p
            labels[key] = 'Dom / Kuchyňa / '+key
    return parts, labels

def viewpoints(data):
    views = {v['id']:v for v in data['views']}
    views['room-1-07']['source'] = 'C/B/B 1.07 · 2619 × 2711 mm'
    views['core-air']['label'] = 'Závesný bojler pri WC'
    poses = {
        'firewood': ([1328,176,155],[1548,360,74]),
        'climate': ([1540,110,123],[1318,19,93]),
        'boiler': ([1097,23,137],[1091,213,98]),
        'boiler-cabinet': ([1043,106,126],[1206,61,107]),
        'boiler-facade': ([1490,125,141],[1307,270,147]),
        'boiler-stack': ([1510,-201,306],[1307,248,304]),
        'core-service': ([1192,94,147],[997,157,133]),
        'core-air': ([1156,81,143],[980,130,147]),
        'core-laundry': ([844,411,140],[857,231,110]),
        'core-wc': ([769,71,134],[915,83,91]),
        'hood-duct': ([1122,119,150],[1121,18,202]),
        'hood-outlet': ([1540,92,151],[1284,38,139]),
        'shower-fixture': ([1040,393,151],[1182,321,155]),
        'side-entry': ([1890,85,415],[1380,85,65]),
    }
    for key,(eye,target) in poses.items():
        views[key].update(eyeCm=eye,targetCm=target)
    return ['room-1-07',*poses]


def walk_bounds(document, original, before, after):
    paths = {r['label'].split(' · ')[0]:k for k,r in original.items()}
    counters = {}
    for key in ('walkSurfaces','staticBlockers','capturedClosedBlockers','objects'):
        if key not in document:
            continue
        counters[key] = []
        for record in document[key]:
            name = record.get('objectId') or record['id']
            path = paths.get(name)
            if path is None or name not in side.EDIT and not edit(original[path]['label'],original[path]['tags']):
                continue
            if any(math.dist(before[path][b],record['nativeBoundsCm'][b])>.1 for b in ('min','max')):
                raise ValueError('Different source collision '+name)
            record['nativeBoundsCm'] = after[path]
            counters[key].append(name)
    return counters
