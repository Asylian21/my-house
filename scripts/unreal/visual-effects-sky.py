"""Owned cloud detail and atmospheric sampling for the isolated Effects R9.

This pass retains the existing physical atmosphere, solar direction, daylight
lux, real-time SkyLight, night controller and distant fog. Native inspect()
records the installed cloud parameter semantics before any authoring. The
caller owns the whole-scene witness, save/reload, packaging and visual review.
"""
import copy
import hashlib
import json
import math
from pathlib import Path

OWNER = "scripts/unreal/visual-effects-sky.py"
PREFIX = "/Game/Brezi/VisualUpgrade/EffectsR9/Sky"

CLOUD_PROPERTIES = (
    "layer_bottom_altitude", "layer_height", "tracing_start_max_distance",
    "tracing_max_distance", "view_sample_count_scale",
    "reflection_view_sample_count_scale_value", "shadow_view_sample_count_scale",
    "shadow_reflection_view_sample_count_scale_value",
    "use_per_sample_atmospheric_light_transmittance",
    "sky_light_cloud_bottom_occlusion", "visible_in_real_time_sky_captures",
)
SUN_PROPERTIES = (
    "intensity", "light_color", "temperature", "use_temperature",
    "atmosphere_sun_light", "atmosphere_sun_light_index", "light_source_angle",
    "cast_shadows", "cast_cloud_shadows", "cloud_shadow_strength",
    "cloud_shadow_on_surface_strength", "cloud_shadow_on_atmosphere_strength",
    "cloud_shadow_extent", "cloud_shadow_map_resolution_scale",
    "cloud_shadow_ray_sample_count_scale", "cloud_scattered_luminance_scale",
)
SKY_PROPERTIES = (
    "intensity", "light_color", "real_time_capture", "source_type",
    "cloud_ambient_occlusion", "cloud_ambient_occlusion_strength",
    "cloud_ambient_occlusion_extent", "cloud_ambient_occlusion_map_resolution_scale",
    "cloud_ambient_occlusion_aperture_scale", "lower_hemisphere_color",
)
ATMOSPHERE_PROPERTIES = (
    "bottom_radius", "atmosphere_height", "multi_scattering_factor",
    "trace_sample_count_scale", "rayleigh_scattering_scale", "rayleigh_scattering",
    "rayleigh_exponential_distribution", "mie_scattering_scale", "mie_scattering",
    "mie_absorption_scale", "mie_absorption", "mie_anisotropy",
    "mie_exponential_distribution", "other_absorption_scale", "other_absorption",
    "sky_luminance_factor", "sky_and_aerial_perspective_luminance_factor",
    "aerial_pespective_view_distance_scale", "height_fog_contribution",
    "aerial_perspective_start_depth", "transmittance_min_light_elevation_angle",
)
FOG_PROPERTIES = (
    "fog_density", "fog_height_falloff", "start_distance", "fog_max_opacity",
    "enable_volumetric_fog", "fog_inscattering_luminance",
    "directional_inscattering_luminance",
)


def require(value, message):
    if not value:
        raise RuntimeError(message)


def native_value(value):
    if value is None or isinstance(value, (str, bool, int, float)):
        if isinstance(value, float):
            require(math.isfinite(value), "Nonfinite atmosphere readback")
        return value
    if all(hasattr(value, key) for key in ("r", "g", "b", "a")):
        return [float(getattr(value, key)) for key in ("r", "g", "b", "a")]
    if hasattr(value, "get_path_name"):
        return value.get_path_name()
    return str(value)


def approximately_equal(left, right, tolerance=1e-5):
    if isinstance(left, bool) or isinstance(right, bool):
        return type(left) is type(right) and left == right
    if isinstance(left, (float, int)) and isinstance(right, (float, int)):
        return math.isfinite(left) and math.isfinite(right) and abs(left-right) <= tolerance
    if isinstance(left, dict) and isinstance(right, dict):
        return left.keys() == right.keys() and all(approximately_equal(left[k], right[k], tolerance) for k in left)
    if isinstance(left, list) and isinstance(right, list):
        return len(left) == len(right) and all(approximately_equal(a, b, tolerance) for a, b in zip(left, right))
    return left == right


