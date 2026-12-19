"""Verify the actual water heater mesh against the C/B/B walking clearance."""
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
        self.assertEqual(box, ((948.1, 127, 120), (1002.1, 179, 225)))
        for axis, (low, high) in enumerate(zip(*box)):
            self.assertAlmostEqual(min(v[axis] for v in vertices), low)
            self.assertAlmostEqual(max(v[axis] for v in vertices), high)
        self.assertFalse(parts['Linen'].row['verticesCm'], 'Rack boards must retain the R5 mesh')

        # Check the rear row of connectors, apart from the two front cover screws.
        tips = [(x,y) for x,y,z in vertices if abs(z-120) < .0001 and x < 970]
        for offset in (-137.25,-75.5,0,75.5,137.25):
            cy = 153-offset/10
            ring = [(x,y) for x,y in tips if abs(y-cy) < 1.5]
            self.assertTrue(ring)
            self.assertAlmostEqual(min(x for x,y in ring)+max(x for x,y in ring), 2*959.8)
            self.assertAlmostEqual(min(y for x,y in ring)+max(y for x,y in ring), 2*cy)
            tips = [(x,y) for x,y in tips if abs(y-cy) >= 1.5]
        self.assertFalse(tips, 'Floor supports or extra ports detected')


if __name__ == '__main__':
    unittest.main()
