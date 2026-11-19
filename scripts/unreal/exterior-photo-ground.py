"""Physical garden finishes for the installed C/B/B scene. The caller owns the map."""
import importlib.util
import json
from collections import Counter
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
ROOT = SCRIPTS.parents[1]
OWNER = "scripts/unreal/exterior-photo-ground.py"
SOIL = "/Game/Brezi/Exterior20260926/Textures/T_Exterior_albedo_3b655de96161164b"
CONCRETE = "/Game/Brezi/Archviz/Textures/T_concrete_pavement_"
GRAVEL = "/Game/Brezi/Rural20260923/Textures/T_Gravel_"
MAPS = {
    "access": (CONCRETE+"albedo_e5a1cecfe776", CONCRETE+"normal_72def937e418", CONCRETE+"roughness_e97b7d190dcd"),
    "gravel": (GRAVEL+"diffuse_27c8953655dd", GRAVEL+"normal_90f2f2201614", GRAVEL+"roughness_76f84ef27c72"),
}
VINE_SURFACES = {
    "EX_context_surface_6019_core_57": ("lane", "M_context_track"),
    "EX_context_surface_6019_shoulder_58": ("shoulder", "M_context_meadow"),
    "EX_context_surface_6021_surface_60": ("fallow", "M_context_fallow"),
}
FARM_SOIL = "/Game/Brezi/Exterior20260926/Textures/T_Exterior_albedo_5b2aa6ce68bf82c1_srcsrgb"
EXPECTED = {"lane":1, "shoulder":1, "fallow":1, "ground":1, "blade":40, "street":2, "access":3, "step":4, "gravel":3, "frontage":1}
NOISE = """
struct GroundVariation {
    float hash(float2 p) {float3 h=frac(float3(p.xyx)*.1031); h+=dot(h,h.yzx+33.33); return frac((h.x+h.y)*h.z);}
    float value(float2 p) {float2 i=floor(p),f=frac(p); f=f*f*(3.-2.*f);
        return lerp(lerp(hash(i),hash(i+float2(1,0)),f.x),lerp(hash(i+float2(0,1)),hash(i+1.),f.x),f.y);}
}; GroundVariation n;
"""
# Shared continuous soil-moisture gradient reaches across every blade cluster.
TURF = NOISE + """
float2 q=P.xy;
float damp=n.value(q/260.+float2(7.1,-29.4));
float fine=n.value(q/67.+float2(-8.9,14.3));
float dryness=smoothstep(.37,.78,.70*damp+.30*fine);
float2 mowUV=float2(q.x*.799+q.y*.601,-q.x*.601+q.y*.799);
float mowing=.98+.035*sin(mowUV.x*.035+n.value(q/340.)*.48);
float3 tint=lerp(float3(.61,.85,.68),float3(1.02,.95,.70),dryness);
return max(float3(0,0,0),Source*tint*mowing*(.83+.25*fine)*Height);
"""


