"""A photographed daylight sky in the active C/B/B map, driven by its existing sun.

Prepare the hemisphere EXR outside Unreal with
    uv run --with numpy --with OpenEXR scripts/unreal/exterior-photo-daylight.py OUTPUT
The level authoring runner calls apply and verify in the editor.
"""
import hashlib
import json
import math
from pathlib import Path
from urllib.request import urlretrieve

SOURCE_ID = "kloofendal_48d_partly_cloudy_puresky"
SOURCE_FILE = SOURCE_ID + "_4k.exr"
SOURCE_URL = "https://dl.polyhaven.org/file/ph-assets/HDRIs/exr/4k/" + SOURCE_FILE
SOURCE_SHA = "c63773fc7392f0fcac48edc48e1fd72afd79b1e1033c9618c7b0dc3f19313a16"
TEXTURE = "T_Kloofendal48_DiffuseSky"
TAG = "BreziPhotographedDaylight"
CLOUD_BASE = "/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud"
# The transition animates 80,000 lux to 0.15 lux logarithmically. Crossfade in
# daylight; once night arrives both the original atmosphere and cloud are intact.
SUN_Y = "dot(Lux,float3(.2126,.7152,.0722))"
DAY_WEIGHT = "smoothstep(7.0,13.0,log2(max(" + SUN_Y + ",1.e-5)))"


def require(value, message):
    if not value:
        raise RuntimeError(message)


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def prepare(output):
    import numpy as np
    import OpenEXR

    directory = Path(output).resolve() / "assets/sky"
    directory.mkdir(parents=True, exist_ok=True)
    source = directory / SOURCE_FILE
    if not source.exists():
        urlretrieve(SOURCE_URL, source)
    require(sha(source) == SOURCE_SHA, "Unexpected Poly Haven HDRI source digest")
    # EXR is linear scene radiance. Preserve its luminance ratios throughout.
    rgb = OpenEXR.File(str(source)).channels()["RGBA"].pixels[:1024, :, :3].copy()
    h, w, _ = rgb.shape
    require((w, h) == (4096, 1024), "Unexpected angular resolution")
    luma = rgb @ np.array([.2126, .7152, .0722])
    sy, sx = np.unravel_index(luma.argmax(), luma.shape)
    lat = (0.5 - (np.arange(h) + .5) / (2*h)) * np.pi
    lon = (np.arange(w) + .5) / w * 2*np.pi
    # Resolve the disc's flux-weighted centroid; the brightest sample can sit
    # anywhere on its plateau. All samples here lie far from the wrap seam.
    def angular_distance(sun_lon, sun_lat):
        cosine = (np.sin(lat[:, None]) * math.sin(sun_lat) +
                  np.cos(lat[:, None]) * math.cos(sun_lat) * np.cos(lon - sun_lon))
        return np.arccos(np.clip(cosine, -1., 1.))

    distance = angular_distance(lon[sx], lat[sy])
    solid_angle = np.cos(lat[:, None]) * (2*np.pi/w) * (np.pi/(2*h))
    disk_weight = np.where(distance < np.deg2rad(.75), luma * solid_angle, 0.)
    flux = disk_weight.sum()
    sun_lon = float((disk_weight * lon).sum() / flux)
    sun_lat = float((disk_weight * lat[:, None]).sum() / flux)
    distance = angular_distance(sun_lon, sun_lat)
    # Remove the photographic solar disc to avoid a second sun in the lighting
    # and reflections. UE supplies the shadow-casting canonical solar disc.
    # Retain the broad photographic light scattering around the sun.
    annulus = (distance > np.deg2rad(.95)) & (distance < np.deg2rad(1.15))
    surround = np.median(rgb[annulus], axis=0)
    mask = np.clip((np.rad2deg(distance)-.65) / .4, 0., 1.)
    mask *= mask * (3.-2.*mask)
    sunless = rgb * mask[:,:,None] + surround * (1.-mask[:,:,None])
    removed = (rgb-sunless) @ np.array([.2126, .7152, .0722])
    direct_illuminance = float((removed * solid_angle * np.cos(distance)).sum())
    require(3 < direct_illuminance < 6 and 47 < math.degrees(sun_lat) < 49,
            "Unexpected photographed solar disc or radiometric range")
    # The texels now express sky luminance per unit direct normal illuminance.
    # Multiplying by the scene sun's lux preserves the sky's relative brightness.
    image = np.ascontiguousarray(np.maximum(sunless / direct_illuminance, 0.), dtype=np.float16)
    prepared = directory / (TEXTURE + ".exr")
    OpenEXR.File({"compression":OpenEXR.ZIP_COMPRESSION}, {"RGB":image}).write(str(prepared))
    info = {
        "source": "https://polyhaven.com/a/" + SOURCE_ID, "license": "CC0-1.0",
        "creators": ["Greg Zaal", "Jarod Guest"], "sourceSha256": SOURCE_SHA,
        "textureSha256": sha(prepared), "width": w, "height": h,
        "sunLongitudeU": sun_lon / (2*math.pi), "sunElevationDegrees": math.degrees(sun_lat),
        "removedSolarIlluminance": direct_illuminance,
    }
    (directory / "photographed-sky.json").write_text(json.dumps(info, indent=2) + "\n")
    return info


