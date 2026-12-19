"""West wall service fixtures in C/B/B, Unreal centimetres."""
from pathlib import Path
import runpy
import unittest

dhw = runpy.run_path(str(Path(__file__).with_name('dom-dhw-import.py')))
service, hardware = dhw['service'], dhw['hardware']


def mesh(builder):
    parts = {k: hardware.geometry.Part(k) for k in service.FINISHES}
    builder(hardware, parts)
    return parts, [v for part in parts.values() for v in part.row['verticesCm']]


class WallDhw(unittest.TestCase):
    def assertBounds(self, bounds, expected):
        for corner, target in zip(bounds, expected):
            for actual, value in zip(corner, target):
                self.assertAlmostEqual(actual, value)

    def test_mesh_fits_raised_pawn_blocker(self):
        parts, vertices = mesh(service.water_heater)
        box = service.BOXES['Dražice OKH 125 NTR/DV']
        self.assertBounds(box, ((948.1,132.5,120), (1002.1,184.5,225)))
        self.assertEqual(sum(len(p.row['indices'])//3 for p in parts.values()), 6984)
        for axis, (low, high) in enumerate(zip(*box)):
            self.assertAlmostEqual(min(v[axis] for v in vertices), low)
            self.assertAlmostEqual(max(v[axis] for v in vertices), high)
        # Lower threaded connectors, excluding the two front cover screws.
        tips = [(x,y) for x,y,z in vertices if abs(z-120) < .0001 and x < 970]
        for offset in (-137.25,-75.5,0,75.5,137.25):
            cy = 158.5-offset/10
            ring = [(x,y) for x,y in tips if abs(y-cy) < 1.5]
            self.assertTrue(ring)
            self.assertAlmostEqual(min(x for x,y in ring)+max(x for x,y in ring), 2*959.8)
            self.assertAlmostEqual(min(y for x,y in ring)+max(y for x,y in ring), 2*cy)
            tips = [(x,y) for x,y in tips if abs(y-cy) >= 1.5]
        self.assertFalse(tips, 'Floor supports or extra ports detected')

    def test_hrv_and_rack_face_the_aisle(self):
        parts, vertices = mesh(service.ventilation)
        box = service.BOXES['DEFRO Air DRX 300 V']
        self.assertBounds(box, ((948.1,12.8,117), (1005,111.5,187.6)))
        self.assertAlmostEqual(min(y for x,y,z in vertices), box[0][1])
        self.assertAlmostEqual(max(y for x,y,z in vertices), box[1][1])
        # Each top collar centre follows the case, excluding the side electronics.
        tips = [(x,y) for x,y,z in parts['Porcelain'].row['verticesCm'] if abs(z-259.92)<.001]
        for dx,dy in ((159,173),(311,392),(591,392),(757,173)):
            cx,cy = 948.1+dy/10,104.5-dx/10
            ring = [(x,y) for x,y in tips if abs((x-cx)**2+(y-cy)**2-11.8**2)<.0001]
            self.assertTrue(ring)
            tips = [v for v in tips if v not in ring]
        self.assertFalse(tips)
        rack, boards = mesh(service.rack)
        self.assertTrue(rack['Linen'].row['verticesCm'])
        self.assertBounds(service.BOXES['Otvorený regál'], ((954.6,28.6,0), (982.6,88.6,75)))
        self.assertAlmostEqual(min(y for x,y,z in boards),28.6)
        self.assertAlmostEqual(max(y for x,y,z in boards),88.6)
        self.assertAlmostEqual(max(z for x,y,z in boards),75)
        self.assertLess(max(x for x,y,z in vertices if z<75),min(x for x,y,z in boards))

    def test_west_wall_clearances(self):
        hrv = service.BOXES['DEFRO Air DRX 300 V']
        dhw = service.BOXES['Dražice OKH 125 NTR/DV']
        tank = (10800-service.core.SPEC['buffer']['centerYmm'])/10
        self.assertAlmostEqual(hrv[0][1]-9.8, 3.)
        self.assertAlmostEqual(dhw[0][1]-hrv[1][1],21.)
        self.assertAlmostEqual(tank-47.9-dhw[1][1],21.)
        # Equal nominal gaps leave a 19 cm deficit on the HRV electronics side.
        self.assertAlmostEqual(40.-(dhw[0][1]-hrv[1][1]),19.)
        self.assertAlmostEqual(304.9-tank-47.9,3.6)


if __name__ == '__main__':
    unittest.main()
