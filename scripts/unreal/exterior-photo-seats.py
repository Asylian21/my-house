"""Place the chair from Poly Haven's CC0 outdoor table set at both original deck seats.

Run with --prepare <pass-output> to obtain and checksum the original 2K inputs.
Each placed chair shares one static mesh and one registered PBR material.
"""
import hashlib
import json
import math
from pathlib import Path
import struct
import subprocess

ASSET = 'outdoor_table_chair_set_01'
URL = 'https://polyhaven.com/a/'+ASSET
MD5 = 'ea86f7e4fdbbe5b600543477a894d4cf'
FLAGS = ('render_in_main_pass', 'render_in_depth_pass', 'cast_shadow', 'visible_in_ray_tracing',
         'affect_distance_field_lighting','affect_dynamic_indirect_lighting')
FILES = {'color':'diff', 'normal':'nor_gl', 'arm':'arm'}
TAG = 'BreziPhotoPatioFoldingChair'


def require(value, message):
    if not value: raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def prepare(output):
    folder=Path(output)/'assets/patio-chair'
    folder.mkdir(parents=True,exist_ok=True)
    def download(url):
        return subprocess.check_output(['curl','--fail','--silent','--show-error','--location','--retry','3',url])
    metadata=json.loads(download('https://api.polyhaven.com/files/'+ASSET))['gltf']['2k']['gltf']
    require(metadata['md5']==MD5,'Chair source topology changed; inspect new edition')
    def source(spec):
        b=download(spec['url'])
        require(len(b)==spec['size'] and hashlib.md5(b).hexdigest()==spec['md5'],'Unexpected chair source bytes')
        return b
    scene=json.loads(source(metadata))
    data=source(metadata['include'][scene['buffers'][0]['uri']])
    require(scene['meshes'][0]['name']=='Folding_Chair_Wood' and scene['nodes'][0]['name'].endswith('_chair_01'),
            'Unexpected source mesh')
    # Keep only the first chair. The source geometry contains baked object offsets.
    # Establish a centred, foot-level model with its back in negative native Y.
    accessors=scene['accessors'][:4]; views=scene['bufferViews'][:4]
    raw=[]
    for v in views:
        raw.append(data[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])
    points=list(struct.iter_unpack('<3f',raw[0])); normals=list(struct.iter_unpack('<3f',raw[1]))
    def centre(rows,i):return sum(r[i] for r in rows)/len(rows)
    upper=[v for v in points if v[1]>.75]; seat=[v for v in points if .34<v[1]<.41]
    dx=centre(upper,0)-centre(seat,0); dz=centre(upper,2)-centre(seat,2); norm=math.hypot(dx,dz)
    c,s=-dz/norm,-dx/norm
    def rotate(v):return (c*v[0]-s*v[2],v[1],s*v[0]+c*v[2])
    points=[rotate(v) for v in points]
    lo,hi=zip(*[(min(v[i] for v in points),max(v[i] for v in points)) for i in range(3)])
    origin=((lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2)
    points=[tuple(v[i]-origin[i] for i in range(3)) for v in points]
    raw[0]=b''.join(struct.pack('<3f',*v) for v in points)
    raw[1]=b''.join(struct.pack('<3f',*rotate(v)) for v in normals)
    for i,field in enumerate(('min','max')):
        accessors[0][field]=[op-origin[j] for j,op in enumerate((lo,hi)[i])]
    accessors[1].pop('min',None);accessors[1].pop('max',None)
    binary=bytearray()
    for v,chunk in zip(views,raw):
        binary.extend(b'\x00'*(-len(binary)%4))
        v['byteOffset']=len(binary);binary+=chunk
    binary.extend(b'\x00'*(-len(binary)%4))
    primitive=dict(scene['meshes'][0]['primitives'][0]);primitive.pop('material')
    doc={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],
         'nodes':[{'mesh':0,'name':'PatioFoldingChair'}],
         'meshes':[{'name':'PatioFoldingChair','primitives':[primitive]}],
         'buffers':[{'byteLength':len(binary)}],'bufferViews':views,'accessors':accessors}
    js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
    glb=folder/'PatioFoldingChair.glb'
    glb.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(js)+len(binary))+struct.pack('<I4s',len(js),b'JSON')+js+
                    struct.pack('<I4s',len(binary),b'BIN\0')+binary)
    output_files={glb.name:digest(glb)}
    for role,suffix in FILES.items():
        spec=metadata['include'][f'textures/{ASSET}_chair_{suffix}_2k.jpg']
        p=folder/(role+'.jpg');p.write_bytes(source(spec));output_files[p.name]=digest(p)
    info=dict(author='James Ray Cock / Poly Haven',asset=URL,license='CC0-1.0',sourceMd5=MD5,
              triangles=accessors[3]['count']//3,nativeSizeCm=[100*(hi[i]-lo[i]) for i in (0,2,1)],files=output_files)
    (folder/'source.json').write_text(json.dumps(info,indent=2)+'\n')
    return info


def import_mesh(u,folder,parent):
    a=u.EditorAssetLibrary
    pipeline=a.duplicate_asset('/Game/Brezi/Pipeline/GLTFSceneAssets',parent+'/ImportSettings')
    require(pipeline,'Could not create private geometry import settings')
    pipeline.set_editor_property('use_source_name_for_asset',False)
    mp=pipeline.get_editor_property('mesh_pipeline')
    for k,v in {'combine_static_meshes_behavior':u.InterchangeCombineStaticMeshesBehavior.DO_NOT_COMBINE,
                'collision':False,'build_nanite':False,'generate_lightmap_u_vs':False}.items(): mp.set_editor_property(k,v)
    common=pipeline.get_editor_property('common_meshes_properties')
    for k,v in {'remove_degenerates':False,'recompute_normals':False,'recompute_tangents':True,
                'use_full_precision_u_vs':True}.items():common.set_editor_property(k,v)
    mpipe=pipeline.get_editor_property('material_pipeline'); mpipe.set_editor_property('import_materials',False)
    mpipe.get_editor_property('texture_pipeline').set_editor_property('import_textures',False)
    params=u.ImportAssetParameters()
    for k,v in {'is_automated':True,'force_show_dialog':False,'replace_existing':False,
                'override_pipelines':[u.SoftObjectPath(pipeline.get_path_name())]}.items():params.set_editor_property(k,v)
    manager=u.InterchangeManager.get_interchange_manager_scripted()
    dst=parent+'/Geometry'
    require(manager.import_asset(dst,manager.create_source_data(str(folder/'PatioFoldingChair.glb')),params),
            'Patio chair geometry import failed')
    u.AssetRegistryHelpers.get_asset_registry().scan_paths_synchronous([dst],force_rescan=True)
    meshes=[m for path in a.list_assets(dst,recursive=True,include_folder=False)
            if isinstance(m:=a.load_asset(path),u.StaticMesh)]
    require(len(meshes)==1 and meshes[0].get_num_triangles(0)==3752,'Unexpected patio chair topology')
    return meshes[0]


def material(u,folder,parent):
    lib=u.MaterialEditingLibrary;assets=u.EditorAssetLibrary;tools=u.AssetToolsHelpers.get_asset_tools()
    m=tools.create_asset('M_OutdoorChair',parent,u.Material,u.MaterialFactoryNew())
    require(m,'Could not create outdoor chair material')
    m.set_editor_property('two_sided',True)
    for role,suffix in FILES.items():
        name='T_Chair_'+role
        task=u.AssetImportTask()
        for k,v in dict(filename=str(folder/(role+'.jpg')),destination_path=parent,destination_name=name,
                        automated=True,save=True,replace_existing=False).items():task.set_editor_property(k,v)
        tools.import_asset_tasks([task])
        textures=[obj for obj in task.get_objects() if isinstance(obj,u.Texture2D)]
        require(len(textures)==1,'Unexpected chair texture import products')
        tex=textures[0]
        require(tex.blueprint_get_size_x()==2048,'Missing patio chair '+role)
        compression={'color':u.TextureCompressionSettings.TC_DEFAULT,'normal':u.TextureCompressionSettings.TC_NORMALMAP,
                     'arm':u.TextureCompressionSettings.TC_MASKS}[role]
        tex.set_editor_property('compression_settings',compression); tex.set_editor_property('srgb',role=='color')
        tex.set_editor_property('flip_green_channel',role=='normal')
        require(assets.save_loaded_asset(tex,False),'Could not save patio chair texture')
        sampler=lib.create_material_expression(m,u.MaterialExpressionTextureSample,-420,140*list(FILES).index(role))
        sampler.set_editor_property('texture',tex)
        sampler.set_editor_property('sampler_type',{'color':u.MaterialSamplerType.SAMPLERTYPE_COLOR,
                                    'normal':u.MaterialSamplerType.SAMPLERTYPE_NORMAL,'arm':u.MaterialSamplerType.SAMPLERTYPE_MASKS}[role])
        roots={'color':[('RGB','BASE_COLOR')],'normal':[('RGB','NORMAL')],
               'arm':[('R','AMBIENT_OCCLUSION'),('G','ROUGHNESS'),('B','METALLIC')]}[role]
        for channel,prop in roots:
            require(lib.connect_material_property(sampler,channel,getattr(u.MaterialProperty,'MP_'+prop)),'Chair PBR '+prop)
    require(not list(lib.recompile_material(m)) and assets.save_loaded_asset(m,False),'Could not compile outdoor chair PBR')
    return m


def apply(u,actors,output,namespace):
    folder=Path(output)/'assets/patio-chair'
    info=json.loads((folder/'source.json').read_text())
    require(all(digest(folder/name)==h for name,h in info['files'].items()),'Chair assets differ from prepared source')
    parent=namespace+'/PatioFurniture'
    known={a.get_actor_label():a for a in actors.get_all_level_actors()}
    old=[known[f'VU_Patio_DOM_{i:05d}'] for i in range(2003,2015)]
    mesh=import_mesh(u,folder,parent); m=material(u,folder,parent)
    box=mesh.get_bounding_box()
    size=[box.max.x-box.min.x,box.max.y-box.min.y,box.max.z-box.min.z]
    require(all(abs(x-y)<.08 for x,y in zip(size,info['nativeSizeCm'])) and abs(box.min.z)<.08,
            'Chair axis basis, real size or feet elevation differs: '+str(size))
    report=dict(addedActors=[],renderChanges=[],mesh=mesh.get_path_name(),material=m.get_path_name(),
                assetCredit=info['author'],assetSource=URL,license='CC0-1.0',nativeSizeCm=size)
    for actor in old:
        c=actor.get_component_by_class(u.StaticMeshComponent)
        previous={p:bool(c.get_editor_property(p)) for p in FLAGS}
        require(previous['render_in_main_pass'],'Unexpected already hidden chair visual')
        for p in FLAGS:c.set_editor_property(p,False)
        report['renderChanges'].append(dict(actor=actor.get_path_name(),component=c.get_path_name(),
             before={'renderFlags':previous},after={'renderFlags':{p:False for p in FLAGS}}))
    for index,(x,y,angle) in enumerate(((-690.,-135.,.12),(-570.,-145.,-.16))):
        pos=u.Vector(x,y,2.)
        actor=actors.spawn_actor_from_class(u.StaticMeshActor,pos,u.Rotator(roll=0.,pitch=0.,yaw=math.degrees(angle)))
        actor.set_actor_label('Outdoor folding chair '+str(index+1))
        actor.set_editor_property('tags',['BreziVisualUpgrade20261008',TAG])
        c=actor.get_component_by_class(u.StaticMeshComponent);c.set_mobility(u.ComponentMobility.STATIC)
        c.set_static_mesh(mesh);c.set_material(0,m)
        c.set_collision_profile_name('NoCollision');c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False);c.set_editor_property('generate_overlap_events',False)
        report['addedActors'].append(actor.get_path_name())
    return report


def verify(u,actors,report):
    lookup={a.get_path_name():a for a in actors.get_all_level_actors()}
    for path in report['addedActors']:
        c=lookup[path].get_component_by_class(u.StaticMeshComponent)
        require(c.get_editor_property('static_mesh').get_path_name()==report['mesh'] and
                c.get_material(0).get_path_name()==report['material'] and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,
                'Placed outdoor chair differs on reload')
    for change in report['renderChanges']:
        c=lookup[change['actor']].get_component_by_class(u.StaticMeshComponent)
        require(not any(c.get_editor_property(p) for p in FLAGS),'An old chair part remains visible')
    return dict(verifiedChairs=2,hiddenOriginalParts=12)


if __name__=='__main__':
    import sys
    if len(sys.argv)!=3 or sys.argv[1]!='--prepare': raise SystemExit('Usage: --prepare <pass-output>')
    print(json.dumps(prepare(sys.argv[2]),indent=2))
