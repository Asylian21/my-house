"""Cook the Dom weather sky. The host owns the level save and the scene witness.

The original, sunless HDR panorama and the physical atmosphere stay in their
existing graph. Only the duplicate graph receives a weather layer. All high
frequency detail is authored once using the Python standard library. The GPU
only samples filtered 2D textures, including in the real-time sky capture.
"""
from array import array
import hashlib
import math
from pathlib import Path
import random
import struct
import tempfile
import zlib


DOME_TAG = 'BreziPhotographedDaylight'
BASE_SKY = '/Game/Brezi/VisualUpgrade/ExteriorPhoto/Daylight/M_PhotographedSky'
FOLDER = '/Game/Brezi/VisualUpgrade/Dom2/Weather'
SKY = 'M_DomWeatherSky'
STARS = 'T_DomStars'
CLOUDS = 'T_DomStratus'
MOON = 'T_DomMoon'
SIZES = {STARS: 4096, CLOUDS: 1024, MOON: 256}
SCALARS = {'DomHour': 16.5, 'DomNight': 0., 'DomStars': 0., 'DomCloud': 0.,
           'DomMist': 0., 'DomSnow': 0., 'DomFlash': 0.}
VECTORS = {'DomMoon': (.906203, .013775, .422618), 'DomSun': (.62, .62, .48)}
FIELD_COUNT = 5850
BAND_COUNT = 8200
# A great circle inclined to the horizon. Both the density of unresolved
# stars and the resolved points share this basis, fixed in celestial space.
GALACTIC_NORMAL = (-.365, .798, .48)


def _require(value, reason):
    if not value:
        raise RuntimeError('Dom sky: ' + reason)
    return value


def _png(side, samples):
    """Single channel, no profile or alpha conversion, positive Y down."""
    _require(len(samples) == side * side, 'invalid image dimensions')

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))

    rows = b''.join(b'\0' + samples[i:i+side] for i in range(0, len(samples), side))
    return (b'\x89PNG\r\n\x1a\n' +
            chunk(b'IHDR', struct.pack('>2I5B', side, side, 8, 0, 0, 0, 0)) +
            chunk(b'IDAT', zlib.compress(rows, 5)) + chunk(b'IEND', b''))


def _dome_uv(x, y, z):
    # Stereographic rather than longitude/latitude. No wrap seam, overhead
    # pinch or discontinuous derivatives as the viewer turns through north.
    return .5 + .499*x/(1.+z), .5 + .499*y/(1.+z)


def _catalogue():
    """Deterministic artistic sky, not a site-specific astronomical catalogue."""
    rng = random.Random(211221)
    for _ in range(FIELD_COUNT):
        angle = rng.uniform(0., math.tau)
        z = rng.random()
        radius = math.sqrt(1.-z*z)
        # A long faint tail keeps only a few first-magnitude points at
        # the upper end of the camera's adapted nighttime exposure.
        yield radius*math.cos(angle), radius*math.sin(angle), z, .014 + .984*rng.random()**13
    nx, ny, nz = GALACTIC_NORMAL
    length = math.hypot(nx, ny)
    # Build an orthogonal tangent basis with the second vector pointing up.
    tx, ty = -ny / length, nx / length
    for _ in range(BAND_COUNT):
        angle = rng.uniform(0., math.pi)
        width = rng.gauss(0., .115)
        a, b = math.cos(angle), math.sin(angle)
        x, y, z = a*tx - b*nz*ty + width*nx, a*ty + b*nz*tx + width*ny, b*length + width*nz
        norm = math.sqrt(x*x+y*y+z*z)
        yield x/norm, y/norm, abs(z/norm), .009 + .112*rng.random()**5


def _stars(side):
    """Splat subpixel locations with a finite angular point spread function."""
    plane = bytearray(side*side)
    for x, y, z, energy in _catalogue():
        if z < .012:
            continue
        u, v = _dome_uv(x, y, z)
        px, py = u*side-.5, v*side-.5
        # The same projection magnification affects both axes. Preserve
        # angular size at the horizon, not a fixed sprite radius in UVs.
        sigma = max(.43, (.000315+.00019*energy)*side*.499/(1.+z))
        span = int(math.ceil(sigma*3.1))
        scale = -.5/(sigma*sigma)
        weights = [(i, 255.*energy*math.exp((i-px)**2*scale))
                   for i in range(max(int(px)-span, 0), min(int(px)+span+1, side))]
        for j in range(max(int(py)-span, 0), min(int(py)+span+1, side)):
            wy = math.exp((j-py)**2*scale)
            offset = j*side
            for i, wx in weights:
                plane[offset+i] = min(255, plane[offset+i]+int(wx*wy+.5))
    return plane


