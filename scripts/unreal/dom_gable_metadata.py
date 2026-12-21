"""Gable collision, furniture and view metadata, keyed to the donor revision."""
import json
from pathlib import Path
import shutil

import dom_core as core
import dom_fittings as fittings

visual = fittings.sibling('visual-upgrade-import')


def _native_bounds(box, action, meshes):
    if 'mesh' in action:
        vertices = meshes[action['mesh']]['verticesCm']
        return {key: [op(axis) for axis in zip(*vertices)]
                for key, op in (('min', min), ('max', max))}
    return {key: [x * action.get('sx', 1) + action.get('dx', 0), y + action.get('dy', 0), z]
            for key, (x, y, z) in box.items()}


def metadata(out, content, model):
    source, final = out/'geometry', out/'final-geometry'
    final.mkdir(exist_ok=False)
    # The scene manifest and captured source coordinates identify the original
    # OBJ. Walking uses the native bounds of the transformed Unreal actors.
    shutil.copyfile(source/'scene.json', final/'scene.json')
    bounds = {}
    window = model['schemaVersion'] == 2
    files = [(core.FILE, 'staticBlockers', 'objectId', 6 if window else 10)]
    if window:
        shutil.copyfile(source/'hidden-collision.json', final/'hidden-collision.json')
    else:
        files.append((core.HIDDEN, 'objects', 'id', 2))
    for file, group, key, count in files:
        path = content/file
        visual.require(visual.sha(path) == visual.sha(source/path.name), 'Unexpected donor '+file)
        document = json.loads(path.read_bytes())
        changed = 0
        for row in document[group]:
            name = row[key]
            if name not in model['targets']:
                continue
            visual.require(name not in bounds, 'Repeated collider '+name)
            box = _native_bounds(row['nativeBoundsCm'], model['targets'][name], model['meshes'])
            bounds[name] = row['nativeBoundsCm'] = box
            changed += 1
        visual.require(changed == count, 'Unexpected collider count in '+file)
        visual.save(path, document)
        shutil.copyfile(path, final/path.name)

    doc = json.loads((content/core.VIEWS).read_bytes())
    views = {v['id']: v for v in doc['views']}
    visual.require(len(views) == len(doc['views']) == 68, 'Expected 68 donor views')
    if window:
        added = json.loads(Path(__file__).with_name('dom-gable-views.json').read_bytes())
        ids = [v['id'] for v in added]
        visual.require(len(set(ids)) == len(ids) == 2 and not set(ids).intersection(views), 'Duplicate O11 view')
        doc['views'].extend(added)
        visual.save(content/core.VIEWS, doc)
        return dict(bounds=bounds, fittings=[], views=ids)

    doors = json.loads((content/core.FITTINGS).read_bytes())
    moved = []
    for door in doors:
        if not door['id'].startswith('MEDIA-1422-'):
            continue
        # The right-hand edge (and interaction point) stays fixed. The hinge
        # axis of both the door and hardware follows the new left-hand edge.
        visual.require(door['point'][0] == 947.88 and len(door['parts']) == 2, 'Unexpected TV door')
        for part in door['parts']:
            visual.require(part['pivot'][0] == 894.22, 'Unexpected R24 hinge '+part['tag'])
            part['pivot'][0] -= 10
        moved.append(door['id'])
    visual.require(len(moved) == 3, 'Expected three left TV doors')
    visual.save(content/core.FITTINGS, doors)

    closeups = ['living-fire', 'living-plinth']
    for name in closeups:
        for key in ('eyeCm', 'targetCm'):
            views[name][key][1] += 3.7
    visual.save(content/core.VIEWS, doc)
    return dict(bounds=bounds, fittings=moved, views=closeups)
