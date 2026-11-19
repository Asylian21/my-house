"""Geometry tests for the sewn upper panel, gusset, mattress contact and UV charts."""
from collections import Counter
from importlib import util
from pathlib import Path
import unittest
import math


spec=util.spec_from_file_location('pillows',Path(__file__).with_name('interior-textiles-pillows.py'))
pillows=util.module_from_spec(spec)
spec.loader.exec_module(pillows)


class PillowShapeTest(unittest.TestCase):
    def test_all_six_cases_have_sealed_edges_and_nonzero_uvs(self):
        for ident in pillows.IDS:
            with self.subTest(ident=ident):
                size=(48,72,16.99) if ident<1200 else (60,42,15)
                row=pillows.pillow(ident,[(0,0,0),size])
                points=row['verticesCm']
                indices=row['indices']
                # The texture seam intentionally copies geometric vertices.
                positions=[tuple(round(v,6) for v in p) for p in points]
                oriented=Counter()
                edge_uses=Counter()
                uvs=row['uvs']
                self.assertEqual(len(indices)//3,pillows.NEAR_TRIANGLES)
                for k in range(0,len(indices),3):
                    i,j,l=indices[k:k+3]
                    a,b,c=uvs[i],uvs[j],uvs[l]
                    self.assertGreater(abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])),1e-7)
                    for a,b in ((positions[i],positions[j]),(positions[j],positions[l]),(positions[l],positions[i])):
                        edge=tuple(sorted((a,b)))
                        edge_uses[edge]+=1
                        oriented[edge]+=1 if edge==(a,b) else -1
                self.assertEqual(set(edge_uses.values()),{2})
                self.assertEqual(set(oriented.values()),{0})
                for axis,extent in enumerate(size):
                    self.assertAlmostEqual(min(p[axis] for p in points),0)
                    self.assertAlmostEqual(max(p[axis] for p in points),extent)
                contact=[p for p in positions if p[2]<.5]
                self.assertGreater(len(set(contact)),140)
                for axis in (0,1):
                    width=max(p[axis] for p in contact)-min(p[axis] for p in contact)
                    self.assertGreater(width,.56*size[axis])

    def test_case_shapes_vary_independently_at_the_same_size(self):
        shapes=[pillows.pillow(ident,[(0,0,0),(60,42,15)])['verticesCm'] for ident in pillows.IDS]
        # Compare top-panel stations, excluding the perimeter and the underside.
        stations=[j*(pillows.U+1)+i for i in range(4,pillows.U,3) for j in range(4,pillows.V,3)]
        for i,shape in enumerate(shapes):
            for other in shapes[:i]:
                deltas=[abs(shape[j][2]-other[j][2]) for j in stations]
                self.assertGreater(sum(deltas)/len(deltas),.28)
                self.assertGreater(max(deltas),1.0)


    def test_master_camera_rear_gathers_have_soft_silhouettes(self):
        # Project onto the same 3840x2160, 62-degree camera used in Shipping QA.
        def unit(v):
            length=math.sqrt(sum(n*n for n in v))
            return [n/length for n in v]
        def dot(a,b):
            return sum(v*w for v,w in zip(a,b))
        eye=(-220,199,143)
        f=unit((-150,-44,-79))
        r=unit((-f[1],f[0],0))
        up=(-f[2]*r[1],f[2]*r[0],f[0]*r[1]-f[1]*r[0])
        focal=1920/math.tan(math.radians(31))
        bounds=[(-394.69925,164.02205,53.50000),(-346.70078,235.97797,70.49101)]
        case=pillows.pillow(1185,bounds)
        points=[]
        for pos in case['verticesCm']:
            delta=[a-b for a,b in zip(pos,eye)]
            scale=focal/dot(delta,f)
            points.append((1920+scale*dot(delta,r),1080-scale*dot(delta,up)))
        # Each exterior silhouette station is the uppermost projected edge.
        top={x:2160. for x in range(985,1635)}
        ix=case['indices']
        for i in range(0,len(ix),3):
            a,b,c=ix[i:i+3]
            for q,w in [(a,b),(b,c),(c,a)]:
                (x0,y0),(x1,y1)=sorted([points[q],points[w]])
                if x1<=x0:continue
                for x in range(max(985,math.ceil(x0)),min(1634,math.floor(x1))+1):
                    y=y0+(y1-y0)*(x-x0)/(x1-x0)
                    top[x]=min(top[x],y)
        turn=max(abs(top[x-12]-2*top[x]+top[x+12]) for x in range(997,1623))
        self.assertLess(turn,5.)
        self.assertLessEqual(math.ceil(pillows.NEAR_TRIANGLES*pillows.LODS[1][0]),2192)
        self.assertLessEqual(math.ceil(pillows.NEAR_TRIANGLES*pillows.LODS[2][0]),714)


if __name__=='__main__':
    unittest.main()
