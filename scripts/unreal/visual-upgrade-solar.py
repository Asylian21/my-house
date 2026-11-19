"""Metric solar cell artwork on the existing six house modules.

This is an authored appearance, not a product specification or power model.
The source scene supplies panel dimensions and the existing 10 x 6 cell layout
is retained. No panel, frame, array transform, UV or collision mesh is edited.
The caller owns the native scene witness, map save/reload and image acceptance.
"""
import hashlib
import importlib.util
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OWNER = "scripts/unreal/visual-upgrade-solar.py"
TAG = "BreziVisualUpgradeSolar:"


def load_exterior():
    spec = importlib.util.spec_from_file_location("solar_retained_material_helpers",
        ROOT / "scripts/unreal/visual-upgrade-exterior.py")
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


E = load_exterior()
require, digest, roots = E.require, E.digest, E.roots


def selected_scene(scene):
    require(scene.get("activeDesign") == {"variant": "C", "livingLayout": "B", "heatingLayout": "B"},
            "Solar source is not the active C/B/B design")
    pv = scene["house"]["photovoltaics"]
    require(pv["roofFace"] == "WING_INNER" and pv["rows"] * pv["columns"] == pv["moduleCount"],
            "Solar roof face or array identity changed")
    result = {}
    for record in scene["objects"]:
        solar_slots = [s for s in record["materialSlots"] if scene["materials"][s]["name"] == "real-solar"]
        if not solar_slots:
            continue
        require(re.fullmatch(r"DOM_\d{5}", record["id"]) and record["group"] == "Roof"
                and record["name"].startswith("Fotovoltický panel ") and record["triangles"] == 12
                and len(solar_slots) == len(record["materialSlots"]) == 1,
                "Unreviewed solar geometry: " + record["id"])
        require(scene["materials"][solar_slots[0]].get("texture") == "photovoltaic-cell-grid",
                "Solar source artwork provenance changed")
        result[record["id"]] = record
    require(len(result) == pv["moduleCount"] == 6, "Expected the preserved six-panel house array")
    return result


def recipe(scene, scene_sha):
    house = scene["house"]
    pv = house["photovoltaics"]
    length, width, thickness = pv["moduleSlopeLengthMm"] / 10., pv["moduleRidgeWidthMm"] / 10., 3.5
    rise = house["ridgeElevationMm"] - house["eavesElevationMm"]
    span = house["roof"]["wingHalfSpanMm"]
    hyp = math.hypot(span, rise)
    c, s = span / hyp, rise / hyp
    require(length == 172. and width == 102., "Unreviewed source module dimensions")
    return {
        "revision": "bounds-projected-solar-cells-r1", "kind": "house-photovoltaic-cover-glass",
        "sourceSceneSha256": scene_sha, "panelDimensionsCm": [length, width, thickness],
        "slopeAxisWS": [c, 0., s], "ridgeAxisWS": [0., -1., 0.], "frontNormalWS": [-s, 0., c],
        "projection": "world-position minus per-primitive bounds center, native roof-plane centimetres",
        "cellColumns": 10, "cellRows": 6, "sourceGridRetained": True,
        "cellPerimeterCm": 1.4, "cellGapCm": .22, "clippedCellCornerCm": .55,
        "busbarsPerCell": 3, "busbarWidthCm": .018, "fingerPitchCm": .18, "fingerWidthCm": .003,
        "coverGlassRoughness": .105, "effectiveAntireflectSpecular": .32,
        "roughnessLimits": [.10, .128], "cellColorLinear": [.00605, .01161, .01850],
        "backsheetColorLinear": [.0020, .0035, .0050], "conductorColorLinear": [.11, .14, .16],
        "opticalModel": "opaque effective cell plus antireflect dielectric front interface",
        "fingerprintRoughnessAmplitude": .009, "textureAssetsAdded": False,
        "materialNormalUntouched": True, "measuredProductAppearance": False,
        "installedProductBrandInferred": False, "powerRecomputed": False,
        "geometryModified": False, "collisionModified": False, "frameMaterialsModified": False,
    }


def projection_bounds(plan):
    length, width, thickness = plan["panelDimensionsCm"]
    c, _, s = plan["slopeAxisWS"]
    return [length * c + thickness * s, width, length * s + thickness * c]


