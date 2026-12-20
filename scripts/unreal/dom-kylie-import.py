"""R22. Fit the shared Kylie Xtra geometry on the existing vertical chimney."""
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
import dom_core as core
import dom_fittings as fittings

tools = fittings.sibling('dom-rooms-import')
visual, require, base = tools.visual, tools.require, tools.base
NAMESPACE = visual.NAMESPACE + '/Dom2/Kylie'
R21_MAP = '9585aa0e2a751ef1ac89cd4e41d37fe90e663ec900de94d2ef75b26cb47f82c2'


# Keep the original actor tags and their live interaction bindings. The R9
# shell has a second, visible component after the old coplanar repair.
ACTORS = {
    **{'DOM_%05d' % i:key for i,key in enumerate((
        'Guard','Plinth','Lid','Rim','Glass','Upper','Lower','Reveal','Stiles','Hearth',
        'Dial','Handle','Hinges','Grate','Latch','Slots','Lever','Throat','Collar'),553)},
    **{'FXR9_RFIRE_'+k.upper():k for k in ('Shell','Chamber','Logs','Flames','Embers')},
    'VU_Clipped_NATIVE_02529':'Shell',
}
MATERIALS = {
    'invisible':'M_FireR9_Invisible', 'iron':'M_GraphiteCastAndCoat',
    'oak':'M_Dom2_oak_8d23772668f6959e', 'glass':'M_Glasshouse_FloatGlass',
    'dark':'M_metal_0d7305a000', 'cast':'M_coated_metal_b9bc2649a3cfd2bc',
    'edge':'M_coated_metal_b9bc2649a3cfd2bc', 'clear':'M_Glasshouse_FloatGlass',
    'chamber':'M_FireR9_Chamber', 'coal':'M_FireR9_Embers',
    'flame':'M_FireR9_Flames', 'char':'M_FireR9_Logs',
}
SOURCES = ['lib/kylie-xtra.ts','lib/kylie-geometry.ts','lib/twin-render-frame.ts',
           'scripts/unreal/dom-kylie-export.mjs']


