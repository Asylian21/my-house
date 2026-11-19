"""World-mapped mown grass and trampled turf on the two private greenhouse lawn surfaces."""
from pathlib import Path
from importlib import util
from hashlib import sha256
import json


HERE=Path(__file__).resolve().parent
SOURCE='/Game/Brezi/VisualUpgrade/ExteriorPhoto/GardenGround/'
SPARSE='/Game/Brezi/Exterior20260926/Textures/T_Exterior_'
ROLES=('TurfColor','TurfNormalDX','TurfRoughness')
ROOT_PROPERTIES=('BASE_COLOR','NORMAL','ROUGHNESS','SPECULAR','AMBIENT_OCCLUSION')
LAYER_MATERIALS={'parcel':'M_ground_M_ground_38d65e4be0ba7839','edge':'M_frontage_M_context_meadow'}
SPARSE_MAPS=('albedo_3b655de96161164b','normal_5539a5913653a106_flip','roughness_b023f18799995644')
# UVs for each phase are continuous so ordinary mip gradients remain correct in
# both low-resolution performance and cinematic modes. Their normal bases rotate
# with the image. The third phase is the real, sparse/soil-bearing 2 m scan.
SAMPLES=((.978147601,-.207911691,96.,.11,.63),(.838670568,.544639035,99.,.64,.27),
         (.920504853,.390731128,200.,.34,.83))


def module(name):
    spec=util.spec_from_file_location(name.replace('-','_'),HERE/(name+'.py'))
    value=util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def require(ok,message):
    if not ok:
        raise RuntimeError(message)


def sha(path):
    return sha256(path.read_bytes()).hexdigest()


def owners(u,actors):
    found={}
    for a in actors.get_all_level_actors():
        label=a.get_actor_label()
        key='parcel' if label.startswith('DOM_00001 · Parcela') else 'edge' if label=='parcel_outer_raw_soil' else None
        if key:
            c=a.get_component_by_class(u.StaticMeshComponent)
            require(key not in found and c.is_visible() and not c.get_editor_property('hidden_in_game')
                    and c.get_num_materials()==1,'Private lawn component differs')
            found[key]=(a,c)
    require(set(found)==set(LAYER_MATERIALS),'Both private garden ground surfaces required')
    return found


def texture_set(u,folder,photo):
    inputs=json.loads((photo.ASSETS/'manifest.json').read_text())
    require(inputs['photoSha256']==photo.DIGEST and sha(photo.ASSETS/'mowed.jpg')==photo.DIGEST,'Turf photo changed')
    compression=(u.TextureCompressionSettings.TC_DEFAULT,u.TextureCompressionSettings.TC_NORMALMAP,
                 u.TextureCompressionSettings.TC_MASKS)
    textures=[]
    for i,role in enumerate(ROLES):
        path=photo.ASSETS/(role+'.png')
        require(sha(path)==inputs['maps'][role], 'Prepared turf texture changed: '+str(path))
        task=u.AssetImportTask()
        for key,value in dict(filename=str(path),destination_path=folder+'/Textures',destination_name='T_'+role,
                              automated=True,save=False,replace_existing=False,factory=u.TextureFactory()).items():
            task.set_editor_property(key,value)
        u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        t,=task.get_objects()
        t.set_editor_property('compression_settings',compression[i])
        t.set_editor_property('srgb',i==0)
        t.set_editor_property('flip_green_channel',False)
        t.set_editor_property('max_texture_size',2048)
        u.EditorAssetLibrary.set_metadata_tag(t,'GardenTurfInputSha256',inputs['maps'][role])
        require(u.EditorAssetLibrary.save_loaded_asset(t,False),'Could not save turf texture '+role)
        textures.append(t)
    return textures,inputs


