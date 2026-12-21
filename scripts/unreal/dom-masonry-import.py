"""Rebind just the interior plaster and its collision surface on the R23 K1."""
from copy import deepcopy
from datetime import datetime, timezone
import json
from math import isfinite
import os
from pathlib import Path
import shutil
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_core as core
import dom_fittings as fittings
import dom_side_approach as side

tools = fittings.sibling('dom-rooms-import')
visual, require = tools.visual, tools.require
NAMESPACE = visual.NAMESPACE + '/Dom2/Masonry'
R23_MAP = 'ea256e8404772f10b03004ed8fed6ba3068e2a4c04710ee7054576ce2cb73a50'
R23_PACKAGE = 'bed8afa1861c0b81471694d60484e8a923e854918985c6c4d87f1b477c96cf52'
SOURCES = ['lib/kylie-xtra.ts', 'lib/kylie-geometry.ts', 'lib/twin-render-frame.ts',
           'lib/kylie-masonry.ts', 'scripts/unreal/dom-chimney-export.mjs']


def rebuild(u, actors, expected, model):
    actor, = [a for a in actors.get_all_level_actors() if a.actor_has_tag('K1Part=Chase')]
    path = actor.get_path_name()
    c = actor.get_component_by_class(u.StaticMeshComponent)
    shell, plaster = c.get_editor_property('static_mesh'), c.get_material(0)
    require(shell.get_name() == 'ChimneyChase_LOD0' and plaster.get_name() == 'M_plaster_7b4d86c8d8'
            and model['finish'] == 'plaster', 'Unexpected R23 pier')
    points, indices = model['verticesCm'], model['indices']
    require(len(points) == len(model['uvs']) > 0 and len(indices) > 0 and len(indices) % 3 == 0
            and all(len(p) == 3 and all(map(isfinite, p)) for p in points)
            and all(0 <= i < len(points) for i in indices), 'Invalid plaster surface')
    bounds = [[op(p[i] for p in points) for i in range(3)] for op in (min, max)]
    require(bounds == [[634.3, -823.5, 0], [684, -782.9, 376.2]], 'Pier must meet the window reveal')
    batch = fittings.geo.Batch(collision=True)
    batch.vertices = points
    batch.uv = model['uvs']
    batch.tris = [tuple(indices[i:i+3]) for i in range(0, len(indices), 3)]
    batch.colors = [(1., 1., 1., 1.)] * len(points)
    mesh = fittings.create_mesh(u, NAMESPACE, shell, 'Chase', batch, plaster)
    actor.modify()
    c.modify()
    require(c.set_static_mesh(mesh), 'Cannot install plaster surface')
    c.set_material(0, plaster)
    expected[path]['components'][0]['mesh'] = mesh.get_path_name()
    return dict(actors=[path], mesh=mesh.get_path_name(), material=plaster.get_path_name(),
                bounds=bounds, triangles=len(batch.tris))


def metadata(out, content):
    final = out/'final-geometry'
    final.mkdir(exist_ok=False)
    for name in ('scene.json', 'hidden-collision.json', 'walking.json'):
        shutil.copyfile(out/'geometry'/name, final/name)
    path = content/core.VIEWS
    doc = json.loads(path.read_bytes())
    views = {v['id']: v for v in doc['views']}
    require(len(views) == len(doc['views']) == 68, 'Expected all R23 views')
    for key in ('eyeCm', 'targetCm'):
        views['living-kylie'][key] = list(views['living-plewa'][key])
        for name in ('living-fire', 'living-plinth'):
            views[name][key][1] += 28.5
    visual.save(path, doc)
    return dict(views=['living-kylie', 'living-fire', 'living-plinth'])


