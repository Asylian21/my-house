"""Shared printed dial and backlit boiler controller artwork for room 1.07."""

import math
from pathlib import Path


HERE = Path(__file__).resolve().parent
ATLAS = HERE / "interior-textiles-assets" / "utility-instruments.png"
SIZE = (1024, 512)
REGIONS = {"lcd": (16, 128, 608, 370), "gauge": (624, 64, 1008, 448)}


def uv_rect(role):
    """Return UV0 left, top, right, bottom at the centres of the edge texels."""
    x0, y0, x1, y1 = REGIONS[role]
    w, h = SIZE
    return (x0 + .5) / w, (y0 + .5) / h, (x1 - .5) / w, (y1 - .5) / h


def make_material(u, folder):
    """Create the stage-local opaque material; both faces share one streamed sample."""
    tools = u.AssetToolsHelpers.get_asset_tools()
    task = u.AssetImportTask()
    for key, value in dict(filename=str(ATLAS), destination_path=folder,
                           destination_name="T_UtilityInstruments", automated=True,
                           replace_existing=False, save=False, factory=u.TextureFactory()).items():
        task.set_editor_property(key, value)
    tools.import_asset_tasks([task])
    texture, = task.get_objects()
    texture.set_editor_property("srgb", True)
    texture.set_editor_property("compression_no_alpha", False)
    texture.set_editor_property("mip_gen_settings", u.TextureMipGenSettings.TMGS_FROM_TEXTURE_GROUP)
    if not u.EditorAssetLibrary.save_loaded_asset(texture, False):
        raise RuntimeError("Could not save the utility instrument atlas")

    material = tools.create_asset("M_UtilityInstruments", folder, u.Material, u.MaterialFactoryNew())
    lib = u.MaterialEditingLibrary
    sample = lib.create_material_expression(material, u.MaterialExpressionTextureSample, -720, -100)
    sample.set_editor_property("texture", texture)
    sample.set_editor_property("sampler_type", u.MaterialSamplerType.SAMPLERTYPE_COLOR)
    sample.set_editor_property("desc", "Gauge enamel and LCD face, inverse backlight in A")
    mask = lib.create_material_expression(material, u.MaterialExpressionOneMinus, -510, 150)
    gain = lib.create_material_expression(material, u.MaterialExpressionMultiply, -300, 140)
    gain.set_editor_property("const_b", .32)
    emission = lib.create_material_expression(material, u.MaterialExpressionMultiply, -95, 120)
    rough = lib.create_material_expression(material, u.MaterialExpressionLinearInterpolate, -275, 370)
    rough.set_editor_property("const_a", .41)
    rough.set_editor_property("const_b", .24)
    connections = [
        (sample, "A", mask, ""),
        (mask, "", gain, "A"),
        (gain, "", emission, "A"),
        (sample, "RGB", emission, "B"),
        (mask, "", rough, "Alpha"),
    ]
    if not all(lib.connect_material_expressions(*link) for link in connections):
        raise RuntimeError("Could not connect utility instrument material inputs")
    outputs = [(sample, "RGB", u.MaterialProperty.MP_BASE_COLOR),
               (emission, "", u.MaterialProperty.MP_EMISSIVE_COLOR),
               (rough, "", u.MaterialProperty.MP_ROUGHNESS)]
    if not all(lib.connect_material_property(*link) for link in outputs):
        raise RuntimeError("Could not connect utility instrument surface")
    if lib.recompile_material(material) or not u.EditorAssetLibrary.save_loaded_asset(material, False):
        raise RuntimeError("Utility instrument material failed to compile or save")
    return material


