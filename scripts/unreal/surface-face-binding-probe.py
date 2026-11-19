"""Read every declared original face and prove exact audited OBJ identity."""
import importlib.util
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def main():
    import unreal as u
    spec = importlib.util.spec_from_file_location('surface_import', ROOT / 'scripts/unreal/surface-repair-import.py')
    importer = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(importer)
    h = importer.module('visual-upgrade-import.py')
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    content = output / 'Project/BreziTwin/Content'
    before = h.inventory(content)
    plan = json.loads((output / 'native-surface-repair-plan.json').read_text())
    report = {'status': 'pending', 'planSha256': h.sha(output / 'native-surface-repair-plan.json'),
              'objects': [], 'triangles': 0, 'maxObjCoordinateSerializationErrorMm': 0.0}
    try:
        importer.require(u.get_editor_subsystem(u.LevelEditorSubsystem).load_level('/Game/Brezi/Maps/Brezi'),
                         'Probe map missing')
        by_path = {a.get_path_name(): a for a in u.get_editor_subsystem(u.EditorActorSubsystem).get_all_level_actors()}
        cache = {}
        for object_ in plan['objects']:
            native = object_['native']
            actor = by_path[native['actor']]
            component = next(c for c in actor.get_components_by_class(u.StaticMeshComponent)
                             if c.get_path_name() == native['component'])
            mesh = component.get_editor_property('static_mesh')
            importer.require(mesh.get_path_name() == native['mesh'], 'Native face asset binding changed')
            if native['mesh'] not in cache:
                dynamic = u.DynamicMesh()
                _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
                    mesh, dynamic, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
                importer.require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read native source')
                cache[native['mesh']] = dynamic
            dynamic = cache[native['mesh']]
            errors = []
            for edit in object_['edits']:
                valid, a, b, c = u.GeometryScript_MeshQueries.get_triangle_positions(dynamic, edit['triangleIndex'])
                importer.require(valid, 'Native face ID missing')
                try:
                    errors.append(importer.source_triangle_binding((a, b, c), component.get_world_transform(),
                                                                   edit.get('originalTriangleMm')))
                except Exception as error:
                    report['failure'] = {'object': object_['id'], 'triangleIndex': edit['triangleIndex'],
                                         'declared': edit.get('originalTriangleMm')}
                    raise RuntimeError('%s face %s: %s' % (object_['id'], edit['triangleIndex'], error))
            row = {'id': object_['id'], 'triangles': len(errors),
                   'maxObjCoordinateSerializationErrorMm': max(errors, default=0)}
            report['objects'].append(row)
            report['triangles'] += len(errors)
            report['maxObjCoordinateSerializationErrorMm'] = max(
                report['maxObjCoordinateSerializationErrorMm'], row['maxObjCoordinateSerializationErrorMm'])
        report['status'] = 'native-all-plan-face-bindings-exactly-verified'
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        importer.require(before == h.inventory(content), 'Read-only face binding probe changed native Content')
        report['contentByteIdentical'] = True
        h.save(output / 'native-surface-face-binding-probe.json', report)


if __name__ == '__main__':
    main()
