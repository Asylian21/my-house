"""R23. Keep the vertical K1 as default and add a local masonry comparison."""
from copy import deepcopy
from datetime import datetime, timezone
import json
from math import isfinite
import os
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_core as core
import dom_fittings as fittings

tools = fittings.sibling('dom-rooms-import')
visual, require, base = tools.visual, tools.require, tools.base
NAMESPACE = visual.NAMESPACE + '/Dom2/Chimney'
R22_MAP = '1fb3c51d9a612b99e02c32baef4fc3f63fef633032e78e1b27545314dc6982fb'
VERTICAL = {'DOM_00570','DOM_00571','PH_DOM_01821','DOM_01822','DOM_01823','DOM_01824'}
STOVE = {'DOM_%05d' % i for i in range(553,570)} | {'VU_Clipped_NATIVE_02529'} | {
    'FXR9_RFIRE_'+k for k in ('SHELL','CHAMBER','LOGS','FLAMES','EMBERS')}
PARTS = {'Chase','Elbow','Trim','Stack','Apron','Crown','Vent','Frame','Seat','Leaf','Latch'}
MATERIALS = {
    'plaster':'M_plaster_7b4d86c8d8', 'iron':'M_coated_metal_b9bc2649a3cfd2bc',
    'black':'M_metal_0d7305a000', 'graphite':'M_powder_coated_metal_373fee497aacb3b6',
    'zinc':'M_Glasshouse_ZincHardware', 'steel':'M_Steel',
}
SOURCES = ['lib/kylie-xtra.ts','lib/kylie-geometry.ts','lib/twin-render-frame.ts',
           'lib/kylie-masonry.ts','scripts/unreal/dom-chimney-export.mjs']


def hearth(u):
    # The greenhouse's double-sided pane samples screen reflections and
    # requires a second UV set. The horizontal 8 mm hearth has neither need.
    name = 'M_K1_ClearHearth'
    m = u.AssetToolsHelpers.get_asset_tools().create_asset(name,NAMESPACE,u.Material,u.MaterialFactoryNew())
    require(m, 'Cannot create neutral hearth finish')
    m.set_editor_property('blend_mode',u.BlendMode.BLEND_TRANSLUCENT)
    m.set_editor_property('shading_model',u.MaterialShadingModel.MSM_UNLIT)
    m.set_editor_property('two_sided',False)
    m.set_editor_property('refraction_method',u.RefractionMode.RM_NONE)
    m.set_editor_property('screen_space_reflections',False)
    lib = u.MaterialEditingLibrary
    opacity = lib.create_material_expression(m,u.MaterialExpressionConstant,-320,60)
    opacity.set_editor_property('r',.025)
    require(lib.connect_material_property(opacity,'',u.MaterialProperty.MP_OPACITY),'Hearth transmission')
    lib.recompile_material(m)
    require(u.EditorAssetLibrary.save_loaded_asset(m,False),'Cannot save hearth finish')
    return m


def build(u, actors, expected, out, sources):
    export = json.loads((out/'chimney.json').read_bytes())
    require(export['schemaVersion']==1 and export['sourceHashes']==sources
            and export['product']['system']=='PLEWA M.KE 16', 'Stale stove model')
    parts = export['meshes']
    require(set(parts)==PARTS, 'Incomplete model')
    assets = out/'assets/chimney'
    assets.mkdir(parents=True,exist_ok=False)
    glb = assets/'Chimney.glb'
    meta = {}
    refs = {path.split('.')[-1]:path for row in expected.values() for c in row['components']
            for path in c.get('materials',[]) if path and path.split('.')[-1] in MATERIALS.values()}
    for key,part in parts.items():
        name = 'Chimney'+key
        part['id'] = name
        points,indices = part['verticesCm'],part['indices']
        require(len(points)==len(part['uvs'])>0 and len(indices)>0 and len(indices)%3==0
                and all(len(p)==3 and all(map(isfinite,p)) for p in points)
                and all(0<=i<len(points) for i in indices),'Invalid geometry '+key)
        bounds = [[op(p[i] for p in points) for i in range(3)] for op in (min,max)]
        meta[key] = dict(id=name+'_LOD0',triangles=len(indices)//3,bounds=bounds,
                         material=refs[MATERIALS[part['finish']]],actors=[])
    fittings.sibling('rural-import').write_glb(glb,dict(meshes=list(parts.values())))
    meshes = base.hardware.geometry.import_geometry(u,NAMESPACE,glb,meta)
    require(meshes.keys()==parts.keys(), 'Incomplete imported kit')
    materials = {}
    for key,mesh in meshes.items():
        materials[key] = u.EditorAssetLibrary.load_asset(meta[key]['material'])
        require(materials[key], 'Missing material '+key)
        mesh.modify()
        mesh.set_material(0,materials[key])
        mesh.set_editor_property('has_navigation_data',False)
        if key in ('Chase','Leaf','Latch'):
            body=mesh.get_editor_property('body_setup')
            body.set_editor_property('never_needs_cooked_collision_data',False)
            body.set_editor_property('collision_trace_flag',u.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save '+key)
        meta[key]['mesh']=mesh.get_path_name()
    scene={a.get_path_name():a for a in actors.get_all_level_actors()}
    seen=set()
    for path,row in expected.items():
        label=row['label'].split(' · ')[0]
        if label not in VERTICAL|STOVE:
            continue
        require(label not in seen and not row['hidden'],'Unexpected original '+label)
        seen.add(label)
        actor=scene[path]
        actor.modify()
        tag='BreziK1=Vertical' if label in VERTICAL else 'BreziK1=Stove'
        row['tags']=sorted([*row['tags'],tag])
        actor.set_editor_property('tags',row['tags'])
        if label=='DOM_00562':
            c,=row['components']
            require(c['materials'][0].endswith('.M_Glasshouse_FloatGlass'),'Expected old hearth finish')
            component=actor.get_component_by_class(u.StaticMeshComponent)
            component.modify()
            finish=hearth(u)
            component.set_material(0,finish)
            c['materials']=[finish.get_path_name()]
    require(seen==VERTICAL|STOVE, 'Incomplete straight K1 or stove assembly')

    for key,mesh in meshes.items():
        door=key in ('Leaf','Latch')
        role='Leaf' if door else 'Stack'
        actor=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator())
        actor.set_actor_label('Dom / Krb / '+parts[key]['label'])
        actor.set_folder_path('Brezi/Interior/Kylie/Chimney')
        actor.set_editor_property('tags',['BreziVisualUpgrade20261008','BreziK1='+role,'K1Part='+key])
        c=actor.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.MOVABLE if door else u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        c.set_editor_property('cast_hidden_shadow',False)
        require(c.set_static_mesh(mesh), 'Cannot bind '+key)
        c.set_material(0,materials[key])
        actor.set_actor_hidden_in_game(True)
        meta[key]['actors'].append(actor.get_path_name())
    return meta