def helper():
    spec = importlib.util.spec_from_file_location("exterior_photo_ground_graph", SCRIPTS/"visual-upgrade-exterior.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def semantic_label(label):
    # Surface repair retains the source label after the generated actor prefix;
    # more than one repair can have been applied to the same original mesh.
    while label.startswith(("VU_Clipped_", "VU_SurfaceRoundtrip")) and " · " in label:
        label = label.split(" · ",1)[1]
    return label


def classify(label, material):
    if label in VINE_SURFACES:
        kind, expected_material = VINE_SURFACES[label]
        return kind if material == expected_material else None
    if label == "parcel_outer_raw_soil" and material == "M_context_meadow":
        return "frontage"
    if label.startswith("EX_lawn_photo_") and material == "M_lawn_photographic_blade":
        return "blade"
    if label.startswith("DOM_00001 · Parcela") and material.startswith("M_ground_"):
        return "ground"
    if "Miestna komunikácia 6012/1" in label and material.startswith("M_Rural_road_"):
        return "street"
    if "Spádované samostatné napojenie" in label:
        return "access"
    if "Záhradný nášľap · ilustračný koncept" in label:
        return "step"
    if label.startswith("DOM_") and "Kačírek ·" in label:
        return "gravel"
    return None


def footprint(u, component):
    mesh = component.get_editor_property("static_mesh")
    description = mesh.get_static_mesh_description(0)
    transform = component.get_world_transform()
    triangles = []
    for i in range(description.get_triangle_count()):
        triangle = []
        for corner in range(3):
            vi = description.get_triangle_vertex_instance(u.TriangleID(id_value=i), corner)
            p = description.get_vertex_position(description.get_vertex_instance_vertex(vi))
            world = u.MathLibrary.transform_location(transform, u.Vector(p.x, p.y, p.z))
            triangle.append((float(world.x), float(world.y)))
        triangles.append(triangle)
    return triangles


def mask_code(triangles):
    # Each installed access mesh has two or four triangles. Their exact union
    # also follows the bend at the side gate.
    tests = []
    for triangle in triangles:
        signed_area = sum(x*triangle[(i+1)%3][1]-y*triangle[(i+1)%3][0] for i,(x,y) in enumerate(triangle))
        if signed_area == 0:
            raise ValueError("Zero-area access triangle")
        halfplanes = []
        for i,(ax,ay) in enumerate(triangle):
            bx,by = triangle[(i+1)%3]
            dx,dy = bx-ax, by-ay
            sign = 1 if signed_area>0 else -1
            length = (dx*dx+dy*dy)**.5
            nx,ny = -dy*sign/length, dx*sign/length
            offset = nx*ax+ny*ay
            halfplanes.append(f"dot(P.xy,float2({nx:.12f},{ny:.12f})) >= {offset:.12f}")
        tests.append("("+" && ".join(halfplanes)+")")
    return "return ("+" || ".join(tests)+") ? 0.0 : Coverage;"


class Finishes:
    def __init__(self, u, namespace):
        self.u, self.assets, self.lib = u, u.EditorAssetLibrary, u.MaterialEditingLibrary
        self.graph = helper().Writer(u, namespace)
        self.path = namespace.rstrip("/")+"/GardenGround"
        self.stone = None

    def texture_maps(self, kind):
        if kind != "step":
            return MAPS[kind]
        if self.stone:
            return self.stone
        u = self.u
        inputs = json.loads((SCRIPTS/"pool-coping/inputs.json").read_text())["maps"]
        self.stone = []
        for role, source in [("albedo","Diffuse"), ("normal","nor_gl"), ("roughness","Rough")]:
            cfg = inputs[source]
            folder = self.path+"/Textures"
            name = "T_GardenGranite_"+role
            path = folder+"/"+name
            t = self.assets.load_asset(path) if self.assets.does_asset_exist(path) else None
            if t is None:
                task = u.AssetImportTask()
                settings = dict(filename=str(ROOT/cfg["path"]), destination_path=folder, destination_name=name,
                                automated=True, save=False, replace_existing=False, factory=u.TextureFactory())
                for prop,val in settings.items():
                    task.set_editor_property(prop,val)
                u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
                t, = task.get_objects()
                compression = {"albedo":u.TextureCompressionSettings.TC_DEFAULT,"normal":u.TextureCompressionSettings.TC_NORMALMAP,"roughness":u.TextureCompressionSettings.TC_MASKS}
                t.set_editor_property("compression_settings",compression[role])
                t.set_editor_property("srgb",role=="albedo")
                t.set_editor_property("flip_green_channel",role=="normal")
                t.set_editor_property("max_texture_size",2048)
                self.assets.set_metadata_tag(t,"BreziGeneratedBy",OWNER)
                if not self.assets.save_loaded_asset(t,False):
                    raise RuntimeError("Cannot save granite map "+path)
            self.stone.append(t.get_path_name())
        return self.stone

    def sample(self, material, path, role, uv):
        u = self.u
        texture = self.assets.load_asset(path)
        if not texture:
            raise RuntimeError("Missing native surface map "+path)
        sampler = {"albedo":u.MaterialSamplerType.SAMPLERTYPE_COLOR,"normal":u.MaterialSamplerType.SAMPLERTYPE_NORMAL,"roughness":u.MaterialSamplerType.SAMPLERTYPE_MASKS}[role]
        node = self.graph.node(material,role,u.MaterialExpressionTextureSample,texture=texture,sampler_type=sampler)
        if not self.lib.connect_material_expressions(uv,"",node,"UVs"):
            raise RuntimeError("Could not attach metric coordinates")
        return node

    def vineyard_surface(self, material, kind, pos):
        g = self.graph
        position = {"P":(pos,"")}
        uv = g.custom(material,"vineyard-scan-metres","return P.xy/200.;",position,2)
        # Offset and rotate the soil phase relative to the stone photograph so that
        # the stones, mud and turf never share a visible repeating tile boundary.
        earth_uv = g.custom(material,"earth-phase","return float2(dot(P.xy,float2(.80,.60)),dot(P.xy,float2(-.60,.80)))/200.+float2(.29,.43);",position,2)
        stone = self.sample(material,MAPS["gravel"][0],"albedo",uv)
        earth = self.sample(material,FARM_SOIL,"albedo",earth_uv)
        turf = self.sample(material,SOIL,"albedo",uv)
        # Boundary lines are derived from the two long straight segments of the
        # 6019 core. Both are valid over the common stretch [-7604.7,1317.5] cm.
        # The fade also meets the outside boundaries of the 6021 fallow and
        # opposing 6019 shoulder and returns completely to the aerial imagery.
        camera = g.node(material,"viewer-position",self.u.MaterialExpressionCameraPositionWS)
        area = g.custom(material,"vineyard-lane-coordinates",NOISE+"""
float farY=-3614.25+(P.x+8278.66)*(-592.23/9788.65);
float nearY=-4087.13+(P.x+7604.71)*(-634.30/8922.20);
float inside=min(farY-P.y,P.y-nearY);
// The fourth parcel on the outside of the fallow and the vineyard on the
// opposite side retain the primary orthophoto. Feather towards both actual
// local field boundaries before their unmodified surfaces begin.
float outerFallow=-5365.90-.03869*P.x;
float sideFade=smoothstep(0.,135.,P.y-outerFallow)*smoothstep(0.,90.,farY+90.-P.y);
float endFade=smoothstep(-7600.,-6400.,P.x)*(1.-smoothstep(520.,1310.,P.x));
float heightFade=1.-smoothstep(320.,1400.,abs(Camera.z-P.z));
float distanceFade=1.-smoothstep(2700.,7800.,length(Camera.xy-P.xy));
float footprint=sideFade*endFade*heightFade*distanceFade;
float noiseA=n.value(P.xy/175.+float2(13.2,-7.4));
float noiseB=n.value(P.xy/35.+3.);
float wander=(n.value(float2(P.x/600.,7.1))-.5)*22.;
float lateral=P.y-.5*(farY+nearY)-wander;
float track=1.-smoothstep(11.,33.,abs(abs(lateral)-77.));
float fringe=smoothstep(-24.,31.,inside+(noiseB-.5)*38.+(noiseA-.5)*29.);
return float4(footprint,track,fringe,noiseA*.70+noiseB*.30);""",{**position,"Camera":(camera,"")},4)
        color = g.custom(material,"gravel-wheelways-and-herb-edge",NOISE+"""
float broad=Area.w, wheels=Area.y;
float variation=n.value(P.xy/330.+float2(-9.6,6.7));
float islands=smoothstep(.39,.68,.47*variation+.32*broad+.21*n.value(P.xy/62.));
float3 dryEarth=Earth*float3(1.13,1.10,1.04);
float3 meadow=lerp(dryEarth,Grass*float3(.96,1.13,.86),islands*.83+.10);
float rim=smoothstep(.0,.65,Area.z);
float3 verge=lerp(meadow,lerp(dryEarth,Stone*float3(.73,.67,.53),.38+.16*broad),rim);
float3 grit=Stone*float3(.87,.81,.69);
float3 road=lerp(grit,dryEarth,.19+.22*broad+wheels*.16);
road*=lerp(.86,1.13,broad);
return lerp(Source,lerp(verge,road,Area.z),Area.x);""",
            {**position,"Area":(area,""),"Earth":(earth,"RGB"),"Grass":(turf,"RGB"),"Stone":(stone,"RGB"),"Source":g.input(material,"BASE_COLOR")},3)
        g.out(color,"BASE_COLOR")
        if kind in ("lane","shoulder"):
            grit_rough = self.sample(material,MAPS["gravel"][2],"roughness",uv)
            rough = g.custom(material,"compacted-fines-roughness",
                "return lerp(Source,clamp(.42+.50*R-.09*Area.y,.48,.96),Area.x*Area.z);",
                {"Source":g.input(material,"ROUGHNESS"),"R":(grit_rough,"R"),"Area":(area,"")},1)
            g.out(rough,"ROUGHNESS")

    def finish(self, src, kind, access_triangles):
        u, g = self.u,self.graph
        name = self.path+"/M_"+kind+"_"+src.get_name()
        if self.assets.does_asset_exist(name):
            raise RuntimeError("Garden finish already exists "+name)
        m = self.assets.duplicate_asset(src.get_path_name(),name)
        if not m:
            raise RuntimeError("Could not duplicate ground material "+src.get_path_name())
        pos = g.node(m,"centimetres",u.MaterialExpressionWorldPosition)
        p = {"P":(pos,"")}
        if kind == "frontage":
            # The sculpted frontage rises through the sloped driveway and entrances.
            # Trim only the decorative cover to their actual native footprints.
            coverage = g.input(m,"OPACITY_MASK",g.scalar(m,"default-coverage",1.))
            m.set_editor_property("blend_mode",u.BlendMode.BLEND_MASKED)
            clipped = g.custom(m,"paving-footprint",mask_code(access_triangles),{**p,"Coverage":coverage},1)
            g.out(clipped,"OPACITY_MASK")
        elif kind in ("lane","shoulder","fallow"):
            self.vineyard_surface(m,kind,pos)
        elif kind in ("access","gravel","step"):
            # The full 1.8 m photograph includes the real 600 x 300 mm staggered
            # concrete modules. Horizontal axes align with the approach to the house.
            period = {"access":180., "gravel":175., "step":50.}[kind]
            normal = g.node(m,"geometric-normal",u.MaterialExpressionVertexNormalWS)
            coords = """
float3 a=abs(N); float2 q;
if(a.z>=max(a.x,a.y)) q=P.xy;
else if(a.x>=a.y) q=float2(P.y*sign(N.x),P.z);
else q=float2(-P.x*sign(N.y),P.z);
return q/""" + str(period) + ";"
            uv = g.custom(m,"survey-plane-uv",coords,{**p,"N":(normal,"")},2)
            tex = [self.sample(m,path,role,uv) for path,role in zip(self.texture_maps(kind),("albedo","normal","roughness"))]
            pal = {"access":"float3(.965,1.02,1.07)", "gravel":"float3(.86,.86,.84)", "step":"float3(.77,.765,.735)"}[kind]
            color = g.custom(m,"mineral-weathering",NOISE+"float broad=n.value(P.xy/178.); float m=n.value(P.xy/44.); return Scan*"+pal+"*(.85+.21*broad+.075*m);",
                             {**p,"Scan":(tex[0],"RGB")},3)
            g.out(color,"BASE_COLOR")
            # Provider normals have already been converted to DirectX by the import.
            # Resolve the metric texture tangent frame for both horizontal and side faces.
            m.set_editor_property("tangent_space_normal",False)
            world = g.custom(m,"world-oriented-mineral-normal","""
float3 n=normalize(N); float3 a=abs(n); float3 U=a.z>=max(a.x,a.y)?float3(1,0,0):(a.x>=a.y?float3(0,sign(n.x),0):float3(-sign(n.y),0,0));
float3 T=normalize(U-n*dot(n,U)); float3 B=normalize(cross(n,T));
return normalize(n*max(.18,Map.z)+.74*(T*Map.x-B*Map.y));""",{"N":(normal,""),"Map":(tex[1],"RGB")},3)
            g.out(world,"NORMAL")
            rough = g.custom(m,"mineral-roughness","return clamp(.14+.82*R,.40,.98);",{"R":(tex[2],"R")},1)
            g.out(rough,"ROUGHNESS")
            g.out(g.scalar(m,"mineral-specular",.32),"SPECULAR")
        elif kind == "street":
            # Maintain the road's original 20 x 10 cm bond, sand and scan crop.
            old = self.lib.get_material_property_input_node(m,u.MaterialProperty.MP_BASE_COLOR)
            code = str(old.get_editor_property("code"))
            if "* .40" in code:
                code = code.replace("* .40","* .14")
            elif "*.40" in code:
                code = code.replace("*.40","*.14")
            else:
                raise RuntimeError("Unknown installed road bond recipe")
            old.set_editor_property("code",code)
            color = g.custom(m,"street-mineral-tones",NOISE+"float age=n.value(P.xy/360.); return Source*lerp(float3(.845,.837,.816),float3(1.055,1.025,.99),age);",
                             {**p,"Source":(old,"")},3)
            g.out(color,"BASE_COLOR")
        else:
            source = g.input(m,"BASE_COLOR")
            one = (g.scalar(m,"understory-gain",1.),"")
            if kind == "ground":
                uv = g.custom(m,"thatch-uv","return P.xy/200.+float2(.17,.37);",p,2)
                scan = self.sample(m,SOIL,"albedo",uv)
                mix = g.custom(m,"thatch-under-grass",NOISE+"""
float wear=smoothstep(.42,.83,n.value(P.xy/155.+8.7))*.23;
return lerp(Source,Scan*float3(.79,.91,.64),.14+wear);""",{**p,"Source":source,"Scan":(scan,"RGB")},3)
                source = (mix,"")
            if kind == "blade":
                # Z=-6.5 cm is the horizontal parcel surface in engine space. A
                # root-to-tip light gradient restores contact in dense shadowless tufts.
                height = g.custom(m,"root-tip-occlusion","return lerp(.52,1.04,smoothstep(0.,5.5,P.z+6.5));",p,1)
                one = (height,"")
                sss = g.custom(m,"grounded-transmission","return Source*float3(.67,.80,.61)*Height;",
                               {"Source":g.input(m,"SUBSURFACE_COLOR"),"Height":one},3)
                g.out(sss,"SUBSURFACE_COLOR")
            color = g.custom(m,"managed-turf-tones",TURF,{**p,"Source":source,"Height":one},3)
            if kind == "blade":
                # UV1.x is constant per blade. Only a few tips turn to straw,
                # while their root, atlas silhouette and lighting stay intact.
                blade_id = g.node(m,"blade-identity",u.MaterialExpressionTextureCoordinate,coordinate_index=1)
                color = g.custom(m,"dry-tips","""
float tip=smoothstep(.67,1.,Height);
float straw=smoothstep(.94,.985,BladeUV.x)*tip;
float luminance=dot(Color,float3(.2126,.7152,.0722));
return lerp(Color,luminance*float3(1.30,1.05,.64),straw*.58);""",
                    {"Color":(color,""),"Height":one,"BladeUV":(blade_id,"")},3)
            g.out(color,"BASE_COLOR")
        errors = self.lib.recompile_material(m)
        if errors:
            raise RuntimeError("Garden ground shader error "+str(errors))
        self.assets.set_metadata_tag(m,"BreziGeneratedBy",OWNER)
        if not self.assets.save_loaded_asset(m,False):
            raise RuntimeError("Could not save ground finish "+name)
        return m


def apply(u, actors, output, namespace="/Game/Brezi/VisualUpgrade/ExteriorPhoto"):
    writer = Finishes(u,namespace)
    all_actors = actors.get_all_level_actors() if hasattr(actors,"get_all_level_actors") else actors
    planned = []
    for a in all_actors:
        label = semantic_label(a.get_actor_label())
        if label not in VINE_SURFACES and label != "parcel_outer_raw_soil" and not label.startswith(("DOM_","EX_lawn_photo_")):
            continue
        for c in a.get_components_by_class(u.StaticMeshComponent):
            if (not c.get_editor_property("visible") or c.get_editor_property("hidden_in_game")
                    or not c.get_editor_property("render_in_main_pass")):
                continue
            for slot in range(c.get_num_materials()):
                src = c.get_material(slot)
                kind = classify(label,src.get_name()) if src else None
                if kind:
                    planned.append((a,c,slot,src,kind))
    counts = Counter(row[4] for row in planned)
    if dict(counts) != EXPECTED:
        raise RuntimeError("Review ground scope "+str(counts))
    access_triangles = [triangle for _,component,_,_,kind in planned if kind == "access"
                        for triangle in footprint(u,component)]
    if len(access_triangles) != 8:
        raise RuntimeError("Review the native access mesh footprints")
    cache, bindings = {}, []
    for a,c,slot,src,kind in planned:
        key = (kind,src.get_path_name())
        if key not in cache:
            cache[key] = writer.finish(src,kind,access_triangles)
        target = cache[key]
        c.set_material(slot,target)
        if c.get_material(slot) != target:
            raise RuntimeError("Ground material binding failed")
        bindings.append(dict(actor=a.get_path_name(),actorLabel=a.get_actor_label(),component=c.get_path_name(),
                             componentPath=c.get_path_name(),slot=slot,kind=kind,before=src.get_path_name(),after=target.get_path_name()))
    return dict(owner=OWNER,bindings=bindings,counts=dict(counts),accessTriangles=access_triangles,materials=[dict(kind=k[0],source=k[1],asset=v.get_path_name()) for k,v in cache.items()])


def verify(u, actors, report):
    all_actors = actors.get_all_level_actors() if hasattr(actors,"get_all_level_actors") else actors
    selection = {r["actor"] for r in report["bindings"]}
    components = {c.get_path_name():c for a in all_actors if a.get_path_name() in selection for c in a.get_components_by_class(u.StaticMeshComponent)}
    for binding in report["bindings"]:
        component = components[binding["componentPath"]]
        if not component.get_editor_property("render_in_main_pass"):
            raise RuntimeError("Saved ground binding does not render "+binding["componentPath"])
        actual = component.get_material(binding["slot"])
        if actual.get_path_name() != binding["after"]:
            raise RuntimeError("Reloaded material mismatch "+binding["componentPath"])
        if binding["kind"] == "frontage":
            mask = u.MaterialEditingLibrary.get_material_property_input_node(actual,u.MaterialProperty.MP_OPACITY_MASK)
            if not mask or str(mask.get_editor_property("code")) != mask_code(report["accessTriangles"]):
                raise RuntimeError("Saved frontage coverage differs")
    return {"bindingsVerified":len(report["bindings"]), "materialsVerified":len(report["materials"]),
            "accessTrianglesVerified":len(report["accessTriangles"])}
