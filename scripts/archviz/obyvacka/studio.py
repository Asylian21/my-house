"""Living room study. Coordinates in mm relative to the west wall and the K1 front.
Run export.mjs first. Blender is used only for offline asset production."""

import argparse
import json
import math
import random
import sys
import time
from pathlib import Path
from math import cos, sin, pi, radians
import bpy
import bmesh
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
BUILD = ROOT / "output/archviz/obyvacka"
PUBLIC = ROOT / "public"
ASSETS = BUILD.parent / "assets"
STUDY = json.loads((ROOT / "app/archiv/3d/obyvacka/geometry.json").read_text())
MODEL = json.loads((BUILD / "model.json").read_text())
ORIGIN_X, ORIGIN_Y = MODEL["origin"]
TV = MODEL["tvWall"]
WEST = MODEL["aperture"]["x0"] - ORIGIN_X
EAST = MODEL["aperture"]["x1"] - ORIGIN_X
BAY, END = [v - ORIGIN_X for v in TV["centralBayMm"]]
WIDTH = TV["rectMm"]["x1"] - ORIGIN_X
FACE = TV["rectMm"]["y1"] - ORIGIN_Y
OPENING = STUDY["opening"]
GLASS = MODEL["wall"]["glazingFaceYmm"] - ORIGIN_Y - 150
HEAD, BEAM = OPENING["head"], OPENING["beamTop"]
RIDGE = MODEL["profiles"]["plaster"][5][0] - ORIGIN_X
assert (EAST - WEST, GLASS - 45, HEAD, BEAM) == (
    OPENING["width"],
    OPENING["depth"],
    MODEL["wall"]["glazing"]["heightMm"],
    MODEL["aperture"]["baseMm"],
)
assert (WEST, EAST, BAY, END, WIDTH, FACE) == (647, 2497, 3198, 5498, 5998, 437)
assert (
    WEST
    + OPENING["end"]
    - max(
        v[0]
        for k, p in MODEL["parts"].items()
        if k != "Hearth" and not k.startswith("K1")
        for v in p["vertices"]
    )
    > 800
)


def parse():
    cli = argparse.ArgumentParser()
    cli.add_argument("--views", default="celok")
    cli.add_argument("--designs", default="citanie")
    cli.add_argument("--samples", type=int, default=32)
    cli.add_argument("--width", type=int, default=1680)
    cli.add_argument("--suffix", default="")
    cli.add_argument("--metal", action="store_true")
    cli.add_argument("--web", action="store_true")
    cli.add_argument("--uncover", action="store_true", help="Render the landscape rolled up above the TV")
    cli.add_argument("--garden", action="store_true")
    cli.add_argument("--skip", action="store_true")
    return cli.parse_args(sys.argv[sys.argv.index("--") + 1 :])


ARGS = parse()
bpy.ops.wm.read_factory_settings(use_empty=True)
SCENE = bpy.context.scene
SCENE.render.engine = "CYCLES"
SCENE.cycles.samples = ARGS.samples
SCENE.cycles.use_denoising = True
SCENE.cycles.max_bounces = 7
SCENE.cycles.diffuse_bounces = 4
SCENE.cycles.glossy_bounces = 3
SCENE.cycles.transparent_max_bounces = 12
SCENE.cycles.sample_clamp_indirect = 4
SCENE.cycles.seed = 111
SCENE.cycles.adaptive_threshold = 0.012
SCENE.render.resolution_x = ARGS.width
SCENE.render.resolution_y = round(ARGS.width * 0.625)
SCENE.render.resolution_percentage = 100
SCENE.render.use_persistent_data = True
SCENE.render.image_settings.file_format = "PNG"
SCENE.render.image_settings.color_mode = "RGB"
SCENE.render.film_transparent = False
SCENE.view_settings.view_transform = "AgX"
SCENE.view_settings.look = "AgX - Medium High Contrast"
if ARGS.metal:
    pref = bpy.context.preferences.addons["cycles"].preferences
    pref.compute_device_type = "METAL"
    pref.refresh_devices()
    for dev in pref.devices:
        dev.use = dev.type == "METAL"
        if dev.use:
            print("Metal", dev.name)
    SCENE.cycles.device = "GPU"

MATERIALS = {}
UV_SIZE = {}
NIGHT = []
GROUPS = {}
GROUP = "base"
rng = random.Random(12)


def xyz(pos):
    return Vector(pos) * 0.001


def linear(h):
    if not isinstance(h, str):
        return tuple(h)
    return tuple(((int(h[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4))


def material(
    name, color, rough=0.54, metal=0, tex=None, repeat=(800, 800), bump=0, emit=0, transparent=0, night=1
):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    c = (*linear(color), 1)
    m.diffuse_color, m.metallic, m.roughness = c, metal, rough
    nodes, link = m.node_tree.nodes, m.node_tree.links.new
    bs = nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = c
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    if tex:
        t = nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(
            str(PUBLIC / ("assets/textures/" + tex + "-albedo.jpg")), check_existing=True
        )
        mix = nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1
        mix.inputs[2].default_value = c
        link(t.outputs[0], mix.inputs[1])
        link(mix.outputs[0], bs.inputs["Base Color"])
        m["texture"] = tex
        UV_SIZE[name] = repeat
    if bump:
        b = nodes.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = 0.24
        b.inputs["Distance"].default_value = bump / 1000
        if tex:
            link(t.outputs[0], b.inputs["Height"])
        else:
            noise = nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 340
            noise.inputs["Detail"].default_value = 2
            coord = nodes.new("ShaderNodeTexCoord")
            link(coord.outputs["Object"], noise.inputs["Vector"])
            link(noise.outputs["Fac"], b.inputs["Height"])
        link(b.outputs[0], bs.inputs["Normal"])
    if name in ["oak", "walnut", "veneer"]:
        uv = nodes.new("ShaderNodeTexCoord")
        grain = nodes.new("ShaderNodeVectorMath")
        grain.operation = "MULTIPLY"
        grain.inputs[1].default_value = (146, 4, 1)
        link(uv.outputs["UV"], grain.inputs[0])
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 1.25
        noise.inputs["Detail"].default_value = 3.2
        noise.inputs["Distortion"].default_value = 0.35
        link(grain.outputs[0], noise.inputs["Vector"])
        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (0.38, 0.35, 0.33, 1)
        ramp.color_ramp.elements[1].color = (1.32, 1.30, 1.29, 1)
        link(noise.outputs["Fac"], ramp.inputs[0])
        grain_color = nodes.new("ShaderNodeMixRGB")
        grain_color.blend_type = "MULTIPLY"
        grain_color.inputs[0].default_value = 0.9
        link(mix.outputs[0], grain_color.inputs[1])
        link(ramp.outputs[0], grain_color.inputs[2])
        link(grain_color.outputs[0], bs.inputs["Base Color"])
        link(noise.outputs["Fac"], b.inputs["Height"])
    if emit:
        bs.inputs["Emission Color"].default_value = c
        bs.inputs["Emission Strength"].default_value = emit
        m["emission"] = emit
        NIGHT.append((bs.inputs["Emission Strength"], "default_value", emit, emit * night))
    if transparent:
        tr = nodes.new("ShaderNodeBsdfTransparent")
        mix = nodes.new("ShaderNodeMixShader")
        mix.inputs[0].default_value = transparent
        link(bs.outputs[0], mix.inputs[1])
        link(tr.outputs[0], mix.inputs[2])
        link(mix.outputs[0], nodes.get("Material Output").inputs["Surface"])
        m["alpha"] = 1 - transparent
    MATERIALS[name] = m


def palette():
    material("chalk", "f1e9de", 0.88, bump=0.12)
    material("plaster", "eee6db", 0.88, bump=0.12)
    material("ivory", "e7dece", 0.72, bump=0.14)
    material("niche", "d1bfa8", 0.85, bump=0.12)
    material("basalt", "4a4036", 0.72)
    material("oak", (0.84, 0.83, 0.80), 0.46, tex="living-natural-oak", repeat=(1020, 2100), bump=0.2)
    material("edgeOak", "d2ab82", 0.46)
    material("walnut", "bb9a7a", 0.48, tex="living-natural-oak", repeat=(900, 1800), bump=0.23)
    material("veneer", "ead0ab", 0.46, tex="oak-veneer", repeat=(1200, 1550), bump=0.22)
    material("larch", "fff7e5", 0.65, tex="larch", repeat=(2500, 2400), bump=0.27)
    material("deck", "eedec7", 0.54, tex="deck-plank", repeat=(3100, 3000), bump=0.36)
    material("floor", "f1e3d2", 0.47, tex="vinyl-oak", repeat=(2200, 2200), bump=0.33)
    material("stone", "f1e6d6", 0.43, tex="living-warm-stone", repeat=(1950, 2000), bump=0.22)
    material("travertine", (1.14, 1.10, 1.04), 0.56, tex="living-warm-stone", repeat=(1490, 1620), bump=0.26)
    material("linen", "fcf5e8", 0.89, tex="living-boucle-ecru", repeat=(490, 490), bump=0.4)
    material("piping", "b7a58d", 0.86)
    material("sofa", "efe6d9", 0.81, tex="living-boucle-ecru", repeat=(560, 560), bump=0.48)
    material("terracotta", "b56643", 0.82, tex="living-boucle-ecru", repeat=(460, 460), bump=0.4)
    material("olive", "909572", 0.82, tex="living-boucle-ecru", repeat=(470, 470), bump=0.4)
    material("sage", "b1b59a", 0.84, tex="living-boucle-ecru", repeat=(490, 490), bump=0.45)
    material("camel", "d4ad7e", 0.82, tex="living-boucle-ecru", repeat=(470, 470), bump=0.4)
    material("rug", "faf6ee", 0.92, tex="living-wool-sand", repeat=(1250, 1250), bump=0.57)
    for k, c in {
        "iron": "393635",
        "graphite": "48433f",
        "black": "262223",
        "zinc": "9d9787",
        "steel": "817f7d",
        "char": "342720",
        "chamber": "594938",
        "cast": "262324",
        "edge": "514b45",
        "dark": "181717",
        "frame": "28272a",
        "bronze": "714f33",
        "brass": "c59b63",
        "shadow": "3b2b20",
        "paper": "eee2ce",
        "clay": "b46746",
        "teal": "405958",
        "porcelain": "e1d6c3",
        "pot": "e8ddc8",
        "leaf": "647344",
        "forest": "414b39",
        "sageLeaf": "92a268",
        "soil": "747347",
        "deckChair": "727b74",
        "coal": "a03f13",
    }.items():
        metal = 0.68 if k in ["zinc", "steel", "brass", "bronze", "edge"] else 0
        material(k, c, 0.32 if metal or k in ["teal", "porcelain"] else 0.54, metal)
    material("screen", "070711", 0.205, 0.79)
    material("clear", "c9c4bb", 0.21, transparent=0.87)
    material("glass", "33241f", 0.21, 0.12, transparent=0.67)
    material("window", "c2d7ee", 0.14, 0.24, transparent=0.975)
    material("lamp", "ffe7c0", emit=0.56, night=33)
    material("led", "ffca89", emit=5, night=1.8)
    for i, c in enumerate(["e7d6b7", "43594c", "a85c3e", "322f2c", "bda58c", "ede4da", "6f7878", "bb8750"]):
        material("book%d" % i, c, 0.73)
    material("garden", "789359", 0.76)
    material("leafA", "55703a", 0.72)
    material("leafB", "7b914a", 0.72)
    material("kaolin", "dfd3bf", 0.75, bump=0.15)
    material("umber", "8e624c", 0.82, bump=0.16)
    material("moss", "5a6356", 0.56, bump=0.14)
    material("cane", "c49259", 0.46, bump=0.12)
    material("band", "efd1a1", 0.51)
    material("sienna", "ac6040", 0.84, tex="living-boucle-ecru", repeat=(430, 430), bump=0.41)
    material("lagoon", "476264", 0.81, tex="living-boucle-ecru", repeat=(480, 480), bump=0.47)
    material("honey", "ffc486", emit=1.6, night=2.8)


def assign(ob):
    if GROUP not in GROUPS:
        col = bpy.data.collections.new(GROUP)
        SCENE.collection.children.link(col)
        GROUPS[GROUP] = col
    GROUPS[GROUP].objects.link(ob)
    return ob


def mesh(name, verts, faces, mat, bevel=0, segments=3, smooth=False, remesh=False, uv_shift=(0, 0)):
    data = bpy.data.meshes.new(name)
    data.from_pydata([xyz(v) for v in verts], [], faces)
    data.update()
    if remesh:
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.00001)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.to_mesh(data)
        bm.free()
        data.update()
    ob = assign(bpy.data.objects.new(name, data))
    data.materials.append(MATERIALS[mat])
    if mat in UV_SIZE:
        uv = data.uv_layers.new(name="UVMap")
        w, h = UV_SIZE[mat]
        for poly in data.polygons:
            a = max(range(3), key=lambda j: abs(poly.normal[j]))
            u, v = [(1, 2), (0, 2), (0, 1)][a]
            for li in poly.loop_indices:
                p = data.vertices[data.loops[li].vertex_index].co
                uv.data[li].uv = p[u] * 1000 / w + uv_shift[0], p[v] * 1000 / h + uv_shift[1]
    if smooth:
        data.shade_smooth()
    if bevel:
        bev = ob.modifiers.new("Radius", "BEVEL")
        bev.width = bevel / 1000
        bev.segments = segments
        bev.harden_normals = True
        bev.angle_limit = 0.36
        if not smooth:
            normals = ob.modifiers.new("Normals", "WEIGHTED_NORMAL")
            normals.keep_sharp = True
    return ob


def box(name, bounds, mat, r=0, seg=3, **kwargs):
    x, X, y, Y, z, Z = bounds
    assert min(X - x, Y - y, Z - z) > 0, (name, bounds)
    size = ((X - x) / 2, (Y - y) / 2, (Z - z) / 2)
    verts = [
        (a * size[0], b * size[1], c * size[2])
        for c in (-1, 1)
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))
    ]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    ob = mesh(name, verts, faces, mat, r, seg, **kwargs)
    ob.location = xyz(((x + X) / 2, (y + Y) / 2, (z + Z) / 2))
    return ob


