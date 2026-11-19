"""R9 firebox: source-bound hollow shell, char, embers and animated atlas fire.

Only a fresh owned namespace is written. Original colliders, meshes, material
assets, glass, trim and lighting remain authoritative. The caller owns the
isolated project, map save/reload, cook, package and native motion review.
"""
import copy
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parents[2]
OWNER = 'scripts/unreal/visual-effects-fire.py'
PREFIX = '/Game/Brezi/VisualUpgrade/EffectsR9/Fire'
TAG = 'BreziVisualUpgrade20261008'
PASS_TAG = 'BreziEffectsFireR9'
FLAGS = ('render_in_main_pass', 'render_in_depth_pass', 'cast_shadow',
         'visible_in_ray_tracing', 'affect_distance_field_lighting', 'affect_dynamic_indirect_lighting')
SOURCE_IDS = ('DOM_00553', 'DOM_00556', 'DOM_00562', 'DOM_00563', 'DOM_00564', 'DOM_00565', 'DOM_00566')
ALL_IDS = tuple(f'DOM_{n:05}' for n in range(553, 572))
ROLE_IDS = {'shell': ['DOM_00553'], 'chamber': ['DOM_00553'],
            'logs': ['DOM_00562', 'DOM_00563'], 'embers': ['DOM_00556'],
            'flames': ['DOM_00564', 'DOM_00565', 'DOM_00566']}
TEXTURE_SOURCE = Path('/Users/Shared/Epic Games/UE_5.8/Engine/Plugins/Runtime/NetworkPredictionExtras/Content/Art/Effects/Proto/Shared/Textures/Fire')
OBJ_SOURCE = ROOT / 'output/unreal/exterior-20261001-r12c/geometry/dom-mm.obj'
TEXTURES = {
    'T_Fire_SubUV': {'sha256': '865a10d77419a7a5c80a89abbf2a738168cd79bfad1aab1397d3d5802ac6f33c', 'size': [1024, 1024]},
    'T_Fire_Tiled_D': {'sha256': '5fddf6ab9c5a32516248bdfce3cc9f2426a3b734d57f2c5bd1d26a93c6381252', 'size': [512, 512]},
}
EXPOSURE = {'anchor': .008, 'minimumGain': 1., 'maximumGain': 12.,
            'denominatorFloor': 1e-6, 'kneeWidth': .25,
            'input': 'MaterialExpressionEyeAdaptation global exposure multiplier',
            'invalidOrDisabledGain': 1., 'scope': ['flames', 'logs', 'embers']}
