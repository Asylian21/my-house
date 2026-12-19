"""Align the pedestrian approach with EAST-03 and shorten the double-depth store."""
from copy import deepcopy
from datetime import datetime, timezone
from importlib import util
import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_office', HERE / 'dom-office-import.py')
donor = util.module_from_spec(spec)
spec.loader.exec_module(donor)
base, core, visual = donor.base, donor.core, donor.visual
import dom_fittings
import dom_side_approach as side
import dom_access_wood as wood
require = visual.require

NAMESPACE = visual.NAMESPACE + '/Dom2/Access'
R14_MAP = '79ceadf89de540c5c5ec6a3d130b9d3c4fdd4685f8d76e8ddf9f7d06fc031c22'
VIEWS = [
    dict(id='side-entry', label='Od bránky k technickej miestnosti', eyeCm=[1890,105,415],
         targetCm=[1380,105,65], horizontalFovDegrees=81, walking=False),
    dict(id='shortened-rack', label='Drevník pri komíne', eyeCm=[1345,197,153],
         targetCm=[1525,524,74], horizontalFovDegrees=78, walking=False),
]


def measure(u, actors):
    boxes = {}
    for actor in actors.get_all_level_actors():
        component = actor.get_component_by_class(u.StaticMeshComponent)
        if not component:
            continue
        origin, extent, _ = u.SystemLibrary.get_component_bounds(component)
        box = {side: [round(getattr(origin, k) + sign*getattr(extent, k), 5) for k in 'xyz']
               for side, sign in (('min', -1), ('max', 1))}
        if all(a <= b for a,b in zip(box['min'], [2070, 765, 345])) and all(
                a >= b for a,b in zip(box['max'], [1190, -75, -15])):
            boxes[actor.get_path_name()] = dict(label=actor.get_actor_label(), **box)
    return boxes


def revise(u, actors, levels, scene, out, content, baseline, original, prefix):
    files = {Path(__file__).name, 'dom_access_wood.py', 'dom_side_approach.py',
             'dom_woodpile.py', 'dom_fittings.py', 'dom_fittings_geometry.py',
             'garden-gate-clear.py', 'garden-corner-layout.py',
             'dom-office-import.py', 'dom_exterior.py', 'dom-dhw-import.py', 'dom-core-import.py',
             'dom_core.py', 'dom_core_service.py', 'dom-boiler-import.py', 'dom_boiler_walking.py',
             'dom_boiler_flue.py', 'visual-upgrade-import.py', 'performance-optimize.py',
             'performance_scene_policy.py', 'interior-textiles-utility.py', *base.hardware.PIPELINE_FILES}
    pins = {f:visual.sha(HERE/f) for f in files}
    product = visual.sha(side.SOURCE)
    require(product == visual.sha(wood.SOURCE) and json.loads(wood.SOURCE.read_bytes())['firewoodRack']==wood.RACK,
            'Web and native entrance must use the same coordinates')
    previous = dom_fittings.verify(u)
    expected = deepcopy(original)
    start = side.move(u, scene, expected)
    side.update_data(out, content)
    removed, store, rack = wood.revise(u, actors, scene, expected, NAMESPACE)
    changed = sorted(start+store)
    require(sorted(k for k in expected if expected[k]!=original[k]) == changed, 'Unexpected actor delta')
    views = base.boiler.VIEWS
    data = json.loads((content/views).read_bytes())
    require(len(data['views'])==50 and not {v['id'] for v in data['views']}.intersection(v['id'] for v in VIEWS),
            'Unexpected viewpoints')
    data['views'].extend(VIEWS)
    visual.save(content/views, data)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
            'Could not save side entrance')
    before_reload = visual.witness(u, actors)
    visual.verify_witness(expected, before_reload, [])
    del scene
    require(levels.save_current_level(), 'Could not save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
            'Could not reopen Dom')
    after = visual.witness(u, actors)
    if expected != after:
        visual.save(out/'dom2-reload-diff.json', {p: [expected.get(p), after.get(p)]
                    for p in expected.keys() | after.keys() if expected.get(p) != after.get(p)})
    visual.verify_witness(expected, after, [])
    visual.save(out/'dom2-reloaded-witness.json', after)
    visual.save(out/'door-after.json', measure(u, actors))
    side.capture(u, {a.get_path_name(): a for a in actors.get_all_level_actors()}, out, 'after')
    bindings = dom_fittings.verify(u)
    require(bindings == previous and bindings['verifiedActors']==537 and bindings['verifiedSwitches']==15,
            'Unexpected fitting inventory')
    final = visual.inventory(content)
    assets = final.keys()-baseline.keys()
    changed_assets = sorted([visual.MAP_FILE, views, 'Data/walking.json', 'Data/hidden-collision.json', *assets])
    require(assets and all(p.startswith(prefix) for p in assets) and not baseline.keys()-final.keys()
            and sorted(f for f,h in final.items() if baseline.get(f)!=h) == changed_assets,
            'Unexpected authoring change')
    require(all(visual.sha(HERE/f)==h for f,h in pins.items()) and product==visual.sha(side.SOURCE),
            'Authoring changed during execution')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed_assets,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),
        verifiedReloadedActors=len(after),addedActors=[],removedActors=removed,bindings=bindings,
        changedActors=changed,productSha256=product,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json',
                   'dom2-reloaded-witness.json','door-before.json','door-after.json','side-before.json','side-after.json',
                   'side-grass-before.json','side-grass-after.json')},
        passes=[dict(kind='side-access',approach=start,views=VIEWS,rack=rack)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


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
    require(baseline[visual.MAP_FILE] == R14_MAP and visual.inventory(content) == baseline
            and not (out/'visual-package.json').exists()
            and not (out/'final-geometry').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R14 donor')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    original = visual.witness(u, actors)
    require(len(original) == 6828 and sum(core.TAG+'CabinetBox' in r['tags'] for r in original.values()) == 1,
            'Incomplete R14 scene')
    visual.audit(u, actors, out, original)
    visual.save(out/'door-before.json', measure(u, actors))
    side.capture(u, scene, out, 'before')
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    revise(u, actors, levels, scene, out, content, baseline, original, prefix)


if __name__ == '__main__':
    main()
