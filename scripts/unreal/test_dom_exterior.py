"""Centimetre, topology and material contracts for the Dom 2 courtyard."""
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import json
import math
import os
import struct
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parent))
try:
    import dom_exterior as exterior
finally:
    sys.path.pop(0)
geo, mat = exterior.geo, exterior.mat


def swing(leaf):
    x,y,z = leaf['center']
    a,b,_ = leaf['pivot']
    angle = math.radians(leaf['angle'])
    c,s = math.cos(angle),math.sin(angle)
    return a+c*(x-a)-s*(y-b),b+s*(x-a)+c*(y-b),z


class DomExterior(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parts = geo.generate()
        cls.leaves = list(geo.moving_leaves())

    def test_outward_unit_normals_and_no_zero_area_faces(self):
        for name,part in self.parts.items():
            n = len(part.vertices)
            self.assertEqual(len(part.indices)%3,0,name)
            self.assertEqual(len(part.normals),n,name)
            self.assertEqual(len(part.uv),n,name)
            if part.pane_data:
                self.assertEqual(len(part.pane_data),n,name)
            for i in range(0,len(part.indices),3):
                face = part.indices[i:i+3]
                a,b,c = (part.vertices[j] for j in face)
                normal = part.normals[face[0]]
                self.assertAlmostEqual(geo.shell.dot(normal,normal),1.,places=6,msg=name)
                area = geo.shell.cross(geo.shell.sub(b,a),geo.shell.sub(c,a))
                # Unreal frame is left-handed before glTF basis conversion.
                self.assertLess(geo.shell.dot(area,normal),-1.e-5,name)

    def test_repeatable_binary_and_draw_budget(self):
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory)/'garden.glb'
            _,digest = geo.export(file,self.parts)
            _,repeat = geo.export(file,geo.generate())
            self.assertEqual(digest,repeat)
            raw = file.read_bytes()
            magic,version,size,chunk,kind = struct.unpack_from('<4sIII4s',raw)
            self.assertEqual((magic,version,size,kind),(b'glTF',2,len(raw),b'JSON'))
            body = json.loads(raw[20:20+chunk])
            self.assertEqual({m['name'] for m in body['meshes']},{'GH_Shell_'+k for k in self.parts})
            self.assertTrue(all(len(m['primitives'])==1 for m in body['meshes']))
            self.assertEqual(len(body['nodes']),len(self.parts))
            self.assertEqual(len(self.parts),24)
            self.assertLess(sum(len(p.indices)//3 for p in self.parts.values()),35000)
            self.assertLess(len(raw),4*1024**2)
            self.assertEqual(set(exterior.FINISH.values()),set(mat.FINISHES))
            self.assertEqual(set(self.parts)-set(exterior.FINISH),
                {'Door'+model for model in geo.SHELL_REPLACE} |
                {'Fixed'+model for model in geo.SHELL_REPLACE if model!='GlassDoor'})

    def test_three_tracks_do_not_clip_or_block_the_open_drive(self):
        leaves = self.leaves[:3]
        self.assertEqual([x['tag'] for x in leaves],['DomGateTrack0','DomGateTrack1','DomGateTrack2'])
        self.assertEqual([round(x['moveX'],5) for x in leaves],[-174.16667,-311.,-447.83333])
        width = geo.PANEL*.5
        self.assertAlmostEqual(leaves[0]['center'][0]-width,geo.gate.GATE_CLEAR_X_CM[0])
        self.assertAlmostEqual(leaves[-1]['center'][0]+width,geo.gate.RAIL_THRESHOLD_CM[2])
        for a,b in zip(leaves,leaves[1:]):
            self.assertAlmostEqual(a['center'][0]-b['center'][0]+geo.PANEL,10.)
        panel = [p for key in leaves[0]['parts'] for p in self.parts[key].vertices]
        post = [p for p in self.parts['Support'].vertices if p[0] < -1200]
        low,high = geo.shell.bounds(panel)
        for step in range(101):
            right = geo.gate.RAIL_THRESHOLD_CM[1]
            for leaf in leaves:
                x,y,z = leaf['center']
                x += step*.01*leaf['moveX']
                self.assertGreater(y+low[1],right)
                right = y+high[1]
                self.assertLess(right,min(b for _,b,_ in post))
                self.assertGreater(x+low[0],geo.gate.RAIL_THRESHOLD_CM[0])
                self.assertLessEqual(x+high[0],geo.gate.RAIL_THRESHOLD_CM[2]+.001)
                if step==100:
                    self.assertLess(x+high[0],geo.gate.GATE_CLEAR_X_CM[0])
        bed = geo.shell.bounds(self.parts['Threshold'].vertices)
        self.assertEqual((bed[0][0],bed[0][1],bed[1][0],bed[1][1]),geo.gate.RAIL_THRESHOLD_CM)
        rail_top = max(z for _,_,z in self.parts['Tracks'].vertices)
        self.assertAlmostEqual(low[2]+80.,rail_top,delta=.01)

    def test_hinges_and_body_fit(self):
        wicket,house = self.leaves[3:]
        self.assertEqual(wicket['tag'],'DomGatePedestrian')
        self.assertEqual(wicket['pivot'],(1575.5,124.4,80.))
        self.assertLess(swing(wicket)[0],wicket['pivot'][0]-58.)
        self.assertEqual(house['tag'],'DomGreenhouseDoor')
        self.assertEqual(house['angle'],geo.shell.DOOR_ANGLE)
        original = (-1326.1201748689534,-898.656064939973,50.8)
        self.assertLess(math.dist(swing(house),original),.001)
        box = geo.shell.bounds(self.parts['DoorAluminium'].vertices)
        for width,lo,hi in zip(house['size'],*box):
            self.assertAlmostEqual(hi-lo,width)
        local = geo.corner.local_point(*house['center'])
        self.assertAlmostEqual(local[2]-house['size'][2]/2.,geo.shell.FLOOR+2.2)
        self.assertLess(local[2]+house['size'][2]/2.,geo.shell.HEADER-1.6)
        self.assertAlmostEqual(local[1],geo.shell.HINGE[1])

    def test_ground_contact_and_terrace_keepout(self):
        turf = self.parts['Fescue'].vertices
        self.assertLess(min(z for _,_,z in turf),geo.corner.GROUND_Z_CM)
        for x,y,z in turf:
            self.assertLess(z,1.)
            for lo,hi,bottom,top in ((-876,-476,-230,154.5),(-476,284,-760,-230),(284,1234,-1123.5,-760)):
                self.assertFalse(lo<x<hi and bottom<y<top)
        self.assertLess(max(z for _,_,z in self.parts['TimberEdge'].vertices),0.)

    def test_material_ownership_and_water_inputs(self):
        for k,kind in [('Envelope/M_deck_126','deck'),('Pool/M_water','water'),
                       ('GardenGround/M_street_1','road'),('Neighborhood/M_secondary_clay','shingles')]:
            self.assertEqual(mat.classify(mat.PHOTO+k),kind)
        for name in ('/Engine/EngineMaterials/DefaultMaterial','Other/Pool/M_water',
                     mat.BASE+'VisualUpgrade/Dom2/Exterior/Surface/M_water_new',
                     mat.BASE+'ModelRefresh/Materials/M_MAT_0006',None):
            self.assertIsNone(mat.classify(name))
        self.assertEqual(mat.CHANNELS,('DomJets','DomRipple'))
        self.assertIn('Ripple.a',mat.SURFACE)
        self.assertIn('saturate(Jets)',mat.SURFACE)
        self.assertNotIn('SceneTexture',mat.SURFACE)

    def test_share_only_repeating_parcel_scans(self):
        class Node(dict):
            get_editor_property = dict.__getitem__
            set_editor_property = dict.__setitem__
        u = SimpleNamespace(TextureAddress=SimpleNamespace(TA_WRAP='wrap'),
            TextureMipValueMode=SimpleNamespace(TMVM_DERIVATIVE='derivative'),
            SamplerSourceMode=SimpleNamespace(SSM_WRAP_WORLD_GROUP_SETTINGS='shared'))
        scans = {f'BreziPhotorealLawn:{channel}-phase-{i}':
                 Node(texture=Node(address_x='wrap',address_y='wrap'),mip_value_mode='derivative')
                 for i in range(3) for channel in ('albedo','normal','roughness')}
        mask = Node(texture=Node(address_x='clamp',address_y='clamp'))
        graph = dict(scans,permission=mask)
        sample = graph['BreziPhotorealLawn:roughness-phase-2']['texture']
        with patch.object(mat.lookup,'role_node',lambda u,m,name,cls:m[name]):
            sample['address_y']='clamp'
            with self.assertRaises(RuntimeError):
                mat.share_parcel_samplers(u,graph)
            self.assertFalse(any('sampler_source' in n for n in graph.values()))
            sample['address_y']='wrap'
            mat.share_parcel_samplers(u,graph)
        self.assertNotIn('sampler_source',mask)
        for node in scans.values():
            self.assertEqual(node['sampler_source'],'shared')
            self.assertEqual(node['mip_value_mode'],'derivative')

    def test_blade_pigment_reuses_soil_signal_and_keeps_wear(self):
        grass = geo.module('garden-natural-grass-r2')
        tracks = geo.module('garden-wheel-layout')
        color = mat.blade_shader('007:fresh-rye-and-fescue',grass.PIGMENT)
        self.assertIn(mat.SOIL,color)
        self.assertEqual(color.count('sin('),grass.PIGMENT.count('sin('))
        self.assertIn('dot(Photo,',color)
        self.assertNotIn('Clock',color)
        cx,cy,_ = geo.corner.CENTER_CM
        bounds = f'if(any(abs(P.xy-float2({cx:.8f},{cy:.8f}))>float2(560.,560.))) return 0.;\n'
        wear = mat.blade_shader('006:foot-traffic-wear',bounds+grass.wear.code())
        self.assertTrue(wear.endswith(grass.wear.code()))
        # All edges of the greenhouse path fit within the tightened shader test.
        for u in (-137.,30.):
            for v in (-433.,-216.):
                x,y,_ = geo.corner.world_point(u,v)
                self.assertLess(abs(x+1300.),96.)
                self.assertLess(abs(y+656.),125.)
        pressure = mat.blade_shader('001:wheel-blade-pressure',tracks.track_code())
        self.assertIn('abs(abs(P.x+1086.5)-78.)>31.',pressure)
        for y in range(90,764,3):
            for x in range(-1215,-950,2):
                if tracks.track_weight(x,y)>0.:
                    self.assertLess(abs(abs(x+1086.5)-78.),31.)

    @unittest.skipUnless(os.environ.get('DOM_VISUAL_OUTPUT'),'Needs reloaded Dom 2 editor map witness')
    def test_native_reloaded_scene(self):
        root = Path(os.environ['DOM_VISUAL_OUTPUT'])
        before = json.loads((root/'visual-baseline-witness.json').read_bytes())
        after = json.loads((root/'dom2-reloaded-witness.json').read_bytes())
        report = json.loads((root/'dom_exterior-pass.json').read_bytes())
        self.assertEqual(len(report['addedActors']),33)
        self.assertEqual(set(report['changedActors']),set(report['changeReasons']))
        for key in report['changedActors']:
            self.assertNotEqual(before[key],after[key],key)
            self.assertEqual(before[key]['transform'],after[key]['transform'],key)
        for binding in report['bindings']:
            rows = after[binding['actor']]['components']
            row, = [c for c in rows if c['path']==binding['component']]
            self.assertEqual(row['materials'][binding['slot']],binding['after'])
        proxies = {item['proxy'] for item in report['mechanisms']}
        self.assertEqual(len(proxies),5)
        expected = {item['mesh']:item['material'] for item in report['geometry'].values()}
        found = set()
        for key in report['addedActors']:
            self.assertNotIn(key,before)
            actor = after[key]
            component, = actor['components']
            self.assertFalse(component['navigation'])
            if key in proxies:
                self.assertIn('QUERY_ONLY',component['collision'])
                self.assertIn('ECR_BLOCK',component['pawnResponse'])
                self.assertTrue(actor['hidden'])
                self.assertFalse(component['visible'])
            else:
                self.assertIn('NO_COLLISION',component['collision'])
                self.assertTrue(component['visible'])
                self.assertEqual(component['materials'],[expected[component['mesh']]])
                found.add(component['mesh'])
        self.assertEqual(found,set(expected))
        for item in report['mechanisms']:
            for key in [item['proxy'],*item['actors']]:
                actor = after[key]
                component, = actor['components']
                self.assertIn('MOVABLE',component['mobility'])
                self.assertIn(item['tag'],component['tags'])
                self.assertIn(item['tag'],actor['tags'])
                self.assertLess(math.dist(actor['transform'][0],item['center']),.01)


if __name__ == '__main__':
    unittest.main()