def _turbulence(side):
    """Periodic, eight-octave cloud structure with soft, non-gridlike ridges."""
    rng = random.Random(463884)
    values = array('f', [0.]) * (side*side)
    period, weight = 6, 1.
    while period < side:
        knots = [[rng.gauss(0., 1.) for _ in range(period)] for _ in range(period)]
        interp = []
        for i in range(side):
            q = i * period / side
            j = int(q)
            t = q-j
            interp.append((j, (j+1) % period, t*t*(3.-2.*t)))
        for row, (j, k, v) in enumerate(interp):
            column = [(a+(b-a)*v)*weight for a, b in zip(knots[j], knots[k])]
            offset = row*side
            for i, m, u in interp:
                values[offset] += column[i]+(column[m]-column[i])*u
                offset += 1
        period *= 2
        weight *= .655
    avg = sum(values)/len(values)
    gain = 42. / math.sqrt(sum((f-avg)**2 for f in values)/len(values))
    return bytearray(min(255, max(0, round(127.+(f-avg)*gain))) for f in values)


def _moon(side):
    """Lunar albedo study. Dark maria, crater shadows, rims and ray systems."""
    rng = random.Random(91910)
    ground = _turbulence(side)
    maria = ((-.29,-.46,.38,.27), (-.60,-.04,.28,.48), (-.23,.12,.19,.15),
             (.19,-.30,.18,.20), (.38,-.09,.21,.17), (.58,.11,.14,.21),
             (.82,-.26,.105,.15), (-.63,.37,.09,.13))
    data = array('f')
    for j in range(side):
        for i in range(side):
            x, y = 2.*(i+.5)/side-1., 2.*(j+.5)/side-1.
            f = ground[j*side+i]/255. - .5
            edge = min(((x-cx)/w)**2 + ((y-cy)/h)**2 for cx, cy, w, h in maria)
            basin = min(1., max(0., (1.13-edge)*2.1 + f*1.9))
            tone = .77 + .32*f - basin*.34 + rng.uniform(-.043, .043)
            data.append(tone)
    craters = [(-.175,.698,.04), (-.33,-.105,.046), (.085,.33,.041)]
    craters.extend((rng.uniform(-1.,1.), rng.uniform(-1.,1.), .005+.036*rng.random()**5)
                   for _ in range(1250))
    for index, (cx, cy, radius) in enumerate(craters):
        px, py, r = (cx+1.)*side/2., (cy+1.)*side/2., radius*side/2.
        extent = int(r*(13 if index < 2 else 1.6)+1)
        for j in range(max(0,int(py)-extent), min(side,int(py)+extent+1)):
            for i in range(max(0,int(px)-extent), min(side,int(px)+extent+1)):
                x, y = (i+.5-px)/r, (j+.5-py)/r
                distance = math.hypot(x, y)
                if distance < 1.35:
                    data[j*side+i] += (.16*math.exp(-40*(distance-1.)**2)
                                       - (.075+.16*x)*max(0., 1.-distance**4))
                elif index < 2 and distance < 13.:
                    ray = abs(math.sin(7.*math.atan2(y,x)+.09*distance))**22
                    data[j*side+i] += .23*ray*(1.-distance/13.)
    return bytearray(min(255, max(0, round(255.*v))) for v in data)


def _textures(u, folder):
    tools = u.AssetToolsHelpers.get_asset_tools()
    assets = u.EditorAssetLibrary
    textures, receipts = {}, {}
    with tempfile.TemporaryDirectory(prefix='dom-weather-') as tmp:
        tasks = []
        for name, generator in ((STARS, _stars), (CLOUDS, _turbulence), (MOON, _moon)):
            side = SIZES[name]
            png = _png(side, generator(side))
            receipts[name] = {'sha256': hashlib.sha256(png).hexdigest(), 'side': side, 'channels': 1}
            path = Path(tmp) / (name + '.png')
            path.write_bytes(png)
            task = u.AssetImportTask()
            for key, value in dict(filename=str(path), destination_path=folder, destination_name=name,
                                   automated=True, replace_existing=False, save=False,
                                   factory=u.TextureFactory()).items():
                task.set_editor_property(key, value)
            tasks.append(task)
        tools.import_asset_tasks(tasks)
        for name in SIZES:
            texture = assets.load_asset(folder + '/' + name)
            _require(isinstance(texture, u.Texture2D), 'texture import ' + name)
            address = u.TextureAddress.TA_WRAP if name == CLOUDS else u.TextureAddress.TA_CLAMP
            settings = dict(srgb=False, compression_settings=u.TextureCompressionSettings.TC_GRAYSCALE,
                            address_x=address, address_y=address, never_stream=True,
                            filter=u.TextureFilter.TF_TRILINEAR,
                            mip_gen_settings=u.TextureMipGenSettings.TMGS_SIMPLE_AVERAGE,
                            max_texture_size=SIZES[name], virtual_texture_streaming=False)
            for key, value in settings.items():
                texture.set_editor_property(key, value)
            _require(assets.save_loaded_asset(texture, False), 'texture save ' + name)
            _require(all(texture.get_editor_property(k) == v for k, v in settings.items()),
                     'texture settings mismatch ' + name)
            textures[name] = texture
    return textures, receipts


