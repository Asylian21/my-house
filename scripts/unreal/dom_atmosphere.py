"""Cooked native assets for C/B/B room circuits, interactive devices and water.

The host saves the map. All generated assets live below the new release namespace.
Audio is original deterministic mono Foley, synthesized only during authoring.
"""
from array import array
import math
from pathlib import Path
import random
import sys
import tempfile
import wave


LOOPS = {'Water': 3., 'Shower': 3., 'Fan': 3., 'Drum': 4., 'Fire': 4.,
         'Pump': 3., 'Hum': 3., 'Television': 4.}
CUES = {'Switch': .1, 'Latch': .38, 'Slide': .68, 'Motor': 1.21, 'Rustle': .65,
        'Button': .16, 'Step': .31, 'Swim': .7, 'Flush': 2.55, 'Splash': .91}
RATE = 24000


def foley(name):
    """Filter noise into impacts, moving mechanisms, running water and aeration."""
    rng = random.Random('Brezi.2/' + name)
    loop = name in LOOPS
    count = int((LOOPS[name] if loop else CUES[name]) * RATE)
    overlap = int(RATE * .155) if loop else 0
    low = mid = slow = fast = click = bubble = 0.
    hz = 850.
    samples = []
    tau = math.tau
    for i in range(count + overlap):
        t = i / RATE
        n = rng.uniform(-1., 1.)
        slow += .013 * (n - slow)
        low += .061 * (n - low)
        mid += .21 * (n - mid)
        fast += .60 * (n - fast)
        # Short-lived bubbles have a rising resonant frequency, not a pure tone.
        if rng.random() < .003:
            bubble, hz = rng.uniform(.03, .17), rng.uniform(340., 1340.)
            origin = t
        if bubble > .001:
            age = t - origin
            chirp = bubble * math.sin(tau * (hz * age + 1800. * age**2))
            bubble *= .9968
        else:
            chirp = 0.
        if name in ('Water', 'Shower', 'Flush', 'Splash', 'Swim'):
            splash = name in ('Splash', 'Swim')
            spray = (.75 if name == 'Shower' else .17) * (n - fast)
            flow = 1. - .1 * math.sin(tau * 3.2 * t) + slow
            s = ((mid - slow) + .18 * (fast - mid) + spray + chirp) * flow
            if splash:
                s = (s + .9 * low + 2. * chirp) * math.exp(-4.3*t) * (1.-math.exp(-40.*t))
            if name == 'Flush':
                s = (s + 1.6*low + 1.5*chirp) * math.sin(math.pi*i/count)**.68
        elif name == 'Fire':
            if rng.random() < .00085:
                click = rng.uniform(.1, .6)
            s = (slow + .15 * low) * (1. + .3*math.sin(5.1*t)) + (n - mid) * click
            click *= .982
        elif name in ('Drum', 'Fan', 'Pump', 'Hum', 'Motor'):
            base = {'Drum': 83, 'Fan': 119, 'Pump': 98, 'Hum': 50, 'Motor': 180}[name]
            spin = math.sin(tau * (2 if name == 'Drum' else 5) * t)
            phase = tau * base * t + .1*spin
            s = .17 * math.sin(phase) + .09 * math.sin(phase*2.) + low * .5
            if name == 'Fan':
                s += .39 * mid + .075 * fast
            if name == 'Drum':
                s += (low*.55 + chirp) * (1. + .9*spin)
            if name == 'Motor':
                s *= min(1.,t*7.) * min(1., (count-i)/(RATE*.14))
        elif name == 'Television':
            # A quiet, original interval sequence for the in-room soundbar.
            s = 0.
            for k, freq in enumerate((220, 329.63, 493.88, 392, 246.94, 293.66, 369.99, 329.63)):
                a = t - k*.5
                if 0. < a < 1.5:
                    s += (math.sin(tau*freq*a) + .20*math.sin(2*tau*freq*a)) * min(1., a*18.) * math.exp(-3.3*a)
        elif name == 'Button':
            s = (math.sin(tau*994.*t) + .18*math.sin(tau*1988.*t)) * math.exp(-25.*t)
        elif name in ('Slide', 'Rustle'):
            s = (mid + (.47 if name == 'Rustle' else .08)*fast) * math.sin(math.pi*i/count)**1.4
            if name == 'Slide':
                s += (low + .26*math.sin(tau*144.*t)) * math.exp(-58.*abs(t-.57))
        else:
            # Three impacts give the shoe a heel/sole/toe and the lock a detent.
            f = {'Step': 88., 'Latch': 250., 'Switch': 1380.}[name]
            s = 0.
            for onset, vol in ((0., 1.), (.014, .46), (.087 if name != 'Switch' else .029, .59)):
                age = t - onset
                if age >= 0.:
                    damping = 34. if name == 'Step' else 90. if name == 'Latch' else 290.
                    s += (math.sin(tau*f*age)*.32 + low + .45*mid + (.42 if f>200. else .03)*n) * vol * math.exp(-damping*age)
        samples.append(s)
    if loop:
        for i in range(overlap):
            weight = .5 - .5*math.cos(math.pi*i/overlap)
            samples[i] = samples[i]*weight + samples[i+count]*(1.-weight)
    else:
        for i in range(60):
            samples[i] *= i/60.
            samples[-1-i] *= i/60.
    gain = 23500. / max(abs(v) for v in samples[:count])
    pcm = array('h', (int(gain*v) for v in samples[:count]))
    if sys.byteorder == 'big':
        pcm.byteswap()
    return pcm.tobytes()


