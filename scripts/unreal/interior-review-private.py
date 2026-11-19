"""Finish the five private rooms on visible C/B/B components without extra draw calls."""
import hashlib
from importlib import util
from io import BytesIO
import json
from pathlib import Path
import re
from urllib.request import urlopen
from zipfile import ZipFile


OWNER = 'scripts/unreal/interior-review-private.py'
OAK_DIR = '/Game/Brezi/VisualUpgrade/Interior/Materials/M_oak_'
OAK = dict(X=OAK_DIR+'48b9c71e8fddb663', Y=OAK_DIR+'c9de756a8efa0c2b', Z=OAK_DIR+'8d23772668f6959e')
SCAN_URL = 'https://ambientcg.com/get?file=Cork001_1K-JPG.zip'
SCAN_SOURCE = 'https://ambientcg.com/a/Cork001'
SCAN_HASHES = {
    'Color': 'c0c1740aac1928fb543cc0bba2310fe1a8c4df830b0a2df021337a0bdcbd308e',
    'NormalDX': '05be1e0d7a5f56f1203856a80b988999c3c5c502cf27e178482fd6fcab514c0e',
    'Roughness': '34042bafc0dcb8d5ea9ebb7e3310db8f89d18649e717cd46366815527e3c8268',
}
MODEL = '/Game/Brezi/ModelRefresh/Materials/'
ART = dict(woodland=MODEL+'Textures/T_child_woodland_albedo_771f0e4e356f',
           garden=MODEL+'Textures/T_child_garden_albedo_284b5cbbbccf')


def require(value, message):
    if not value:
        raise RuntimeError(message)
    return value


def helper(name):
    spec = util.spec_from_file_location(name.replace('-', '_'), Path(__file__).with_name(name+'.py'))
    value = util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def prepare_cork(output, archive=None):
    """Rehydrate once before import. Only the three pinned CC0 material maps are consumed."""
    directory = Path(output)/'assets/private-cork'
    directory.mkdir(parents=True, exist_ok=True)
    paths = {role: directory/('Cork001_1K-JPG_'+role+'.jpg') for role in SCAN_HASHES}
    if not all(p.is_file() and hashlib.sha256(p.read_bytes()).hexdigest()==SCAN_HASHES[r] for r,p in paths.items()):
        data = Path(archive).read_bytes() if archive else urlopen(SCAN_URL, timeout=40).read()
        with ZipFile(BytesIO(data)) as source:
            for role,path in paths.items():
                payload = source.read(path.name)
                require(hashlib.sha256(payload).hexdigest()==SCAN_HASHES[role], 'Cork scan changed: '+role)
                path.write_bytes(payload)
    return paths


def selection(scene):
    require(scene['activeDesign']==dict(variant='C',heatingLayout='B',livingLayout='B'), 'C/B/B required')
    result = {}
    for o in scene['objects']:
        name = o['name']
        role = None
        if name.startswith(('C-BOY-109 · ', 'C-GIRL-108 · ')):
            room = '1.09' if name.startswith('C-BOY') else '1.08'
            motif = 'woodland' if room=='1.09' else 'garden'
            if 'korková moodboard' in name:
                role = 'cork'
            elif 'moodboard karta' in name:
                role = motif
            elif 'papier na kreslenie' in name:
                role = 'paper'
            elif o['materialNames']==['real-interior-kitchen-front'] and ' · LIGHT · ' not in name:
                role = 'oak'
            elif o['materialNames']==['real-interior-rug']:
                role = 'rug'
        elif name.startswith('C-DRESSING-'):
            room = 'Šatník'
            if ' · DOOR · ' in name:
                role = 'bookmatch'
        elif name.startswith('C-BEDROOM-110 · '):
            room = '1.10'
            if 'plávajúca dubová zásuvka' in name:
                role = 'oak'
            elif 'vlnený koberec' in name:
                role = 'rug'
        elif name.startswith('OFFICE-FITOUT-'):
            room = '1.04'
            if 'dubová polica' in name:
                role = 'oak'
            elif o['materialNames']==['real-interior-living-cabinet']:
                role = 'lacquer'
            elif o['materialNames']==['real-office-desk-black-laminate']:
                role = 'laminate'
            elif 'čistý papier vo výstupe' in name:
                role = 'paper'
        if role:
            size = [hi-lo for hi,lo in zip(o['boundsMm']['max'],o['boundsMm']['min'])]
            if role=='oak':
                role = 'oak'+'XYZ'[size.index(max(size))]
            result[o['id']] = (room,role,o['materialSlots'][0])
    require(len(result)==52, 'Private room finish selection changed: '+str(len(result)))
    return result


