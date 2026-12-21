"""Build a self-contained glTF for the study only. No plugin or Blender install
is needed to serve it. Organise independently selectable parts by scene node,
batch by texture, and precompute a soft contact term for the orbit viewer."""

from collections import defaultdict
from functools import lru_cache
import json
from math import cos, sin, sqrt, radians
from pathlib import Path
import struct
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


class Document:
    def __init__(self):
        self.body = bytearray()
        self.data = {
            "asset": {"version": "2.0", "generator": "DOM • Living room study"},
            "scene": 0,
            "scenes": [{"nodes": []}],
            "nodes": [],
            "meshes": [],
            "extensionsUsed": ["KHR_materials_unlit"],
            "materials": [],
            "accessors": [],
            "bufferViews": [],
            "images": [],
            "textures": [],
        }

    def add(self, table, row):
        entries = self.data[table]
        entries.append(row)
        return len(entries) - 1

    def buffer_view(self, payload):
        offset = len(self.body)
        self.body.extend(payload)
        self.body.extend(b"\0" * (-len(self.body) % 4))
        return self.add("bufferViews", {"buffer": 0, "byteOffset": offset, "byteLength": len(payload)})

    def accessor(self, values, n, typ, limits=False):
        code = {5121: "B", 5123: "H", 5125: "I", 5126: "f"}[typ]
        pack = struct.Struct("<" + str(n) + code).pack
        view = self.buffer_view(b"".join(pack(*row) for row in values))
        entry = {
            "bufferView": view,
            "componentType": typ,
            "count": len(values),
            "type": ["", "SCALAR", "VEC2", "VEC3", "VEC4"][n],
        }
        if limits:
            entry["min"] = [min(col) for col in zip(*values)]
            entry["max"] = [max(col) for col in zip(*values)]
        if typ == 5121 or typ == 5123 and n == 2:
            entry["normalized"] = True
        return self.add("accessors", entry)

    @lru_cache(maxsize=None)
    def material(self, texture, alpha):
        pbr = {"baseColorFactor": [1, 1, 1, alpha], "roughnessFactor": 0.9, "metallicFactor": 0}
        if texture:
            texture_file = (
                Path(__file__).resolve().parents[3] / "public/assets/textures" / (texture + "-albedo.jpg")
            )
            if texture == "garden":
                texture_file = Path(__file__).resolve().parents[3] / "output/archviz/obyvacka/garden.jpg"
            image = self.add(
                "images",
                {"bufferView": self.buffer_view(texture_file.read_bytes()), "mimeType": "image/jpeg"},
            )
            pbr["baseColorTexture"] = {"index": self.add("textures", {"source": image})}
        return self.add(
            "materials",
            {
                "name": texture or ("Glass" if alpha < 1 else "Surface"),
                "alphaMode": "BLEND" if alpha < 1 else "OPAQUE",
                "doubleSided": True,
                "extensions": {"KHR_materials_unlit": {}},
                "pbrMetallicRoughness": pbr,
            },
        )

    def group(self, name, batches):
        prims = []
        for (texture, alpha), b in batches.items():
            pos, colors, tex, indices = b.arrays()
            if not indices:
                continue
            attrs = {"POSITION": self.accessor(pos, 3, 5126, True), "COLOR_0": self.accessor(colors, 4, 5121)}
            if texture:
                attrs["TEXCOORD_0"] = self.accessor(tex, 2, 5126)
            accessor = self.accessor(indices, 1, 5123 if len(pos) < 65535 else 5125)
            prims.append(
                {"attributes": attrs, "indices": accessor, "material": self.material(texture, alpha)}
            )
        i = self.add("meshes", {"name": name, "primitives": prims})
        node = self.add("nodes", {"name": name, "mesh": i})
        self.data["scenes"][0]["nodes"].append(node)

    def write(self, path):
        self.data["buffers"] = [{"byteLength": len(self.body)}]
        payload = json.dumps(self.data, separators=(",", ":")).encode()
        payload += b" " * (-len(payload) % 4)
        with path.open("wb") as s:
            s.write(
                struct.pack(
                    "<4sIIII", b"glTF", 2, 28 + len(payload) + len(self.body), len(payload), 0x4E4F534A
                )
            )
            s.write(payload)
            s.write(struct.pack("<II", len(self.body), 0x004E4942))
            s.write(self.body)