def node(u, material, cls, x, y, **properties):
    expr = u.MaterialEditingLibrary.create_material_expression(material, cls, x, y)
    require(expr is not None, "Cannot create " + str(cls))
    for key, value in properties.items():
        expr.set_editor_property(key, value)
    return expr


def custom(u, material, label, code, inputs, width, x, y):
    pins = []
    for key in inputs:
        pin = u.CustomInput()
        pin.set_editor_property("input_name", key)
        pins.append(pin)
    expr = node(u, material, u.MaterialExpressionCustom, x, y, inputs=pins, code=code,
                description=label, output_type=getattr(u.CustomMaterialOutputType, "CMOT_FLOAT"+str(width)))
    for key, (source, channel) in inputs.items():
        require(u.MaterialEditingLibrary.connect_material_expressions(source, channel, expr, key),
                "Cannot connect " + label + " " + key)
    return expr


def finish(u, material):
    errors = list(u.MaterialEditingLibrary.recompile_material(material) or ())
    require(not errors, "Sky shader failed: " + str(errors))
    require(u.EditorAssetLibrary.save_loaded_asset(material, False), "Cannot save " + material.get_name())


def bind(u, expr, prop):
    require(u.MaterialEditingLibrary.connect_material_property(expr, "", prop),
            "Cannot bind sky node to " + str(prop))


def cloud_at_night(u, cloud, folder):
    # Preserve the installed material instance, including its original parameter
    # overrides and engine master. Work on owned copies of both.
    assets, lib = u.EditorAssetLibrary, u.MaterialEditingLibrary
    source = cloud.get_editor_property("material")
    master = source.get_editor_property("parent")
    require(master.get_path_name().split(".")[0] == CLOUD_BASE, "Unrecognized cloud master")
    base = assets.duplicate_asset(CLOUD_BASE, folder + "/M_NightCloud")
    lux = node(u, base, u.MaterialExpressionSkyAtmosphereLightIlluminanceOnGround, -420, -800)
    # At full daylight the underlying volume is empty. Let UE's ray marcher
    # skip its more expensive detail/light evaluations in those samples. During
    # crossfades its original conservative density and packed data stay intact.
    advanced, = [n for n in lib.get_material_expressions(base)
                 if isinstance(n, u.MaterialExpressionVolumetricAdvancedMaterialOutput)]
    pins = list(lib.get_material_expression_input_names(advanced))
    slot, = [i for i, name in enumerate(pins)
             if str(name).replace(" ", "").lower() == "conservativedensity"]
    conservative = lib.get_inputs_for_material_expression(base, advanced)[slot]
    if conservative:
        channel = lib.get_input_node_output_name_for_material_expression(advanced, conservative)
        if isinstance(channel, tuple):
            channel = channel[-1]
        channel = "" if str(channel) == "None" else str(channel)
    else:
        # UE's default when this optional float3 input is unconnected.
        conservative = node(u, base, u.MaterialExpressionConstant3Vector, -380, -1080,
                            constant=u.LinearColor(1.,1.,1.,1.))
        channel = ""
    present = custom(u, base, "Cloud volume occupied", "return 1.-step(8192.," + SUN_Y + ");",
                     {"Lux":(lux,"")},1,-320,-1150)
    multiply = node(u, base, u.MaterialExpressionMultiply, -110,-1130)
    require(lib.connect_material_expressions(conservative, channel, multiply, "A")
            and lib.connect_material_expressions(present, "", multiply, "B")
            and lib.connect_material_expressions(multiply, "", advanced, str(pins[slot])),
            "Cannot bind conservative cloud density")
    for prop in (u.MaterialProperty.MP_SUBSURFACE_COLOR, u.MaterialProperty.MP_EMISSIVE_COLOR):
        previous = lib.get_material_property_input_node(base, prop)
        if previous is None:
            require(prop == u.MaterialProperty.MP_EMISSIVE_COLOR, "Missing volumetric cloud extinction")
            continue
        channel = lib.get_material_property_input_node_output_name(base, prop)
        if isinstance(channel, tuple):
            channel = channel[-1]
        channel = "" if str(channel) == "None" else str(channel)
        gated = custom(u, base, "Original cloud at night", "return Original * (1.-" + DAY_WEIGHT + ");",
                       {"Lux": (lux, ""), "Original": (previous, channel)}, 3, -120, -750)
        bind(u, gated, prop)
    finish(u, base)
    instance = assets.duplicate_asset(source.get_path_name().split(".")[0], folder + "/MI_NightCloud")
    lib.set_material_instance_parent(instance, base)
    lib.update_material_instance(instance)
    require(assets.save_loaded_asset(instance, False), "Cannot save night cloud instance")
    cloud.modify()
    cloud.set_material(instance)
    return source, instance, base