# High and low cloud decks move at independent speeds. Height is softened near
# the horizon to keep planar noise from repeating into a vanishing point.
HIGH_CLOUD = """
float3 d = normalize(-Eye);
float2 p = d.xy / (.19 + max(0., d.z));
return p*.112 + float2(.00039, -.00016)*Seconds;
"""
LOW_CLOUD = """
float3 d = normalize(-Eye);
float2 p = d.xy / (.26 + max(0., d.z));
float2 drift = float2(.0013, -.00048)*Seconds;
return float2(p.x-.42*p.y, p.y+.42*p.x)*.197 + drift + .059*(Cirrus-.5);
"""
DETAIL_CLOUD = """
float3 d = normalize(-Eye);
float2 p = d.xy / (.31 + max(0., d.z));
return float2(p.y,p.x)*.865 + float2(-.0022,.0057)*Seconds + float2(.12,.37);
"""
SKY_FRAME = """
float3 r = normalize(-Eye);
float hourAngle = (23.-Clock)*.261799388;
float c = cos(hourAngle), s = sin(hourAngle);
return float3(c*r.x-s*r.y, s*r.x+c*r.y, r.z);
"""
STAR_UV = 'return .5 + .499*Axis.xy/(1.+max(0.,Axis.z));'
# Match the galactic ridges and dust clouds to the projected great circle.
NEBULA_UV = """
float plane = dot(Axis,float3(-.365,.798,.48));
float tangent = dot(Axis,float3(-.9094,-.416,0.));
return float2(.5+.47*tangent, .53+1.23*plane+.12*Axis.z);
"""
MOON_UV = """
float3 r = normalize(-Eye);
float3 m = normalize(MoonVector.rgb);
float3 rightV = normalize(float3(-m.y,m.x,0.));
float3 upV = cross(m,rightV);
return .5 + float2(dot(r,rightV),-dot(r,upV))/.0134;
"""


