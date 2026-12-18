"""Mechanical checks for the installed C/B/B layout. No engine process required.

For native parity, point DOM_VISUAL_OUTPUT at a Dom 2 import containing the
source audit, witness and Data/dom-fittings.json. The geometry tests also work
with a local workshop audit and regenerated curtain surfaces.
"""
from collections import Counter
import json
import math
import os
from pathlib import Path
import re
import unittest

import dom_fittings as editor

g = editor.geo
ZERO = (0., 0., 0.)


def subtract(a, b):
    return tuple(i-j for i, j in zip(a, b))


def dot(a, b):
    return sum(i*j for i, j in zip(a, b))


def cross(a, b):
    return tuple(a[(i+1)%3]*b[(i+2)%3] - a[(i+2)%3]*b[(i+1)%3] for i in range(3))


def opened(point, part, tilt=False):
    """Independent endpoint calculation by Rodrigues' rotation formula."""
    axis, pivot, angle = (('tiltAxis', 'tiltPivot', 'tiltAngle') if tilt else ('axis', 'pivot', 'angle'))
    axis = part.get(axis, g.Z)
    pivot = part.get(pivot, ZERO)
    theta = math.radians(part.get(angle, 0.))
    scale = part.get('scale', (1., 1., 1.))
    d = tuple((x-c)*s for x, c, s in zip(point, pivot, scale))
    n = cross(axis, d)
    s, c = math.sin(theta), math.cos(theta)
    return tuple(pivot[i] + c*d[i] + s*n[i] + (1.-c)*axis[i]*dot(axis, d)
                 + part.get('move', ZERO)[i] + part.get('slideAfter', ZERO)[i] for i in range(3))


class Geometry(unittest.TestCase):
    def assert_closed_solid(self, obj, center):
        # UE clockwise front faces. The chamfer strips must meet the large
        # panels with the same winding and no open or doubly covered edges.
        edges = Counter()
        for tri in obj.tris:
            a, b, c = (obj.vertices[k] for k in tri)
            normal = cross(subtract(b, a), subtract(c, a))
            self.assertLess(dot(normal, subtract(a, center)), 0.)
            edges.update(((a, b), (b, c), (c, a)))
        for (start, end), amount in edges.items():
            self.assertEqual((amount, edges[end, start]), (1, 1))

    def test_chamfered_panels_and_handles(self):
        for chamfer in (0., .14, 8.):
            obj = g.Batch()
            obj.box('birch', (-5., 1., 3.), (13., 5., 4.), chamfer)
            self.assert_closed_solid(obj, (4., 3., 3.5))
        for axis in (g.X, g.Y, g.Z):
            obj = g.Batch()
            obj.turn('steel', ZERO, axis, .71, 13)
            self.assert_closed_solid(obj, g.midpoint(ZERO, axis))

    def test_all_cabinet_orientations(self):
        for normal in ((0, 1), (0, -1), (-1, 0), (1, 0)):
            scene = g.Design({})
            unit = g.Cabinet(scene, 'TEST', 1, normal, 100, -30, 30, 0, 90, 60., None)
            for hinge in ('left', 'right', 'top', 'bottom'):
                item, _ = unit.hinged(hinge, 'Door', -29, 29, 6, 62, hinge=hinge)
                point = unit.point(0., 0., 34.)
                shift = subtract(opened(point, item['parts'][0]), point)
                self.assertGreater(dot(shift, normal), 27.)
            drawer = unit.drawer('1', 'Drawer', -29., 29., 64., 88.)
            self.assertAlmostEqual(dot(drawer['parts'][0]['move'], normal), 44.)

    def test_damaged_and_duplicate_parts_fail(self):
        scene = g.Design({10: ((1, 2, 3), (4, 5, 6))})
        row = scene.action('A', 1, 'Door', 'hinged', ZERO)
        with self.assertRaises(ValueError):
            scene.report()
        with self.assertRaises(ValueError):
            scene.action('A', 1, 'Other', 'slide', ZERO)
        scene.original(row, 10)
        with self.assertRaises(ValueError):
            scene.hide(10)
        with self.assertRaises(ValueError):
            scene.original(row, 10)
        with self.assertRaises(ValueError):
            g.Batch().box('steel', ZERO, (3, 0, 7))


def read_bounds(path):
    audit = json.loads((path/'visual-native-audit.json').read_bytes())['meshes']
    witness = json.loads((path/'visual-baseline-witness.json').read_bytes())
    bounds = {}
    for entry in audit:
        if not (entry['visible'] and entry['renderInMainPass']):
            continue
        ids = set(re.findall(r'DOM_(\d{5})', entry['label']))
        if len(ids) != 1:
            continue
        n = int(ids.pop())
        c = witness[entry['actor']]['components'][0]
        location, rotation, scale = c['transform']
        if c['hiddenInGame'] or max(map(abs, rotation[:3])) > .00005:
            continue
        bounds[n] = [[round(p + k * s, 3) for p, k, s in zip(location, entry['localBounds'][side], scale)]
                     for side in ('min', 'max')]
    return bounds