def _require(result, detail):
    if not result:
        raise RuntimeError('Dom atmosphere: ' + detail)
    return result


def _audio(u, folder):
    tools = u.AssetToolsHelpers.get_asset_tools()
    with tempfile.TemporaryDirectory(prefix='dom-effects-') as tmp:
        tasks = {}
        for cue in [*LOOPS, *CUES]:
            name = 'S_Dom' + cue
            path = Path(tmp) / (name + '.wav')
            with wave.open(str(path), 'wb') as sound:
                sound.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
                sound.writeframes(foley(cue))
            task = u.AssetImportTask()
            for key, value in dict(filename=str(path), destination_path=folder,
                                   destination_name=name, automated=True, save=False,
                                   replace_existing=False).items():
                task.set_editor_property(key, value)
            tasks[cue] = task
        tools.import_asset_tasks(list(tasks.values()))
        sounds = []
        for cue, task in tasks.items():
            obj = u.EditorAssetLibrary.load_asset(folder + '/S_Dom' + cue)
            _require(isinstance(obj, u.SoundWave), 'WAV import failed for ' + cue)
            obj.set_editor_property('looping', cue in LOOPS)
            _require(u.EditorAssetLibrary.save_loaded_asset(obj, False), 'Cannot save ' + cue)
            _require(bool(obj.get_editor_property('looping')) == (cue in LOOPS), 'Loop mismatch ' + cue)
            sounds.append(obj.get_path_name())
        return sounds