# Keep all scene radiance linear. The camera adapts to both 96,000 lux and
# .15 lux. The lunar disc deliberately has a bounded peak for this lens.
RADIANCE = """
float3 r = normalize(-Eye);
float elevation = max(0.,r.z);
float visible = smoothstep(-.015,.025,r.z);
float airMass = 1./(.075+elevation);
float horizon = exp2(-9.8*elevation);
float3 sun = normalize(SunVector.rgb);
float3 moon = normalize(MoonVector.rgb);
float luxY = max(1.e-5,dot(Lux,float3(.2126,.7152,.0722)));
float daylight = smoothstep(7.,13.,log2(luxY));
float3 sky = lerp(Native, Photo*luxY, daylight*visible);

// A single directional light supplies the solar disc by day. Fade it before
// that light turns to the lunar direction, even at civil twilight.
float3 direct = Disk*(1.-Night);
float3 lunarDelta = r-moon;
float radius = length(lunarDelta);
float pixel = clamp(fwidth(radius)*.60,.000035,.0022);
float disc = 1.-smoothstep(.0067-pixel,.0067+pixel,radius);
float halo = 1./(1.+330.*radius*radius);
float aureole = 1./(1.+19000.*radius*radius);
float limb = sqrt(saturate(1.-radius*radius*22276.68));
float3 moonColor = float3(1.,.945,.84)*(.034+.41*Regolith*Regolith)*(.57+.43*limb);
float3 air = float3(.00040,.00079,.00174)
           + float3(.0033,.0032,.00375)*horizon
           + float3(.0019,.00098,.0004)*horizon*horizon;
air += float3(.0051,.0076,.012)*halo + float3(.036,.039,.043)*aureole;

// Dense unresolved stellar population, nebulosity, a dark central dust lane
// and discrete, mip-filtered stars with temperature variation.
float latitudeG = dot(Axis,float3(-.365,.798,.48));
float planeG = latitudeG+.079*(Nebula-.5);
float band = exp2(-55.*planeG*planeG);
float rift = exp2(-1310.*planeG*planeG);
float cloudsG = saturate(.19+.92*Nebula+.38*(Filament-.5));
float haze = band*(.17+2.25*cloudsG*cloudsG)*(1.-.81*rift);
float3 milky = lerp(float3(.00106,.00118,.00162),float3(.00225,.00178,.00122),Nebula)*haze;
float3 starColor = lerp(float3(.69,.825,1.),float3(1.,.82,.64),smoothstep(.49,.86,Filament));
float extinction = smoothstep(.015,.178,elevation)*exp2(-.119*airMass)*(1.-.94*halo);
float3 points = starColor*PointLightMap*.16;
float3 clearNight = air + extinction*(milky+points);
clearNight = lerp(clearNight,moonColor,disc);
sky = lerp(sky,clearNight,StarFade*visible);

// Advected cloud decks shade the entire celestial layer, including the moon
// and the disc. Use the attenuated light, without dimming the HDR sky twice.
float weather = saturate(Cover);
float thick = smoothstep(.46,.96,weather);
float density = .61*Stratus+.29*Cirrus+.10*Vapour;
float optical = density + .71*weather + .08*horizon;
float opacity = smoothstep(.635,.928,optical);
opacity = max(opacity,smoothstep(.66,.974,weather));
opacity *= saturate(StarFade*.49 + weather*2.);
float rim = 4.*opacity*(1.-opacity);
float silver = pow(saturate(dot(r,sun)),12.);
float overcast = .97-.55*density+.205*(Vapour-.5);
float3 cloudDay = lerp(float3(.063,.075,.09),float3(.047,.054,.064),thick)*luxY;
cloudDay *= overcast*(1.+.76*horizon+.42*silver+.76*rim);
float3 cloudNight = float3(.0019,.00260,.0043)*overcast
                  + float3(.00255,.00237,.0023)*horizon
                  + float3(.0035,.0044,.006)*halo*(1.-thick);
float3 weatherLight = lerp(cloudDay,cloudNight,StarFade);
weatherLight *= (1.+.36*Snow)*(1.+Flash*(.38+1.25*Stratus*Cirrus));
float3 result = lerp(sky,weatherLight,opacity*visible);
result += direct*(1.-saturate(opacity*1.52+thick));
float3 fogColor = lerp(float3(.071,.077,.081)*luxY,float3(.0046,.0051,.0062),StarFade);
return max(0.,lerp(result,fogColor,Mist*(.42+.54*horizon)*visible));
"""


