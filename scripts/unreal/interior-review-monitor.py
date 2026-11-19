"""Replace the nine visible office screen facets with a continuous matte 2500R LCD face."""
import json
from math import sqrt
from pathlib import Path
import re
from importlib import util


def sibling(name):
    spec=util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    module=util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


support=sibling('interior-review-supports')
require=support.require
PANEL_IDS=tuple(range(1374,1391,2))
FLAGS=('render_in_main_pass','render_in_depth_pass','cast_shadow','visible_in_ray_tracing',
       'affect_distance_field_lighting','affect_dynamic_indirect_lighting')
TAG='BreziCurvedOfficeMonitor'


def prepare(output):
    scene=json.loads((Path(output)/'geometry/scene.json').read_text())
    require(scene['activeDesign']==dict(variant='C',heatingLayout='B',livingLayout='B'),'C/B/B required')
    facets=[o for o in scene['objects'] if int(o['id'][4:]) in PANEL_IDS]
    require(len(facets)==9 and all(o['materialNames']==['real-interior-tv-screen'] and 'obrazový segment' in o['name']
        and o['triangles']==12 for o in facets),'Unexpected 40-inch monitor glazing')
    boxes=[support.bounds(o) for o in facets]
    center_x=boxes[4][1][0]
    center_y=support.center(boxes[4])[1]
    half_width=(max(b[1][1] for b in boxes)-min(b[0][1] for b in boxes))*.5
    lo,hi=boxes[4][0][2],boxes[4][1][2]
    require(46.<half_width<47. and abs(hi-lo-38.4)<.01, 'Monitor aperture changed')
    part=support.native.Part('ContinuousLCD')
    points=[]; uvs=[]; faces=[]
    # Shared vertices across the whole front let the GLB writer average exact
    # neighbouring normals. All glass-facet boundaries disappear.
    for j in range(65):
        fraction=j/64
        y=half_width*(2*fraction-1)
        x=center_x+250.-sqrt(250.**2-y*y)
        points.extend(((x,center_y+y,lo),(x,center_y+y,hi)))
        uvs.extend(((fraction,1.),(fraction,0.)))
        if j:
            right=j*2
            faces.append((right-2,right,right+1,right-1))
    part.surface(points,faces,uvs)
    folder=Path(output)/'assets/office-display'
    folder.mkdir(parents=True,exist_ok=True)
    glb=folder/'Monitor.glb'
    sibling('rural-import').write_glb(glb,{'meshes':[part.row]})
    row=dict(id=part.row['id']+'_LOD0',triangles=len(faces)*2,
             bounds=[[op(p[d] for p in points) for d in range(3)] for op in (min,max)])
    return glb,{'LCD':row}


def apply(u,actors,output,namespace):
    glb,data=prepare(output)
    folder=namespace+'/OfficeDisplay'
    mesh=support.native.import_geometry(u,folder,glb,data)['LCD']
    material=u.AssetToolsHelpers.get_asset_tools().create_asset('M_AntiGlareLCD',folder,u.Material,u.MaterialFactoryNew())
    require(material,'Could not create office monitor coating')
    graph=sibling('visual-upgrade-exterior').Writer(u,folder)
    graph.out(graph.vector(material,'dark-polarizer',(.007,.009,.012)),'BASE_COLOR')
    graph.out(graph.scalar(material,'satin-anti-glare',.41),'ROUGHNESS')
    graph.out(graph.scalar(material,'polarizer-reflection',.29),'SPECULAR')
    require(not list(u.MaterialEditingLibrary.recompile_material(material) or []),'LCD coating compile failed')
    mesh.set_material(0,material)
    mesh.set_editor_property('has_navigation_data',False)
    require(u.EditorAssetLibrary.save_loaded_asset(material,False) and u.EditorAssetLibrary.save_loaded_asset(mesh,False),
            'Could not save LCD mesh and coating')
    found={}
    for a in actors.get_all_level_actors():
        ids=set(map(int,re.findall(r'DOM_(\d{5})',a.get_actor_label()))) & set(PANEL_IDS)
        if len(ids)!=1: continue
        c=a.get_component_by_class(u.StaticMeshComponent)
        if not c or not c.is_visible() or not c.get_editor_property('render_in_main_pass'): continue
        identity=ids.pop()
        require(identity not in found and c.get_num_materials()==1,'Duplicate screen facet')
        found[identity]=(a,c)
    require(len(found)==9,'Active office glazing changed')
    report=dict(bindings=[],renderChanges=[],addedActors=[],radiusCm=250.,triangles=128,
                material=material.get_path_name(),mesh=mesh.get_path_name())
    a=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator())
    a.set_actor_label('Office display | Continuous 40-inch ultrawide')
    a.set_editor_property('tags',['BreziVisualUpgrade20261008',TAG])
    a.set_folder_path('Brezi/Interior/Private')
    c=a.get_component_by_class(u.StaticMeshComponent)
    c.set_mobility(u.ComponentMobility.STATIC)
    c.set_collision_profile_name('NoCollision')
    c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    c.set_editor_property('can_ever_affect_navigation',False)
    c.set_editor_property('generate_overlap_events',False)
    require(c.set_static_mesh(mesh),'Cannot attach active screen')
    c.set_material(0,material)
    report['addedActors'].append(a.get_path_name())
    for a,c in found.values():
        previous={f:bool(c.get_editor_property(f)) for f in FLAGS}
        for f in FLAGS: c.set_editor_property(f,False)
        report['renderChanges'].append(dict(actor=a.get_path_name(),component=c.get_path_name(),
                                       before={'renderFlags':previous},after={'renderFlags':dict.fromkeys(FLAGS,False)}))
    return report


def verify(u,actors,report):
    native={a.get_path_name():a for a in actors.get_all_level_actors()}
    c=native[report['addedActors'][0]].get_component_by_class(u.StaticMeshComponent)
    require(c.get_material(0).get_path_name()==report['material'] and c.get_editor_property('static_mesh').get_num_triangles(0)==128
            and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and not c.get_editor_property('can_ever_affect_navigation'),
            'Office display failed saved readback')
    require(len(report['renderChanges'])==9 and all(not native[r['actor']].get_component_by_class(
            u.StaticMeshComponent).get_editor_property('render_in_main_pass') for r in report['renderChanges']),
            'An old glazed strip is still visible')
    return dict(glassBefore=9,glassAfter=1,radiusCm=250.,heightCm=38.4,finish='non-emissive matte dielectric')
