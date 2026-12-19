"""Check both sides of the kitchen door against the actual C/B/B service meshes."""
from pathlib import Path
import runpy
import unittest

dhw = runpy.run_path(str(Path(__file__).with_name('dom-dhw-import.py')))
service, hardware = dhw['service'], dhw['hardware']


class WallDhw(unittest.TestCase):
    def test_mesh_fits_raised_pawn_blocker(self):
        parts = {k: hardware.geometry.Part(k) for k in service.FINISHES}
        service.water_heater(hardware, parts)
        vertices = [v for part in parts.values() for v in part.row['verticesCm']]
        box = service.BOXES['Dražice OKH 125 NTR/DV']
        self.assertEqual(box, ((1173.55, 9.8, 120), (1225.55, 63.8, 225)))
        self.assertAlmostEqual(box[0][0]-1168.1, 5.45)  # gap to right jamb
        self.assertAlmostEqual(70.-box[1][1], 6.2)     # gap to EAST-03 reveal
        self.assertEqual(sum(len(p.row['indices'])//3 for p in parts.values()), 6984)
        for axis, (low, high) in enumerate(zip(*box)):
            self.assertAlmostEqual(min(v[axis] for v in vertices), low)
            self.assertAlmostEqual(max(v[axis] for v in vertices), high)
        self.assertFalse(parts['Linen'].row['verticesCm'], 'Rack boards must retain the R5 mesh')

        # Check the rear row of connectors, apart from the two front cover screws.
        tips = [(x,y) for x,y,z in vertices if abs(z-120) < .0001 and y < 25]
        for offset in (-137.25,-75.5,0,75.5,137.25):
            cx = 1199.55+offset/10
            ring = [(x,y) for x,y in tips if abs(x-cx) < 1.5]
            self.assertTrue(ring)
            self.assertAlmostEqual(min(x for x,y in ring)+max(x for x,y in ring), 2*cx)
            self.assertAlmostEqual(min(y for x,y in ring)+max(y for x,y in ring), 2*21.5)
            tips = [(x,y) for x,y in tips if abs(x-cx) >= 1.5]
        self.assertFalse(tips, 'Floor supports or extra ports detected')

    def test_hrv_clears_left_jamb(self):
        parts = {k: hardware.geometry.Part(k) for k in service.FINISHES}
        service.ventilation(hardware, parts)
        xs = [v[0] for p in parts.values() for v in p.row['verticesCm']]
        box = service.BOXES['DEFRO Air DRX 300 V']
        self.assertEqual(box, ((988.1, 9.8, 117), (1086.8, 66.7, 187.6)))
        self.assertAlmostEqual(min(xs), box[0][0])
        self.assertAlmostEqual(max(xs), box[1][0])
        self.assertAlmostEqual(1088.1-max(xs), 1.3)


if __name__ == '__main__':
    unittest.main()