def revise(u, actors, levels, out, content, baseline, original):
    files = [Path(__file__).name, 'dom-rooms-import.py', 'dom-core-import.py', 'dom_core.py',
             'dom_side_approach.py', 'dom_fittings.py', 'dom_fittings_geometry.py',
             'visual-upgrade-import.py', 'performance-optimize.py', 'performance_scene_policy.py']
    pins = {k: visual.sha(HERE/k) for k in files}
    sources = {k: visual.sha(visual.ROOT/k) for k in SOURCES}
    export = json.loads((out/'chimney.json').read_bytes())
    require(export['schemaVersion'] == 1 and export['sourceHashes'] == sources
            and export['product']['finish'] == dict(width=497, depth=400, extension=97), 'Stale K1 export')
    bindings = fittings.verify(u)
    expected = deepcopy(original)
    detail = rebuild(u, actors, expected, export['meshes']['Chase'])
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
            'Cannot save plaster')
    visual.verify_witness(expected, visual.witness(u, actors), [])
    require(levels.save_current_level(), 'Cannot save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP), 'Cannot reload Dom')
    after = visual.witness(u, actors)
    visual.verify_witness(expected, after, [])
    visual.save(out/'dom2-reloaded-witness.json', after)
    visual.save(out/'chimney-after.json', tools.measure(u, actors))
    require(fittings.verify(u) == bindings and bindings['verifiedActors'] == 537, 'Changed fitting inventory')
    saved, = [a for a in actors.get_all_level_actors() if a.get_path_name() in detail['actors']]
    mesh = saved.get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
    body = mesh.get_editor_property('body_setup')
    require(body.get_editor_property('collision_trace_flag') == u.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE
            and not body.get_editor_property('never_needs_cooked_collision_data'), 'Missing K1 collision')
    dynamic, points = side._mesh(u, mesh)
    _, tris, _ = u.GeometryScript_MeshQueries.get_all_triangle_indices(dynamic, False)
    faces = [(v.x, v.y, v.z) for v in u.GeometryScript_List.convert_triangle_list_to_array(tris)]
    require(len(faces) == detail['triangles'], 'Missing surface triangles')
    visual.save(out/'chimney-reloaded.json', dict(points=points, faces=faces))
    views = metadata(out, content)
    final = visual.inventory(content)
    changed = sorted([visual.MAP_FILE, core.VIEWS, NAMESPACE.removeprefix('/Game/')+'/SM_Chase.uasset'])
    require(not baseline.keys()-final.keys() and sorted(f for f,h in final.items() if baseline.get(f)!=h) == changed,
            'Unexpected authoring change')
    require(all(visual.sha(HERE/k) == h for k,h in pins.items())
            and all(visual.sha(visual.ROOT/k) == h for k,h in sources.items()), 'Inputs changed while editing')
    visual.save(out/'visual-import-report.json', dict(
        schemaVersion=1, activeDesign='C/B/B', streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated', nativeProcessId=os.getpid(), savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True, pipelineFiles=pins,
        baselineContentHashes=baseline, finalContentHashes=final, changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE], verifiedOriginalActors=len(original), verifiedReloadedActors=len(after),
        addedActors=[], removedActors=[], changedActors=detail['actors'], bindings=bindings, productHashes=sources,
        witnesses={name: visual.sha(out/name) for name in ('visual-baseline-witness.json', 'dom2-reloaded-witness.json',
                   'chimney-before.json', 'chimney-after.json', 'chimney-reloaded.json', 'chimney.json')},
        passes=[dict(kind='masonry', geometry=dict(Chase=detail), metadata=views)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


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
    prefix = NAMESPACE.removeprefix('/Game/')+'/'
    require(clone['packageReceiptSha256'] == R23_PACKAGE and baseline[visual.MAP_FILE] == R23_MAP
            and visual.inventory(content) == baseline and not (out/'visual-package.json').exists()
            and not any(p.startswith(prefix) for p in baseline), 'Expected an untouched R23 donor')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6843, 'Incomplete R23 scene')
    visual.audit(u, actors, out, original)
    visual.save(out/'chimney-before.json', tools.measure(u, actors))
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') != '1':
        revise(u, actors, levels, out, content, baseline, original)


if __name__ == '__main__':
    main()
