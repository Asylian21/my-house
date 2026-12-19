"""Adapt the R7 entrance and place the heater and ventilation either side of the kitchen door."""
from copy import deepcopy
from datetime import datetime, timezone
from importlib import util
import json
from math import dist
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_dhw', HERE / 'dom-dhw-import.py')
dhw = util.module_from_spec(spec)
spec.loader.exec_module(dhw)
base, core, visual, service = dhw.base, dhw.core, dhw.visual, dhw.service
import dom_fittings
require = visual.require
NAMESPACE = visual.NAMESPACE + '/Dom2/Service'
DY = -(core.SPEC['exteriorDoorShiftMm']-150)/10
SHELF_ANCHOR = 10.8
SHELF_SCALE = (60+DY)/75


def equipment(u, actors, expected):
    transform = visual.module('performance-optimize.py').transform
    edits = {'shelf': [], 'cooling': [], 'serviceBoxes': []}
    models = (service.TANK['model'], service.VENT['model'])
    for actor in actors.get_all_level_actors():
        path = actor.get_path_name()
        row = expected[path]
        label = row['label']
        pos, rot, scale = row['transform']
        if core.TAG+'Old' in row['tags'] and ('TECHNICAL-SHELVING-B · ' in label
                                              or label == 'Dom2 | Interior | Utility'):
            require(row['hidden'] and dist(pos,(0,2.16,0)) < .001 and dist(scale,(1,.8,1)) < .00001,
                    'Unexpected R7 shelf pose')
            key = 'shelf'
            pos = (0., SHELF_ANCHOR*(1-SHELF_SCALE), 0.)
            scale = (1., SHELF_SCALE, 1.)
        elif label.startswith(core.AC) or label == core.AC_BOX:
            key = 'cooling'
            pos = (pos[0], pos[1]+DY, pos[2])
        elif label.startswith(dhw.BLOCK) and label[len(dhw.BLOCK):] in models:
            key = 'serviceBoxes'
            part, = row['components']
            require(core.TAG+'ServiceBox' in row['tags'] and row['hidden'] and not part['visible']
                    and 'ECR_BLOCK' in part['pawnResponse'] and part['mesh'] == '/Engine/BasicShapes/Cube.Cube',
                    'Unexpected walking proxy '+label)
            low, high = service.BOXES[label[len(dhw.BLOCK):]]
            pos = [(a+b)/2 for a,b in zip(low, high)]
            scale = [(b-a)/100 for a,b in zip(low, high)]
        else:
            continue
        part, = row['components']
        require(part['transform'] == row['transform'], 'Non-root geometry '+label)
        actor.modify()
        require(actor.set_actor_location(u.Vector(*pos), False, True), 'Cannot move '+label)
        # A translation should not re-encode nearly equal doubles as a new
        # scale. Retain the exact stored scale of the HRV and condensers.
        if dist(scale, row['transform'][2]) > 1e-10:
            actor.set_actor_scale3d(u.Vector(*scale))
        pose = transform(actor.get_actor_transform())
        require(dist(pose[0], pos) < .001 and pose[1] == rot and dist(pose[2], scale) < .00001,
                'Unexpected equipment transform '+label)
        part['transform'] = row['transform'] = pose
        edits[key].append(path)
    require({k:len(v) for k,v in edits.items()} == dict(shelf=20, cooling=3, serviceBoxes=2),
            'Incomplete technical-room equipment')
    return edits


def service_view(content):
    path = content / core.VIEWS
    cameras = json.loads(path.read_bytes())
    view, = [v for v in cameras['views'] if v['id'] == 'core-service']
    require(view['walking'] is False and view['eyeCm'] == [1193,184,134], 'Unexpected service view')
    # Both raised appliances and the intervening door should fit the same view.
    view.update(eyeCm=[1102,190,147], targetCm=[1106,31,135], horizontalFovDegrees=108)
    visual.save(path, cameras)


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
    require(visual.inventory(content) == baseline and not (out/'visual-package.json').exists()
            and not (out/'final-geometry').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R7 donor')
    require(DY == -5 and core.SPEC['condensers']['centerYmm'] == 10590, 'Unexpected door or condenser offset')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6864 and sum(core.TAG+'CabinetBox' in r['tags'] for r in original.values()) == 1,
            'Incomplete R7 scene')
    visual.audit(u, actors, out, original)
    visual.save(out/'door-before.json', base.measure(u, actors))
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    import dom_door
    files = {Path(__file__).name, 'dom_door.py', 'dom-dhw-import.py', 'dom-core-import.py', 'dom_core.py', 'dom_core_service.py',
             'dom-boiler-import.py', 'dom_boiler_walking.py', 'dom_boiler_flue.py', 'dom_fittings.py',
             'visual-upgrade-import.py', 'performance-optimize.py', 'interior-textiles-utility.py',
             *base.hardware.PIPELINE_FILES}
    pins = {f:visual.sha(HERE/f) for f in files}
    product = visual.sha(core.EQUIPMENT)
    previous = dom_fittings.verify(u)
    expected = deepcopy(original)
    door = dom_door.apply(u, actors, expected, visual)
    edits = equipment(u, actors, expected)
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    geometry = dhw.replace_service_meshes(u, scene, out, expected, dhw.NAMESPACE, NAMESPACE)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
            'Could not save kitchen wall equipment')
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
    for path in edits['serviceBoxes']:
        box = service.BOXES[after[path]['label'][len(dhw.BLOCK):]]
        require(all(dist(measured[path][s], p) < .002 for s,p in zip(('min','max'),box)),
                'Incorrect clearance for '+after[path]['label'])
    bounds = dom_door.update(out, content, visual.save)
    service_view(content)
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
        passes=[dict(kind='kitchen-service',door=door,edits=edits,nativeBoundsCm=bounds,geometry=geometry)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


if __name__ == '__main__':
    main()
