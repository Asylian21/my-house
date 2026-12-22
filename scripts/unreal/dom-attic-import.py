"""Conceal V1 and V2 above the ceilings of an isolated R31 copy."""
from copy import deepcopy
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_fittings as fittings
import dom_attic as attic

visual = fittings.sibling('visual-upgrade-import')
require = visual.require
FOLDER = visual.NAMESPACE + '/Dom2/Attic'
MAP = '2a2a329e486b279968edde8cc577338cb959428312b54c2ee4f0250f9339557f'
DONOR = '82c36c4e3c7db6685d859a67d336fff62d7f7361b04346a535b3f1b6430ba7b1'
VIEWS = 'Data/viewpoints.json'
TAG = 'BreziVisualUpgrade20261008'


def install(u, actors, expected, batches):
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    shell, = [scene[p].get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
              for p, r in expected.items() if r['label'].startswith('DOM_00199 · ')]
    # Keep the original R31 assets and actors available for audit. The original
    # terminals sit on continuous exterior surfaces, so no wall patches are needed.
    hidden, materials = [], {}
    old = [(p, tag[12:]) for p, r in expected.items() for tag in r['tags'] if tag.startswith('ExtractPart=')]
    require(len(old) == 11 and {key for _,key in old} == set(attic.extract.FINISHES), 'Unexpected R31 geometry')
    for path, key in old:
        row = expected[path]
        part, = row['components']
        actor = scene[path]
        c = actor.get_component_by_class(u.StaticMeshComponent)
        finish = attic.extract.FINISHES[key]
        material = c.get_material(0)
        require(material and material.get_name() == 'M_Core' + finish and not row['hidden'] and
                part['visible'] and not part['hiddenInGame'] and 'NO_COLLISION' in part['collision'],
                'Unexpected R31 duct ' + key)
        materials[finish] = material
        actor.modify()
        c.modify()
        actor.set_actor_hidden_in_game(True)
        c.set_visibility(False)
        c.set_hidden_in_game(True)
        row['hidden'] = part['hiddenInGame'] = True
        part['visible'] = False
        hidden.append(path)

    geometry = {}
    for key, batch in batches.items():
        material = materials[batch.material]
        mesh = fittings.create_mesh(u, FOLDER, shell, key, batch, material)
        actor = fittings.spawn(u, actors, "Attic " + key, batch, mesh, material)
        actor.set_folder_path('Brezi/Interior/Attic')
        actor.set_editor_property('tags', [TAG, 'AtticPart=' + key])
        geometry[key] = dict(actor=actor.get_path_name(), mesh=mesh.get_path_name(),
                             material=material.get_path_name(), triangles=len(batch.tris),
                             bounds=[[fn(p[i] for p in batch.vertices) for i in range(3)] for fn in (min, max)])
    return dict(kind='attic', hidden=hidden, geometry=geometry)


