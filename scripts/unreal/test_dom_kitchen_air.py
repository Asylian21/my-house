"""Exercise the historic and current extraction geometry without an Unreal editor."""
import json
from math import hypot
from pathlib import Path
import runpy
import unittest
from unittest.mock import patch

hardware = runpy.run_path(str(Path(__file__).with_name('dom-dhw-import.py')))['hardware']
import dom_kitchen_air as air
import dom_extract as extract
import dom_attic as attic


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
        archive = air.SOURCE.parent / 'archive/kitchen-air-r30.json'
        with patch.object(air, 'SOURCE', archive):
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


class ExtractionChecks:
    @classmethod
    def load(cls, builder):
        cls.spec = json.loads(builder.SOURCE.read_bytes())
        cls.parts = builder.build()
        cls.rows = {key: dict(verticesCm=batch.vertices, indices=[i for tri in batch.tris for i in tri])
                    for key, batch in cls.parts.items()}

    def test_native_batches(self):
        expected = {'V1Zinc','V1Cloud','V2WC','V2Bath','V2Common','V2Cloud','V2Charcoal',
                    'V1TerminalZinc','V1TerminalCharcoal','V2TerminalZinc','V2TerminalCharcoal'}
        self.assertEqual(set(self.parts),expected)
        for key,batch in self.parts.items():
            with self.subTest(key=key):
                self.assertEqual(batch.material,extract.FINISHES[key])
                self.assertFalse(batch.collision)
                self.assertTrue(batch.tris)
                self.assertEqual(len(batch.vertices),len(batch.uv))
                self.assertEqual(len(batch.vertices),len(batch.colors))
                for tri in batch.tris:
                    a,b,c = (batch.vertices[i] for i in tri)
                    self.assertGreater(hardware.length(hardware.cross(hardware.minus(b,a),hardware.minus(c,a))),1e-8)

    def check_run(self, key, a, b, diameter, stations):
        # Cut through the actual triangles away from bends and clamps.
        # Interpolate the graded centreline in UE cm independently of the builder.
        axis = 0 if a[0]!=b[0] else 1
        self.assertEqual(a[1-axis],b[1-axis])
        self.assertLess(b[2],a[2])
        for station in stations:
            with self.subTest(key=key,station=station):
                t = (station-a[axis])/(b[axis]-a[axis])
                self.assertTrue(0 < t < 1)
                z = a[2]+t*(b[2]-a[2])
                cut = list(section(self.rows[key],axis,station))
                self.assertGreaterEqual(len(cut),40)
                for point in cut:
                    radius = hypot(point[1-axis]-a[1-axis],point[2]-z)
                    self.assertAlmostEqual(radius,diameter/20,delta=.03)

    def test_two_separate_east_grilles(self):
        for key,y,z in self.grilles:
            points = self.parts[key].vertices
            for i,(lo,hi) in enumerate(((1284,1298),(y-12,y+12),(z-12,z+12))):
                self.assertAlmostEqual(min(v[i] for v in points),lo)
                self.assertAlmostEqual(max(v[i] for v in points),hi)
            levels = {round(h,3) for _,v,h in section(self.rows[key],0,1287)
                      if abs(v-y)<9 and h<z+9}
            self.assertEqual(len(levels),12)


class ExtractionR31(ExtractionChecks, unittest.TestCase):
    grilles = [('V1TerminalCharcoal',268,238.6), ('V2TerminalCharcoal',315,242.6)]

    @classmethod
    def setUpClass(cls):
        with patch.object(extract, 'SOURCE', air.SOURCE.parent/'archive/kitchen-air-r31.json'):
            cls.load(extract)

    def test_hood_to_east_wall(self):
        hood = self.spec['exhaust']
        self.assertEqual(hood['diameterMm'],150)
        start, bend, turn, end = extract.axes(hood)
        self.assertEqual(start,(979.6,-53.2,195))
        self.assertEqual(turn,(979.6,268,241.7))
        self.check_run('V1Zinc',bend,turn,150,(-21.2,0,8.8,145,241))
        self.check_run('V1Zinc',turn,end,150,(1001,1111,1231,1264,1283.9))

    def test_sanitary_branches_and_fan(self):
        wc,bath,common = [self.spec['sanitary'][key] for key in ('wc','bath','common')]
        self.assertEqual([wc['diameterMm'],bath['diameterMm'],common['diameterMm']],[100,125,160])
        wc_in, bend, turn, wc_out = extract.axes(wc)
        bath_in, elbow, bath_out = extract.axes(bath)
        junction, end = extract.axes(common)
        self.assertEqual(wc_in,(882,155,228))
        self.assertEqual(bath_in,(982,380,226))
        self.assertEqual(wc_out,bath_out)
        self.assertEqual(bath_out,junction)
        self.check_run('V2WC',bend,turn,100,(188.8,202.8,300))
        self.check_run('V2WC',turn,junction,100,(902,946))
        self.check_run('V2Bath',elbow,junction,125,(335,359,364))
        self.check_run('V2Common',junction,end,160,(1080,1160,1231,1283.9))
        centre = (common['fanCenterXmm']-15200)/10
        cut = list(section(self.rows['V2Common'],0,centre))
        z = junction[2]+(centre-junction[0])*(end[2]-junction[2])/(end[0]-junction[0])
        self.assertAlmostEqual(max(hypot(y-junction[1],h-z) for _,y,h in cut),11,delta=.03)


