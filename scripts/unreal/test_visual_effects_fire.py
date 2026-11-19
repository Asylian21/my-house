"""Bounded C/B/B geometry and continuous atlas clock checks without Unreal."""
import copy
import importlib.util
import json
import math
from pathlib import Path
import tempfile
import unittest

SPEC=importlib.util.spec_from_file_location('effects_fire_tested',Path(__file__).with_name('visual-effects-fire.py'))
F=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(F)


class FireTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scene_path=F.ROOT/'output/unreal/visual-upgrade-20261008-r8/geometry/scene.json'
        cls.scene=json.loads(cls.scene_path.read_text())
        cls.records={r['id']:r for r in cls.scene['objects']}
        cls.triangles=F.G.obj_geometry(F.OBJ_SOURCE,set(F.S.GUARDS))
        b=cls.records['DOM_00553']['boundsMm']
        cls.center=[(b['min'][i]+b['max'][i])/2 for i in (0,1)]
        cls.local={identity:[tuple(F.S.rotate((p[0]-cls.center[0],p[1]-cls.center[1],p[2]),-F.S.FACING) for p in tri)
                            for tri in tris] for identity,tris in cls.triangles.items()}
        cls.meshes,cls.transforms,cls.bounds=F.S.geometry(cls.local)

    def test_historical_obj_is_exact_current_geometry_source(self):
        self.assertEqual(F.sha(F.OBJ_SOURCE),self.scene['objSha256'])
        self.assertEqual(self.scene['activeDesign'],{'variant':'C','heatingLayout':'B','livingLayout':'B'})
        for identity in F.S.GUARDS:
            self.assertEqual(len(self.triangles[identity]),self.records[identity]['triangles'])
        self.assertEqual(self.scene['house']['placement']['streetSetbackMm'],3000)
        self.assertEqual(self.scene['house']['placement']['eastSetbackMm'],3000)

    def test_hollow_shell_retains_external_design_and_fire_stays_inside_glass(self):
        self.assertEqual({m.role for m in self.meshes},{'shell','chamber','logs','flames','embers'})
        self.assertEqual(sum(len(m.indices)//3 for m in self.meshes),2010)
        self.assertLessEqual(self.bounds['RFIRE_SHELL']['maximumRadiusMm'],255.011)
        self.assertEqual(self.bounds['RFIRE_SHELL']['minElevationMm'],30)
        self.assertEqual(self.bounds['RFIRE_SHELL']['maxElevationMm'],1550)
        self.assertEqual(self.bounds['RFIRE_FLAMES']['triangles'],12)
        self.assertGreater(self.bounds['RFIRE_FLAMES']['maximumRadiusMm'],120)
        for mesh in self.meshes:
            if mesh.role in ('flames','logs','embers'):
                self.assertTrue(all(440<=p[2]<=1020 and math.hypot(*p[:2])<245 for p in mesh.positions))
                self.assertTrue(all(p[0]<math.sqrt(264**2-p[1]**2)-19 for p in mesh.positions))

    def test_two_phase_atlas_crossfade_has_no_unweighted_loop_frame(self):
        for card in range(3):
            for i in range(3001):
                phases=F.frame_state(i/1000,card)
                self.assertAlmostEqual(sum(p['weight'] for p in phases),1,places=12)
                self.assertTrue(all(0<=p['low']<=p['high']<=35 and 0<=p['fraction']<1 for p in phases))
        for bad in (float('nan'),float('inf'),-float('inf')):
            with self.assertRaises(RuntimeError):F.frame_state(bad)
        for bad in (-1,3,1.2):
            with self.assertRaises(RuntimeError):F.frame_state(0,bad)

    def test_clock_wrap_contributes_zero_to_discontinuous_atlas_endpoint(self):
        cycle=1/F.RECIPE['cycleHz']
        for card in range(3):
            boundary=(1-card*F.RECIPE['cardPhaseStep'])/F.RECIPE['cycleHz']
            before=F.frame_state(boundary-1e-7,card)
            after=F.frame_state(boundary+1e-7,card)
            self.assertLess(before[0]['weight'],1e-12)
            self.assertLess(after[0]['weight'],1e-12)
            self.assertAlmostEqual(before[1]['fraction'],after[1]['fraction'],places=5)
        self.assertGreater(cycle,2)

    def test_world_bridge_glb_roundtrip_retains_current_stove_position(self):
        meshes=copy.deepcopy(self.meshes)
        for mesh in meshes:
            mesh.positions=[F.S.rotate(p,F.S.FACING) for p in mesh.positions]
            mesh.normals=[F.S.rotate(p,F.S.FACING) for p in mesh.normals]
        with tempfile.TemporaryDirectory(prefix='dom-r9-fire-test-') as directory:
            path=Path(directory)/'fire.glb';rows=F.G.write_glb(meshes,self.center,path)
            positions=F.G.read_glb_positions(path,self.center)
            error=max(abs(a-b) for m in meshes for p,q in zip(m.positions,positions[m.name]) for a,b in zip(p,q))
            self.assertLess(error,.002)
            self.assertEqual({r['id'] for r in rows},{m.name for m in meshes})
            self.assertTrue(all(r['nativeBoundsCm']['min'][0]>600 and r['nativeBoundsCm']['max'][1]<-700 for r in rows))

    def test_emission_and_asset_scope_are_bounded(self):
        self.assertGreaterEqual(F.RECIPE['emissionStrength'],75)
        self.assertLessEqual(F.RECIPE['emissionStrength'],85)
        self.assertLessEqual(F.RECIPE['emberStrength'],6)
        self.assertLessEqual(F.RECIPE['logCrackStrength'],1.5)
        self.assertFalse(F.RECIPE['worldPositionOffset'])
        self.assertFalse(F.RECIPE['newLights'])
        self.assertFalse(F.RECIPE['volumetricSimulation'])
        for name,row in F.TEXTURES.items():
            self.assertEqual(F.sha(F.TEXTURE_SOURCE/(name+'.uasset')),row['sha256'])
        self.assertEqual(F.PREFIX,'/Game/Brezi/VisualUpgrade/EffectsR9/Fire')

    def test_radiometry_revision_changes_only_gain_from_actual_r11_native_graphs(self):
        report=json.loads((F.ROOT/'output/unreal/visual-effects-20261008-r11/visual-import-report.json').read_text())
        baseline=next(p for p in report['passes'] if p['owner']==F.OWNER)
        changes={k for k in F.RECIPE if F.RECIPE[k]!=baseline['recipe'].get(k)}
        self.assertEqual(changes,{'revision','emissionStrength','emberStrength','logCrackStrength','exposureCompensation'})
        self.assertEqual(F.RECIPE['emissionStrength']/baseline['recipe']['emissionStrength'],2)
        self.assertEqual(F.RECIPE['emberStrength']/baseline['recipe']['emberStrength'],2)
        self.assertAlmostEqual(F.RECIPE['logCrackStrength']/baseline['recipe']['logCrackStrength'],5/3)
        graphs={m['role']:m['graph'] for m in baseline['materials']}
        def code(role,description):
            nodes=[n for n in graphs[role]['nodes'] if n['role'].endswith(':'+description)]
            self.assertEqual(len(nodes),1)
            return nodes[0]['values']['code']
        self.assertEqual(F.DENSITY_CODE,code('flames','loop-continuous-attached-fire-density'))
        self.assertEqual(F.CHAR_CODE,code('logs','filtered-irregular-char-fractures'))
        self.assertEqual(F.EMISSION_CODE,code('flames','warm-density-premultiplied-emission').replace('*42.','*84.'))
        self.assertEqual(F.LOG_CRACK_CODE,code('logs','restrained-glowing-log-cracks').replace('*.75;','*1.25;'))
        self.assertEqual(F.EMBER_CODE,code('embers','living-coal-temperature').replace('*2.4;','*4.8;'))

    def test_exposure_gain_is_bounded_preserves_night_and_compensates_day(self):
        self.assertEqual(F.exposure_gain(.0087753),1.)
        self.assertEqual(F.exposure_gain(.008),1.)
        self.assertAlmostEqual(F.exposure_gain(.0009682),8.262755629,places=8)
        self.assertEqual(F.exposure_gain(1.e-20),12.)
        for value in (0.,-1.,float('nan'),float('inf'),-float('inf')):
            self.assertEqual(F.exposure_gain(value),1.)
        previous=12.
        for index in range(2001):
            exposure=10**(-12+index*14/2000)
            gain=F.exposure_gain(exposure)
            self.assertTrue(math.isfinite(gain) and 1<=gain<=12)
            self.assertLessEqual(gain,previous+1.e-12)
            previous=gain
        # The knee endpoints have matching value and first derivative, avoiding a pop.
        gain_from_ratio=lambda ratio:F.exposure_gain(.008/ratio)
        for ratio,derivative in ((1.,0.),(1.25,1.),(11.75,1.),(12.,0.)):
            delta=1.e-6
            left=(gain_from_ratio(ratio)-gain_from_ratio(ratio-delta))/delta
            right=(gain_from_ratio(ratio+delta)-gain_from_ratio(ratio))/delta
            self.assertAlmostEqual(left,derivative,places=4)
            self.assertAlmostEqual(right,derivative,places=4)

    def test_compensation_retains_actual_r14_native_emission_and_other_graphs(self):
        report=json.loads((F.ROOT/'output/unreal/visual-effects-20261008-r14/visual-import-report.json').read_text())
        baseline=next(p for p in report['passes'] if p['owner']==F.OWNER)
        self.assertEqual({k for k in F.RECIPE if F.RECIPE[k]!=baseline['recipe'].get(k)},
                         {'revision','exposureCompensation'})
        programs={'flames':('warm-density-premultiplied-emission',F.EMISSION_CODE),
                  'logs':('restrained-glowing-log-cracks',F.LOG_CRACK_CODE),
                  'embers':('living-coal-temperature',F.EMBER_CODE)}
        for material in baseline['materials']:
            graph=material['graph'];role=material['role']
            if role not in programs:
                F.verify_exposure_graph(graph,role)
                continue
            description,program=programs[role]
            original=next(n for n in graph['nodes'] if n['role'].endswith(':'+description))
            self.assertEqual(original['values']['code'],program)
            self.assertEqual(graph['roots']['EMISSIVE_COLOR'][0],original['name'])
            # Exercise the validator against native baseline graphs plus the expected
            # new standard node/wrapper; this is a contract test, not native compilation.
            candidate=copy.deepcopy(graph)
            candidate['nodes'] += [
                {'name':'ExposureNode','role':'new:engine-global-eye-adaptation',
                 'class':'MaterialExpressionEyeAdaptation','values':{},'inputs':[]},
                {'name':'ExposureWrapper','role':'new:bounded-daylight-emissive-compensation',
                 'class':'MaterialExpressionCustom','values':{'code':F.EXPOSURE_CODE},
                 'inputs':[['Emission',original['name'],''],['Exposure','ExposureNode','EyeAdaptation']]}]
            candidate['roots']['EMISSIVE_COLOR']=['ExposureWrapper','']
            F.verify_exposure_graph(candidate,role)
            bad=copy.deepcopy(candidate);bad['roots']['EMISSIVE_COLOR']=graph['roots']['EMISSIVE_COLOR']
            with self.assertRaises(RuntimeError):F.verify_exposure_graph(bad,role)
            bad=copy.deepcopy(candidate);bad['nodes'][-2]['class']='MaterialExpressionConstant'
            with self.assertRaises(RuntimeError):F.verify_exposure_graph(bad,role)
            bad=copy.deepcopy(candidate);bad['nodes'][-1]['inputs'][1][1]=original['name']
            with self.assertRaises(RuntimeError):F.verify_exposure_graph(bad,role)

    def test_standard_eye_adaptation_semantics_are_verified_in_installed_engine(self):
        engine=Path('/Users/Shared/Epic Games/UE_5.8/Engine')
        config=(engine/'Config/BaseMaterialExpressions.ini').read_text()
        shader=(engine/'Shaders/Private/EyeAdaptationCommon.ush').read_text()
        producer=(engine/'Shaders/Private/PostProcessEyeAdaptation.usf').read_text()
        self.assertIn('Name="EyeAdaptation"',config)
        self.assertIn('Definition="EyeAdaptationLookup()"',config)
        self.assertIn('EyeAdaptationLookupBuffer(EyeAdaptationStruct.EyeAdaptationBuffer).x',shader)
        self.assertIn('OutData.x = MiddleGreyExposureCompensation * SmoothedExposureScale;',producer)
        self.assertNotIn('ResolvedView',F.EXPOSURE_CODE)
        self.assertNotIn('EyeAdaptationLookup',F.EXPOSURE_CODE)
        self.assertIn('if(!isfinite(Exposure)||Exposure<=0.)return Emission;',F.EXPOSURE_CODE)
        self.assertIn('float ratio=.008/max(Exposure,1.e-6);',F.EXPOSURE_CODE)
        self.assertIn('float gain=clamp(ratio,1.,12.);',F.EXPOSURE_CODE)


if __name__=='__main__':unittest.main()
