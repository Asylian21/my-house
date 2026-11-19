"""Fine galvanized finish shared by the stationary utility-room steel hardware."""

from importlib import util
import math
from pathlib import Path
import random


HERE = Path(__file__).resolve().parent
ROUGHNESS = HERE / "interior-textiles-assets" / "utility-zinc-roughness.png"
PERIOD_CM = 11


def make_material(u, folder):
    """One world-space lookup across seal flanges, bands, hinges and pressed steel."""
    spec = util.spec_from_file_location("utility_zinc_writer", HERE / "realism-materials.py")
    resource = util.module_from_spec(spec)
    spec.loader.exec_module(resource)
    graph = resource.Writer(u, {})
    tools = u.AssetToolsHelpers.get_asset_tools()
    task = u.AssetImportTask()
    for key, value in dict(filename=str(ROUGHNESS), destination_path=folder,
                           destination_name="T_UtilityZincRoughness", automated=True,
                           replace_existing=False, save=False, factory=u.TextureFactory()).items():
        task.set_editor_property(key, value)
    tools.import_asset_tasks([task])
    texture, = task.get_objects()
    texture.set_editor_property("srgb", False)
    texture.set_editor_property("compression_settings", u.TextureCompressionSettings.TC_GRAYSCALE)
    texture.set_editor_property("mip_gen_settings", u.TextureMipGenSettings.TMGS_FROM_TEXTURE_GROUP)
    if not u.EditorAssetLibrary.save_loaded_asset(texture, False):
        raise RuntimeError("Could not save the utility zinc roughness texture")
    material = tools.create_asset("M_UtilityZinc", folder, u.Material, u.MaterialFactoryNew())
    position = graph.node(material, "stationary-world-position", u.MaterialExpressionWorldPosition)
    # An orthonormal slant projection retains area on all three principal faces without
    # a triplanar blend or a seam where a flange turns into the barrel of a fitting.
    code = (f"return float2((P.x-P.y)*0.70710678, "
            f"(P.x+P.y-2.0*P.z)*0.40824829) / {PERIOD_CM}.0;")
    uv = graph.custom(material, "zinc-grain-physical-scale", code, {"P": (position, "")},
                      u.CustomMaterialOutputType.CMOT_FLOAT2)
    sample = graph.node(material, "baked-galvanizing-roughness", u.MaterialExpressionTextureSample,
                        texture=texture, sampler_type=u.MaterialSamplerType.SAMPLERTYPE_LINEAR_GRAYSCALE)
    graph.connect(uv, "", sample, "UVs")
    graph.out(sample, "R", "ROUGHNESS")
    graph.out(graph.scalar(material, "metallic-coating", .96), "", "METALLIC")
    graph.out(graph.vector(material, "zinc-reflectance", (.59, .61, .62)), "", "BASE_COLOR")
    errors = list(u.MaterialEditingLibrary.recompile_material(material) or ())
    if errors or not u.EditorAssetLibrary.save_loaded_asset(material, False):
        raise RuntimeError("Could not compile or save utility zinc material " + repr(errors))
    return material


def make_roughness():
    """Bake the small tiled crystalline/rolling pattern once during artwork authoring."""
    from PIL import Image

    randomizer = random.Random(241119)
    size, count = 256, 19
    grains = {}
    for gy in range(count):
        for gx in range(count):
            angle = randomizer.uniform(0, math.tau)
            grains[gx, gy] = (randomizer.uniform(.16, .84), randomizer.uniform(.16, .84),
                              randomizer.uniform(-.047, .047), math.cos(angle), math.sin(angle))
    pixels = bytearray(size * size)
    for py in range(size):
        row = (py + .5) * count / size
        for px in range(size):
            x = (px + .5) * count / size + .37
            y = row + .42 + .24 * math.sin(math.tau * 3 * x / count)
            nearest = float("inf")
            for gy in range(int(y) - 1, int(y) + 2):
                for gx in range(int(x) - 1, int(x) + 2):
                    sx, sy, amplitude, vx, vy = grains[gx % count, gy % count]
                    dx, dy = x - gx - sx, y - gy - sy
                    d = dx * dx + dy * dy
                    if d < nearest:
                        nearest = d
                        across = dx * vx + dy * vy
                        crystal = amplitude + .019 * across + .005 * math.sin(across * 27)
            # Periodic variations from rolling coexist with the irregular zinc crystals.
            roll = .007 * math.sin(math.tau * (py * 31 + px) / size)
            grain = randomizer.uniform(-.007, .007)
            pixels[py * size + px] = round(255 * (.418 + crystal + roll + grain))
    bitmap = Image.frombytes("L", (size, size), bytes(pixels))
    ROUGHNESS.parent.mkdir(exist_ok=True)
    bitmap.save(ROUGHNESS, optimize=True)


if __name__ == "__main__":
    make_roughness()