def solid(name, poly, y, Y, mat, r=0):
    # Vertical cut in XZ, swept through the room along the plan Y axis.
    n = len(poly)
    verts = [(x, u, z) for u in (y, Y) for x, z in poly]
    faces = [tuple(range(n)), tuple(reversed(range(n, n * 2)))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    return mesh(name, verts, faces, mat, r, remesh=True)


def lathe(name, origin, profile, mat, n=36, scale=(1, 1), smooth=True):
    points = [
        (r * scale[0] * cos(j * 2 * pi / n), r * scale[1] * sin(j * 2 * pi / n), z)
        for r, z in profile
        for j in range(n)
    ]
    end = n * (len(profile) - 1)
    faces = [
        (j + i * n, (j + 1) % n + i * n, (j + 1) % n + (i + 1) * n, j + (i + 1) * n)
        for i in range(len(profile) - 1)
        for j in range(n)
    ]
    faces.extend([tuple(reversed(range(n))), tuple(range(end, end + n))])
    ob = mesh(name, points, faces, mat, smooth=smooth)
    ob.location = xyz(origin)
    return ob


def rod(name, p, q, r, mat, r2=None, n=16):
    v = Vector(q) - Vector(p)
    ob = lathe(name, p, [(r, 0), (r if r2 is None else r2, v.length)], mat, n)
    ob.rotation_euler = v.to_track_quat("Z", "Y").to_euler()
    return ob


def ellipsoid(name, center, sizes, mat, n=24):
    return lathe(
        name,
        center,
        [(max(0.002, cos(pi * (i / n - 0.5))), sizes[2] * sin(pi * (i / n - 0.5))) for i in range(n + 1)],
        mat,
        n,
        sizes[:2],
    )


def lamp(name, pos, watts, color="ffe0bb", diameter=100, target=None, breadth=None, factor=1):
    light = bpy.data.lights.new(name, "AREA" if target else "POINT")
    light.energy, light.color = watts, linear(color)
    ob = assign(bpy.data.objects.new(name, light))
    ob.location = xyz(pos)
    if target:
        ob.rotation_euler = (xyz(target) - xyz(pos)).to_track_quat("-Z", "Y").to_euler()
        light.shape = "DISK" if breadth is None else "RECTANGLE"
        light.size = diameter / 1000
        if breadth is not None:
            light.size_y = breadth / 1000
    else:
        light.shadow_soft_size = diameter / 2000
    NIGHT.append((light, "energy", watts, watts * factor))
    return ob


def rect(r):
    return r["x0"] - ORIGIN_X, r["x1"] - ORIGIN_X, r["y0"] - ORIGIN_Y, r["y1"] - ORIGIN_Y


def ceiling(x):
    return 4850 - abs(x - RIDGE) * 2100 / RIDGE


def architecture():
    box("Oak floor", (-350, WIDTH + 200, -9150, 940, -55, 0), "floor")
    box("West", (-230, 0, -4798, 925, 0, 2750), "chalk")
    box("West return", (-230, 0, -9700, -7048, 0, 2750), "chalk")
    box("West lintel", (-230, 0, -7048, -4798, 2410, 2750), "chalk")
    for y in [-7048, -5923, -4868]:
        box("Side frame", (-190, -90, y, y + 70, 0, 2410), "frame", 2)
    box("West sill", (-190, -90, -7050, -4798, 0, 60), "frame")
    box("West head", (-190, -90, -7050, -4798, 2350, 2410), "frame")
    box("Side glazing", (-138, -132, -7048, -4798, 50, 2350), "window")
    box("East", (WIDTH, WIDTH + 200, -9700, 940, 0, 2750), "chalk")
    box("East foot", (WIDTH - 12, WIDTH, -9100, 0, 0, 64), "ivory", 2)
    box("West foot", (0, 12, -4798, 0, 0, 64), "ivory", 2)
    solid("South", [(0, 0), (WIDTH, 0), (WIDTH, 2750), (RIDGE, 4850), (0, 2750)], -9700, -9500, "chalk")
    for a, b in [(0, RIDGE), (RIDGE, WIDTH)]:
        solid(
            "Vault",
            [(a, ceiling(a)), (b, ceiling(b)), (b, ceiling(b) + 180), (a, ceiling(a) + 180)],
            -9550,
            940,
            "chalk",
        )
        solid(
            "Timber soffit",
            [(a, ceiling(a)), (b, ceiling(b)), (b, ceiling(b) + 180), (a, ceiling(a) + 180)],
            940,
            3507,
            "larch",
        )
    solid("K1", [(0, 0), (WEST, 0), (WEST, ceiling(WEST)), (0, 2750)], 0, 940, "plaster", 2)
    solid(
        "Gable wall",
        [(EAST, 0), (WIDTH, 0), (WIDTH, ceiling(WIDTH)), (RIDGE, 4850), (EAST, ceiling(EAST))],
        FACE,
        940,
        "chalk",
    )
    box("Ring beam", (WEST, EAST, FACE, 940, HEAD, BEAM), "chalk")
    prof = MODEL["profiles"]
    solid(
        "Pitched reveal",
        [(WEST, BEAM), (EAST, MODEL["aperture"]["apexMm"]), (EAST, ceiling(EAST)), (WEST, ceiling(WEST))],
        FACE,
        940,
        "chalk",
    )
    for key in ["pane", "bottom", "diagonal", "upright"]:
        half = 6 if key == "pane" else 50
        solid(
            "O11 " + key,
            [(x - ORIGIN_X, z) for x, z in prof[key]],
            GLASS - half,
            GLASS + half,
            "window" if key == "pane" else "frame",
            1.3,
        )
    for name, p in MODEL["parts"].items():
        if not p["vertices"]:
            continue
        indices = p["indices"]
        tris = [indices[i : i + 3] for i in range(0, len(indices), 3)]
        mesh(name, p["vertices"], tris, p["finish"], remesh=True)
    # TV bay, common to every proposal. Adjacent fronts are split out by design.
    x = (BAY + END) / 2
    z = TV["tv"]["centerElevationMm"]
    w, h = TV["tv"]["widthMm"] / 2, TV["tv"]["heightMm"] / 2
    box("TV cavity", (BAY, END, 96, FACE, 160, 2350), "walnut")
    box("TV plinth", (BAY, END, -1, 96, 0, 35), "walnut", 1)
    box("TV bracket", (x - 440, x + 440, -65, 120, z - 235, z + 235), "dark", 4)
    box("TV slab", (BAY + 35, END - 35, -24, 34, 180, 2360), "stone", 6)
    box("Display", (x - w - 5, x + w + 5, -76, -40, z - h - 5, z + h + 5), "dark", 5)
    box("Panel", (x - w, x + w, -78, -76, z - h, z + h), "screen", 0.8)
    box("Soundbar", (x - 560, x + 560, -107, -25, 490, 555), "black", 12, 5)
    box("Speaker cloth", (x - 555, x + 555, -108, -104, 495, 550), "dark", 1)
    for a in [BAY + 49, END - 49]:
        box("TV backlight", (a - 4, a + 4, 35, 38, 215, 2324), "led")
        lamp("Halo", (a, 49, 1260), 7, "ffcf91", 50, (a, 300, 1260), 1980, 2.1)


def glazing(sill):
    for x in [WEST, EAST - 78]:
        box("O8 jamb", (x, x + 78, GLASS - 45, GLASS + 45, sill, HEAD), "frame", 2)
    for z in [sill, HEAD - 78]:
        box("O8 mullion", (WEST + 78, EAST - 78, GLASS - 45, GLASS + 45, z, z + 78), "frame", 1.6)
    box("O8 fixed pane", (WEST + 76, EAST - 76, GLASS - 6, GLASS + 6, sill + 76, HEAD - 76), "window")
    if sill:
        box("Insulated spandrel", (WEST, EAST, GLASS - 45, 930, 0, sill), "ivory", 1)
        box("Drip edge", (WEST, EAST, GLASS + 45, 958, sill - 29, sill), "frame", 2)


def book(x, y, z, w, h, d, c, lean=0):
    # Recess the paper block and keep a small continuous cloth-covered spine.
    mat = "book%d" % c

    def add(a, b, j, k, m, f):
        ob = box("Volume", (x + a, x + b, y, y + d, z + j, z + k), m, f, 2)
        if lean:
            v = ob.location - xyz((x, y, z))
            ob.rotation_euler.y = radians(lean)
            ob.location = xyz((x, y, z)) + ob.rotation_euler.to_matrix() @ v
        return ob

    add(0, w, 0, h, mat, 1.3)
    for j in [h * 0.17, h * 0.21, h * 0.78]:
        ob = add(w * 0.2, w * 0.8, j, j + 2, "brass" if c in [1, 3] else "paper", 0.4)
        ob.scale.y = 0.008
        ob.location.y -= (d / 2 + 0.5) / 1000


def volumes(x, z, seed, count=7, low=False, depth=85):
    r = random.Random(seed)
    for i in range(count):
        w = r.randint(20, 41)
        h = r.randint(160, 218) if low else r.randint(212, 277)
        lean = 10 if i == count - 1 and seed % 2 else 0
        book(
            x,
            depth + r.uniform(-11, 11),
            z,
            w,
            h,
            r.randint(144, 179),
            r.choice([0, 5, 4, 0, 1, 7, 5, 3, 2, 6]),
            lean,
        )
        x += w + 2
    return x


def magazine(x, y, z, width, depth, thick, c, angle=0):
    for a, b, off, sz, mat in [(0, 2, 0, 0, c), (2, thick - 2, 3, 4, "paper"), (thick - 2, thick, 0, 0, c)]:
        ob = box(
            "Album",
            (x - width / 2 + off, x + width / 2 - off, y - depth / 2, y + depth / 2 - sz, z + a, z + b),
            mat,
            0.65,
        )
        ob.rotation_euler.z = radians(angle)


def ceramic(x, y, z, scale=1, mat="pot", form=0):
    shape = [
        [
            (27, 0),
            (37, 2),
            (54, 14),
            (62, 36),
            (60, 53),
            (51, 72),
            (34, 95),
            (25, 114),
            (24, 131),
            (17, 131),
            (17, 103),
        ],
        [
            (31, 0),
            (38, 2),
            (45, 8),
            (57, 21),
            (62, 38),
            (61, 48),
            (57, 55),
            (55, 51),
            (57, 42),
            (49, 20),
            (26, 8),
        ],
        [(27, 0), (36, 2), (39, 10), (39, 72), (36, 97), (23, 126), (20, 152), (16, 152), (15, 125)],
    ][form]
    lathe("Ceramic", (x, y, z), [(r * scale, h * scale) for r, h in shape], mat, 36)


def leaves(x, y, z, s=1):
    r = random.Random(418)
    for i in range(5):
        a = i * 2 * pi / 5
        h = r.uniform(240, 420)
        p = Vector((x, y, z))
        for j in range(1, 6):
            t = j / 5
            q = xyz((0, 0, 0)) + Vector(
                (x + 180 * s * cos(a) * t**1.5, y + 115 * s * sin(a) * t, z + s * h * t)
            )
            rod("Stem", p, q, 1.7 * s, "forest", n=5)
            if j > 1:
                b = a + (pi * 0.5 if j % 2 == 0 else -0.7)
                delta = Vector((52 * s * cos(b), 52 * s * sin(b), s * r.uniform(-19, 39)))
                ob = ellipsoid(
                    "Leaf",
                    q + delta * 0.58,
                    (15 * s, 2 * s, 32 * s),
                    r.choice(["leaf", "sageLeaf", "forest"]),
                    8,
                )
                ob.rotation_euler = delta.to_track_quat("Z", "Y").to_euler()
            p = q


def panels(x, X, top, texture="oak"):
    box("Cabinet case", (x, X, 21, FACE, 18, top), "shadow", 1)
    box("Toe kick", (x + 15, X - 15, 44, FACE, 0, 55), "shadow", 2)
    for j, (z, Z) in enumerate([(18, 860), (860, 1720), (1720, top)]):
        box(
            "Flush fronts",
            (x + 1.6, X - 1.6, 0, 23, z + 1.5, Z - 1.5),
            texture,
            1.45,
            3,
            uv_shift=(x / 933, j * 0.32),
        )


def reading_tower():
    box("Back", (EAST, BAY, 318, FACE, 0, HEAD), "walnut")
    box("Bookshelf side", (EAST, EAST + 28, 0, 324, 0, HEAD), "oak", 2)
    box("Bookshelf side", (BAY - 28, BAY, 0, 324, 0, HEAD), "oak", 2)
    box("Toe kick", (EAST + 28, BAY - 28, 32, 325, 0, 450), "shadow")
    box("Cabinet", (EAST + 29, BAY - 29, 0, 28, 16, 422), "oak", 2)
    for i, z in enumerate([450, 824, 1198, 1572, 1946, 2320, HEAD]):
        box("Oak shelf", (EAST + 28, BAY - 28, 4, 322, z - 26, z), "oak", 2)
        if i:
            box("Concealed LED", (EAST + 45, BAY - 45, 76, 87, z - 28, z - 26), "led", 0.8)
            lamp(
                "Books light",
                ((EAST + BAY) / 2, 80, z - 36),
                2.3,
                "ffdaae",
                575,
                ((EAST + BAY) / 2, 186, z - 325),
                20,
                1.6,
            )
    volumes(EAST + 47, 450, 49, 10)
    volumes(BAY - 215, 450, 56, 4)
    for j in range(3):
        magazine(2695, 145, 824 + 30 * j, 256, 180, 30, ["book4", "book1", "book5"][j], j * 3 - 2)
    ceramic(2954, 145, 824, 1.61, "pot", 2)
    ceramic(3063, 131, 824, 1.04, "teal")
    volumes(EAST + 45, 1198, 55, 8)
    volumes(BAY - 305, 1198, 52, 7)
    ceramic(2663, 146, 1572, 1.04, "clay", 0)
    leaves(2663, 146, 1682, 0.48)
    volumes(2850, 1572, 61, 7)
    volumes(EAST + 50, 1946, 64, 5)
    ceramic(2932, 138, 1946, 1.65, "porcelain", 1)
    ceramic(2782, 154, 2320, 1.83, "pot", 2)
    ceramic(2950, 149, 2320, 1.45, "clay")


def fill_slope(x, X, y, Y, z, mat, name):
    hi = min(X, 2 * RIDGE - (z - 2750) * RIDGE / 2100)
    if hi <= x:
        return
    poly = [(x, z), (hi, z)]
    if ceiling(hi) > z + 0.01:
        poly.append((hi, ceiling(hi)))
    if x < RIDGE < hi:
        poly.append((RIDGE, 4850))
    poly.append((x, ceiling(x)))
    solid(name, poly, y, Y, mat)


def clean_front(lit=False, slatted=False, treatment=None):
    # Bring the lintel and the wall over the TV to a single face, without
    # covering either aperture or extending the chimney system shaft.
    z = HEAD + 24 if lit else HEAD
    x = 2 * RIDGE - (z - HEAD) * RIDGE / 2100
    if treatment in ("os", "relief"):
        # A narrow oak strip aligned to the cabinet, or pale ribs in the
        # same finish as the wall. Neither crosses the high window.
        box("Soffit", (WEST, EAST, 0, FACE, z, BEAM), "chalk", 1)
        narrow = treatment == "os"
        end = BAY if narrow else WIDTH
        fill_slope(EAST, end, 24, FACE, z, "walnut" if narrow else "chalk", "Rib backing")
        if narrow:
            fill_slope(BAY, WIDTH, 0, FACE, z, "chalk", "Plaster over TV")
        pitch, width = (54, 35) if narrow else (92, 48)
        for a in range(EAST + (pitch - width) // 2, end - width, pitch):
            fill_slope(a, a + width, 0, 24, z, "oak" if narrow else "chalk", "Gable rib")
    elif treatment in ("pas", "polica"):
        if treatment == "pas":
            fill_slope(EAST, END, 0, FACE, BEAM, "chalk", "Plaster above frieze")
            fill_slope(END, WIDTH, 0, FACE, HEAD, "chalk", "Plaster return")
            box("Frieze backing", (WEST, END, 18, FACE, HEAD, BEAM), "oak")
            battens(WEST, END, HEAD, BEAM, 0, 18, 88)
        else:
            fill_slope(EAST, WIDTH, 0, FACE, HEAD, "chalk", "Plaster over TV")
            window_gallery()
    elif slatted:
        # Stop at the right jamb of O11. The reading version starts just
        # above the light reveal and leaves the bookcase open below it.
        box("Soffit", (WEST, EAST, 0, FACE, z, BEAM), "chalk", 1)
        fill_slope(EAST, WIDTH, 26, FACE, z, "walnut", "Dark backing")
        for a in range(EAST + 6, WIDTH - 18, 44):
            fill_slope(a, min(a + 27, WIDTH - 8), 0, 26, z, "oak", "Oak fin")
    else:
        boundary = [(WEST, z), (x, z), (RIDGE, 4850), (EAST, ceiling(EAST)), (EAST, BEAM), (WEST, BEAM)]
        solid("Flush plaster", boundary, 0, FACE, "chalk", 1.3)
    solid(
        "Top return",
        [(WEST, BEAM), (EAST, MODEL["aperture"]["apexMm"]), (EAST, ceiling(EAST)), (WEST, ceiling(WEST))],
        0,
        FACE,
        "chalk",
    )
    if lit:
        box("Light reveal", (WEST, EAST, 42, FACE, HEAD, HEAD + 24), "niche")
        box("Head backing", (EAST, WIDTH - 36, 42, FACE, HEAD, HEAD + 24), "niche")
        box("Cove", (WEST + 32, WIDTH - 90, 26, 40, HEAD + 4, HEAD + 8), "led")
        lamp("Uplight", (3268, 22, HEAD + 13), 28, "ffce89", 5090, (3268, -305, HEAD + 226), 13, 1.25)


def gallery():
    x0 = WEST + 25
    x1 = END
    for z in [HEAD, BEAM - 28]:
        box("Gallery", (x0, x1, 1, FACE, z, z + 25), "oak", 1.9)
    box("Gallery lining", (x0, x1, 304, FACE, HEAD + 24, BEAM - 26), "walnut")
    bays = [x0, (x0 + EAST) / 2, EAST, BAY, 3965, 4731, x1 - 24]
    for i, x in enumerate(bays):
        box("Divider", (x, x + 24, 4, 305, HEAD + 24, BEAM - 26), "oak", 1.7)
        if i == len(bays) - 1:
            break
        X = bays[i + 1]
        box("LED channel", (x + 28, X - 15, 44, 55, BEAM - 30, BEAM - 28), "led")
        lamp(
            "Gallery lighting",
            ((x + X) / 2, 51, BEAM - 42),
            3.7,
            "ffda9f",
            X - x - 82,
            ((x + X) / 2, 141, HEAD + 43),
            25,
            1.7,
        )
        z = HEAD + 25
        if not i:
            ceramic(x + 338, 131, z, 1.14, "clay")
            ceramic(x + 465, 135, z, 0.84, "pot", 2)
            ceramic(x + 697, 134, z, 1.42, "pot", 1)
        elif i == 2 or i == 4:
            volumes(x + 40, z, 40 + i, 6, True)
            ceramic(X - 162, 124, z, 1.35, "clay" if i == 2 else "porcelain", 1)
        elif i == 3:
            volumes(x + 43, z, 35, 13, True)
            volumes(X - 227, z, 44, 5, True)
        else:
            volumes(x + 35, z, i + 7, 10, True)
            for k in range(3):
                magazine(X - 219, 136, z + 26 * k, 248, 184, 26, ["book4", "book3", "book5"][k], k * 2 - 1)


def canopy():
    # Bent horizontal oak leaves rise from the thin beam to the tall part of
    # the gable. The two fixed windows and the pitched return stay exposed.
    steps = 80 if ARGS.web else 148
    xs = [WEST + 18 + (WIDTH - 46 - WEST) * i / steps for i in range(steps + 1)]

    def profile(x, t):
        rise = 146 + 538 * math.exp(-(((x - 3470) / 733) ** 2)) + 188 * math.exp(-(((x - 4790) / 470) ** 2))
        limit = (BEAM if x <= EAST else ceiling(x)) - HEAD
        h = min(rise, limit - 5)
        depth = 98 + 44 * cos(x / 371 - 3 * t) + 67 * sin(pi * t)
        return x, -depth, HEAD + t * h

    for j in range(6):
        vertices, faces = [], []
        for i, x in enumerate(xs):
            low, high = profile(x, j / 6), profile(x, (j + 0.92) / 6)
            vertices.extend([low, (x, 0, low[2]), (x, 0, high[2]), high])
            if i:
                for k in range(4):
                    a, b = (i - 1) * 4 + k, (i - 1) * 4 + (k + 1) % 4
                    faces.append((a, b, b + 4, a + 4))
        end = steps * 4
        faces.extend([(3, 2, 1, 0), (end, end + 1, end + 2, end + 3)])
        mesh("Bent oak ribbon", vertices, faces, "oak" if j % 2 else "veneer", 0.9, remesh=True)
    if not ARGS.web:
        for i in range(40):
            x = WEST + 72 + i * 126
            _, y, z = profile(x, 1)
            lamp(
                "Reflected canopy light", (x, y - 8, z + 35), 0.41, "ffd097", 276, (x, 0, z + 119), factor=2.8
            )


def picture_rail():
    # The projecting cornice hides the roll. A lower guide on each side
    # holds the cloth in front of both the panel and the soundbar.
    box("Head shadow", (WEST + 14, WIDTH - 12, -57, 0, HEAD + 4, HEAD + 21), "bronze", 1.8)
    box("Walnut line", (WEST + 14, WIDTH - 12, -73, 0, HEAD - 52, HEAD + 4), "walnut", 4)
    box("Lintel glow", (WEST + 22, WIDTH - 25, -51, -29, HEAD + 6, HEAD + 12), "led", 1)
    lamp("Gable wash", (3300, -69, HEAD + 16), 18, "ffcc91", 5040, (3300, 0, HEAD + 430), 13, 1.8)
    roller_case(HEAD - 52)


def roller_case(top):
    box("Pelmet", (BAY, END, -200, 0, 2320, top), "walnut", 3)
    box("Blind slot", (BAY + 14, END - 14, -170, -106, 2317, 2320), "shadow")
    for x in (BAY + 9, END - 9):
        box("Bronze guide", (x - 8, x + 8, -156, -127, 277, 2318), "bronze", 2)
        for z in (280, 2311):
            box("Guide bracket", (x - 8, x + 8, -128, 32, z, z + 8), "bronze", 1)
    box("Picture lamp", (BAY + 58, END - 58, -196, -186, 2316, 2320), "led", 1)
    lamp(
        "Art light", ((BAY + END) / 2, -204, 2312), 5, "ffdbb0", 1990, ((BAY + END) / 2, -138, 1050), 25, 2.4
    )


def landscape():
    # Our own layered landscape. Each silhouette is a single planar mesh
    # on the cloth, so the web viewer never needs to fetch an external print.
    colors = ("ecddc6", "ce6c44", "d9bf9f", "c79464", "9b9680", "647268", "304c48", "213735", "484638")
    for i, c in enumerate(colors):
        material("ink%d" % i, c, 0.86, bump=0.1)
    lo, hi, bottom, head = BAY + 15, END - 15, 288, 2320
    width, height = hi - lo, head - bottom

    def layer(color, contour):
        points = [(lo + u * width, -139 - color * 0.72, bottom + v * height) for u, v in contour]
        mesh("Paint", points, [tuple(range(len(points)))], "ink%d" % color)

    box("Roller canvas", (lo, hi, -139, -135, bottom, head), "ink0")
    box("Weighted hem", (lo - 2, hi + 2, -152, -123, bottom - 12, bottom + 9), "bronze", 3)
    layer(
        1,
        [
            (0.697 + 0.123 * cos(i * pi / 40), 0.715 + 0.123 * width / height * sin(i * pi / 40))
            for i in range(80)
        ],
    )

    def hills(color, heights, phase):
        points = []
        for i in range(97):
            u = i / 96
            k = (len(heights) - 1) * u
            j = min(int(k), len(heights) - 2)
            v = heights[j] + (heights[j + 1] - heights[j]) * (1 - cos(pi * (k - j))) / 2
            ripple = sin(29 * u + phase) + 0.4 * sin(76 * u + phase) + 0.25 * cos(203 * u)
            points.append((u, v + 0.006 * ripple))
        layer(color, [(0, 0), (1, 0), *reversed(points)])

    hills(2, [0.61, 0.56, 0.57, 0.64, 0.60, 0.58, 0.52, 0.51, 0.59, 0.63, 0.70], 0)
    hills(3, [0.53, 0.44, 0.445, 0.38, 0.45, 0.46, 0.55, 0.59, 0.56], 3)
    hills(4, [0.54, 0.52, 0.43, 0.39, 0.35, 0.32, 0.30, 0.38, 0.42], 1)
    hills(5, [0.25, 0.28, 0.25, 0.25, 0.30, 0.38, 0.40, 0.48], 4)
    hills(6, [0.36, 0.33, 0.28, 0.21, 0.18, 0.15, 0.14, 0.13], 2)
    hills(7, [0.04, 0.06, 0.11, 0.16, 0.17, 0.21, 0.23], 3)
    for x, y, w in [(0.188, 0.70, 0.023), (0.239, 0.737, 0.018), (0.31, 0.762, 0.013), (0.292, 0.726, 0.010)]:
        layer(
            8,
            [
                (x + w * u, y + w * v)
                for u, v in [
                    (-1, 0.46),
                    (-0.45, 0.39),
                    (0, 0.1),
                    (0.45, 0.4),
                    (1, 0.52),
                    (0.5, 0.24),
                    (0, -0.23),
                    (-0.48, 0.20),
                ]
            ],
        )


def moon_tower():
    # A lit recess at eye level. Its rounded head repeats the window motif.
    mid = (EAST + BAY) / 2
    r = 220
    box("Niche back", (EAST, BAY, 293, FACE, 0, HEAD), "umber")
    for left, right in ((EAST, mid - r), (mid + r, BAY)):
        box("Stone cheek", (left, right, 0, 294, 850, 1770), "kaolin", 2)
    for low, high in ((15, 848), (1770, HEAD)):
        box("Limewashed front", (EAST, BAY, 0, 294, low, high), "kaolin", 2)
    box("Foot", (EAST, BAY, 28, 294, 0, 16), "shadow")
    for sign in (-1, 1):
        arch = [(mid + sign * r, 1770)]
        arch.extend((mid + sign * r * cos(t * pi / 48), 1550 + r * sin(t * pi / 48)) for t in range(25))
        solid("Vaulted niche", arch, 0, 294, "kaolin")
    box("Shelf", (mid - r, mid + r, -6, 293, 848, 876), "travertine", 3)
    ceramic(mid, 148, 876, 2.08, "teal", 2)
    leaves(mid, 148, 1130, 0.91)
    lamp("Pool of light", (mid, 123, 1730), 6, "ffdaac", 140, (mid, 220, 990), factor=2.1)


def battens(x, X, z, Z, y, Y, count):
    pitch = (X - x) / count
    for i in range(count):
        a = x + (i + 0.18) * pitch
        box("Oak batten", (a, a + 0.64 * pitch, y, Y, z, Z), "oak", 1.8)


def reading_cabinet(bottom, count, finish):
    # Keep most of the tower closed. A shelf at the height of the cushion
    # doubles as a continuation of the window seat.
    top = bottom + 374 * count
    box("Inset back", (EAST, BAY, 310, FACE, 0, HEAD), "oak")
    for a in (EAST, BAY - 24):
        box("Side", (a, a + 24, 0, 310, bottom - 24, top), "oak", 1.6)
    closed = [(18, bottom - 24), (top, HEAD)]
    if HEAD - top > 1350:
        closed[-1:] = [(top, 1946), (1946, HEAD)]
    box("Recessed foot", (EAST + 12, BAY - 12, 42, 310, 0, 18), "shadow")
    for z, Z in closed:
        box("Closed case", (EAST, BAY, 23, 310, z, Z), "shadow")
        box("Door", (EAST + 1.5, BAY - 1.5, 0, 23, z + 1.5, Z - 1.5), finish, 1.5)
    for i in range(count + 1):
        z = bottom + 374 * i
        box("Shelf", (EAST + 24, BAY - 24, 2, 310, z - 24, z), "oak", 2)
        if i == count:
            break
        box("Shelf LED", (EAST + 40, BAY - 40, 55, 66, z + 348, z + 350), "led")
        lamp("Niche light", (2848, 60, z + 338), 2.6, "ffdfb6", 573, (2848, 180, z), 16, 1.6)
        if i == 0:
            volumes(EAST + 45, z, 63, 8)
            for j, mat in enumerate(["book4", "book5"]):
                magazine(2986, 148, z + j * 28, 230, 160, 28, mat, j * 4 - 2)
        elif i == 1:
            ceramic(2690, 151, z, 1.45, "pot", 2)
            volumes(BAY - 235, z, 56, 5)
        else:
            volumes(EAST + 45, z, 53, 6)


def reveal_shelves():
    # Turn the shelves toward the reader. A fixed slatted strip hides the
    # ends of the shelves from the sofa, with independent doors to its right.
    split = EAST + 273
    panels(split, BAY, HEAD)
    box("Side niche back", (split - 20, split, 22, FACE, 0, HEAD), "oak")
    box("Screen", (EAST, split, 17, 40, 18, HEAD), "walnut", 1)
    battens(EAST, split, 18, HEAD, 0, 17, 7)
    for z, Z in [(0, 426), (1198, HEAD)]:
        box("Reveal lining", (EAST, split - 20, 40, FACE, z, Z), "oak", 1.5)
    for z in [450, 824, 1198]:
        box("Side shelf", (EAST, split - 20, 40, FACE, z - 24, z), "oak", 2)
        if z == 1198:
            break
        lamp("Side light", (EAST + 42, 238, z + 336), 1.3, "ffdfb6", 90, (EAST + 120, 238, z), 272, 1.6)
    # Spines face -X toward the reader, in order from the window into the room.
    for i, c in enumerate([5, 4, 1, 0, 5, 3, 4]):
        y = 410 - 32 * i
        h = [222, 239, 251, 213][i % 4]
        box("Side book", (EAST + 35, EAST + 206, y - 29, y, 450, 450 + h), "book%d" % c, 1.5)
        box("Spine", (EAST + 34, EAST + 35, y - 23, y - 6, 496, 499), "paper")
    for i, c in enumerate(["book4", "book5", "book1"]):
        magazine(EAST + 129, 252, 824 + i * 27, 170, 234, 27, c, i * 3 - 3)


def window_gallery():
    mid = (WEST + EAST) / 2
    box("Gallery back", (WEST, EAST, 294, FACE, HEAD, BEAM), "oak")
    for z in [HEAD, BEAM - 24]:
        box("Gallery rail", (WEST, EAST, 0, 294, z, z + 24), "oak", 1.8)
    for a in [WEST, mid - 12, EAST - 24]:
        box("Gallery cheek", (a, a + 24, 0, 294, HEAD + 24, BEAM - 24), "oak", 1.8)
    for x in (mid - 462, mid + 462):
        lamp("Reading ledge", (x, 47, BEAM - 36), 3.2, "ffdfb6", 800, (x, 177, HEAD + 24), 22, 1.6)
    volumes(WEST + 54, HEAD + 24, 73, 8, True)
    for i, c in enumerate(["book1", "book5", "book4"]):
        magazine(mid - 245, 142, HEAD + 24 + i * 27, 259, 185, 27, c, i * 2)
    volumes(mid + 34, HEAD + 24, 46, 5, True)
    ceramic(EAST - 262, 140, HEAD + 24, 1.12, "pot", 1)


READING_TOPS = {"police", "police-lamely"}
SHORT_SHELVES = {"os": (450, 2), "pas": (860, 1), "relief": (450, 3)}


def upper(kind):
    top = TV["heightMm"] if kind == "dnes" else HEAD
    front = {
        "nika": "kaolin", "platno": "walnut", "vlna": "moss", "polica": "kaolin", "relief": "kaolin"
    }.get(kind, "oak")
    if kind == "nika":
        moon_tower()
    elif kind in SHORT_SHELVES:
        reading_cabinet(*SHORT_SHELVES[kind], front)
    elif kind == "ostenie":
        reveal_shelves()
    elif kind == "polica":
        panels(EAST, BAY, top, "walnut")
        for z, Z in [(18, 860), (860, 1720), (1720, HEAD)]:
            battens(EAST, BAY, z + 2, Z - 2, -13, 0, 16)
    elif kind not in READING_TOPS:
        panels(EAST, BAY, top, front)
    panels(END, WIDTH, top, front)
    box("Bridge", (BAY, END, 25, FACE, 2325, top), "shadow", 1)
    for i in range(3):
        a = BAY + (END - BAY) * i / 3
        box(
            "TV overpanel",
            (a + 1.3, a + (END - BAY) / 3 - 1.3, 0, 26, 2326, top - 1.4),
            front,
            1.3,
            uv_shift=(i * 0.163, 0.48),
        )
    if kind == "dnes":
        return
    if kind in SHORT_SHELVES or kind in ("polica", "ostenie"):
        clean_front(lit=kind in ("os", "relief"), treatment=kind)
        return
    if kind in ["nika", "platno", "vlna"]:
        clean_front()
        if kind == "platno":
            picture_rail()
        elif kind == "vlna":
            canopy()
        return
    if kind in READING_TOPS:
        clean_front(lit=True, slatted=kind == "police-lamely")
        return
    if kind in ["rovina", "obluk"]:
        clean_front()
        if kind == "obluk":
            # Broad radius at the two upper corners of the lining only.
            rad = 355
            for x, sign in [(WEST, 1), (EAST, -1)]:
                pts = [(x, HEAD)] + [
                    (x + sign * rad * (1 - cos(a * pi / 48)), HEAD - rad + rad * sin(a * pi / 48))
                    for a in range(25)
                ]
                solid("Rounded reveal", pts, 0, FACE, "chalk", 3)
            box("Inner liner", (WEST, EAST, FACE, GLASS - 50, HEAD, HEAD + 13), "ivory")
        return
    if kind == "lamely":
        clean_front(slatted=True)
        for a in range(EAST + 7, BAY - 23, 44):
            box("Reeded door", (a, a + 27, -11, 0, 22, HEAD - 2), "oak", 1.5)
        return
    if kind == "knihy":
        gallery()
    if kind == "dub":
        box("Bulkhead", (WEST + 25, END, 24, FACE, HEAD, BEAM - 3), "shadow")
        for a, b, n in [(WEST + 25, EAST, 3), (EAST, BAY, 1), (BAY, END, 3)]:
            for j in range(n):
                x = a + j * (b - a) / n
                box(
                    "Top cabinet",
                    (x + 1.5, x + (b - a) / n - 1.5, 0, 25, HEAD + 1.5, BEAM - 5),
                    "oak",
                    1.6,
                    uv_shift=(x / 933, 0.52),
                )
        box("Recessed strip", (WEST + 78, EAST - 23, 82, 99, HEAD - 1, HEAD + 1), "led")
        lamp("Window light", ((WEST + EAST) / 2, 105, HEAD - 10), 9, "ffdeae", 1590, (1572, 362, 0), 25, 3)
    # Terminate the rhythm at the pitch. The infill is clipped to the same
    # height as the doors rather than leaving a triangular gap by the ceiling.
    limit = 2 * RIDGE - (BEAM - 3 - HEAD) * RIDGE / 2100
    solid(
        "Scribed return", [(END, HEAD), (2 * RIDGE, HEAD), (limit, BEAM - 3), (END, BEAM - 3)], 1, FACE, "oak"
    )
    solid(
        "Gable liner",
        [(WEST, BEAM), (EAST, MODEL["aperture"]["apexMm"]), (EAST, ceiling(EAST)), (WEST, ceiling(WEST))],
        0,
        FACE,
        "chalk",
    )
    box("Movement joint", (WEST, WEST + 25, 29, FACE, HEAD, BEAM - 3), "niche")


def cushion(name, center, size, mat, tilt=(0, 0, 0), power=0.48, pleats=0.015):
    # A soft superellipsoid with the corners gathered into the upholstery.
    w, d, h = (s / 2 for s in size)
    verts, faces = [], []
    n, k = (24, 16) if ARGS.web else (56, 32)

    def soft(a):
        return math.copysign(abs(a) ** power, a)

    for i in range(k + 1):
        a = (i / k - 0.5) * (pi - 0.00000001)
        for j in range(n):
            b = j * 2 * pi / n
            x = soft(cos(a)) * soft(cos(b))
            y = soft(cos(a)) * soft(sin(b))
            z = soft(sin(a))
            wrinkle = sin(17 * x + 7 * z) * cos(14 * z - 4 * x) * pleats * (abs(z) ** 3 + abs(x) ** 2)
            pull = (1 - abs(x * z) ** 3 * 0.22) if power > 0.36 else 1
            if power > 0.4:
                # The seam curls out at the corners of a loose cushion.
                tuck = abs(x * z)
                crease = (
                    0.042 * sin(x * 21 + z * 2.7) * abs(z) ** 6 + 0.053 * sin(z * 18 + x * 5) * abs(x) ** 7
                )
                verts.append(
                    (
                        x * w * (1 + 0.14 * tuck),
                        y * d * (pull + wrinkle + crease - 0.25 * tuck)
                        + h * (0.047 * x * z + 0.08 * tuck * tuck),
                        z * h * (1.015 + 0.145 * tuck + wrinkle * 0.51),
                    )
                )
            else:
                verts.append((x * w, y * d * (pull + wrinkle), z * h * (1 + wrinkle * 0.4)))
    for i in range(k):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n
            faces.append((a, b, b + n, a + n))
    faces.extend([tuple(reversed(range(n))), tuple(range(n * k, n * (k + 1)))])
    ob = mesh(name, verts, faces, mat, smooth=True)
    ob.location = xyz(center)
    ob.rotation_euler = tuple(map(radians, tilt))
    return ob


def moon_window(dims):
    # A demountable circular mask in front of the rectangular O8. Splitting
    # the outer panel along horizontal radii keeps the inner edge truly round.
    mid, z, r = (WEST + EAST) / 2, dims["center"], dims["diameter"] / 2
    rear, face = GLASS - 75, 574
    assert 2 * r < EAST - WEST - 2 * 78 and dims["sill"] + 78 < z - r < z + r < HEAD - 78
    for end, sign in ((HEAD, 1), (dims["sill"], -1)):
        arc = [(mid + (r + 32) * cos(i * pi / 96), z + sign * (r + 32) * sin(i * pi / 96)) for i in range(97)]
        solid(
            "Mineral moon screen",
            [(WEST, z), (WEST, end), (EAST, end), (EAST, z), *arc],
            face,
            rear,
            "kaolin",
        )

    def ring(name, inside, outside, y, back, mat):
        verts, faces = [], []
        n = 96 if ARGS.web else 192
        for i in range(n):
            a = 2 * pi * i / n
            for rad, depth in ((inside, y), (outside, y), (outside, back), (inside, back)):
                verts.append((mid + rad * cos(a), depth, z + rad * sin(a)))
            for j in range(4):
                p, q = i * 4 + j, i * 4 + (j + 1) % 4
                faces.append((p, q, (q + 4) % (4 * n), (p + 4) % (4 * n)))
        mesh(name, verts, faces, mat, 0.8, 2, remesh=True)

    ring("Deep bronze reveal", r, r + 16, face - 16, rear, "bronze")
    ring("Soft circular light", r + 16, r + 26, face + 4, rear, "honey")
    ring("Brushed reveal edge", r + 26, r + 33, face - 3, rear, "brass")
    if not ARGS.web:
        for i in range(48):
            a = i * 2 * pi / 48
            p = (mid + (r + 19) * cos(a), face - 55, z + (r + 19) * sin(a))
            lamp(
                "Halo on plaster",
                p,
                0.15,
                "ffcc91",
                280,
                (p[0] + 124 * cos(a), face, p[2] + 124 * sin(a)),
                factor=3,
            )


def cane(name, points, radius, finish, closed=False):
    # Parallel-transport the cross section over the curve, including near
    # vertical tangents. Use one swept tube per cane in both renderers.
    points = [Vector(p) for p in points]
    n = len(points)
    m = 6 if ARGS.web else 10
    verts, faces = [], []
    normal = None
    for i, p in enumerate(points):
        a = points[i - 1] if i or closed else p
        b = points[(i + 1) % n] if i + 1 < n or closed else p
        axis = (b - a).normalized()
        if normal is None:
            normal = axis.orthogonal().normalized()
        side = axis.cross(normal).normalized()
        normal = side.cross(axis).normalized()
        for j in range(m):
            angle = 2 * pi * j / m
            verts.append(p + radius * (cos(angle) * normal + sin(angle) * side))
            if i + 1 < n or closed:
                u, v = i * m + j, i * m + (j + 1) % m
                faces.append((u, v, (v + m) % (m * n), (u + m) % (m * n)))
    if not closed:
        faces.extend([tuple(reversed(range(m))), tuple(range((n - 1) * m, n * m))])
    mesh(name, verts, faces, finish, smooth=True)


def suspended_chair(dims):
    # Bifilar suspension on the structural side of the reveal, clear of the
    # decorative soffit. A lower restraint limits the travel toward the pane.
    x = 2018
    radius = dims["basketWidth"] / 2 - 15

    def shell(a, b):
        z = cos(a) * cos(b)
        u, v = sin(a) * cos(b), sin(b)
        # Give the lower third a wider, flatter cradle. A plain ellipsoid
        # narrows below the cushion and cuts through the front of the pad.
        blend = min(1, max(0, (-z - 0.12) / 0.70))
        blend = blend * blend * (3 - 2 * blend)
        length = max(1e-12, (abs(u) ** 3 + abs(v) ** 3) ** (1 / 3))
        scale = length ** (-0.77 * blend)
        return (
            x + radius * u * scale * (1 - 0.155 * max(0, z)),
            134 + 103 * z + (505 + 85 * blend) * v * scale,
            960 + 696 * z,
        )

    def loop(b, r, finish):
        steps = 48 if ARGS.web else 96
        cane("Rattan hoop", [shell(2 * pi * i / steps, b) for i in range(steps)], r, finish, True)

    loop(0, 15, "cane")
    loop(0.066, 8, "band")
    loop(0.19, 7, "cane")
    for j in range(1, 10):
        loop(0.21 + j * 0.132, 5 if j % 3 == 0 else 3.2, "cane")
    # Every second rib curves back through the pole to form the open weave.
    segments = 16 if ARGS.web else 34
    for i in range(18):
        a = i * pi / 18
        cane(
            "Bent cane",
            [shell(a, j * pi / segments) for j in range(segments + 1)],
            5.4 if i % 3 == 0 else 3.6,
            "cane",
        )
    for i in range(24):
        a = i * pi / 12
        cane(
            "Diagonal weave",
            [shell(a + 0.67 * sin(b), b) for b in (j * pi / (segments * 2) for j in range(segments + 1))],
            2.8,
            "band",
        )
    for sign in (-1, 1):
        x1 = x + sign * 171
        # Both mount plates remain inside the ring beam above the O8 reveal.
        box("Anchor", (x1 - 65, x1 + 65, 448, 640, HEAD - 20, HEAD), "bronze", 5)
        rod("Anchor pin", (x1, 517, HEAD - 20), (x1, 517, HEAD - 92), 15, "brass")
        rod("Hanger", (x1, 517, HEAD - 84), (x1, 341, 1758), 9, "bronze")
        rod("Ferrule", (x1, 341, 1758), (x1, 353, 1820), 16, "brass")
        for b in (0.0, 0.606):
            p = shell(sign * 0.52, b)
            rod("Bridle", p, (x1, 341, 1763), 8, "cane")
            ellipsoid("Binding", p, (19, 18, 16), "bronze", 12)
    tie = shell(pi, 0.26)
    rod("Lower restraint", tie, (tie[0], tie[1], 11), 7, "bronze")
    lathe("Restraint plate", (tie[0], tie[1], 0), [(40, 0), (40, 7), (15, 14)], "bronze")
    d, p = dims["deck"], dims["pad"]
    cushion("Inner seat shell", (x, 286, d - 20), (616, 412, 51), "cane", power=0.71)
    cushion("Chair cushion", (x, 282, d + p / 2), (dims["seatWidth"], dims["depth"], p), "linen", power=0.66)
    cushion("Egg back", (x, 446, d + p + 232), (609, 177, 560), "linen", (-10, 0, 0), 0.78)
    cushion("Lichen pillow", (x + 98, 299, d + p + 134), (372, 175, 319), "olive", (-12, 7, -21))
    cushion("Brick bolster", (x - 151, 274, d + p + 88), (272, 138, 178), "sienna", (-15, -4, 19))


def coffee_counter(dims):
    # The desk bridges its own two stone fins, independent of K1 and O8.
    top, depth = dims["counter"], dims["worktopDepth"]
    box("Writing desk", (WEST + 14, EAST - 14, 0, depth, top - 38, top), "travertine", 8, 6)
    for x in [WEST + 50, EAST - 95]:
        box("Stone fin", (x, x + 45, 30, depth - 22, 0, top - 38), "travertine", 5)
    box("Subframe", (WEST + 95, EAST - 95, depth - 92, depth - 44, top - 87, top - 38), "bronze", 4)
    # The stool tucks completely below the counter when not in use.
    x, y = 1980, 232
    r = dims["depth"] / 2
    d, p = dims["deck"], dims["pad"]
    lathe(
        "Turned foot",
        (x, y, 0),
        [
            (173, 0),
            (185, 9),
            (187, 19),
            (180, 34),
            (93, 84),
            (66, 148),
            (64, 227),
            (78, 273),
            (111, 314),
            (181, d - 35),
            (195, d - 25),
            (196, d - 6),
            (191, d),
        ],
        "walnut",
        48,
    )
    lathe("Brass band", (x, y, d - 10), [(196, 0), (197, 1), (197, 7), (196, 8)], "brass", 48)
    lathe(
        "Round cushion",
        (x, y, d),
        [(r - 17, 0), (r - 6, 4), (r, 12), (r, p - 20), (r - 4, p - 10), (r - 15, p - 2), (r * 0.71, p)],
        "sienna",
        48,
    )
    # A thin bronze table light. The spines and cup are clear of the glass.
    x, y = 2320, 360
    lathe(
        "Reading light",
        (x, y, top),
        [(86, 0), (91, 7), (89, 13), (27, 16), (15, 29), (11, 50), (11, 318), (24, 326)],
        "brass",
    )
    lathe(
        "Dome",
        (x, y, top + 299),
        [(134, 0), (132, 23), (120, 53), (97, 81), (63, 100), (18, 109)],
        "teal",
        48,
    )
    lathe("Frosted lens", (x, y, top + 294), [(127, 0), (130, 5)], "honey", 48)
    lamp("Desk glow", (x, y, top + 282), 2.4, "ffe2b7", 180, (x - 115, y - 70, top), factor=2.2)
    magazine(1920, 251, top, 269, 312, 17, "book1", -9)
    rod("Pen", (1912, 163, top + 22), (1865, 301, top + 22), 5, "brass")
    lathe("Saucer", (1660, 185, top), [(58, 0), (79, 8), (80, 12), (57, 6)], "teal")
    cup(1660, 185, top + 6, "porcelain", -0.4)


def bench(kind):
    dims = STUDY["seats"][kind]
    sill, deck, pad, depth = [dims[k] for k in ("sill", "deck", "pad", "depth")]
    glazing(sill)
    if kind == "sklo":
        return
    if kind == "kreslo":
        suspended_chair(dims)
        return
    if kind == "pult":
        coffee_counter(dims)
        return
    if kind == "mesiac":
        moon_window(dims)
    back = GLASS - 45
    seat0 = WEST + OPENING["end"]
    edge = 548 if kind == "vyska" else back
    box("Masonry", (WEST, EAST, 16, back, 0, deck - 39), "plaster", 2)
    box("Floating shadow", (WEST + 3, EAST - 3, 36, back, deck - 39, deck - 32), "basalt", 2)
    box("Mineral seat", (WEST, EAST, 0, edge, deck - 32, deck), "travertine", 4, 5)
    if sill > deck:
        box("Raised parapet", (WEST, EAST, edge, back, deck - 39, sill - 29), "plaster", 2)
        box("Window ledge", (WEST, EAST, edge, back, sill - 29, sill), "travertine", 3)
    if kind == "kamen":
        ceramic(EAST - 180, 535, deck, 2.4, "pot", 2)
        leaves(EAST - 180, 535, deck + 270, 1.14)
        return
    x = (seat0 + EAST - 8) / 2
    fabric = {"salvia": "sage", "mesiac": "lagoon"}.get(kind, "linen")
    cushion(
        "Padded seat",
        (x, 12 + depth / 2, deck + pad / 2),
        (EAST - 8 - seat0, depth, pad),
        fabric,
        power=0.18,
        pleats=0.004,
    )
    # Back cushions stay at the TV end. The whole west end remains mineral.
    level = deck + pad
    if kind == "mesiac":
        cushion("Side back", (2368, 334, level + 190), (177, 413, 408), "lagoon", (0, 8, 2), 0.31)
        cushion("Sun pillow", (2193, 322, level + 143), (277, 170, 317), "sienna", (-12, -6, -42))
        cushion("Stone pillow", (2019, 424, level + 155), (365, 162, 339), "linen", (-12, 4, -10))
    elif kind == "vyska":
        cushion("Linen back", (x, 517, level + 186), (855, 164, 407), "camel", (-13, 0, 0), 0.34)
        cushion("Lumbar", (2196, 347, level + 129), (455, 177, 280), "terracotta", (-16, -4, -12))
    elif kind == "salvia":
        cushion("Sage back", (x, 576, level + 150), (861, 215, 334), "sage", (-13, 0, 0), 0.32)
        cushion("Natural linen", (2274, 345, level + 188), (403, 187, 426), "linen", (-17, 5, -23))
        cushion("Ochre cushion", (1898, 383, level + 117), (335, 164, 265), "camel", (-11, -9, 4))
    else:
        cushion("Reading back", (2233, 547, level + 201), (416, 197, 440), "camel", (-16, 4, -21))
        cushion("Small bolster", (2065, 389, level + 156), (458, 162, 326), "olive", (-15, -9, -8))
        cushion("Lumbar cushion", (1798, 534, level + 158), (337, 172, 349), "linen", (-12, -7, 7))
    if kind == "lan":
        magazine(1762, 202, level, 212, 275, 22, "book4", 9)
        magazine(1773, 195, level + 22, 201, 246, 20, "book3", -3)
    if kind == "salvia":
        for i in range(2):
            left = seat0 + i * 457
            box("Oak apron", (left, left + 453, 0, 16, 32, deck - 42), "oak", 2)
            box("Brass trim", (left + 176, left + 276, -6, 0, deck - 64, deck - 59), "brass", 2)


def cup(x, y, z, c="teal", angle=0):
    lathe("Cup", (x, y, z), [(28, 0), (33, 4), (43, 64), (44, 76), (41, 77), (39, 75), (36, 59), (26, 6)], c)
    lathe("Coffee", (x, y, z + 62), [(38, 0), (38, 1)], "shadow")
    for j in range(10):

        def p(a):
            k = 39 + 28 * sin(a * pi / 10)
            return x + k * cos(angle), y + k * sin(angle), z + 44 + 22 * cos(a * pi / 10)

        rod("Handle", p(j), p(j + 1), 4.4, c, n=8)


def dining():
    x, X, y, Y = rect(MODEL["table"])
    center = (x + X) / 2
    box("Table", (x, X, y, Y, 709, 760), "oak", 12, 5)
    for u in [x + 58, X - 58]:
        for v in [y + 75, Y - 75]:
            box("Leg", (u - 33, u + 33, v - 33, v + 33, 0, 740), "walnut", 6)
    for a in MODEL["chairs"]:
        left, r, b, t = rect(a)
        sign = -1 if left < x else 1
        back = (left if sign < 0 else r) + sign * 83
        mid = (left + r) / 2 + sign * 64
        box("Seat frame", (mid - 210, mid + 210, b + 14, t - 14, 371, 404), "walnut", 9)
        box("Chair cushion", (mid - 211, mid + 211, b + 12, t - 12, 400, 456), "linen", 24, 5)
        for u in [b + 31, t - 31]:
            rod("Back leg", (back + sign * 5, u, 0), (back + sign * 28, u, 850), 17, "walnut", 23)
            rod("Leg", (mid - sign * 219, u, 0), (mid - sign * 176, u, 404), 15, "walnut", 22)
        box(
            "Backrest", (back - 1 + sign * 21, back + 38 + sign * 21, b + 9, t - 9, 577, 852), "walnut", 13, 5
        )
        box(
            "Woven back",
            (back + 17 + sign * 21 - sign * 18, back + 21 + sign * 21 - sign * 18, b + 35, t - 35, 605, 826),
            "sofa",
            1.9,
        )
    ceramic(center - 63, y + 543, 760, 1.38)
    leaves(center - 63, y + 543, 892, 0.92)
    ceramic(center + 15, y + 1030, 760, 2.15, "teal", 1)
    cup(center + 193, Y - 418, 760, "teal", -0.68)
    cup(center + 22, Y - 278, 760, "porcelain", 0.48)
    for u in [(y + Y) / 2 - 500, (y + Y) / 2 + 500]:
        v = ceiling(center)
        rod("Cord", (center, u, 2300), (center, u, v), 4, "black", n=8)
        rod("Ceiling fixing", (center, u, v - 37), (center, u, v + 10), 43, "bronze")
        lathe(
            "Shade",
            (center, u, 2080),
            [(235, 0), (242, 4), (240, 9), (120, 193), (106, 209), (88, 218), (17, 220), (16, 245), (6, 246)],
            "bronze",
            56,
        )
        ellipsoid("Opal glass", (center, u, 2090), (115, 115, 96), "lamp", 28)
        lamp("Pendant", (center, u, 1951), 14, "ffcd92", 162, (center, u, 842), factor=5.5)


def lounge():
    sofa = MODEL["sofa"]
    x, X, y, Y = rect(sofa["mainRectMm"])
    u, U, v, V = rect(sofa["chaiseRectMm"])
    box("Rug", (*rect(MODEL["rugRectMm"]), 0, 16), "rug", 7, 4)
    for left, r, t in [(x, x + 900, Y), (x + 900, u, Y), (u, U, V)]:
        box("Sofa base", (left + 15, r - 15, y + 15, t - 15, 44, 260), "sofa", 51, 6)
        cushion(
            "Cushion",
            ((left + r) / 2, (y + 215 + t) / 2, 336),
            (r - left - 7, t - y - 215, 188),
            "sofa",
            power=0.21,
            pleats=0.005,
        )
        box("Sofa back", (left + 12, r - 12, y, y + 262, 175, 728), "sofa", 78, 8)
        cushion(
            "Sofa backrest",
            ((left + r) / 2, y + 340, 574),
            (r - left - 35, 268, 491),
            "sofa",
            (-12, 0, 0),
            0.35,
        )
    box("Sofa side", (U - 220, U, y + 105, V, 140, 668), "sofa", 64, 8)
    box("Arm", (x, x + 225, y + 35, Y, 173, 601), "sofa", 58, 7)
    for j, (u, v, c) in enumerate(
        [(U - 348, V - 573, "camel"), (U - 488, V - 851, "olive"), (U - 370, V - 1232, "linen")]
    ):
        cushion("Pillow", (u, v, 610), (485, 205, 490 if j != 1 else 365), c, (-14, j * 7, -66 + j * 7))
    box("Throw", (x + 270, x + 782, y + 53, Y - 36, 427, 459), "terracotta", 15)
    for j in range(5):
        cushion(
            "Knit",
            (x + 324 + j * 94, y + 520, 468),
            (103, 1175, 53),
            "camel" if j == 3 else "terracotta",
            power=0.48,
        )
    for n, t in enumerate(MODEL["coffeeTables"]):
        x, y = t["centerMm"]["x"] - ORIGIN_X, t["centerMm"]["y"] - ORIGIN_Y
        z, r = t["topElevationM"] * 1000, t["diameterM"] * 500
        rod("Base", (x, y, 16), (x, y, z - 52), t["pedestalDiameterM"] * 500, "walnut", n=48)
        lathe(
            "Coffee table",
            (x, y, z),
            [(r - 12, -56), (r, -48), (r, -8), (r - 6, -1), (r - 10, 0)],
            "oak" if n else "travertine",
            56,
            (t["scaleX"], t["scaleZ"]),
        )
        if n:
            cup(x + 67, y + 32, z, "teal", 0.6)
        else:
            magazine(x - 14, y - 75, z, 280, 346, 35, "book1", -9)
            magazine(x - 3, y - 65, z + 35, 276, 311, 25, "book4", 3)


def terrace():
    box("Lawn", (-24000, 24000, 3437, 31000, -460, -146), "garden")
    box("Terrace", (-390, WIDTH + 310, 940, 3437, -119, -27), "deck", 3)
    for pier in MODEL["wall"]["portalFrame"]["supportsMm"]:
        box(
            "Support",
            (
                pier["startXmm"] - ORIGIN_X,
                pier["endXmm"] - ORIGIN_X,
                pier["startYmm"] - ORIGIN_Y,
                pier["endYmm"] - ORIGIN_Y,
                -146,
                2750,
            ),
            "ivory",
            3,
        )
    solid("West soffit", [(-503, 2690), (0, 2690), (0, 2830), (-503, 2830)], 940, 3507, "larch")
    box("Side garden", (-18000, -390, -8200, 3437, -490, -146), "garden")
    box("Garden walk", (-3720, -390, 910, 3437, -140, -36), "deck", 2)
    for off in [570, 1550]:
        box("Outdoor base", (728 + off, 1643 + off, 1860, 2610, 70, 275), "deckChair", 51, 4)
        box("Outdoor cushion", (723 + off, 1640 + off, 1850, 2540, 266, 377), "sofa", 47, 5)
        box("Outdoor back", (735 + off, 1637 + off, 2470, 2675, 169, 697), "deckChair", 63, 6)
        for x in [810 + off, 1565 + off]:
            rod("Pin", (x, 1945, -28), (x, 1945, 141), 26, "frame")
    for x in [1315, 3179]:
        box("Outdoor arm", (x - 55, x + 55, 1876, 2565, 154, 550), "deckChair", 41)
    r = random.Random(26)
    if ARGS.web:
        return
    if ARGS.garden:
        for ob in GROUPS[GROUP].objects:
            ob.hide_render = ob.name != "Lawn"
    with bpy.data.libraries.load(str(ASSETS / "shrub_02/shrub_02_1k.blend"), link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n.endswith("_LOD1")]
    sys.path.insert(0, str(HERE.parent))
    from materials import make_hedge_material

    hedge = make_hedge_material(ASSETS)
    for shrub in dst.objects:
        for i in range(len(shrub.data.materials)):
            shrub.data.materials[i] = hedge
    for j in range(68):
        shrub = r.choice(dst.objects)
        copy = shrub.copy()
        z = [v.co.z for v in shrub.data.vertices]
        size = r.uniform(1.53, 1.92) / (max(z) - min(z))
        copy.location = xyz((-6490 + j * 192, 5450 + 510 * (j % 2), -215 - min(z) * size * 1000))
        copy.rotation_euler.z = r.uniform(-pi, pi)
        copy.scale = (size,) * 3
        assign(copy)
    path = ASSETS / "tree_small_02/tree_small_02_1k.blend"
    with bpy.data.libraries.load(str(path), link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n == "tree_small_02_LOD1"]
    tree = dst.objects[0]
    z = [v.co.z for v in tree.data.vertices]
    for i in range(28):
        copy = tree.copy()
        size = r.uniform(2.58, 4.76) / (max(z) - min(z))
        copy.location = xyz((r.uniform(-7800, 8400), r.uniform(8930, 19200), -296 - min(z) * size * 1000))
        copy.rotation_euler.z = r.uniform(-pi, pi)
        copy.scale = (size,) * 3
        assign(copy)


def daylight():
    world = bpy.data.worlds.new("Sky")
    SCENE.world = world
    world.use_nodes = True
    nodes = world.node_tree.nodes
    env = nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(str(PUBLIC / "assets/environment/suburban-field-01-4k.jpg"))
    sky = nodes.get("Background")
    world.node_tree.links.new(env.outputs["Color"], sky.inputs["Color"])
    NIGHT.append((sky.inputs["Strength"], "default_value", 9.72, 0.25))
    sun = bpy.data.lights.new("Morning", "SUN")
    sun.angle = radians(2.7)
    sun.color = linear("fff0d4")
    ob = assign(bpy.data.objects.new("Sun", sun))
    ob.rotation_euler = Vector((0.55, -1.6, -0.735)).to_track_quat("-Z", "Y").to_euler()
    NIGHT.append((sun, "energy", 12.5, 0.015))
    # Diffuse illumination from the two main exterior openings and the kitchen.
    lamp("Terrace skylight", (1610, 1065, 1690), 356, "d7eaff", 1660, (3070, -2697, 962), 2700, 0.04)
    lamp("Side light", (-281, -5932, 1368), 227, "f0f3ff", 2050, (2673, -2861, 980), 1980, 0.04)
    lamp("Kitchen bounce", (3304, -6887, 2380), 77, "eff6ff", 3340, (3100, -95, 1460), 1950, 0.64)
    lamp("Ceiling bounce", (3391, -2997, 2760), 105, "fffbf6", 1870, (3397, -2544, 4510), 1860, 0.54)


# The camera stays level. Shift, rather than pitch, keeps jambs vertical.
CAMERAS = {
    "celok": ((2480, -5650, 1610), (2920, 0), 25, 0.017),
    "stit": ((2997, -6700, 1900), (2997, 0), 29, 0.070),
    "detail": ((2500, -1590, 1130), (1465, 0), 22.5, -0.043),
    "bok": ((1100, -895, 1100), (2025, 0), 23, -0.073),
    "pohovka": ((4325, -3190, 1150), (2400, 0), 18.6, 0.068),
    "vecer": ((2480, -5650, 1610), (2920, 0), 25, 0.017),
}


def garden():
    """Only the distant planting is a panorama. The terrace itself stays 3D."""
    terrace()
    daylight()
    for item, prop, day, _ in NIGHT:
        setattr(item, prop, day)
    cam = bpy.data.cameras.new("Garden")
    cam.type = "PANO"
    cam.panorama_type = "EQUIRECTANGULAR"
    cam.longitude_min, cam.longitude_max = radians(-100), radians(100)
    cam.latitude_min, cam.latitude_max = radians(-40), radians(60)
    ob = bpy.data.objects.new("Garden", cam)
    SCENE.collection.objects.link(ob)
    SCENE.camera = ob
    ob.location = xyz((1572, 1850, 1450))
    ob.rotation_euler = Vector((0, 1, 0)).to_track_quat("-Z", "Y").to_euler()
    SCENE.render.resolution_y = ARGS.width // 2
    SCENE.view_settings.exposure = -1.42
    SCENE.render.image_settings.file_format = "JPEG"
    SCENE.render.image_settings.quality = 91
    SCENE.render.filepath = str(BUILD / "garden.jpg")
    bpy.ops.render.render(write_still=True)


def generate():
    global GROUP
    palette()
    if ARGS.garden:
        return garden()
    architecture()
    lounge()
    dining()
    terrace()
    daylight()
    concepts = STUDY["concepts"]
    designs = list(concepts) if ARGS.designs == "all" or ARGS.web else ARGS.designs.split(",")
    for d in designs:
        top, seat = concepts[d]["top"], concepts[d]["seat"]
        if top in READING_TOPS and "reading-tower" not in GROUPS:
            GROUP = "reading-tower"
            reading_tower()
        if "top-" + top not in GROUPS:
            GROUP = "top-" + top
            upper(top)
        if "seat-" + seat not in GROUPS:
            GROUP = "seat-" + seat
            bench(seat)
    if "top-platno" in GROUPS and not ARGS.uncover:
        GROUP = "art"
        landscape()
    if ARGS.web:
        # A compact cassette fits even the original, lower TV cabinet.
        # It is only shown when adding the canvas to another treatment.
        GROUP = "cassette"
        roller_case(2490)
        sys.path.insert(0, str(HERE))
        from realtime import write_web_scene

        write_web_scene(GROUPS, BUILD, SCENE)
        return
    cam = bpy.data.cameras.new("Study")
    ob = bpy.data.objects.new("Study", cam)
    SCENE.collection.objects.link(ob)
    SCENE.camera = ob
    cam.clip_end = 200
    cam.sensor_width = 36
    for d in designs:
        for key, col in GROUPS.items():
            top = concepts[d]["top"]
            visible = key in ("base", "top-" + top, "seat-" + concepts[d]["seat"])
            show_tower = key == "reading-tower" and top in READING_TOPS
            col.hide_render = not (visible or show_tower or key == "art" and top == "platno")
        for view in CAMERAS if ARGS.views == "all" else ARGS.views.split(","):
            if view == "bok" and top != "ostenie":
                continue
            suffix = "-tv" if ARGS.uncover else ""
            dest = BUILD / (d + "-" + view + suffix + ARGS.suffix + ".png")
            if ARGS.skip and dest.is_file():
                continue
            start = time.perf_counter()
            eye, target, lens, shift = CAMERAS[view]
            ob.location = xyz(eye)
            ob.rotation_euler = (xyz((*target, eye[-1])) - ob.location).to_track_quat("-Z", "Y").to_euler()
            cam.lens, cam.shift_y = lens, shift
            dark = view == "vecer"
            for item, prop, day, night in NIGHT:
                setattr(item, prop, night if dark else day)
            SCENE.view_settings.exposure = -1.58 if dark else -1.67
            SCENE.render.filepath = str(dest)
            bpy.ops.render.render(write_still=True)
            print("RENDERED", dest.name, round(time.perf_counter() - start, 2), flush=True)


if __name__ == "__main__":
    generate()
