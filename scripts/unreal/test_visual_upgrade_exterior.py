"""House semantic-scope and filtered-finish policy checks without Unreal."""
import importlib.util
import json
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("visual_upgrade_exterior_policy", HERE / "visual-upgrade-exterior.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class HouseFinishPolicy(unittest.TestCase):
    def test_semantic_house_scope_retains_current_roof_and_frames(self):
        self.assertEqual(module.classify("DOM_01628", "Roof", "Spojená strešná rovina", "real-roof"),
                         "standing-seam-coating")
        self.assertEqual(module.classify("DOM_01813", "Roof", "GARAGE-DOOR · sekcia 1", "real-roof-edge"),
                         "powder-coated-metal")
        self.assertEqual(module.classify("DOM_00222", "Windows", "Výplň FRONT-02 rám", "real-glass-frame"),
                         "powder-coated-frame")
        self.assertEqual(module.classify("DOM_00224", "Fence", "Výplň FRONT-02 · exteriérový hliníkový parapet",
                                         "real-fence-metal"), "powder-coated-metal")

    def test_unrelated_context_fences_interior_pool_and_glass_are_excluded(self):
        cases = [("BU_572063", "Walls", "Susedný dom", "real-wall"),
                 ("DOM_00002", "Fence", "Plot ulice", "real-fence-metal"),
                 ("DOM_00340", "Interior", "Vnútorný parapet", "real-glass-frame"),
                 ("DOM_00500", "Pool", "Rám bazéna", "real-glass-frame"),
                 ("DOM_00221", "Windows", "Presklenie FRONT-02", "real-glass"),
                 ("DOM_02030", "Interior", "Stolík", "real-larch-table:0.90x0.55"),
                 ("DOM_00199", "Decking", "štít · interiérová omietka", "real-wall")]
        for case in cases:
            with self.subTest(case=case):
                self.assertIsNone(module.classify(*case))

    def test_scan_normal_strength_and_anthracite_palette_are_protected(self):
        for kind in ("mineral-plaster", "exterior-timber"):
            self.assertEqual(module.recipe(kind)["normalSlope"], 0.)
        for kind in ("standing-seam-coating", "powder-coated-frame", "powder-coated-metal"):
            self.assertEqual(module.recipe(kind)["albedoAmplitudes"], [0., 0., 0.])
            self.assertLessEqual(module.recipe(kind)["normalSlope"], .0055)

    def test_roughness_and_color_deviations_have_small_analytic_bounds(self):
        for kind in ("mineral-plaster", "exterior-timber", "standing-seam-coating",
                     "powder-coated-frame", "powder-coated-metal"):
            plan = module.recipe(kind)
            self.assertLessEqual(sum(plan["roughAmplitudes"]), .09)
            self.assertLessEqual(sum(plan["albedoAmplitudes"]), .04)
            self.assertTrue(plan["existingScanUvRetained"])
            self.assertFalse(plan["geometryModified"])
        self.assertIn("clamp(Source +", module.ROUGHNESS_CODE)

    def test_every_signal_band_is_derivative_filtered_and_time_independent(self):
        code = module.signal_code(module.recipe("powder-coated-frame")["periodsCm"])
        for i in range(4):
            self.assertIn(f"v{i}*fade{i}", code)
            self.assertIn(f"ddx(p{i})", code)
            self.assertIn(f"ddy(p{i})", code)
        self.assertNotIn("Time", code)
        self.assertNotIn("Texture", code)

    def test_current_retained_scene_selects_house_without_forest(self):
        source = HERE.parents[1] / "output/unreal/realism-20260926-r5/geometry/scene.json"
        if not source.exists():
            self.skipTest("Retained geometry is optional fixture")
        scene = json.loads(source.read_text())
        selected = []
        for obj in scene["objects"]:
            for slot in obj["materialSlots"]:
                kind = module.classify(obj["id"], obj["group"], obj["name"], scene["materials"][slot]["name"])
                if kind:
                    selected.append((obj, kind))
        self.assertTrue({"mineral-plaster", "exterior-timber", "standing-seam-coating", "powder-coated-frame"}
                        <= {kind for _, kind in selected})
        self.assertEqual(sum(kind == "standing-seam-coating" for _, kind in selected), 4)
        self.assertFalse(any(obj["group"] in ("Interior", "Pool", "Vegetation") for obj, _ in selected))


if __name__ == "__main__":
    unittest.main()