def common_nodes(u,g,m,texture_set):
    wear=module('garden-natural-wear')
    position=g.node(m,'position-cm',u.MaterialExpressionWorldPosition)
    p={'P':(position,'')}
    variables=g.custom(m,'lawn-blend-world-cm',wear.local_code()+"""
float2 q=local;
float r=length((q+float2(132.,130.))/float2(922.,802.));
float region = 1.-smoothstep(.80,1.38,r);
float phase=sin(dot(q,float2(.016,.009))+.69*sin(q.x*.011))
            +.68*sin(dot(q,float2(-.008,.021))-.72*cos(q.y*.014));
float phaseWeight=smoothstep(-.38,.38,phase);
float broad=.52*sin(dot(q,float2(.0053,.0097))+.54*cos(q.y*.0069))
            +.29*cos(dot(q,float2(.0131,-.0043)))+.19*sin(dot(q,float2(.0019,-.017)));
return float3(region,phaseWeight,broad);""",p,3)
    worn=g.custom(m,'door-traffic-centimetres',wear.code(),p,1)
    normals=g.node(m,'geometric-normal',u.MaterialExpressionVertexNormalWS)
    samples=[]
    semantics=(u.MaterialSamplerType.SAMPLERTYPE_COLOR,u.MaterialSamplerType.SAMPLERTYPE_NORMAL,
               u.MaterialSamplerType.SAMPLERTYPE_MASKS)
    for i,(cs,sn,period,ox,oy) in enumerate(SAMPLES):
        uv=g.custom(m,'turf-phase-'+str(i),f"""return float2(P.x*{cs:.10f}+P.y*({sn:.10f}),
               P.x*({-sn:.10f})+P.y*{cs:.10f})/{period:.4f}+float2({ox:.4f},{oy:.4f});""",p,2)
        row={}
        for tex,role,sampler in zip(texture_set[i],ROLES,semantics):
            n=g.node(m,role+'-'+str(i),u.MaterialExpressionTextureSample,texture=tex,
                     sampler_type=sampler,sampler_source=u.SamplerSourceMode.SSM_WRAP_WORLD_GROUP_SETTINGS)
            require(u.MaterialEditingLibrary.connect_material_expressions(uv,'',n,'UVs'),'Cannot set grass UV')
            row[role]=(n,'R' if role=='TurfRoughness' else 'RGB')
        samples.append(row)
    return variables,worn,normals,samples


def finish(u,g,m,textures,sparse):
    var,wear,normal,samples=common_nodes(u,g,m,(textures,textures,sparse))
    shared={'Zone':(var,''),'Wear':(wear,'')}
    for i,(role,property_name) in enumerate(zip(ROLES,('BASE_COLOR','NORMAL','ROUGHNESS'))):
        inputs=dict(shared,Old=g.input(m,property_name),A=samples[0][role],B=samples[1][role],D=samples[2][role])
        if i==0:
            code="""
float3 turf=lerp(A,B,Zone.y);
float macro=Zone.z;
turf*=float3(1.+.085*macro,1.+.044*macro,1.-.030*macro);
// Sparse blades, pressed thatch and a little exposed earth at the toe. The
// two images retain their own high-frequency colour and measured grass scale.
float luminance=dot(D,float3(.2126,.7152,.0722));
float3 tread=lerp(D*float3(1.07,1.35,1.70),luminance*float3(1.22,1.33,.83),.32);
float amount=Wear*(.60+.20*smoothstep(.031,.093,luminance));
return lerp(Old,lerp(turf,tread,amount),Zone.x);"""
        elif i==1:
            inputs['N']=(normal,'')
            # DX normal Y follows increasing V downward. Resolve the tangent
            # frame in world XY on both source materials, including the sloped rim.
            code='float3 n=normalize(N);\n'
            for index,name in enumerate(('A','B','D')):
                cs,sn,*_=SAMPLES[index]
                code+=f"""float3 t{index}=normalize(float3({cs:.10f},{sn:.10f},-(n.x*{cs:.10f}+n.y*({sn:.10f}))/max(.3,n.z)));
float3 n{index}=normalize(n*max(.16,{name}.z)+({name}.x*t{index}-{name}.y*cross(n,t{index}))*{(.68 if index==2 else .86):.3f});
"""
            code+='return normalize(lerp(Old,normalize(lerp(lerp(n0,n1,Zone.y),n2,Wear*.56)),Zone.x));'
        else:
            code='return lerp(Old,clamp(lerp(lerp(A,B,Zone.y),.66+.24*D,Wear*.72)+Zone.z*.016,.68,.94),Zone.x);'
        g.out(g.custom(m,'natural-'+property_name.lower(),code,inputs,1 if i==2 else 3),property_name)
    for prop,value in [('SPECULAR','.295-.028*Wear'),('AMBIENT_OCCLUSION','.968+.016*Zone.z')]:
        g.out(g.custom(m,'natural-'+prop.lower(),'return lerp(Old,'+value+',Zone.x);',
                       dict(shared,Old=g.input(m,prop)),1),prop)


