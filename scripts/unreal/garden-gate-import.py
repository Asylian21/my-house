"""Update the installed garden entrance and the lawn between the house and glasshouse."""
from datetime import datetime, timezone
import importlib.util
import json
import os
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('brezi_visual', HERE / 'visual-upgrade-import.py')
visual = importlib.util.module_from_spec(spec)
spec.loader.exec_module(visual)
require = visual.require
NAMESPACE = visual.NAMESPACE + '/GardenGate'
STAGES = ('clear', 'ground', 'grass', 'cabinets')


def installed_garden(clone):
    receipt_path = Path(clone['packageReceiptPath'])
    require(visual.sha(receipt_path) == clone['packageReceiptSha256'], 'Installed receipt changed')
    receipt = json.loads(receipt_path.read_bytes())
    source = Path(receipt['importReportPath'])
    require(visual.sha(source) == receipt['importReportSha256'], 'Installed garden authoring changed')
    donor = json.loads(source.read_bytes())
    require(donor['sourceMapSha256'] == receipt['sourceMapSha256'] == clone['sourceHashes']['Content'][visual.MAP_FILE]
            and donor['status'] == 'visual-upgrade-import-validated'
            and donor['stageVerification']['hedge']['plants'] == 87
            and donor['stageVerification']['grass-r2']['verifiedOriginalInstances'] == 102011,
            'Expected the installed C/B/B natural garden')
    return donor


def fixture_ids(original, removed):
    ids = set()
    for path in removed:
        ids.update(tag for tag in original[path]['tags'] if tag.startswith('DOM_') and tag[4:].isdigit())
    return ids


def check_scene(original, actual, stages, walking):
    clear, ground, grass, cabinets = stages
    removed = clear['removedActors']
    require(len(removed) == len(set(removed)) and all(p in original for p in removed), 'Unexpected removal')
    removed_sources = fixture_ids(original, removed)
    require(set(walking.SOURCE_IDS) <= removed_sources and removed_sources <= set(walking.SOURCE_IDS) |
            {'DOM_%05d' % n for n in (*range(1967, 1976), *range(1982, 1991))}, 'Unrelated architectural object removal')
    require(not any(stage.get('removedActors') for stage in (ground, grass, cabinets))
            and not any(stage.get('addedActors') for stage in (clear, ground))
            and not any(stage.get('bindings') for stage in (clear, cabinets))
            and not any(stage.get('renderChanges') for stage in (ground, cabinets)), 'Unexpected stage scope')
    semantic = visual.module('exterior-photo-ground.py').semantic_label
    grounds = {p for p, row in original.items() if semantic(row['label']) == 'parcel_outer_raw_soil'
               or semantic(row['label']).startswith('DOM_00001 · Parcela')}
    require(len(grounds) == 2 and {b['actor'] for b in ground['bindings']} == grounds
            and all(b['slot'] == 0 and b['after'].startswith(NAMESPACE + '/') for b in ground['bindings']),
            'Private grass must connect across the two native ground components')
    for stage in (clear, grass):
        for r in stage.get('renderChanges', []):
            require(set(r['before']) == set(r['after']) == {'instanceCount', 'orderedInstanceTransformsSha256'}
                    and r['after']['instanceCount'] <= r['before']['instanceCount'], 'Unexpected planting edit')
    expected = visual.expected_witness({p: row for p, row in original.items() if p not in removed}, stages)
    protected = set(cabinets['collisionActors'])
    require(len(protected) == 2 and protected <= set(cabinets['addedActors']), 'Expected both electrical enclosures')
    for path in protected:
        row = actual[path]
        require('BreziGateElectricalCabinets' in row['tags'], 'Unidentified cabinet collision')
        blocks = [c for c in row['components'] if 'collision' in c and 'NO_COLLISION' not in c['collision']]
        require(len(blocks) == 1 and 'QUERY' in blocks[0]['collision'] and 'BLOCK' in blocks[0]['pawnResponse'],
                'Cabinet must block a walking visitor')
    require(all('BreziGateGardenTurf' in actual[p]['tags'] for p in grass['addedActors']), 'Unidentified new grass')
    additions = [p for stage in stages for p in stage.get('addedActors', []) if p not in protected]
    visual.verify_witness(expected, {p: row for p, row in actual.items() if p not in protected},
                          [dict(addedActors=additions)])
    return sorted(removed_sources.intersection(walking.SOURCE_IDS))


def main():
    import unreal as u
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    require(project == Path(u.Paths.project_dir()).resolve(), 'Open the isolated gate project')
    clone = json.loads((output / 'source-clone.json').read_bytes())
    donor = installed_garden(clone)
    baseline = clone['sourceHashes']['Content']
    content = project / 'Content'
    require(visual.inventory(content) == baseline, 'Content baseline differs from installed garden')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not open the installed garden map')
    for key in ('garden-gate-layout', 'garden-corner-layout'):
        sys.modules[key.replace('-', '_')] = visual.module(key + '.py')
    modules = [visual.module('garden-gate-' + key + '.py') for key in STAGES]
    walking = visual.module('garden-gate-walking.py')
    original = visual.witness(u, actors)
    sources = [*HERE.glob('garden-gate-*.py'), *HERE.glob('garden-gate-*.json')]
    for folder in HERE.glob('garden-gate-*-assets'):
        sources.extend(p for p in folder.rglob('*') if p.is_file())
    hashes = {str(p.relative_to(HERE)): visual.sha(p) for p in sorted(sources)}
    report = dict(status='pending', nativeProcessId=os.getpid(), activeDesign='C/B/B', streetAndRightSetbackMm=3000,
                  baselineContentHashes=baseline, pipelineFiles=hashes, passes=[], stageVerification={},
                  greenhouseCenterCm=donor['greenhouseCenterCm'], greenhouseYawDegrees=donor['greenhouseYawDegrees'])
    try:
        for name, module in zip(STAGES, modules):
            u.log('DOM garden entrance: ' + name)
            report['passes'].append(module.apply(u, actors, output, NAMESPACE))
        updated = visual.witness(u, actors)
        cleared = check_scene(original, updated, report['passes'], walking)
        report['gateWalking'] = walking.apply(output, project, clone, cleared)
        require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True)
                and levels.save_current_level(), 'Could not save the garden entrance map')
        require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
                'Could not reopen the updated garden entrance')
        reloaded = visual.witness(u, actors)
        diffs = [p for p in updated.keys() | reloaded.keys() if updated.get(p) != reloaded.get(p)]
        if diffs:
            visual.save(output / 'native-reload-difference.json', {p: [updated.get(p), reloaded.get(p)] for p in diffs})
            raise ValueError('Scene changed after reload: ' + str(diffs[:6]))
        for name, module, stage in zip(STAGES, modules, report['passes']):
            report['stageVerification'][name] = module.verify(u, actors, stage)
        final = visual.inventory(content)
        changed = sorted(p for p in baseline if baseline[p] != final.get(p))
        added = sorted(final.keys() - baseline.keys())
        require(set(changed) == {visual.MAP_FILE, walking.FILE} and added and
                all(p.startswith('Brezi/VisualUpgrade/GardenGate/') for p in added),
                'Unexpected content changes: ' + str(changed))
        require(all(visual.sha(HERE / p) == digest for p, digest in hashes.items()), 'Authoring changed during import')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True, protectedGeometryCollisionAndPlacementPreserved=True,
                      actorCountBefore=len(original), actorCountAfter=len(reloaded), changedAssets=changed + added,
                      finalContentHashes=final, sourceMapSha256=final[visual.MAP_FILE])
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        visual.save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
