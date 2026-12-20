"""R21 C/B/B. Check the original donor frame against the approved plan in UE cm."""
from math import dist, hypot
from pathlib import Path
import runpy
import tempfile
import unittest

importer = runpy.run_path(str(Path(__file__).with_name('dom-turn-import.py')))
turn, base = importer['turn'], importer['base']

# Only the equipment dimensions read by the native hardware builder, in source mm.
SOURCE = {
    782: (10051, -2249, 130, 10707, -1761, 1263),
    785: (10732, -1830, 890, 10760, -1808, 1080),
    787: (10732, -1830, 630, 10760, -1808, 790),
    789: (10732, -1830, 180, 10760, -1808, 430),
    810: (9981, -2949, 740, 10595, -2335, 1386),
    811: (9986, -2932, 1381, 10566, -2352, 1426),
    826: (9731, -1156, 80, 10689, -198, 2046),
    828: (9732, -1155, 566, 10688, -199, 594),
    829: (9732, -1155, 1466, 10688, -199, 1494),
    830: (10425.88, -1242.49, 312.5, 10671.96, -1068.66, 367.5),
    831: (10670.88, -818.14, 752.5, 10916.96, -644.31, 807.5),
    832: (10425.88, -1242.49, 1192.5, 10671.96, -1068.66, 1247.5),
    833: (10670.88, -818.14, 1632.5, 10916.96, -644.31, 1687.5),
    834: (10187.62, -699.38, 2106, 10232.38, -654.62, 2226),
    835: (10588.43, -993.04, 1385, 10692.4, -857.96, 1515),
}


def pose(role, name, xyz=(0., 0., 0.), scale=(1., 1., 1.)):
    return turn.pose(dict(label=name, tags=['BreziTechMove='+role], transform=[xyz, None, scale]))


def center(points):
    return tuple(sum(axis)/len(axis) for axis in zip(*points))


class BoilerTurn(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        records = {k:dict(boundsMm=dict(min=v[:3],max=v[3:])) for k,v in SOURCE.items()}
        cls.parts = turn.assemblies(base, records)
        with tempfile.TemporaryDirectory() as directory:
            _, cls.meta = base.hardware.export_hardware(directory, cls.parts)

    def test_west_burner_north_hopper_and_proxies(self):
        body = pose('Unit', 'DOM_00782')
        (dx,dy,dz), yaw, scale = body
        self.assertEqual((yaw,scale,dz), (180., [1.,1.,1.], 0.))
        for low,high,expected in [
                ((1005.1,176.1),(1070.7,224.9),(1149.4,208.5,1215.,257.3)),
                ((1070.7,189.5),(1113.6,211.5),(1106.5,221.9,1149.4,243.9)),
                ((998.1,233.5),(1059.5,294.9),(1160.6,138.5,1222.,199.9))]:
            self.assertLess(dist((dx-high[0],dy-high[1],dx-low[0],dy-low[1]), expected), 1.e-6)
        for key in turn.walking.OFFSETS_CM:
            self.assertEqual(pose('Proxy', key), body)
        self.assertEqual(pose('Unit', 'DOM_00814', scale=(1.,-1.,1.)), body)
        self.assertIsNone(pose('Old', 'DOM_00819'))
        self.assertLess(dist(center(self.parts['Instruments'].row['verticesCm'][:4]),
                             (1144.89,232.9,137.1)), .01)

    def test_tank_ports_and_wall_heater(self):
        # Both sets of fittings rotate about the same tank centre as the body.
        (dx,dy,_), yaw, _ = pose('Buffer', 'DOM_00826')
        self.assertEqual(yaw, 0.)
        self.assertLess(dist((1021.+dx,67.7+dy),(1036.,66.5)), 1.e-6)
        for key in ('DOM_00830','DOM_00833','DOM_00835','Heating B | Brass'):
            (dx,dy,_), yaw, _ = pose('Buffer', key)
            self.assertEqual(yaw, 90.)  # 30° in donor + 90° in UE = 240° in plan.
            self.assertLess(dist((dx-67.7,dy+1021.),(1036.,66.5)), 1.e-6)
        self.assertEqual(pose('Service', 'Porcelain')[0], [0.,102.9,0.])
        heater = pose('ServiceBox', 'Dražice', (997.1,130.,172.5), (.54,.52,1.05))
        self.assertEqual(heater, ([997.1,232.9,172.5],0.,(.54,.52,1.05)))

    def test_straight_flue_trim_tee_and_inspection_cover(self):
        pipe = self.parts['Connector'].row['verticesCm']
        for x in (1228.9,1285.):
            ring = [p for p in pipe if abs(p[0]-x)<.0001]
            self.assertEqual(len(ring),64)
            self.assertLess(dist(center(ring),(x,232.9,101.4)), 1.e-6)
            self.assertTrue(all(abs(hypot(y-232.9,z-101.4)-7.95)<.0001 for _,y,z in ring))
        self.assertLess(dist(self.meta['Connector']['bounds'][0], (1228.9,220.65,89.15)), 1.e-6)
        coat = self.parts['Jacket'].row['verticesCm']
        branch = [p for p in coat if abs(p[0]-1284.5)<.0001]
        self.assertLess(dist(center(branch),(1284.5,232.9,101.4)), 1.e-6)
        self.assertLess(self.meta['Jacket']['bounds'][0][0],self.meta['Connector']['bounds'][1][0])
        self.assertGreater(min(z for _,_,z in branch),88.)  # inspection cover
        bands = [z for x,y,z in coat if abs(hypot(x-1311.5,y-232.9)-11.73)<.0001]
        self.assertTrue(any(abs(z-122.)<1.3 for z in bands))
        self.assertFalse(any(abs(z-101.4)<11. for z in bands))
        self.assertEqual(self.meta['Mounts']['bounds'][1][2],616.)
        xyz,_,scale = pose('Proxy',turn.walking.STACK,(-516.,246.716,206.),(1.5,.48,1.03))
        self.assertLess(dist(xyz,(-516.,209.716,206.)),1.e-6)
        self.assertEqual(scale,(1.5,.48,1.03))

    def test_collision_uses_measured_bounds_and_rejects_stale_data(self):
        doc = dict(walkSurfaces=[],staticBlockers=[dict(objectId='DOM_00826',
                   nativeBoundsCm=dict(min=[0,0,0],max=[1,1,1]))],capturedClosedBlockers=[])
        actors = dict(tank=dict(label='DOM_00826 · plášť'))
        before = dict(tank=dict(min=[0,0,0],max=[1,1,1]))
        after = dict(tank=dict(min=[2,2,2],max=[3,3,3]))
        updates = turn.walk_bounds(doc,actors,before,after)
        self.assertEqual(updates['staticBlockers'], ['DOM_00826'])
        self.assertEqual(doc['staticBlockers'][0]['nativeBoundsCm'],after['tank'])
        with self.assertRaisesRegex(ValueError, 'Stale'):
            turn.walk_bounds(doc,actors,before,after)
        with self.assertRaisesRegex(ValueError, 'Missing'):
            turn.walk_bounds(dict(objects=[]),actors,before,after)


if __name__ == '__main__':
    unittest.main()
