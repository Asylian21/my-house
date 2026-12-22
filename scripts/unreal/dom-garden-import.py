"""Author R33 in an isolated R32 editor project and verify a fresh map reload."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import sys
import wave

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_fittings as fittings
import dom_garden as garden

visual = fittings.sibling('visual-upgrade-import')
require = visual.require
MAP = 'f553a51b9cee39160ca6e9c53a880c3bdf8ee990309f3e161a3895e3d5146c38'
DONOR = '93954498ba1d5fa4d87d20e7171b4491130fda4fb2f319fc7692f397f1513049'
AUDIO = visual.NAMESPACE + '/Dom2/Atmosphere'
NAME = 'S_DomGarden'
FOLDER = garden.FOLDER
FILES = ('dom-garden-import.py','dom_garden.py','dom-ambient.mjs','dom_exterior_materials.py',
         'dom-joinery-import.py','dom_side_approach.py','dom_fittings.py','dom_fittings_geometry.py',
         'visual-upgrade-import.py','visual-upgrade-exterior.py','visual-upgrade-interior.py',
         'photoreal-interior.py','photoreal-exterior.py','performance-optimize.py')


def import_score(u, out):
    path = out / (NAME+'.wav')
    with wave.open(str(path),'rb') as wave_file:
        require(wave_file.getparams()[:4] == (2,2,32000,5120000), 'Unexpected music format')
    task = u.AssetImportTask()
    for key, value in dict(filename=str(path), destination_path=AUDIO, destination_name=NAME,
                           automated=True, save=False, replace_existing=False).items():
        task.set_editor_property(key, value)
    u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    score = u.EditorAssetLibrary.load_asset(AUDIO+'/'+NAME)
    require(isinstance(score, u.SoundWave), 'Expected original stereo score')
    score.set_editor_property('looping', True)
    require(u.EditorAssetLibrary.save_loaded_asset(score, False), 'Cannot save ambient sound')
    return dict(path=score.get_path_name(), wavSha256=visual.sha(path), seconds=160, rate=32000, channels=2)


def install(u, actors, original):
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    shell, = [scene[p].get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
              for p, r in original.items() if r['label'].startswith('DOM_00199 · ')]
    materials, bindings = {}, []
    for path, row in original.items():
        components = {c.get_path_name(): c for c in scene[path].get_components_by_class(u.StaticMeshComponent)}
        for part in row['components']:
            for slot, old in enumerate(part.get('materials', [])):
                name = (old or '').split('.')[-1]
                if name not in garden.FINISHES:
                    continue
                component = components[part['path']]
                source = component.get_material(slot)
                require(source and source.get_path_name()==old, 'Unexpected donor '+name)
                if name not in materials:
                    materials[name] = garden.recoat(u, source)
                scene[path].modify()
                component.modify()
                component.set_material(slot, materials[name])
                bindings.append(dict(actor=path,component=part['path'],slot=slot,before=old,
                                     after=materials[name].get_path_name()))
    require(set(materials)==set(garden.FINISHES), 'Incomplete surface set')
    materials['M_Graphite'] = u.EditorAssetLibrary.load_asset(visual.NAMESPACE+'/Dom2/Exterior/Details/M_Graphite')
    geometry = {}
    added = []
    for key, batch in {**garden.edging(), 'SplitLogs': garden.split_logs()}.items():
        material = materials[batch.material]
        mesh = fittings.create_mesh(u, FOLDER, shell, key, batch, material)
        if key == 'SplitLogs':
            actor, = [scene[p] for p, r in original.items() if r['label'] == 'FXR9_RFIRE_LOGS']
            component = actor.get_component_by_class(u.StaticMeshComponent)
            require(component.get_editor_property('static_mesh').get_name() == 'KylieLogs_LOD0'
                    and component.set_static_mesh(mesh), 'Cannot replace the uncollidable log pile')
            component.set_material(0,material)
        else:
            actor = fittings.spawn(u, actors, key, batch, mesh, material)
            actor.set_folder_path('Brezi/Exterior/Terrace')
            actor.set_editor_property('tags',['BreziVisualUpgrade20261008','GardenPart='+key])
            added.append(actor.get_path_name())
        geometry[key] = dict(actor=actor.get_path_name(),mesh=mesh.get_path_name(),material=material.get_path_name(),
                             triangles=len(batch.tris),
                             bounds=[[fn(p[i] for p in batch.vertices) for i in range(3)] for fn in (min,max)])
    return dict(kind='garden',bindings=bindings,geometry=geometry,addedActors=added)


def revise(u, actors, levels, out, baseline, original):
    content = out/'Project/BreziTwin/Content'
    pins = {k: visual.sha(HERE/k) for k in FILES}
    score = import_score(u,out)
    result = install(u,actors,original)
    result['score'] = score
    require(u.EditorAssetLibrary.save_directory(FOLDER, only_if_is_dirty=True, recursive=True), 'Cannot save garden')
    live = visual.witness(u,actors)
    expected = visual.expected_witness(original,[result])
    logs = result['geometry']['SplitLogs']
    expected[logs['actor']]['components'][0]['mesh'] = logs['mesh']
    visual.verify_witness(expected,live,[result])
    require(levels.save_current_level(), 'Cannot save map')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP), 'Cannot reload map')
    after = visual.witness(u, actors)
    visual.verify_witness(live,after,[])
    visual.save(out/'dom2-reloaded-witness.json',after)
    fittings.sibling('dom-joinery-import').verify_meshes(u, actors, result['geometry'])
    saved = u.EditorAssetLibrary.load_asset(score['path'])
    require(isinstance(saved,u.SoundWave) and saved.get_editor_property('looping'), 'Expected looping score')
    bindings = fittings.verify(u)
    require(bindings['verifiedActors'] == 543 and bindings['verifiedSwitches'] == 15, 'Unexpected bindings')
    final_inputs = out/'final-geometry'
    final_inputs.mkdir(exist_ok=False)
    for name in ('scene.json','hidden-collision.json','walking.json'):
        source = out/'geometry'/name if name=='scene.json' else content/'Data'/name
        shutil.copyfile(source,final_inputs/name)
    final = visual.inventory(content)
    folder = FOLDER.removeprefix('/Game/') + '/'
    assets = {folder+name+'.uasset' for name in garden.FINISHES}
    assets.update(folder+'SM_'+key+'.uasset' for key in result['geometry'])
    assets.add(AUDIO.removeprefix('/Game/')+'/'+NAME+'.uasset')
    changed = sorted(assets | {visual.MAP_FILE})
    actual = sorted(k for k,v in final.items() if baseline.get(k) != v)
    require(not baseline.keys()-final.keys() and actual == changed,
            'Unexpected authoring change '+str(set(actual)^set(changed)))
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1, activeDesign='C/B/B', streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated', nativeProcessId=os.getpid(), savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True, pipelineFiles=pins,
        baselineContentHashes=baseline, finalContentHashes=final, changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE], verifiedOriginalActors=len(original), verifiedReloadedActors=len(after),
        addedActors=result['addedActors'], removedActors=[], changedActors=sorted({b['actor'] for b in result['bindings']}),
        bindings=bindings, witnesses={n:visual.sha(out/n) for n in ('visual-baseline-witness.json','dom2-reloaded-witness.json')},
        passes=[result], generatedAt=datetime.now(timezone.utc).isoformat()))


def main():
    import unreal as u
    out = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = out/'Project/BreziTwin'
    clone = json.loads((out/'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project
            and clone['project'] == str(project) and Path(clone['sourceProject']) != project
            and clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000
            and clone['packageReceiptSha256'] == DONOR, 'Expected isolated R32')
    baseline = clone['sourceHashes']['Content']
    require(visual.inventory(project/'Content') == baseline and baseline[visual.MAP_FILE] == MAP
            and not (out/'visual-package.json').exists() and not (out/'final-geometry').exists(),
            'Expected clean R32 content')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Cannot open Dom')
    original = visual.witness(u,actors)
    require(len(original)==6935,'Incomplete donor')
    visual.audit(u,actors,out,original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') != '1':
        revise(u,actors,levels,out,baseline,original)


if __name__ == '__main__':
    main()
