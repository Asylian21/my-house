"""Bounded surface finish overlays for the current DOM house.

The caller owns the isolated project, whole-scene witness, map save/reload and
native visual acceptance. Importing this module does not import Unreal or run
the editor. Original scan UV, textures, material nodes and mesh assets survive;
only component material overrides point at newly duplicated materials.
"""
import hashlib
import importlib.util
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OWNER = "scripts/unreal/visual-upgrade-exterior.py"
TAG = "BreziVisualUpgradeExterior:"
RECIPE_VERSION = "house-surface-finish-r1"
PROPERTIES = ("BASE_COLOR", "NORMAL", "ROUGHNESS", "METALLIC", "SPECULAR",
              "AMBIENT_OCCLUSION", "OPACITY", "OPACITY_MASK", "EMISSIVE_COLOR",
              "WORLD_POSITION_OFFSET", "SUBSURFACE_COLOR", "REFRACTION",
              "MATERIAL_ATTRIBUTES")


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False,
                                     separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def load_helper(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts/unreal" / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def source_name(u, material):
    """Use inherited semantic provenance, including existing scanned finishes."""
    assets = u.EditorAssetLibrary
    name = str(assets.get_metadata_tag(material, "source_material_name"))
    if name and name != "None":
        return name
    for tag in ("BreziPhotorealRecipe", "BreziRealismRecipe", "BreziPhotorealInteriorRecipe"):
        raw = str(assets.get_metadata_tag(material, tag))
        if raw and raw != "None":
            recipe = json.loads(raw)
            if recipe.get("sourceName"):
                return recipe["sourceName"]
    return ""


def classify(identity, group, mesh_name, material_name):
    """Semantic scope; no historically shifting DOM/MAT ordinal selector."""
    if not re.fullmatch(r"DOM_\d{5}", identity):
        return None
    name = material_name.casefold()
    label = mesh_name.casefold()
    if "vnútorn" in label or "interiérov" in label or group in ("Interior", "Pool"):
        return None
    if name in ("real-wall", "real-soffit") and group in ("Walls", "Decking", "Roof"):
        return "mineral-plaster"
    if name == "real-roof" and group == "Roof":
        return "standing-seam-coating"
    if name in ("real-glass-frame", "real-glass-frame-wood") and group == "Windows":
        return "powder-coated-frame"
    if name == "real-roof-edge" and group in ("Roof", "Windows"):
        return "powder-coated-metal"
    # Source groups label external window sills as Fence. Actual fences remain
    # excluded; only sills belonging to a proven house opening enter this pass.
    if (name == "real-fence-metal" and group == "Fence"
            and ("parapetu" in label or "exteriérový hliníkový parapet" in label)):
        return "powder-coated-metal"
    if (name.startswith("real-larch-") and not name.startswith("real-larch-table:")
            and group in ("Walls", "Decking")):
        return "exterior-timber"
    return None


def recipe(kind):
    """Artist-authored finish detail; physical design and palette are retained."""
    require(kind in ("mineral-plaster", "standing-seam-coating", "powder-coated-frame",
                     "powder-coated-metal", "exterior-timber"), "Unknown house finish")
    settings = {
        "mineral-plaster": dict(periodsCm=[.14, 18., 95.], roughAmplitudes=[.018, .045, .025],
                                albedoAmplitudes=[0., .012, .015], normalSlope=0.),
        "standing-seam-coating": dict(periodsCm=[.12, 28., 130.], roughAmplitudes=[.021, .028, .018],
                                     albedoAmplitudes=[0., 0., 0.], normalSlope=.0035),
        "powder-coated-frame": dict(periodsCm=[.08, 5., 45.], roughAmplitudes=[.027, .018, .009],
                                   albedoAmplitudes=[0., 0., 0.], normalSlope=.0055),
        "powder-coated-metal": dict(periodsCm=[.09, 12., 85.], roughAmplitudes=[.027, .022, .013],
                                   albedoAmplitudes=[0., 0., 0.], normalSlope=.0055),
        "exterior-timber": dict(periodsCm=[.18, 8., 105.], roughAmplitudes=[.012, .041, .022],
                                albedoAmplitudes=[0., .016, .022], normalSlope=0.),
    }[kind]
    return dict(revision=RECIPE_VERSION, kind=kind, **settings,
                roughnessClamp=[.06, .98], existingAlbedoRetained=True,
                existingScanUvRetained=True, existingNormalStrengthRetained=True,
                addedNormalSpace="source-material-space", measuredBrdf=False,
                geometricDetailsAdded=False, geometryModified=False, collisionModified=False)


def signal_code(periods):
    """Smooth zero-centred value noise; unresolved microdetail averages away."""
    require(len(periods) == 3 and all(.01 <= p <= 1000 for p in periods), "Unsafe finish periods")
    lines = ["float3 n=normalize(GeometricNormal); float3 a=abs(n); float2 q;",
             "if(a.x>=a.y && a.x>=a.z) q=Position.yz;",
             "else if(a.y>=a.z) q=Position.xz; else q=Position.xy;"]
    for i, period in enumerate([*periods, periods[0]]):
        offset = [0., 31.73, 77.19, 17.13][i]
        lines += [f"float2 p{i}=q/{float(period):.12g}+float2({offset:.12g},{offset*.73:.12g});",
                  f"float2 c{i}=floor(p{i}), f{i}=frac(p{i}); float2 w{i}=f{i}*f{i}*(3.-2.*f{i});",
                  f"float4 h{i}=frac(sin(float4(dot(c{i},float2(127.1,311.7)),"
                  f"dot(c{i}+float2(1,0),float2(127.1,311.7)),"
                  f"dot(c{i}+float2(0,1),float2(127.1,311.7)),"
                  f"dot(c{i}+float2(1,1),float2(127.1,311.7))))*43758.5453);",
                  f"float v{i}=2.*lerp(lerp(h{i}.x,h{i}.y,w{i}.x),lerp(h{i}.z,h{i}.w,w{i}.x),w{i}.y)-1.;",
                  f"float fade{i}=1.-smoothstep(.35,.9,max(length(ddx(p{i})),length(ddy(p{i}))));"]
    return "\n".join(lines + ["return float4(v0*fade0,v1*fade1,v2*fade2,v3*fade3);"])


ROUGHNESS_CODE = "return clamp(Source + dot(Signal.rgb, Amplitudes), .06, .98);"
COLOR_CODE = "return saturate(Source * (1. + dot(Signal.rgb, Amplitudes)));"
NORMAL_CODE = """float3 N=normalize(GeometricNormal), A=abs(N), T, V;
if(A.x>=A.y && A.x>=A.z){T=float3(0,-sign(N.x),0);V=float3(0,0,-1);}
else if(A.y>=A.z){T=float3(sign(N.y),0,0);V=float3(0,0,-1);}
else{T=float3(0,sign(N.z),0);V=float3(-1,0,0);}
float2 d=Signal.ra*Slope;
return normalize(Source + (TangentMode>.5 ? float3(d,0) : T*d.x+V*d.y));"""


def output_channel(value):
    if isinstance(value, tuple) and len(value) == 2 and value[0] is True:
        value = value[1]
    require(isinstance(value, str), "Material output getter unavailable")
    return "" if value == "None" else value


def roots(u, material):
    result = {}
    for key in PROPERTIES:
        node = u.MaterialEditingLibrary.get_material_property_input_node(
            material, getattr(u.MaterialProperty, "MP_" + key))
        result[key] = [node.get_name(), output_channel(
            u.MaterialEditingLibrary.get_material_property_input_node_output_name(
                material, getattr(u.MaterialProperty, "MP_" + key)))] if node else None
    return result


class Writer:
    def __init__(self, u, namespace):
        self.u, self.namespace = u, namespace.rstrip("/") + "/Exterior"
        self.assets, self.lib = u.EditorAssetLibrary, u.MaterialEditingLibrary
        self.helper = load_helper("visual_upgrade_exterior_photoreal_snapshot", "photoreal-interior.py")
        self.serial = 0

    def snapshot(self, material):
        return self.helper.snapshot(self.u, material)

    def node(self, material, role, cls, **properties):
        self.serial += 1
        node = self.lib.create_material_expression(material, cls, -900, self.serial * 110)
        require(node is not None, "Could not create house finish node " + role)
        node.set_editor_property("desc", TAG + f"{self.serial:03d}:" + role)
        for key, value in properties.items():
            node.set_editor_property(key, value)
        return node

    def vector(self, material, role, values):
        return self.node(material, role, self.u.MaterialExpressionConstant3Vector,
                         constant=self.u.LinearColor(*values, 1.))

    def scalar(self, material, role, value):
        return self.node(material, role, self.u.MaterialExpressionConstant, r=float(value))

    def custom(self, material, role, code, inputs, width):
        pins = []
        for name in inputs:
            pin = self.u.CustomInput()
            pin.set_editor_property("input_name", name)
            pins.append(pin)
        node = self.node(material, role, self.u.MaterialExpressionCustom, code=code,
                         description=TAG + role, inputs=pins,
                         output_type=getattr(self.u.CustomMaterialOutputType, "CMOT_FLOAT" + str(width)))
        for name, (origin, channel) in inputs.items():
            require(self.lib.connect_material_expressions(origin, channel, node, name),
                    "Could not connect house finish input " + name)
        return node

    def input(self, material, prop, fallback=None):
        key = getattr(self.u.MaterialProperty, "MP_" + prop)
        original = self.lib.get_material_property_input_node(material, key)
        if original:
            return original, output_channel(self.lib.get_material_property_input_node_output_name(material, key))
        require(fallback is not None, "House finish source has no " + prop + " input")
        return fallback, ""

    def out(self, node, prop):
        require(self.lib.connect_material_property(node, "", getattr(self.u.MaterialProperty, "MP_" + prop)),
                "Could not connect house finish output " + prop)

    def material(self, original, plan):
        u = self.u
        original_graph = self.snapshot(original)
        original_roots = roots(u, original)
        path = self.namespace + "/M_" + plan["kind"].replace("-", "_") + "_" + digest(
            {"original": original.get_path_name(), "recipe": plan})[:16]
        require(not self.assets.does_asset_exist(path), "Use fresh house finish namespace: " + path)
        require(isinstance(original, u.Material), "House finish supports native Material graphs only")
        require(original.get_editor_property("blend_mode") == u.BlendMode.BLEND_OPAQUE
                and not original.get_editor_property("use_material_attributes"),
                "House finish source must be opaque with explicit material roots")
        material = self.assets.duplicate_asset(original.get_path_name(), path)
        require(material is not None and self.snapshot(material) == original_graph
                and roots(u, material) == original_roots, "Duplicated house graph differs")
        self.serial = 0
        position = self.node(material, "world-position-cm", u.MaterialExpressionWorldPosition)
        normal = self.node(material, "geometric-normal", u.MaterialExpressionVertexNormalWS)
        signal = self.custom(material, "filtered-metric-surface-signal", signal_code(plan["periodsCm"]),
                             {"Position": (position, ""), "GeometricNormal": (normal, "")}, 4)
        roughness = self.custom(material, "retained-scan-roughness", ROUGHNESS_CODE,
            {"Source": self.input(material, "ROUGHNESS"), "Signal": (signal, ""),
             "Amplitudes": (self.vector(material, "roughness-amplitudes", plan["roughAmplitudes"]), "")}, 1)
        self.out(roughness, "ROUGHNESS")
        changed = {"ROUGHNESS"}
        if any(plan["albedoAmplitudes"]):
            color = self.custom(material, "retained-palette-and-scan", COLOR_CODE,
                {"Source": self.input(material, "BASE_COLOR"), "Signal": (signal, ""),
                 "Amplitudes": (self.vector(material, "albedo-amplitudes", plan["albedoAmplitudes"]), "")}, 3)
            self.out(color, "BASE_COLOR")
            changed.add("BASE_COLOR")
        if plan["normalSlope"]:
            tangent = bool(material.get_editor_property("tangent_space_normal"))
            fallback = None
            if self.lib.get_material_property_input_node(material, u.MaterialProperty.MP_NORMAL) is None:
                fallback = self.vector(material, "source-default-tangent-normal", [0., 0., 1.]) if tangent else normal
            micro_normal = self.custom(material, "retained-normal-with-filtered-coating-detail", NORMAL_CODE,
                {"Source": self.input(material, "NORMAL", fallback), "Signal": (signal, ""),
                 "GeometricNormal": (normal, ""),
                 "Slope": (self.scalar(material, "coating-micro-slope", plan["normalSlope"]), ""),
                 "TangentMode": (self.scalar(material, "source-normal-space", 1. if tangent else 0.), "")}, 3)
            self.out(micro_normal, "NORMAL")
            changed.add("NORMAL")
        errors = list(self.lib.recompile_material(material))
        require(not errors, "House finish shader compilation failed: " + str(errors))
        graph = self.snapshot(material)
        original_nodes = {row["name"]: row for row in original_graph["nodes"]}
        all_nodes = {row["name"]: row for row in graph["nodes"]}
        require(all(all_nodes.get(name) == row for name, row in original_nodes.items()),
                "A pre-existing house expression, texture, UV or connection changed")
        added_names = set(all_nodes) - set(original_nodes)
        native_nodes = {node.get_name(): node for node in self.lib.get_material_expressions(material)}
        descriptions = [str(native_nodes[name].get_editor_property("desc")) for name in added_names]
        require(added_names and all(value.startswith(TAG) for value in descriptions)
                and len(set(descriptions)) == len(descriptions), "House finish node ownership ambiguous")
        after_roots = roots(u, material)
        require(all(after_roots[key] == original_roots[key] for key in PROPERTIES if key not in changed),
                "House finish changed a protected material output")
        for key, value in original_graph.items():
            if key not in ("nodes", "roots"):
                require(graph[key] == value, "House finish changed rendering setting " + key)
        self.assets.set_metadata_tag(material, "BreziGeneratedBy", OWNER)
        self.assets.set_metadata_tag(material, "BreziVisualUpgradeRecipe", json.dumps(plan, sort_keys=True))
        self.assets.set_metadata_tag(material, "BreziVisualUpgradeSource", original.get_path_name())
        require(self.assets.save_loaded_asset(material, only_if_is_dirty=False), "House finish save failed")
        require(self.snapshot(original) == original_graph and roots(u, original) == original_roots,
                "House finish source material graph changed")
        return material, {"asset": material.get_path_name(), "before": original.get_path_name(),
            "recipe": plan, "sourceGraph": original_graph, "graph": graph,
            "nodeDelta": {"preservedNodes": len(original_nodes), "addedNodes": sorted(added_names),
                          "addedDescriptions": sorted(descriptions), "changedRoots": sorted(changed),
                          "originalRoots": original_roots, "newRoots": after_roots,
                          "sourceNodesUnchanged": True, "scanUvAndTexturesUnchanged": True}}


def actor_list(actors):
    return actors.get_all_level_actors() if hasattr(actors, "get_all_level_actors") else list(actors)


def apply(u, actors, output, namespace="/Game/Brezi/VisualUpgrade"):
    """Author owned Material duplicates and component overrides; never save map."""
    require(namespace.startswith("/Game/Brezi/VisualUpgrade") and ".." not in namespace,
            "House finish namespace escaped")
    output = Path(output)
    require(output.is_dir(), "House finish output directory missing")
    writer = Writer(u, namespace)
    planned = []
    for actor in actor_list(actors):
        if actor.actor_has_tag("BreziWalkSupportProxy"):
            continue
        for component in actor.get_components_by_class(u.StaticMeshComponent):
            if isinstance(component, u.InstancedStaticMeshComponent):
                continue
            mesh = component.get_editor_property("static_mesh")
            if not mesh:
                continue
            identity = str(u.EditorAssetLibrary.get_metadata_tag(mesh, "source_object_id"))
            group = str(u.EditorAssetLibrary.get_metadata_tag(mesh, "source_group"))
            mesh_name = str(u.EditorAssetLibrary.get_metadata_tag(mesh, "source_name"))
            for slot in range(component.get_num_materials()):
                original = component.get_material(slot)
                if not original:
                    continue
                semantic = source_name(u, original)
                kind = classify(identity, group, mesh_name, semantic)
                if kind:
                    require(original.get_path_name().startswith("/Game/Brezi/")
                            and not original.get_path_name().startswith(namespace + "/"),
                            "Unreviewed/repeated house finish source")
                    planned.append((actor, component, slot, original, recipe(kind), identity, semantic))
    coverage = {row[4]["kind"] for row in planned}
    require({"mineral-plaster", "standing-seam-coating", "exterior-timber"} <= coverage
            and bool(coverage & {"powder-coated-frame", "powder-coated-metal"}),
            "House finish semantic coverage incomplete: " + str(sorted(coverage)))
    report = {"schemaVersion": 1, "owner": OWNER, "status": "authored-reload-pending",
              "bindings": [], "materials": [], "geometryModified": False, "collisionModified": False,
              "originalMeshMaterialSlotsModified": False, "mapSaved": False,
              "nativeVisualAccepted": False, "performanceAccepted": False,
              "limits": ["Finish microdetail and variance are authored, not measured installed products.",
                         "No new bevel or window reveal geometry is inferred from bounds.",
                         "The caller must save/reload and verify the whole native witness and imagery."]}
    cache = {}
    # Prepare all owned assets before changing any actor binding.
    for _, _, _, original, plan, _, _ in planned:
        key = digest({"source": original.get_path_name(), "recipe": plan})
        if key not in cache:
            material, entry = writer.material(original, plan)
            cache[key] = material
            report["materials"].append(entry)
    for actor, component, slot, original, plan, identity, semantic in planned:
        key = digest({"source": original.get_path_name(), "recipe": plan})
        material = cache[key]
        component.set_material(slot, material)
        require(component.get_material(slot).get_path_name() == material.get_path_name(),
                "House finish binding readback failed")
        report["bindings"].append({"actor": actor.get_path_name(), "component": component.get_path_name(),
            "componentName": component.get_name(), "componentPath": component.get_path_name(), "slot": slot, "before": original.get_path_name(),
            "after": material.get_path_name(), "sourceId": identity, "sourceName": semantic, "kind": plan["kind"]})
    for entry in report["materials"]:
        source = u.EditorAssetLibrary.load_asset(entry["before"])
        require(writer.snapshot(source) == entry["sourceGraph"], "House source changed after bindings")
    return report


def verify(u, actors, report):
    """Fresh-process graph and binding readback after the caller reloads its map."""
    writer = Writer(u, "/Game/Brezi/VisualUpgrade")
    components = {c.get_path_name(): c for actor in actor_list(actors)
                  for c in actor.get_components_by_class(u.StaticMeshComponent)}
    for binding in report["bindings"]:
        component = components.get(binding["componentPath"])
        require(component and component.get_material(binding["slot"]).get_path_name() == binding["after"],
                "Reloaded house finish component binding differs")
    for entry in report["materials"]:
        material = u.EditorAssetLibrary.load_asset(entry["asset"])
        original = u.EditorAssetLibrary.load_asset(entry["before"])
        require(material and original and writer.snapshot(material) == entry["graph"]
                and writer.snapshot(original) == entry["sourceGraph"], "Reloaded house finish graph differs")
        require(roots(u, material) == entry["nodeDelta"]["newRoots"]
                and roots(u, original) == entry["nodeDelta"]["originalRoots"], "Reloaded house outputs differ")
    return {"bindingsVerified": len(report["bindings"]), "materialGraphsVerified": len(report["materials"]),
            "sourceMaterialGraphsUnchanged": True, "nativeVisualAccepted": False}
