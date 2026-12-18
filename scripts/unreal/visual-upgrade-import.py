"""Reproducible house surface/edge authoring in an isolated current Dom clone."""
import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import sys
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
SCRIPT_DIR = ROOT / 'scripts/unreal'
sys.path.insert(0, str(SCRIPT_DIR))
MAP = '/Game/Brezi/Maps/Brezi'
MAP_FILE = 'Brezi/Maps/Brezi.umap'
NAMESPACE = '/Game/Brezi/VisualUpgrade'


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def save(path, value):
    Path(path).write_text(json.dumps(value, indent=2, ensure_ascii=False, allow_nan=False) + '\n')


def module(filename):
    spec = importlib.util.spec_from_file_location(filename.replace('-', '_'), SCRIPT_DIR / filename)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def inventory(folder):
    return {str(p.relative_to(folder)): sha(p) for p in sorted(folder.rglob('*'))
            if p.is_file() and p.name != '.DS_Store'}


def witness(u, actors):
    result = module('performance-optimize.py').witness(u, actors)
    by_path = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    flags = ('render_in_main_pass', 'render_in_depth_pass', 'cast_shadow',
             'visible_in_ray_tracing', 'affect_distance_field_lighting', 'affect_dynamic_indirect_lighting')
    for path, record in result.items():
        components = {c.get_name(): c for c in by_path[path].get_components_by_class(u.SceneComponent)}
        for row in record['components']:
            c = components[row['name']]
            row['path'] = c.get_path_name()
            row['mobility'] = str(c.get_editor_property('mobility'))
            if isinstance(c, u.PrimitiveComponent):
                row['renderFlags'] = {name: bool(c.get_editor_property(name)) for name in flags}
    return result


def expected_witness(original, passes):
    result = copy.deepcopy(original)
    for changes in passes:
        for binding in changes.get('bindings', []):
            rows = [r for r in result[binding['actor']]['components'] if r['path'] == binding['component']]
            require(len(rows) == 1, 'Unknown material component')
            row = rows[0]
            require(row['materials'][binding['slot']] == binding['before'], 'Material binding baseline differs')
            require(binding['after'].startswith(NAMESPACE + '/'), 'Material outside owned namespace')
            row['materials'][binding['slot']] = binding['after']
        for change in changes.get('renderChanges', []):
            rows = [r for r in result[change['actor']]['components'] if r['path'] == change['component']]
            require(len(rows) == 1, 'Unknown render component')
            row = rows[0]
            for name, after in change['after'].items():
                require(row[name] == change['before'][name], 'Render change baseline differs')
                row[name] = after
    return result


def verify_witness(expected, actual, passes):
    additions = [p for changes in passes for p in changes.get('addedActors', [])]
    require(len(additions) == len(set(additions)), 'Duplicate added actor')
    require(set(actual) == set(expected) | set(additions), 'Unexpected actor removal/addition')
    for path, row in expected.items():
        require(actual[path] == row, 'Protected scene witness changed: ' + path)
    for path in additions:
        require('BreziVisualUpgrade20261008' in actual[path]['tags'], 'Untagged visual actor')
        for c in actual[path]['components']:
            if 'collision' in c:
                require('NO_COLLISION' in c['collision'] and not c['navigation'], 'Visual detail changed collision')


def audit(u, actors, output, original):
    mats = {}
    meshes = []
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            m = c.get_editor_property('static_mesh')
            if not m:
                continue
            materials = [c.get_material(i) for i in range(c.get_num_materials())]
            for material in materials:
                if material and material.get_path_name() not in mats:
                    nodes = []
                    if isinstance(material, u.Material):
                        for node in u.MaterialEditingLibrary.get_material_expressions(material):
                            entry = {'class': node.get_class().get_name(), 'name': node.get_name(),
                                     'desc': str(node.get_editor_property('desc'))}
                            for prop in ('constant', 'r', 'g', 'b', 'a', 'code', 'const_a', 'const_b'):
                                try:
                                    value = node.get_editor_property(prop)
                                    entry[prop] = value if isinstance(value, (str, int, float, bool)) else str(value)
                                except Exception:
                                    pass
                            nodes.append(entry)
                    mats[material.get_path_name()] = nodes
            box = m.get_bounding_box()
            meshes.append({'actor': actor.get_path_name(), 'label': actor.get_actor_label(),
                'component': c.get_path_name(), 'mesh': m.get_path_name(),
                'visible': c.is_visible() and not c.get_editor_property('hidden_in_game'),
                'renderInMainPass': bool(c.get_editor_property('render_in_main_pass')),
                'mobility': str(c.get_editor_property('mobility')),
                'tags': list(map(str, actor.tags)),
                'metadata': {str(k): str(v) for k, v in u.EditorAssetLibrary.get_metadata_tag_values(m).items()},
                'materials': [m.get_path_name() if m else None for m in materials],
                'localBounds': {'min': [getattr(box.min, k) for k in 'xyz'], 'max': [getattr(box.max, k) for k in 'xyz']},
                'triangles': m.get_num_triangles(0),
                'vertices': u.EditorStaticMeshLibrary.get_number_verts(m, 0)})
    save(output / 'visual-native-audit.json', {'status': 'native-scene-audited', 'processId': os.getpid(),
        'actorCount': len(original), 'geometryScriptingAvailable': hasattr(u, 'GeometryScript_AssetUtils'),
        'meshes': meshes, 'materials': mats})
    save(output / 'visual-baseline-witness.json', original)


