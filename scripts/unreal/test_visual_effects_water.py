"""Spectrum/energy tests; native saved graph and rendered appearance are separate."""
import importlib.util
import math
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('visual_effects_water_tested', Path(__file__).with_name('visual-effects-water.py'))
W = importlib.util.module_from_spec(spec)
spec.loader.exec_module(W)


class WaterSignalTest(unittest.TestCase):
    def test_unit_normals_stay_in_sheltered_pool_tilt_envelope(self):
        normals = [W.sample_normal(x*.137, y*.117, t*.31)
                   for x in range(24) for y in range(16) for t in range(4)]
        self.assertTrue(all(abs(sum(v*v for v in n)-1.) < 1e-12 for n in normals))
        # Prevent a future visual edit from turning the sheltered pool into surf.
        self.assertLess(max(math.acos(n[2]) for n in normals), math.radians(4.))
        self.assertGreater(max(math.acos(n[2]) for n in normals), math.radians(.5))

    def test_animation_and_underpixel_filtering(self):
        changes = [math.dist(W.sample_normal(x*.19, y*.23, 0.), W.sample_normal(x*.19, y*.23, 1.27))
                   for x in range(14) for y in range(10)]
        self.assertGreater(sum(changes)/len(changes), .008)
        self.assertEqual(W.sample_normal(2.7, 1.1, 91., footprint_metres=1.), [0., 0., 1.])
        # Distant samples retain less normal energy than near samples.
        near = [W.sample_normal(i*.13, i*.17, 2.4) for i in range(120)]
        distant = [W.sample_normal(i*.13, i*.17, 2.4, footprint_metres=.09) for i in range(120)]
        energy = lambda rows: sum(n[0]*n[0]+n[1]*n[1] for n in rows)
        self.assertLess(energy(distant), energy(near)*.25)

    def test_caustics_add_no_night_energy_and_have_bounded_daylight_range(self):
        self.assertEqual(W.caustic_multiplier_range(.15), [1., 1.])
        self.assertEqual(W.caustic_multiplier_range(0.), [1., 1.])
        self.assertEqual(W.caustic_multiplier_range(90000., 0.), [1., 1.])
        low, high = W.caustic_multiplier_range(90000.)
        self.assertAlmostEqual(low, .824)
        self.assertAlmostEqual(high, 1.48)
        gates = [W.caustic_multiplier_range(lux)[1] for lux in [0., .15, 5., 100., 1000., 12000., 90000.]]
        self.assertEqual(gates, sorted(gates))

    def test_submerged_wave_focusing_has_no_singularities_or_surface_energy(self):
        samples = [W.sample_basin_focus(x*.039, y*.047, t*.37)
                   for x in range(48) for y in range(24) for t in range(3)]
        self.assertTrue(all(math.isfinite(v) and .824 <= v <= 1.48 for v in samples))
        self.assertGreater(max(samples)-min(samples), .20)
        self.assertEqual(W.sample_basin_focus(1., 1., .4, depth_metres=0.), 1.)
        self.assertEqual(W.sample_basin_focus(1., 1., .4, lux=.15), 1.)
        near = [W.sample_basin_focus(i*.073, i*.031, 2.) for i in range(120)]
        far = [W.sample_basin_focus(i*.073, i*.031, 2., footprint_metres=.5) for i in range(120)]
        self.assertLess(max(far)-min(far), (max(near)-min(near))*.05)

    def test_source_semantics_and_pool_bounds_guard(self):
        scene = {'activeDesign': W.DESIGN, 'materials': {'renamed': {'name': 'real-pool-water'}},
                 'objects': [{'id': 'DOM_99999', 'enabled': True, 'group': 'Pool', 'instances': 1,
                              'materialSlots': ['renamed'],
                              'metadata': {'entityId': 'POOL-COURTYARD-6X27', 'babylonCheckCollisions': False},
                              'boundsMm': {'min': [0., 0., -12.], 'max': [6000., 2700., -12.]}}]}
        self.assertEqual(W.selected_scene(scene)['id'], 'DOM_99999')
        scene['objects'][0]['boundsMm']['max'][2] = -11.
        with self.assertRaisesRegex(RuntimeError, 'dimensions'):
            W.selected_scene(scene)

    def test_shadow_diagnostic_changes_only_canonical_flag_and_matches_parent_witness_api(self):
        before = {'actor': 'sourceActor', 'component': 'sourceComponent', 'mesh': 'protectedMesh',
                  'materials': [W.SOURCE], 'collision': 'NO_COLLISION',
                  'flags': {key: True for key in W.RENDER_FLAGS}}
        before['flags'].update({'can_ever_affect_navigation': True, 'hidden_in_game': False})
        asset = W.PREFIX+'/OwnedWater.OwnedWater'
        expected = W.expected_component(before, asset, 'water')
        self.assertIs(before['flags']['cast_shadow'], True)
        self.assertIs(expected['flags']['cast_shadow'], False)
        self.assertEqual({k: v for k, v in before.items() if k not in ('materials', 'flags')},
                         {k: v for k, v in expected.items() if k not in ('materials', 'flags')})
        self.assertEqual([k for k in before['flags'] if before['flags'][k] != expected['flags'][k]], ['cast_shadow'])
        change = W.water_shadow_change(before)
        parent = W.load('visual-upgrade-import')
        original = {'sourceActor': {'components': [{'path': 'sourceComponent', 'materials': [W.SOURCE],
                    'renderFlags': change['before']['renderFlags'], 'collision': 'NO_COLLISION'}]}}
        final = parent.expected_witness(original, [{'bindings': [{'actor': 'sourceActor', 'component': 'sourceComponent',
                 'slot': 0, 'before': W.SOURCE, 'after': asset}], 'renderChanges': [change]}])
        self.assertEqual(final['sourceActor']['components'][0]['materials'], [asset])
        self.assertEqual(final['sourceActor']['components'][0]['renderFlags'], change['after']['renderFlags'])
        self.assertEqual(final['sourceActor']['components'][0]['collision'], 'NO_COLLISION')
        basin = W.expected_component(before, 'OwnedBasin', 'real-pool-tile')
        self.assertEqual(basin['flags'], before['flags'])
        with self.assertRaisesRegex(RuntimeError, 'baseline opaque shadow'):
            W.water_shadow_change(expected)

    def test_invalid_numeric_inputs_are_rejected(self):
        for value in [float('nan'), float('inf'), -1.]:
            with self.assertRaises(RuntimeError):
                W.caustic_multiplier_range(value)
        with self.assertRaises(RuntimeError):
            W.sample_normal(0., 0., 0., -1.)


if __name__ == '__main__':
    unittest.main()