class AtticR32(ExtractionChecks, unittest.TestCase):
    grilles = [('V1TerminalCharcoal',318,284.5), ('V2TerminalCharcoal',460,284.5)]

    @classmethod
    def setUpClass(cls):
        cls.load(attic)

    def test_only_flush_valves_below_ceiling_outside_hood_cabinet(self):
        valves = {'V2WC': (882,155,7.5), 'V2Bath': (982,380,8.75)}
        for key,batch in self.parts.items():
            low = [(x,y,z) for x,y,z in batch.vertices if z < 260-1e-6]
            if key in ('V1Zinc','V1Cloud'):
                self.assertTrue(all(961.59 <= x <= 997.61 and -64.21 <= y <= 0 for x,y,_ in low),key)
            elif key in valves:
                x0,y0,r = valves[key]
                self.assertEqual(batch.material,'Porcelain')
                self.assertAlmostEqual(min(z for _,_,z in low),259.2)
                self.assertAlmostEqual(max(hypot(x-x0,y-y0) for x,y,_ in low),r,delta=.01)
            elif key == 'V2Charcoal':
                for x,y,z in low:
                    self.assertGreaterEqual(z,259.8)
                    self.assertTrue(any(hypot(x-a,y-b)<=r for a,b,r in valves.values()))
            else:
                self.assertFalse(low,key)

    def test_hood_diagonal_then_attic(self):
        hood = self.spec['exhaust']
        self.assertEqual(hood['diameterMm'],150)
        # A transverse cut through a 45 degree tube is an ellipse.
        for y,centre in [(-21.2,250), (8.8,280)]:
            cut = list(section(self.rows['V1Zinc'],1,y))
            self.assertGreaterEqual(len(cut),40)
            for x,_,z in cut:
                self.assertAlmostEqual(hypot(x-979.6,(z-centre)/2**.5),7.5,delta=.03)
        _,_,bend,turn,upper,lower,end = extract.axes(hood)
        self.check_run('V1Zinc',bend,turn,150,(145,241))
        self.check_run('V1Zinc',turn,upper,150,(1030,1080))
        self.check_run('V1Zinc',lower,end,150,(1231,1264))

    def test_parallel_descents_to_the_eaves(self):
        for key,y0,r in [('V1Zinc',318,7.5), ('V2Common',460,8)]:
            cut = list(section(self.rows[key],0,1145))
            self.assertGreaterEqual(len(cut),40)
            for _,y,z in cut:
                self.assertAlmostEqual(hypot(y-y0,(z-311.5)/2**.5),r,delta=.03)

    def test_sanitary_ducts_above_ceiling(self):
        wc,bath,common = [self.spec['sanitary'][key] for key in ('wc','bath','common')]
        self.assertEqual([wc['diameterMm'],bath['diameterMm'],common['diameterMm']],[100,125,160])
        wc_in,bend,turn,wc_out = extract.axes(wc)
        bath_in,elbow,bath_out = extract.axes(bath)
        junction,upper,lower,end = extract.axes(common)
        self.assertEqual(wc_in,(882,155,260))
        self.assertEqual(bath_in,(982,380,260))
        self.assertEqual(wc_out,bath_out)
        self.assertEqual(bath_out,junction)
        self.check_run('V2WC',bend,turn,100,(188.8,202.8,300))
        self.check_run('V2WC',turn,junction,100,(902,946))
        self.check_run('V2Bath',elbow,junction,125,(404,434))
        self.check_run('V2Common',junction,upper,160,(1080,))
        self.check_run('V2Common',lower,end,160,(1231,1264))
        centre = (common['fanCenterXmm']-15200)/10
        z = junction[2]+(centre-junction[0])*(upper[2]-junction[2])/(upper[0]-junction[0])
        fan = list(section(self.rows['V2Common'],0,centre))
        self.assertAlmostEqual(max(hypot(y-junction[1],h-z) for _,y,h in fan),11,delta=.03)
        for key in ('V2Common','V1TerminalCharcoal','V2TerminalCharcoal'):
            self.assertGreater(min(p[2] for p in self.parts[key].vertices),270)


if __name__ == '__main__':
    unittest.main()
