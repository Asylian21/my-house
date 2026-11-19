"""Apply a source-bound kitchen transform revision to an isolated current Dom map.

Original and photoreal meshes, native materials and runtime code remain intact.
Only the declared components, the working light and source walking data change.
"""
import copy
import importlib.util
import json
import os
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
MAP = '/Game/Brezi/Maps/Brezi'
MAP_FILE = 'Brezi/Maps/Brezi.umap'


def require(ok, why):
    if not ok:
        raise RuntimeError(why)


def helper():
    spec = importlib.util.spec_from_file_location('kitchen_witness', ROOT / 'scripts/unreal/visual-upgrade-import.py')
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def vec(v):
    return [float(getattr(v, k)) for k in 'xyz']


def box(component):
    import unreal as u
    mesh = component.get_editor_property('static_mesh')
    bounds = mesh.get_bounding_box()
    transform = component.get_world_transform()
    points = [vec(u.MathLibrary.transform_location(transform, u.Vector(x, y, z)))
              for x in (bounds.min.x, bounds.max.x)
              for y in (bounds.min.y, bounds.max.y)
              for z in (bounds.min.z, bounds.max.z)]
    return {key: [fn(p[i] for p in points) for i in range(3)] for key, fn in [('min', min), ('max', max)]}


def near(a, b, tolerance=.025):
    return all(abs(a[k][i] - b[k][i]) < tolerance for k in ('min', 'max') for i in range(3))


def verify_saved_witness(expected, actual, selected):
    """Only declared target transforms tolerate native double serialization."""
    checked = copy.deepcopy(actual)
    require(checked.keys() == expected.keys(), 'Saved actor inventory changed')
    maximum = 0.0
    def transform(before, after):
        nonlocal maximum
        require(len(before) == len(after) == 3, 'Transform shape changed')
        error = max(abs(x-y) for a, b in zip(before, after) for x, y in zip(a, b))
        maximum = max(maximum, error)
        require(error < 1e-10, 'Declared transform changed beyond double roundtrip tolerance')
    for path, row in checked.items():
        if path in selected.values():
            transform(expected[path]['transform'], row['transform'])
            row['transform'] = expected[path]['transform']
        before_components = {c['path']: c for c in expected[path]['components']}
        for c in row['components']:
            if c['path'] in selected:
                transform(before_components[c['path']]['transform'], c['transform'])
                c['transform'] = before_components[c['path']]['transform']
    require(checked == expected, 'A protected property changed during save/reload')
    return maximum


def source_identity(u, actor, component):
    mesh = component.get_editor_property('static_mesh')
    if not mesh:
        return None, None
    tags = u.EditorAssetLibrary
    for key, kind in [('source_object_id', 'source'), ('photoreal_source_id', 'photoreal'), ('BreziSourceCollisionId', 'collision')]:
        identity = str(tags.get_metadata_tag(mesh, key))
        if identity:
            return identity, kind
    label = actor.get_actor_label()
    if label.startswith('VU_Rounded_DOM_') and 'BreziVisualUpgrade20261008' in list(map(str, actor.tags)):
        identity = label.removeprefix('VU_Rounded_')
        require(mesh.get_path_name() == '/Game/Brezi/VisualUpgrade/Geometry/SM_Rounded_' + identity + '.SM_Rounded_' + identity,
                'Rounded source identity escaped its owned namespace')
        return identity, 'rounded'
    return None, None


