"""Verify the placed Babylon meshes and the GLB consumed by the Unreal importer."""
import json
from math import cos, radians, sin
from pathlib import Path
import runpy
import struct
import subprocess
from tempfile import TemporaryDirectory
import unittest

HERE = Path(__file__).resolve().parent
h = runpy.run_path(str(HERE/'dom-dhw-import.py'))['hardware']
import dom_reading_corner as reading


class ReadingCorner(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with TemporaryDirectory() as work:
            path = Path(work)/'reading-corner.json'
            subprocess.run(['node',str(HERE/'dom-reading-export.mjs'),str(path)],check=True)
            cls.export = json.loads(path.read_bytes())
            cls.parts = reading.build(h,path)
            glb,cls.meta = h.export_hardware(work,cls.parts)
            cls.glb = glb.read_bytes()

    def test_both_pieces_fit_their_walk_blockers(self):
        self.assertEqual(reading.CHAIR_BOUNDS,dict(centerCm=(1156.,515.,54.),sizeCm=(90.,88.,108.),yawDegrees=-12))
        self.assertEqual(reading.FOOTSTOOL_BOUNDS,dict(centerCm=(1071.,533.1,20.5),sizeCm=(44.,54.,41.),yawDegrees=-12))
        for owner,box in (('OFFICE-CHAIR',reading.CHAIR_BOUNDS),('OFFICE-FOOTSTOOL',reading.FOOTSTOOL_BOUNDS)):
            pieces = [m for m in self.export['meshes'] if m['name'].startswith(owner+' · ')]
            self.assertEqual(sum(m['material'].endswith(' · drevo') for m in pieces),4)
            x,y,_ = box['centerCm']
            depth,width,height = box['sizeCm']
            t = radians(-box['yawDegrees'])
            points = [((a-x)*cos(t)-(b-y)*sin(t),(a-x)*sin(t)+(b-y)*cos(t),z)
                      for m in pieces for a,b,z in m['verticesCm']]
            for axis,(lo,hi) in enumerate(((-depth/2,depth/2),(-width/2,width/2),(0.,height))):
                self.assertAlmostEqual(min(v[axis] for v in points),lo,delta=.2)
                self.assertAlmostEqual(max(v[axis] for v in points),hi,delta=.2)
            seat, = [m for m in pieces if m['name']==owner+' · sedák']
            self.assertAlmostEqual(max(z for a,b,z in seat['verticesCm']),45 if owner=='OFFICE-CHAIR' else 41,delta=.01)

    def test_export_preserves_every_vertex_and_uv(self):
        self.assertEqual(set(self.parts),{'WingCloth','WingTrim','WingOak','WingStitch'})
        for key,p in self.parts.items():
            group = [m for m in self.export['meshes'] if reading.FINISHES[m['material']]==key]
            for field in ('verticesCm','uvs'):
                self.assertEqual([v for m in group for v in m[field]],p.row[field])
            self.assertEqual(sum(len(m['indices']) for m in group),3*self.meta[key]['triangles'])

    def test_glb_world_positions_and_winding(self):
        magic,version,length,size,kind = struct.unpack_from('<4sIII4s',self.glb)
        self.assertEqual((magic,version,length,kind),(b'glTF',2,len(self.glb),b'JSON'))
        doc = json.loads(self.glb[20:20+size])
        def vectors(index):
            acc = doc['accessors'][index]
            view = doc['bufferViews'][acc['bufferView']]
            first = 28+size+view['byteOffset']
            return list(struct.iter_unpack('<fff',self.glb[first:first+view['byteLength']]))
        for key,part in self.parts.items():
            mesh, = [m for m in doc['meshes'] if m['name']==self.meta[key]['id']]
            fields = mesh['primitives'][0]['attributes']
            positions = vectors(fields['POSITION'])
            normals = vectors(fields['NORMAL'])
            self.assertEqual(len(positions),len(part.row['verticesCm']))
            for got,(x,y,z) in zip(positions,part.row['verticesCm']):
                self.assertLess(h.length(h.minus(got,(x/100,z/100,y/100))),.000002)
            self.assertTrue(all(.999<h.length(n)<1.001 for n in normals))
            # The upward-facing seat and stool crowns must remain outward in GLB.
            if key=='WingCloth':
                for limit in (11.,12.5):
                    i = max((i for i,p in enumerate(positions) if p[0]<limit),key=lambda j:positions[j][1])
                    self.assertGreater(normals[i][1],.9)


if __name__ == '__main__':
    unittest.main()
