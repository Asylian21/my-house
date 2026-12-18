"""Exercise the actual side flue mesh, its frame transport and the exterior stack."""
import math
from pathlib import Path
import runpy
import tempfile
import unittest

boiler = runpy.run_path(str(Path(__file__).with_name('dom-boiler-import.py')))
flue = boiler['flue']
hardware = boiler['hardware']


class BoilerFlue(unittest.TestCase):
    def test_connector_is_continuous_and_exits_sideways(self):
        sections = list(flue.elbow_rings())
        self.assertLess(math.dist(sections[0][0],(1205.5,280.8,101.4)), 1.e-6)
        end = sections[-1][0]
        self.assertGreater(end[0],flue.FACADE)
        self.assertLess(math.dist(end[1:],(290.8,187.)), 1.e-6)
        for (c,u,v),(c2,u2,v2) in zip(sections,sections[1:]):
            self.assertAlmostEqual(math.hypot(*u),1)
            self.assertAlmostEqual(math.hypot(*v),1)
            self.assertAlmostEqual(sum(x*y for x,y in zip(u,v)),0)
            tangent=hardware.unit(hardware.minus(c2,c))
            for a,b in [(u,v),(u2,v2)]:
                self.assertLess(math.dist(hardware.cross(a,b),tangent),.04)
        self.assertEqual(hardware.cross(*sections[-1][1:]),(1.,0.,0.))

    def test_branch_brackets_cleanout_and_cap(self):
        parts=flue.geometry(hardware)
        with tempfile.TemporaryDirectory() as directory:
            _, meta=hardware.export_hardware(directory,parts)
        self.assertEqual(set(meta),{'Connector','Jacket','Mounts','Rims'})
        # The complete connector, including decorative joint rings, is below
        # the ceiling and entirely on the technical side of the partition.
        low,high=meta['Connector']['bounds']
        self.assertLess(high[2],200.)
        self.assertGreater(low[2],93.)
        self.assertLess(high[1],304.9)
        self.assertLess(low[0],flue.TILE)
        self.assertGreater(high[0],meta['Jacket']['bounds'][0][0])
        self.assertEqual(meta['Mounts']['bounds'][1][2],616.)
        for k in ('Jacket','Mounts','Rims'):
            p = parts[k].row['verticesCm']
            self.assertTrue(all(1283.8 <= x <= 1329 and 272.8 <= y <= 308.8 and
                                0 < z <= 618 for x,y,z in p))
            self.assertTrue(all(x>1296.16 for x,y,z in p if 302 <= z <= 313))
        points=parts['Mounts'].row['verticesCm']
        self.assertTrue(any(x>1326 and 56<=z<=88 for x,y,z in points))
        self.assertTrue(any(x<1285 and z<22 for x,y,z in points))
        for z in (247,293):
            self.assertTrue(any(x<1285 and abs(pz-z)<3.2 for x,y,pz in points))
        self.assertGreater(flue.STACK_X-flue.OUTER-0.23,flue.GUTTER)
        self.assertLess(293+3.1,302.)


if __name__ == '__main__':
    unittest.main()
