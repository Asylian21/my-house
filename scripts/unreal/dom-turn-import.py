"""Apply the approved R21 utility layout to an isolated copy of the R20 editable map."""
from collections import Counter
from copy import deepcopy
from datetime import datetime, timezone
import json
from math import dist, remainder
import os
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_boiler_turn as turn
import dom_core as core
import dom_fittings as fittings

tools = fittings.sibling('dom-rooms-import')
visual, require, base = tools.visual, tools.require, tools.base
NAMESPACE = visual.NAMESPACE + '/Dom2/Turn'
R20_MAP = '0f3b6c13e74cbd41679f8b7da922d4ff61016578b382111e2c1457a4957e3cc3'


def place(u, actor, row, xyz, yaw, scale):
    component, = row['components']
    require(row['transform']==component['transform'],'Unexpected parent '+row['label'])
    actor.modify()
    # R20's two mirrored feeder parts must return to unit scale before rotation.
    actor.set_actor_scale3d(u.Vector(*scale))
    ok = actor.set_actor_location_and_rotation(u.Vector(*xyz),u.Rotator(yaw=yaw),False,True)
    result = tools.proof.transform(actor.get_actor_transform())
    require(ok and dist(result[0],xyz)<.001 and dist(result[2],scale)<.00001
            and abs(remainder(actor.get_actor_rotation().yaw-yaw,360.))<.001,'Bad pose '+row['label'])
    row['transform'] = component['transform'] = result


def revise_plant(u, actors, expected, out):
    h = base.hardware
    records = h.service.source_records(json.loads((out/'geometry/scene.json').read_bytes()))
    parts = turn.assemblies(base,records)
    glb, meta = h.export_hardware(out,parts)
    meshes = h.geometry.import_geometry(u,NAMESPACE+'/Plant',glb,meta)
    scene = {a.get_path_name():a for a in actors.get_all_level_actors()}
    counts = Counter()
    materials = {}
    for path,row in expected.items():
        pose = turn.pose(row)
        if pose is None:
            continue
        actor = scene[path]
        role = turn.role(row)
        counts[role] += 1
        if role!='Wall' or row['transform'][0]!=pose[0]:
            place(u,actor,row,*pose)
        if role=='Wall':
            key = next((t.split('=')[1] for t in row['tags'] if t.startswith('BoilerPart=')),
                       row['label'].removeprefix('Heating B | '))
            require(key in parts and key not in materials,'Unexpected hardware '+key)
            materials[key] = actor.get_component_by_class(u.StaticMeshComponent).get_material(0)
            meta[key]['actor'] = path
            if key=='Connector':
                actor.modify()
                actor.set_actor_label(turn.CONNECTOR)
                row['label'] = turn.CONNECTOR
    require(counts==turn.COUNTS and parts.keys()==materials.keys(),'Incomplete R20 inventory '+str(counts))
    lods = h.finish_meshes(u,meshes,materials,meta)
    for key,mesh in meshes.items():
        path = meta[key]['actor']
        tools.install(u,scene[path],expected[path],mesh)
        meta[key].update(mesh=mesh.get_path_name(),lods=lods[key])
    return meta


def metadata(out, content, original, before, measured):
    final = out/'final-geometry'
    final.mkdir(exist_ok=False)
    shutil.copyfile(out/'geometry/scene.json',final/'scene.json')
    changes = {}
    for name in (core.FILE, core.HIDDEN):
        path = content/name
        source = path.read_bytes()
        require(source==(out/'geometry'/path.name).read_bytes(),'Stale collision data '+name)
        doc = json.loads(source)
        changes.update(turn.walk_bounds(doc,original,before,measured))
        visual.save(path,doc)
        shutil.copyfile(path,final/path.name)
    path = content/core.VIEWS
    doc = json.loads(path.read_bytes())
    changes['views'] = turn.views(doc)
    visual.save(path,doc)
    return changes


def revise(u, actors, levels, out, content, baseline, original, before):
    files = [Path(__file__).name,'dom_boiler_turn.py','dom_boiler_flue.py','dom_boiler_walking.py',
             'dom-rooms-import.py','dom-core-import.py','dom-boiler-import.py','dom_core.py',
             'dom_fittings.py','visual-upgrade-import.py','performance-optimize.py',
             'interior-textiles-utility.py',*base.hardware.PIPELINE_FILES]
    pins = {k:visual.sha(HERE/k) for k in files}
    sources = {k:visual.sha(visual.ROOT/k) for k in turn.SOURCES}
    previous = fittings.verify(u)
    expected = deepcopy(original)
    plant = revise_plant(u,actors,expected,out)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE,only_if_is_dirty=True,recursive=True),'Cannot save plant')
    visual.verify_witness(expected,visual.witness(u,actors),[])
    require(levels.save_current_level(),'Cannot save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),'Cannot reload Dom')
    after = visual.witness(u,actors)
    if expected!=after:
        visual.save(out/'dom2-reload-diff.json',{p:[expected.get(p),after.get(p)]
                    for p in expected.keys()|after.keys() if expected.get(p)!=after.get(p)})
    visual.verify_witness(expected,after,[])
    visual.save(out/'dom2-reloaded-witness.json',after)
    measured = tools.measure(u,actors)
    visual.save(out/'turn-after.json',measured)
    changes = metadata(out,content,original,before,measured)
    bindings = fittings.verify(u)
    require(bindings==previous and bindings['verifiedActors']==537,'Changed fitting inventory')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changed = sorted([visual.MAP_FILE,core.VIEWS,core.FILE,core.HIDDEN,*assets])
    require(len(assets)==len(plant)+1 and all(p.startswith(NAMESPACE.removeprefix('/Game/')+'/Plant/') for p in assets)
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
                   'turn-before.json','turn-after.json','assets/utility-hardware/HeatingBHardware.glb',
                   'assets/utility-hardware/geometry.json')},
        passes=[dict(kind='turn',geometry=plant,metadata=changes)],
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
    require(baseline[visual.MAP_FILE]==R20_MAP and visual.inventory(content)==baseline
            and not (out/'visual-package.json').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R20 donor')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP),'Could not load Dom')
    original = visual.witness(u,actors)
    require(len(original)==6832,'Incomplete R20 scene')
    visual.audit(u,actors,out,original)
    before = tools.measure(u,actors)
    visual.save(out/'turn-before.json',before)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY')!='1':
        revise(u,actors,levels,out,content,baseline,original,before)


if __name__ == '__main__':
    main()