RECIPE = {'revision': 'r15-bounded-daylight-exposure-compensation', 'atlasGrid': 6,
          'frameCount': 36, 'cycleHz': .43, 'cardPhaseStep': .271,
          'phaseOffset': .5, 'emissionStrength': 84., 'emberStrength': 4.8,
          'logCrackStrength': 1.25, 'uvInset': .006, 'uvScaleU': .988,
          'uvScaleV': .954, 'worldPositionOffset': False,
          'newLights': False, 'volumetricSimulation': False,
          'textureTransfer': 'sRGB color sampler decoded once',
          'rootPolicy': 'Crossed cards embedded into existing log positions; attached low flame base',
          'loopPolicy': 'Two half-cycle phases with complementary sine-squared weights',
          'radiometry': 'Artist-authored relative emission; native exposure review required',
          'exposureCompensation': EXPOSURE}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def helper(filename):
    spec = importlib.util.spec_from_file_location('effects_fire_' + filename.replace('-', '_'), Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


E = helper('visual-upgrade-exterior.py')
I = helper('visual-upgrade-interior.py')
F = helper('visual-upgrade-fireplace.py')
S = helper('realism-stove-geometry.py')
G = S.G


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def frame_state(seconds, card=0):
    require(math.isfinite(seconds) and isinstance(card, int) and 0 <= card <= 2, 'Invalid flame clock/card')
    result = []
    for offset in (0., .5):
        p = (seconds * RECIPE['cycleHz'] + card * RECIPE['cardPhaseStep'] + offset) % 1
        frame = p * 35
        lo = math.floor(frame)
        result.append({'low': lo, 'high': min(lo + 1, 35), 'fraction': frame - lo,
                       'weight': math.sin(math.pi * p)**2})
    return result


def exposure_gain(exposure):
    """CPU reference for the C1 bounded global-exposure compensation below."""
    if not math.isfinite(exposure) or exposure <= 0:
        return 1.
    r = EXPOSURE['anchor'] / max(exposure, EXPOSURE['denominatorFloor'])
    low, high, width = (EXPOSURE[k] for k in ('minimumGain', 'maximumGain', 'kneeWidth'))
    if r <= low: return low
    if r >= high: return high
    if r < low + width:
        t = (r-low)/width
        return low+width*t*t*(2-t)
    if r > high-width:
        t = (high-r)/width
        return high-width*t*t*(2-t)
    return r


def geometry(output):
    output = Path(output).resolve()
    source_scene = output / 'geometry/scene.json'
    scene = json.loads(source_scene.read_text())
    source_obj = output / 'geometry/dom-mm.obj'
    if not source_obj.is_file():
        source_obj = OBJ_SOURCE
    require(source_obj.is_file() and sha(source_obj) == scene['objSha256'], 'Current fire source OBJ pin missing or changed')
    artifact = output / 'effects-fire-geometry'
    artifact.mkdir(exist_ok=False)
    source_folder = artifact / 'source'
    source_folder.mkdir()
    shutil.copy2(source_scene, source_folder / 'scene.json')
    shutil.copy2(source_obj, source_folder / 'dom-mm.obj')
    scene, records, local, center = S.source(source_folder)
    placement = scene['house']['placement']
    require(placement['streetSetbackMm'] == placement['eastSetbackMm'] == 3000, 'Fire source setback changed')
    meshes, transforms, validation = S.geometry(local)
    world = copy.deepcopy(meshes)
    for mesh in world:
        mesh.positions = [S.rotate(p, S.FACING) for p in mesh.positions]
        mesh.normals = [S.rotate(p, S.FACING) for p in mesh.normals]
    path = artifact / 'effects-fire.glb'
    objects = G.write_glb(world, center, path)
    decoded = G.read_glb_positions(path, center)
    error = max(abs(a-b) for mesh in world for p,q in zip(mesh.positions, decoded[mesh.name]) for a,b in zip(p,q))
    require(error < .002, 'Fire geometry GLB roundtrip exceeds 0.002 mm')
    for row in objects:
        row['sourceIds'] = ROLE_IDS[row['role']]
    report = {'status': 'source-bound-fire-geometry-validated', 'sourceSceneSha256': sha(output/'geometry/scene.json'),
              'sourceObjSha256': sha(source_obj), 'sourceObjPath': str(source_obj), 'path': str(path), 'sha256': sha(path),
              'objects': objects, 'axisMm': center, 'facingDegrees': -45., 'roundtripErrorMm': error,
              'sourceRecords': records, 'localTransforms': transforms, 'vertexValidation': validation,
              'triangles': sum(len(m.indices)//3 for m in meshes)}
    (artifact/'geometry-report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False)+'\n')
    return report


def atlas_uv_code(phase, next_frame):
    return f'''float card=floor(UV.x*.5);
float2 q=float2(UV.x-card*2.,UV.y);
float p=frac(Time*.43+card*.271+{phase*.5});
float frame=min(floor(p*35.)+{float(next_frame)},35.);
return (float2(fmod(frame,6.),floor(frame/6.))+float2(.006+q.x*.988,.006+(1.-q.y)*.954))/6.;'''


DENSITY_CODE = '''float card=floor(UV.x*.5);
float2 q=float2(UV.x-card*2.,UV.y);
float p=frac(Time*.43+card*.271),p2=frac(p+.5);
float w=sin(p*3.141592653589793),w2=sin(p2*3.141592653589793);
float d=lerp(A.r,B.r,frac(p*35.))*w*w+lerp(C.r,D.r,frac(p2*35.))*w2*w2;
float edge=smoothstep(.015,.07,q.x)*(1.-smoothstep(.93,.985,q.x));
float taper=saturate(6.*((1.-.38*q.y)-abs(2.*q.x-1.)));
float tip=pow(max(1.-q.y,0.),.52);
float root=smoothstep(.015,.09,q.y);
float baseCenter=.5+.08*sin(Time*2.3+card*1.7+q.y*9.);
float attached=exp(-pow((q.x-baseCenter)/.27,2.))*(1.-smoothstep(.10,.32,q.y));
float rise=.80+.20*sin(q.y*19.-Time*5.1+card*2.3+q.x*11.);
return saturate(max(d*tip*taper,.23*attached*rise)*edge*root);'''
EMISSION_CODE = '''float3 edge=float3(1.,.085,.002);
float3 core=float3(1.,.72,.24);
float heat=smoothstep(.12,.70,Density);
return lerp(edge,core,heat)*Density*84.;'''
LOG_CRACK_CODE = 'float pulse=.82+.18*sin(Time*.71+UV.y*7.);return float3(1.,.10,.004)*Char.x*pulse*1.25;'
EMBER_CODE = 'float heat=smoothstep(.035,.32,Scan.r);float pulse=.84+.16*sin(Time*.83+Position.x*.19+Position.y*.27);return lerp(float3(1.,.025,.0006),float3(1.,.24,.01),heat)*heat*pulse*4.8;'
CHAR_CODE = '''float2 q=UV*float2(29.,19.);
float grain=abs(sin((q.x+.18*sin(UV.y*18.))*3.14159265));
float crossGrain=abs(sin((q.y+.16*sin(UV.x*43.))*3.14159265));
float aa=max(fwidth(grain),.01);
float crack=(1.-smoothstep(.035-aa,.095+aa,grain))*(.34+.66*(1.-smoothstep(.08,.40,crossGrain)));
float ash=.5+.25*sin(UV.y*53.+sin(UV.x*23.))+.25*sin(UV.x*71.-UV.y*11.);
return float3(saturate(crack),saturate(ash),sin(UV.x*97.)*exp(-19.7392088*fwidth(UV.x*15.)*fwidth(UV.x*15.)));'''
EXPOSURE_CODE = '''if(!isfinite(Exposure)||Exposure<=0.)return Emission;
float ratio=.008/max(Exposure,1.e-6);
float gain=clamp(ratio,1.,12.);
if(ratio>1.&&ratio<1.25){float t=(ratio-1.)/.25;gain=1.+.25*t*t*(2.-t);}
if(ratio>11.75&&ratio<12.){float t=(12.-ratio)/.25;gain=12.-.25*t*t*(2.-t);}
return Emission*gain;'''


def verify_exposure_graph(graph, role):
    """Check actual authored/reloaded native graph roots and standard node input."""
    eyes = [n for n in graph['nodes'] if n['class'] == 'MaterialExpressionEyeAdaptation']
    wrappers = [n for n in graph['nodes'] if n['role'].endswith(':bounded-daylight-emissive-compensation')]
    if role not in EXPOSURE['scope']:
        require(not eyes and not wrappers, 'Exposure compensation escaped owned emissive scope')
        return
    require(len(eyes) == len(wrappers) == 1, 'Fire exposure standard-node/wrapper coverage differs')
    eye, wrapper = eyes[0], wrappers[0]
    require(not eye['inputs'] and wrapper['class'] == 'MaterialExpressionCustom'
            and wrapper['values']['code'] == EXPOSURE_CODE, 'Fire exposure graph code/node changed')
    require(graph['roots']['EMISSIVE_COLOR'][0] == wrapper['name'], 'Fire compensation is not the native emissive root')
    inputs = {pin: (node, channel) for pin, node, channel in wrapper['inputs']}
    require(set(inputs) == {'Emission', 'Exposure'} and inputs['Exposure'][0] == eye['name'],
            'Fire compensation does not read the standard EyeAdaptation node')
    emission = next((n for n in graph['nodes'] if n['name'] == inputs['Emission'][0]), None)
    expected = {'flames': EMISSION_CODE, 'logs': LOG_CRACK_CODE, 'embers': EMBER_CODE}[role]
    require(emission and emission['class'] == 'MaterialExpressionCustom'
            and emission['values']['code'] == expected, 'Fire compensation changed baseline emission')


class Writer(E.Writer):
    def __init__(self, u, textures):
        super().__init__(u, PREFIX)
        self.namespace = PREFIX + '/Materials'
        self.textures = textures

    def compensated_emission(self, material, emission):
        eye = self.node(material, 'engine-global-eye-adaptation', self.u.MaterialExpressionEyeAdaptation)
        return self.custom(material, 'bounded-daylight-emissive-compensation', EXPOSURE_CODE,
                           {'Emission': (emission, ''), 'Exposure': (eye, 'EyeAdaptation')}, 3)

    def texture_sample(self, m, role, texture, uv, derivatives=None):
        node = self.node(m, role, self.u.MaterialExpressionTextureSample, texture=texture,
                         sampler_type=self.u.MaterialSamplerType.SAMPLERTYPE_COLOR)
        require(self.lib.connect_material_expressions(uv, '', node, 'UVs'), 'Fire texture UV connection failed')
        if derivatives:
            node.set_editor_property('mip_value_mode', self.u.TextureMipValueMode.TMVM_DERIVATIVE)
            for deriv, pin in zip(derivatives, ('DDX(UVs)', 'DDY(UVs)')):
                require(self.lib.connect_material_expressions(deriv, '', node, pin), 'Fire texture derivative failed')
        return node

    def make(self, role):
        u, lib, assets = self.u, self.lib, self.assets
        name = 'M_FireR9_' + role.title()
        path = self.namespace + '/' + name
        require(not assets.does_asset_exist(path), 'Fresh R9 fire materials required')
        m = u.AssetToolsHelpers.get_asset_tools().create_asset(name, self.namespace, u.Material, u.MaterialFactoryNew())
        require(m, 'Fire material creation failed')
        self.serial = 0
        if role in ('flames', 'invisible'):
            m.set_editor_property('blend_mode', u.BlendMode.BLEND_ADDITIVE)
            m.set_editor_property('shading_model', u.MaterialShadingModel.MSM_UNLIT)
            m.set_editor_property('two_sided', True)
            if role == 'invisible':
                self.out(self.vector(m, 'invisible-source-emission', [0.,0.,0.]), 'EMISSIVE_COLOR')
                self.out(self.scalar(m, 'invisible-source-opacity', 0.), 'OPACITY')
            else:
                uv = self.node(m, 'source-bound-crossed-card-uv', u.MaterialExpressionTextureCoordinate,
                               coordinate_index=0, u_tiling=1., v_tiling=1., un_mirror_u=False, un_mirror_v=False)
                clock = self.node(m, 'continuous-world-clock', u.MaterialExpressionTime,
                                  ignore_pause=False, override_period=False, period=0.)
                pins = {'UV': (uv,''), 'Time': (clock,'')}
                derivatives = [self.custom(m, 'tile-'+op, f'return {op}(UV)*float2(.988,-.954)/6.;', {'UV': (uv,'')}, 2)
                               for op in ('ddx','ddy')]
                samples = {}
                for index, (phase, following) in enumerate(((0,0),(0,1),(1,0),(1,1))):
                    tile = self.custom(m, 'atlas-tile-'+str(index), atlas_uv_code(phase,following), pins, 2)
                    sample = self.texture_sample(m, 'native-atlas-sample-'+str(index), self.textures['T_Fire_SubUV'], tile, derivatives)
                    samples['ABCD'[index]] = (sample,'RGB')
                density = self.custom(m, 'loop-continuous-attached-fire-density', DENSITY_CODE, {**pins,**samples}, 1)
                emission = self.custom(m, 'warm-density-premultiplied-emission', EMISSION_CODE, {'Density': (density,'')}, 3)
                self.out(self.compensated_emission(m,emission),'EMISSIVE_COLOR')
                self.out(self.scalar(m,'premultiplied-additive-opacity',1.),'OPACITY')
        else:
            m.set_editor_property('blend_mode',u.BlendMode.BLEND_OPAQUE)
            m.set_editor_property('shading_model',u.MaterialShadingModel.MSM_DEFAULT_LIT)
            base = [.009,.008,.006] if role == 'chamber' else [.014,.011,.008] if role == 'logs' else [.018,.006,.002]
            color = self.vector(m,'carbon-base-linear',base)
            emission = self.vector(m,'cold-carbon-emission',[0.,0.,0.])
            if role == 'logs':
                uv = self.node(m,'longitudinal-char-uv',u.MaterialExpressionTextureCoordinate,coordinate_index=0)
                clock = self.node(m,'slow-log-temperature-clock',u.MaterialExpressionTime,ignore_pause=False,override_period=False,period=0.)
                char = self.custom(m,'filtered-irregular-char-fractures',CHAR_CODE,{'UV':(uv,'')},3)
                color = self.custom(m,'char-and-pale-ash-color','return Base*lerp(.38,1.35,Char.y)*(1.-.65*Char.x);',{'Base':(color,''),'Char':(char,'')},3)
                emission = self.custom(m,'restrained-glowing-log-cracks',LOG_CRACK_CODE,{'Char':(char,''),'Time':(clock,''),'UV':(uv,'')},3)
                normal = self.custom(m,'subtle-char-grain-normal','return normalize(float3(Char.z*.10,(Char.y-.5)*.045,1.));',{'Char':(char,'')},3)
                self.out(normal,'NORMAL')
            elif role == 'embers':
                pos = self.node(m,'ember-world-cm',u.MaterialExpressionWorldPosition)
                clock = self.node(m,'slow-ember-clock',u.MaterialExpressionTime,ignore_pause=False,override_period=False,period=0.)
                uv = self.custom(m,'fracture-scale-7cm','return Position.xy/7.;',{'Position':(pos,'')},2)
                tex = self.texture_sample(m,'native-ember-fracture',self.textures['T_Fire_Tiled_D'],uv)
                emission = self.custom(m,'living-coal-temperature',EMBER_CODE,{'Scan':(tex,'RGB'),'Time':(clock,''),'Position':(pos,'')},3)
            if role in ('logs','embers'):
                emission = self.compensated_emission(m,emission)
            self.out(color,'BASE_COLOR'); self.out(emission,'EMISSIVE_COLOR')
            for prop,value in (('ROUGHNESS',.94),('SPECULAR',.24),('METALLIC',0.)):
                self.out(self.scalar(m,'carbon-'+prop.lower(),value),prop)
        errors = list(lib.recompile_material(m))
        require(not errors,'R9 fire native shader compile failed: '+str(errors))
        assets.set_metadata_tag(m,'BreziGeneratedBy',OWNER)
        assets.set_metadata_tag(m,'BreziEffectsFireRole',role)
        assets.set_metadata_tag(m,'BreziEffectsFireRecipe',json.dumps(RECIPE,sort_keys=True))
        require(assets.save_loaded_asset(m,only_if_is_dirty=False),'R9 fire material save failed')
        graph = I.graph_snapshot(u,m)
        verify_exposure_graph(graph,role)
        return m, {'asset':m.get_path_name(),'role':role,'recipe':copy.deepcopy(RECIPE),'graph':graph}


def textures(u, output):
    project = Path(output)/'Project/BreziTwin'
    folder = project/'Content'/Path(PREFIX.removeprefix('/Game/'))/'Textures'
    folder.mkdir(parents=True,exist_ok=False)
    report = {}
    for name,spec in TEXTURES.items():
        source = TEXTURE_SOURCE/(name+'.uasset')
        require(sha(source)==spec['sha256'],'Installed Epic fire texture drift')
        target = folder/source.name
        shutil.copy2(source,target)
        report[name] = {'source':str(source),'sourceSha256':spec['sha256'],'copiedFile':str(target),
                        'asset':PREFIX+'/Textures/'+name+'.'+name,'size':spec['size']}
    u.AssetRegistryHelpers.get_asset_registry().scan_paths_synchronous([PREFIX+'/Textures'],True)
    loaded = {}
    for name,row in report.items():
        texture = u.EditorAssetLibrary.load_asset(row['asset'])
        require(isinstance(texture,u.Texture2D),'Copied Epic texture failed to load')
        require([texture.blueprint_get_size_x(),texture.blueprint_get_size_y()]==row['size']
                and texture.get_editor_property('srgb') is True,'Copied fire texture native properties differ')
        loaded[name]=texture
    require(not any(str(n).startswith('NetworkPrediction') for n in u.PluginBlueprintLibrary.get_enabled_plugin_names()),
            'Fire asset reuse must not enable its source sample runtime plugin')
    return loaded,report


def source_components(u,actors):
    sources={}
    for actor in I.actor_list(actors):
        require(not actor.actor_has_tag(PASS_TAG),'R9 fire already authored')
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            mesh=c.get_editor_property('static_mesh')
            identity=str(u.EditorAssetLibrary.get_metadata_tag(mesh,'source_object_id')) if mesh else ''
            if identity not in ALL_IDS: continue
            require(identity not in sources and not isinstance(c,u.InstancedStaticMeshComponent)
                    and c.get_num_materials()==1,'Ambiguous original stove source')
            before=F.source_snapshot(u,actor,c)
            require(before['sourceName'].startswith('FIREPLACE-STOVE-B-2026-09-11 · ')
                    and before['mesh']==f'/Game/Brezi/Geometry/brezi-twin/StaticMeshes/{identity}.{identity}',
                    'Original stove semantic identity drift')
            sources[identity]=(actor,c,before)
    require(set(sources)==set(ALL_IDS),'Original stove cohort coverage differs')
    for identity in SOURCE_IDS:
        before=sources[identity][2]
        require(before['flags']['visible'] and not before['flags']['hidden_in_game']
                and before['flags']['render_in_main_pass'],'Fire source was already visually suppressed')
        if identity in F.IDS:
            require(before['materials']==['/Game/Brezi/VisualUpgrade/Fireplace/Materials/M_AnimatedFlame_5f632bb035ca6d78.M_AnimatedFlame_5f632bb035ca6d78'],
                    'R9 expects current R8 cone material, not a historical flame baseline')
        if identity!='DOM_00553':
            require('NO_COLLISION' in before['collision'],'Original fire detail collision changed')
    return sources


def import_geometry(u,actors,manifest,materials):
    assets=u.EditorAssetLibrary
    pipelines=[]
    for source,name in (('GLTFSceneAssets','Assets'),('GLTFMaterials','Materials'),('LevelActors','Level')):
        value=assets.duplicate_asset('/Game/Brezi/Pipeline/'+source,PREFIX+'/Pipeline/'+name)
        require(value,'Cannot duplicate fire import pipeline')
        pipelines.append(value)
    mesh_pipeline=pipelines[0].get_editor_property('mesh_pipeline')
    for key,value in (('combine_static_meshes_behavior',u.InterchangeCombineStaticMeshesBehavior.DO_NOT_COMBINE),
                      ('collision',False),('build_nanite',False),('generate_lightmap_u_vs',False)):
        mesh_pipeline.set_editor_property(key,value)
    pipelines[2].set_editor_property('scene_hierarchy_type',u.InterchangeSceneHierarchyType.CREATE_LEVEL_ACTORS)
    params=u.ImportAssetParameters()
    for key,value in (('is_automated',True),('replace_existing',False),('force_show_dialog',False),
                      ('override_pipelines',[u.SoftObjectPath(p.get_path_name()) for p in pipelines]),
                      ('import_level',u.get_editor_subsystem(u.LevelEditorSubsystem).get_current_level())):
        params.set_editor_property(key,value)
    before={a.get_path_name() for a in I.actor_list(actors)}
    manager=u.InterchangeManager.get_interchange_manager_scripted()
    require(manager.import_scene(PREFIX+'/Geometry',manager.create_source_data(manifest['path']),params),'R9 fire GLB import failed')
    selected={row['id']:row for row in manifest['objects']}
    imported,added={},[]
    for actor in I.actor_list(actors):
        if actor.get_path_name() in before: continue
        actor.set_editor_property('tags',[*actor.tags,u.Name(TAG),u.Name(PASS_TAG)])
        actor.set_folder_path('Brezi/VisualUpgrade/EffectsR9/Fire')
        added.append(actor.get_path_name())
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            mesh=c.get_editor_property('static_mesh')
            names=set(re.findall(r'RFIRE_(?:SHELL|CHAMBER|LOGS|FLAMES|EMBERS)',actor.get_actor_label()+' '+mesh.get_name()))
            require(len(names)==1,'Imported R9 fire identity differs')
            identity=names.pop();row=selected[identity]
            require(identity not in imported and c.get_num_materials()==1,'Duplicate fire derivative')
            role=row['role'];c.set_material(0,u.EditorAssetLibrary.load_asset(materials[role]))
            c.set_mobility(u.ComponentMobility.STATIC)
            c.set_collision_profile_name('NoCollision');c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
            c.set_editor_property('can_ever_affect_navigation',False);c.set_editor_property('generate_overlap_events',False)
            c.set_editor_property('cast_shadow',role!='flames')
            if role=='flames':
                for flag in ('render_in_depth_pass','visible_in_ray_tracing','affect_distance_field_lighting','affect_dynamic_indirect_lighting'):
                    c.set_editor_property(flag,False)
            box=mesh.get_bounding_box()
            native=[[float(getattr(v,k)) for k in 'xyz'] for v in (box.min,box.max)]
            expected=[row['nativeBoundsCm']['min'],row['nativeBoundsCm']['max']]
            require(max(abs(a-b) for av,bv in zip(native,expected) for a,b in zip(av,bv))<.006,'Native fire GLB bounds differ')
            require(mesh.get_num_triangles(0)==row['triangles'],'Native fire triangle count differs')
            actor.set_actor_label('FXR9_'+identity)
            assets.set_metadata_tag(mesh,'BreziGeneratedBy',OWNER)
            assets.set_metadata_tag(mesh,'BreziEffectsFireSourceIds',json.dumps(row['sourceIds']))
            require(assets.save_loaded_asset(mesh,only_if_is_dirty=False),'R9 fire mesh save failed')
            imported[identity]={'id':identity,'role':role,'sourceIds':row['sourceIds'],'actor':actor.get_path_name(),
                'component':c.get_path_name(),'mesh':mesh.get_path_name(),'material':materials[role],
                'boundsCm':native,'triangles':mesh.get_num_triangles(0),'collision':'NO_COLLISION'}
    require(set(imported)==set(selected),'R9 fire imported mesh coverage differs')
    for value in pipelines:
        require(assets.save_loaded_asset(value,only_if_is_dirty=False),'R9 fire pipeline save failed')
    require(assets.save_directory(PREFIX+'/Geometry',only_if_is_dirty=True,recursive=True),'R9 fire geometry save failed')
    return list(imported.values()),added


def apply(u,actors,output,namespace='/Game/Brezi/VisualUpgrade/EffectsR9'):
    require(namespace.rstrip('/') in ('/Game/Brezi/VisualUpgrade','/Game/Brezi/VisualUpgrade/EffectsR9',PREFIX),
            'R9 fire namespace differs')
    output=Path(output).resolve()
    require(Path(u.Paths.project_dir()).resolve()==output/'Project/BreziTwin','Wrong isolated R9 fire project')
    sources=source_components(u,actors)
    manifest=geometry(output)
    originals={row[2]['materials'][0]:I.graph_snapshot(u,u.EditorAssetLibrary.load_asset(row[2]['materials'][0])) for row in sources.values()}
    texture_assets,texture_report=textures(u,output)
    writer=Writer(u,texture_assets)
    material_report=[];materials={'shell':sources['DOM_00553'][2]['materials'][0]}
    for role in ('chamber','logs','embers','flames','invisible'):
        material,entry=writer.make(role);materials[role]=material.get_path_name();material_report.append(entry)
    meshes,added=import_geometry(u,actors,manifest,materials)
    report={'schemaVersion':1,'kind':'source-bound-atlas-firebox','owner':OWNER,'status':'authored-reload-pending',
            'namespace':PREFIX,'recipe':copy.deepcopy(RECIPE),'sourceSceneSha256':manifest['sourceSceneSha256'],
            'bindings':[],'renderChanges':[],'addedActors':added,'meshes':meshes,'materials':material_report,
            'textures':texture_report,'sourceComponents':[],'protectedSourceGraphs':originals,'geometry':manifest,
            'collisionModified':False,'placementModified':False,'originalMaterialAssetsModified':False,
            'originalLightsModified':False,'nativeVisualAccepted':False,'performanceAccepted':False,
            'pipelineFiles':{str(Path(path).resolve()):sha(path) for path in
                             (Path(__file__),Path(E.__file__),Path(I.__file__),Path(F.__file__),Path(S.__file__),Path(G.__file__),
                              ROOT/'scripts/unreal/photoreal-interior.py',ROOT/'scripts/unreal/archviz-materials.py')},
            'inputFiles':{str(output/'geometry/scene.json'):manifest['sourceSceneSha256'],
                          manifest['sourceObjPath']:manifest['sourceObjSha256'],
                          **{row['source']:row['sourceSha256'] for row in texture_report.values()}},
            'limits':['Baked atlas appearance with three pairs of crossed cards, not a fluid or volume simulation.',
                      'Char/embers are artist-authored; stove construction envelope and glass are retained.',
                      'Native day/night close, side, still and sequence review is required for emission and glass ordering.']}
    for identity,(actor,c,before) in sources.items():
        require(F.source_snapshot(u,actor,c)==before,'Fire authoring changed original source before suppression')
        if identity in SOURCE_IDS:
            c.set_material(0,u.EditorAssetLibrary.load_asset(materials['invisible']))
            report['bindings'].append({'actor':actor.get_path_name(),'component':c.get_path_name(),'slot':0,
                'before':before['materials'][0],'after':materials['invisible'],'sourceId':identity})
            previous={flag:bool(c.get_editor_property(flag)) for flag in FLAGS}
            for flag in FLAGS:c.set_editor_property(flag,False)
            report['renderChanges'].append({'actor':actor.get_path_name(),'component':c.get_path_name(),
                'before':{'renderFlags':previous},'after':{'renderFlags':{flag:False for flag in FLAGS}}})
        after=F.source_snapshot(u,actor,c)
        expected=copy.deepcopy(before)
        if identity in SOURCE_IDS:
            expected['materials']=[materials['invisible']]
            for flag in FLAGS:expected['flags'][flag]=False
        require(after==expected,'R9 fire changed original collision, geometry, transform or undeclared state')
        report['sourceComponents'].append({'sourceId':identity,'before':before,'after':after})
    verify(u,actors,report)
    return report


def verify(u,actors,report):
    require(report['owner']==OWNER and report['namespace']==PREFIX and report['recipe']==RECIPE,'R9 fire recipe changed')
    components={c.get_path_name():(a,c) for a in I.actor_list(actors) for c in a.get_components_by_class(u.StaticMeshComponent)}
    for row in report['sourceComponents']:
        actor,c=components[row['after']['component']]
        require(F.source_snapshot(u,actor,c)==row['after'],'Saved R9 original source component changed')
    for path,graph in report['protectedSourceGraphs'].items():
        require(I.graph_snapshot(u,u.EditorAssetLibrary.load_asset(path))==graph,'Original R9 fire source material changed')
    for row in report['materials']:
        material=u.EditorAssetLibrary.load_asset(row['asset'])
        require(material and I.graph_snapshot(u,material)==row['graph']
                and str(u.EditorAssetLibrary.get_metadata_tag(material,'BreziGeneratedBy'))==OWNER,'Saved R9 fire graph changed')
        verify_exposure_graph(I.graph_snapshot(u,material),row['role'])
    for row in report['textures'].values():
        texture=u.EditorAssetLibrary.load_asset(row['asset'])
        require(texture and [texture.blueprint_get_size_x(),texture.blueprint_get_size_y()]==row['size']
                and sha(row['source'])==sha(row['copiedFile'])==row['sourceSha256'],'Saved R9 fire texture changed')
    for row in report['meshes']:
        actor,c=components[row['component']]
        mesh=c.get_editor_property('static_mesh')
        box=mesh.get_bounding_box()
        bounds=[[float(getattr(v,k)) for k in 'xyz'] for v in (box.min,box.max)]
        require(mesh.get_path_name()==row['mesh'] and mesh.get_num_triangles(0)==row['triangles']
                and bounds==row['boundsCm'] and c.get_material(0).get_path_name()==row['material']
                and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION
                and not c.get_editor_property('can_ever_affect_navigation')
                and actor.actor_has_tag(PASS_TAG),'Saved R9 fire derivative changed')
    require(len(report['bindings'])==len(report['renderChanges'])==7 and len(report['meshes'])==5,'R9 fire coverage differs')
    return {'status':'r9-fire-sources-graphs-meshes-bindings-validated','sourceComponents':19,'newMeshes':5,
            'sourceBindings':7,'originalCollisionPreserved':True,'originalGlassAndLightsPreserved':True,
            'nativeMotionAccepted':False}
