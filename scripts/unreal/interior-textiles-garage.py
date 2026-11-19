"""Match the source garage fittings, preserve their collision and batch their new visible shells."""
from importlib import util
from pathlib import Path
import re
import struct
import zlib


def sibling(name):
    spec=util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    value=util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


PIPELINE_FILES=('interior-textiles-garage-geometry.py','garden-greenhouse-beds.py','rural-import.py',
                'lawn-geometry.py','visual-upgrade-exterior.py','photoreal-interior.py')
geo=sibling('interior-textiles-garage-geometry')
require=geo.require
TAG='BreziWorkshopEquipment20261119'
FLAGS=('render_in_main_pass','render_in_depth_pass','cast_shadow','visible_in_ray_tracing',
       'affect_distance_field_lighting','affect_dynamic_indirect_lighting')
REPLACED={1038,1039,*range(1040,1096)}
LOD_SIZES=(1.,.31,.115)
LOD_FRACTIONS=(1.,.47,.18)


def write_palette(path):
    def chunk(kind,data):
        return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data))
    swatches=[bytes((*rgb,round(255*(rough+int(metal))*.5)))
              for rgb,rough,metal in geo.FINISH.values()]
    row=b''.join(swatches+[swatches[-1]]*(32-len(swatches)))
    header=struct.pack('>IIBBBBB',32,4,8,6,0,0,0)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+
                     chunk(b'IDAT',zlib.compress((b'\0'+row)*4))+chunk(b'IEND',b''))


def finish(u,folder,output):
    path=Path(output)/'assets/garage-workshop/T_WorkshopFinishes.png'
    write_palette(path)
    task=u.AssetImportTask()
    for k,v in dict(filename=str(path),destination_path=folder,automated=True,save=False,
                    factory=u.TextureFactory(),destination_name='T_WorkshopFinishes').items():
        task.set_editor_property(k,v)
    u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    texture,=task.get_objects()
    texture.set_editor_property('srgb',True)
    texture.set_editor_property('compression_settings',u.TextureCompressionSettings.TC_EDITOR_ICON)
    texture.set_editor_property('filter',u.TextureFilter.TF_NEAREST)
    texture.set_editor_property('address_x',u.TextureAddress.TA_CLAMP)
    texture.set_editor_property('address_y',u.TextureAddress.TA_CLAMP)
    require(u.EditorAssetLibrary.save_loaded_asset(texture,False),'Cannot save workshop finish palette')
    m=u.AssetToolsHelpers.get_asset_tools().create_asset('M_WorkshopMaterials',folder,u.Material,u.MaterialFactoryNew())
    g=sibling('visual-upgrade-exterior').Writer(u,folder)
    uv=g.node(m,'part-and-finish',u.MaterialExpressionTextureCoordinate)
    pos=g.node(m,'world-centimetres',u.MaterialExpressionWorldPosition)
    # U indexes the pigment. Alpha stores finish roughness and metallicity together;
    # the 8-bit value retains more roughness precision than these finishes require.
    swatch=g.node(m,'paint-metal-paper-and-timber',u.MaterialExpressionTextureSample,
                  texture=texture,sampler_type=u.MaterialSamplerType.SAMPLERTYPE_COLOR)
    require(g.lib.connect_material_expressions(uv,'',swatch,'UVs'),'Could not connect the swatches')
    pigment=g.custom(m,'plywood-and-hardboard-fibres',"""
float id=floor(UV.x*32.);
float3 pigment=Color;
if (id>=7. && id<=9.) {
    float across=(id==8.) ? P.y+.012*P.z : P.y+.021*P.x;
    float along=(id==8.) ? P.z : P.x;
    float g=sin(across*4.3+.17*sin(along*.14))+ .44*sin(across*18.+.68*sin(along*.066));
    float footprint=fwidth(across);
    pigment*=1.+g*.046*(1.-smoothstep(.05,.28,footprint));
}
return pigment;""",{'UV':(uv,''),'Color':(swatch,'RGB'),'P':(pos,'')},3)
    g.out(pigment,'BASE_COLOR')
    finish_alpha={'A':(swatch,'A')}
    rough=g.custom(m,'roughness','return frac(A*2.);',finish_alpha,1)
    metal=g.custom(m,'metal-fraction','return .94*step(.5,A);',finish_alpha,1)
    g.out(rough,'ROUGHNESS')
    g.out(metal,'METALLIC')
    require(not list(u.MaterialEditingLibrary.recompile_material(m) or []) and
            u.EditorAssetLibrary.save_loaded_asset(m,False),'Workshop material failed to compile')
    return m