def _material(u, folder, textures):
    assets, lib = u.EditorAssetLibrary, u.MaterialEditingLibrary
    material = _require(assets.duplicate_asset(BASE_SKY, folder + '/' + SKY), 'duplicate sky')
    nodes = lib.get_material_expressions(material)

    def existing(cls):
        match, = [expr for expr in nodes if isinstance(expr, cls)]
        return match

    def node(cls, x, y, **settings):
        expr = _require(lib.create_material_expression(material, cls, x, y), 'graph node')
        for name, value in settings.items():
            expr.set_editor_property(name, value)
        return expr

    def custom(label, code, sources, width, x, y):
        pins = []
        for name in sources:
            pin = u.CustomInput()
            pin.set_editor_property('input_name', name)
            pins.append(pin)
        expr = node(u.MaterialExpressionCustom, x, y, inputs=pins, code=code, description=label,
                    output_type=getattr(u.CustomMaterialOutputType, 'CMOT_FLOAT'+str(width)))
        for key, source in sources.items():
            origin, output = source if isinstance(source, tuple) else (source, '')
            _require(lib.connect_material_expressions(origin, output, expr, key), label + ' ' + key)
        return expr

    def sample(name, label, y, code, **sources):
        uv = custom(label, code, sources, 2, -320, y)
        sample_node = node(u.MaterialExpressionTextureSample, -54, y, texture=textures[name],
                           sampler_type=u.MaterialSamplerType.SAMPLERTYPE_LINEAR_GRAYSCALE,
                           automatic_view_mip_bias=False)
        _require(lib.connect_material_expressions(uv, '', sample_node, 'UVs'), label + ' coordinates')
        return sample_node, 'R'

    eye = existing(u.MaterialExpressionCameraVectorWS)
    photo = existing(u.MaterialExpressionTextureSample)
    lux = existing(u.MaterialExpressionSkyAtmosphereLightIlluminanceOnGround)
    native = existing(u.MaterialExpressionSkyAtmosphereViewLuminance)
    disc = existing(u.MaterialExpressionSkyAtmosphereLightDiskLuminance)
    knobs = {key: node(u.MaterialExpressionScalarParameter, -1170, 170*i, parameter_name=key,
                       default_value=value) for i, (key, value) in enumerate(SCALARS.items())}
    vectors = {key: node(u.MaterialExpressionVectorParameter, -1170, 1300+230*i, parameter_name=key,
                         default_value=u.LinearColor(*value, 1.)) for i, (key, value) in enumerate(VECTORS.items())}
    time = node(u.MaterialExpressionTime, -740, 1280, ignore_pause=False)
    axis = custom('Sidereal frame', SKY_FRAME, {'Eye': eye, 'Clock': knobs['DomHour']}, 3, -740, 530)
    stars = sample(STARS, 'Stellar projection', 260, STAR_UV, Axis=axis)
    nebula = sample(CLOUDS, 'Galactic dust', 530, NEBULA_UV, Axis=axis)
    filament = sample(CLOUDS, 'Galactic filaments', 800,
                      'return Axis.xy*2.35 + Axis.z*1.29;', Axis=axis)
    regolith = sample(MOON, 'Lunar tangent plane', 1070, MOON_UV,
                      Eye=eye, MoonVector=vectors['DomMoon'])
    cirrus = sample(CLOUDS, 'High cirrus', 1340, HIGH_CLOUD, Eye=eye, Seconds=time)
    stratus = sample(CLOUDS, 'Low stratus', 1610, LOW_CLOUD, Eye=eye, Seconds=time, Cirrus=cirrus)
    detail = sample(CLOUDS, 'Cloud turbulence', 1880, DETAIL_CLOUD, Eye=eye, Seconds=time)
    result = custom('Daylight, night and weather', RADIANCE, {
        'Eye': eye, 'Photo': (photo, 'RGB'), 'Lux': lux, 'Native': native, 'Disk': disc, 'Axis': axis,
        'PointLightMap': stars, 'Nebula': nebula, 'Filament': filament, 'Regolith': regolith,
        'Cirrus': cirrus, 'Stratus': stratus, 'Vapour': detail,
        'Night': knobs['DomNight'], 'StarFade': knobs['DomStars'], 'Cover': knobs['DomCloud'],
        'Flash': knobs['DomFlash'], 'Mist': knobs['DomMist'], 'Snow': knobs['DomSnow'],
        'MoonVector': vectors['DomMoon'], 'SunVector': vectors['DomSun']}, 3, 380, 660)
    _require(lib.connect_material_property(result, '', u.MaterialProperty.MP_EMISSIVE_COLOR),
             'sky emissive output')
    errors = list(lib.recompile_material(material) or ())
    _require(not errors, 'weather material compile ' + repr(errors))
    _require(assets.save_loaded_asset(material, False), 'weather material save')
    _require(material.get_editor_property('is_sky') and material.get_editor_property('two_sided'),
             'dome flags missing')
    return material


def run(u, namespace):
    """Replace the existing dome's material only. No level transforms change."""
    folder = namespace.rstrip('/') + '/Weather'
    _require(folder == FOLDER, 'wrong namespace')
    assets = u.EditorAssetLibrary
    for name in (SKY, *SIZES):
        _require(not assets.does_asset_exist(folder + '/' + name), 'destination exists ' + name)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem).get_all_level_actors()
    dome, = [a for a in actors if a.actor_has_tag(DOME_TAG)]
    mesh = _require(dome.get_component_by_class(u.StaticMeshComponent), 'sky mesh absent')
    _require(mesh.get_material(0).get_path_name().split('.')[0] == BASE_SKY, 'unexpected daytime sky')
    _require(mesh.get_collision_enabled() == u.CollisionEnabled.NO_COLLISION and
             not mesh.get_editor_property('cast_shadow') and
             mesh.get_editor_property('visible_in_real_time_sky_captures'), 'sky dome settings')
    textures, receipts = _textures(u, folder)
    material = _material(u, folder, textures)
    mesh.modify()
    mesh.set_material(0, material)
    _require(mesh.get_material(0) == material, 'material assignment')
    return {'actorTag': DOME_TAG, 'changedActors': [dome.get_path_name()], 'addedActors': [],
            'ownedAssets': [obj.get_path_name() for obj in [material, *textures.values()]],
            'skyMaterial': material.get_path_name(), 'sourceMaterial': BASE_SKY,
            'scalars': list(SCALARS), 'vectors': list(VECTORS), 'textures': receipts,
            'starCandidates': FIELD_COUNT+BAND_COUNT,
            'source': 'retained HDR photograph, procedural stars, moon and cloud decks'}