def selected(u, actors):
    all_actors = actors.get_all_level_actors()
    rows = {}
    for key, cls, tag in (
        ("sun", u.DirectionalLight, "BreziSun"),
        ("sky", u.SkyLight, "BreziSky"),
        ("atmosphere", u.SkyAtmosphere, None),
        ("cloud", u.VolumetricCloud, None),
        ("fog", u.ExponentialHeightFog, None),
    ):
        found = [a for a in all_actors if isinstance(a, cls) and (tag is None or a.actor_has_tag(tag))]
        require(len(found) == 1, "Sky pass requires exactly one existing " + key)
        rows[key] = found[0]
    return rows


def state(u, actors):
    result = {}
    for key, actor in selected(u, actors).items():
        cls, properties = {
            "sun": (u.DirectionalLightComponent, SUN_PROPERTIES),
            "sky": (u.SkyLightComponent, SKY_PROPERTIES),
            "atmosphere": (u.SkyAtmosphereComponent, ATMOSPHERE_PROPERTIES),
            "cloud": (u.VolumetricCloudComponent, CLOUD_PROPERTIES),
            "fog": (u.ExponentialHeightFogComponent, FOG_PROPERTIES),
        }[key]
        component = actor.get_component_by_class(cls)
        require(component is not None, "Missing existing environment component: " + key)
        location, rotation, scale = actor.get_actor_location(), actor.get_actor_rotation(), actor.get_actor_scale3d()
        result[key] = {
            "actor": actor.get_path_name(), "component": component.get_path_name(),
            "transform": [[float(getattr(location, k)) for k in ("x", "y", "z")],
                          [float(getattr(rotation, k)) for k in ("pitch", "yaw", "roll")],
                          [float(getattr(scale, k)) for k in ("x", "y", "z")]],
            "tags": [str(tag) for tag in actor.get_editor_property("tags")],
            "properties": {k: native_value(component.get_editor_property(k)) for k in properties},
        }
        if key == "cloud":
            result[key]["material"] = native_value(component.get_editor_property("material"))
    return result


def material_parameters(u, material):
    lib = u.MaterialEditingLibrary
    require(isinstance(material, u.MaterialInstanceConstant), "Expected installed cloud material instance")
    result = {"asset": material.get_path_name()}
    for kind in ("scalar", "vector", "texture", "static_switch"):
        names = sorted(str(n) for n in getattr(lib, "get_" + kind + "_parameter_names")(material))
        getter = getattr(lib, "get_material_instance_" + kind + "_parameter_value")
        result[kind] = {name: native_value(getter(material, name)) for name in names}
    parent = material.get_editor_property("parent")
    chain = []
    while isinstance(parent, u.MaterialInstanceConstant):
        require(parent.get_path_name() not in chain, "Cyclic cloud material parent")
        chain.append(parent.get_path_name())
        parent = parent.get_editor_property("parent")
    require(isinstance(parent, u.Material), "Cloud base material missing")
    result["baseMaterial"] = parent.get_path_name()
    result["parentInstances"] = chain
    result["parameterMetadata"] = {}
    for expression in lib.get_material_expressions(parent):
        if isinstance(expression, (u.MaterialExpressionScalarParameter, u.MaterialExpressionVectorParameter)):
            name = str(expression.get_editor_property("parameter_name"))
            item = {"group": str(expression.get_editor_property("group")),
                    "description": str(expression.get_editor_property("desc"))}
            if isinstance(expression, u.MaterialExpressionVectorParameter):
                channels = expression.get_editor_property("channel_names")
                item["channels"] = [str(channels.get_editor_property(k)) for k in ("r", "g", "b", "a")]
            result["parameterMetadata"][name] = item
    return result


def inspect(u, actors):
    environment = state(u, actors)
    cloud = selected(u, actors)["cloud"].get_component_by_class(u.VolumetricCloudComponent)
    material = cloud.get_editor_property("material")
    return {"schemaVersion": 1, "status": "native-sky-source-inspected", "owner": OWNER,
            "environment": environment, "cloudParameters": material_parameters(u, material),
            "sceneChanged": False, "nativeVisualQualityAccepted": False}


