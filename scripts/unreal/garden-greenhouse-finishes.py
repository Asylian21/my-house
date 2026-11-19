"""Native shell finishes for the domestic glasshouse. Dimensions in the shaders are cm."""
import importlib.util
from pathlib import Path

OWNER = "scripts/unreal/garden-greenhouse-finishes.py"
NAMES = {
    "frame": "M_Glasshouse_SagePowderCoat",
    "gasket": "M_Glasshouse_EPDM",
    "glass": "M_Glasshouse_FloatGlass",
    "glass_edge": "M_Glasshouse_CutGlassEdge",
    "metal": "M_Glasshouse_ZincHardware",
    "concrete": "M_Glasshouse_PrecastCurb",
}

# Linear reflectance. The aluminum is covered with an opaque dielectric film;
# its glints come from its bevels and microsurface, not exposed bulk metal.
OPAQUE_FINISHES = {
    "frame": dict(color=(.092, .113, .090), metallic=0., specular=.5, roughness=.385,
                  periods=(.085, 5.5, 46.), rough_variation=(.027, .021, .009)),
    "gasket": dict(color=(.012, .014, .013), metallic=0., specular=.31, roughness=.69,
                   periods=(.13, 2.4, 13.), rough_variation=(.032, .021, .009)),
    "metal": dict(color=(.56, .59, .59), metallic=.96, specular=.5, roughness=.32,
                  periods=(.11, 1.1, 8.), rough_variation=(.047, .045, .025)),
}

# Take just the interior aggregate of a single block in the installed CC0
# concrete scan. A continuous mirror inside that rectangle excludes the mortar
# joints. The original exposure and 180 cm capture scale are preserved.
CURB_SCAN_UV = """
float3 a=abs(N);
float2 q=(a.z>=max(a.x,a.y)) ? P.xy :
         float2(dot(P.xy,normalize(float2(-N.y,N.x)+float2(.000001,0.))),P.z);
float2 span=float2(.285,.134);
float2 folded=1.-abs(frac(q/(360.*span)+float2(.37,.19))*2.-1.);
return float2(.188,.017)+span*folded;
"""

CURB_NORMAL = """
float3 n=normalize(N);
float3 a=cross(ddy(P),n), b=cross(n,ddx(P));
float2 dx=ddx(UV), dy=ddy(UV);
float3 t=a*dx.x+b*dy.x, v=a*dx.y+b*dy.y;
float strength=.38*rsqrt(max(max(dot(t,t),dot(v,v)),1e-12));
return normalize(n+strength*(t*Scan.x+v*Scan.y));
"""


# UV0 holds metric distances across and up the glass, UV1 the real pane width
# and its seed. The GLB exporter measures each separately from its lower edge.
PANE_COORDINATES = """
float2 q=UV*100.;
return float4(q,max(0.,min(q.x,Dimensions.x*100.-q.x)),Dimensions.y);
"""

# Mineral traces and a few short drying runs live near individual rubber
# seals. The broad middle of a pane stays clear and only reflects its setting.
PANE_WEATHERING = """
float above=Pane.y, side=Pane.z, seed=Pane.w;
float broken=smoothstep(-.54,.58,.72*Detail.y+.28*Detail.z);
float sill=exp2(-above/(.85+1.45*broken));
float corner=exp2(-side/3.4-above/8.1);
float q=(Pane.x+.16*Detail.y+.11*sin(above*.21+seed))/11.7;
float cell=floor(q)+seed*3.17;
float h=frac(sin(cell*91.337)*12314.926);
float d=abs(frac(q)-(.17+.65*h))*11.7;
float footprint=max(.08,fwidth(Pane.x));
float stroke=(1.-smoothstep(.13,.36+.55*footprint,d))/(1.+1.2*footprint);
float run=stroke*smoothstep(.43,.82,h)*(1.-smoothstep(3.+h*6.,9.+h*15.,above));
float deposit=saturate((.40*sill+.64*corner)*(.15+.85*broken)+run*(.20+.44*broken));
float clean=.5+.5*Detail.z;
float dust=.002+.004*clean+.105*deposit;
float roof=smoothstep(.25,.6,abs(N.z));
float rough=.064+.027*roof+.010*clean+.012*Detail.y+.006*Detail.x+.20*deposit;
float2 waviness=float2(Detail.y*.0025,Detail.z*.0018);
return float4(dust,rough,waviness);
"""


