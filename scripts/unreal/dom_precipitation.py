"""One world-space animated mesh for the C/B/B weather modes.

Every strip retains its own world position and trajectory when the camera moves.
Only the far boundaries wrap. No new actors, materials or collisions on the map.
"""
import random


QUADS = 14336
FOLDER = '/Game/Brezi/VisualUpgrade/Dom2/Weather'
MATERIAL = 'M_DomPrecipitation'
FIELD = 'SM_DomPrecipitation'

# A compact integer lattice avoids FP16 UV drift. All four vertices recover the
# exact same origin, including when a falling particle wraps at the volume edge.
CORNERS = ((-2, 0, -3), (2, 0, -3), (2, 0, 3), (-2, 0, 3))
UVS = ((0., 0.), (1., 0.), (1., 1.), (0., 1.))


def origins():
    rng = random.Random(19020518)
    seen = set()
    while len(seen) < QUADS:
        p = (rng.randrange(-1600, 1600), rng.randrange(-1600, 1600), rng.randrange(-720, 720))
        if p not in seen:
            seen.add(p)
            yield p


MOTION = """
float2 corner = UV.xy - 0.5;
float3 origin = round(Pos.xyz - float3(corner.x * 4., 0., corner.y * 6.));
float3 h = frac(origin * float3(.1031, .1030, .0973));
h += dot(h, h.yzx + 33.33);
h = frac((h.xxy + h.yzz) * h.zyx);
float density = Strength * lerp(.78, 1., max(Storm, Snow));
float alive = saturate((density - h.y) * 18. + .5);
float fall = lerp(690. + h.x*225. + Storm*130., 48. + h.x*64., Snow);
float2 breeze = float2(.092 + Storm*.19, -.035 - Storm*.085);
float2 drift = breeze*fall;
float2 sway = 0.;
if (Snow > .5) {
    float a = Seconds * (.8 + .6*h.z) + 6.283185*h.y;
    drift = float2(22.,-7.) * (.75 + h.x*.5);
    sway = float2(16.*sin(a) + 4.*cos(2.4*a), 12.*cos(a*.77) + 7.*sin(a*1.7));
}
float3 span = float3(3200., 3200., 1440.);
float3 offset = origin - Eye.xyz + float3(drift, -fall)*Seconds + float3(sway,0.);
offset = (frac(offset/span + .5) - .5) * span;
float distanceCm = length(offset);
float3 centre = Eye.xyz + offset;
alive *= (1. - smoothstep(1310.,1595.,length(offset.xy))) * (1. - smoothstep(609.,716.,abs(offset.z)));
alive *= smoothstep(38.,102.,distanceCm);
float3 dir = offset/max(.001,distanceCm);
float3 rightAxis = float3(-dir.y,dir.x,0.) / max(length(dir.xy), .001);
float3 upAxis = cross(dir,rightAxis);
float3 tail = float3(-breeze,1.);
float lengthCm = lerp((12. + 13.*h.z) * (1. + Storm*.36), 1.1 + 1.7*h.z, Snow);
float widthCm = lerp(.45 + h.x*.29, .98 + h.z*1.64, Snow);
widthCm = max(widthCm, distanceCm * lerp(.00165,.0021,Snow));
lengthCm = max(lengthCm,widthCm);
float3 across = rightAxis * widthCm;
float3 vertical = lerp(tail, upAxis, Snow) * lengthCm;
return centre - Pos.xyz + (across * corner.x + vertical * corner.y) * alive;
"""

# Slab bounds from the active native floor geometry. The main and wing gables
# intersect. Reject each final fragment below either profile, including oblique
# rain at the glass edge and the roofed porch. The small garden house uses the
# installed rotated location from garden-corner-layout and its own roof shape.
COVERAGE = """
float3 p = Hit.xyz;
if (p.z < -17.) return 0.;
if (p.z < 2. && p.x > -477. && p.x < -165. && p.y > -751. && p.y < -579.) return 0.;
if (p.x > -890. && p.x < 1298. && p.y > -54. && p.y < 794.
    && p.z < 565. - .57735*abs(p.y - 370.)) return 0.;
if (p.x > 570. && p.x < 1298. && p.y > -1137.5 && p.y < 383.
    && p.z < 565. - .67451*abs(p.x - 934.)) return 0.;
float2 g = p.xy - float2(-1366.5054,-978.1310);
float2 localGlass = abs(float2(dot(g,float2(-.999169,.040759)),dot(g,float2(-.040759,-.999169))));
if (localGlass.x < 104. && localGlass.y < 134. && p.z < 195. - .4421*localGlass.x) return 0.;
float2 q = UV.xy * 2. - 1.;
float ray = saturate(1. - q.x*q.x) * (1. - smoothstep(.22,1.,abs(q.y + .08)));
float flake = 1. - smoothstep(.13, .99, dot(q,q));
float rangeWeight = 1. - .54 * smoothstep(500.,1600.,length(p-Eye.xyz));
float coverage = lerp(ray * (.35 + Storm*.09), flake*.84, Snow);
return coverage * rangeWeight * (.35 + .65*sqrt(saturate(Strength)));
"""

# Use the scene's measured global exposure, like the existing fireplace. Bound
# daylight compensation and let night precipitation remain softer than daylight.
RADIANCE = """
float scale = clamp(1. / max(Exposure,.00001),.1,25000.);
float daylight = smoothstep(2.,11.,log2(max(scale,1.)));
float3 tint = lerp(float3(.64,.79,.91),float3(.88,.94,1.),Snow);
return tint * (scale * lerp(.22,1.13,daylight) * (1. + Snow*.31));
"""


