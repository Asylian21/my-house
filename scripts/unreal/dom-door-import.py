"""Mount the service equipment on the west wall and slide the buffer towards the shower."""
from copy import deepcopy
from datetime import datetime, timezone
from importlib import util
import json
from math import dist
import os
import shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_dhw', HERE / 'dom-dhw-import.py')
dhw = util.module_from_spec(spec)
spec.loader.exec_module(dhw)
base, core, visual, service = dhw.base, dhw.core, dhw.visual, dhw.service
import dom_fittings
require = visual.require
SOURCE = visual.NAMESPACE + '/Dom2/Service'
NAMESPACE = visual.NAMESPACE + '/Dom2/West'
R8_MAP = '355a09e5c1d0f5ad5169019de617ced722338351ffe3f83715929a0e0cb0cb3d'
BUFFER_DY = (10800-core.SPEC['buffer']['centerYmm'])/10 - core.TANK[1]


def buffer_trim(out):
    """Only the suffix of each material batch belongs to the buffer, not the boiler."""
    h = base.hardware
    records = h.service.source_records(json.loads((out/'geometry/scene.json').read_bytes()))
    parts = base.hardware_parts(records)
    tank = {k:h.geometry.Part(k) for k in ('Steel','Graphite','Instruments','Brass')}
    h.tank(tank, records, visual.module('interior-textiles-utility-instruments.py').uv_rect)
    del tank['Brass']  # separate movable actor
    dx,dy,_,_ = core.PORT_ROTATION
    for key,trim in tank.items():
        local = trim.row['verticesCm']
        verts = parts[key].row['verticesCm']
        start = len(verts)-len(local)
        require(start>0 and local and all(dist(v,(dx+.75**.5*x+.5*y,dy-.5*x+.75**.5*y,z))<.00001
                for v,(x,y,z) in zip(verts[start:],local)), 'Unexpected buffer trim '+key)
        verts[start:] = [(x,y+BUFFER_DY,z) for x,y,z in verts[start:]]
    return {k:parts[k] for k in tank}


def equipment(u, actors, expected):
    transform = visual.module('performance-optimize.py').transform
    moved, buffer = {}, []
    for actor in actors.get_all_level_actors():
        path = actor.get_path_name()
        row = expected[path]
        if core.TAG+'Buffer' in row['tags']:
            part, = row['components']
            (x,y,z), rot, scale = row['transform']
            pos = (x,y+BUFFER_DY,z)
            actor.modify()
            require(part['transform']==row['transform'] and actor.set_actor_location(u.Vector(*pos),False,True),
                    'Cannot move buffer '+path)
            pose = transform(actor.get_actor_transform())
            require(dist(pose[0],pos)<.001 and pose[1]==rot and pose[2]==scale, 'Unexpected buffer pose '+path)
            part['transform'] = row['transform'] = pose
            buffer.append(path)
            continue
        if core.TAG+'ServiceBox' not in row['tags']:
            continue
        model = row['label'].removeprefix(dhw.BLOCK)
        part, = row['components']
        require(model in service.BOXES and model not in moved and row['hidden'] and not part['visible']
                and 'ECR_BLOCK' in part['pawnResponse'] and part['mesh'] == '/Engine/BasicShapes/Cube.Cube'
                and part['transform'] == row['transform'], 'Unexpected R8 walking proxy '+model)
        low, high = service.BOXES[model]
        pos = [(a+b)/2 for a,b in zip(low, high)]
        scale = [(b-a)/100 for a,b in zip(low, high)]
        actor.modify()
        require(actor.set_actor_location(u.Vector(*pos), False, True), 'Cannot move '+model)
        actor.set_actor_scale3d(u.Vector(*scale))
        pose = transform(actor.get_actor_transform())
        require(dist(pose[0], pos) < .001 and pose[1] == row['transform'][1] and dist(pose[2], scale) < .00001,
                'Unexpected equipment transform '+model)
        part['transform'] = row['transform'] = pose
        moved[model] = path
    require(len(buffer)==13 and moved.keys() == service.BOXES.keys(), 'Incomplete technical-room equipment')
    return sorted(moved.values()), sorted(buffer)


def service_views(content):
    path = content / core.VIEWS
    cameras = json.loads(path.read_bytes())
    for key,old,label,eye,target,fov in (
        ('core-service',[1102,190,147],'Technológie pri priečke s WC',[1192,137,147],[990,157,133],106),
        ('core-air',[1077,195,115],'Bojler a rekuperácia pri WC',[1159,105,143],[971,111,135],92),
    ):
        view, = [v for v in cameras['views'] if v['id'] == key]
        require(view['walking'] is False and view['eyeCm'] == old, 'Unexpected service view '+key)
        view.update(label=label, eyeCm=eye, targetCm=target, horizontalFovDegrees=fov)
    visual.save(path, cameras)


