"""Check the shortened rack and the path at the new gate, without Unreal."""
import math
import unittest

import dom_access_wood as rack
import dom_side_approach as side


class SideAccess(unittest.TestCase):
    def test_steel_follows_fence_and_ends_before_chimney(self):
        frame = rack.frame()
        self.assertEqual(len(frame.tris), 5868)
        x, y, z = zip(*frame.vertices)
        self.assertAlmostEqual(max(x)-min(x),97.)
        self.assertAlmostEqual(max(y)-min(y),rack.RACK['widthMm']/10)
        self.assertEqual((min(z),max(z)),(-6.5,153.5))
        angle = math.radians(rack.YAW)
        street = [(10800 - 10*(rack.CENTER[1]+x*math.sin(angle)+y*math.cos(angle)))
                  for x,y,_ in frame.vertices]
        self.assertAlmostEqual(min(street),3495.83043,delta=.01)
        self.assertAlmostEqual(7722-max(street),100.,delta=.01)
        self.assertAlmostEqual(rack.POSTS[0]-min(y),4.)
        self.assertAlmostEqual(max(y)-rack.POSTS[-1],4.)
        for a,b in zip(rack.POSTS,rack.POSTS[1:]):
            self.assertAlmostEqual(b-a,(rack.WIDTH-8.)/4)

    def test_each_of_four_bays_has_two_loaded_rows(self):
        stock, groups = rack.pack()
        self.assertEqual(list(map(len,groups)),[178,160,179,191,186,189])
        bays = set()
        for index,group in enumerate(groups):
            for row in group:
                bay,tier = row['bay'],row['tier']
                bays.add((bay,tier))
                x0,y0,z0 = row['position']
                sx,sy,sz = row['scale']
                c,s = math.cos(row['roll']),math.sin(row['roll'])
                self.assertGreater(x0,-71.)
                self.assertLess(x0+38.*sx,16.75 if tier else -25.85)
                for dy,dz in stock.profile(index):
                    y = y0+c*dy*sy-s*dz*sz
                    z = z0+s*dy*sy+c*dz*sz
                    self.assertGreaterEqual(y,rack.POSTS[bay]+2.)
                    self.assertLessEqual(y,rack.POSTS[bay+1]-2.)
                    self.assertGreaterEqual(z,stock.DECK-1.e-6)
                    self.assertLessEqual(z,143.)
        self.assertEqual(bays,{(i,j) for i in range(4) for j in range(2)})

    def test_door_gate_and_road_share_axis(self):
        import json
        spec = json.loads(side.SOURCE.read_bytes())
        self.assertEqual((spec['axisYmm'], spec['widthMm']), (9950, 1600))
        gate = spec['gate']
        start, end = [side._plan(gate[key]) for key in ('physicalStartMm','physicalEndMm')]
        self.assertAlmostEqual(math.dist(start,end),120.)
        self.assertAlmostEqual((start[1]+end[1])/2,85.)
        self.assertEqual(gate['clearWidthMm']-gate['leafWidthMm'],13)
        for end,y,corners in [('Start',165.,[(1283.8,224.9),(1439.32,154.9),(1899.01,155.)]),
                              ('End',5.,[(1283.8,45.),(1430.54,-25.),(1898.41,-24.9)])]:
            edge = [side._adapt('DOM_00058',(x,y,-1.5),spec) for x,y in corners]
            self.assertEqual([p[1] for p in edge],[y]*3)
            self.assertAlmostEqual(edge[0][0],1283.8)
            self.assertEqual(edge[1][:2],side._plan(spec['boundary'+end+'Mm']))
            self.assertEqual(edge[2][:2],side._plan(spec['curb']['gate'+end]))
            self.assertGreater(edge[0][2],edge[1][2])
            self.assertGreater(edge[1][2],edge[2][2])


if __name__ == '__main__':
    unittest.main()
