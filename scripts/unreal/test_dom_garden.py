"""Source geometry checks run before the native map reload and Metal captures."""
from collections import Counter
import math
import unittest

import dom_garden as garden


class GardenTests(unittest.TestCase):
    def test_turf_follows_boards_and_blends_into_grade(self):
        parts = garden.edging()
        soil = parts['TerraceTurf']
        fold = parts['TerraceFold']
        self.assertEqual(len(soil.tris),336)
        self.assertEqual(len(fold.tris),78)
        self.assertAlmostEqual(garden.grade(0),4.65)
        self.assertEqual(garden.grade(60),0.)
        self.assertEqual(garden.grade(75),0.)
        for i in range(60):
            self.assertLess(garden.grade(i+1),garden.grade(i))
        self.assertAlmostEqual(max(z for _,_,z in soil.vertices),-1.85)
        self.assertTrue(all(-6.63 < z <= 0 for _,_,z in fold.vertices))
        # One continuous band with seven edges, two ends and 24 courses.
        edges = Counter()
        for a,b,c in soil.tris:
            p,q,r = (soil.vertices[i] for i in (a,b,c))
            # Unreal has reversed winding. Every triangle must have positive
            # projected area after conversion from the native draw order.
            signed = (r[0]-p[0])*(q[1]-p[1])-(q[0]-p[0])*(r[1]-p[1])
            self.assertGreater(signed,0.)
            for pair in ((p,q),(q,r),(r,p)):
                edges[tuple(sorted(pair))] += 1
        self.assertEqual(sum(n==1 for n in edges.values()),2*(7+24))
        self.assertEqual(max(edges.values()),2)

    def test_three_split_logs_stay_inside_both_firebox_variants(self):
        logs = garden.split_logs()
        self.assertEqual(len(logs.tris),2622)
        self.assertEqual(len(logs.uv),len(logs.vertices))
        self.assertEqual(garden.split_logs().vertices,logs.vertices)
        self.assertFalse(logs.collision)
        edges = Counter()
        for i,axis in enumerate(zip(*logs.vertices)):
            low,high = [(657.50,687.46),(-785.13,-759.7),(54.05,68.21)][i]
            self.assertTrue(low<=min(axis)<max(axis)<=high)
        for t in logs.tris:
            a,b,c=(logs.vertices[i] for i in t)
            for pair in ((a,b),(b,c),(c,a)):
                self.assertGreater(math.dist(*pair),.01)
                edges[pair]+=1
        for (a,b),count in edges.items():
            self.assertEqual((count,edges[b,a]),(1,1))


if __name__ == '__main__':
    unittest.main()
