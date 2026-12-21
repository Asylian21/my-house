"""Align K1, O8/O11 and the interactive media wall on an isolated R24 donor."""
from copy import deepcopy
from datetime import datetime, timezone
import json
from math import dist, isfinite
import os
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_core as core
import dom_fittings as fittings
import dom_side_approach as side

tools = fittings.sibling('dom-rooms-import')
visual, require = tools.visual, tools.require
NAMESPACE = visual.NAMESPACE + '/Dom2/Gable'
R24_MAP = '54e65ce22aea7775b41bf77dc2c8ace1a6bb2b836aa5c4323f947a5230b792a2'
R24_PACKAGE = '32cf553725d47d0d9417a522cd35eed27a7572674cd81b96a3623c69c58206a7'
SOURCES = ['lib/kylie-xtra.ts', 'lib/kylie-geometry.ts', 'lib/twin-render-frame.ts',
           'lib/kylie-masonry.ts', 'lib/living-gable.ts', 'lib/gable-window.ts', 'lib/twin-site.ts',
           'lib/twin-active-house.ts', 'lib/twin-roof.ts', 'lib/twin-living-layouts.ts',
           'scripts/unreal/dom-gable-export.mjs']
MESHES = {'Chase', 'Elbow', 'Trim', 'LarchWest', 'LarchWedge', 'Plaster', 'Pane', 'Bottom', 'Upright', 'Diagonal'}


def key(row):
    return next((tag for tag in row['tags'] if tag.startswith('K1Part=')), row['label'].split(' · ')[0])


def create(u, shell, name, model, material):
    points, indices = model['verticesCm'], model['indices']
    require(len(points) == len(model['uvs']) > 0 and len(indices) > 0 and len(indices) % 3 == 0
            and all(len(p) == 3 and all(map(isfinite, p)) for p in points)
            and all(0 <= i < len(points) for i in indices), 'Invalid surface '+name)
    bounds = [[op(p[i] for p in points) for i in range(3)] for op in (min, max)]
    batch = fittings.geo.Batch(collision=True)
    batch.vertices = points
    batch.uv = model['uvs']
    batch.tris = [tuple(indices[i:i+3]) for i in range(0, len(indices), 3)]
    batch.colors = [(1., 1., 1., 1.)] * len(points)
    mesh = fittings.create_mesh(u, NAMESPACE, shell, name, batch, material)
    return mesh, dict(actors=[], mesh=mesh.get_path_name(), bounds=bounds, triangles=len(batch.tris))


def move(u, actor, row, change):
    # Include the two rect lights and their editor billboards, along with
    # every visual layer, shared table collider, place setting and chair.
    before, _, scale = row['transform']
    xyz = [before[0]+change.get('dx', 0), before[1]+change.get('dy', 0), before[2]]
    size = [scale[0]*change.get('sx', 1), *scale[1:]]
    if 'mesh' in change:
        # R24 inset its glass with a scale around a translated pivot. R25
        # models the 2 mm reveal on all three edges directly in the mesh.
        xyz = [0., 0., 0.]
        size = [1., 1., 1.]
    if before == xyz and scale == size:
        return
    if row['class'] == '/Script/Engine.RectLight':
        require(len(row['components']) == 2 and change == {'dy': 3.7}, 'Unexpected lighting edit')
        actor.modify()
        require(actor.set_actor_location(u.Vector(*xyz), False, True), 'Cannot move pendant light')
        pose = tools.proof.transform(actor.get_actor_transform())
        require(dist(pose[0], xyz) < .0001 and pose[1:] == row['transform'][1:], 'Changed light orientation')
        row['transform'] = pose
        for c in row['components']:
            c['transform'][0] = pose[0]
    else:
        require(len(row['components']) == 1, 'Expected one component '+row['label'])
        tools.pose(u, actor, row, xyz, size)


def rebuild(u, actors, expected, model):
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    targets = model['targets']
    selected = {key(row): path for path, row in expected.items() if key(row) in targets}
    require(selected.keys() == targets.keys() and len(selected) == 212
            and sum(key(r) in selected for r in expected.values()) == 212, 'Gable inventory mismatch')
    shell = scene[selected['K1Part=Chase']].get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
    require(shell.get_name() == 'SM_Chase', 'Unexpected R24 pier')
    meshes, geometry = {}, {}
    for name, change in targets.items():
        path = selected[name]
        actor, row = scene[path], expected[path]
        part = change.get('mesh')
        if part:
            if part not in meshes:
                material = actor.get_component_by_class(u.StaticMeshComponent).get_material(0)
                meshes[part], geometry[part] = create(u, shell, part, model['meshes'][part], material)
            tools.install(u, actor, row, meshes[part])
            geometry[part]['actors'].append(path)
        move(u, actor, row, change)
        if name in ['DOM_%05d' % i for i in range(186,191)]:
            label = row['label'].replace('2 000 · revízia 22. 8. 2026', '1 850')
            require(row['label'] != label, 'Unexpected old O8 name')
            actor.modify()
            actor.set_actor_label(label)
            row['label'] = label
    require(geometry.keys() == MESHES, 'Missing R25 geometry')
    return geometry, [selected[name] for name in targets]


