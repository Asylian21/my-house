"""Rebuild the R19 approach, then check R20 against that donor, in UE centimetres."""
import math
from types import SimpleNamespace
import unittest

import dom_side_approach as side
import dom_rooms as rooms
import dom_entrance as entrance


class SideApproach(unittest.TestCase):
    spec = rooms.SITE

    def project(self, name, point):
        before = side._adapt(name, point, rooms.OLD_SITE)
        return rooms.outside(name, before, self.spec)

    def test_narrower_approach_shares_edges_with_verges_kerb_and_paving(self):
        spec = entrance.SITE
        self.assertEqual(self.spec, entrance.OLD_SITE)
        self.assertEqual(spec['widthMm'], 1600)
        self.assertEqual(spec['woodcourtPaving']['y1'], spec['boundaryStartMm']['y'])
        rack = spec['firewoodRack']
        self.assertEqual(rack['centerMm']['y'] + rack['widthMm']/2, spec['woodcourtPaving']['y1'])
        for suffix, verge, y in [('Start', 'DOM_00007', 165.), ('End', 'DOM_00008', 5.)]:
            origin = side._plan(self.spec['boundary'+suffix+'Mm'])
            target = side._plan(spec['boundary'+suffix+'Mm'])
            for mesh in (verge, 'verge_'+verge, 'DOM_00058', 'DOM_00059'):
                p = entrance.reshape(mesh, (*origin, -5.), spec)
                self.assertAlmostEqual(math.dist(p[:2], target), 0., places=4)
                self.assertEqual(p[1], y)
            old_curb = side._plan(self.spec['curb']['gate'+suffix])
            new_curb = side._plan(spec['curb']['gate'+suffix])
            for mesh in ('DOM_00053', 'VU_Clipped_DOM_00051', 'DOM_00058'):
                edge = entrance.reshape(mesh, (*old_curb, -11.), spec)
                self.assertAlmostEqual(math.dist(edge[:2], new_curb), 0., places=4)
            self.assertEqual(entrance.reshape('DOM_00001', (*origin, -5.), spec)[1], y)

    def test_office_condenser_is_clear_of_the_block_and_stands_on_the_ground(self):
        self.assertEqual(entrance.STUMP_MOVE, [25., 60.])
        self.assertEqual(entrance.STUMP, (1400., 634.))
        ac = entrance.AC
        unit = (ac['wallXmm'] + ac['depthMm'], entrance.OFFICE['cooling']['centerYmm'] - ac['widthMm']/2)
        block = entrance.SITE['choppingBlock']
        centre = (block['centerMm']['x'], block['centerMm']['y'])
        self.assertGreater(math.dist(centre, unit) - block['diameterMm']/2, 750.)
        self.assertEqual(ac['centerYmm'] - ac['widthMm']/2 - 10400, 406)
        feet = [-.1, -44., -46.5]
        top = [54.7, 44., 30.61]
        origin, guard = entrance.unit_pose(True, (feet, top))
        self.assertAlmostEqual(origin[2]+feet[2], -4.5)
        self.assertAlmostEqual(guard['centerCm'][1], 508.8)
        with self.assertRaisesRegex(ValueError, 'feet'):
            entrance.unit_pose(True, ([0., -44., -36.], top))

    def test_collinear_path_keeps_four_walkable_triangles(self):
        points = [(1898.409, -24.9, -10.991), (1899.009, 155., -11.), (1439.316, 154.9, -3.901),
                  (1283.8, 224.9, -1.5), (1283.8, 45., -1.5), (1430.541, -25., -3.766)]
        adapted = [self.project('DOM_00058', v) for v in points]
        for name in ('DOM_00059', 'VU_SurfaceRoundtripR1_DOM_00059'):
            self.assertEqual(adapted, [self.project(name, v) for v in points])
            self.assertEqual([self.project(name, (x, y, -12.)) for x, y, z in points],
                             [(x, y, -12.) for x, y, z in adapted])

        # Capture the actual buffer supplied to Unreal without starting the Editor.
        buffers = {}
        vector = lambda *components: components
        api = SimpleNamespace(GeometryScriptSimpleMeshBuffers=lambda: SimpleNamespace(
            set_editor_property=buffers.__setitem__), Vector=vector, Vector2D=vector, IntVector=vector,
            DynamicMesh=object, GeometryScriptSplitNormalsOptions=object, GeometryScriptCalculateNormalsOptions=object,
            GeometryScript_MeshEdits=SimpleNamespace(append_buffers_to_mesh=lambda *_: None),
            GeometryScript_Normals=SimpleNamespace(compute_split_normals=lambda *_: None))
        side._path(api, adapted)
        vertices = buffers['vertices']
        self.assertEqual(len(vertices), 6)
        self.assertEqual(len(buffers['triangles']), 4)
        self.assertEqual([p[1] for p in vertices], [-5.]*3 + [175.]*3)
        self.assertEqual(vertices[0], (1283.8, -5., -1.5))
        self.assertEqual(vertices[3], (1283.8, 175., -1.5))
        area = 0.
        for i, j, k in buffers['triangles']:
            a, b, c = (vertices[n] for n in (i, j, k))
            cross = (b[0]-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(b[1]-a[1])
            self.assertLess(cross, 0)
            area -= cross / 2
        expected = 180. * ((1899.1134694284314 + 1898.460355040029) / 2 - 1283.8)
        self.assertAlmostEqual(area, expected, places=5)
        for i in (0, 3):
            self.assertAlmostEqual(vertices[i+2][0]-vertices[i+1][0], 310.4)
            self.assertLess(vertices[i+2][2], vertices[i+1][2])
            self.assertLess(vertices[i+1][2], vertices[i][2])

    def test_private_lawn_meets_the_new_edges_without_collapsing_the_old_bend(self):
        old = [(1587.90866, -24.9, -6.5), (1588.50866, 155., -6.5),
               (1439.31565, 154.9, -6.5), (1283.8, 224.9, -6.5),
               (1283.8, 45., -6.5), (1430.54047, -25., -6.5)]
        for mesh in side.TERRAIN:
            pts = [self.project(mesh, p) for p in old]
            for (x, y, z), orig, target in zip(pts, old, (-5., 175., 174.9, 175., -5., -5.)):
                self.assertEqual((x, z), (orig[0], orig[2]))
                self.assertAlmostEqual(y, target)
            a, b, c = (pts[i] for i in (3, 1, 2))
            area = (b[0]-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(b[1]-a[1])
            self.assertLess(area, -30.)
            for p in ((1283., 90., -6.5), (1590.909, 780., -6.5), (1583.109, -1369.7, -6.5)):
                self.assertEqual(self.project(mesh, p), p)
        lip = self.project('parcel_outer_raw_soil', (1588.209, 65.05, -5.767))
        ramp = self.project('DOM_00058', (1439.316, 154.9, -3.901))
        self.assertLess(lip[2], ramp[2])

    def test_grass_exclusion_is_limited_to_the_path_and_leaf_margin(self):
        def within(x, y):
            return side._in_path(x, y-rooms.DOOR)
        self.assertTrue(within(1284., -17.))
        self.assertTrue(within(1900., 187.))
        for x, y in ((1283., 85.), (1899., 188.), (1901., 19.), (1883., -18.)):
            self.assertFalse(within(x, y))

    def test_wicket_and_supports_follow_the_same_fence_line(self):
        gate = self.spec['gate']
        edges = [self.project(name, v) for name, v in (
            (side.LOWER, (1578.1088, 5.0363, 0.)), (side.UPPER, (1578.5088, 125.0363, 0.)))]
        self.assertAlmostEqual(math.dist(*edges), gate['clearWidthMm']/10, delta=.002)
        self.assertAlmostEqual((edges[0][1]+edges[1][1])/2, 85.)
        self.assertEqual(gate['clearWidthMm']-gate['leafWidthMm'], 13)
        for src, post in zip(((1578.5288, 131.0363, 0.), (1578.0888, -.9637, 0.)), gate['supportPostCentersMm']):
            placed = self.project('VU_Clipped_DOM_01845', src)
            self.assertAlmostEqual(placed[0]*10 + 15200, post['x'], delta=.01)
            self.assertAlmostEqual(10800 - placed[1]*10, post['y'], delta=.01)
        for name in ('DOM_01830', 'DOM_01832', 'VU_Clipped_DOM_01834', side.LOWER, side.UPPER):
            for point in ((1574.804, -188.758, 0.), (1581.705, 287.668, 0.), (-1300., 0., 0.)):
                self.assertEqual(self.project(name, point), point)

    def test_road_shoulder_and_dropped_kerb_join_the_path(self):
        for name, origin, y in (('DOM_00007', (1588.60866, 155., -2.), 175.),
                                ('DOM_00008', (1588.00866, -25., -2.), -5.)):
            edge = self.project(name, origin)
            self.assertEqual(edge, self.project('verge_'+name, origin))
            self.assertEqual(edge[1], y)
            outer = self.project(name, (origin[0]+310.4, origin[1], origin[2]))
            road = self.project('DOM_00053', (origin[0]+310.4, origin[1], -11.))
            self.assertAlmostEqual(math.dist(outer[:2], road[:2]), 0.)
        for old_y, old_x, end_y in ((-75., 1898.20866, -55.), (205., 1899.20866, 225.)):
            p = (old_x, old_y, -1.5)
            self.assertEqual(self.project('DOM_00051', p), self.project('VU_Clipped_DOM_00052', p))
            self.assertEqual(self.project('DOM_00051', p)[1], end_y)


if __name__ == '__main__':
    unittest.main()