def recipe(source):
    """Bounded authoring trial against inspected UE5.8 channel semantics.

    Sampling scales are requests, subject to the engine's scalability caps.
    They are not a claim about effective ray counts or GPU performance.
    """
    require(source.get("status") == "native-sky-source-inspected", "Native cloud inspection required")
    parameters = source["cloudParameters"]
    require(parameters["baseMaterial"] ==
            "/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud.m_SimpleVolumetricCloud",
            "Unreviewed cloud shader topology")
    semantics = {
        "Layout_CloudType": ["Stratocumulus", "Altostratus", "Cirrostratus", "Nimbostratus (Storm)"],
        "Layout_WindControls": ["Velocity.X", "Velocity.Y", "Velocity.Z", "VelocityScale"],
        "Noise1_Coordinates": ["Scale.X", "Scale.Y", "Scale.Z", "WindMultiplier"],
        "Noise2_Coordinates": ["Scale.X", "Scale.Y", "Scale.Z", "WindMultiplier"],
        "Noise3_Coordinates": ["Scale.X", "Scale.Y", "Scale.Z", "WindMultiplier"],
        "Noise_Strength": ["Noise1", "Noise2", "Noise3", "StormyDistortFactor"],
        "Noise_Bias": ["Noise1", "Noise2", "Noise3", "N / A"],
        "Phase_Controls": ["Phase A", "Phase B", "Phase Blend", "N / A"],
        "Multiscatter_Controls": ["Intensity", "Occlusion", "Eccentricity", "N / A"],
    }
    for name, channels in semantics.items():
        require(parameters["parameterMetadata"].get(name, {}).get("channels") == channels,
                "Native cloud parameter semantics changed: " + name)
    require(source["environment"]["sky"]["properties"]["real_time_capture"] is True,
            "Owned cloud detail requires the retained real-time SkyLight")
    require(parameters["scalar"].get("StormClouds") == 0., "Review an existing storm before refining fair-weather clouds")
    # R11 removed the region-bearing layout channel. R13 restored coverage but
    # moved the source's overhead formations to a soft band near the horizon.
    # Preserve the actual R8 layout, layer and primary noise bulk; reserve new
    # noise for small edge detail. StormClouds=0 retains the normal cloud shader.
    source_vectors = parameters["vector"]
    noise_strength = list(source_vectors["Noise_Strength"])
    noise_strength[2] = .055
    scalars = {"Cloud_GlobalCoverage": -.12, "Cloud_GlobalDensity": .011,
               "Layout_CloudGlobalScale": parameters["scalar"]["Layout_CloudGlobalScale"]}
    vectors = {
        "Layout_CloudType": list(source_vectors["Layout_CloudType"]),
        "Layout_CloudPerTypeScale": list(source_vectors["Layout_CloudPerTypeScale"]),
        "Layout_WindControls": [1., .32, 0., .18],
        "Noise1_Coordinates": list(source_vectors["Noise1_Coordinates"]),
        "Noise2_Coordinates": list(source_vectors["Noise2_Coordinates"]),
        "Noise3_Coordinates": [42., 49., 33., 5.8],
        "Noise3_MultChannel": list(source_vectors["Noise3_MultChannel"]),
        "Noise_Bias": list(source_vectors["Noise_Bias"]),
        "Noise_Strength": noise_strength,
        "Phase_Controls": [.75, .10, .45, 1.],
        "Multiscatter_Controls": [.72, .22, .22, 1.],
        "Cloud_AlbedoColor": [.98, .98, .98, .40],
    }
    switches = {"UseNoise3": True}
    for kind, updates in (("scalar", scalars), ("vector", vectors), ("static_switch", switches)):
        require(set(updates) <= parameters[kind].keys(), "Native cloud parameter missing: " + kind)
    return {
        "revision": "physical-cloud-source-bulk-r14",
        "componentChanges": {
            "cloud": {"layer_bottom_altitude": source["environment"]["cloud"]["properties"]["layer_bottom_altitude"],
                      "layer_height": source["environment"]["cloud"]["properties"]["layer_height"],
                      "view_sample_count_scale": 1.5,
                      "reflection_view_sample_count_scale_value": 1.5,
                      "shadow_view_sample_count_scale": 1.15,
                      "shadow_reflection_view_sample_count_scale_value": 1.25},
            "sun": {"cloud_shadow_extent": 5.0},
            "sky": {"cloud_ambient_occlusion_strength": .30, "cloud_ambient_occlusion_extent": 5.0},
            "atmosphere": {"trace_sample_count_scale": 1.25},
        },
        "scalarParameters": scalars, "vectorParameters": vectors, "staticSwitchParameters": switches,
        "appearanceIntent": [
            "Preserved overhead source formations, layout scale and primary volume bulk with fine edge detail and open blue intervals.",
            "Third volume-noise sample adds low-amplitude edge breakup instead of an unbroken soft gray blanket.",
            "Slow diagonal advection retains natural cloud evolution without storm emission or lightning.",
            "Dual forward phase scattering retains brighter visible cloud faces and edge highlights; multiple scattering remains bounded.",
            "A smaller existing cloud shadow/AO map extent concentrates its unchanged pixel budget around the camera.",
        ],
        "atmosphereCoefficientsRetained": True, "sunLuxDirectionAndColorRetained": True,
        "nightControllerRetained": True, "realTimeSkyCaptureRetained": True, "fogRetained": True,
        "sourceCloudLayerRetained": True, "sourceCloudLayoutRetained": True,
        "sourcePrimaryNoiseBulkRetained": True,
        "extraVolumeNoiseSamplesPerEvaluation": 1,
        "skyCoverageVisualTarget": [.30, .45],
        "skyCoverageTargetMeasured": False,
        "effectiveRayCountsVerified": False, "samplingScalabilityCapsModified": False,
        "nativeGeometryModified": False, "visualAcceptanceRequired": True, "performanceAccepted": False,
        "parameterReference": "https://dev.epicgames.com/documentation/unreal-engine/volumetric-cloud-material-in-unreal-engine",
    }