def metadata(out, content):
    final=out/'final-geometry'
    final.mkdir(exist_ok=False)
    for name in ('scene.json','hidden-collision.json','walking.json'):
        shutil.copyfile(out/'geometry'/name,final/name)
    path=content/core.VIEWS
    doc=json.loads(path.read_bytes())
    views=json.loads((HERE/'dom-chimney-views.json').read_bytes())
    require(len(doc['views'])==58 and not {v['id'] for v in doc['views']} & {v['id'] for v in views},
            'Duplicate chimney view')
    doc['views'].extend(views)
    visual.save(path,doc)
    return dict(views=[v['id'] for v in views])


def revise(u, actors, levels, out, content, baseline, original):
    files=[Path(__file__).name,'dom-chimney-views.json','dom-rooms-import.py','dom-core-import.py',
           'dom_core.py','dom_fittings.py','visual-upgrade-import.py','performance-optimize.py',
           'interior-textiles-utility.py','garden-greenhouse-beds.py','rural-import.py']
    pins={k:visual.sha(HERE/k) for k in files}
    sources={k:visual.sha(visual.ROOT/k) for k in SOURCES}
    previous=fittings.verify(u)
    expected=deepcopy(original)
    kit=build(u,actors,expected,out,sources)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE,only_if_is_dirty=True,recursive=True),'Cannot save stove')
    live=visual.witness(u,actors)
    added=sorted(m['actors'][0] for m in kit.values())
    visual.verify_witness(expected,live,[dict(addedActors=added)])
    require(levels.save_current_level(),'Cannot save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),'Cannot reload Dom')
    after = visual.witness(u,actors)
    if live!=after:
        visual.save(out/'dom2-reload-diff.json',{p:[live.get(p),after.get(p)]
                    for p in live.keys()|after.keys() if live.get(p)!=after.get(p)})
    visual.verify_witness(live,after,[])
    visual.save(out/'dom2-reloaded-witness.json',after)
    measured = tools.measure(u,actors)
    visual.save(out/'chimney-after.json',measured)
    changes = metadata(out,content)
    bindings = fittings.verify(u)
    require(bindings==previous and bindings['verifiedActors']==537,'Changed fitting inventory')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changed = sorted([visual.MAP_FILE,core.VIEWS,*assets])
    require(len(assets)==len(kit)+2 and all(p.startswith(NAMESPACE.removeprefix('/Game/')+'/') for p in assets)
            and not baseline.keys()-final.keys() and sorted(f for f,h in final.items() if baseline.get(f)!=h)==changed,
            'Unexpected authoring change')
    require(all(visual.sha(HERE/k)==h for k,h in pins.items())
            and all(visual.sha(visual.ROOT/k)==v for k,v in sources.items()),'Inputs changed while editing')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),verifiedReloadedActors=len(after),
        addedActors=added,removedActors=[],changedActors=sorted(k for k in original if original[k]!=expected[k]),
        bindings=bindings,productHashes=sources,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json','dom2-reloaded-witness.json',
                   'chimney-before.json','chimney-after.json','assets/chimney/Chimney.glb','chimney.json')},
        passes=[dict(kind='chimney',geometry=kit,metadata=changes)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


def main():
    import unreal as u
    out = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = out/'Project/BreziTwin'
    content = project/'Content'
    clone = json.loads((out/'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve()==project
            and clone['project']==str(project) and Path(clone['sourceProject'])!=project
            and clone['activeDesign']=='C/B/B' and clone['streetAndRightSetbackMm']==3000,
            'Expected an isolated C/B/B project')
    baseline = clone['sourceHashes']['Content']
    prefix = NAMESPACE.removeprefix('/Game/')+'/'
    require(baseline[visual.MAP_FILE]==R22_MAP and visual.inventory(content)==baseline
            and not (out/'visual-package.json').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R22 donor')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP),'Could not load Dom')
    original = visual.witness(u,actors)
    require(len(original)==6832,'Incomplete R22 scene')
    visual.audit(u,actors,out,original)
    before = tools.measure(u,actors)
    visual.save(out/'chimney-before.json',before)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY')!='1':
        revise(u,actors,levels,out,content,baseline,original)


if __name__ == '__main__':
    main()