def main():
    import unreal as u
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    require(Path(u.Paths.project_dir()).resolve() == project, 'Wrong isolated native project')
    clone = json.loads((output / 'source-clone.json').read_text())
    content = project / 'Content'
    donor_content = Path(clone['sourceProject']) / 'Content'
    baseline = inventory(content)
    require(baseline == inventory(donor_content), 'Fresh content clone required')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    require(levels.load_level(MAP), 'Cannot load current Dom map')
    original = witness(u, actors)
    audit(u, actors, output, original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        require(inventory(content) == baseline, 'Audit mutated assets')
        u.log('BREZI_VISUAL_AUDIT_COMPLETE')
        return
    require(not (output / 'visual-import-report.json').exists(), 'Use a fresh import output')
    checkpoint = output / 'visual-checkpoint'
    checkpoint.mkdir(exist_ok=False)
    shutil.copy2(content / MAP_FILE, checkpoint / 'Brezi.umap')
    report = {'schemaVersion': 1, 'status': 'pending', 'nativeProcessId': os.getpid(),
        'project': str(project), 'activeDesign': 'C/B/B', 'streetAndRightSetbackMm': 3000,
        'baselineContentHashes': baseline, 'passes': [], 'visualQualityAccepted': False}
    files = ('visual-upgrade-import.py', 'visual-upgrade-interior.py', 'visual-upgrade-exterior.py', 'visual-upgrade-geometry.py')
    report['pipelineFiles'] = {str(SCRIPT_DIR / name): sha(SCRIPT_DIR / name) for name in files}
    try:
        for filename in ('visual-upgrade-interior.py', 'visual-upgrade-exterior.py', 'visual-upgrade-geometry.py'):
            changes = module(filename).apply(u, actors, output, NAMESPACE)
            report['passes'].append(changes)
        expected = expected_witness(original, report['passes'])
        before_save = witness(u, actors)
        verify_witness(expected, before_save, report['passes'])
        require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True), 'Cannot save visual assets')
        require(levels.save_current_level(), 'Cannot save visual map')
        require(u.EditorLoadingAndSavingUtils.new_blank_map(False), 'Cannot unload visual map')
        require(levels.load_level(MAP), 'Cannot reload visual map')
        reloaded = witness(u, actors)
        verify_witness(expected, reloaded, report['passes'])
        require(before_save == reloaded, 'Visual additions changed during save/reload')
        for filename, changes in zip(('visual-upgrade-interior.py', 'visual-upgrade-exterior.py', 'visual-upgrade-geometry.py'), report['passes']):
            stage = module(filename)
            if hasattr(stage, 'verify'):
                stage.verify(u, actors, changes)
        after = inventory(content)
        require(baseline.keys() <= after.keys(), 'Original asset removed')
        changed = [name for name in baseline if baseline[name] != after[name]]
        added = list(after.keys() - baseline.keys())
        require(changed == [MAP_FILE], 'Unexpected original asset delta: ' + str(changed))
        require(all(p.startswith('Brezi/VisualUpgrade/') and Path(p).suffix in ('.uasset', '.uexp', '.ubulk') for p in added), 'Asset outside visual namespace')
        require(inventory(donor_content) == baseline, 'Protected donor Content changed')
        require(all(sha(path) == value for path, value in report['pipelineFiles'].items()), 'Authoring source changed during native import')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True,
            protectedGeometryCollisionAndPlacementPreserved=True,
            actorCountBefore=len(original), actorCountAfter=len(reloaded),
            changedAssets=changed + sorted(added), finalContentHashes=after,
            sourceMapSha256=sha(content / MAP_FILE), addedAssets=len(added))
        save(output / 'visual-final-witness.json', reloaded)
        u.log('BREZI_VISUAL_IMPORT_VALIDATED')
    except Exception as error:
        report.update(status='failed', error=str(error), failedContentHashes=inventory(content))
        raise
    finally:
        report['completedAt'] = datetime.now(timezone.utc).isoformat()
        report['generatedAt'] = report['completedAt']
        save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
