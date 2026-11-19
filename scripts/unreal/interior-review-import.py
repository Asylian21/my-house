"""Author the interior on a verified copy of the installed house and reopen the result."""
from datetime import datetime, timezone
from importlib import util
import json
import os
from pathlib import Path


HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_visual', HERE / 'visual-upgrade-import.py')
visual = util.module_from_spec(spec)
spec.loader.exec_module(visual)
require = visual.require
NAMESPACE = visual.NAMESPACE + '/InteriorRooms'
STAGES = ('surfaces', 'living', 'private', 'service', 'upholstery', 'supports', 'chair', 'monitor', 'desk', 'lighting', 'lod')


def bake_firewood(u, actors, output, before):
    """Bring the existing standalone firewood addition along with the interior revision."""
    rack = visual.module('garden-firewood-import.py')
    folder = output / 'assets/firewood'
    geometry = folder / 'firewood.json'
    data = json.loads(geometry.read_bytes())
    require(data['rackId'] == 'SITE-FIREWOOD-RACK', 'Wrong firewood asset')
    require(all(visual.sha(visual.ROOT / p) == digest for p, digest in data['sources'].items()),
            'Regenerate firewood data for the current house')
    require(not any(rack.TAG in row['tags'] for row in before.values()), 'Firewood is already baked')
    renderers = rack.add_visuals(u, actors, data, folder)
    blocker = rack.add_hull(u, actors, data['hull'])
    after = rack.check_scene(u, actors, before, renderers, blocker)
    return after, dict(renderers=renderers, blocker=blocker, sourceGeometrySha256=visual.sha(geometry),
                       hull=data['hull'], triangleCount=sum(part['triangles'] for part in renderers.values()))


def main():
    import unreal as u

    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    require(project == Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve(),
            'Open the isolated interior project')
    clone = json.loads((output / 'source-clone.json').read_bytes())
    require(clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000
            and Path(clone['sourceProject']).resolve() != project, 'Unexpected house selection')
    baseline = clone['sourceHashes']['Content']
    content = project / 'Content'
    require(visual.inventory(content) == baseline, 'Restore the candidate from its measured donor before retrying')
    modules = {name: visual.module('interior-review-' + name + '.py') for name in STAGES}
    paths = [HERE / ('interior-review-' + stage + '.py') for stage in STAGES]
    paths.extend([Path(__file__), HERE / 'garden-firewood-import.py', HERE / 'lawn-geometry.py',
                  HERE / 'visual-upgrade-import.py'])
    paths.append(HERE / 'interior-review-assets/desk-key-legends.png')
    hashes = {str(p.relative_to(HERE)): visual.sha(p) for p in paths}
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    report = dict(schemaVersion=1, status='pending', activeDesign=clone['activeDesign'], streetAndRightSetbackMm=3000,
                  nativeProcessId=os.getpid(), baselineContentHashes=baseline, passes=[], stageVerification={},
                  pipelineFiles=hashes)
    try:
        require(levels.load_level(visual.MAP), 'Cannot open the candidate map')
        original = visual.witness(u, actors)
        before = original
        for name, stage in modules.items():
            u.log('DOM interior room review: ' + name)
            changes = stage.apply(u, actors, output, NAMESPACE)
            after = visual.witness(u, actors)
            expected = visual.expected_witness(before, [changes])
            visual.verify_witness(expected, after, [changes])
            report['passes'].append(changes)
            before = after
        before_rack = before
        before_save, rack = bake_firewood(u, actors, output, before_rack)
        report['firewood'] = rack
        require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True)
                and levels.save_current_level(), 'Cannot save interior assets and map')
        require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
                'Cannot reopen the saved interior')
        actual = visual.module('garden-firewood-import.py').check_scene(
            u, actors, before_rack, rack['renderers'], rack['blocker'])
        differences = {p for p in actual.keys() | before_save.keys() if before_save.get(p) != actual.get(p)}
        if differences:
            visual.save(output / 'interior-reload-difference.json',
                        {p: [before_save.get(p), actual.get(p)] for p in sorted(differences)})
            raise RuntimeError('Unstable scene after reload: ' + str(sorted(differences)[:5]))
        for (name, stage), changes in zip(modules.items(), report['passes']):
            if hasattr(stage, 'verify'):
                report['stageVerification'][name] = stage.verify(u, actors, changes)
        final = visual.inventory(content)
        changed = sorted(p for p in baseline if final.get(p) != baseline[p])
        additions = sorted(final.keys() - baseline.keys())
        require(changed == [visual.MAP_FILE] and additions, 'Expected a saved map and new interior assets')
        require(all(p.startswith(('Brezi/VisualUpgrade/InteriorRooms/', 'Brezi/VisualUpgrade/GardenFirewood/'))
                    for p in additions), 'New asset outside the two owned directories')
        require(all(visual.sha(HERE / p) == digest for p, digest in hashes.items()), 'Stage source changed during import')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True,
                      protectedGeometryCollisionAndPlacementPreserved=True, actorCountBefore=len(original),
                      actorCountAfter=len(actual), changedAssets=changed + additions, finalContentHashes=final,
                      sourceMapSha256=final[visual.MAP_FILE])
    except Exception as exc:
        report.update(status='failed', error=str(exc))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        visual.save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