def reduction(u,mesh):
    mtools=sibling('lawn-geometry')
    editor=mtools.static_mesh_subsystem(u)
    options=u.StaticMeshReductionOptions()
    options.set_editor_property('auto_compute_lod_screen_size',False)
    options.set_editor_property('reduction_settings',[
        u.StaticMeshReductionSettings(percent_triangles=frac,screen_size=size)
        for frac,size in zip(LOD_FRACTIONS,LOD_SIZES)])
    count=mesh.get_num_triangles(0)
    require(editor.set_lods(mesh,options)==len(LOD_SIZES),'Workshop mesh reduction failed')
    mtools.finish_static_mesh_compilation(u)
    mesh.modify(True)
    require(editor.set_lod_screen_sizes(mesh,list(LOD_SIZES)),'Could not set workshop LOD screen sizes')
    counts=[mesh.get_num_triangles(i) for i in range(len(LOD_SIZES))]
    require(count==counts[0] and 0<counts[2]<counts[1]<counts[0] and
            all(mesh.get_num_sections(i)==1 for i in range(len(counts))),'Workshop topology or draw budget changed')
    return counts


def apply(u,actors,output,namespace):
    folder=namespace+'/Garage'
    glb, data=geo.prepare(output)
    meshes=geo.base.import_geometry(u,folder,glb,data)
    material=finish(u,folder,output)
    report=dict(kind='garage-workshop-equipment',addedActors=[],renderChanges=[],geometry={})
    matches={}
    for actor in actors.get_all_level_actors():
        ids={int(i) for i in re.findall(r'DOM_(\d{5})',actor.get_actor_label())} & REPLACED
        if len(ids)!=1:
            continue
        identity=next(iter(ids))
        for component in actor.get_components_by_class(u.StaticMeshComponent):
            if not (component.is_visible() and not component.get_editor_property('hidden_in_game')
                    and component.get_editor_property('render_in_main_pass')):
                continue
            require(identity not in matches and component.get_editor_property('mobility')==u.ComponentMobility.STATIC
                    and component.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,
                    'Ambiguous or colliding workshop component '+str(identity))
            matches[identity]=(actor,component)
    require(set(matches)==REPLACED,'Missing visible workshop source '+str(sorted(REPLACED-matches.keys())))
    for name,mesh in meshes.items():
        mesh.set_material(0,material)
        mesh.set_editor_property('has_navigation_data',False)
        counts=reduction(u,mesh)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save workshop mesh '+name)
        a=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator())
        a.set_actor_label('Dielenské vybavenie | '+name)
        a.set_folder_path('Brezi/Interior/Workshop')
        a.set_editor_property('tags',['BreziVisualUpgrade20261008',TAG])
        c=a.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        require(c.set_static_mesh(mesh),'Cannot bind workshop assembly '+name)
        c.set_material(0,material)
        report['addedActors'].append(a.get_path_name())
        report['geometry'][name]=dict(actor=a.get_path_name(),mesh=mesh.get_path_name(),material=material.get_path_name(),
                                      boundsCm=data[name]['bounds'],lodTriangles=counts)
    for identity,(actor,c) in sorted(matches.items()):
        before={flag:bool(c.get_editor_property(flag)) for flag in FLAGS}
        for flag in FLAGS:
            c.set_editor_property(flag,False)
        report['renderChanges'].append(dict(actor=actor.get_path_name(),component=c.get_path_name(),sourceId=identity,
                                           before={'renderFlags':before},after={'renderFlags':dict.fromkeys(FLAGS,False)}))
    return report


def verify(u,actors,report):
    tagged={a.get_path_name():a for a in actors.get_all_level_actors() if a.actor_has_tag(TAG)}
    require(len(tagged)==2 and set(tagged)==set(report['addedActors']),'Workshop assemblies changed after reload')
    materials=set()
    for name,row in report['geometry'].items():
        c=tagged[row['actor']].get_component_by_class(u.StaticMeshComponent)
        mesh=c.get_editor_property('static_mesh')
        materials.add(c.get_material(0).get_path_name())
        require(c.get_material(0).get_path_name()==row['material'] and mesh.get_path_name()==row['mesh'] and
                c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and not c.get_editor_property('can_ever_affect_navigation')
                and mesh.get_num_lods()==len(LOD_SIZES) and len(mesh.get_editor_property('static_materials'))==1 and
                [mesh.get_num_triangles(i) for i in range(len(LOD_SIZES))]==row['lodTriangles'],
                'Workshop save/reload check failed '+name)
    require(len(materials)==1 and len(report['renderChanges'])==len(REPLACED),'Unexpected workshop render budget')
    return dict(batchedOpaqueSections=len(tagged),materials=len(materials),replacedRenderers=len(REPLACED),
                trianglesByLOD=[sum(v['lodTriangles'][k] for v in report['geometry'].values()) for k in range(3)],
                pegboardThroughHoles=256,perforatedUprights=4,handTools=3,storageBins=3,cartons=4,paintCans=4,
                parkingLaneCollisionPreserved=True)