def _shader(u, folder, name):
    material = _require(u.AssetToolsHelpers.get_asset_tools().create_asset(
        name, folder, u.Material, u.MaterialFactoryNew()), name + ' creation')
    lib, props = u.MaterialEditingLibrary, u.MaterialProperty

    def node(cls, x, y, **kwargs):
        n = _require(lib.create_material_expression(material, cls, x, y), name + ' node')
        for k, value in kwargs.items():
            n.set_editor_property(k, value)
        return n

    def custom(label, code, sources, width, row):
        inputs = []
        for key in sources:
            pin = u.CustomInput()
            pin.set_editor_property('input_name', key)
            inputs.append(pin)
        expr = node(u.MaterialExpressionCustom, -350, row, inputs=inputs, code=code,
                    description=label, output_type=getattr(u.CustomMaterialOutputType, 'CMOT_FLOAT'+str(width)))
        for key, source in sources.items():
            _require(lib.connect_material_expressions(source, '', expr, key), label + ' input ' + key)
        return expr

    def bind(n, prop):
        _require(lib.connect_material_property(n, '', prop), 'Material property ' + name)

    material.set_editor_property('shading_model', u.MaterialShadingModel.MSM_DEFAULT_LIT)
    if name == 'M_DomLed':
        flux = node(u.MaterialExpressionScalarParameter, -820, -140, parameter_name='Flux', default_value=0.)
        tint = node(u.MaterialExpressionVectorParameter, -820, -340, parameter_name='Tint',
                    default_value=u.LinearColor(1., .72, .42, 1.))
        bind(node(u.MaterialExpressionVectorParameter, -350, -420, parameter_name='Body',
                  default_value=u.LinearColor(.62,.60,.57,1.)), props.MP_BASE_COLOR)
        bind(custom('Emitter radiance', 'return Chromaticity.rgb * Radiance;',
                    {'Chromaticity': tint, 'Radiance': flux}, 3, 0), props.MP_EMISSIVE_COLOR)
        bind(node(u.MaterialExpressionConstant, -350, -220, r=.25), props.MP_ROUGHNESS)
    else:
        material.set_editor_property('blend_mode', u.BlendMode.BLEND_TRANSLUCENT)
        material.set_editor_property('translucency_lighting_mode', u.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
        wet = name == 'M_DomWet'
        p = node(u.MaterialExpressionWorldPosition, -940, -280)
        tm = node(u.MaterialExpressionTime, -940, -100, ignore_pause=False)
        knobs = node(u.MaterialExpressionScalarParameter, -940, 80, parameter_name='Coverage',
                     default_value=(.24 if wet else .32))
        anchor = node(u.MaterialExpressionVectorParameter, -940, 200,
                      parameter_name='Impact' if wet else 'Nozzle', default_value=u.LinearColor(0.,0.,0.,0.))
        pins = {'Pos':p, 'Phase':tm, 'Anchor':anchor}
        if wet:
            # Each drop stirs an outward ring that dissolves before the
            # geometric edge. The bath has a quieter, uninterrupted surface.
            waves = ('float2 q=Pos.xy-Anchor.xy; float d=length(q); '
                     'float impactMask=step(.01,Anchor.z); float r=d/max(.01,Anchor.z); '
                     'float a=dot(Pos.xy,float2(.37,.23))+2.6*Phase; '
                     'float b=dot(Pos.xy,float2(-.18,.53))-1.5*Phase; '
                     'float wave=sin(d*3.-Phase*16.)*impactMask; ')
            normal = waves + ('float2 xy=float2(cos(a),sin(b))*.025+q/max(.01,d)*wave*.09; '
                              'return normalize(float3(xy,1.));')
            opacity = waves + ('float rim=1.-smoothstep(.38,1.,r); '
                               'return Amount*lerp(1.,rim*(.85+.36*wave),impactMask);')
        else:
            # A jet contracts under gravity. Keep the top ring pinned inside
            # the outlet. The shower uses independently angled, finer streams.
            offset = ('float fall=max(0.,Anchor.z-Pos.z); '
                      'float2 q=Pos.xy-Anchor.xy; float f=saturate(fall*.023)*step(.01,Anchor.z); '
                      'return float3(f*(-.39*q+.038*float2(cos(Phase*12.),sin(Phase*17.))),0.);')
            bind(custom('Jet contraction', offset, pins, 3, 560), props.MP_WORLD_POSITION_OFFSET)
            waves = ('float a=Pos.z*.81+31.*Phase+Pos.x*3.; '
                     'float b=Pos.z*1.35+40.*Phase+Pos.y*4.; ')
            normal = waves + 'return normalize(float3(.14*cos(a),.24*sin(b),1.));'
            opacity = waves + ('float v=.81+.36*sin(a)*cos(b)+.15*cos(a*.46+b); '
                               'return saturate(Amount*v);')
        bind(custom('Flow normals', normal, pins if wet else {'Pos':p, 'Phase':tm}, 3, -300), props.MP_NORMAL)
        maskpins = {'Pos':p, 'Phase':tm, 'Amount':knobs}
        if wet:
            maskpins['Anchor'] = anchor
        bind(custom('Surface coverage', opacity, maskpins, 1, 20), props.MP_OPACITY)
        bind(node(u.MaterialExpressionConstant3Vector, -350, -510,
                  constant=u.LinearColor(.05,.13,.14,1.) if wet else u.LinearColor(.3,.37,.38,1.)), props.MP_BASE_COLOR)
        bind(node(u.MaterialExpressionConstant, -350, 240, r=.115), props.MP_ROUGHNESS)
        bind(node(u.MaterialExpressionConstant, -350, 380, r=.25 if wet else .13), props.MP_SPECULAR)
    errors = list(lib.recompile_material(material) or ())
    _require(not errors, name + ' compile ' + str(errors))
    _require(u.EditorAssetLibrary.save_loaded_asset(material, False), name + ' save')
    return material.get_path_name()


def run(u, namespace):
    """The host saves the level and cooks this complete native namespace."""
    folder = namespace.rstrip('/') + '/Atmosphere'
    _require(folder == '/Game/Brezi/VisualUpgrade/Dom2/Atmosphere', 'wrong runtime path')
    assets = u.EditorAssetLibrary
    shapes = []
    for shape in ('Sphere', 'Cube', 'Cylinder'):
        duplicate = _require(assets.duplicate_asset('/Engine/BasicShapes/' + shape,
                                                   folder + '/SM_Dom' + shape), shape + ' duplication')
        _require(assets.save_loaded_asset(duplicate, False), shape + ' save')
        shapes.append(duplicate.get_path_name())
    shaders = [_shader(u, folder, name) for name in ('M_DomLed', 'M_DomWater', 'M_DomWet')]
    sounds = _audio(u, folder)
    return {'shapes': shapes, 'materials': shaders, 'sounds': sounds,
            'ownedAssets': shapes + shaders + sounds, 'sampleRateHz': RATE, 'source': 'synthesized'}
