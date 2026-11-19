"""Scope and native-source contract checks for the actual inspected sky fixture."""
import copy
import importlib.util
import json
import math
from pathlib import Path
import unittest
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("visual_effects_sky", HERE / "visual-effects-sky.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class CloudSourceContract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        path = HERE.parents[1] / "output/unreal/visual-effects-20261008-r9/sky-source-inspection.json"
        if not path.is_file():
            raise unittest.SkipTest("Actual native sky inspection fixture is not present")
        cls.source = json.loads(path.read_text())

    def test_source_fixture_semantics_are_required_before_changing_volume_channels(self):
        source = copy.deepcopy(self.source)
        source["cloudParameters"]["parameterMetadata"]["Layout_CloudType"]["channels"][0] = "Unknown cloud type"
        with self.assertRaisesRegex(RuntimeError, "semantics changed"):
            module.recipe(source)

    def test_missing_native_parameter_is_rejected_instead_of_silent_undefined_override(self):
        source = copy.deepcopy(self.source)
        del source["cloudParameters"]["vector"]["Noise3_Coordinates"]
        with self.assertRaisesRegex(RuntimeError, "parameter missing"):
            module.recipe(source)

    def test_realtime_capture_and_existing_storm_need_explicit_source_review(self):
        source = copy.deepcopy(self.source)
        source["environment"]["sky"]["properties"]["real_time_capture"] = False
        with self.assertRaisesRegex(RuntimeError, "real-time SkyLight"):
            module.recipe(source)
        source = copy.deepcopy(self.source)
        source["cloudParameters"]["scalar"]["StormClouds"] = .4
        with self.assertRaisesRegex(RuntimeError, "existing storm"):
            module.recipe(source)

    def test_every_existing_transform_light_endpoint_and_fog_property_is_preserved(self):
        before = copy.deepcopy(self.source)
        plan = module.recipe(before)
        expected = module.expected_environment(before, plan, module.PREFIX + "/MI_fixture.MI_fixture")
        self.assertEqual(before, self.source)
        for key, source in before["environment"].items():
            self.assertEqual(expected[key]["transform"], source["transform"])
            self.assertEqual(expected[key]["tags"], source["tags"])
            changed = plan["componentChanges"].get(key, {})
            for name, value in source["properties"].items():
                if name not in changed:
                    self.assertEqual(expected[key]["properties"][name], value)
        self.assertEqual(expected["fog"], before["environment"]["fog"])
        for key in ("sun", "sky"):
            for name in ("intensity", "light_color"):
                self.assertEqual(expected[key]["properties"][name], before["environment"][key]["properties"][name])
        self.assertNotIn("rayleigh_scattering_scale", plan["componentChanges"]["atmosphere"])
        self.assertNotIn("mie_scattering_scale", plan["componentChanges"]["atmosphere"])

    def test_owned_detail_keeps_source_textures_and_storm_emission_unchanged(self):
        plan = module.recipe(self.source)
        expected = module.expected_parameters(self.source, plan, module.PREFIX + "/MI_fixture.MI_fixture")
        original = self.source["cloudParameters"]
        self.assertEqual(expected["texture"], original["texture"])
        self.assertEqual(expected["baseMaterial"], original["baseMaterial"])
        self.assertEqual(expected["scalar"]["StormClouds"], 0.)
        for name in original["vector"]:
            if name.startswith("Storm_"):
                self.assertEqual(expected["vector"][name], original["vector"][name])
        self.assertTrue(expected["static_switch"]["UseNoise3"])
        self.assertEqual(plan["extraVolumeNoiseSamplesPerEvaluation"], 1)
        self.assertFalse(plan["samplingScalabilityCapsModified"])
        self.assertFalse(plan["effectiveRayCountsVerified"])
        self.assertFalse(plan["performanceAccepted"])

    def test_coverage_revision_keeps_regional_layout_support_without_enabling_storm_rendering(self):
        plan = module.recipe(self.source)
        source = self.source["cloudParameters"]
        # Native R11 lost visible clouds by deleting a region-bearing layout
        # channel. Layout presence is independent of the StormClouds effect.
        for previous, weight in zip(source["vector"]["Layout_CloudType"], plan["vectorParameters"]["Layout_CloudType"]):
            if previous > 0.:
                self.assertGreater(weight, 0.)
        self.assertEqual(source["scalar"]["StormClouds"], 0.)
        self.assertNotIn("StormClouds", plan["scalarParameters"])
        self.assertFalse(plan["skyCoverageTargetMeasured"])

    def test_fine_detail_preserves_actual_source_bulk_and_overhead_layout_coordinates(self):
        plan = module.recipe(self.source)
        source = self.source["cloudParameters"]
        for name in ("Layout_CloudType", "Layout_CloudPerTypeScale", "Noise1_Coordinates", "Noise2_Coordinates", "Noise_Bias"):
            self.assertEqual(plan["vectorParameters"][name], source["vector"][name])
        self.assertEqual(plan["scalarParameters"]["Layout_CloudGlobalScale"], source["scalar"]["Layout_CloudGlobalScale"])
        for i in (0, 1, 3):
            self.assertEqual(plan["vectorParameters"]["Noise_Strength"][i], source["vector"]["Noise_Strength"][i])
        for name in ("layer_bottom_altitude", "layer_height"):
            self.assertEqual(plan["componentChanges"]["cloud"][name], self.source["environment"]["cloud"]["properties"][name])

    def test_readback_comparison_rejects_nonfinite_values_wrong_types_and_added_properties(self):
        self.assertTrue(module.approximately_equal({"lux": 80000., "capture": True}, {"lux": 80000., "capture": True}))
        self.assertFalse(module.approximately_equal({"lux": math.nan}, {"lux": math.nan}))
        self.assertFalse(module.approximately_equal({"capture": True}, {"capture": 1}))
        self.assertFalse(module.approximately_equal({"sky": .30}, {"sky": .30, "intensity": 2.}))
        self.assertFalse(module.approximately_equal({"lux": 80000.}, {"lux": 79999.99}))

    def test_false_native_setter_return_is_accepted_only_with_value_and_override_readback(self):
        storage = {"Cloud_GlobalCoverage": -.2}
        overrides = set()
        def setter(material, name, value):
            storage[name] = value
            overrides.add(name)
            return False  # Exact installed UE5.8 implementation behavior.
        lib = SimpleNamespace(get_scalar_parameter_names=lambda material: list(storage),
                              set_material_instance_scalar_parameter_value=setter,
                              get_material_instance_scalar_parameter_value=lambda material, name: storage[name],
                              is_material_instance_parameter_overridden=lambda material, name: name in overrides)
        u = SimpleNamespace(MaterialEditingLibrary=lib)
        row = module.set_parameter_verified(u, object(), "scalar", "Cloud_GlobalCoverage", -.24)
        self.assertEqual(row["observed"], -.24)
        self.assertTrue(row["override"])
        self.assertFalse(row["setterBooleanDiagnosticOnly"])

    def test_even_true_native_setter_return_cannot_mask_failed_value_or_override(self):
        lib = SimpleNamespace(get_scalar_parameter_names=lambda material: ["Cloud_GlobalCoverage"],
                              set_material_instance_scalar_parameter_value=lambda material, name, value: True,
                              get_material_instance_scalar_parameter_value=lambda material, name: -.2,
                              is_material_instance_parameter_overridden=lambda material, name: True)
        u = SimpleNamespace(MaterialEditingLibrary=lib)
        with self.assertRaisesRegex(RuntimeError, "readback failed"):
            module.set_parameter_verified(u, object(), "scalar", "Cloud_GlobalCoverage", -.24)
        lib.get_material_instance_scalar_parameter_value = lambda material, name: -.24
        lib.is_material_instance_parameter_overridden = lambda material, name: False
        with self.assertRaisesRegex(RuntimeError, "readback failed"):
            module.set_parameter_verified(u, object(), "scalar", "Cloud_GlobalCoverage", -.24)

    def test_unknown_parameter_is_rejected_before_native_setter_can_create_an_unused_override(self):
        called = []
        lib = SimpleNamespace(get_scalar_parameter_names=lambda material: ["Cloud_GlobalCoverage"],
                              set_material_instance_scalar_parameter_value=lambda *args: called.append(args))
        with self.assertRaisesRegex(RuntimeError, "absent from native material"):
            module.set_parameter_verified(SimpleNamespace(MaterialEditingLibrary=lib), object(), "scalar", "Typo", .2)
        self.assertEqual(called, [])


if __name__ == "__main__":
    unittest.main()