def graph_module():
    path = Path(__file__).with_name("exterior-photo-ground.py")
    spec = importlib.util.spec_from_file_location("brezi_greenhouse_existing_ground", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def connect(lib, source, destination, pin):
    if not lib.connect_material_expressions(source, "", destination, pin):
        raise RuntimeError("Could not connect greenhouse material pin " + pin)


def coordinates(context, material):
    g, u = context.graph, context.u
    return (g.node(material, "metric-position", u.MaterialExpressionWorldPosition),
            g.node(material, "geometric-normal", u.MaterialExpressionVertexNormalWS))


def roughness(context, material, signal_code, periods, base, amplitudes):
    g = context.graph
    position, normal = coordinates(context, material)
    signal = g.custom(material, "metric-finish-detail", signal_code(periods),
                      {"Position": (position, ""), "GeometricNormal": (normal, "")}, 4)
    result = g.custom(material, "filtered-roughness", "return clamp(Base+dot(Detail.rgb,Amp),.015,.97);",
                      {"Base": (g.scalar(material, "base-roughness", base), ""),
                       "Amp": (g.vector(material, "roughness-variation", amplitudes), ""),
                       "Detail": (signal, "")}, 1)
    g.out(result, "ROUGHNESS")
    return signal


def opaque(context, material, kind, signal_code):
    g = context.graph
    finish = OPAQUE_FINISHES[kind]
    g.out(g.vector(material, "finish-reflectance", finish["color"]), "BASE_COLOR")
    g.out(g.scalar(material, "metal-fraction", finish["metallic"]), "METALLIC")
    g.out(g.scalar(material, "surface-specular", finish["specular"]), "SPECULAR")
    signal = roughness(context, material, signal_code, finish["periods"],
                       finish["roughness"], finish["rough_variation"])
    if kind == "frame":
        orange_peel = g.custom(material, "powder-coat-microsurface",
                               "return normalize(float3(.006*Detail.ra,1.));", {"Detail": (signal, "")}, 3)
        g.out(orange_peel, "NORMAL")


def glazing(context, material, edge, signal_code):
    g, u = context.graph, context.u
    material.set_editor_property("blend_mode", u.BlendMode.BLEND_TRANSLUCENT)
    material.set_editor_property("shading_model", u.MaterialShadingModel.MSM_THIN_TRANSLUCENT)
    material.set_editor_property("translucency_lighting_mode", u.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    material.set_editor_property("two_sided", True)
    material.set_editor_property("refraction_method", u.RefractionMode.RM_NONE)
    material.set_editor_property("screen_space_reflections", True)
    g.out(g.scalar(material, "dielectric", 0.), "METALLIC")
    # IOR 1.52 gives 4.26% front-surface reflectance. UE maps Specular=0.5 to 4%.
    g.out(g.scalar(material, "float-glass-interface", .532), "SPECULAR")
    if edge:
        g.out(g.vector(material, "edge-no-diffuse", (0., 0., 0.)), "BASE_COLOR")
        g.out(g.scalar(material, "clear-cut-interface", 0.), "OPACITY")
        g.out(g.scalar(material, "ground-edge-roughness", .19), "ROUGHNESS")
    else:
        position, normal_ws = coordinates(context, material)
        variation = g.custom(material, "sheet-variation", signal_code((.42, 6.8, 34.)),
                             {"Position": (position, ""), "GeometricNormal": (normal_ws, "")}, 4)
        uv = g.node(material, "sill-distance", u.MaterialExpressionTextureCoordinate, coordinate_index=0)
        dimensions = g.node(material, "pane-width-and-seed", u.MaterialExpressionTextureCoordinate, coordinate_index=1)
        pane = g.custom(material, "individual-pane-coordinates", PANE_COORDINATES,
                        {"UV": (uv, ""), "Dimensions": (dimensions, "")}, 4)
        layer = g.custom(material, "rain-and-mineral-traces", PANE_WEATHERING,
                         {"Pane": (pane, ""), "Detail": (variation, ""), "N": (normal_ws, "")}, 4)
        g.out(g.vector(material, "mineral-diffuse", (.36,.34,.29)), "BASE_COLOR")
        g.out(g.custom(material, "deposit-opacity", "return Layer.r;", {"Layer": (layer, "")}, 1), "OPACITY")
        g.out(g.custom(material, "sheet-roughness", "return Layer.g;", {"Layer": (layer, "")}, 1), "ROUGHNESS")
        normal = g.custom(material, "very-shallow-float-glass-ripple", "return normalize(float3(Layer.zw,1.));",
                          {"Layer": (layer, "")}, 3)
        g.out(normal, "NORMAL")
    # ThinTranslucent performs Fresnel and conserves transmitted light. Near-white
    # transmission leaves the interior foliage visible even through two panels.
    through = (.40, .69, .53) if edge else (.983, .994, .987)
    output = g.node(material, "clear-transmission", u.MaterialExpressionThinTranslucentMaterialOutput)
    connect(context.lib, g.vector(material, "glass-transmittance", through), output, "TransmittanceColor")
    connect(context.lib, g.scalar(material, "continuous-pane", 1.), output, "SurfaceCoverage")


def concrete(context, material, maps):
    g = context.graph
    position, normal = coordinates(context, material)
    basis = {"N": (normal, ""), "P": (position, "")}
    uv = g.custom(material, "cut-precast-scan", CURB_SCAN_UV, basis, 2)
    color, normal_map, rough_map = (context.sample(material, path, role, uv)
                                    for role, path in zip(("albedo", "normal", "roughness"), maps))
    neutral = g.custom(material, "grey-warm-cement",
                       "float l=dot(Scan,float3(.2126,.7152,.0722)); "
                       "return lerp(l.xxx,Scan,.24)*1.16;", {"Scan": (color, "RGB")}, 3)
    rough = g.custom(material, "mineral-roughness", "return .46+.44*Scan;", {"Scan": (rough_map, "R")}, 1)
    material.set_editor_property("tangent_space_normal", False)
    relief = g.custom(material, "millimetre-aggregate", CURB_NORMAL,
                      {**basis, "UV": (uv, ""), "Scan": (normal_map, "RGB")}, 3)
    g.out(neutral, "BASE_COLOR")
    g.out(rough, "ROUGHNESS")
    g.out(relief, "NORMAL")
    g.out(g.scalar(material, "dry-mineral-specular", .35), "SPECULAR")


def materials(u, namespace):
    ground = graph_module()
    context = ground.Finishes(u, namespace)
    signal_code = ground.helper().signal_code
    tools = u.AssetToolsHelpers.get_asset_tools()
    assets, lib = context.assets, context.lib
    directory = namespace.rstrip("/") + "/ShellMaterials"
    results = {}
    for kind, name in NAMES.items():
        path = directory + "/" + name
        if assets.does_asset_exist(path):
            material = assets.load_asset(path)
            if not isinstance(material, u.Material) or str(assets.get_metadata_tag(material, "BreziGeneratedBy")) != OWNER:
                raise RuntimeError("Unowned greenhouse material at " + path)
            lib.delete_all_material_expressions(material)
        else:
            material = tools.create_asset(name, directory, u.Material, u.MaterialFactoryNew())
            if material is None:
                raise RuntimeError("Could not create greenhouse finish " + name)
        context.graph.serial = 0
        if kind in OPAQUE_FINISHES:
            opaque(context, material, kind, signal_code)
        elif kind == "concrete":
            concrete(context, material, ground.MAPS["access"])
        else:
            glazing(context, material, kind == "glass_edge", signal_code)
        errors = list(lib.recompile_material(material))
        if errors:
            raise RuntimeError("Greenhouse shader " + name + " failed to compile: " + str(errors))
        assets.set_metadata_tag(material, "BreziGeneratedBy", OWNER)
        if not assets.save_loaded_asset(material, False):
            raise RuntimeError("Could not save greenhouse finish " + name)
        results[kind] = material
    return results