class InstalledLayout(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        override = os.environ.get('DOM_VISUAL_OUTPUT')
        if override:
            cls.output = Path(override)
            workshop = cls.output
        else:
            cls.output = None
            workshop = Path(__file__).resolve().parents[2]/'output/unreal/interior-textiles-workshop-20261119'
            if not (workshop/'visual-native-audit.json').exists():
                raise unittest.SkipTest('No local audit. Set DOM_VISUAL_OUTPUT to a Dom 2 import.')
        bounds = read_bounds(workshop)
        cls.panels = editor.tailored_sheers(json.loads((workshop/'geometry/scene.json').read_bytes()), bounds)
        cls.scene = g.assemble(bounds)

    def test_native_data(self):
        if not self.output:
            self.skipTest('Set DOM_VISUAL_OUTPUT to check native export')
        payload = self.output/'Project/BreziTwin/Content/Data/dom-fittings.json'
        self.assertEqual(json.loads(payload.read_bytes()), list(self.scene.entries.values()))
        report = json.loads((self.output/'dom_fittings-pass.json').read_bytes())
        self.assertEqual(report['verifiedActors'], self.scene.report()['movingActors'])
        self.assertEqual(report['verifiedSwitches'], len(self.scene.switches))
        self.assertEqual(report['tailoredSheers'], len(self.panels))
        self.assertEqual(report['sourceBindings'], self.scene.originals)

    def test_native_reload_collisions(self):
        if not self.output:
            self.skipTest('Set DOM_VISUAL_OUTPUT to check saved map')
        reloaded = json.loads((self.output/'dom2-reloaded-witness.json').read_bytes())
        scene = self.scene
        expected = {key for key, part in scene.parts.items() if part.collision}
        # Existing pane colliders remain static until the runtime has recorded
        # their authoritative closed bounds for the walking contract.
        glass = {entry['parts'][4]['tag'] for entry in scene.entries.values() if entry['kind'] == 'window'}
        self.assertEqual(len(expected), 140)
        seen = set()
        for actor in reloaded.values():
            for tag in actor['tags']:
                if not tag.startswith(editor.BINDING):
                    continue
                self.assertNotIn(tag, seen)
                seen.add(tag)
                part, = actor['components']
                self.assertTrue(part['visible'] and not part['hiddenInGame'], tag)
                self.assertTrue(part['renderFlags']['render_in_main_pass'], tag)
                self.assertIn('STATIC' if tag in glass else 'MOVABLE', part['mobility'], tag)
                if tag.startswith('BreziFitting=CURTAIN-'):
                    self.assertIn('/Dom2/Fittings/SM_Sheer_%05d.' % scene.originals[tag], part['mesh'])
                    self.assertIn('M_GatheredLinen', part['materials'][0])
                if tag in expected | glass:
                    self.assertIn('ECR_BLOCK', part['pawnResponse'], tag)
                    self.assertIn('QUERY_AND_PHYSICS' if tag in glass else 'QUERY_ONLY', part['collision'], tag)
                else:
                    self.assertIn('NO_COLLISION', part['collision'], tag)
        self.assertEqual(seen, {p['tag'] for entry in scene.entries.values() for p in entry['parts']})

    def test_inventory(self):
        scene = self.scene
        self.assertEqual(scene.report()['kinds'], dict(appliance=4, hinged=36, slide=60,
                         switch=15, window=10, blind=11, curtain=11))
        bound = {*scene.originals, *(k for k in scene.parts if k.startswith(editor.BINDING)),
                 *(tag for tag, *_ in scene.instances)}
        wanted = [part['tag'] for entry in scene.entries.values() for part in entry['parts']]
        self.assertEqual(Counter(wanted), Counter(bound))
        self.assertFalse(scene.in_use & scene.hide_ids)
        self.assertEqual(set(scene.switches.values()),
                         {'ROOM-1-%02d' % i for i in range(1, 13)} | {'ROOM-DRESSING', 'EXT-POOL', 'EXT-TERRACE'})
        for tag in scene.switches.values():
            self.assertEqual(scene.entries[tag]['point'][2], 111)
            self.assertTrue(scene.entries[tag]['remote'])

    def test_authored_buffers(self):
        for key, obj in self.scene.parts.items():
            self.assertEqual(len(obj.colors), len(obj.vertices), key)
            self.assertEqual(len(obj.uv), len(obj.vertices), key)
            for tri in obj.tris:
                a, b, c = (obj.uv[k] for k in tri)
                det = (b[0]-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(b[1]-a[1])
                self.assertGreater(abs(det), 1.e-10, key)

    def test_windows_turn_inward_and_hardware_follows(self):
        scene = self.scene
        tilts = 0
        for name, _, inward, _, leaves, _ in g.OPENINGS:
            for index, n in enumerate(leaves):
                entry = scene.entries['WIN-%s-%d' % (name, index+1)]
                parts = entry['parts']
                self.assertEqual([scene.originals[p['tag']] for p in parts[:7]], list(range(n, n+7)))
                self.assertEqual(sum('handlePivot' in p for p in parts), 1)
                self.assertEqual(parts[5]['handlePivot'], g.clean(g.midpoint(*scene.bounds[n+6])))
                pane = g.midpoint(*scene.bounds[n+4])
                for part in parts:
                    self.assertGreater(dot(subtract(opened(pane, part), pane), inward), 4.)
                    if 'tiltAngle' in part:
                        self.assertGreater(dot(subtract(opened(pane, part, True), pane), inward), 4.)
                tilts += 'tiltAngle' in parts[0]
        self.assertEqual(tilts, 6)
        self.assertFalse(any(k.startswith('WIN-FRONT-07') for k in scene.entries))

    def test_shading_reaches_sill_and_curtains_meet(self):
        scene = self.scene
        for name, _, inward, frame, _, _ in g.OPENINGS:
            lo, hi = g.extent(scene, range(frame, frame+4))
            blades = scene.entries['BLIND-'+name]['parts'][:-2]
            heights = [opened(p['tiltPivot'], p, True)[2] for p in blades]
            pitch = (hi[2]-lo[2]-7.7)/len(blades)
            self.assertAlmostEqual(heights[0], hi[2]-4.-pitch/2, places=3)
            self.assertAlmostEqual(heights[-1], lo[2]+3.7+pitch/2, places=3)
            self.assertTrue(all(abs(a-b-pitch) < .001 for a, b in zip(heights, heights[1:])))
            along = 1 if inward[0] else 0
            center = (lo[along]+hi[along])/2
            for side, part in enumerate(scene.entries['CURTAIN-'+name]['parts']):
                n = scene.originals[part['tag']]
                panel = scene.bounds[n]
                self.assertAlmostEqual(opened(panel[side], part)[along], panel[side][along], places=3)
                for points, _, uv, _ in self.panels[n]:
                    # Check actual seams across the full drop, not only the
                    # bounding box, which also includes flared lower folds.
                    rows = [0]+[i for i in range(1,len(uv)) if uv[i][1]!=uv[i-1][1]]+[len(uv)]
                    for i,j in zip(rows,rows[1:]):
                        sewing_line = opened(points[i if side else j-1], part)
                        self.assertAlmostEqual(sewing_line[along], center + (1.2, -1.2)[side], places=2)

    def test_sliding_wardrobes_and_appliance_clearances(self):
        scene = self.scene
        for key, row in scene.entries.items():
            if not key.startswith('WARD-'):
                continue
            part = row['parts'][0]
            self.assertEqual(dot(part['move'], part['slideAfter']), 0.)
            across = int(part['move'][0] == 0.)
            lo, hi = scene.bounds[scene.originals[part['tag']]]
            self.assertGreater(abs(part['move'][across]), hi[across]-lo[across]+2.)
            self.assertAlmostEqual(abs(part['slideAfter'][1-across]), hi[1-across]-lo[1-across]-6., places=3)
        oven = scene.entries['KITCHEN-OVEN']['parts']
        grip = scene.bounds[scene.originals[oven[1]['tag']]]
        for point in grip:
            open_point = opened(point, oven[1])
            self.assertTrue(85.78 < open_point[2] < 93.1)
            self.assertGreater(open_point[1], -85.)
        # All moving pieces fit within the casing, including the new lower
        # return at its full pocket travel and the hinge end of the handle.
        for part in oven:
            tag = part['tag']
            points = (scene.bounds[scene.originals[tag]] if tag in scene.originals else scene.parts[tag].vertices)
            for point in points:
                x, y, z = opened(point, part)
                self.assertTrue(821.02 < x < 877.18 and y < -35.5 and 85.78 < z < 93.1)
                for angle in range(0, 91, 3):
                    _, y, z = opened(point, dict(part, angle=angle, slideAfter=ZERO))
                    self.assertGreater(z, 85.78)
                    if z > 93.1:
                        self.assertLess(y, -77.)
        dishwasher = scene.entries['KITCHEN-DISHWASHER']
        open_grip = opened(dishwasher['point'], dishwasher['parts'][0])
        self.assertTrue(-150. < open_grip[1] < -127.)
        self.assertTrue(10. < open_grip[2] < 16.)


if __name__ == '__main__':
    unittest.main()
