"""Offline sampling, graph wiring and cooked-layer budget tests for Dom weather."""
from importlib import util
import math
from pathlib import Path
import re
import struct
from types import SimpleNamespace
import unittest
import zlib


HERE = Path(__file__).parent
spec = util.spec_from_file_location('dom_sky', HERE / 'dom_sky.py')
sky = util.module_from_spec(spec)
spec.loader.exec_module(sky)


class SkyGeneration(unittest.TestCase):
    def test_isotropic_field_and_galactic_plane(self):
        points = list(sky._catalogue())
        self.assertEqual(len(points), sky.FIELD_COUNT + sky.BAND_COUNT)
        self.assertEqual(points, list(sky._catalogue()))
        for x, y, z, energy in points:
            self.assertAlmostEqual(x*x+y*y+z*z, 1.)
            self.assertTrue(0. <= z <= 1. and 0. < energy <= 1.)
            u, v = sky._dome_uv(x, y, z)
            self.assertTrue(.0 < u < 1. and .0 < v < 1.)
            # Invert the shader projection, also checking continuity at zenith.
            a, b = (u-.5)/.499, (v-.5)/.499
            self.assertAlmostEqual(2./(1.+a*a+b*b)-1., z)
        self.assertEqual(sky._dome_uv(0., 0., 1.), (.5, .5))

        def in_lane(rows):
            return sum(abs(sum(a*b for a, b in zip(p, sky.GALACTIC_NORMAL))) < .13
                       for p in rows) / len(rows)

        self.assertLess(in_lane(points[:sky.FIELD_COUNT]), .16)
        self.assertGreater(in_lane(points[sky.FIELD_COUNT:]), .67)
        self.assertLess(max(e for x, y, z, e in points[sky.FIELD_COUNT:]), .2)

    def test_prefiltered_sparse_stars_and_memory_budget(self):
        side = sky.SIZES[sky.STARS]
        plane = sky._stars(side)
        self.assertEqual(len(plane), side*side)
        self.assertGreater(max(plane), 230)
        # Fine, predominantly faint points, with sparse bright cores. The
        # wider R2 filter yielded 229k illuminated texels and 1,650 over 140,
        # making even small stars look like snow through a wide-angle lens.
        self.assertTrue(42000 < len(plane)-plane.count(0) < 63000)
        self.assertTrue(100 < sum(v > 140 for v in plane) < 350)
        core = plane.index(max(plane))
        self.assertGreater(min(plane[core+i] for i in [-side, side, -1, 1]), 40)
        # One byte per texel with all mip levels, assuming linear R8 as requested.
        self.assertLess(sum(s*s*4/3 for s in sky.SIZES.values()), 24*1024**2)
        self.assertLess(len(sky._png(side, plane)), 512*1024)

    def test_cloud_wrap_and_lunar_detail(self):
        side = 256
        field = sky._turbulence(side)
        self.assertEqual(field, sky._turbulence(side))
        self.assertAlmostEqual(sum(field)/len(field), 127., delta=1.)
        wrap_x = [abs(field[i]-field[i+side-1]) for i in range(0, len(field), side)]
        wrap_y = [abs(field[i]-field[len(field)-side+i]) for i in range(side)]
        self.assertLess(max(wrap_x+wrap_y), 32)
        moon = sky._moon(side)
        self.assertGreater(max(moon)-min(moon), 170)
        for data in [moon, field]:
            png = sky._png(side, data)
            self.assertEqual(struct.unpack_from('>2I2B', png, 16), (side, side, 8, 0))
            rows = zlib.decompress(png[41:-16])
            self.assertEqual(b''.join(rows[i+1:i+side+1] for i in range(0, len(rows), side+1)), data)

    def test_runtime_contract(self):
        runtime = (HERE.parents[1] / 'unreal/BreziTwin/Source/BreziTwin/BreziAtmosphere.cpp').read_text()
        self.assertIn('TEXT("' + sky.DOME_TAG + '")', runtime)
        for kind, params in [('Scalar', sky.SCALARS), ('Vector', sky.VECTORS)]:
            pattern = r'SkyDome->Set' + kind + r'ParameterValue\(TEXT\("([^"]+)"\)'
            self.assertEqual(set(re.findall(pattern, runtime)), set(params))
        with self.assertRaises(RuntimeError):
            sky.run(None, '/Game/Brezi/VisualUpgrade/ExteriorPhoto')

    def test_duplicate_graph_inputs(self):
        # A minimal graph double catches invalid pins and inactive parameters.
        # Shader compilation and readback are verified by the native importer.
        class Node:
            def __init__(self):
                self.links = {}

            def set_editor_property(self, key, value):
                setattr(self, key, value)

            def get_editor_property(self, key):
                return getattr(self, key)

        names = ('CameraVectorWS TextureSample SkyAtmosphereLightIlluminanceOnGround '
                 'SkyAtmosphereViewLuminance SkyAtmosphereLightDiskLuminance '
                 'Custom ScalarParameter VectorParameter Time').split()
        types = {'MaterialExpression'+name: type(name, (Node,), {}) for name in names}
        original = [cls() for cls in list(types.values())[:5]]
        material = Node()
        material.two_sided = material.is_sky = True
        material.asset = None

        def duplicate(source, dest):
            self.assertEqual(source, sky.BASE_SKY)
            self.assertEqual(dest, sky.FOLDER + '/' + sky.SKY)
            material.asset = dest
            return material

        def connect(origin, output, expr, key):
            if isinstance(expr, types['MaterialExpressionCustom']):
                self.assertIn(key, [p.input_name for p in expr.inputs])
                self.assertRegex(expr.code, r'\b' + key + r'\b')
            else:
                self.assertEqual(key, 'UVs')
            expr.links[key] = origin
            return True

        def emissive(expr, output, prop):
            material.links[prop] = expr
            return True

        api = SimpleNamespace(
            **types, CustomInput=Node, LinearColor=lambda *rgb: rgb,
            CustomMaterialOutputType=SimpleNamespace(CMOT_FLOAT2=2, CMOT_FLOAT3=3),
            MaterialProperty=SimpleNamespace(MP_EMISSIVE_COLOR='Emissive'),
            MaterialSamplerType=SimpleNamespace(SAMPLERTYPE_LINEAR_GRAYSCALE='R8'),
            EditorAssetLibrary=SimpleNamespace(duplicate_asset=duplicate, save_loaded_asset=lambda *args: True),
            MaterialEditingLibrary=SimpleNamespace(
                get_material_expressions=lambda _: original, create_material_expression=lambda m, cls, x, y: cls(),
                connect_material_expressions=connect, connect_material_property=emissive, recompile_material=lambda m: []))
        graph = sky._material(api, sky.FOLDER, {key: key for key in sky.SIZES})
        visited = set()

        def trace(n):
            if n not in visited:
                visited.add(n)
                for other in n.links.values():
                    trace(other)

        trace(graph.links['Emissive'])
        self.assertTrue(set(original) <= visited)
        self.assertEqual({n.parameter_name for n in visited if hasattr(n, 'parameter_name')},
                         sky.SCALARS.keys() | sky.VECTORS.keys())
        samples = [n for n in visited if hasattr(n, 'texture')]
        self.assertEqual({n.texture for n in samples}, set(sky.SIZES))
        self.assertLessEqual(len(samples), 7)
        self.assertTrue(all(not node.automatic_view_mip_bias for node in samples))


if __name__ == '__main__':
    unittest.main()
