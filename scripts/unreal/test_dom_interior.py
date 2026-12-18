"""Offline geometry, palette, render-cost and support checks for Dom 2."""
import hashlib
from importlib import util
import math
from pathlib import Path
import struct
from tempfile import TemporaryDirectory
import unittest


spec = util.spec_from_file_location('dom_interior', Path(__file__).with_name('dom_interior.py'))
interior = util.module_from_spec(spec)
spec.loader.exec_module(interior)
geo = interior.geo


class DomInterior(unittest.TestCase):
    def test_true_size_and_seating_contact(self):
        groups = geo.at_home()
        contacts = dict(KitchenHob=90,Island=90,Counter=90,Living=36.25,Dining=76,
                        Washstand=90,Bathroom=82,Powder=117.5,Office=75,Utility=55.8,
                        Bedroom=57,Bedside=57,StudioNorth=54,StudioSouth=54,Workshop=203)
        self.assertEqual(set(groups),set(contacts)|{'Entry','BathLinen'})
        for name,height in contacts.items():
            vertices = groups[name].row['verticesCm']
            self.assertAlmostEqual(min(z for _,_,z in vertices),height,msg=name)
        self.assertLess(max(y for x,y,z in groups['Powder'].row['verticesCm']),187.8)
        self.assertGreater(min(x for x,y,z in groups['Entry'].row['verticesCm']),566.6)
        for x,y,z in groups['KitchenHob'].row['verticesCm']:
            self.assertFalse(939.6<=x<=1019.6)
        for x,y,z in groups['Island'].row['verticesCm']:
            self.assertFalse(888<=x<=950 and -260<=y<=-218)
        for x,y,z in groups['Office'].row['verticesCm']:
            self.assertTrue(834<x<914.2 and 569.6<y<709.6)
        g = geo.Group('Throw')
        with self.assertRaises(RuntimeError):
            geo.throw(g,lambda x,y: None)
        geo.throw(g,lambda x,y: 42+math.sin(x/4))
        for x,y,z in g.row['verticesCm']:
            if y>=-496:
                self.assertGreater(z,42+math.sin(x/4))

    def test_topology_and_swatch_isolation(self):
        groups = geo.at_home()
        groups['Hall'] = geo.Group('Hall')
        geo.landscape(groups['Hall'],430,0)
        groups['Throw'] = geo.Group('Throw')
        geo.throw(groups['Throw'],lambda x,y: 42+math.sin(x/4))
        minus = geo.hardware.minus
        for key,g in groups.items():
            indices,verts,uv = (g.row[k] for k in ('indices','verticesCm','uvs'))
            self.assertEqual(len(indices)%3,0)
            self.assertEqual(len(verts),len(uv))
            for i in range(0,len(indices),3):
                face = indices[i:i+3]
                a,b,c = (verts[n] for n in face)
                self.assertGreater(geo.hardware.length(geo.cross(minus(b,a),minus(c,a))),1.e-6,key)
                swatches = {(int(8*uv[j][0]),int(8*uv[j][1])) for j in face}
                self.assertEqual(len(swatches),1,key)
                x,y = next(iter(swatches))
                self.assertTrue(0<=x<8 and 0<=y and y*8+x<len(geo.PALETTE))

    def test_single_section_mesh_budget(self):
        with TemporaryDirectory() as d:
            path,stats = geo.create_glb(Path(d),lambda x,y:43.)
            self.assertEqual(len(stats),19)
            self.assertLess(sum(m['triangles'] for m in stats.values()),80000)
            self.assertEqual(struct.unpack_from('<III',path.read_bytes()),(0x46546c67,2,path.stat().st_size))
            self.assertLess(path.stat().st_size,4*1024**2)
            self.assertTrue(all(m['bounds'][0][2]>0 for m in stats.values()))

    def test_maps_repeat_and_preserve_linear_slopes(self):
        with TemporaryDirectory() as d:
            paths = interior.make_maps(Path(d))
            before = {k:hashlib.sha256(v.read_bytes()).digest() for k,v in paths.items()}
            self.assertEqual(len(set(before.values())),4)
            self.assertEqual(before,{k:hashlib.sha256(v.read_bytes()).digest() for k,v in interior.make_maps(Path(d)).items()})
            for k,v in paths.items():
                self.assertEqual(struct.unpack_from('>IIBB',v.read_bytes(),16),(256,256,8,6))
                if k=='Palette':
                    continue
                rgba = interior.surface(k,64)
                for offset in range(2):
                    channel = rgba[offset::4]
                    self.assertLess(abs(sum(channel)/len(channel)-127.5),1.)
                    self.assertGreater(max(channel)-min(channel),80)

    def test_no_exterior_or_fixture_rebind(self):
        self.assertIsNone(interior.family('VU_Patio_DOM_02018','M_Woven_ec344956ce823f5c'))
        self.assertIsNone(interior.family('DOM_00729','M_MAT_0051'))
        self.assertIsNone(interior.family('DOM_00185','M_quiet_mineral_plaster_123'))
        self.assertIsNone(interior.family('Dom2 | Exterior','M_context_village_wall'))
        self.assertEqual(interior.family('VU_Seating_DOM_01443','M_Woven_0962b7d62e90e51c'),'Twill')
        self.assertEqual(interior.family('PH_DOM_00740','M_honed_stone_5a3a116016b8'),'Mineral')


if __name__ == '__main__':
    unittest.main()
