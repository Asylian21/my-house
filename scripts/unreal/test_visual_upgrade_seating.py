"""Actual retained RU cushion topology, physical shape and donor selection proof."""
import copy
import importlib.util
import json
import math
from pathlib import Path
import re
import unittest

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
def load(name):
    spec=importlib.util.spec_from_file_location(name.replace('-','_'),HERE/name)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module
S=load('visual-upgrade-seating.py')
U=load('realism-upholstery-geometry.py')

def box(points):return [[min(p[i] for p in points) for i in range(3)],[max(p[i] for p in points) for i in range(3)]]
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def normal(points,face):
    a,b,c=[points[i] for i in face]
    return cross([b[i]-a[i] for i in range(3)],[c[i]-a[i] for i in range(3)])
def magnitude(p):return math.sqrt(sum(v*v for v in p))

class SeatingPolicy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture=ROOT/'output/unreal/visual-upgrade-20261008-r4'
        cls.scene=json.loads((fixture/'geometry/scene.json').read_text())
        cls.audit=json.loads((fixture/'visual-native-audit.json').read_text())
        cls.records=S.selected_scene(cls.scene)
        raw=U.read_obj(ROOT/'output/unreal/realism-20260926-r5/geometry/dom-mm.obj',S.IDS)
        cls.raw=raw
        meshes,_=U.build_geometry(cls.scene,{key:raw[key] for key in U.IDS})
        cls.native={}
        for mesh in meshes:
            identity=mesh.id[3:]
            cls.native[identity]=([[x/10,-y/10,z/10] for x,y,z in mesh.vertices],mesh.faces)
        for identity in ('DOM_01450','DOM_01451'):
            cls.native[identity]=([[x/10,-y/10,z/10] for x,y,z in raw[identity]['vertices']],raw[identity]['faces'])

    def test_exact_native_r4_visible_twenty_ru_and_two_arm_donors(self):
        live={}
        for row in self.audit['meshes']:
            identities=set(re.findall(r'DOM_\d{5}',row['label']+' '+row['mesh']))
            if len(identities)!=1:continue
            identity=next(iter(identities))
            if identity in S.IDS and row['visible'] and row['renderInMainPass']:
                self.assertNotIn(identity,live);live[identity]=row
        self.assertEqual(set(live),set(S.IDS))
        self.assertEqual(len(live),22)
        self.assertEqual(sum(row['mesh'].startswith('/Game/Brezi/Realism/Furniture/') for row in live.values()),20)
        for identity,row in live.items():
            self.assertEqual(row['mesh'],S.donor_path(identity))
            points,_=self.native[identity];actual=box(points)
            for a,b in zip(actual,[row['localBounds']['min'],row['localBounds']['max']]):
                for x,y in zip(a,b):self.assertAlmostEqual(x,y,places=3)
        self.assertNotIn('DOM_01442',S.IDS)
        self.assertNotIn('DOM_01439',S.IDS)

    def test_semantics_reject_swapped_material_or_unrelated_cushion(self):
        self.assertEqual(len(S.selected_scene(self.scene)),22)
        for key,value in (('name','random armchair'),('materialNames',['real-oak-wood']),('enabled',False)):
            wrong=copy.deepcopy(self.scene);row=next(r for r in wrong['objects'] if r['id']=='DOM_01443');row[key]=value
            with self.assertRaisesRegex(RuntimeError,'semantic contract'):S.selected_scene(wrong)

    def test_source_frames_recover_donor_oriented_dimensions(self):
        for identity,record in self.records.items():
            number=int(identity[4:]);points=[[x/10,-y/10,z/10] for x,y,z in self.raw[identity]['vertices']]
            axes=S.axes_for(number)
            for a in axes:self.assertAlmostEqual(sum(x*x for x in a),1.)
            for i in range(3):
                for j in range(i):self.assertAlmostEqual(sum(a*b for a,b in zip(axes[i],axes[j])),0.)
            projected=[[sum(x*a for x,a in zip(p,axis)) for axis in axes] for p in points]
            extent=[max(p[i] for p in projected)-min(p[i] for p in projected) for i in range(3)]
            if number in S.SOFA_BACKS:self.assertAlmostEqual(extent[2],21.5,places=4)
            if number==1452:self.assertAlmostEqual(extent[2],18.,places=4)
            if number in S.CHAIR_BACKS:self.assertAlmostEqual(extent[2],4.4,places=4)
            if number in S.CHAIR_SEATS:self.assertAlmostEqual(extent[2],8.2,places=4)

    def test_all_actual_dense_ru_shapes_are_substantial_and_under_25mm(self):
        self.deltas={}
        for identity,(points,faces) in self.native.items():
            envelope=box(points);shaped,delta=S.shaped_points(points,envelope,identity)
            with self.subTest(identity=identity):
                self.assertEqual(len(points),len(shaped))
                self.assertGreater(delta['changedVertices'],100)
                self.assertGreater(delta['maxDisplacementMm'],1.)
                self.assertLessEqual(delta['maxDisplacementMm'],25.00001)
                self.assertTrue(all(all(a-.0001<=v<=b+.0001 for v,a,b in zip(p,*envelope)) for p in shaped))
                for a,b in zip(box(shaped),envelope):
                    self.assertTrue(all(abs(x-y)<=2.50001 for x,y in zip(a,b)))
                self.assertTrue(delta['sourceUVsRetained'])
                self.assertTrue(delta['worldNormalMaterial'])
                self.deltas[identity]=delta

    def test_existing_sewn_welt_faces_keep_nonzero_normals_and_winding(self):
        for identity,(points,faces) in self.native.items():
            shaped,_=S.shaped_points(points,box(points),identity)
            zero_before=zero_after=flips=0;minimum_ratio=1.
            for face in faces:
                before=normal(points,face);after=normal(shaped,face);a=magnitude(before);b=magnitude(after)
                if a<1e-8:zero_before+=1
                if b<1e-8:zero_after+=1
                if a>1e-8 and b>1e-8:
                    minimum_ratio=min(minimum_ratio,b/a)
                    if sum(x*y for x,y in zip(before,after))<0:flips+=1
            with self.subTest(identity=identity):
                self.assertEqual(zero_after,zero_before)
                self.assertEqual(flips,0)
                self.assertGreater(minimum_ratio,.02)

    def test_cloth_has_derivative_filter_world_normals_and_unique_node_ownership(self):
        self.assertIn('fwidth(q)*fwidth(q)',S.WEAVE_CODE)
        self.assertIn('normalize(GeometricNormal)',S.WEAVE_NORMAL)
        self.assertNotIn('Time',S.WEAVE_CODE)
        self.assertNotIn('noise',S.WEAVE_CODE)
        source=(HERE/'visual-upgrade-seating.py').read_text()
        self.assertNotIn('get_component_rotation',source)
        self.assertNotIn('set_mesh_per_vertex_tangents',source)
        self.assertIn("'tangent_space_normal'",source)
        self.assertIn('sourceNodesUnchanged',source)
        self.assertNotIn('/Patio/',source)

if __name__=='__main__':unittest.main()
