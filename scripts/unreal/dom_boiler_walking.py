"""Room 1.07. Align the five collision boxes and the shutter with the edited Unreal actors."""
import hashlib
import json
import shutil


FILE = 'Data/hidden-collision.json'
FITTINGS = 'Data/dom-fittings.json'
CABINET = 'COLL_f1510c924aa5d9c5b6e5'
SHELF = 'COLL_eed95a569766f9b2f887'
STACK = 'COLL_3bd96fa0a2e3cd88f0fa'
STACK_SOURCE = 'TECHNICAL-BOILER-B / EAST FLUE'
# UE centimetres. The body is 48.8 cm wide, with a 1 mm visual seam at the wall.
# Move 4 cm toward the shower so the burning head clears the side-door centreline.
REAR = (1205.5, 266.9)
CABINET_DY = -221.
OFFSETS_CM = {
    'COLL_2218509183f0a718e00e': (1005., 1272.),  # boiler, yaw -90
    'COLL_8750659d5166d0369a36': (1005., 1272.),  # burner, yaw -90
    'COLL_f9a4e922db0463a5268d': (877.6, 1272.),  # hopper, yaw -90
}
# Reuse only the rectangular collision mesh of the removed shelf, with a new
# identity and precise transform. Original source transforms remain provenance.
STACK_SCALE = (1.5, .48, 1.03)
STACK_TRANSLATION = (-516., 267.616, 206.)
STACK_TAGS = ['BreziHiddenCollision', 'BreziSourceObjectId='+STACK, 'BreziSourceId='+STACK_SOURCE]


def relocate(document):
    """Update the source-derived native world bounds. All other records stay identical."""
    if document['coordinateSystem'] != 'unreal-centimeters':
        raise ValueError('Expected Unreal collision coordinates')
    keys = set(OFFSETS_CM) | {CABINET, SHELF}
    hulls = [row for row in document['objects'] if row['id'] in keys]
    if sorted(row['id'] for row in hulls) != sorted(keys) or any(row['id'] == STACK for row in document['objects']):
        raise ValueError('Expected one boiler, burner, pellet hopper, cabinet and shelf')
    result = {}
    for row in hulls:
        key = row['id']
        source = {SHELF: 'TECHNICAL-SHELVING-B · OPEN-SHELVING · ',
                  CABINET: 'TECHNICAL-STORAGE-COMPACT-RESERVE · STORAGE-CABINET · '}.get(
                      key, 'TECHNICAL-PLUS15-DBOS800 · WOOD-PELLET-ASSEMBLY · ')
        if (row['nativeRole'] != 'blocking-only-never-a-floor' or row['instances'] != 1
                or not row['sourceId'].startswith(source)):
            raise ValueError('Unexpected Heating B proxy: ' + key)
        box = row['nativeBoundsCm']
        if key == SHELF:
            row.update(id=STACK, sourceId=STACK_SOURCE, sourceName=STACK_SOURCE,
                       sourceMeshId=SHELF, runtimeTags=STACK_TAGS,
                       sourceShapePolicy='Transformed box for exterior stack, hatch and support')
            for point in box.values():
                for i in range(3):
                    point[i] = STACK_TRANSLATION[i] + STACK_SCALE[i]*point[i]
        elif key == CABINET:
            for point in box.values():
                point[1] += CABINET_DY
        else:
            dx, dy = OFFSETS_CM[key]
            low, high = box['min'], box['max']
            row['nativeBoundsCm'] = {
                'min': [dx + low[1], dy - high[0], low[2]],
                'max': [dx + high[1], dy - low[0], high[2]],
            }
        result[row['id']] = row['nativeBoundsCm']
    return result


def move_shutter(data):
    cabinet, = (r for r in data if r['id'] == 'TECH-STORE')
    if cabinet['point'] != [1203, 269, 87] or len(cabinet['parts']) != 18:
        raise ValueError('Expected original service cabinet')
    cabinet['point'][1] += CABINET_DY
    for i, part in enumerate(cabinet['parts']):
        if part['tag'] != f'BreziFitting=TECH-STORE-{i}' or part['pivot'] != [1204, 269, 175]:
            raise ValueError('Shutter section differs')
        part['pivot'][1] += CABINET_DY


def update(out, content):
    path = content / FILE
    source = out / 'geometry'
    before = path.read_bytes()
    if before != (source / path.name).read_bytes():
        raise ValueError('Expected the original staged hidden collision contract')
    document = json.loads(before)
    bounds = relocate(document)
    after = (json.dumps(document, indent=2, ensure_ascii=False, allow_nan=False) + '\n').encode()
    final = out / 'final-geometry'
    final.mkdir(exist_ok=False)
    for name in ('scene.json', 'walking.json'):
        shutil.copyfile(source / name, final / name)
    (final / path.name).write_bytes(after)
    path.write_bytes(after)
    return dict(file=FILE, beforeSha256=hashlib.sha256(before).hexdigest(),
                afterSha256=hashlib.sha256(after).hexdigest(), nativeBoundsCm=bounds)
