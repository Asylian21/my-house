"""Fit V1 and V2 to an isolated R30 map without changing the walking or controls data."""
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
import dom_extract as extract

visual = fittings.sibling('visual-upgrade-import')
require = visual.require
FOLDER = visual.NAMESPACE + '/Dom2/Extract'
MAP = '45034f7413a33694f5738705c2a9e9e8f8e8f44f0b3d47b60e50b98ae5dfb055'
DONOR = '0e59beb74b3227b76b063b1f56072c97a0e99ff88acbef9265bd84363f4d5ac3'
VIEWS = 'Data/viewpoints.json'
TAG = 'BreziVisualUpgrade20261008'


def install(u, actors, expected, batches):
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    shell, = [scene[p].get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
              for p, r in expected.items() if r['label'].startswith('DOM_00199 · ')]
    # R12/R19 modelled sleeves on continuous wall faces. Hiding the complete
    # old duct also removes both trim rings and the old hood on the east wall.
    hidden, materials = [], {}
    for finish in ('Zinc', 'Cloud', 'Charcoal', 'Porcelain'):
        tag = 'DomKitchenAir=' + ('Split' if finish == 'Porcelain' else 'Duct') + finish
        path, = [p for p, row in expected.items() if tag in row['tags']]
        row = expected[path]
        part, = row['components']
        actor = scene[path]
        c = actor.get_component_by_class(u.StaticMeshComponent)
        materials[finish] = c.get_material(0)
        require(materials[finish] and not row['hidden'] and part['visible'] and not part['hiddenInGame']
                and 'NO_COLLISION' in part['collision'], 'Unexpected R30 finish ' + tag)
        if finish == 'Porcelain':
            continue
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
        actor = fittings.spawn(u, actors, key, batch, mesh, material)
        actor.set_folder_path('Brezi/Interior/Extract')
        actor.set_editor_property('tags', [TAG, 'ExtractPart=' + key])
        geometry[key] = dict(actor=actor.get_path_name(), mesh=mesh.get_path_name(),
                             material=material.get_path_name(), triangles=len(batch.tris),
                             bounds=[[fn(p[i] for p in batch.vertices) for i in range(3)] for fn in (min, max)])
    return dict(kind='extract', hidden=hidden, geometry=geometry)


def revise(u, actors, levels, out, baseline, original):
    content = out/'Project/BreziTwin/Content'
    files = {Path(__file__).name, 'dom_extract.py', 'dom-extract-views.json', 'dom_kitchen_air.py',
             'dom-joinery-import.py', 'dom_side_approach.py', 'dom_fittings.py', 'dom_fittings_geometry.py',
             'visual-upgrade-import.py', 'performance-optimize.py', 'interior-textiles-utility.py',
             *extract.h.PIPELINE_FILES}
    pins = {k: visual.sha(HERE/k) for k in sorted(files)}
    sources = {'lib/kitchen-air.json': visual.sha(extract.SOURCE)}
    expected = deepcopy(original)
    result = install(u, actors, expected, extract.build())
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
    extra = json.loads((HERE/'dom-extract-views.json').read_bytes())
    require(len(extra) == 4 and len(cameras['views']) == 86 and
            len({v['id'] for v in cameras['views']+extra}) == 90, 'Unexpected views')
    # Keep shortcuts and menu labels while following the new route to the east.
    by_id = {v['id']: v for v in cameras['views']+extra}
    for previous, current in (('hood-duct','hood-path'), ('hood-outlet','exhaust-east')):
        for field in ('eyeCm', 'targetCm', 'horizontalFovDegrees'):
            by_id[previous][field] = by_id[current][field]
    cameras['views'].extend(extra)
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
            and clone['packageReceiptSha256'] == DONOR, 'Expected isolated R30')
    baseline = clone['sourceHashes']['Content']
    require(visual.inventory(project/'Content') == baseline and baseline[visual.MAP_FILE] == MAP
            and not (out/'visual-package.json').exists() and not (out/'final-geometry').exists(),
            'Expected clean R30 content')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Cannot load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6913, 'Incomplete donor')
    visual.audit(u, actors, out, original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') != '1':
        revise(u, actors, levels, out, baseline, original)


if __name__ == '__main__':
    main()