def build(u, actors, expected, out, sources):
    export = json.loads((out/'kylie.json').read_bytes())
    require(export['schemaVersion']==1 and export['sourceHashes']==sources
            and export['product']['article']=='077101', 'Stale stove model')
    parts = export['meshes']
    require(set(parts)==set(ACTORS.values()), 'Incomplete model')
    assets = out/'assets/kylie'
    assets.mkdir(parents=True,exist_ok=False)
    glb = assets/'Kylie.glb'
    meta = {}
    refs = {path.split('.')[-1]:path for row in expected.values() for c in row['components']
            for path in c.get('materials',[]) if path and path.split('.')[-1] in MATERIALS.values()}
    for key,part in parts.items():
        name = 'Kylie'+key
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
        if key=='Guard':
            body=mesh.get_editor_property('body_setup')
            body.set_editor_property('never_needs_cooked_collision_data',False)
            body.set_editor_property('collision_trace_flag',u.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save '+key)
        meta[key]['mesh']=mesh.get_path_name()
    scene={a.get_path_name():a for a in actors.get_all_level_actors()}
    seen=set()
    for path,row in expected.items():
        label=row['label'].split(' · ')[0]
        if label not in ACTORS:
            continue
        require(label not in seen and row['transform'][0]==[0,0,0], 'Unexpected original '+label)
        seen.add(label)
        key=ACTORS[label]
        actor=scene[path]
        component=actor.get_component_by_class(u.StaticMeshComponent)
        actor.modify()
        component.modify()
        if label.startswith('DOM_'):
            row['label']=label+' · Kylie Xtra · '+parts[key]['label']
            actor.set_actor_label(row['label'])
        c,=row['components']
        require(component.set_static_mesh(meshes[key]), 'Cannot install '+key)
        component.set_material(0,materials[key])
        c['mesh']=meta[key]['mesh']
        c['materials']=[meta[key]['material']]
        if label in {'DOM_00556','DOM_00562','DOM_00563','DOM_00564','DOM_00565','DOM_00566'}:
            # Previously invisible fire proxies are now parts of the frame,
            # hardware and protective glass. The pawn guard stays invisible.
            for flag in c['renderFlags']:
                value=key!='Hearth' or flag=='render_in_main_pass'
                component.set_editor_property(flag,value)
                c['renderFlags'][flag]=value
        meta[key]['actors'].append(path)
    require(seen==ACTORS.keys(), 'Incomplete original stove')
    return meta


def metadata(out, content, before, measured, kit):
    final=out/'final-geometry'
    final.mkdir(exist_ok=False)
    for name in ('scene.json','hidden-collision.json'):
        shutil.copyfile(out/'geometry'/name,final/name)
    path=content/core.FILE
    require(path.read_bytes()==(out/'geometry'/path.name).read_bytes(),'Stale walking data')
    doc=json.loads(path.read_bytes())
    blocker,=[r for r in doc['staticBlockers'] if r['objectId']=='DOM_00553']
    guard,=kit['Guard']['actors']
    require(all(dist(blocker['nativeBoundsCm'][k],before[guard][k])<.01 for k in ('min','max')),
            'Stale stove bounds')
    blocker['nativeBoundsCm']=measured[guard]
    blocker['name']='Austroflamm Kylie Xtra 2.0'
    visual.save(path,doc)
    shutil.copyfile(path, final/path.name)
    path=content/core.VIEWS
    doc=json.loads(path.read_bytes())
    views=json.loads((HERE/'dom-kylie-views.json').read_bytes())
    require(len(doc['views'])==56 and not {v['id'] for v in doc['views']} & {v['id'] for v in views},
            'Duplicate stove view')
    doc['views'].extend(views)
    visual.save(path,doc)
    return dict(blocker=blocker['objectId'],views=[v['id'] for v in views])


def revise(u, actors, levels, out, content, baseline, original, before):
    files=[Path(__file__).name,'dom-kylie-views.json','dom-rooms-import.py','dom-core-import.py',
           'dom_core.py','dom_fittings.py','visual-upgrade-import.py','performance-optimize.py',
           'interior-textiles-utility.py','garden-greenhouse-beds.py','rural-import.py']
    pins={k:visual.sha(HERE/k) for k in files}
    sources={k:visual.sha(visual.ROOT/k) for k in SOURCES}
    previous=fittings.verify(u)
    expected=deepcopy(original)
    kit=build(u,actors,expected,out,sources)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE,only_if_is_dirty=True,recursive=True),'Cannot save stove')
    live=visual.witness(u,actors)
    if live!=expected:
        visual.save(out/'dom2-reload-diff.json',{p:[expected.get(p),live.get(p)]
                    for p in expected.keys()|live.keys() if expected.get(p)!=live.get(p)})
    visual.verify_witness(expected,live,[])
    require(levels.save_current_level(),'Cannot save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),'Cannot reload Dom')
    after = visual.witness(u,actors)
    if expected!=after:
        visual.save(out/'dom2-reload-diff.json',{p:[expected.get(p),after.get(p)]
                    for p in expected.keys()|after.keys() if expected.get(p)!=after.get(p)})
    visual.verify_witness(expected,after,[])
    visual.save(out/'dom2-reloaded-witness.json',after)
    measured = tools.measure(u,actors)
    visual.save(out/'kylie-after.json',measured)
    changes = metadata(out,content,before,measured,kit)
    bindings = fittings.verify(u)
    require(bindings==previous and bindings['verifiedActors']==537,'Changed fitting inventory')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changed = sorted([visual.MAP_FILE,core.VIEWS,core.FILE,*assets])
    require(len(assets)==len(kit)+1 and all(p.startswith(NAMESPACE.removeprefix('/Game/')+'/') for p in assets)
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
        addedActors=[],removedActors=[],changedActors=sorted(k for k in original if original[k]!=expected[k]),
        bindings=bindings,productHashes=sources,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json','dom2-reloaded-witness.json',
                   'kylie-before.json','kylie-after.json','assets/kylie/Kylie.glb','kylie.json')},
        passes=[dict(kind='kylie',geometry=kit,metadata=changes)],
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
    require(baseline[visual.MAP_FILE]==R21_MAP and visual.inventory(content)==baseline
            and not (out/'visual-package.json').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R21 donor')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP),'Could not load Dom')
    original = visual.witness(u,actors)
    require(len(original)==6832,'Incomplete R21 scene')
    visual.audit(u,actors,out,original)
    before = tools.measure(u,actors)
    visual.save(out/'kylie-before.json',before)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY')!='1':
        revise(u,actors,levels,out,content,baseline,original,before)


if __name__ == '__main__':
    main()
