"""Retire the walking supports belonging to the five cleared garden fixtures."""
import hashlib
import json
from pathlib import Path
import shutil

SOURCE_IDS = tuple('DOM_%05d' % number for number in range(1961, 1966))
FILE = 'Data/walking.json'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def apply(output, project, clone, removed_ids):
    if set(SOURCE_IDS) != set(removed_ids):
        raise ValueError('The removed supports must match the fixtures cleared in the map')
    path = project / 'Content' / FILE
    before = sha(path)
    if before != clone['sourceHashes']['Content'][FILE]:
        raise ValueError('Expected the installed walking contract')
    walking = json.loads(path.read_bytes())
    for key in ('walkSurfaces', 'staticBlockers'):
        rows = walking[key]
        removed = [row for row in rows if row['objectId'] in SOURCE_IDS]
        if sorted(row['objectId'] for row in removed) != list(SOURCE_IDS) or len(rows) != walking['summary'][key]:
            raise ValueError('Walking contract differs from physical fixtures: ' + key)
        walking[key] = [row for row in rows if row['objectId'] not in SOURCE_IDS]
        walking['summary'][key] = len(walking[key])
    path.write_text(json.dumps(walking, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    final = output / 'final-geometry'
    final.mkdir(exist_ok=False)
    for name in ('scene.json', 'hidden-collision.json'):
        original = Path(clone['geometry']['directory']) / name
        if sha(original) != clone['geometry']['inputHashes'][name]:
            raise ValueError('Staged architectural source changed: ' + name)
        shutil.copyfile(original, final / name)
    shutil.copyfile(path, final / 'walking.json')
    return dict(file=FILE, beforeSha256=before, afterSha256=sha(path), removedSourceIds=list(SOURCE_IDS))
