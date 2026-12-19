"""Verify room 1.04 using the real indexed mesh batches in centimetres."""
from math import cos, radians, sin
from pathlib import Path
import runpy
import unittest

hardware = runpy.run_path(str(Path(__file__).with_name('dom-dhw-import.py')))['hardware']
import dom_office_comfort as office


def local(points):
    """Undo the specified -12 degree rotation, independently of the proxy."""
    c,s = cos(radians(12)),sin(radians(12))
    for x,y,z in points:
        yield (x-1156)*c-(y-515)*s,(x-1156)*s+(y-515)*c,z


class OfficeComfort(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parts = office.build(hardware)

    def points(self, prefix):
        return [v for k,p in self.parts.items() if k.startswith(prefix) for v in p.row['verticesCm']]

    def assertBounds(self, pts, bounds):
        for axis,(lo,hi) in enumerate(bounds):
            self.assertAlmostEqual(min(v[axis] for v in pts),lo)
            self.assertAlmostEqual(max(v[axis] for v in pts),hi)

    def test_existing_materials_and_nondegenerate_uvs(self):
        self.assertEqual(len(self.parts),7)
        self.assertEqual(set(self.parts),set(office.MATERIALS))
        for key,p in self.parts.items():
            pts,idx,uv = (p.row[k] for k in ('verticesCm','indices','uvs'))
            self.assertEqual(len(pts),len(uv))
            self.assertGreater(len(idx),0)
            for i in range(0,len(idx),3):
                a,b,c = (pts[n] for n in idx[i:i+3])
                self.assertGreater(hardware.length(hardware.cross(hardware.minus(b,a),hardware.minus(c,a))),1e-8,key)
                (x,y),(u,v),(s,t) = (uv[n] for n in idx[i:i+3])
                self.assertGreater(abs((u-x)*(t-y)-(v-y)*(s-x)),1e-10,key)

    def test_split_over_former_opening_faces_west(self):
        self.assertBounds(self.points('Split'),((1212.1,1231.),(468.9,548.7),(220.,249.5)))
        self.assertTrue(all(x<1231. for x,y,z in self.points('SplitCharcoal')))
        opening = office.SPEC['formerOpening']
        self.assertEqual(opening['id'],'EAST-01')
        self.assertEqual(opening['startYmm']+opening['widthMm']/2,5712)
        self.assertEqual(office.AC['centerYmm'],5712)

    def test_chair_fits_rotated_proxy_and_clears_surroundings(self):
        self.assertEqual(office.CHAIR_BOUNDS,dict(centerCm=(1156.,515.,44.),sizeCm=(90.,86.,88.),yawDegrees=-12))
        points = self.points('Chair')
        self.assertBounds(list(local(points)),((-45.,45.),(-43.,43.),(0.,88.)))
        self.assertGreater(min(y for x,y,z in points),456.9)  # whiteboard and pens
        self.assertLess(max(y for x,y,z in points),583.5)  # end of printer cabinet
        self.assertLess(max(x for x,y,z in points),1231.)  # finished east wall
        feet = [(x,y) for x,y,z in local(self.points('ChairOak')) if abs(z)<.0001]
        self.assertEqual({(x>0,y>0) for x,y in feet},{(i,j) for i in (True,False) for j in (True,False)})

    def test_seat_height_arms_and_lumbar_cushion(self):
        points = list(local(self.points('ChairSand')))
        self.assertAlmostEqual(max(z for x,y,z in points if abs(y)<8 and -25<x<-7),43.,delta=.01)
        for side in (-1,1):
            arm = max(z for x,y,z in points if y*side>30 and -27<x<-7)
            self.assertTrue(59<arm<62)
        bolster = list(local(self.points('ChairOlive')))
        self.assertLess(min(z for x,y,z in bolster),43.)
        self.assertGreater(max(z for x,y,z in bolster),60.)
        self.assertTrue(all(abs(y)<27 and -3<x<18 for x,y,z in bolster))


if __name__ == '__main__':
    unittest.main()
