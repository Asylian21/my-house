"""Install the reading nook in an isolated R27 copy. Preserve the roof, O11 and both K1 options."""
from copy import deepcopy
from datetime import datetime, timezone
import json
from math import dist, isfinite
import os
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_fittings as fittings
import dom_side_approach as side
import dom_nook_donor as donor

tools = donor.tools
visual, require = tools.visual, tools.require
FOLDER = visual.NAMESPACE + '/Dom2/Nook'
MAP = '8147c01077cac2839af29eb352d37bb7d8993f48a735e9e5d0834e29274de662'
DONOR = '38e07d9bece65925c86cdb1fb4094e3c4dd14c5494950877a66a9879dd2d87cb'
VIEWS = 'Data/viewpoints.json'
MATERIALS = dict(oak='M_MAT_0088', plaster='M_plaster_7b4d86c8d8', pigment='M_Fittings',
                 stone='M_Dom2_honed_stone_5a3a116016b8', metal='M_metal_ac0e02fd2a')
TAG = 'BreziVisualUpgrade20261008'


def diffuser(u):
    writer = fittings.sibling('visual-upgrade-exterior').Writer(u, FOLDER)
    mat = u.AssetToolsHelpers.get_asset_tools().create_asset(
        'M_NookLight', FOLDER, u.Material, u.MaterialFactoryNew())
    require(mat, 'Cannot create LED diffuser')
    mat.set_editor_property('shading_model', u.MaterialShadingModel.MSM_UNLIT)
    writer.out(writer.vector(mat, 'warm-diffuser', (6., 3.64, 1.89)), 'EMISSIVE_COLOR')
    errors = list(u.MaterialEditingLibrary.recompile_material(mat) or [])
    require(not errors and u.EditorAssetLibrary.save_loaded_asset(mat,False), 'LED material '+str(errors))
    return mat


def lights(u, actors):
    # Local, short throw lights. Do not alter exposure, skylight or any existing fixture.
    result = []
    strips = [((919.05, -787.8, z-3.6), -76., 57.5, 43., 32.)
              for z in (82.4, 119.8, 157.2, 194.6, 232., 275.)]
    strips.append(((963.65, -778.6, 276.3), 54., 509., 65., 185.))
    for index, (pos, pitch, width, radius, lumens) in enumerate(strips, 1):
        actor = actors.spawn_actor_from_class(u.RectLight, u.Vector(*pos), u.Rotator(pitch=pitch,yaw=-90,roll=0))
        actor.set_actor_label('Dom / Čítanie+ / Svetlo '+str(index))
        actor.set_folder_path('Brezi/Interior/Nook')
        actor.set_editor_property('tags',[TAG, 'NookLight='+str(index)])
        light = actor.get_component_by_class(u.RectLightComponent)
        light.set_mobility(u.ComponentMobility.MOVABLE)
        light.set_editor_property('intensity_units', u.LightUnits.LUMENS)
        light.set_intensity(lumens)
        light.set_source_width(width)
        light.set_source_height(1.2)
        light.set_attenuation_radius(radius)
        for key, value in dict(use_temperature=True, temperature=2800., cast_shadows=False,
                               volumetric_scattering_intensity=0.).items():
            light.set_editor_property(key, value)
        result.append(actor.get_path_name())
    return result


def author(u, actors, expected, model):
    objects = {a.get_path_name():a for a in actors.get_all_level_actors()}
    shell, = [objects[k].get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
              for k,v in expected.items() if v['label'].startswith('DOM_00199 · ')]
    materials = {p.split('.')[-1]:p for row in expected.values() for part in row['components']
                 for p in part.get('materials',[]) if p and p.split('.')[-1] in MATERIALS.values()}
    meta = {}
    led = diffuser(u)
    for key, data in model['meshes'].items():
        vertices, uv, indices = data['verticesCm'], data['uvs'], data['indices']
        require(len(vertices) == len(uv) == len(data['colors']) > 0 and len(indices)%3 == 0 and len(indices)>0
                and all(len(p)==3 and all(map(isfinite,p)) for p in vertices)
                and all(0<=i<len(vertices) for i in indices) and data['collision']==(key=='Bench'), 'Invalid geometry '+key)
        batch = fittings.geo.Batch(collision=data['collision'])
        batch.vertices, batch.uv, batch.colors = vertices, uv, data['colors']
        batch.tris = [tuple(indices[i:i+3]) for i in range(0,len(indices),3)]
        mat = led if key=='LED' else u.EditorAssetLibrary.load_asset(materials[MATERIALS[data['finish']]])
        require(mat,'Missing surface '+key)
        mesh = fittings.create_mesh(u,FOLDER,shell,key,batch,mat)
        actor = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator())
        actor.set_actor_label('Dom / Čítanie+ / '+data['label'])
        actor.set_folder_path('Brezi/Interior/Nook')
        actor.set_editor_property('tags',[TAG,'NookPart='+key])
        c = actor.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        require(c.set_static_mesh(mesh),'Binding failed '+key)
        c.set_material(0,mat)
        if batch.collision:
            c.set_collision_profile_name('Custom')
            c.set_collision_enabled(u.CollisionEnabled.QUERY_ONLY)
            c.set_collision_object_type(u.CollisionChannel.ECC_WORLD_STATIC)
            c.set_collision_response_to_all_channels(u.CollisionResponseType.ECR_IGNORE)
            c.set_collision_response_to_channel(u.CollisionChannel.ECC_PAWN,u.CollisionResponseType.ECR_BLOCK)
        else:
            c.set_collision_profile_name('NoCollision')
            c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        if key in ('Objects','LED','Slats','Joint','Sill'):
            c.set_editor_property('affect_distance_field_lighting',False)
        meta[key]=dict(actor=actor.get_path_name(),mesh=mesh.get_path_name(),material=mat.get_path_name(),
                       triangles=len(batch.tris),bounds=[[op(v[i] for v in vertices) for i in range(3)] for op in (min,max)])
    return meta


