"""Rotate the four wall-mounted parts of the existing R13 shower. Units are Unreal cm."""
import json
from math import dist
from pathlib import Path


SOURCE = Path(__file__).resolve().parents[2] / 'lib/shower-column.json'
COLUMN = json.loads(SOURCE.read_bytes())
MATERIAL = 'M_coated_metal_b9bc2649a3cfd2bc'


_PREFIX = 'BATHROOM-FITOUT-STACKED-LAUNDRY-2026-08-25 · WALK-IN-1250'
LABELS = {
    f'{key} · {_PREFIX} · {name}' for key, name in (
        ('DOM_00920', 'matne čierna sprchová tyč'),
        ('DOM_00921', 'rameno hlavovej sprchy'),
        ('DOM_00922', 'čierna hlavová sprcha 240'),
        ('DOM_00923', 'čierna termostatická batéria'),
    )
}

# The donor meshes have world-space vertices in centimetres. A half-turn
# around the midpoint of the two risers keeps the spray over the tray.
X = (COLUMN['centerXmm'] - 15200) / 10
TILE_Y = (10800 - COLUMN['wallYmm'] + COLUMN['tileThicknessMm']) / 10
RISER_Y = (10800 - COLUMN['riserYmm']) / 10
MIXER_Y = (10800 - COLUMN['mixerYmm']) / 10
HEAD_Y = (10800 - COLUMN['headYmm']) / 10
MIXER_Z = COLUMN['mixerZmm'] / 10
ARM_Z = COLUMN['armZmm'] / 10
HEAD_Z = COLUMN['headZmm'] / 10


def move(u, scene, expected):
    """Update only the four donor parts, retaining material, collision and interaction tags."""
    paths = sorted(p for p, row in expected.items() if row['label'] in LABELS)
    if len(paths) != len(LABELS) or {expected[p]['label'] for p in paths} != LABELS:
        raise RuntimeError('Expected the four R13 shower components')
    # The donor riser runs from Z 35.5 to 190.5. Seat it on the thermostat
    # and end it at the overhead arm, keeping its diameter unchanged.
    bottom = MIXER_Z + 3.75
    rise = (ARM_Z - bottom) / 155.
    if abs(HEAD_Y - RISER_Y - 30.) > .001 or COLUMN['headDiameterMm'] != 240:
        raise RuntimeError('The R13 shower arm and head do not fit the requested column')
    poses = {
        'DOM_00920': (412. + RISER_Y, bottom - 35.5 * rise, rise),
        'DOM_00921': (412. + RISER_Y, ARM_Z - 204., 1.),
        'DOM_00922': (382. + HEAD_Y, HEAD_Z - 203.5, 1.),
        'DOM_00923': (412.3 + MIXER_Y, MIXER_Z - 106.75, 1.),
    }
    for path in paths:
        actor, row = scene[path], expected[path]
        component, = row['components']
        label = row['label']
        key = label.split(' · ')[0]
        if (actor.get_actor_label() != label or key not in row['tags']
                or row['transform'] != [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]]
                or component['transform'] != row['transform'] or 'NO_COLLISION' not in component['collision']
                or not component['materials'][0].endswith('.' + MATERIAL)):
            raise RuntimeError('Unexpected shower donor: ' + label)
        y, z, scale = poses[key]
        offset = (1182. + X, y, z)
        actor.modify()
        ok = actor.set_actor_location_and_rotation(u.Vector(*offset), u.Rotator(yaw=180.), False, True)
        if scale != 1.:
            actor.set_actor_scale3d(u.Vector(1., 1., scale))
        pose = actor.get_actor_transform()
        actual = [[float(getattr(value, axis)) for axis in axes] for value, axes in (
            (pose.translation, 'xyz'), (pose.rotation, 'xyzw'), (pose.scale3d, 'xyz'))]
        if (not ok or dist(actual[0], offset) > .001 or abs(abs(actual[1][2]) - 1.) > .00001
                or dist(actual[2], (1., 1., scale)) > .00001):
            raise RuntimeError('Unexpected shower transform: ' + label)
        row['transform'] = component['transform'] = actual
    return paths


def fittings(hardware):
    """Matte metal feeds and wall plates, riser support and short shower-head neck."""
    part = hardware.geometry.Part('ShowerMounts')

    def bracket(x, z, end_y, radius):
        # A continuous profile keeps the bevel and escutcheon joined to the pipe.
        hardware.turned(part, (x, TILE_Y, z), hardware.Y, [
            (0., radius), (.66, radius), (.75, radius - .03), (.8, radius - .12),
            (.8, 1.), (end_y - TILE_Y, 1.),
        ], 32)

    for side in (-1, 1):
        bracket(X + side * COLUMN['supplySpacingMm'] / 20, MIXER_Z, MIXER_Y - 1.75, 2.6)
    bracket(X, COLUMN['upperMountZmm'] / 10, RISER_Y, 2.3)
    hardware.rod(part, (X, HEAD_Y, HEAD_Z + 1.25), (X, HEAD_Y, ARM_Z), 1., 24)
    return {'ShowerMounts': part}