def apply(u,actors,output,namespace):
    photo=module('garden-natural-ground-photo')
    folder=namespace+'/PrivateTurf'
    textures,inputs=texture_set(u,folder,photo)
    sparse=[u.EditorAssetLibrary.load_asset(SPARSE+k) for k in SPARSE_MAPS]
    require(all(sparse),'Missing installed Sparse Grass texture set')
    graph=module('visual-upgrade-exterior').Writer(u,namespace)
    bindings=[];untouched={}
    for key,(a,c) in owners(u,actors).items():
        source=c.get_material(0)
        require(source.get_path_name().split('.')[0]==SOURCE+LAYER_MATERIALS[key] and not source.get_editor_property('tangent_space_normal'),
                'Expected installed world-space lawn material')
        m=u.EditorAssetLibrary.duplicate_asset(source.get_path_name(),folder+'/M_Turf_'+key)
        require(m,'Cannot duplicate garden ground surface '+key)
        original=module('visual-upgrade-exterior').roots(u,m)
        finish(u,graph,m,textures,sparse)
        roots=module('visual-upgrade-exterior').roots(u,m)
        untouched[key]={k:v for k,v in original.items() if k not in ROOT_PROPERTIES}
        require(all(roots[k]==v for k,v in untouched[key].items()),'A lawn coverage or displacement output changed')
        errors=list(u.MaterialEditingLibrary.recompile_material(m))
        require(not errors,'Lawn surface compilation failed: '+str(errors))
        require(u.EditorAssetLibrary.save_loaded_asset(m,False),'Could not save photographic lawn')
        a.modify()
        c.modify()
        c.set_material(0,m)
        bindings.append(dict(actor=a.get_path_name(),component=c.get_path_name(),slot=0,before=source.get_path_name(),after=m.get_path_name()))
    return dict(bindings=bindings,addedActors=[],sourceTextureSha256=inputs['maps'],originalRoots=untouched,
                texturePaths=[t.get_path_name() for t in textures],sparseTexturePaths=[t.get_path_name() for t in sparse],
                gardenAssetCredit={'lawnPhoto':dict(title='Mowed fresh green seamless healthy lawn grass turf texture',
                    creator=photo.ARTIST,url=photo.PAGE,license='CC0-1.0',photoSha256=photo.DIGEST,
                    use='Colour corrected photographed turf; shallow normal and roughness maps derived artistically from the same photograph.'),
                    'sparseGrass':dict(title='Sparse Grass',creator='Amal Kumar',url='https://polyhaven.com/a/sparse_grass',
                    license='CC0-1.0',use='Provider colour, normal and roughness maps blended on trampled parts of the greenhouse approach.')})


def verify(u,actors,report):
    lib=u.MaterialEditingLibrary
    proof={}
    for key,(a,c) in owners(u,actors).items():
        b,=[b for b in report['bindings'] if b['actor']==a.get_path_name()]
        m=c.get_material(0)
        require(m.get_path_name()==b['after'],'Saved garden material differs')
        roots=module('visual-upgrade-exterior').roots(u,m)
        require(all(roots[k]==v for k,v in report['originalRoots'][key].items()),'Saved lawn coverage differs')
        for prop in ROOT_PROPERTIES:
            n=lib.get_material_property_input_node(m,getattr(u.MaterialProperty,'MP_'+prop))
            require(n and n.get_editor_property('description').endswith('natural-'+prop.lower()),'Saved lawn PBR output differs')
        bound=[n.get_editor_property('texture').get_path_name() for n in lib.get_material_expressions(m)
               if isinstance(n,u.MaterialExpressionTextureSample) and n.get_editor_property('texture')]
        require(all(bound.count(p)>=2 for p in report['texturePaths']) and all(p in bound for p in report['sparseTexturePaths']),
                'Saved lawn photograph or scanned tread surface is missing')
        proof[key]=dict(material=m.get_path_name(),sampledMaps=len(set(report['texturePaths']+report['sparseTexturePaths'])))
    return dict(surfaces=proof,coverageAndDisplacementPreserved=True,turfPhaseWidthCm=[r[2] for r in SAMPLES],
                wornAreaAtFootOfStairs=True,textureResolution=2048)