def revise(u, actors, levels, out, baseline, original):
    content=out/'Project/BreziTwin/Content'
    pins = {k:visual.sha(HERE/k) for k in [Path(__file__).name,'dom-nook-views.json','dom_nook_donor.py',
            'dom-rooms-import.py','dom_side_approach.py','dom_fittings.py','dom_fittings_geometry.py','dom_core.py',
            'dom_exterior.py','visual-upgrade-exterior.py','visual-upgrade-import.py','performance-optimize.py']}
    model=json.loads((out/'nook.json').read_bytes())
    require(model['schemaVersion']==1 and model['concept']=='citanie-lamely'
            and all(visual.sha(visual.ROOT/k)==h for k,h in model['sources'].items()),'Outdated nook')
    expected=deepcopy(original)
    edits=donor.adjust(u,actors,expected,content)
    geometry=author(u,actors,expected,model)
    illumination=lights(u,actors)
    added=[part['actor'] for part in geometry.values()]+illumination
    revision=dict(kind='nook',geometry=geometry,addedActors=added,lightActors=illumination,**edits)
    require(u.EditorAssetLibrary.save_directory(FOLDER,only_if_is_dirty=True,recursive=True),'Cannot save nook')
    live=visual.witness(u,actors)
    bench=geometry['Bench']['actor']
    collider,=live[bench]['components']
    require(collider['visible'] and not collider['navigation'] and 'QUERY_ONLY' in collider['collision']
            and 'ECR_BLOCK' in collider['pawnResponse'], 'Incorrect bench collision')
    for path in illumination:
        require(live[path]['class']=='/Script/Engine.RectLight' and TAG in live[path]['tags'], 'Missing light')
    # Treat only the separately checked walker collision and fixtures as exceptions.
    excepted = {bench, *illumination}
    visual.verify_witness(expected, {p:r for p,r in live.items() if p not in excepted},
                          [dict(addedActors=[p for p in added if p not in excepted])])
    require(levels.save_current_level(),'Cannot save map')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),'Cannot reload')
    after=visual.witness(u,actors)
    visual.verify_witness(live,after,[])
    visual.save(out/'dom2-reloaded-witness.json',after)
    scene={a.get_path_name():a for a in actors.get_all_level_actors()}
    for key, spec in geometry.items():
        c=scene[spec['actor']].get_component_by_class(u.StaticMeshComponent)
        mesh=c.get_editor_property('static_mesh')
        dynamic,points=side._mesh(u,mesh)
        require(mesh.get_path_name()==spec['mesh'] and c.get_material(0).get_path_name()==spec['material']
                and dynamic.get_triangle_count()==spec['triangles'] and mesh.get_num_triangles(0)==spec['triangles']
                and all(dist([op(p[i] for p in points) for i in range(3)],limit)<.01
                        for op,limit in zip((min,max),spec['bounds'])), 'Saved mesh differs '+key)
    final_inputs=out/'final-geometry'
    final_inputs.mkdir(exist_ok=False)
    for name in ('scene.json','hidden-collision.json','walking.json'):
        source=content/'Data'/name if name=='walking.json' else out/'geometry'/name
        shutil.copyfile(source,final_inputs/name)
    cameras=json.loads((content/VIEWS).read_bytes())
    extra=json.loads((HERE/'dom-nook-views.json').read_bytes())
    require(len(cameras['views'])==78 and not {v['id'] for v in extra}&{v['id'] for v in cameras['views']},
            'Unexpected viewpoints')
    cameras['views'].extend(extra)
    visual.save(content/VIEWS,cameras)
    bindings=fittings.verify(u)
    require(bindings['verifiedActors']==edits['verifiedActors']==531, 'Changed home interaction')
    final=visual.inventory(content)
    folder=FOLDER.removeprefix('/Game/')+'/'
    changed=sorted([visual.MAP_FILE,VIEWS,folder+'M_NookLight.uasset',*edits['changedData']]
                   +[folder+'SM_'+k+'.uasset' for k in geometry])
    require(not baseline.keys()-final.keys() and sorted(k for k,v in final.items() if baseline.get(k)!=v)==changed,
            'Unexpected authoring change')
    visual.save(out/'visual-import-report.json',dict(schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),verifiedReloadedActors=len(after),
        addedActors=added,removedActors=[],changedActors=edits['hidden']+edits['moved'],bindings=bindings,productHashes=model['sources'],
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json','dom2-reloaded-witness.json','nook.json')},
        passes=[revision],generatedAt=datetime.now(timezone.utc).isoformat()))


def main():
    import unreal as u
    out=Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project=out/'Project/BreziTwin'
    clone=json.loads((out/'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve()==project
            and clone['project']==str(project) and Path(clone['sourceProject'])!=project
            and clone['activeDesign']=='C/B/B' and clone['streetAndRightSetbackMm']==3000
            and clone['packageReceiptSha256']==DONOR,'Expected isolated R27')
    baseline=clone['sourceHashes']['Content']
    require(visual.inventory(project/'Content')==baseline and baseline[visual.MAP_FILE]==MAP
            and not (out/'visual-package.json').exists(),'Expected clean R27 content')
    actors=u.get_editor_subsystem(u.EditorActorSubsystem)
    levels=u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP),'Cannot load Dom')
    original=visual.witness(u,actors)
    require(len(original)==6867,'Incomplete donor')
    visual.audit(u,actors,out,original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY')!='1':
        revise(u,actors,levels,out,baseline,original)


if __name__=='__main__':
    main()