def plan_digest(plan):
    return hashlib.sha256(json.dumps(plan, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def expected_environment(source, plan, material):
    expected = copy.deepcopy(source["environment"])
    for key, changes in plan["componentChanges"].items():
        expected[key]["properties"].update(changes)
    expected["cloud"]["material"] = material
    return expected


def expected_parameters(source, plan, material):
    expected = copy.deepcopy(source["cloudParameters"])
    expected["asset"] = material
    for kind, updates in (("scalar", "scalarParameters"), ("vector", "vectorParameters"),
                          ("static_switch", "staticSwitchParameters")):
        expected[kind].update(plan[updates])
    return expected


def set_parameter_verified(u, material, kind, name, value):
    """Use native value + override readback; UE5.8 setter bool is defective.

    Installed MaterialEditingLibrary.cpp SetMaterialInstanceScalar/Vector/
    StaticSwitchParameterValue perform the mutation then return the unchanged
    local bResult=false. Neither true nor false establishes the authored value.
    Names, native getters and the explicit override flag provide the contract.
    """
    lib = u.MaterialEditingLibrary
    names = {str(n) for n in getattr(lib, "get_" + kind + "_parameter_names")(material)}
    require(name in names, "Cloud setter parameter absent from native material: " + name)
    native = u.LinearColor(*value) if kind == "vector" else value
    result = getattr(lib, "set_material_instance_" + kind + "_parameter_value")(material, name, native)
    observed = native_value(getattr(lib, "get_material_instance_" + kind + "_parameter_value")(material, name))
    override = bool(lib.is_material_instance_parameter_overridden(material, name))
    require(approximately_equal(observed, value) and override,
            "Cloud native parameter/override readback failed: " + name)
    return {"kind": kind, "name": name, "requested": value, "observed": observed,
            "override": override, "setterBooleanDiagnosticOnly": bool(result)}


def apply(u, actors, output, namespace):
    output = Path(output)
    inspected_path = output / "sky-source-inspection.json"
    require(inspected_path.is_file(), "Review and save the native cloud inspection before authoring")
    source = json.loads(inspected_path.read_text())
    before = inspect(u, actors)
    require(approximately_equal(before, source), "Sky environment changed after the reviewed native probe")
    plan = recipe(before)
    require(namespace.rstrip("/") in (PREFIX, PREFIX.rsplit("/", 1)[0], "/Game/Brezi/VisualUpgrade"),
            "Sky materials require the isolated EffectsR9 namespace")
    target = PREFIX + "/MI_PhysicalCloudDetail_" + plan_digest(plan)[:16]
    require(not u.EditorAssetLibrary.does_asset_exist(target), "Refuse to overwrite an existing cloud candidate")
    rows = selected(u, actors)
    cc = rows["cloud"].get_component_by_class(u.VolumetricCloudComponent)
    source_material = cc.get_editor_property("material")
    material = u.EditorAssetLibrary.duplicate_asset(source_material.get_path_name().split(".")[0], target)
    require(isinstance(material, u.MaterialInstanceConstant), "Owned cloud instance creation failed")
    lib = u.MaterialEditingLibrary
    parameter_readbacks = []
    for kind, key in (("scalar", "scalarParameters"), ("vector", "vectorParameters"),
                      ("static_switch", "staticSwitchParameters")):
        for name, value in plan[key].items():
            parameter_readbacks.append(set_parameter_verified(u, material, kind, name, value))
    lib.update_material_instance(material)
    require(u.EditorAssetLibrary.save_loaded_asset(material), "Owned cloud instance save failed")
    classes = {"cloud": u.VolumetricCloudComponent, "sun": u.DirectionalLightComponent,
               "sky": u.SkyLightComponent, "atmosphere": u.SkyAtmosphereComponent}
    for key, properties in plan["componentChanges"].items():
        component = rows[key].get_component_by_class(classes[key])
        for name, value in properties.items():
            component.set_editor_property(name, value)
    cc.set_material(material)
    report = {
        "schemaVersion": 1, "owner": OWNER, "status": "sky-detail-authored-awaiting-saved-reload-and-native-images",
        "recipe": plan, "recipeSha256": plan_digest(plan), "sourceInspection": source,
        "sourceInspectionPath": str(inspected_path.resolve()),
        "sourceInspectionSha256": hashlib.sha256(inspected_path.read_bytes()).hexdigest(),
        "sourceMaterial": source_material.get_path_name(), "material": material.get_path_name(),
        "ownedAssets": [material.get_path_name()], "addedActors": [],
        "changedActors": [{"actor": before["environment"][key]["actor"],
                           "previousProperties": before["environment"][key]["properties"],
                           "componentChanges": changes}
                          for key, changes in plan["componentChanges"].items()],
        "expectedEnvironment": expected_environment(before, plan, material.get_path_name()),
        "expectedCloudParameters": expected_parameters(before, plan, material.get_path_name()),
        "parameterSetterReadbacks": parameter_readbacks,
        "nativeVisualQualityAccepted": False, "performanceAccepted": False,
    }
    report["readback"] = verify(u, actors, report)
    return report


def verify(u, actors, report):
    require(report.get("owner") == OWNER and report.get("recipeSha256") == plan_digest(report["recipe"]),
            "Sky recipe binding changed")
    material_path = report["material"]
    require(material_path.startswith(PREFIX + "/MI_PhysicalCloudDetail_"), "Owned cloud material escaped Effects R9")
    observed = state(u, actors)
    require(approximately_equal(observed, report["expectedEnvironment"]),
            "Native atmosphere/cloud/light/transform readback differs from the declared sky changes")
    source_material = u.load_asset(report["sourceMaterial"])
    require(source_material is not None, "Retained source cloud instance missing")
    require(approximately_equal(material_parameters(u, source_material), report["sourceInspection"]["cloudParameters"]),
            "Source cloud material or inherited engine parameters were modified")
    material = u.load_asset(material_path)
    require(material is not None, "Owned cloud material missing after native reload")
    parameters = material_parameters(u, material)
    require(approximately_equal(parameters, report["expectedCloudParameters"]),
            "Native cloud parameter/texture/switch readback differs from the declared recipe")
    overrides = {}
    for kind, key in (("scalar", "scalarParameters"), ("vector", "vectorParameters"),
                      ("static_switch", "staticSwitchParameters")):
        for name in report["recipe"][key]:
            overrides[name] = bool(u.MaterialEditingLibrary.is_material_instance_parameter_overridden(material, name))
    require(all(overrides.values()), "An owned cloud parameter override was lost after native reload")
    return {"status": "native-sky-detail-readback-verified", "environment": observed,
            "cloudParameters": parameters, "sourceMaterialPreserved": True,
            "actorTransformsAndTagsPreserved": True, "sunIntensityDirectionAndColorPreserved": True,
            "skyIntensityColorAndRealTimeCapturePreserved": True, "fogPreserved": True,
            "materialTextureBindingsPreserved": True, "nativeVisualQualityAccepted": False,
            "ownedParameterOverrides": overrides,
            "performanceAccepted": False}