def revise(u, actors, levels, out, baseline, original):
    content = out/'Project/BreziTwin/Content'
    files = {Path(__file__).name, 'dom_attic.py', 'dom_extract.py', 'dom-attic-views.json', 'dom_kitchen_air.py',
             'dom-joinery-import.py', 'dom_side_approach.py', 'dom_fittings.py', 'dom_fittings_geometry.py',
             'visual-upgrade-import.py', 'performance-optimize.py', 'interior-textiles-utility.py',
             *attic.h.PIPELINE_FILES}
    pins = {k: visual.sha(HERE/k) for k in sorted(files)}
    sources = {'lib/kitchen-air.json': visual.sha(attic.SOURCE)}
    expected = deepcopy(original)
    result = install(u, actors, expected, attic.build())
    added = [m['actor'] for m in result['geometry'].values()]
    require(u.EditorAssetLibrary.save_directory(FOLDER, only_if_is_dirty=True, recursive=True), 'Cannot save vents')
    live = visual.witness(u, actors)
    require(len(added) == len(set(added)) and set(live)-set(original) == set(added), 'Unexpected new actor')
    visual.verify_witness(expected, {p: r for p, r in live.items() if p in original}, [])
    for path in added:
        c, = live[path]['components']
        require(not live[path]['hidden'] and c['visible'] and not c['hiddenInGame'] and not c['navigation']
                and 'NO_COLLISION' in c['collision'] and 'STATIC' in c['mobility'], 'Unexpected vent ' + path)
    require(levels.save_current_level(), 'Cannot save map')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP), 'Cannot reload map')
    after = visual.witness(u, actors)
    visual.verify_witness(live, after, [])
    visual.save(out/'dom2-reloaded-witness.json', after)
    fittings.sibling('dom-joinery-import').verify_meshes(u, actors, result['geometry'])

    cameras = json.loads((content/VIEWS).read_bytes())
    replacements = json.loads((HERE/'dom-attic-views.json').read_bytes())
    by_id = {v['id']: v for v in cameras['views']}
    targets = {'hood-duct', 'hood-outlet', 'hood-path', 'sanitary-wc', 'sanitary-bath', 'exhaust-east'}
    require(len(by_id) == len(cameras['views']) == 90 and len(replacements) == len(targets)
            and {v['id'] for v in replacements} == targets <= by_id.keys(), 'Unexpected views')
    for v in replacements:
        for field in ('eyeCm', 'targetCm', 'horizontalFovDegrees'):
            by_id[v['id']][field] = v[field]
    visual.save(content/VIEWS, cameras)
    bindings = fittings.verify(u)
    require(bindings['verifiedActors'] == 543 and bindings['verifiedSwitches'] == 15, 'Unexpected bindings')
    final_inputs = out/'final-geometry'
    final_inputs.mkdir(exist_ok=False)
    for name in ('scene.json', 'hidden-collision.json', 'walking.json'):
        source = out/'geometry'/name if name == 'scene.json' else content/'Data'/name
        shutil.copyfile(source, final_inputs/name)
    final = visual.inventory(content)
    folder = FOLDER.removeprefix('/Game/') + '/'
    assets = {folder+'SM_'+key+'.uasset' for key in result['geometry']}
    changed = sorted(assets | {VIEWS, visual.MAP_FILE})
    actual = sorted(k for k, v in final.items() if baseline.get(k) != v)
    require(not baseline.keys()-final.keys() and actual == changed,
            'Unexpected authoring change ' + str(set(actual) ^ set(changed)))
    visual.save(out/'visual-import-report.json', dict(
        schemaVersion=1, activeDesign='C/B/B', streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated', nativeProcessId=os.getpid(), savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True, pipelineFiles=pins, productHashes=sources,
        baselineContentHashes=baseline, finalContentHashes=final, changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE], verifiedOriginalActors=len(original), verifiedReloadedActors=len(after),
        addedActors=added, removedActors=[], changedActors=result['hidden'], bindings=bindings,
        witnesses={name: visual.sha(out/name) for name in ('visual-baseline-witness.json', 'dom2-reloaded-witness.json')},
        passes=[result], generatedAt=datetime.now(timezone.utc).isoformat()))


def main():
    import unreal as u
    out = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = out/'Project/BreziTwin'
    clone = json.loads((out/'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project
            and clone['project'] == str(project) and Path(clone['sourceProject']) != project
            and clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000
            and clone['packageReceiptSha256'] == DONOR, 'Expected isolated R31')
    baseline = clone['sourceHashes']['Content']
    require(visual.inventory(project/'Content') == baseline and baseline[visual.MAP_FILE] == MAP
            and not (out/'visual-package.json').exists() and not (out/'final-geometry').exists(),
            'Expected clean R31 content')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Cannot load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6924, 'Incomplete donor')
    visual.audit(u, actors, out, original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') != '1':
        revise(u, actors, levels, out, baseline, original)


if __name__ == '__main__':
    main()
