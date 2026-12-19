"""Move EAST-03 towards the kitchen on the R6 map (Unreal centimetres)."""
import json
from math import dist
import shutil

import dom_core as core


DY = -15.
MOVING = set(range(384,389))  # leaf and both sets of handles
COLLIDERS = set(range(132,138)) | MOVING


def stretch(fixed, reveal):
    """Scale a wall segment around the end away from the door."""
    scale = 1 + DY/(reveal-fixed)
    return fixed*(1-scale), scale


# The original meshes have world space vertices. Move the frame, threshold,
# leaf and lintel as one piece. Keep the distant edges of each finish fixed.
POSES = {
    **dict.fromkeys((132,133), stretch(339.85,180)),
    **dict.fromkeys((136,137), stretch(-100,90)),
    **dict.fromkeys((134,135,*range(381,390)), (DY,1.)),
    1617: stretch(305.9,180),
    1618: stretch(8.8,90),
}
LABELS = ({f'DOM_{i:05}' for i in POSES}
          | {f'VU_Clipped_DOM_{i:05}' for i in (132,136,1618)}
          | {f'VU_Rounded_DOM_{i:05}' for i in (381,382,383,389)})


def apply(u, actors, expected, visual):
    """Move source collision and the paired clipped/rounded visible surfaces."""
    transform = visual.module('performance-optimize.py').transform
    paths = {}
    for actor in actors.get_all_level_actors():
        label = actor.get_actor_label().split(' · ')[0]
        if label not in LABELS:
            continue
        path = actor.get_path_name()
        row = expected[path]
        part, = row['components']
        visual.require(label not in paths and part['transform'] == row['transform']
                       == [[0,0,0],[0,0,0,1],[1,1,1]], 'Unexpected R6 placement '+label)
        i = core.dom_id(label)
        collides = i in COLLIDERS and label.startswith('DOM_')
        visual.require(collides == ('QUERY_AND_PHYSICS' in part['collision'])
                       and (i in MOVING) == ('BreziDoorId=EAST-03' in row['tags']),
                       'Unexpected R6 door binding '+label)
        dy, sy = POSES[i]
        actor.modify()
        ok = actor.set_actor_location(u.Vector(0,dy,0), False, True)
        actor.set_actor_scale3d(u.Vector(1,sy,1))
        actual = transform(actor.get_actor_transform())
        visual.require(ok and dist(actual[0],(0,dy,0)) < .001 and dist(actual[2],(1,sy,1)) < .00001
                       and actual[1] == row['transform'][1], 'Incorrect EAST-03 placement '+label)
        row['transform'] = part['transform'] = actual
        paths[label] = path
    visual.require(paths.keys() == LABELS, 'Incomplete EAST-03 assembly')
    return sorted(paths.values())


def change_bounds(walking):
    """Adjust only native collision bounds. Captured source geometry stays pinned."""
    bounds = {}
    for group in ('staticBlockers','capturedClosedBlockers'):
        for row in walking[group]:
            key = row['objectId']
            i = core.dom_id(key)
            if i not in COLLIDERS:
                continue
            if key in bounds or (i in MOVING) != (row.get('doorId') == 'EAST-03'):
                raise ValueError('Unexpected EAST-03 collision '+key)
            dy, sy = POSES[i]
            box = row['nativeBoundsCm']
            source = row['sourceBoundsMm']
            for side, opposite in (('min','max'),('max','min')):
                y = box[side][1]
                if abs(y + source[opposite][1]/10) > .001:
                    raise ValueError('Already adjusted EAST-03 collision '+key)
                box[side][1] = dy + sy*y
            bounds[key] = box
    if set(bounds) != {f'DOM_{i:05}' for i in COLLIDERS}:
        raise ValueError('Missing EAST-03 collision')
    return bounds


def update(out, content, save):
    source, final = out/'geometry', out/'final-geometry'
    for name in (core.FILE, core.HIDDEN):
        if (content/name).read_bytes() != (source/(content/name).name).read_bytes():
            raise ValueError('Unexpected R6 walking input '+name)
    walking = json.loads((content/core.FILE).read_bytes())
    bounds = change_bounds(walking)
    # The door poses and source scene are immutable capture inputs. BreziDoors
    # moves the hinge and interaction point along with the native actors.
    final.mkdir(exist_ok=False)
    save(content/core.FILE, walking)
    for path in (source/'scene.json', content/core.FILE, content/core.HIDDEN):
        shutil.copyfile(path, final/path.name)
    return bounds