def targets(u, actors, plan):
    found = {}
    for actor in actors.get_all_level_actors():
        match = re.search(r'DOM_\d{5}', actor.get_actor_label())
        if not match or match[0] not in plan or actor.get_editor_property('hidden'):
            continue
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if not c.is_visible() or c.get_editor_property('hidden_in_game') or not c.get_editor_property('render_in_main_pass'):
                continue
            require(c.get_num_materials()==1 and match[0] not in found, 'Ambiguous private finish: '+match[0])
            found[match[0]] = (actor,c)
    require(set(found)==set(plan), 'Missing private room component(s): '+str(sorted(set(plan)-set(found))))
    return found


def cork_textures(u, folder, paths):
    textures = {}
    for role, path in paths.items():
        task = u.AssetImportTask()
        for k,v in dict(filename=str(path),destination_path=folder+'/Textures',destination_name='T_Cork_'+role,
                        automated=True,save=False,replace_existing=False,factory=u.TextureFactory()).items():
            task.set_editor_property(k,v)
        u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        tex, = task.get_objects()
        compression = dict(Color='TC_DEFAULT', NormalDX='TC_NORMALMAP', Roughness='TC_MASKS')[role]
        tex.set_editor_property('compression_settings',getattr(u.TextureCompressionSettings,compression))
        tex.set_editor_property('srgb',role=='Color')
        tex.set_editor_property('flip_green_channel',False)
        tex.set_editor_property('max_texture_size',1024)
        u.EditorAssetLibrary.set_metadata_tag(tex,'PrivateRoomScanSha256',SCAN_HASHES[role])
        require(u.EditorAssetLibrary.save_loaded_asset(tex,False),'Cannot save cork map')
        textures[role] = tex
    return textures


