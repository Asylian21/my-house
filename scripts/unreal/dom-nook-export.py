"""Bake the approved Čítanie+ geometry to UE centimetres from the same studio as the web gallery.
First run node scripts/archviz/obyvacka/export.mjs. Run with Blender --background --factory-startup
--python-exit-code 1 --python scripts/unreal/dom-nook-export.py -- and DOM_VISUAL_OUTPUT set.
"""
from hashlib import sha256
import json
import os
from pathlib import Path
import runpy

import bpy
import bmesh

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(os.environ["DOM_VISUAL_OUTPUT"]).resolve()
STUDIO = "scripts/archviz/obyvacka/studio.py"
CONCEPT = "citanie-lamely"
FILES = [STUDIO, "scripts/archviz/obyvacka/export.mjs", "app/archiv/3d/obyvacka/geometry.json",
         "scripts/unreal/dom-nook-export.py", "lib/twin-render-frame.ts", "lib/gable-window.ts",
         "lib/twin-active-house.ts", "lib/twin-living-layouts.ts", "lib/kylie-plan.ts"]


def build(s):
    choice = s["STUDY"]["concepts"][CONCEPT]
    assert (choice["top"], choice["seat"]) == ("police-lamely", "lan")
    assert s["MODEL"]["origin"] == [21543, 18598] and s["TV"]["heightMm"] == 2600
    assert s["STUDY"]["seats"]["lan"] == dict(deck=390, sill=390, pad=60, depth=570)
    s["palette"]()
    s["reading_tower"]()
    s["clean_front"](lit=True, slatted=True)
    s["bench"](choice["seat"])
    # The donor has operating doors on the right, a TV and a bridge. Retain them.
    # Only the 150 mm transom above them is new. Match the panel joints in upper().
    a, b, x = s["BAY"], s["END"], s["WIDTH"]
    box = s["box"]
    box("Bridge liner", (a, x, 25, s["FACE"], 2600, 2750), "shadow")
    cells = [a + i * (b-a) / 3 for i in range(4)] + [x]
    for i, (start, end) in enumerate(zip(cells, cells[1:])):
        box("Oak transom", (start+1.3, end-1.3, 0, 26, 2601, 2748.6), "oak", 1.3, uv_shift=(i*.163, .48))
    bpy.context.view_layer.update()


def surface(name, mat):
    if name in ("Masonry", "Mineral seat", "Floating shadow"):
        return {"Masonry": ("Bench", "plaster", "Podmurovka"),
                "Mineral seat": ("Stone", "stone", "Kamenná doska"),
                "Floating shadow": ("Joint", "pigment", "Škára pod doskou")}[name]
    if name == "Insulated spandrel":
        return "Apron", "plaster", "Fasáda pod O8"
    if name == "Drip edge":
        return "Sill", "metal", "Vonkajší parapet"
    if name == "Oak fin":
        return "Slats", "oak", "Dubové lamely"
    if name == "Dark backing":
        return "Backing", "pigment", "Tieňové medzery"
    if mat == "chalk":
        return "Reveal", "plaster", "Ostenie a preklad"
    if mat == "led":
        return "LED", "led", "Svetelné línie"
    if mat in ("linen", "camel", "olive"):
        return "Linen", "pigment", "Ľanový sedák a vankúše"
    if mat == "oak":
        return "Joinery", "oak", "Knižnica a nadstavba"
    if mat in ("walnut", "shadow", "niche"):
        return "Liner", "pigment", "Chrbát knižnice a podklad"
    return "Objects", "pigment", "Knihy, keramika a zeleň"


def append(group, ob, deps, color):
    evaluated = ob.evaluated_get(deps)
    mesh = evaluated.to_mesh()
    # Blender's textile poles and lathe centres may coincide after the engine's
    # float conversion. Weld only within one object, never across material seams.
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.000005)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=.000003)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    mesh.calc_loop_triangles()
    uv = mesh.uv_layers.active
    coords = [ob.matrix_world @ v.co for v in mesh.vertices]
    indices = {}
    for tri in mesh.loop_triangles:
        points = [coords[i] for i in tri.vertices]
        if (points[1]-points[0]).cross(points[2]-points[0]).length < 1.e-9:
            continue
        for vi, li in zip(tri.vertices, tri.loops):
            p = coords[vi]
            tex = tuple(round(v, 6) for v in (uv.data[li].uv if uv else (p.x, p.z-p.y)))
            key = (vi, tex)
            if key not in indices:
                indices[key] = len(group["verticesCm"])
                # Reflection across plan Y already supplies UE clockwise winding.
                group["verticesCm"].append([round(v, 5) for v in (634.3+100*p.x, -779.8-100*p.y, 100*p.z)])
                group["uvs"].append(tex)
                group["colors"].append(color)
            group["indices"].append(indices[key])
    evaluated.to_mesh_clear()


def export():
    assert (OUT / "source-clone.json").exists() and not (OUT / "visual-package.json").exists()
    s = runpy.run_path(str(ROOT / STUDIO))
    build(s)
    meshes, counts = {}, {}
    deps = bpy.context.evaluated_depsgraph_get()
    for ob in bpy.context.scene.objects:
        # Keep the actual O8 glass and frame so runtime optics and controls survive.
        if ob.type not in ("MESH", "CURVE") or ob.name.startswith("O8 "):
            continue
        name, mat = ob.name.split(".")[0], ob.active_material
        key, finish, label = surface(name, mat.name)
        counts[name] = counts.get(name, 0) + 1
        group = meshes.setdefault(key, dict(label=label, finish=finish, collision=key=="Bench",
                                           verticesCm=[], indices=[], uvs=[], colors=[]))
        # M_Fittings uses vertex alpha for roughness and textile/wood detail.
        color = [round(c, 5) for c in mat.diffuse_color[:3]] + [round(mat.roughness / 2, 4)]
        if mat.name in ("linen", "olive", "camel"):
            color[3] = .42
        if mat.name == "walnut":
            color = [.16, .085, .042, .32] if name != "Dark backing" else [.064, .035, .019, .32]
        if name == "Insulated spandrel":
            # The R27 exterior render plane is 937 mm behind the face of K1.
            ob.scale.y = (937-742)/(930-742)
            ob.location.y += .0035
            bpy.context.view_layer.update()
        append(group, ob, deps, color)
    assert counts["Oak shelf"] == 7 and counts["Concealed LED"] == 6 and counts["Oak fin"] >= 77
    assert len(meshes["Linen"]["indices"]) > 30000
    sources = {f: sha256((ROOT / f).read_bytes()).hexdigest() for f in FILES}
    data = dict(schemaVersion=1, concept=CONCEPT, sources=sources, meshes=meshes, counts=counts)
    (OUT / "nook.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print("Čítanie+", counts["Oak fin"], "lamiel", {k: len(v["indices"])//3 for k,v in meshes.items()})


if __name__ == "__main__":
    export()
