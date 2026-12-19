"""Centre the wall-mounted OKH 125 between the buffer and the DRX 300 V."""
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
SOURCE = visual.NAMESPACE + '/Dom2/West'
NAMESPACE = visual.NAMESPACE + '/Dom2/Centered'
R10_MAP = '0fd7b96af197b16150587d15e3cb63315a6f05becccc10d27f9a7fe701f36fc8'


def move_heater(u, scene, expected):
    path, = [p for p,r in expected.items() if r['label'] == dhw.BLOCK+dhw.MODEL]
    row = expected[path]
    part, = row['components']
    position, rotation, scale = row['transform']
    require(core.TAG+'ServiceBox' in row['tags'] and row['hidden'] and not part['visible']
            and 'ECR_BLOCK' in part['pawnResponse'] and part['mesh'] == '/Engine/BasicShapes/Cube.Cube'
            and part['transform'] == row['transform'] and dist(position, (975.1,177.5,172.5))<.001
            and dist(scale, (.54,.52,1.05))<.00001, 'Unexpected R10 OKH walking proxy')
    low, high = service.BOXES[dhw.MODEL]
    target = [(a+b)/2 for a,b in zip(low,high)]
    require(dist(target, (975.1,158.5,172.5))<.001, 'Unexpected OKH centre')
    actor = scene[path]
    actor.modify()
    require(actor.set_actor_location(u.Vector(*target), False, True), 'Cannot move OKH proxy')
    pose = visual.module('performance-optimize.py').transform(actor.get_actor_transform())
    require(dist(pose[0],target)<.001 and pose[1:]==[rotation,scale], 'Unexpected OKH placement')
    part['transform'] = row['transform'] = pose
    return [path]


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
    require(baseline[visual.MAP_FILE] == R10_MAP and visual.inventory(content) == baseline
            and not (out/'visual-package.json').exists()
            and not (out/'final-geometry').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R10 donor')
    require(visual.sha(core.EQUIPMENT) == 'dc48de10c8c58831ed0390019bbdc29f3fbb869bc1ee7722aca53f801beda8db',
            'Unexpected equipment input')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6864 and sum(core.TAG+'CabinetBox' in r['tags'] for r in original.values()) == 1,
            'Incomplete R10 scene')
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
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    proxies = move_heater(u, scene, expected)
    geometry = dhw.replace_service_meshes(u, scene, out, expected, SOURCE, NAMESPACE)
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
    bindings = dom_fittings.verify(u)
    require(previous == bindings, 'Fitting inventory changed')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changed = sorted([visual.MAP_FILE, *assets])
    require(len(assets)==7 and all(p.startswith(prefix) for p in assets) and not baseline.keys()-final.keys()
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
        passes=[dict(kind='centered-dhw',serviceBoxes=proxies,geometry=geometry)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


if __name__ == '__main__':
    main()
