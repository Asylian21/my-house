"""Apply the exterior art passes to the current installed Dom project clone."""
import importlib.util
import json
import os
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('brezi_visual', HERE / 'visual-upgrade-import.py')
visual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(visual)
NAMESPACE = visual.NAMESPACE + '/ExteriorPhoto'
STAGES = ('envelope', 'water', 'planting', 'ground', 'turf', 'context', 'secondary-windows', 'neighbor-gardens', 'seats', 'daylight')


def main():
    import unreal as u

    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    visual.require(project == Path(u.Paths.project_dir()).resolve(), 'Expected the current installation clone')
    clone = json.loads((output / 'source-clone.json').read_text())
    content = project / 'Content'
    baseline = clone['sourceHashes']['Content']
    visual.require(visual.inventory(content) == baseline, 'Scene has changed since it was cloned')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    visual.require(levels.load_level(visual.MAP), 'Could not load the house')
    original = visual.witness(u, actors)
    source_files = [Path(__file__), *(HERE / ('exterior-photo-' + stage + '.py') for stage in STAGES),
                    HERE / 'exterior-photo-vines.py']
    source_hashes = {file.name: visual.sha(file) for file in source_files}
    report = dict(pipelineFiles=source_hashes, nativeProcessId=os.getpid(), activeDesign='C/B/B', streetAndRightSetbackMm=3000,
                  baselineContentHashes=baseline, passes=[], stageVerification=[], status='pending')
    try:
        failures = []
        for name in STAGES:
            u.log('Exterior authoring: ' + name)
            stage = visual.module('exterior-photo-' + name + '.py')
            try:
                change = stage.apply(u, actors, output, NAMESPACE)
                report['passes'].append(change)
            except Exception as error:
                import traceback
                u.log_error(traceback.format_exc())
                failures.append(name + ': ' + str(error))
        visual.require(not failures, 'Exterior authoring failed: ' + ' | '.join(failures))
        expected = visual.expected_witness(original, report['passes'])
        for change in report['passes']:
            for path in change.get('sillActors', []):
                row = expected[path]
                visual.require('_window_sill_neighbor_plaster_' in row['label'], 'Unexpected sill assembly')
                row['transform'][0][2] += 8.
                for component in row['components']:
                    component['transform'][0][2] += 8.
        updated = visual.witness(u, actors)
        visual.verify_witness(expected, updated, report['passes'])
        visual.require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
                       'Could not save exterior assets')
        visual.require(levels.save_current_level(), 'Could not save the house')
        visual.require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
                       'Could not reopen the saved house')
        reloaded = visual.witness(u, actors)
        visual.require(updated == reloaded, 'Saved world differs after reload')
        for name, change in zip(STAGES, report['passes']):
            stage = visual.module('exterior-photo-' + name + '.py')
            report['stageVerification'].append(stage.verify(u, actors, change))
        final = visual.inventory(content)
        changed = [name for name in baseline if baseline[name] != final.get(name)]
        added = sorted(final.keys() - baseline.keys())
        visual.require(changed == [visual.MAP_FILE] and added and
                       all(n.startswith('Brezi/VisualUpgrade/ExteriorPhoto/') for n in added),
                       'Unexpected asset changes: ' + str(changed))
        visual.require(all(visual.sha(file) == source_hashes[file.name] for file in source_files),
                       'Exterior source changed while the native editor was running')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True,
                      protectedGeometryCollisionAndPlacementPreserved=True, finalContentHashes=final,
                      changedAssets=changed + added, sourceMapSha256=final[visual.MAP_FILE],
                      actorCountBefore=len(original), actorCountAfter=len(reloaded))
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        visual.save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
