"""Place the native greenhouse arrival and retain the adjacent garden overlook."""

import hashlib
import json
from pathlib import Path


RELATIVE_FILE = 'Data/viewpoints.json'
RECIPE = Path(__file__).with_suffix('.json')


def row_bytes(row):
    text = json.dumps(row, indent=2, ensure_ascii=False)
    return ('\n' + '\n'.join('    ' + line for line in text.splitlines())).encode('utf-8')


def apply(project, donor_project):
    destination = (Path(project) / 'Content' / RELATIVE_FILE).resolve()
    donor = (Path(donor_project) / 'Content' / RELATIVE_FILE).resolve()
    if destination == donor:
        raise ValueError('The garden view must be authored in the staged project')
    original = donor.read_bytes()
    manifest = json.loads(original)
    recipe = json.loads(RECIPE.read_bytes())
    view = recipe['arrival']
    move = recipe['relocation']
    if manifest['coordinateSystem'] != 'unreal-centimeters' or any(row['id'] == view['id'] for row in manifest['views']):
        raise ValueError('The donor must contain the original native viewpoints')

    rows = list(manifest['views'])
    matches = [i for i, existing in enumerate(rows) if existing['id'] == move['id']]
    if move['id'] != 'exterior-garden' or len(matches) != 1:
        raise ValueError('Expected the single legacy garden overlook')
    index = matches[0]
    original_garden = rows[index]
    fields = {'eyeCm', 'targetCm'}
    if set(move['to']) != fields or {k: original_garden[k] for k in fields} != move['from']:
        raise ValueError('Garden overlook pose does not match the authored donor')
    rows[index] = {**original_garden, **move['to']}
    original_row = row_bytes(original_garden)
    if original.count(original_row) != 1:
        raise ValueError('Unexpected native garden overlook row format')
    updated = original.replace(original_row, row_bytes(rows[index]), 1)

    # Match the native export formatting and keep bytes outside the two edits.
    marker = b'\n  ],\n  "sun":'
    if original.count(marker) != 1:
        raise ValueError('Unexpected native viewpoint array format')
    updated = updated.replace(marker, b',' + row_bytes(view) + marker, 1)
    if json.loads(updated) != {**manifest, 'views': [*rows, view]}:
        raise ValueError('Unexpected changes outside the garden camera edits')
    current = destination.read_bytes()
    if current != updated:
        if current != original:
            raise ValueError('The staged camera file contains unexpected changes')
        destination.write_bytes(updated)
    return {
        'file': RELATIVE_FILE,
        'beforeSha256': hashlib.sha256(original).hexdigest(),
        'afterSha256': hashlib.sha256(updated).hexdigest(),
        'view': view,
        'relocation': move,
    }
