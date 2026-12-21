"""Adapt the R27 fixed O8 glazing and retire the cupboard replaced by Čítanie+."""
import json
from math import dist

import dom_core as core
import dom_exterior
import dom_fittings as fittings

tools = fittings.sibling('dom-rooms-import')
require = tools.require
SILL = 39.0  # top of the stone deck, cm above the finished floor
DOORS = {f'MEDIA-1422-1-{i}' for i in range(1, 4)}
PARTS = {f'{door}-{i}' for door in DOORS for i in range(2)}
TOWER = {'Dom | '+key for key in PARTS | {'MEDIA-1422-inside', 'MEDIA-1422-outside'}}

# Existing bounds in UE centimetres. Both the original and the rounded frame
# layers use baked world vertices. The pane overlaps the frame by 8 mm.
FRAME = {
    'DOM_00186': ((699, -863, 0), (706.8, -854, 275)),
    'DOM_00187': ((876.2, -863, 0), (884, -854, 275)),
    'DOM_00188': ((706.8, -863, 0), (876.2, -854, 7.8)),
}
PANE = 'DOM_00190'
WINDOW = {**FRAME, **{'VU_Rounded_'+k: v for k, v in FRAME.items()},
          PANE: ((706, -859.7, 7), (877, -857.3, 268))}


def _data(content):
    rows = json.loads((content/core.FITTINGS).read_bytes())
    doors = [r for r in rows if r['id'] in DOORS]
    keep = [r for r in rows if r['id'] not in DOORS]
    require(len(doors) == 3 and {r['id'] for r in doors} == DOORS
            and all(r['kind'] == 'hinged' and len(r['parts']) == 2 for r in doors)
            and {p['tag'] for r in doors for p in r['parts']} == {fittings.BINDING+x for x in PARTS},
            'Unexpected left TV cupboard fittings')
    count = len({p['tag'] for r in keep for p in r['parts']})
    require(len(keep) == 141 and count == 531, 'Unexpected R27 fitting inventory')
    walking = json.loads((content/core.FILE).read_bytes())
    # Keep the original OBJ provenance. Only the native aperture changes.
    pane, = [r['nativeBoundsCm'] for r in walking['staticBlockers'] if r['objectId'] == PANE]
    require(dist(pane['min'], WINDOW[PANE][0]) < .001 and dist(pane['max'], WINDOW[PANE][1]) < .001,
            'Unexpected O8 glass collision')
    pane['min'][2] = WINDOW[PANE][0][2] + SILL
    return keep, walking, count


def _hide(u, actor, row):
    part, = row['components']
    key = row['label'].removeprefix('Dom | ')
    tags = [fittings.TAG] + ([fittings.BINDING+key] if key in PARTS else [])
    collision = 'QUERY_ONLY' if key.endswith('-0') else 'NO_COLLISION'
    require(row['tags'] == tags and not row['hidden'] and part['visible']
            and not part['hiddenInGame'] and collision in part['collision'],
            'Unexpected cupboard actor '+key)
    component = actor.get_component_by_class(u.StaticMeshComponent)
    actor.modify()
    component.modify()
    # A hidden door must not consume interaction hits or cast a shadow across
    # the shelves. Keep the shared TV walking envelope untouched.
    dom_exterior._invisible(actor, component)
    if key in PARTS:
        row['tags'] = [fittings.TAG]
        actor.set_editor_property('tags', row['tags'])
    if collision == 'QUERY_ONLY':
        component.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        part['collision'] = str(u.CollisionEnabled.NO_COLLISION)
    row['hidden'] = part['hiddenInGame'] = True
    part['visible'] = False
    part['renderFlags'] = dict.fromkeys(part['renderFlags'], False)


def _check_bounds(u, component, lo, hi, name):
    origin, extent, _ = u.SystemLibrary.get_component_bounds(component)
    for sign, target in ((-1, lo), (1, hi)):
        actual = [getattr(origin, k) + sign*getattr(extent, k) for k in 'xyz']
        require(dist(actual, target) < .003, f'Unexpected O8 bounds for {name}: {actual} vs {target}')


def _raise(u, actor, row, name):
    part, = row['components']
    pos, rot, scale = row['transform']
    require(part['transform'] == row['transform'] and rot == [0, 0, 0, 1]
            and scale[2] == 1 and pos[2] == 0, 'Unexpected O8 transform '+name)
    component = actor.get_component_by_class(u.StaticMeshComponent)
    lo, hi = WINDOW[name]
    _check_bounds(u, component, lo, hi, name)
    # Lift the rail as one piece. Shorten jambs and pane about their own
    # fixed upper ends, preserving the R25 horizontal resize and reflection.
    rail = name.endswith('DOM_00188')
    factor = 1. if rail else 1. - SILL / (hi[2] - lo[2])
    lift = SILL if rail else hi[2] * (1. - factor)
    tools.pose(u, actor, row, [*pos[:2], lift], [*scale[:2], factor])
    _check_bounds(u, component, (*lo[:2], lo[2]+SILL), (*hi[:2], hi[2]+(SILL if rail else 0)), name)


def adjust(u, actors, expected, content):
    """Edit the isolated level and its expected reload witness in lockstep."""
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    targets = WINDOW.keys() | TOWER
    rows = [(p, r['label'].split(' · ')[0]) for p, r in expected.items()]
    selected = [(p, name) for p, name in rows if name in targets]
    require(len(selected) == len(targets) and {n for _, n in selected} == targets,
            'Missing or duplicate R27 O8 or cabinet parts')
    keep, walking, count = _data(content)
    hidden, moved = [], []
    for path, name in selected:
        if name in TOWER:
            _hide(u, scene[path], expected[path])
            hidden.append(path)
        else:
            _raise(u, scene[path], expected[path], name)
            moved.append(path)
    tools.visual.save(content/core.FITTINGS, keep)
    tools.visual.save(content/core.FILE, walking)
    return dict(hidden=hidden, moved=moved, changedData=[core.FITTINGS, core.FILE], verifiedActors=count)
