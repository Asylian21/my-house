"""Clear only R16 planting rooted inside the paved woodcourt, retaining each HISM actor."""
import json
from pathlib import Path
import runpy

from dom_side_approach import PLANTS


# World centimetres. The splash strip is clear too. Stop at the centre lines
# of the solid fences so the tufts on their street faces remain untouched.
def _inside(point):
    x, y, _ = point
    return 1284. <= x <= 1578. and 195. <= y <= 780.


def _patches(u, scene):
    for path, actor in scene.items():
        if not actor.get_actor_label().startswith(PLANTS):
            continue
        c = actor.get_component_by_class(u.InstancedStaticMeshComponent)
        if not c:
            continue
        origin, ext, _ = u.SystemLibrary.get_component_bounds(c)
        if (origin.x + ext.x >= 1284. and origin.x - ext.x <= 1578.
                and origin.y + ext.y >= 195. and origin.y - ext.y <= 780.):
            yield path, c


def _values(performance, c):
    return [performance.instance_value(c, i) for i in range(c.get_instance_count())]


def _save(out, stage, records):
    # Keep Python's exact float spelling for the JS verifier. The ordered
    # rows reassemble into the same bytes hashed by performance.digest.
    rows = {path: [json.dumps(v, separators=(',', ':'), allow_nan=False) for v in values]
            for path, values in records.items()}
    (out / ('woodcourt-grass-' + stage + '.json')).write_text(json.dumps(rows, sort_keys=True))


def clear(u, scene, expected, out):
    garden = runpy.run_path(str(Path(__file__).with_name('garden-gate-clear.py')))
    records = {}
    count = 0
    for path, c in _patches(u, scene):
        row, = expected[path]['components']
        # R16 planting uses identity transforms: local roots are world positions.
        if row['transform'] != [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]]:
            raise RuntimeError('Unexpected vegetation transform: ' + path)
        values = _values(garden['performance'], c)
        selected = [i for i, v in enumerate(values) if _inside(v[0])]
        if not selected:
            continue
        if ('NO_COLLISION' not in row['collision'] or row['navigation']
                or len(selected) == len(values)):
            raise RuntimeError('Unexpected woodcourt planting: ' + path)
        record = garden['filter_roots'](c, scene[path], selected)
        if not all(row[key] == value for key, value in record['before'].items()):
            raise RuntimeError('Vegetation no longer matches R16: ' + path)
        row.update(record['after'])
        records[path] = values
        count += len(selected)
    if len(records) != 23 or count != 590:
        raise RuntimeError(f'Unexpected R16 planting census: {len(records)} patches, {count} instances')
    _save(out, 'before', records)
    return sorted(records)


def verify(u, saved, out):
    performance = runpy.run_path(str(Path(__file__).with_name('garden-gate-clear.py')))['performance']
    before = json.loads((out / 'woodcourt-grass-before.json').read_bytes())
    after = {}
    for path, rows in before.items():
        c = saved[path].get_component_by_class(u.InstancedStaticMeshComponent)
        values = _values(performance, c)
        kept = [v for v in map(json.loads, rows) if not _inside(v[0])]
        if values != kept:
            raise RuntimeError('Retained planting changed after reload: ' + path)
        after[path] = values
    _save(out, 'after', after)
