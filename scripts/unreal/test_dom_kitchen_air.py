"""Verify R19 using the actual indexed mesh builder, without a running editor."""
import json
from math import hypot
from pathlib import Path
import runpy
import unittest

hardware = runpy.run_path(str(Path(__file__).with_name('dom-dhw-import.py')))['hardware']
import dom_kitchen_air as air


def section(row, axis, level):
    """Intersect triangle edges with an interior plane of a straight run."""
    vertices, indices = row['verticesCm'], row['indices']
    for i in range(0,len(indices),3):
        a,b,c = (vertices[n] for n in indices[i:i+3])
        for p,q in ((a,b),(b,c),(c,a)):
            if p[axis] < level < q[axis]:
                t = (level-p[axis])/(q[axis]-p[axis])
                yield tuple(u+(v-u)*t for u,v in zip(p,q))


class KitchenAir(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parts = air.build(hardware)
        cls.spec = json.loads(air.SOURCE.read_bytes())

    def points(self, prefix):
        return [v for k,p in self.parts.items() if k.startswith(prefix) for v in p.row['verticesCm']]

    def test_existing_finishes_and_valid_triangles(self):
        self.assertEqual(set(self.parts),set(air.MATERIALS))
        self.assertEqual(set(air.MATERIALS.values()),{'Porcelain','Cloud','Charcoal','Zinc'})
        for name,p in self.parts.items():
            pts,idx = p.row['verticesCm'],p.row['indices']
            self.assertEqual(len(pts),len(p.row['uvs']))
            self.assertGreater(len(idx),0)
            for i in range(0,len(idx),3):
                a,b,c = (pts[n] for n in idx[i:i+3])
                area = hardware.length(hardware.cross(hardware.minus(b,a),hardware.minus(c,a)))
                self.assertGreater(area,1e-8,name)

    def test_indoor_unit_faces_living_room_over_door(self):
        points = self.points('Split')
        for i,(left,right) in enumerate(((1088.2,1168.),(-40.1,-21.2),(262.,291.5))):
            self.assertAlmostEqual(min(v[i] for v in points),left)
            self.assertAlmostEqual(max(v[i] for v in points),right)
        self.assertAlmostEqual(min(v[0] for v in points)-1080.1,8.1)  # tall kitchen cabinet
        self.assertAlmostEqual(min(v[2] for v in points)-210.,52.)  # door trim
        self.assertTrue(all(y < -21.2 for _,y,_ in self.points('SplitCharcoal')))

    def test_duct_is_round_through_partition_over_door_and_through_facade(self):
        sheet = self.parts['DuctZinc'].row
        for y in (-21.2,0.,8.8):
            cross = list(section(sheet,1,y))
            self.assertGreaterEqual(len(cross),40)
            z_axis = 241.4-(y+53.2)/78.6
            for x,_,z in cross:
                self.assertAlmostEqual(hypot(x-1035,z-z_axis),7.5,delta=.025)
        for x in (1088.1,1120.,1168.1,1231.,1264.,1283.9):
            cross = list(section(sheet,0,x))
            self.assertGreaterEqual(len(cross),40)
            z_axis = 240.4-(x-1035)*2.7/249
            for _,y,z in cross:
                self.assertAlmostEqual(hypot(y-25.4,z-z_axis),7.5,delta=.025)
        utility = [(x,y,z) for x,y,z in self.points('Duct') if y>=8.8]
        # The suspended water heater starts at Y 104 cm and ends at Z 225 cm.
        # The terminal also remains short of the near jamb of the exterior door.
        self.assertLess(max(y for x,y,z in utility),40.)
        self.assertGreater(min(z for x,y,z in utility),225.)
        self.assertEqual(max(z for x,y,z in utility),260.)  # ceiling hangers

    def test_fan_base_and_side_terminal(self):
        self.assertEqual(self.spec['exhaust']['bendRadiusMm'],135)
        points = self.points('Duct')
        base = [(x,y) for x,y,z in points if abs(z-160)<.0001]
        self.assertTrue(base)
        self.assertTrue(all(935.6<x<1023.6 and -67.85<y<-38.55 for x,y in base))
        hood = self.points('DuctCharcoal')
        for axis,(lo,hi) in enumerate(((1284.,1298.),(13.4,37.4),(225.7,249.7))):
            self.assertAlmostEqual(min(v[axis] for v in hood),lo)
            self.assertAlmostEqual(max(v[axis] for v in hood),hi)
        # Six open horizontal blades seen at a plane parallel to the façade.
        front = list(section(self.parts['DuctCharcoal'].row,0,1287.))
        levels = {round(z,3) for _,y,z in front if 16.4<y<34.4 and z<247}
        self.assertEqual(len(levels),12)


if __name__ == '__main__':
    unittest.main()