def make_atlas():
    """Rebuild the shipped artwork with Pillow, independently of Unreal's Python."""
    from PIL import Image, ImageDraw, ImageFont

    # Draw at double resolution for smooth ticks and curved icon strokes.
    scale = 2
    lcd = Image.new("RGB", (592 * scale, 242 * scale))
    draw = ImageDraw.Draw(lcd)

    def points(coords):
        return tuple(round(c * scale) for c in coords)

    def line(vertices, fill, width=2):
        draw.line([points(pt) for pt in vertices], fill=fill, width=width * scale, joint="curve")

    def stroke_ellipse(limits, ink, width=3, fill=None):
        draw.ellipse(points(limits), outline=ink, width=width * scale, fill=fill)

    def label(x, y, content, size, color, bold=False, anchor="lm"):
        fontname = "Arial Bold.ttf" if bold else "Arial.ttf"
        font = ImageFont.truetype(str(Path("/System/Library/Fonts/Supplemental") / fontname), size * scale)
        draw.text(points((x, y)), content, fill=color, font=font, anchor=anchor)

    for y in range(lcd.height):
        progress = y / lcd.height
        color = (round(24 - 6 * progress), round(65 - 13 * progress), round(92 - 13 * progress))
        draw.line((0, y, lcd.width, y), fill=color)
    header = (28, 63, 85)
    rule = (102, 143, 157)
    bright = (214, 235, 233)
    secondary = (173, 204, 210)
    draw.rectangle(points((0, 0, 592, 61)), fill=header)
    line([(0, 61), (592, 61)], rule, 2)
    label(27, 30, "Voľba paliva", 35, bright, bold=True)
    for y in (21, 31, 41):
        line([(544, y), (564, y)], secondary, 2)

    # A split log and three pellets identify the two choices on the source fuel controller.
    line([(45, 126), (73, 102), (94, 106), (66, 129)], secondary, 3)
    line([(94, 106), (94, 124), (65, 148)], secondary, 3)
    line([(77, 114), (85, 108)], secondary, 2)
    stroke_ellipse((42, 122, 68, 150), secondary, 3)
    stroke_ellipse((50, 131, 59, 141), secondary, 2)
    label(110, 123, "Drevo", 39, bright)
    line([(295, 83), (295, 166)], rule, 2)
    for x, y in [(328, 113), (346, 126), (322, 139)]:
        line([(x + 1, y + 5), (x + 17, y - 9)], secondary, 3)
        line([(x + 10, y + 13), (x + 26, y - 1)], secondary, 3)
        draw.arc(points((x + 15, y - 10, x + 27, y + 1)), 205, 53, fill=secondary, width=3 * scale)
        stroke_ellipse((x, y + 2, x + 12, y + 14), secondary, 2)
    label(386, 123, "Pelety", 39, bright)
    draw.rectangle(points((0, 183, 592, 242)), fill=(18, 46, 67))
    line([(0, 183), (592, 183)], rule, 2)
    line([(47, 204), (47, 214), (28, 214), (35, 207)], secondary, 2)
    line([(28, 214), (35, 221)], secondary, 2)
    label(62, 212, "Späť", 25, secondary)
    label(516, 212, "Vybrať", 25, secondary, anchor="rm")
    line([(538, 212), (545, 219), (560, 203)], secondary, 3)

    # The printed scale has no operating readings; the free-standing pointer is geometry.
    dial = Image.new("RGB", (384 * scale, 384 * scale), (211, 211, 201))
    draw = ImageDraw.Draw(dial)
    for radius in range(192, 0, -1):
        falloff = (radius / 192) ** 2
        color = tuple(round(channel - 12 * falloff) for channel in (224, 224, 212))
        draw.ellipse(points((192 - radius, 192 - radius, 192 + radius, 192 + radius)), fill=color)
    stroke_ellipse((5, 5, 379, 379), (151, 153, 145), 1)
    ink = (45, 48, 47)
    for i in range(49):
        angle = math.radians(135 + i * 270 / 48)
        length, width = (20, 4) if i % 6 == 0 else (13, 3) if i % 3 == 0 else (7, 2)
        v = math.cos(angle), math.sin(angle)
        line([(192 + (170 - offset) * v[0], 192 + (170 - offset) * v[1])
              for offset in (0, length)], ink, width)
    label(192, 119, "°C", 34, ink, bold=True, anchor="mm")

    # Nonzero alpha preserves every printed pixel through PNG import. A=255 disables all
    # emission on the enamel face, while A=32 permits the modest blue LCD backlight.
    atlas = Image.new("RGB", SIZE)
    alpha = Image.new("L", SIZE, 255)
    for role, bitmap, value in [("lcd", lcd, 32), ("gauge", dial, 255)]:
        x0, y0, x1, y1 = REGIONS[role]
        w, h = x1 - x0, y1 - y0
        tile = bitmap.resize((w, h), Image.Resampling.LANCZOS)
        # Continue the nearest edge colors to the atlas border; avoid dark lower mips.
        bounds = (0, 0, 616, 512) if role == "lcd" else (616, 0, 1024, 512)
        left, top, right, bottom = bounds
        for src, dest in [
            ((0, 0, w, 1), (x0, top, x1, y0)),
            ((0, h - 1, w, h), (x0, y1, x1, bottom)),
            ((0, 0, 1, h), (left, y0, x0, y1)),
            ((w - 1, 0, w, h), (x1, y0, right, y1)),
            ((0, 0, 1, 1), (left, top, x0, y0)),
            ((w - 1, 0, w, 1), (x1, top, right, y0)),
            ((0, h - 1, 1, h), (left, y1, x0, bottom)),
            ((w - 1, h - 1, w, h), (x1, y1, right, bottom)),
        ]:
            edge = tile.crop(src).resize((dest[2] - dest[0], dest[3] - dest[1]), Image.Resampling.NEAREST)
            atlas.paste(edge, dest[:2])
        atlas.paste(tile, (x0, y0))
        alpha.paste(value, bounds)
    atlas.putalpha(alpha)
    ATLAS.parent.mkdir(exist_ok=True)
    atlas.save(ATLAS, optimize=True)


if __name__ == "__main__":
    make_atlas()