def finish(u, writer, folder, role, source, textures):
    assets, edit = u.EditorAssetLibrary, u.MaterialEditingLibrary
    path = folder+'/M_'+role
    if role.startswith('oak'):
        return require(assets.load_asset(OAK[role[-1]]), 'Missing longitudinal veneer '+role)
    if role=='bookmatch':
        source = assets.load_asset(OAK['Z'])
    # The cards and drawing sheets use conventional opaque paper. Their source
    # slots include special laminated cabinetry and bedding shaders.
    if role in (*ART, 'paper'):
        source = assets.load_asset(MODEL+'M_MAT_0057')
    require(source and not assets.does_asset_exist(path),'Fresh private finish required: '+path)
    mat = require(assets.duplicate_asset(source.get_path_name(), path),'Cannot derive '+role)
    mat.modify(True)
    p = writer.node(mat,'surface-cm',u.MaterialExpressionWorldPosition)
    n = writer.node(mat,'surface-normal',u.MaterialExpressionVertexNormalWS)
    center = writer.node(mat,'surface-centre',u.MaterialExpressionObjectPositionWS)
    pos = {'P':(p,''), 'C':(center,'')}
    def custom(name,code,inputs,width):
        return writer.custom(mat,name,code,inputs,width)
    def prop(name,code,inputs,width):
        writer.out(custom(role+'-'+name.lower(),code,inputs,width),name)
    def sample(name,tex,uv,kind):
        node = writer.node(mat,name,u.MaterialExpressionTextureSample,texture=tex,
                           sampler_type=getattr(u.MaterialSamplerType,'SAMPLERTYPE_'+kind))
        require(edit.connect_material_expressions(uv,'',node,'UVs'),'Cannot connect private finish UV')
        return node

    if role=='bookmatch':
        # Both opposing banks share a physical center joint at Y=410.25 cm.
        # Fold each pair about the joint and reflect its sampled normal X too.
        by_role = {str(x.get_editor_property('desc')): x for x in edit.get_material_expressions(mat)}
        uv = by_role['BreziRealism:coherent-metric-uv']
        old = uv.get_editor_property('code')
        uv.set_editor_property('code', """
if(abs(NormalWS.x)>.90) {
    float side=step(-290.,Position.x);
    return float2(abs(Position.y-410.25),-Position.z)/PeriodCm+float2(.127+side*.31,.26+side*.19);
}
"""+old)
        norm = by_role['BreziRealism:coherent-scan-normal']
        inputs = list(norm.get_editor_property('inputs'))
        pin = u.CustomInput()
        pin.set_editor_property('input_name','WorldP')
        norm.set_editor_property('inputs', [*inputs,pin])
        require(edit.connect_material_expressions(p,'',norm,'WorldP'),'Cannot attach veneer centreline')
        norm.set_editor_property('code',"""
if(abs(NormalWS.x)>.90) {
    float3 offset=float3(0.,sign(WorldP.y-410.25)*MapNormal.x,-MapNormal.y)*Strength;
    return normalize(normalize(NormalWS)*max(.1,MapNormal.z)+offset)*FaceSign;
}
"""+norm.get_editor_property('code'))
        by_role['BreziRealism:finish-contrast'].set_editor_property('r',.64)
        by_role['BreziRealism:finish-palette'].set_editor_property('constant',u.LinearColor(.30,.178,.091,1.))
    elif role=='cork':
        uv = custom('board-metric-uv','return float2(P.y,-P.z)/45.;',{'P':(p,'')},2)
        col = sample('cork-granules',textures['Color'],uv,'COLOR')
        norm = sample('cork-cell-slope',textures['NormalDX'],uv,'NORMAL')
        rough = sample('cork-roughness',textures['Roughness'],uv,'MASKS')
        prop('BASE_COLOR','return Pigment*float3(.85,.94,.93);',{'Pigment':(col,'RGB')},3)
        mat.set_editor_property('tangent_space_normal',False)
        prop('NORMAL','return normalize(N + float3(0.,D.x,-D.y)*.47*saturate(abs(N.x)));',
             {'N':(n,''),'D':(norm,'RGB')},3)
        prop('ROUGHNESS','return .57+.38*R;',{'R':(rough,'R')},1)
    elif role in ART:
        tex = require(assets.load_asset(ART[role]),'Missing children’s illustration')
        coord = custom('postcard-layout',"""
float2 uv=float2((P.y-C.y)/18.+.5, .5-(P.z-C.z)/15.);
float i=clamp(round((C.z-99.5)/10.),0.,2.);
return float3(uv,i);""",pos,3)
        crops = (('float2(.29,.78)','float2(.56,.62)','float2(.28,.24)') if role=='woodland' else
                 ('float2(.27,.28)','float2(.64,.25)','float2(.61,.75)'))
        uv = custom('postcard-crop',f'float2 crop=Q.z<.5?{crops[0]}:(Q.z<1.5?{crops[1]}:{crops[2]}); '
                    'return crop+(Q.xy-.5)*float2(.43,.29);',{'Q':(coord,'')},2)
        ink = sample('watercolour-print',tex,uv,'COLOR')
        prop('BASE_COLOR',"""
float2 q=Q.xy;
float margin=min(min(q.x-.047,.953-q.x),min(q.y-.058,.88-q.y));
float printMask=smoothstep(0.,max(.001,fwidth(margin)),margin)*step(.8,abs(N.x));
float3 paper=float3(.77,.722,.626);
return lerp(paper,Ink*.87+.038,printMask);""",{'Ink':(ink,'RGB'),'Q':(coord,''),'N':(n,'')},3)
        writer.out(writer.scalar(mat,'matte-cardstock',.84),'ROUGHNESS')
    elif role=='paper':
        writer.out(writer.vector(mat,'warm-white-paper',[.79,.775,.744]),'BASE_COLOR')
        writer.out(writer.scalar(mat,'paper-finish',.86),'ROUGHNESS')
    elif role=='rug':
        # Leave inherited wool nap and bump intact. A narrow serged binding
        # follows the physical perimeter of each separate rectangular rug.
        dims=writer.node(mat,'rug-half-extents',u.MaterialExpressionObjectBounds)
        band=custom('bound-rug-edge',"""
float2 edge=Extent.xy-abs(P.xy-C.xy);
float d=min(edge.x,edge.y);
float edgeWidth=max(.10,fwidth(d));
float wrap=1.-smoothstep(1.15-edgeWidth,1.15+edgeWidth,d);
float trough=exp(-pow((d-1.23)/max(.12,edgeWidth),2.));
return float2(wrap,trough);""",dict(pos,Extent=(dims,'')),2)
        prop('BASE_COLOR','return lerp(F, F*float3(.74,.70,.64),B.x)*(1.-.13*B.y);',
             {'F':writer.input(mat,'BASE_COLOR'),'B':(band,'')},3)
    else:
        # Satin cabinet lacquer and the pebbled black desk laminate retain the
        # source colour; interpret the source display colour in linear light.
        palette = [.279,.238,.197] if role=='lacquer' else [.0144,.0152,.0160]
        writer.out(writer.vector(mat,'dielectric-pigment',palette),'BASE_COLOR')
        variance = custom('filtered-satin-grain',"""
float2 q=abs(N.z)>.6?P.xy/.13:float2(P.x+P.y,P.z)/.13;
float a=max(fwidth(q.x),fwidth(q.y));
return sin(q.x*4.+sin(q.y*3.))*cos(q.y*5.)*(1.-smoothstep(.18,.48,a));""",
                          {'P':(p,''),'N':(n,'')},1)
        rough = '.46' if role=='lacquer' else '.64'
        prop('ROUGHNESS','return '+rough+'+Grain*.038;',{'Grain':(variance,'')},1)
    errors = list(edit.recompile_material(mat) or [])
    require(not errors,'Private room shader failed: '+role+' '+str(errors))
    assets.set_metadata_tag(mat,'BreziGeneratedBy',OWNER)
    require(assets.save_loaded_asset(mat,False),'Cannot save private material: '+role)
    return mat