def saved_meshes(u, actors, geometry):
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    reloaded = {}
    for name, detail in geometry.items():
        saved = scene[detail['actors'][0]]
        mesh = saved.get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
        body = mesh.get_editor_property('body_setup')
        require(body.get_editor_property('collision_trace_flag') == u.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE
                and not body.get_editor_property('never_needs_cooked_collision_data'), 'Missing collision '+name)
        dynamic, points = side._mesh(u, mesh)
        _, tris, _ = u.GeometryScript_MeshQueries.get_all_triangle_indices(dynamic, False)
        faces = [(v.x, v.y, v.z) for v in u.GeometryScript_List.convert_triangle_list_to_array(tris)]
        require(len(faces) == detail['triangles'], 'Missing triangles '+name)
        reloaded[name] = dict(points=points, faces=faces)
    return reloaded


def revise(u, actors, levels, out, content, baseline, original):
    from dom_gable_metadata import metadata
    files = [Path(__file__).name, 'dom_gable_metadata.py', 'dom-rooms-import.py', 'dom-core-import.py', 'dom_core.py',
             'dom_side_approach.py', 'dom_fittings.py', 'dom_fittings_geometry.py',
             'visual-upgrade-import.py', 'performance-optimize.py', 'performance_scene_policy.py']
    pins = {k: visual.sha(HERE/k) for k in files}
    sources = {k: visual.sha(visual.ROOT/k) for k in SOURCES}
    model = json.loads((out/'chimney.json').read_bytes())
    require(model['schemaVersion'] == 1 and model['sourceHashes'] == sources and model['meshes'].keys() == MESHES
            and model['product']['finish'] == dict(width=647, depth=437, extension=247)
            and model['product']['stoveTravel'] == 322, 'Stale R25 export')
    expected = deepcopy(original)
    geometry, changed_actors = rebuild(u, actors, expected, model)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
            'Cannot save gable meshes')
    visual.verify_witness(expected, visual.witness(u, actors), [])
    require(levels.save_current_level(), 'Cannot save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP), 'Cannot reload Dom')
    after = visual.witness(u, actors)
    visual.verify_witness(expected, after, [])
    visual.save(out/'dom2-reloaded-witness.json', after)
    visual.save(out/'chimney-after.json', tools.measure(u, actors))
    visual.save(out/'chimney-reloaded.json', saved_meshes(u, actors, geometry))
    changes = metadata(out, content, model)
    bindings = fittings.verify(u)
    require(bindings['verifiedActors'] == 537, 'Changed fitting inventory')
    final = visual.inventory(content)
    changed = sorted([visual.MAP_FILE, core.VIEWS, core.FILE, core.HIDDEN, core.FITTINGS]
                     + [NAMESPACE.removeprefix('/Game/')+'/SM_'+k+'.uasset' for k in MESHES])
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
        addedActors=[], removedActors=[], changedActors=changed_actors, bindings=bindings, productHashes=sources,
        witnesses={name: visual.sha(out/name) for name in ('visual-baseline-witness.json', 'dom2-reloaded-witness.json',
                   'chimney-before.json', 'chimney-after.json', 'chimney-reloaded.json', 'chimney.json')},
        passes=[dict(kind='gable', geometry=geometry, metadata=changes)],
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
    require(clone['packageReceiptSha256'] == R24_PACKAGE and baseline[visual.MAP_FILE] == R24_MAP
            and visual.inventory(content) == baseline and not (out/'visual-package.json').exists()
            and not any(p.startswith(prefix) for p in baseline), 'Expected an untouched R24 donor')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6843, 'Incomplete R24 scene')
    visual.audit(u, actors, out, original)
    visual.save(out/'chimney-before.json', tools.measure(u, actors))
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') != '1':
        revise(u, actors, levels, out, content, baseline, original)


if __name__ == '__main__':
    main()