def grid_code(plan):
    """Signed distances for cells and real metric conductors, AA via derivatives.

    Under-pixel lines converge to their area coverage rather than blinking out.
    Cell variation is per-cell, not a random noisy glass/normal texture.
    """
    L, W, _ = plan["panelDimensionsCm"]
    edge, gap, corner = plan["cellPerimeterCm"], plan["cellGapCm"], plan["clippedCellCornerCm"]
    pitch_u = (L - 2. * edge) / plan["cellColumns"]
    pitch_v = (W - 2. * edge) / plan["cellRows"]
    return f"""float3 relative=Position-BoundsCenter;
float2 q=float2(dot(relative,SlopeAxis),dot(relative,RidgeAxis))+float2({L/2.:.12g},{W/2.:.12g});
float facing=saturate((dot(normalize(GeometricNormal),FrontNormal)-.97)/.02);
float2 pitch=float2({pitch_u:.12g},{pitch_v:.12g});
float2 grid=(q-{edge:.12g})/pitch;
float2 cell=floor(grid), local=frac(grid)*pitch;
float2 aa=max(fwidth(q),float2(.0001,.0001));
float2 perimeter=min(q-{edge:.12g},float2({L-edge:.12g},{W-edge:.12g})-q);
float outer=saturate(.5+min(perimeter.x,perimeter.y)/max(aa.x,aa.y));
float2 d=min(local,pitch-local)-{gap/2.:.12g};
float cellDistance=min(min(d.x,d.y),(d.x+d.y-{corner:.12g})*.70710678);
float active=facing*outer*saturate(.5+cellDistance/max(aa.x,aa.y));
// Each cell's three thin busbars are separate from the metallization fingers.
float busSpacing=pitch.x/4.;
float bus=0.;
for(int b=1;b<=3;++b){{
    float distance=local.x-b*busSpacing;
    float overlap=max(0.,min(distance+aa.x*.5,{plan['busbarWidthCm']/2.:.12g})-max(distance-aa.x*.5,-{plan['busbarWidthCm']/2.:.12g}));
    bus+=overlap/aa.x;
}}
float fp={plan['fingerPitchCm']:.12g};
float fingerDuty={plan['fingerWidthCm']/plan['fingerPitchCm']:.12g};
float fingerPhase=(q.y+{plan['fingerWidthCm']/2.:.12g})/fp;
float fingerFootprint=aa.y/fp;
float hi=fingerPhase+fingerFootprint*.5,lo=fingerPhase-fingerFootprint*.5;
float integralHi=floor(hi)*fingerDuty+min(frac(hi),fingerDuty);
float integralLo=floor(lo)*fingerDuty+min(frac(lo),fingerDuty);
float finger=saturate((integralHi-integralLo)/fingerFootprint);
float conductor=active*saturate(bus+finger*.38);
// Two very subtle localized touch smudges on otherwise smooth cover glass.
float2 t=(q-float2({L*.79:.12g},{W*.18:.12g}))/float2(2.5,3.7);
float r=length(t), touch=exp(-dot(t,t)*1.6);
float ridgeFade=1.-smoothstep(.08,.3,max(aa.x,aa.y));
touch*=.55+.12*sin(r*92.)*ridgeFade;
touch*=facing;
float cellVariation=.5+.5*sin(dot(cell,float2(1.71,2.39))+.32);
return float4(active,conductor,touch,cellVariation);"""


COLOR_CODE = """float3 cell=Source*(.97+.06*Grid.a);
float3 backing=float3(.0020,.0035,.0050);
float3 result=lerp(backing,cell,Grid.r);
return lerp(result,float3(.11,.14,.16),Grid.g*.60);"""
ROUGHNESS_CODE = "return clamp(.105+.006*(1.-Grid.r)+.004*Grid.a+.009*Grid.b,.10,.128);"


