"""Move the existing Skleník walking arrival with the garden's new footprint."""
import hashlib
import json
from pathlib import Path


RECIPE_FILE = Path(__file__).with_suffix('.json')
VIEW_FILE = 'Data/viewpoints.json'


def native_row(view):
    return '\n'.join('    ' + line for line in json.dumps(view, indent=2, ensure_ascii=False).splitlines()).encode()


def apply(project, donor_project):
    source = (Path(donor_project) / 'Content' / VIEW_FILE).resolve()
    dest = (Path(project) / 'Content' / VIEW_FILE).resolve()
    if source == dest:
        raise ValueError('Expected a staged project and a separate source project')

    changes = json.loads(RECIPE_FILE.read_bytes())
    original = source.read_bytes()
    scene = json.loads(original)
    rows = list(scene['views'])
    indices = [i for i, view in enumerate(rows) if view['id'] == changes['id']]
    if scene['coordinateSystem'] != 'unreal-centimeters' or changes['id'] != 'greenhouse' or len(indices) != 1:
        raise ValueError('Expected the original single Skleník destination')
    i = indices[0]
    old = rows[i]
    fields = {'eyeCm', 'targetCm', 'horizontalFovDegrees'}
    if (not old.get('walking') or old['label'] != 'Skleník' or set(changes['to']) != fields
            or changes['from'] != {key: old[key] for key in fields}):
        raise ValueError('Original destination or permitted pose fields differ')
    rows[i] = {**old, **changes['to']}
    old_bytes = native_row(old)
    if original.count(old_bytes) != 1:
        raise ValueError('Unexpected native destination row encoding')
    after = original.replace(old_bytes, native_row(rows[i]), 1)
    if json.loads(after) != {**scene, 'views': rows}:
        raise ValueError('Unexpected edits to the native viewpoint manifest')
    current = dest.read_bytes()
    if current != after:
        if current != original:
            raise ValueError('The staged viewpoint manifest already has other changes')
        dest.write_bytes(after)
    return {'file': VIEW_FILE, 'beforeSha256': hashlib.sha256(original).hexdigest(),
            'afterSha256': hashlib.sha256(after).hexdigest(), 'movement': changes}
