"""Physical projection/scope and conductor filtering checks without Unreal."""
import importlib.util
import json
import math
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("visual_upgrade_solar_policy", HERE / "visual-upgrade-solar.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class SolarPolicy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture = HERE.parents[1] / "output/unreal/visual-upgrade-20261008-r1/geometry/scene.json"
        if not fixture.is_file():
            fixture = HERE.parents[1] / "output/unreal/realism-20260926-r5/geometry/scene.json"
        if not fixture.is_file():
            raise unittest.SkipTest("Retained source scene is an optional fixture")
        cls.scene = json.loads(fixture.read_text())
        cls.plan = module.recipe(cls.scene, "cpu-fixture")

    def test_scope_is_exactly_the_existing_six_house_panel_shells(self):
        selected = module.selected_scene(self.scene)
        self.assertEqual(set(selected), {"DOM_01747", "DOM_01758", "DOM_01769", "DOM_01780", "DOM_01791", "DOM_01802"})
        for row in selected.values():
            self.assertEqual(row["materialNames"], ["real-solar"])
            self.assertEqual(row["triangles"], 12)

    def test_real_bounds_match_source_panel_dimensions_and_sloping_plane(self):
        expected = module.projection_bounds(self.plan)
        for row in module.selected_scene(self.scene).values():
            size = [(b - a) / 10 for a, b in zip(row["boundsMm"]["min"], row["boundsMm"]["max"])]
            self.assertLess(max(abs(a - b) for a, b in zip(expected, size)), .00001)
        axes = [self.plan[key] for key in ("slopeAxisWS", "ridgeAxisWS", "frontNormalWS")]
        for axis in axes:
            self.assertAlmostEqual(sum(v*v for v in axis), 1.)
        for a, b in ((0, 1), (1, 2), (0, 2)):
            self.assertAlmostEqual(sum(x*y for x, y in zip(axes[a], axes[b])), 0.)

    def test_projection_fits_tilted_front_corners_without_top_normal_offset(self):
        u, v, n = (self.plan[k] for k in ("slopeAxisWS", "ridgeAxisWS", "frontNormalWS"))
        length, width, depth = self.plan["panelDimensionsCm"]
        center = [663., -490., 371.7657]
        for a in (-1, 1):
            for b in (-1, 1):
                position = [c + a*length*.5*x + b*width*.5*y + depth*.5*z
                            for c, x, y, z in zip(center, u, v, n)]
                relative = [p-c for p, c in zip(position, center)]
                uv = [sum(p*x for p, x in zip(relative, axis)) + size*.5 for axis, size in ((u, length), (v, width))]
                self.assertAlmostEqual(uv[0], length if a == 1 else 0.)
                self.assertAlmostEqual(uv[1], width if b == 1 else 0.)

    def test_subpixel_busbars_integrate_width_not_an_artificial_half_bright_stripe(self):
        width = self.plan["busbarWidthCm"]
        for footprint in (.02, .1, .5, 3.):
            overlap = max(0., min(footprint*.5, width*.5) - max(-footprint*.5, -width*.5))
            self.assertAlmostEqual(overlap/footprint, min(1., width/footprint))
        code = module.grid_code(self.plan)
        self.assertIn("overlap/aa.x", code)
        self.assertIn("integralHi-integralLo", code)
        self.assertIn("fwidth(q)", code)

    def test_unresolved_finger_lines_converge_to_their_true_area_coverage(self):
        duty = self.plan["fingerWidthCm"] / self.plan["fingerPitchCm"]
        def integral(x):
            return math.floor(x)*duty + min(x-math.floor(x), duty)
        for phase in (.013, .1, .38, .57, .923):
            for footprint in (1., 2., 10., 100.):
                mean = (integral(phase+footprint*.5)-integral(phase-footprint*.5))/footprint
                self.assertAlmostEqual(mean, duty, places=12)

    def test_no_brand_power_geometry_noise_or_normal_strength_is_invented(self):
        for key in ("geometryModified", "collisionModified", "frameMaterialsModified", "powerRecomputed",
                    "installedProductBrandInferred", "measuredProductAppearance"):
            self.assertFalse(self.plan[key])
        self.assertTrue(self.plan["materialNormalUntouched"])
        self.assertEqual(self.plan["cellColumns"] * self.plan["cellRows"], 60)
        self.assertLess(self.plan["effectiveAntireflectSpecular"], .5)
        self.assertNotIn("Time", module.grid_code(self.plan))
        self.assertNotIn("noise", module.grid_code(self.plan))


if __name__ == "__main__":
    unittest.main()
