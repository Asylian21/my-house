"""Shared snapshot for the drawing set and drawing exchange file."""
import json
from pathlib import Path
import subprocess
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/studie/technicka-107'
OUT.mkdir(exist_ok=True, parents=True)
NAME = 'DEFRO-TM-01'
d = json.loads(subprocess.check_output([
    'node', '--import', 'tsx', '--input-type=module', '-e',
    'import {defroStudy} from "./lib/archive/defro-review.ts";console.log(JSON.stringify(defroStudy))'
], cwd=ROOT), object_hook=lambda obj: SimpleNamespace(**obj))
r, i, a, t, p, k, v, g, ref = d.room, d.inside, d.tank, d.dhw, d.plant, d.k2, d.hood, d.clearances, d.references
b, h, u, f, ac, pc, s, q = p.body, p.hopper, p.burner, p.feed, a.cz, p.cz, k.stack, k.stack.centerMm
di, de = d.door, d.exterior