def apply(u, actors, output, namespace):
    output = Path(output)
    plan = selection(json.loads((output/'geometry/scene.json').read_text()))
    found = targets(u,actors,plan)
    folder = namespace+'/Private'
    writer = helper('visual-upgrade-exterior').Writer(u,folder)
    maps = cork_textures(u,folder,prepare_cork(output))
    cache = {}
    report = {'owner':OWNER,'bindings':[],'renderChanges':[], 'addedActors':[],
              'corkSource':SCAN_SOURCE,'corkInputSha256':SCAN_HASHES,'textureResolution':1024}
    for identity,(room,role,slot) in plan.items():
        actor,c = found[identity]
        old = c.get_material(0)
        require(old,'Missing previous finish on '+identity)
        if role not in cache:
            cache[role] = finish(u,writer,folder,role,old,maps)
        c.set_material(0,cache[role])
        report['bindings'].append(dict(actor=actor.get_path_name(),component=c.get_path_name(),slot=0,
                                       before=old.get_path_name(),after=cache[role].get_path_name(),
                                       sourceId=identity,room=room,finish=role,sourceSlot=slot))
    report['materials'] = {role:m.get_path_name() for role,m in cache.items()}
    return report


def verify(u,actors,report):
    live = {c.get_path_name():c for a in actors.get_all_level_actors()
            for c in a.get_components_by_class(u.StaticMeshComponent)}
    for row in report['bindings']:
        c = live[row['component']]
        require(c.get_material(0).get_path_name()==row['after'] and c.get_editor_property('render_in_main_pass'),
                'Private finish missing after reload: '+row['sourceId'])
    return {'bindingsVerified':len(report['bindings']), 'rooms':sorted({r['room'] for r in report['bindings']})}


if __name__=='__main__':
    import argparse
    cli = argparse.ArgumentParser()
    cli.add_argument('output', type=Path)
    cli.add_argument('--archive', type=Path)
    args=cli.parse_args()
    prepare_cork(args.output,args.archive)
    from collections import Counter
    print(Counter(role for _,role,_ in selection(json.loads((args.output/'geometry/scene.json').read_text())).values()))
