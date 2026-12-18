"""Geometry and optional saved-world tests for Dom's enlarged fuel store.

Run directly with Python. Set DOM_VISUAL_OUTPUT to a completed weather import
to verify the saved map and original R4 walking volume as well.
"""
from collections import Counter, defaultdict
import json
import math
import os
from pathlib import Path
import unittest

import dom_woodpile as store


def dot(a,b):
    return sum(x*y for x,y in zip(a,b))


def cross(a,b):
    return tuple(a[(i+1)%3]*b[(i+2)%3] - a[(i+2)%3]*b[(i+1)%3] for i in range(3))


def subtract(a,b):
    return tuple(x-y for x,y in zip(a,b))


def local(record,vertex):
    x,y,z = [v*k for v,k in zip(vertex,record['scale'])]
    a,b,d = record['position']
    c,s = math.cos(record['roll']),math.sin(record['roll'])
    return (a+x,b+y*c-z*s,d+z*c+y*s)


def rotate(quat,p):
    xyz = quat[:3]
    tangent = cross(xyz,p)
    second = cross(xyz,tangent)
    return tuple(v+2*(quat[3]*t+b) for v,t,b in zip(p,tangent,second))


class WoodStore(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = store.stack()
        cls.frame = store.frame()
        cls.logs = [store.billet(i) for i in range(store.VARIANTS)]

    def test_closed_winding_and_invertible_grain_coordinates(self):
        for i in range(store.VARIANTS):
            for coarse in (False,True):
                body = store.billet(i,coarse)
                self.assertEqual(len(body.vertices),len(body.colors))
                self.assertEqual(len(body.vertices),len(body.uv))
                self.assertEqual(len(body.tris),36 if coarse else 84)
                edges = Counter()
                for tri in body.tris:
                    a,b,c = (body.vertices[j] for j in tri)
                    edges.update(((a,b),(b,c),(c,a)))
                    normal = cross(subtract(b,a),subtract(c,a))
                    self.assertLess(dot(normal,subtract(a,(18.,0.,0.))),0.)
                    a,b,c = (body.uv[j] for j in tri)
                    area = (b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
                    self.assertGreater(abs(area),1.e-7)
                for (a,b),count in edges.items():
                    self.assertEqual((count,edges[b,a]),(1,1))
                self.assertEqual({round(value[3],2) for value in body.colors},{.18,.54,.85})

    def test_deterministic_dense_packing(self):
        self.assertEqual(self.rows,store.stack())
        counts = Counter((r['bay'],r['tier']) for r in self.rows)
        self.assertEqual(set(counts),{(i,k) for i in range(4) for k in range(2)})
        self.assertGreaterEqual(min(counts.values()),120)
        self.assertGreater(len(self.rows),5*215)
        self.assertEqual({r['index'] for r in self.rows},set(range(store.VARIANTS)))
        self.assertLess(len(self.frame.tris)+84*len(self.rows),100000)

    def test_all_logs_supported_and_disjoint(self):
        # The full depth of each billet overlaps every other one in its tier.
        # Check vertical support and clearance at every section breakpoint.
        previous = defaultdict(list)
        for r in self.rows:
            bay,tier = r['bay'],r['tier']
            section = [local(r,(0.,y,z))[1:] for y,z in store.profile(r['index'])]
            low = min(y for y,_ in section)
            high = max(y for y,_ in section)
            self.assertGreater(low,store.POSTS[bay]+1.85)
            self.assertLess(high,store.POSTS[bay+1]-1.85)
            self.assertLessEqual(max(z for _,z in section),(139.5,143.)[tier])
            extents = [local(r,v)[0] for v in set(self.logs[r['index']].vertices)]
            self.assertGreater(min(extents),(-72.,-25.85)[tier])
            self.assertLess(max(extents),(-25.85,17.)[tier])
            gap = min(z for _,z in section)-store.DECK
            for old_low,old_high,other in previous[bay,tier]:
                if old_low>=high or old_high<=low:
                    continue
                if max(z for _,z in other)+.001 < min(z for _,z in section):
                    continue
                for y,_ in section+other:
                    if max(low,old_low)<=y<=min(high,old_high):
                        floor = store.height_span(section,y)[0]
                        top = store.height_span(other,y)[1]
                        gap = min(gap,floor-top)
            self.assertAlmostEqual(gap,0.,places=5)
            previous[bay,tier].append((low,high,section))

    def test_native_quaternion_matches_authored_frame(self):
        for r in self.rows:
            quat = store.quaternion(r['roll'])
            self.assertAlmostEqual(dot(quat,quat),1.)
            unit = (3.4,1.8,-1.7)
            world_delta = rotate(quat,[v*k for v,k in zip(unit,r['scale'])])
            expected = subtract(store.world(*local(r,unit)),store.world(*r['position']))
            self.assertLess(math.dist(world_delta,expected),1.e-8)

    def test_new_hulls_clear_side_gate_and_house(self):
        boxes = [((-25.,-120.,-6.5),(25.,120.,153.5))]
        for _,lo,hi in store.EXTRA:
            for a,b in boxes:
                self.assertTrue(any(x>=y or v<=u for x,v,u,y in zip(lo,hi,a,b)))
            boxes.append((lo,hi))
            self.assertGreater(min(store.world(x,y,0.)[1] for x in (lo[0],hi[0]) for y in (lo[1],hi[1])),224.9+25.)
            self.assertGreater(min(store.world(x,y,0.)[0] for x in (lo[0],hi[0]) for y in (lo[1],hi[1])),1284.+185.)
        for point in self.frame.vertices:
            self.assertTrue(any(all(x-1.e-6<=k<=y+1.e-6 for k,x,y in zip(point,a,b)) for a,b in boxes))

    def test_observation_view_includes_roof_and_feet(self):
        menu = json.loads(Path(__file__).with_name('dom-weather-views.json').read_bytes())
        camera = next(v for v in menu if v['id']=='wood-store')
        def unit(p):
            return tuple(x/math.hypot(*p) for x in p)
        forward = unit(subtract(camera['targetCm'],camera['eyeCm']))
        right = unit(cross((0,0,1),forward))
        up = cross(forward,right)
        field = math.tan(math.radians(camera['horizontalFovDegrees']*.5))
        for vertex in self.frame.vertices:
            distance = subtract(store.world(*vertex),camera['eyeCm'])
            limit = dot(distance,forward)*field
            self.assertLess(abs(dot(distance,right)),limit)
            self.assertLess(abs(dot(distance,up)),limit*9/16)

    @unittest.skipUnless(os.environ.get('DOM_VISUAL_OUTPUT'),'No weather import specified')
    def test_reloaded_map(self):
        output = Path(os.environ['DOM_VISUAL_OUTPUT'])
        report = json.loads((output/'dom_woodpile-pass.json').read_bytes())
        before = json.loads((output/'visual-baseline-witness.json').read_bytes())
        after = json.loads((output/'dom2-reloaded-witness.json').read_bytes())
        self.assertEqual(len(report['retiredRenderers']),6)
        for path in report['retiredRenderers']:
            self.assertEqual(after[path]['transform'],before[path]['transform'])
            visual, = after[path]['components']
            self.assertFalse(visual['visible'])
            self.assertTrue(visual['hiddenInGame'])
            self.assertIn('NO_COLLISION',visual['collision'])
        original = report['originalBody']
        self.assertEqual(before[original],after[original])
        self.assertEqual(len(report['additionalBodies']),2)
        for body in report['additionalBodies']:
            actor = after[body['actor']]
            self.assertNotIn('BreziHiddenCollision',actor['tags'])
            c, = actor['components']
            self.assertFalse(c['visible'])
            self.assertIn('QUERY_ONLY',c['collision'])
            self.assertIn('ECR_BLOCK',c['pawnResponse'])
        self.assertEqual(report['billets'],len(self.rows))
        self.assertEqual(len(report['instances']),store.VARIANTS)
        count = 0
        for group in report['instances']:
            c, = after[group['actor']]['components']
            self.assertEqual(c['instanceCount'],group['count'])
            self.assertEqual(c['mesh'],group['mesh'])
            self.assertEqual(group['triangles'],[84,36])
            self.assertIn('NO_COLLISION',c['collision'])
            count += c['instanceCount']
        self.assertEqual(count,len(self.rows))


if __name__ == '__main__':
    unittest.main()