def update_walking(out, content):
    source, final = out/'geometry', out/'final-geometry'
    path = content/core.FILE
    require(visual.sha(source/path.name)==visual.sha(path), 'Changed R8 walking input')
    walking = json.loads(path.read_bytes())
    jacket, = [v for v in walking['staticBlockers'] if v['objectId']=='DOM_00826']
    bounds = jacket['nativeBoundsCm']
    for k,y in (('min',199.1),('max',294.9)):
        require(abs(bounds[k][1]-y)<.001, 'Unexpected R8 buffer bounds')
        bounds[k][1] += BUFFER_DY
    visual.save(path, walking)
    final.mkdir(exist_ok=False)
    require(visual.sha(source/'hidden-collision.json')==visual.sha(content/core.HIDDEN), 'Changed R8 input')
    for p in (source/'scene.json',path,content/core.HIDDEN):
        shutil.copyfile(p,final/p.name)
    return bounds


def main():
    import unreal as u
    out = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = out/'Project/BreziTwin'
    content = project/'Content'
    clone = json.loads((out/'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project
            and clone['project'] == str(project) and Path(clone['sourceProject']) != project
            and clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000,
            'Expected an isolated C/B/B project')
    baseline = clone['sourceHashes']['Content']
    prefix = NAMESPACE.removeprefix('/Game/') + '/'
    require(baseline[visual.MAP_FILE] == R8_MAP and visual.inventory(content) == baseline
            and not (out/'visual-package.json').exists()
            and not (out/'final-geometry').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R8 donor')
    require(abs(BUFFER_DY-6.4)<.001 and core.SPEC['exteriorDoorShiftMm'] == 200
            and core.SPEC['condensers']['centerYmm'] == 10590, 'Unexpected equipment offset')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6864 and sum(core.TAG+'CabinetBox' in r['tags'] for r in original.values()) == 1,
            'Incomplete R8 scene')
    visual.audit(u, actors, out, original)
    visual.save(out/'door-before.json', base.measure(u, actors))
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    files = {Path(__file__).name, 'dom-dhw-import.py', 'dom-core-import.py', 'dom_core.py', 'dom_core_service.py',
             'dom-boiler-import.py', 'dom_boiler_walking.py', 'dom_boiler_flue.py', 'dom_fittings.py',
             'visual-upgrade-import.py', 'performance-optimize.py', 'interior-textiles-utility.py',
             *base.hardware.PIPELINE_FILES}
    pins = {f:visual.sha(HERE/f) for f in files}
    product = visual.sha(core.EQUIPMENT)
    previous = dom_fittings.verify(u)
    expected = deepcopy(original)
    proxies, buffer = equipment(u, actors, expected)
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    geometry = dhw.replace_service_meshes(u, scene, out, expected, SOURCE, NAMESPACE,
                                           buffer_parts=buffer_trim(out))
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
            'Could not save west wall equipment')
    visual.verify_witness(expected, visual.witness(u, actors), [])
    require(levels.save_current_level(), 'Could not save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
            'Could not reopen Dom')
    after = visual.witness(u, actors)
    if expected != after:
        visual.save(out/'dom2-reload-diff.json', {p: [expected.get(p), after.get(p)]
                    for p in expected.keys() | after.keys() if expected.get(p) != after.get(p)})
    visual.verify_witness(expected, after, [])
    visual.save(out/'dom2-reloaded-witness.json', after)
    measured = base.measure(u, actors)
    visual.save(out/'door-after.json', measured)
    for path in proxies:
        box = service.BOXES[after[path]['label'][len(dhw.BLOCK):]]
        require(all(dist(measured[path][s], p) < .002 for s,p in zip(('min','max'),box)),
                'Incorrect clearance for '+after[path]['label'])
    bounds = update_walking(out, content)
    jacket, = [p for p in buffer if after[p]['label'].startswith('DOM_00826 · ')]
    require(all(dist(measured[jacket][s],bounds[s])<.002 for s in ('min','max')), 'Incorrect buffer clearance')
    service_views(content)
    bindings = dom_fittings.verify(u)
    require(previous == bindings, 'Fitting inventory changed')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changed = sorted([visual.MAP_FILE, core.FILE, core.VIEWS, *assets])
    require(assets and all(p.startswith(prefix) for p in assets) and not baseline.keys()-final.keys()
            and sorted(f for f,h in final.items() if baseline.get(f) != h) == changed,
            'Unexpected authoring change')
    require(all(visual.sha(HERE/f) == h for f,h in pins.items()) and product == visual.sha(core.EQUIPMENT),
            'Authoring changed during execution')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),
        verifiedReloadedActors=len(after),addedActors=[],removedActors={},bindings=bindings,
        changedActors=sorted(p for p,r in original.items() if after[p] != r),productSha256=product,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json',
                   'dom2-reloaded-witness.json','door-before.json','door-after.json')},
        passes=[dict(kind='west-service',serviceBoxes=proxies,buffer=buffer,geometry=geometry)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


if __name__ == '__main__':
    main()
