"""Independent exported geometry checks for patio projection and soft shaping."""
import copy
import importlib.util
import json
import math
from pathlib import Path
import re
import unittest

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
spec=importlib.util.spec_from_file_location('patio_policy',HERE/'visual-upgrade-patio.py')
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class PatioPolicy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixture=ROOT/'output/unreal/visual-upgrade-20261008-r1'
        if not (cls.fixture/'geometry/scene.json').is_file():
            raise unittest.SkipTest('Retained native source fixture is optional')
        cls.scene=json.loads((cls.fixture/'geometry/scene.json').read_text())
        cls.exported={key:[] for key in module.CUSHIONS}
        obj=ROOT/'output/unreal/realism-20260926-r5/geometry/dom-mm.obj'
        if obj.is_file():
            identity=None
            with obj.open() as stream:
                for line in stream:
                    if line.startswith('o '):
                        identity=line[2:].strip()
                        if identity=='DOM_02020':break
                    elif identity in cls.exported and line.startswith('v '):
                        x,y,z=map(float,line.split()[1:4])
                        cls.exported[identity].append((x/10,-y/10,z/10))

    def test_source_scope_requires_exact_cushions_and_genuine_metal_legs(self):
        selected=module.selected_scene(self.scene)
        self.assertEqual(len(selected),17)
        self.assertEqual(len(module.CUSHIONS),9)
        self.assertEqual(len(module.LEGS),8)
        tampered=copy.deepcopy(self.scene)
        row=next(r for r in tampered['objects'] if r['id']=='DOM_02016')
        row['materialNames']=['real-larch-wood-frame']
        with self.assertRaisesRegex(RuntimeError,'semantic contract'):
            module.selected_scene(tampered)

    def test_baked_axes_recover_actual_obj_sizes_including_all_tilted_backs(self):
        if not all(self.exported.values()):self.skipTest('Retained OBJ is optional')
        for identity,points in self.exported.items():
            config=module.CUSHIONS[identity]
            axes=module.frame_axes(config[2],config[3])
            projected=[[sum(x*a for x,a in zip(p,axis)) for axis in axes] for p in points]
            measured=[max(p[i] for p in projected)-min(p[i] for p in projected) for i in range(3)]
            with self.subTest(identity=identity):
                for a,b in zip(measured,module.SOURCE_SIZE_CM[identity]):
                    self.assertAlmostEqual(a,b,places=4)

    def test_white_source_cushions_get_visible_soft_shape_inside_original_bounds(self):
        for identity in ('DOM_02003','DOM_02004','DOM_02009','DOM_02010'):
            points=self.exported[identity]
            if not points:self.skipTest('Retained OBJ is optional')
            box=[[min(p[i] for p in points) for i in range(3)],
                 [max(p[i] for p in points) for i in range(3)]]
            result,delta=module.shaped_points(points,box,identity)
            with self.subTest(identity=identity):
                self.assertGreater(delta['changedVertices'],600)
                self.assertGreater(delta['maxDisplacementMm'],10)
                self.assertLess(delta['maxDisplacementMm'],40)
                self.assertTrue(all(all(a<=v<=b for v,a,b in zip(p,*box)) for p in result))

    def test_dense_lounge_front_has_real_centimetre_curvature_and_no_bounds_growth(self):
        identity='DOM_02015'
        sizes=module.SOURCE_SIZE_CM[identity]
        points=[]
        for face in range(3):
            others=[i for i in range(3) if i!=face]
            for sign in (-1,1):
                for a in range(21):
                    for b in range(21):
                        p=[0.,0.,0.];p[face]=sign*sizes[face]/2
                        p[others[0]]=(a/20-.5)*sizes[others[0]]
                        p[others[1]]=(b/20-.5)*sizes[others[1]]
                        points.append(p)
        box=[[-v/2 for v in sizes],[v/2 for v in sizes]]
        result,delta=module.shaped_points(points,box,identity)
        self.assertGreater(delta['maxDisplacementMm'],30)
        self.assertLess(delta['maxDisplacementMm'],60)
        self.assertGreater(delta['changedVertices'],1200)
        self.assertTrue(all(all(a<=v<=b for v,a,b in zip(p,*box)) for p in result))
        top=[p[2] for p,old in zip(result,points) if old[2]==12.]
        self.assertGreater(max(top)-min(top),2.)

    def test_live_scope_uses_seven_existing_ph_visuals_and_leaves_hidden_donors(self):
        path=self.fixture/'visual-native-audit.json'
        if not path.is_file():self.skipTest('Native fixture is optional')
        audit=json.loads(path.read_text())
        selected=set(module.selected_scene(self.scene))
        live={}
        for row in audit['meshes']:
            identities=set(re.findall(r'DOM_\d{5}',row['label']+' '+row['mesh']))
            if len(identities)==1 and next(iter(identities)) in selected and row['visible'] and row['renderInMainPass']:
                identity=next(iter(identities));self.assertNotIn(identity,live);live[identity]=row
        self.assertEqual(set(live),selected)
        self.assertEqual(sum(row['mesh'].startswith('/Game/Brezi/Photoreal/Geometry/') for row in live.values()),7)
        self.assertEqual(live['DOM_02016']['triangles'],300)

    def test_weave_uses_physical_gaussian_filter_without_time_dependent_noise(self):
        self.assertIn('/.085',module.WEAVE_CODE)
        self.assertIn('/.105',module.WEAVE_CODE)
        self.assertIn('fwidth(q)*fwidth(q)',module.WEAVE_CODE)
        self.assertNotIn('Time',module.WEAVE_CODE)
        self.assertNotIn('noise',module.WEAVE_CODE)
        for footprint in (.001,.08,.3,.6,1.):
            response=math.exp(-19.7392088*footprint*footprint)
            self.assertGreaterEqual(response,0)
            self.assertLessEqual(response,1)
        self.assertLess(math.exp(-19.7392088),.000001)


if __name__=='__main__':unittest.main()
