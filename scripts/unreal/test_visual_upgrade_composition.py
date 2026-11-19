"""Independent CPU contract audit of the pinned seven-pass import evidence.

Reads real native report/witness fixtures; never imports Unreal or edits assets.
Native graph API reads below are mocked only to verify retained stage coverage.
"""
import argparse
import copy
import hashlib
import importlib.util
import json
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = ROOT / 'scripts/unreal'


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), SCRIPTS / name)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def run(directory):
    complete = load('visual-upgrade-complete-import.py')
    base = complete.base
    report_path = directory / 'visual-import-report.json'
    protected = [SCRIPTS / 'visual-upgrade-complete-import.py', report_path,
                 directory / 'visual-baseline-witness.json', directory / 'visual-final-witness.json']
    initial = {str(path): sha(path) for path in protected}
    report = json.loads(report_path.read_text())
    assert report['status'] == 'visual-upgrade-import-validated'
    original = json.loads((directory / 'visual-baseline-witness.json').read_text())
    final = json.loads((directory / 'visual-final-witness.json').read_text())
    passes = report['passes']
    input_bytes = json.dumps(passes, sort_keys=True)
    tests = []

    def passed(name):
        tests.append({'name': name, 'status': 'passed'})

    def rejects(name, callback):
        try:
            callback()
        except (AssertionError, RuntimeError, KeyError, IndexError, TypeError):
            passed(name)
            return
        raise AssertionError('Negative case was accepted: ' + name)

    expected_files = {str(SCRIPTS / name) for name in
                      ('visual-upgrade-complete-import.py', 'visual-upgrade-import.py') + complete.PASSES}
    assert len(complete.PASSES) == len(passes) == 7
    assert set(report['pipelineFiles']) == expected_files
    assert all(sha(path) == digest for path, digest in report['pipelineFiles'].items())
    host = json.loads((directory / 'visual-import-process.json').read_text())
    assert host['script'] == str(SCRIPTS / 'visual-upgrade-complete-import.py')
    assert host['scriptSha256'] == sha(host['script']) and host['reportSha256'] == sha(report_path)
    passed('exact-seven-pass-host-and-nine-file-pipeline-pins')

    composed, supersessions = complete.composed_verification_reports(passes)
    assert supersessions == report['materialBindingSupersessions']
    assert len(composed) == 7
    counts = [(len(p.get('bindings', [])), len(p.get('materials', []))) for p in passes]
    assert counts == [(len(p.get('bindings', [])), len(p.get('materials', []))) for p in composed]
    for before, after in zip(passes, composed):
        masked = copy.deepcopy(after)
        for old, new in zip(before.get('bindings', []), masked.get('bindings', [])):
            new['after'] = old['after']
        assert masked == before, 'Composition altered a field outside the final binding target'
    passed('all-binding-counts-material-graphs-meshes-flags-and-report-fields-retained')

    expected = base.expected_witness(original, passes)
    base.verify_witness(expected, final, passes)
    assert json.dumps(passes, sort_keys=True) == input_bytes
    passed('real-native-final-witness-matches-full-original-pass-chain')

    fixture = [{'bindings': [{'actor': 'Actor', 'component': 'Component', 'slot': 0, 'before': 'Original', 'after': base.NAMESPACE + '/A'}]},
               {'bindings': [{'actor': 'Actor', 'component': 'Component', 'slot': 0, 'before': base.NAMESPACE + '/A', 'after': base.NAMESPACE + '/B'}]},
               {'bindings': [{'actor': 'Actor', 'component': 'Component', 'slot': 0, 'before': base.NAMESPACE + '/B', 'after': base.NAMESPACE + '/C'},
                             {'actor': 'Actor', 'component': 'Other', 'slot': 0, 'before': 'OtherOriginal', 'after': base.NAMESPACE + '/Independent'}]}]
    three, hops = complete.composed_verification_reports(fixture)
    assert [p['bindings'][0]['after'] for p in three] == [base.NAMESPACE + '/C'] * 3
    assert [(r['fromPass'], r['toPass']) for r in hops] == [(0, 1), (1, 2)]
    assert three[2]['bindings'][1]['after'] == base.NAMESPACE + '/Independent'
    passed('three-hop-final-target-and-independent-component-remain-distinct')

    broken = copy.deepcopy(fixture); broken[1]['bindings'][0]['before'] = 'UnrelatedMaterial'
    rejects('broken-before-versus-previous-after-chain', lambda: complete.composed_verification_reports(broken))
    duplicate = copy.deepcopy(fixture); duplicate[0]['bindings'].append(copy.deepcopy(duplicate[0]['bindings'][0]))
    rejects('duplicate-actor-component-slot-within-one-stage', lambda: complete.composed_verification_reports(duplicate))
    for foreign in ['/Game/Brezi/Photoreal/Foreign', '/Game/Brezi/VisualUpgradeForeign/Asset']:
        bad = copy.deepcopy(fixture); bad[0]['bindings'][0]['after'] = foreign
        rejects('foreign-owned-namespace-' + foreign.split('/')[-2], lambda bad=bad: complete.composed_verification_reports(bad))

    for field, value in [('actor', '/UnknownActor'), ('component', '/UnknownComponent'), ('slot', 999999)]:
        bad = copy.deepcopy(passes); bad[0]['bindings'][0][field] = value
        rejects('unknown-material-binding-' + field, lambda bad=bad: base.expected_witness(original, bad))
    for index, stage in enumerate(passes):
        if not stage.get('bindings'):
            continue
        bad = copy.deepcopy(passes); bad[index]['bindings'].pop()
        rejects('missing-binding-stage-' + str(index), lambda bad=bad: base.verify_witness(base.expected_witness(original, bad), final, bad))
    for mutate, label in [(lambda data: data.pop(next(iter(expected))), 'protected-actor-deletion'),
                          (lambda data: data[next(iter(expected))]['components'][0].update(path='/UnexpectedComponent'), 'protected-component-delta')]:
        changed = copy.deepcopy(final); mutate(changed)
        rejects(label, lambda changed=changed: base.verify_witness(expected, changed, passes))
    additions = [(index, path) for index, stage in enumerate(passes) for path in stage.get('addedActors', [])]
    assert additions
    changed = copy.deepcopy(final); changed[additions[0][1]]['tags'] = []
    rejects('added-visual-actor-without-ownership-tag', lambda: base.verify_witness(expected, changed, passes))
    duplicate = copy.deepcopy(passes); duplicate[additions[0][0]]['addedActors'].append(additions[0][1])
    rejects('duplicate-added-visual-actor-count', lambda: base.verify_witness(expected, final, duplicate))

    # Exercise the original interior verifier against every retained graph even
    # when a binding now ends at a later pass's material. No Unreal calls occur.
    interior = load('visual-upgrade-interior.py')
    interior_report = composed[0]
    assets, metadata, graph_reads, actor_components = {}, {}, [], {}

    class Asset:
        def __init__(self, path, graph=None): self.path, self.graph = path, graph
        def get_path_name(self): return self.path

    class Component:
        def __init__(self, path): self.path, self.materials = path, {}
        def get_path_name(self): return self.path
        def get_material(self, slot): return self.materials.get(slot)

    class Actor:
        def __init__(self, path, components): self.path, self.components = path, components
        def get_path_name(self): return self.path
        def get_components_by_class(self, cls): return self.components

    for entry in interior_report['materials']:
        for path, graph in [(entry['source'], entry['beforeGraph']), (entry['asset'], entry['afterGraph'])]:
            assets[path] = Asset(path, copy.deepcopy(graph))
        metadata[entry['asset']] = {'BreziGeneratedBy': interior.OWNER, 'BreziVisualUpgradeInteriorRecipe': json.dumps(entry['recipe'], sort_keys=True)}
    for binding in interior_report['bindings']:
        components = actor_components.setdefault(binding['actor'], {})
        component = components.setdefault(binding['component'], Component(binding['component']))
        component.materials[binding['slot']] = assets.get(binding['after'], Asset(binding['after']))
    actors = SimpleNamespace(get_all_level_actors=lambda: [Actor(path, list(components.values())) for path, components in actor_components.items()])
    library = SimpleNamespace(load_asset=lambda path: assets.get(path), get_metadata_tag=lambda asset, key: metadata[asset.path][key])
    u = SimpleNamespace(StaticMeshComponent=object, EditorAssetLibrary=library)
    def graph_snapshot(u, asset):
        graph_reads.append(asset.path)
        return asset.graph
    interior.graph_snapshot = graph_snapshot
    result = interior.verify(u, actors, interior_report)
    assert result['materialCount'] == 15 and result['bindingCount'] == 289
    assert len(graph_reads) == 30 and set(graph_reads) == {p for entry in interior_report['materials'] for p in [entry['source'], entry['asset']]}
    passed('original-interior-verifier-reads-all-thirty-source-and-owned-graphs-and-289-final-bindings')
    for field in ['source', 'asset']:
        path = interior_report['materials'][0][field]
        preserved = copy.deepcopy(assets[path].graph); assets[path].graph = {'corrupted': True}
        rejects('retained-interior-' + field + '-graph-corruption', lambda: interior.verify(u, actors, interior_report))
        assets[path].graph = preserved

    textiles = load('visual-upgrade-textiles.py')
    textile_report = composed[3]
    textiles.snapshot_helper = lambda: lambda u, asset: asset.graph
    textile_assets = {}
    for entry in textile_report['materials']:
        textile_assets[entry['source']] = Asset(entry['source'], entry['beforeGraph'])
        textile_assets[entry['asset']] = Asset(entry['asset'], entry['afterGraph'])
    tentry = textile_report['materials'][0]
    textile_library = SimpleNamespace(load_asset=lambda path: textile_assets.get(path), get_metadata_tag=lambda asset, key: {
        'BreziGeneratedBy': textiles.OWNER, 'BreziVisualUpgradeBeddingRecipe': json.dumps(tentry['recipe'], sort_keys=True)}[key])
    tu = SimpleNamespace(EditorAssetLibrary=textile_library)
    empty_actors = SimpleNamespace(get_all_level_actors=lambda: [])
    for field in ['bindings', 'materials', 'meshes']:
        bad = copy.deepcopy(textile_report); bad[field].pop()
        rejects('native-textile-verifier-rejects-missing-' + field + '-count', lambda bad=bad: textiles.verify(tu, empty_actors, bad))

    composed[0]['materials'][0]['recipe']['mutated'] = True
    composed[0]['bindings'][0]['before'] = 'MUTATED'
    assert json.dumps(passes, sort_keys=True) == input_bytes
    assert {str(path): sha(path) for path in protected} == initial
    passed('nested-composition-copies-and-source-native-fixtures-remain-immutable')
    return {'status': 'seven-pass-composition-independent-cpu-audit-validated', 'masterSourceSha256': initial[str(SCRIPTS / 'visual-upgrade-complete-import.py')],
            'nativeReportSha256': initial[str(report_path)], 'fixtureDirectory': str(directory), 'passCount': len(passes),
            'bindingCount': sum(n for n, _ in counts), 'materialGraphCount': sum(n for _, n in counts), 'supersessionCount': len(supersessions),
            'cases': tests, 'nativeRendererStarted': False, 'sourceArtifactsEdited': False,
            'scope': 'Real report/witness hashes and independent positive/negative chain, count, ownership and immutability checks. Original stage verifier coverage exercised with mocked graph reads. Native import and graph implementation remain separately evidenced by the original unedited native report.'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--fixture', default='output/unreal/visual-upgrade-20261008-r4')
    parser.add_argument('--output')
    args = parser.parse_args()
    proof = run((ROOT / args.fixture).resolve())
    if args.output:
        with (ROOT / args.output).resolve().open('x') as file:
            file.write(json.dumps(proof, indent=2) + '\n')
    print(json.dumps(proof, indent=2))