def apply(u, actors, output, namespace):
    directory = Path(output).resolve() / "assets/sky"
    info = json.loads((directory / "photographed-sky.json").read_text())
    prepared = directory / (TEXTURE+".exr")
    require(info["sourceSha256"] == SOURCE_SHA and sha(prepared) == info["textureSha256"],
            "Sky texture does not match the HDRI preparation receipt")
    folder = namespace.rstrip("/") + "/Daylight"
    assets, lib = u.EditorAssetLibrary, u.MaterialEditingLibrary
    tools = u.AssetToolsHelpers.get_asset_tools()
    all_actors = actors.get_all_level_actors()
    sun, = [a for a in all_actors if a.actor_has_tag("BreziSun")]
    cloud_actor, = [a for a in all_actors if isinstance(a,u.VolumetricCloud)]
    cloud = cloud_actor.get_component_by_class(u.VolumetricCloudComponent)
    sky, = [a for a in all_actors if a.actor_has_tag("BreziSky")]
    require(sky.get_component_by_class(u.SkyLightComponent).get_editor_property("real_time_capture"),
            "The photographed sky needs the active real-time sky capture")
    rotation = sun.get_actor_rotation()
    require(abs(-rotation.pitch-info["sunElevationDegrees"]) < 1., "The panorama elevation differs from the map's sun")
    require(not any(a.actor_has_tag(TAG) for a in all_actors), "Photographed sky is already in this map")
    for name in (TEXTURE, "M_PhotographedSky", "M_NightCloud", "MI_NightCloud"):
        require(not assets.does_asset_exist(folder+"/"+name), "Sky assets already present in destination " + folder)
    task = u.AssetImportTask()
    for key, val in dict(filename=str(prepared), destination_path=folder, destination_name=TEXTURE,
                         automated=True, replace_existing=False, save=False).items():
        task.set_editor_property(key,val)
    tools.import_asset_tasks([task])
    texture = assets.load_asset(folder + "/" + TEXTURE)
    require(isinstance(texture, u.Texture2D), "Expected a linear hemisphere texture")
    for key, val in dict(srgb=False, compression_settings=u.TextureCompressionSettings.TC_HDR_COMPRESSED,
                         address_x=u.TextureAddress.TA_WRAP, address_y=u.TextureAddress.TA_CLAMP,
                         max_texture_size=4096).items():
        texture.set_editor_property(key,val)
    require(assets.save_loaded_asset(texture, False), "Cannot save HDR hemisphere")
    m = tools.create_asset("M_PhotographedSky", folder, u.Material, u.MaterialFactoryNew())
    for key,val in dict(shading_model=u.MaterialShadingModel.MSM_UNLIT,two_sided=True,is_sky=True).items():
        m.set_editor_property(key,val)
    eye = node(u, m, u.MaterialExpressionCameraVectorWS, -820, -440)
    # Fix the panorama to the daylight sun once. The photograph never rotates
    # through the sky while the existing day/night controller turns the light.
    u_offset = info["sunLongitudeU"] - ((rotation.yaw+180.) / 360.)
    uv = custom(u, m, "Sky azimuth and elevation",
                "float3 r=normalize(-Eye); return float2(atan2(r.y,r.x)*0.1591549431+"
                + format(u_offset, ".10f") + ",acos(clamp(r.z,0.,1.))*.6366197724);",
                {"Eye":(eye,"")}, 2, -620, -440)
    tex = node(u, m, u.MaterialExpressionTextureSample, -380, -440, texture=texture,
               sampler_type=u.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
    require(lib.connect_material_expressions(uv,"",tex,"UVs"),"Cannot bind sky UV")
    lux = node(u,m,u.MaterialExpressionSkyAtmosphereLightIlluminanceOnGround,-390,-220)
    scattering = node(u,m,u.MaterialExpressionSkyAtmosphereViewLuminance,-390,-80)
    disk = node(u,m,u.MaterialExpressionSkyAtmosphereLightDiskLuminance,-390,60)
    # Keep native aerial scattering immediately below the real site's silhouette.
    # UE already suppresses the disc in sky captures to avoid double specular.
    blend = custom(u, m, "Radiometric daylight and physical night",
        "float day=" + DAY_WEIGHT + "; float above=smoothstep(-.015,.025,-Eye.z);"
        "return lerp(Native, Photo*" + SUN_Y + ",day*above)+Disk;",
        {"Photo":(tex,"RGB"), "Lux":(lux,""), "Native":(scattering,""),
         "Disk":(disk,""), "Eye":(eye,"")},3,-90,0)
    bind(u,blend,u.MaterialProperty.MP_EMISSIVE_COLOR)
    finish(u,m)
    original_cloud, instance, cloud_base = cloud_at_night(u, cloud, folder)
    dome = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0.,0.,0.))
    dome.set_actor_label("Exteriér · fotografovaná denná obloha")
    dome.set_editor_property("tags",[u.Name(TAG), u.Name("BreziVisualUpgrade20261008")])
    dome.set_actor_enable_collision(False)
    comp = dome.get_component_by_class(u.StaticMeshComponent)
    comp.set_mobility(u.ComponentMobility.MOVABLE)
    comp.set_static_mesh(assets.load_asset("/Engine/BasicShapes/Sphere"))
    comp.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    for key, val in dict(cast_shadow=False, affect_distance_field_lighting=False,
                         affect_dynamic_indirect_lighting=False, visible_in_ray_tracing=False,
                         visible_in_real_time_sky_captures=True, generate_overlap_events=False,
                         can_ever_affect_navigation=False).items():
        comp.set_editor_property(key,val)
    # 65 km radius beyond even the 60×60 km terrain context. All photographic
    # coordinates come from view direction, independent of the observer's position.
    dome.set_actor_scale3d(u.Vector(130000.,130000.,130000.))
    comp.set_material(0,m)
    report = {"source":info,"actorTag":TAG,"skyMaterial":m.get_path_name(),"texture":texture.get_path_name(),
              "cloudMaterial":instance.get_path_name(), "originalCloudMaterial":original_cloud.get_path_name(),
              "ownedAssets":[a.get_path_name() for a in (texture,m,instance,cloud_base)],
              "addedActors":[dome.get_path_name()],"changedActors":[cloud_actor.get_path_name()],
              "sunDirectionDegrees":[float(rotation.yaw+180.),float(-rotation.pitch)]}
    verify(u,actors,report)
    return report


def verify(u, actors, report):
    level = actors.get_all_level_actors()
    dome, = [a for a in level if a.actor_has_tag(TAG)]
    comp = dome.get_component_by_class(u.StaticMeshComponent)
    cloud, = [a.get_component_by_class(u.VolumetricCloudComponent) for a in level if isinstance(a,u.VolumetricCloud)]
    require(all(u.EditorAssetLibrary.does_asset_exist(p.split(".")[0]) for p in report["ownedAssets"]),
            "Saved sky assets missing")
    require(comp.get_material(0).get_path_name() == report["skyMaterial"] and
            cloud.get_editor_property("material").get_path_name() == report["cloudMaterial"],
            "Saved sky or cloud binding differs")
    require(not comp.get_editor_property("cast_shadow") and comp.get_collision_enabled() == u.CollisionEnabled.NO_COLLISION
            and comp.get_editor_property("visible_in_real_time_sky_captures"), "Sky visibility/collision differs")
    return {"skyMaterial":report["skyMaterial"],"cloudMaterial":report["cloudMaterial"],
            "radianceTexture":report["texture"],"captureSeesSky":True}


if __name__ == "__main__":
    import sys
    print(json.dumps(prepare(sys.argv[1]), indent=2))