class Writer(E.Writer):
    def __init__(self, u, namespace):
        super().__init__(u, namespace)
        self.namespace = namespace.rstrip("/") + "/Solar"

    def node(self, material, role, cls, **properties):
        node = super().node(material, role, cls, **properties)
        node.set_editor_property("desc", TAG + f"{self.serial:03d}:" + role)
        return node

    def material(self, original, plan):
        u = self.u
        before_graph, before_roots = self.snapshot(original), roots(u, original)
        path = self.namespace + "/M_CoverGlassCells_" + digest({"source": original.get_path_name(), "recipe": plan})[:16]
        require(not self.assets.does_asset_exist(path), "Use a fresh solar namespace: " + path)
        require(isinstance(original, u.Material) and original.get_editor_property("blend_mode") == u.BlendMode.BLEND_OPAQUE
                and not original.get_editor_property("use_material_attributes"), "Solar requires an opaque source graph")
        material = self.assets.duplicate_asset(original.get_path_name(), path)
        require(material and self.snapshot(material) == before_graph and roots(u, material) == before_roots,
                "Solar clone changed source graph")
        self.serial = 0
        position = self.node(material, "metric-world-position", u.MaterialExpressionWorldPosition)
        center = self.node(material, "actual-panel-bounds-center", u.MaterialExpressionObjectPositionWS)
        normal = self.node(material, "actual-panel-face-normal", u.MaterialExpressionVertexNormalWS)
        inputs = {"Position": (position, ""), "BoundsCenter": (center, ""), "GeometricNormal": (normal, "")}
        for name, key in (("SlopeAxis", "slopeAxisWS"), ("RidgeAxis", "ridgeAxisWS"), ("FrontNormal", "frontNormalWS")):
            inputs[name] = (self.vector(material, "source-roof-" + name, plan[key]), "")
        grid = self.custom(material, "metric-cell-gaps-busbars-fingers", grid_code(plan), inputs, 4)
        grid.set_editor_property("description", TAG + "metric-cell-gaps-busbars-fingers")
        color = self.custom(material, "retained-dark-cell-palette-under-glass", COLOR_CODE,
                            {"Source": self.input(material, "BASE_COLOR"), "Grid": (grid, "")}, 3)
        color.set_editor_property("description", TAG + "retained-dark-cell-palette-under-glass")
        roughness = self.custom(material, "smooth-antireflect-glass-roughness", ROUGHNESS_CODE,
                                {"Grid": (grid, "")}, 1)
        roughness.set_editor_property("description", TAG + "smooth-antireflect-glass-roughness")
        specular = self.scalar(material, "effective-antireflect-dielectric-specular", plan["effectiveAntireflectSpecular"])
        self.out(color, "BASE_COLOR")
        self.out(roughness, "ROUGHNESS")
        self.out(specular, "SPECULAR")
        require(not list(self.lib.recompile_material(material)), "Solar shader compile failed")
        graph, after_roots = self.snapshot(material), roots(u, material)
        old = {n["name"]: n for n in before_graph["nodes"]}
        new = {n["name"]: n for n in graph["nodes"]}
        require(all(new.get(name) == row for name, row in old.items()), "Solar source expressions changed")
        changed = {"BASE_COLOR", "ROUGHNESS", "SPECULAR"}
        require(all(after_roots[k] == before_roots[k] for k in E.PROPERTIES if k not in changed),
                "Solar changed protected normal, geometry or material roots")
        require(all(graph[k] == v for k, v in before_graph.items() if k not in ("nodes", "roots")),
                "Solar changed rendering flags")
        added = sorted(set(new) - set(old))
        native_nodes = {n.get_name(): n for n in self.lib.get_material_expressions(material)}
        descriptions = [str(native_nodes[name].get_editor_property("desc")) for name in added]
        require(added and len(set(descriptions)) == len(descriptions) and all(s.startswith(TAG) for s in descriptions),
                "Solar node ownership ambiguous")
        self.assets.set_metadata_tag(material, "BreziGeneratedBy", OWNER)
        self.assets.set_metadata_tag(material, "BreziVisualUpgradeRecipe", json.dumps(plan, sort_keys=True))
        self.assets.set_metadata_tag(material, "BreziVisualUpgradeSource", original.get_path_name())
        require(self.assets.save_loaded_asset(material, only_if_is_dirty=False), "Solar material save failed")
        require(self.snapshot(original) == before_graph and roots(u, original) == before_roots, "Solar source changed")
        return material, {"asset": material.get_path_name(), "before": original.get_path_name(), "recipe": plan,
            "sourceGraph": before_graph, "graph": graph,
            "nodeDelta": {"preservedNodes": len(old), "addedNodes": added, "addedDescriptions": sorted(descriptions),
                "changedRoots": sorted(changed), "originalRoots": before_roots, "newRoots": after_roots,
                "sourceNodesUnchanged": True, "sourceUvAndGeometryUnchanged": True}}


