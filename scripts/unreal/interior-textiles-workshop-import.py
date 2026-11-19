"""Author the fitted textiles and workshop furnishings on the active C/B/B scene."""
from datetime import datetime, timezone
from importlib import util
import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_visual', HERE / 'visual-upgrade-import.py')
visual = util.module_from_spec(spec)
spec.loader.exec_module(visual)
NAMESPACE = visual.NAMESPACE + '/TextilesWorkshop'
STAGES = ('pillows', 'curtains', 'garage', 'utility')


def main():
    import unreal as u

    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    visual.require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project,
                   'The open project is not the isolated workshop copy')
    clone = json.loads((output / 'source-clone.json').read_bytes())
    baseline = clone['sourceHashes']['Content']
    visual.require(clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000
                   and clone['nativeQualityRecipeRevision'] == 8 and Path(clone['sourceProject']) != project,
                   'Expected current C/B/B source and its verified Shipping R8 runtime')
    content = project / 'Content'
    visual.require(visual.inventory(content) == baseline, 'Candidate content differs from the source inventory')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    visual.require(levels.load_level(visual.MAP), 'Could not open the copied interior map')
    original = visual.witness(u, actors)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        visual.audit(u, actors, output, original)
        visual.require(visual.inventory(content) == baseline, 'Audit changed authoring content')
        return

    paths = {name: HERE / ('interior-textiles-' + name + '.py') for name in STAGES}
    stages = {name: visual.module(path.name) for name, path in paths.items()}
    files = [Path(__file__), HERE / 'visual-upgrade-import.py', HERE / 'performance-optimize.py',
             HERE / 'performance_scene_policy.py', *paths.values()]
    for stage in stages.values():
        for filename in getattr(stage, 'PIPELINE_FILES', ()):
            file = (HERE / filename).resolve()
            visual.require(file.is_relative_to(HERE), 'Additional stage input must be below scripts/unreal')
            files.append(file)
    hashes = {str(path.relative_to(HERE)): visual.sha(path) for path in files}
    report = dict(schemaVersion=1, activeDesign='C/B/B', streetAndRightSetbackMm=3000,
                  nativeProcessId=os.getpid(), baselineContentHashes=baseline,
                  passes=[], stageVerification={}, pipelineFiles=hashes)
    try:
        before = original
        for name, stage in stages.items():
            u.log('DOM fitted textiles and workshop: ' + name)
            change = stage.apply(u, actors, output, NAMESPACE)
            after = visual.witness(u, actors)
            visual.verify_witness(visual.expected_witness(before, [change]), after, [change])
            report['passes'].append(change)
            before = after
        visual.require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True)
                       and levels.save_current_level(), 'Could not save stage assets and current map')
        visual.require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
                       'Could not reopen the saved scene')
        reloaded = visual.witness(u, actors)
        differences = {p for p in before.keys() | reloaded.keys() if before.get(p) != reloaded.get(p)}
        if differences:
            visual.save(output / 'textiles-workshop-reload-difference.json',
                        {p: [before.get(p), reloaded.get(p)] for p in sorted(differences)})
            raise RuntimeError('Scene changed on save/reload: ' + str(sorted(differences)[:6]))
        for (name, stage), change in zip(stages.items(), report['passes']):
            report['stageVerification'][name] = stage.verify(u, actors, change)
        final = visual.inventory(content)
        changed = sorted(path for path in baseline if final.get(path) != baseline[path])
        additions = sorted(final.keys() - baseline.keys())
        visual.require(changed == [visual.MAP_FILE] and additions, 'Expected scene changes and only new owned assets')
        visual.require(all(path.startswith('Brezi/VisualUpgrade/TextilesWorkshop/')
                           and Path(path).suffix in ('.uasset', '.uexp', '.ubulk') for path in additions),
                       'Content outside the owned directory changed')
        visual.require(all(visual.sha(HERE / path) == value for path, value in hashes.items()),
                       'Stage source changed during authoring')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True,
                      protectedGeometryCollisionAndPlacementPreserved=True, actorCountBefore=len(original),
                      actorCountAfter=len(reloaded), changedAssets=changed + additions,
                      finalContentHashes=final, sourceMapSha256=final[visual.MAP_FILE])
    except Exception as exc:
        report.update(status='failed', error=str(exc))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        visual.save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