class Batch:
    def __init__(self):
        self.ids = {}
        self.indices = []

    def arrays(self):
        p, c, t = zip(*self.ids) if self.ids else ([], [], [])
        return p, c, t, self.indices

    def vertex(self, coord, color, tex):
        k = ((coord.x, coord.z, -coord.y), color, tex)
        idx = self.ids.setdefault(k, len(self.ids))
        self.indices.append((idx,))


def bounds_tree(rows):
    points, faces = [], []
    for name, p, n, uv, tri, mat in rows:
        if mat.get("alpha") or mat.get("emission") or name.startswith(("Crown", "Trunk", "Lawn")):
            continue
        i = len(points)
        points.extend(p)
        faces.extend(tuple(i + j for j in indices) for indices in tri)
    return BVHTree.FromPolygons(points, faces, all_triangles=True)


def evaluate(collection, deps):
    rows = []
    for ob in collection.objects:
        if ob.type != "MESH":
            continue
        if ob.name == "Lawn":
            continue
        obj = ob.evaluated_get(deps)
        data = obj.data
        matrix = obj.matrix_world
        normals = matrix.to_3x3().inverted_safe().transposed()
        data.calc_loop_triangles()
        pos = [matrix @ v.co for v in data.vertices]
        norm = [(normals @ v.vector).normalized() for v in data.corner_normals]
        uv = data.uv_layers.active
        uv = [t.uv.copy() for t in uv.data] if uv else None
        faces = [t.vertices[:] for t in data.loop_triangles]
        corners = [t.loops[:] for t in data.loop_triangles]
        rows.append((ob.name, pos, norm, uv, faces, ob.data.materials[0], corners))
    return rows


# Cosine-weighted hemisphere, shared by every vertex for a stable contact term.
def sample_dirs(n=19):
    for i in range(n):
        s = (i + 0.5) / n
        yield Vector((sqrt(s) * cos(i * 2.39996), sqrt(s) * sin(i * 2.39996), sqrt(1 - s)))


SAMPLES = list(sample_dirs())
UP = Vector((0, 0, 1))
KEY = Vector((-0.46, 0.69, 0.65)).normalized()
FILL = Vector((-0.61, -0.46, 0.65)).normalized()


def bake(trees):
    @lru_cache(maxsize=280000)
    def shade(key):
        x, y, z, nx, ny, nz = key
        p = Vector((x, y, z)) * 0.001
        n = Vector((nx, ny, nz)).normalized()
        if p.y > 1.3 or z < 0:
            level = 0.79 + 0.38 * n.dot(KEY)
            return level, level, level
        if n.length < 0.5:
            n = UP
        basis = UP.rotation_difference(n)
        origin = p + n * 0.004
        blocked = 0
        for direction in SAMPLES:
            d = basis @ direction
            t = min((tree.ray_cast(origin, d, 0.64)[3] or 0.64) for tree in trees)
            blocked += (1 - t / 0.64) ** 1.5
        ao = 1 - 0.74 * blocked / len(SAMPLES)
        window = Vector((1.57, 0.79, 1.76)) - p
        front = max(0, n.dot(window.normalized()))
        bounce = 0.57 + 0.09 * max(0, n.z) + 0.21 * max(0, n.dot(FILL))
        daylight = 0.72 * front / (1 + 0.38 * window.length_squared)
        strength = ao * (bounce + daylight)
        if abs(y) < 5 and ny < -10:
            if z >= 2750:
                # The plaster is continuous across the gable, including the
                # narrow area above the lower window and the roof return.
                strength = 0.73 + 0.05 * min(1, (z - 2750) / 1200)
            elif x >= 2497:
                strength = (0.85 * strength + 0.15) if x <= 3198 and z <= 2325 else 0.76 + daylight * 0.66
        warm = 0
        if y > 0 and y < 350 and z > 422 and 2500 < x < 3198:
            warm = 0.24
        if 5 < y < 355 and 2750 < z < 3050:
            warm += 0.23
        return strength * 1.03 + warm, strength * 0.976 + warm * 0.8, strength * 0.895 + warm * 0.52

    return shade