def apply(u, actors, output, namespace="/Game/Brezi/VisualUpgrade"):
    require(namespace.startswith("/Game/Brezi/VisualUpgrade") and ".." not in namespace, "Solar namespace escaped")
    scene_path = Path(output) / "geometry/scene.json"
    require(scene_path.is_file(), "Solar needs the caller's verified source geometry scene")
    scene = json.loads(scene_path.read_text())
    selected = selected_scene(scene)
    plan = recipe(scene, hashlib.sha256(scene_path.read_bytes()).hexdigest())
    planned = []
    for actor in E.actor_list(actors):
        if actor.actor_has_tag("BreziWalkSupportProxy"):
            continue
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if isinstance(c, u.InstancedStaticMeshComponent):
                continue
            mesh = c.get_editor_property("static_mesh")
            if not mesh:
                continue
            identity = str(u.EditorAssetLibrary.get_metadata_tag(mesh, "source_object_id"))
            if identity not in selected:
                continue
            record = selected[identity]
            require(str(u.EditorAssetLibrary.get_metadata_tag(mesh, "source_group")) == record["group"]
                    and str(u.EditorAssetLibrary.get_metadata_tag(mesh, "source_name")) == record["name"],
                    "Solar mesh semantic identity differs")
            box = mesh.get_bounding_box()
            actual_min = [box.min.x, box.min.y, box.min.z]
            actual_max = [box.max.x, box.max.y, box.max.z]
            source_min, source_max = record["boundsMm"]["min"], record["boundsMm"]["max"]
            expected_min = [source_min[0] / 10., -source_max[1] / 10., source_min[2] / 10.]
            expected_max = [source_max[0] / 10., -source_min[1] / 10., source_max[2] / 10.]
            require(all(abs(a - b) < .005 for a, b in zip(actual_min + actual_max, expected_min + expected_max)),
                    "Solar source/native mesh bounds differ: " + identity)
            require(all(abs(b - a - expected) < .005 for a, b, expected in
                        zip(actual_min, actual_max, projection_bounds(plan))), "Solar roof-plane dimensions differ")
            transform = c.get_world_transform()
            rot, scale = transform.rotation, transform.scale3d
            require(max(abs(rot.x), abs(rot.y), abs(rot.z), abs(abs(rot.w) - 1)) < .0001
                    and max(abs(scale.x - 1), abs(scale.y - 1), abs(scale.z - 1)) < .0001,
                    "Solar baked plane has an unreviewed world transform")
            require(c.get_num_materials() == 1, "Solar component gained material slots")
            original = c.get_material(0)
            require(original and E.source_name(u, original) == "real-solar"
                    and original.get_path_name().startswith("/Game/Brezi/")
                    and not original.get_path_name().startswith(namespace + "/"), "Solar source material differs")
            planned.append((actor, c, original, identity, actual_min, actual_max))
    require(len(planned) == len(selected) and {r[3] for r in planned} == set(selected),
            "Solar native coverage differs from the six source modules")
    writer = Writer(u, namespace)
    report = {"schemaVersion": 1, "owner": OWNER, "status": "authored-reload-pending", "bindings": [], "materials": [],
              "geometryModified": False, "collisionModified": False, "originalMeshMaterialSlotsModified": False,
              "mapSaved": False, "nativeVisualAccepted": False, "performanceAccepted": False,
              "limits": ["Cell count follows source artwork; busbar/finger dimensions and glass BRDF are authored.",
                         "No installed panel brand, efficiency or measured wattage is inferred.",
                         "Caller must accept native save/reload witness, images and performance."]}
    cache = {}
    for _, _, original, _, _, _ in planned:
        if original.get_path_name() not in cache:
            material, entry = writer.material(original, plan)
            cache[original.get_path_name()] = material
            report["materials"].append(entry)
    for actor, c, original, identity, minimum, maximum in planned:
        material = cache[original.get_path_name()]
        c.set_material(0, material)
        require(c.get_material(0).get_path_name() == material.get_path_name(), "Solar binding readback failed")
        report["bindings"].append({"actor": actor.get_path_name(), "component": c.get_path_name(),
            "componentPath": c.get_path_name(), "componentName": c.get_name(), "slot": 0,
            "before": original.get_path_name(), "after": material.get_path_name(), "sourceId": identity,
            "sourceName": "real-solar", "kind": plan["kind"], "sourceObjectName": selected[identity]["name"],
            "nativePanelBoundsCm": {"min": minimum, "max": maximum}})
    return report


def verify(u, actors, report):
    return E.verify(u, actors, report)
