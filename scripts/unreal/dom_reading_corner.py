"""Batch the web model's placed chair and stool for the R14 Unreal importer."""
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT/'lib/reading-corner.json'
SPEC = json.loads(SOURCE.read_bytes())
SOURCES = ('lib/reading-corner.json', 'lib/babylon-office-comfort.ts', 'lib/twin-render-frame.ts',
           'scripts/unreal/dom-reading-export.mjs')
MATERIALS = {
    'WingCloth': 'M_Dom2_OffWhiteCottonPoplin', 'WingTrim': 'M_MAT_0078',
    'WingOak': 'M_Dom2_oak_8d23772668f6959e', 'WingStitch': 'M_CoreLinen',
}
FINISHES = {'OFFICE-CHAIR · '+finish:key for key,finish in
            [('WingCloth','látka'),('WingTrim','lem'),('WingOak','drevo'),('WingStitch','prešitie')]}


def bounds(item):
    return {
        'centerCm': ((item['centerXmm']-15200)/10, (10800-item['centerYmm'])/10, item['heightMm']/20),
        'sizeCm': (item['depthMm']/10, item['widthMm']/10, item['heightMm']/10),
        'yawDegrees': -item['degreesSouthOfWest'],
    }


CHAIR_BOUNDS = bounds(SPEC['armchair'])
FOOTSTOOL_BOUNDS = bounds(SPEC['footstool'])


def build(h, path):
    export = json.loads(Path(path).read_bytes())
    h.require(export['schemaVersion']==1 and export['sourceHashes']=={
        name:sha256((ROOT/name).read_bytes()).hexdigest() for name in SOURCES
    } and json.loads(SOURCE.read_bytes())==SPEC, 'Re-export the current reading corner')
    return batch(h,export['meshes'])


def batch(h, meshes):
    parts = {k:h.geometry.Part(k) for k in MATERIALS}
    owners = set()
    for m in meshes:
        owner = m['name'].split(' · ')[0]
        owners.add(owner)
        row = parts[FINISHES[m['material']]].row
        offset = len(row['verticesCm'])
        vertices, uv, indices = m['verticesCm'],m['uvs'],m['indices']
        h.require(len(vertices)==len(uv)>0 and len(indices)>0 and len(indices)%3==0 and
                  all(len(p)==3 and all(map(isfinite,p)) for p in vertices) and
                  all(len(p)==2 and all(map(isfinite,p)) for p in uv) and
                  all(type(i) is int and 0<=i<len(vertices) for i in indices), 'Invalid mesh '+m['name'])
        row['verticesCm'].extend(vertices)
        row['uvs'].extend(uv)
        row['indices'].extend(i+offset for i in indices)
    h.require(owners=={'OFFICE-CHAIR','OFFICE-FOOTSTOOL'} and all(p.row['indices'] for p in parts.values()),
              'Incomplete reading chair or footstool')
    return parts
