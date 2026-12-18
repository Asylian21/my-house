"""Extend the saved Dom 2 scene; never repeat its furniture or light imports."""
from datetime import datetime, timezone
from importlib import util
import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_dom2', HERE / 'dom2-import.py')
dom2 = util.module_from_spec(spec)
spec.loader.exec_module(dom2)
visual = dom2.visual
require = visual.require
STAGES = ('sky', 'precipitation', 'woodpile', 'climate')
VIEWS = 'Data/viewpoints.json'
RECIPE = HERE / 'dom-weather-views.json'


def append_views(content):
    dest = content / VIEWS
    data = json.loads(dest.read_bytes())
    extra = json.loads(RECIPE.read_bytes())
    require(data['coordinateSystem'] == 'unreal-centimeters', 'Unexpected coordinates')
    names = {view['id'] for view in data['views']}
    require({'interior', 'firewood', 'greenhouse'} <= names, 'Missing Dom 2 views')
    for view in extra:
        require(view['id'] not in names and not view['walking'], 'Expected a new observation viewpoint')
        data['views'].append(view)
        names.add(view['id'])
    visual.save(dest, data)


def main():
    import unreal as u
    out = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = out / 'Project/BreziTwin'
    content = project / 'Content'
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project, 'Wrong project')
    clone = json.loads((out / 'source-clone.json').read_bytes())
    require(clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000
            and Path(clone['sourceProject']) != project and clone['project'] == str(project), 'Expected C/B/B clone')
    baseline = clone['sourceHashes']['Content']
    require(visual.inventory(content) == baseline and not (out / 'visual-package.json').exists()
            and 'Data/dom-fittings.json' in baseline and dom2.PREFIX + 'Atmosphere/M_DomLed.uasset' in baseline,
            'Unmodified Dom 2 donor required')
    prefix = dom2.PREFIX + 'Weather/'
    require(not any(p.startswith(prefix) for p in baseline), 'Already imported weather')
    helpers = ('dom2-import visual-upgrade-import performance-optimize performance_scene_policy '
               'visual-upgrade-exterior visual-upgrade-interior photoreal-exterior '
               'garden-greenhouse-shell garden-corner-layout garden-gate-layout rural-import lawn-geometry').split()
    files = [Path(__file__), RECIPE, *(HERE / (name + '.py') for name in helpers), *sorted(HERE.glob('dom_*.py'))]
    pins = {f.name: visual.sha(f) for f in files}
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom 2')
    original = visual.witness(u, actors)
    require(len(original) > 6000, 'Incomplete scene')
    visual.audit(u, actors, out, original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    verify = __import__('dom_fittings').verify
    bindings = verify(u)
    passes = []
    for stage in STAGES:
        u.log('DOM WEATHER start ' + stage)
        result = __import__('dom_' + stage).run(u, dom2.NAMESPACE)
        require(isinstance(result, dict) and result, 'Missing stage report for ' + stage)
        passes.append(dict(result, stage=stage))
        visual.save(out / ('dom_' + stage + '-pass.json'), passes[-1])
        u.log('DOM WEATHER done ' + stage)
    require(u.EditorAssetLibrary.save_directory(dom2.NAMESPACE + '/Weather', only_if_is_dirty=True, recursive=True),
            'Could not save weather assets')
    before = visual.witness(u, actors)
    changed = dom2.protected(original, before)
    added = sorted(set(before) - set(original))
    require(added and changed, 'Expected added service elements and updated sky')
    require(levels.save_current_level(), 'Could not save upgraded map')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
            'Could not reopen saved map')
    after = visual.witness(u, actors)
    diff = {p: [before.get(p), after.get(p)] for p in before.keys() | after.keys() if before.get(p) != after.get(p)}
    if diff:
        visual.save(out / 'dom2-reload-diff.json', diff)
        raise RuntimeError('Unstable reloaded map ' + str(sorted(diff)[:6]))
    require(verify(u) == bindings, 'Existing fittings changed after reloading')
    visual.save(out / 'dom2-reloaded-witness.json', after)
    append_views(content)
    final = visual.inventory(content)
    exceptions = [visual.MAP_FILE, VIEWS]
    require(all(final.get(p) == digest for p, digest in baseline.items() if p not in exceptions),
            'Prior content modified')
    require(all(final[p] != baseline[p] for p in exceptions), 'Missing map revision or viewpoints')
    assets = sorted(final.keys() - baseline.keys())
    require(assets and all(p.startswith(prefix) for p in assets), 'Unowned weather assets')
    require(all(visual.sha(HERE / f) == digest for f, digest in pins.items()), 'Importer changed during execution')
    visual.save(out / 'visual-import-report.json', dict(
        schemaVersion=1, activeDesign='C/B/B', streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated', nativeProcessId=os.getpid(),
        savedReloaded=True, protectedGeometryCollisionAndPlacementPreserved=True,
        pipelineFiles=pins, baselineContentHashes=baseline, finalContentHashes=final,
        changedAssets=exceptions + assets, sourceMapSha256=final[visual.MAP_FILE],
        verifiedOriginalActors=len(original), verifiedReloadedActors=len(after),
        addedActors=added, changedActors=changed, passes=passes, bindings=bindings,
        generatedAt=datetime.now(timezone.utc).isoformat()))
    u.log(f'DOM WEATHER verified {len(changed)} updated and {len(added)} new actors in reopened map')


if __name__ == '__main__':
    main()
