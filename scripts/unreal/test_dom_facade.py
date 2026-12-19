"""West hopper, straight hose, front controls and R9 buffer hardware in Unreal cm."""
from math import dist
from pathlib import Path
import runpy
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parent))
try:
    import dom_facade as facade
    base = runpy.run_path(str(Path(__file__).with_name('dom-dhw-import.py')))['base']
finally:
    sys.path.pop(0)


def fixture():
    # Source extents before actor transforms, rounded to the nearest millimetre.
    bounds = {
        782:(1005.1,176.1,13,1070.7,224.9,126.3),
        810:(998.1,233.5,74,1059.5,294.9,138.6),
        811:(998.6,235.2,138.1,1056.6,293.2,142.6),
        826:(973.1,19.8,8,1068.9,115.6,204.6),
        834:(1018.8,65.5,210.6,1023.2,69.9,222.6),
        835:(1058.8,85.8,138.5,1069.2,99.3,151.5),
    }
    for i,lo,hi in ((785,89,108),(787,63,79),(789,18,43)):
        bounds[i]=(1073.2,180.8,lo,1076,183,hi)
    for i,z in ((828,56.6),(829,146.6)):
        bounds[i]=(973.2,19.9,z,1068.8,115.5,z+2.8)
    for i in range(4):
        x,y = (1067.1,64.4) if i%2 else (1042.6,106.9)
        bounds[830+i]=(x,y,31.25+44*i,x+24.6,y+17.4,36.75+44*i)
    return {i:dict(boundsMm=dict(min=[x*10,-b*10,z*10],max=[a*10,-y*10,c*10]))
            for i,(x,y,z,a,b,c) in bounds.items()}


class Facade(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parts = facade.hardware_parts(base,fixture())

    def test_control_and_buffer_are_not_mirrored(self):
        panel = self.parts['Instruments'].row['verticesCm']
        self.assertAlmostEqual(sum(v[0] for v in panel[:4])/4,1205.5)
        self.assertGreater(panel[0][0],panel[1][0])
        self.assertAlmostEqual(sum(v[1] for v in panel[4:])/48,253.4,delta=.1)
        self.assertAlmostEqual(min(x for x,y,z in self.parts['Enamel'].row['verticesCm']),1111.1)

    def test_hose_is_straight_and_connector_ends_at_facade(self):
        h=base.hardware
        start,end = (1191.8,158.95,114.),(1205.5,181.8,54.)
        axis = h.minus(end,start)
        hose = [v for v in self.parts['Amber'].row['verticesCm'] if v[2]<118.]
        self.assertGreater(len(hose),2000)
        for v in hose:
            radius = h.length(h.cross(axis,h.minus(v,start)))/dist(start,end)
            self.assertTrue(3.62 < radius < 3.88)
        tube = self.parts['Connector'].row['verticesCm']
        self.assertAlmostEqual(max(v[0] for v in tube),1285.)
        self.assertAlmostEqual(sum(v[0] for v in tube[:56])/56,1205.5)
        self.assertAlmostEqual(sum(v[1] for v in tube[:56])/56,280.8)

    def test_only_three_walking_boxes_move(self):
        rows = [dict(id=key,nativeBoundsCm=dict(min=[lo,0,0],max=[hi,1,1]))
                for key,lo,hi in [('COLL_2218509183f0a718e00e',1111.1,1159.9),
                                  ('COLL_8750659d5166d0369a36',1124.5,1146.5),
                                  ('COLL_f9a4e922db0463a5268d',1168.5,1229.9)]]
        original = dict(id='unchanged')
        doc = dict(objects=rows+[original])
        self.assertEqual(len(facade.shift_proxies(doc)),3)
        self.assertEqual(original,dict(id='unchanged'))
        for row,(lo,hi) in zip(rows,[(1181.1,1229.9),(1194.5,1216.5),(1111.1,1172.5)]):
            self.assertAlmostEqual(row['nativeBoundsCm']['min'][0],lo)
            self.assertAlmostEqual(row['nativeBoundsCm']['max'][0],hi)
        with self.assertRaises(ValueError):
            facade.shift_proxies(doc)


if __name__ == '__main__':
    unittest.main()