def main():
    import unreal as u
    h = helper()
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    require(Path(u.Paths.project_dir()).resolve() == project, 'Wrong native kitchen project')
    plan = json.loads((output / 'kitchen-wall-fit-plan.json').read_text())
    require(plan['status'] == 'kitchen-source-transform-plan-validated', 'Unvalidated source transform plan')
    targets = {r['id']: r for r in plan['objects'] + plan['hiddenCollision']}
    content = project / 'Content'
    clone = json.loads((output / 'source-clone.json').read_text())
    baseline = h.inventory(content)
    require(baseline == clone['sourceHashes']['Content'], 'Fresh isolated content required')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    require(levels.load_level(MAP), 'Cannot load current kitchen map')
    original = h.witness(u, actors)
    modified = []
    selected = {}
    coverage = {id_: [] for id_ in targets}
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            id_, kind = source_identity(u, actor, c)
            if id_ not in targets:
                continue
            require(not isinstance(c, u.InstancedStaticMeshComponent), 'Target unexpectedly uses instancing')
            row = targets[id_]
            before = box(c)
            require(near(before, row['beforeCm']), 'Native target bounds differ from source: ' + id_ + '/' + kind)
            transform = c.get_world_transform()
            require(max(abs(v) for v in vec(transform.translation)) < .0001
                    and max(abs(v - 1) for v in vec(transform.scale3d)) < .0001
                    and max(abs(float(getattr(transform.rotation, k))) for k in 'xyz') < .0001,
                    'Target no longer has the reviewed baked-world transform: ' + id_)
            # Meshes already contain world cm. A source-derived affine Y map
            # translates the rear run and extends each east-return box exactly.
            transform.scale3d = u.Vector(*row['scale'])
            transform.translation = u.Vector(*row['translationCm'])
            c.set_world_transform(transform, False, True)
            after = box(c)
            require(near(after, row['afterCm']), 'Native kitchen bounds did not reach source target: ' + id_)
            modified.append({'actor': actor.get_path_name(), 'component': c.get_path_name(), 'id': id_,
                             'kind': kind, 'beforeCm': before, 'afterCm': after,
                             'mesh': c.get_editor_property('static_mesh').get_path_name()})
            selected[c.get_path_name()] = actor.get_path_name()
            coverage[id_].append(kind)
    for id_, kinds in coverage.items():
        require(kinds.count('collision' if id_.startswith('COLL_') else 'source') == 1,
                'Missing or duplicate primary native kitchen component: ' + id_)
    lights = [a for a in actors.get_all_level_actors() if a.get_actor_label() == 'AV-INT-KITCHEN-TASK-01']
    require(len(lights) == 1, 'One real kitchen working light required')
    light = lights[0]
    light_path = light.get_path_name()
    before_light = vec(light.get_actor_location())
    delta = plan['workingLight']['translationCm']
    light.set_actor_location(u.Vector(*[before_light[i] + delta[i] for i in range(3)]), False, False)
    for c in light.get_components_by_class(u.SceneComponent):
        selected[c.get_path_name()] = light.get_path_name()
    after = h.witness(u, actors)
    expected = copy.deepcopy(original)
    require(expected.keys() == after.keys(), 'Kitchen revision changed actor inventory')
    for path, row in expected.items():
        changed_actor = any(actor_path == path for actor_path in selected.values())
        if changed_actor:
            row['transform'] = after[path]['transform']
        actual_components = {c['path']: c for c in after[path]['components']}
        for c in row['components']:
            if c['path'] in selected:
                c['transform'] = actual_components[c['path']]['transform']
    require(expected == after, 'Unrelated geometry/material/light/collision policy changed')
    require(levels.save_current_level(), 'Cannot save fitted kitchen')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False), 'Cannot unload fitted kitchen')
    require(levels.load_level(MAP), 'Cannot reload fitted kitchen')
    reloaded = h.witness(u, actors)
    h.save(output / 'kitchen-wall-fit-expected-witness.json', expected)
    h.save(output / 'kitchen-wall-fit-reloaded-witness.json', reloaded)
    saved_transform_error = verify_saved_witness(expected, reloaded, selected)
    readback = {}
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if c.get_path_name() in selected:
                id_, kind = source_identity(u, actor, c)
                current = box(c)
                require(near(current, targets[id_]['afterCm']), 'Saved kitchen bounds changed')
                readback[c.get_path_name()] = current
    require(len(readback) == len(modified), 'Saved component coverage differs')
    final = h.inventory(content)
    require(final.keys() == baseline.keys(), 'Kitchen revision changed asset inventory')
    require([name for name in baseline if baseline[name] != final[name]] == [MAP_FILE], 'Unexpected non-map native asset change')
    require(h.inventory(Path(clone['sourceProject']) / 'Content') == baseline, 'Protected r7 donor changed')
    report = {'schemaVersion': 1, 'status': 'kitchen-wall-fit-native-import-validated',
              'generatedAt': datetime.now(timezone.utc).isoformat(), 'nativeProcessId': os.getpid(),
              'planSha256': h.sha(output / 'kitchen-wall-fit-plan.json'), 'sourceMapSha256': h.sha(content / MAP_FILE),
              'modifiedComponents': modified, 'coverage': coverage, 'savedReloaded': True,
              'boundsReadbackCm': readback, 'workingLight': {'actor': light_path, 'beforeCm': before_light,
                  'translationCm': delta}, 'allOtherActorAndComponentPropertiesPreserved': True,
              'allOriginalMeshMaterialTextureAssetsByteIdentical': True, 'baselineContentHashes': baseline,
              'maxTargetTransformDoubleRoundtripError': saved_transform_error,
              'finalContentHashes': final, 'protectedR7DonorUnchanged': True}
    h.save(output / 'kitchen-wall-fit-native-report.json', report)
    h.save(output / 'kitchen-wall-fit-final-witness.json', reloaded)
    u.log('BREZI_KITCHEN_WALL_FIT_VALIDATED')


if __name__ == '__main__':
    main()