def require(value, message):
    if not value:
        raise RuntimeError('Dom precipitation: ' + message)
    return value


def shader(u):
    lib = u.MaterialEditingLibrary
    material = require(u.AssetToolsHelpers.get_asset_tools().create_asset(
        MATERIAL, FOLDER, u.Material, u.MaterialFactoryNew()), 'create material')
    material.set_editor_property('blend_mode', u.BlendMode.BLEND_TRANSLUCENT)
    material.set_editor_property('shading_model', u.MaterialShadingModel.MSM_UNLIT)
    material.set_editor_property('two_sided', True)
    material.set_editor_property('refraction_method', u.RefractionMode.RM_NONE)
    material.set_editor_property('enable_responsive_aa', True)

    def node(cls, x, y, **props):
        expr = require(lib.create_material_expression(material, cls, x, y), 'create expression')
        for key, value in props.items():
            expr.set_editor_property(key, value)
        return expr

    def custom(label, code, sources, width, row, prop):
        pins = []
        for key in sources:
            pin = u.CustomInput()
            pin.set_editor_property('input_name', key)
            pins.append(pin)
        expr = node(u.MaterialExpressionCustom, -440, row, code=code, inputs=pins, description=label,
                    output_type=getattr(u.CustomMaterialOutputType, 'CMOT_FLOAT'+str(width)))
        for key, source in sources.items():
            require(lib.connect_material_expressions(source, 'EyeAdaptation' if key == 'Exposure' else '', expr, key),
                    label + ' input ' + key)
        require(lib.connect_material_property(expr, '', prop), label + ' output')

    def scalar(name, y):
        return node(u.MaterialExpressionScalarParameter, -980, y, parameter_name=name, default_value=0.)

    common = dict(UV=node(u.MaterialExpressionTextureCoordinate, -980, -450),
                  Eye=node(u.MaterialExpressionCameraPositionWS, -980, -275),
                  Strength=scalar('Strength', -75), Storm=scalar('Storm', 100), Snow=scalar('Snow', 275))
    pos = node(u.MaterialExpressionWorldPosition, -980, -880,
               world_position_shader_offset=u.WorldPositionIncludedOffsets.WPT_EXCLUDE_ALL_SHADER_OFFSETS)
    time = node(u.MaterialExpressionTime, -980, -640, ignore_pause=False)
    hit = node(u.MaterialExpressionWorldPosition, -980, 465)
    exposure = node(u.MaterialExpressionEyeAdaptation, -980, 710)
    custom('World rainfall and flake trajectories', MOTION, dict(common, Pos=pos, Seconds=time),
           3, -470, u.MaterialProperty.MP_WORLD_POSITION_OFFSET)
    custom('Soft profile and shelter', COVERAGE, dict(common, Hit=hit), 1, 0, u.MaterialProperty.MP_OPACITY)
    custom('Day and night scatter', RADIANCE, dict(Exposure=exposure, Snow=common['Snow']),
           3, 415, u.MaterialProperty.MP_EMISSIVE_COLOR)
    errors = list(lib.recompile_material(material) or ())
    require(not errors, str(errors))
    require(u.EditorAssetLibrary.save_loaded_asset(material, False), 'save material')
    return material


def field(u, material):
    assets = u.EditorAssetLibrary
    mesh = require(assets.duplicate_asset('/Engine/BasicShapes/Plane', FOLDER + '/' + FIELD), 'create mesh')
    vertices, uv, tris = [], [], []
    for x, y, z in origins():
        i = len(vertices)
        vertices.extend(u.Vector(x+dx, y+dy, z+dz) for dx, dy, dz in CORNERS)
        uv.extend(u.Vector2D(*p) for p in UVS)
        tris.extend((u.IntVector(i, i+1, i+2), u.IntVector(i, i+2, i+3)))
    buffers = u.GeometryScriptSimpleMeshBuffers()
    buffers.set_editor_property('vertices', vertices)
    buffers.set_editor_property('triangles', tris)
    buffers.set_editor_property('uv0', uv)
    dyn = u.DynamicMesh()
    u.GeometryScript_MeshEdits.append_buffers_to_mesh(dyn, buffers)
    require(dyn.get_triangle_count() == QUADS * 2, 'missing weather quads')
    u.GeometryScript_Normals.compute_split_normals(dyn, u.GeometryScriptSplitNormalsOptions(opening_angle_deg=33.),
                                                   u.GeometryScriptCalculateNormalsOptions())
    _, status = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(
        dyn, mesh, u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True),
        u.GeometryScriptMeshWriteLOD(lod_index=0), False)
    require(status == u.GeometryScriptOutcomePins.SUCCESS, 'build mesh')
    mesh.set_material(0, material)
    mesh.set_editor_property('has_navigation_data', False)
    assets.set_metadata_tag(mesh, 'BreziGeneratedBy', 'scripts/unreal/dom_precipitation.py')
    require(assets.save_loaded_asset(mesh, False), 'save mesh')
    require(mesh.get_num_triangles(0) == QUADS * 2, 'saved triangle count')
    return mesh


def run(u, namespace):
    require(namespace.rstrip('/') + '/Weather' == FOLDER, 'wrong release namespace')
    material = shader(u)
    mesh = field(u, material)
    paths = [mesh.get_path_name(), material.get_path_name()]
    return dict(ownedAssets=paths, shapes=paths[:1], materials=paths[1:], quads=QUADS, triangles=QUADS*2,
                worldCellCm=[3200, 3200, 1440], shelters=['main', 'wing', 'glasshouse', 'pool shaft'])
