"""Outdoor unit clearances, GLB winding and shared finish checks."""
import math
from pathlib import Path
import struct
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parent))
try:
    import dom_climate as unit
finally:
    sys.path.pop(0)
s=unit.shell


class Condensers(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mesh,cls.groups=unit.build()

    def test_wall_clearance_and_exit(self):
        box=unit.placement(self.mesh)
        low,high=box['worldBoundsCm']
        self.assertAlmostEqual(low[0],1284.,delta=.02)
        self.assertGreater(low[1],-96.85)         # EAST-04 drip end
        self.assertGreater(90.-high[1],95.)      # EAST-03 outward sweep
        self.assertGreater(1456.-high[0],110.)   # side gate fully open
        self.assertGreater(low[2],0.)
        self.assertLess(high[2],175.)
        lo,hi=s.bounds(self.mesh.vertices)
        self.assertGreater(unit.ORIGINS[1][2]+lo[2]-unit.ORIGINS[0][2]-hi[2],2.)
        self.assertAlmostEqual(box['centerCm'][2],87.305)
        self.assertEqual(len(unit.ORIGINS),2)

    def test_fan_and_grille_are_depth_separated(self):
        def geometry(key):
            row=self.groups[key]
            return self.mesh.vertices[row['start']:row['start']+row['count']]
        rotor=geometry('blade')
        self.assertGreater(min(x for x,y,z in geometry('guard')),max(x for x,y,z in rotor)+2.)
        radius=max(math.hypot(y-unit.FAN_Y,z) for x,y,z in rotor)
        self.assertTrue(23.<radius<24.76)
        self.assertGreater(self.groups['guard']['triangles'],6000)
        self.assertIn('copper',self.groups)
        self.assertIn('fin',self.groups)

    def test_geometry_and_shading(self):
        m=self.mesh
        self.assertLess(len(m.indices)//3,18000)
        self.assertEqual(len(m.vertices),len(m.pane_data))
        self.assertEqual(len(m.vertices),len(m.uv))
        self.assertEqual(set(unit.PALETTE),set(self.groups))
        self.assertEqual(tuple(unit.PALETTE)[-2:],('zinc','copper'))
        for i in range(0,len(m.indices),3):
            ids=m.indices[i:i+3]
            a,b,c=(m.vertices[j] for j in ids)
            normal=m.normals[ids[0]]
            area=s.cross(s.sub(b,a),s.sub(c,a))
            self.assertLess(s.dot(area,normal),-1.e-5)
            self.assertEqual(len({m.pane_data[j] for j in ids}),1)
            swatch,rough=m.pane_data[ids[0]]
            color=list(unit.PALETTE.values())[int(swatch*len(unit.PALETTE))]
            self.assertEqual(rough,color[3])

    def test_reproducible_glb(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'cooling.glb'
            _,digest=unit.geo.export(path,dict(Condenser=self.mesh))
            _,repeat=unit.geo.export(path,dict(Condenser=unit.build()[0]))
            self.assertEqual(digest,repeat)
            data=path.read_bytes()
            self.assertEqual(struct.unpack_from('<4sII',data),(b'glTF',2,len(data)))
            self.assertLess(len(data),1600000)

    def test_qa_composition(self):
        q=unit.CAMERA
        eye=q['eyeCm']
        forward=s.unit(s.sub(q['targetCm'],eye))
        right=s.unit(s.cross(unit.Z,forward))
        up=s.cross(forward,right)
        tangent=math.tan(math.radians(.5*q['horizontalFovDegrees']))
        for origin in unit.ORIGINS:
            for v in self.mesh.vertices:
                p=s.sub(s.add(v,origin),eye)
                half_width=s.dot(forward,p)*tangent
                self.assertLess(abs(s.dot(right,p)),.90*half_width)
                self.assertLess(abs(s.dot(up,p)),.90*half_width*9./16.)


if __name__=='__main__':
    unittest.main()
