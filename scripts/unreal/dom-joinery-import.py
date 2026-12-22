"""Fit the microwave and guest vanity in an isolated copy of the R29 map."""
from copy import deepcopy
from datetime import datetime, timezone
import json
from math import dist
import os
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_fittings as fittings
import dom_side_approach as side

visual = fittings.sibling('visual-upgrade-import')
require = visual.require
FOLDER = visual.NAMESPACE + '/Dom2/Joinery'
MAP = '8f407ef94f9395d5796255a447df876ba6426284f54b416c2254be5b5a395343'
DONOR = '76e5340c9d67e8f3119a0c8e2f91b598318c0f7928560c3b231da07e63443217'
VIEWS = 'Data/viewpoints.json'


def verify_meshes(u, actors, geometry):
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    for key, spec in geometry.items():
        c = scene[spec['actor']].get_component_by_class(u.StaticMeshComponent)
        mesh = c.get_editor_property('static_mesh')
        dynamic, points = side._mesh(u, mesh)
        require(mesh.get_path_name() == spec['mesh'] and c.get_material(0).get_path_name() == spec['material']
                and dynamic.get_triangle_count() == spec['triangles'] and mesh.get_num_triangles(0) == spec['triangles']
                and all(dist([op(p[i] for p in points) for i in range(3)], bound) < .02
                        for op, bound in zip((min, max), spec['bounds'])), 'Saved mesh differs ' + key)


def revise(u, actors, levels, out, baseline, original):
    import dom_appliance_stack as stack
    import dom_guest_wc as wc
    content = out / 'Project/BreziTwin/Content'
    pins = {k: visual.sha(HERE/k) for k in [Path(__file__).name, 'dom-joinery-views.json', 'dom_appliance_stack.py',
            'dom_guest_wc.py', 'interior-review-service.py', 'dom-rooms-import.py', 'dom_side_approach.py', 'dom_fittings.py',
            'dom_fittings_geometry.py', 'dom_core.py', 'dom_exterior.py', 'visual-upgrade-exterior.py',
            'visual-upgrade-import.py', 'performance-optimize.py']}
    sources = {k: visual.sha(visual.ROOT/k) for k in ('lib/kitchen-appliance-stack.json', 'lib/guest-wc.json')}
    expected = deepcopy(original)
    # Both modules edit the same fittings file, so preserve the first set of edits.
    kitchen = stack.adjust(u, actors, expected, content, FOLDER)
    vanity = wc.author(u, actors, expected, content, FOLDER)
    geometry = {**kitchen['geometry'], **vanity['geometry']}
    lights = vanity['lights']
    moving = kitchen['moving'] + vanity['moving']
    added = [m['actor'] for m in geometry.values() if m['actor'] not in original] + lights
    changed = [p for part in (kitchen, vanity) for field in ('hidden', 'moved', 'replaced')
               for p in part.get(field, [])]
    require(set(changed) == {p for p in original if original[p] != expected[p]}, 'Unaccounted donor changes')
    require(u.EditorAssetLibrary.save_directory(FOLDER, only_if_is_dirty=True, recursive=True), 'Cannot save joinery')
    live = visual.witness(u, actors)
    # Validate additions separately. Only the moving fronts may affect collision.
    require(len(added) == len(set(added)) and set(live) - set(original) == set(added), 'Unexpected new actor')
    visual.verify_witness(expected, {p: r for p, r in live.items() if p in original}, [])
    for path in added:
        row = live[path]
        require(not row['hidden'] and row['components'], 'Missing new actor ' + path)
        for c in row['components']:
            if 'collision' in c:
                require(not c['navigation'] and ('NO_COLLISION' in c['collision'] or
                        (path in moving and 'QUERY_ONLY' in c['collision'])), 'Unexpected collision ' + path)
    require(levels.save_current_level(), 'Cannot save map')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP), 'Cannot reload map')
    after = visual.witness(u, actors)
    visual.verify_witness(live, after, [])
    visual.save(out/'dom2-reloaded-witness.json', after)
    verify_meshes(u, actors, geometry)

    cameras = json.loads((content/VIEWS).read_bytes())
    extra = json.loads((HERE/'dom-joinery-views.json').read_bytes())
    require(len(cameras['views']) == 82 and len({v['id'] for v in cameras['views']+extra}) == 86, 'Unexpected views')
    cameras['views'].extend(extra)
    visual.save(content/VIEWS, cameras)
    bindings = fittings.verify(u)
    require(bindings['verifiedActors'] == 543, 'Unexpected moving parts')
    final_inputs = out/'final-geometry'
    final_inputs.mkdir(exist_ok=False)
    for name in ('scene.json', 'hidden-collision.json', 'walking.json'):
        source = out/'geometry'/name if name == 'scene.json' else content/'Data'/name
        shutil.copyfile(source, final_inputs/name)
    final = visual.inventory(content)
    folder = FOLDER.removeprefix('/Game/') + '/'
    assets = {folder+'SM_'+key+'.uasset' for key in geometry}
    changed_files = sorted(assets | {VIEWS, visual.MAP_FILE, *kitchen['changedData'], *vanity['changedData'],
                                      *kitchen.get('assets', []), *vanity.get('assets', [])})
    actual = sorted(k for k, v in final.items() if baseline.get(k) != v)
    require(not baseline.keys()-final.keys() and actual == changed_files,
            'Unexpected authoring change ' + str(set(actual) ^ set(changed_files)))
    visual.save(out/'visual-import-report.json', dict(
        schemaVersion=1, activeDesign='C/B/B', streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated', nativeProcessId=os.getpid(), savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True, pipelineFiles=pins, productHashes=sources,
        baselineContentHashes=baseline, finalContentHashes=final, changedAssets=changed_files,
        sourceMapSha256=final[visual.MAP_FILE], verifiedOriginalActors=len(original), verifiedReloadedActors=len(after),
        addedActors=added, removedActors=[], changedActors=changed, bindings=bindings,
        witnesses={name: visual.sha(out/name) for name in ('visual-baseline-witness.json', 'dom2-reloaded-witness.json')},
        passes=[dict(kind='appliances', **kitchen), dict(kind='vanity', **vanity)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


def main():
    import unreal as u
    out = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = out/'Project/BreziTwin'
    clone = json.loads((out/'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project
            and clone['project'] == str(project) and Path(clone['sourceProject']) != project
            and clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000
            and clone['packageReceiptSha256'] == DONOR, 'Expected isolated R29')
    baseline = clone['sourceHashes']['Content']
    require(visual.inventory(project/'Content') == baseline and baseline[visual.MAP_FILE] == MAP
            and not (out/'visual-package.json').exists(), 'Expected clean R29 content')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Cannot load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6887, 'Incomplete donor')
    visual.audit(u, actors, out, original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') != '1':
        revise(u, actors, levels, out, baseline, original)


if __name__ == '__main__':
    main()
