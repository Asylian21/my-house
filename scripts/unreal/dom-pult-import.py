"""Rebind just the R17 wood store roof using its existing anthracite material."""
from copy import deepcopy
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_fittings as fittings
import dom_side_approach as side

visual = fittings.sibling('visual-upgrade-import')
require = visual.require
NAMESPACE = visual.NAMESPACE + '/Dom2/Pult'
R17_MAP = '6f32c7b003f3b0b3fdbfd1f33793f8783a0f35bd869fe335906829246791f3cb'
MODEL = 'assets/drevnik/model.json'


def revise(u, actors, levels, out, content, baseline, original):
    files = [Path(__file__).name, 'dom-drevnik-export.mjs', 'dom-woodcourt-import.py', 'dom_side_approach.py',
             'dom_fittings.py', 'dom_fittings_geometry.py', 'visual-upgrade-import.py', 'performance-optimize.py',
             'performance_scene_policy.py']
    pins = {f: visual.sha(HERE/f) for f in files}
    data = json.loads((out/MODEL).read_bytes())
    require(all(visual.sha(visual.ROOT/k) == v for k, v in data['sources'].items()), 'Stale wood store geometry')
    part = fittings.sibling('dom-woodcourt-import').batch(data['parts']['Roof'])
    bindings = fittings.verify(u)
    actor, = [a for a in actors.get_all_level_actors() if a.get_actor_label() == 'Dom / Drevník / Roof']
    path = actor.get_path_name()
    c = actor.get_component_by_class(u.StaticMeshComponent)
    shell, steel = c.get_editor_property('static_mesh'), c.get_material(0)
    require(shell.get_path_name() == visual.NAMESPACE + '/Dom2/Drevnik/SM_Roof.SM_Roof'
            and steel.get_name() == 'M_WoodStoreAnthracite', 'Wrong donor roof')
    roof = fittings.create_mesh(u, NAMESPACE, shell, 'Roof', part, steel)
    actor.modify()
    c.modify()
    require(c.set_static_mesh(roof), 'Cannot install canopy')
    c.set_material(0, steel)
    expected = deepcopy(original)
    expected[path]['components'][0]['mesh'] = roof.get_path_name()
    detail = dict(actor=path, mesh=roof.get_path_name(), triangles=len(part.tris))
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True), 'Cannot save canopy')
    visual.verify_witness(expected, visual.witness(u, actors), [])
    del c, actor, roof, shell, steel
    require(levels.save_current_level(), 'Cannot save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP), 'Cannot reload Dom')
    after = visual.witness(u, actors)
    visual.verify_witness(expected, after, [])
    visual.save(out/'dom2-reloaded-witness.json', after)
    require(fittings.verify(u) == bindings and bindings['verifiedActors'] == 537, 'Changed fittings')

    saved, = [a for a in actors.get_all_level_actors() if a.get_path_name() == path]
    c = saved.get_component_by_class(u.StaticMeshComponent)
    center, extent, _ = u.SystemLibrary.get_component_bounds(c)
    bounds = {key: [getattr(center, i)+sign*getattr(extent, i) for i in 'xyz']
              for key, sign in [('min', -1), ('max', 1)]}
    visual.save(out/'pult-bounds.json', {path: bounds})
    dynamic, points = side._mesh(u, c.get_editor_property('static_mesh'))
    _, tris, _ = u.GeometryScript_MeshQueries.get_all_triangle_indices(dynamic, False)
    faces = [(v.x, v.y, v.z) for v in u.GeometryScript_List.convert_triangle_list_to_array(tris)]
    require(len(faces) == len(part.tris), 'Missing roof triangles after reload')
    visual.save(out/'pult-reloaded.json', dict(points=points, faces=faces))

    final = visual.inventory(content)
    changes = sorted([visual.MAP_FILE, NAMESPACE.removeprefix('/Game/') + '/SM_Roof.uasset'])
    require(not baseline.keys()-final.keys() and sorted(k for k in final if baseline.get(k) != final[k]) == changes,
            'Unexpected asset change')
    require(all(visual.sha(HERE/f) == h for f, h in pins.items()), 'Source changed during execution')
    visual.save(out/'visual-import-report.json', dict(
        schemaVersion=1, activeDesign='C/B/B', streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated', nativeProcessId=os.getpid(), savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True, pipelineFiles=pins,
        baselineContentHashes=baseline, finalContentHashes=final, changedAssets=changes,
        sourceMapSha256=final[visual.MAP_FILE], verifiedOriginalActors=len(original), verifiedReloadedActors=len(after),
        addedActors=[], removedActors=[], changedActors=[path], bindings=bindings,
        witnesses={name: visual.sha(out/name) for name in ('visual-baseline-witness.json', 'dom2-reloaded-witness.json',
                   MODEL, 'pult-bounds.json', 'pult-reloaded.json')},
        passes=[dict(kind='pult', geometry=dict(Roof=detail))], generatedAt=datetime.now(timezone.utc).isoformat()))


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
    require(baseline[visual.MAP_FILE] == R17_MAP and visual.inventory(content) == baseline
            and not (out/'visual-package.json').exists() and not any(p.startswith(prefix) for p in baseline),
            'Expected an untouched R17 donor')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6834, 'Incomplete R17 scene')
    visual.audit(u, actors, out, original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') != '1':
        revise(u, actors, levels, out, content, baseline, original)


if __name__ == '__main__':
    main()