def triangles(vertices, max_length):
    # Split long triangles on large planes to carry indirect light across walls.
    stack = [(vertices, 0)]
    while stack:
        tri, level = stack.pop()
        if max_length and level < 10:
            edges = [(tri[i][0] - tri[(i + 1) % 3][0]).length_squared for i in range(3)]
            if max(edges) > max_length * max_length:
                i = edges.index(max(edges))
                a, b, c = tri[i], tri[(i + 1) % 3], tri[(i + 2) % 3]
                mid = tuple((aa + bb) * 0.5 for aa, bb in zip(a, b))
                stack.extend([((a, mid, c), level + 1), ((mid, b, c), level + 1)])
                continue
        yield tri


def populate(batches, rows, shade, *, wall=False):
    for name, pos, norm, uv, faces, mat, corners in rows:
        alpha = mat.get("alpha", 1.0)
        texture = mat.get("texture", "")
        color = mat.diffuse_color[:3]
        emit = mat.get("emission", 0)
        cache = {}
        batch = batches[texture, alpha]
        large = max(max(axis) - min(axis) for axis in zip(*pos))
        step = 0
        if len(faces) <= 64 and alpha == 1 and not emit and large > 0.6:
            # Flat fronts above the TV have a gradual daylight gradient.
            # Keep fine shading around shelf openings, but avoid subdividing
            # every thin rib or door like a large wall in the base scene.
            step = 0.19
            if wall and (name.startswith(("Oak fin", "Gable rib", "Oak batten")) or min(p.z for p in pos) >= 2.74):
                step = 0.55
            elif wall and min(p.y for p in pos) < 0.03:
                step = 0.32
        if name.startswith(
            ("Lawn", "South", "Garden walk", "Side garden", "Side frame", "Trunk", "Support", "Deck")
        ):
            step = 0
        for face, loops in zip(faces, corners):
            points = tuple((pos[i], norm[j], uv[j] if uv else Vector((0, 0))) for i, j in zip(face, loops))
            for tri in triangles(points, step):
                for p, n, t in tri:
                    key = (
                        round(p.x * 1000),
                        round(p.y * 1000),
                        round(p.z * 1000),
                        round(n.x * 12),
                        round(n.y * 12),
                        round(n.z * 12),
                    )
                    if key not in cache:
                        if emit:
                            value = [v * min(1.3, 1 + emit * 0.2) for v in color]
                        else:
                            light = shade(key)
                            value = [v * channel for v, channel in zip(color, light)]
                            if mat.name == "screen":
                                value = [0.004, 0.004, 0.005]
                        cache[key] = tuple(min(255, max(0, round(v * 255))) for v in value) + (255,)
                    batch.vertex(p, cache[key], (round(t.x, 5), round(1 - t.y, 5)) if texture else ())


def distant_garden(batch):
    # The deck, portal and seat remain in the base geometry. The garden sky
    # spans only the distant part of the view outside the two fixed panes.
    def place(i, j):
        u, v = i / 60, j / 30
        lon, lat = radians(-100 + 200 * u), radians(-40 + 100 * v)
        rr = 8.5 * cos(lat)
        p = Vector((1.572 + rr * sin(lon), 1.85 + rr * cos(lon), 1.45 + 8.5 * sin(lat)))
        batch.vertex(p, (255, 255, 255, 255), (u, 1 - v))

    for j in range(30):
        for i in range(60):
            for a, b in [(0, 0), (1, 0), (1, 1), (0, 0), (1, 1), (0, 1)]:
                place(i + a, j + b)


def write_web_scene(groups, build, scene):
    # Tiny edge radii and leaf triangles do not warrant the Cycles mesh budget.
    for col in groups.values():
        for ob in col.objects:
            for mod in ob.modifiers:
                if mod.type == "BEVEL":
                    if mod.width < 0.003:
                        mod.show_viewport = False
                    else:
                        mod.segments = min(3, mod.segments)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    doc = Document()
    base = None
    for name, col in groups.items():
        rows = evaluate(col, deps)
        tree = bounds_tree([row[:6] for row in rows])
        if name == "base":
            base = tree
        shade = bake([tree] if tree is base else [base, tree])
        batches = defaultdict(Batch)
        populate(batches, rows, shade, wall=name.startswith("top-"))
        if name == "base":
            distant_garden(batches["garden", 1.0])
        doc.group(name, batches)
        print(name, sum(len(b.ids) for b in batches.values()), "vertices", len(doc.body), flush=True)
    doc.write(build / "obyvacka.glb")
