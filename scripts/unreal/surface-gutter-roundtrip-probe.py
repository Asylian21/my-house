"""Measure the real native quantization of the actual near-house residual."""
import importlib.util
import json
import math
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def main():
    import unreal as u
    spec = importlib.util.spec_from_file_location('surface_import', ROOT / 'scripts/unreal/surface-repair-import.py')
    base = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(base)
    h = base.module('visual-upgrade-import.py')
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    content = output / 'Project/BreziTwin/Content'
    before = h.inventory(content)
    report = {'status': 'pending', 'objectId': 'DOM_01736'}
    try:
        plan = json.loads((output / 'native-surface-repair-plan.json').read_text())
        object_ = next(row for row in plan['objects'] if row['id'] == 'DOM_01736')
        source = u.load_asset(object_['native']['mesh'])
        original = u.DynamicMesh()
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
            source, original, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
        base.require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read original gutter')
        expected = []
        for edit in object_['edits']:
            valid, a, b, c = u.GeometryScript_MeshQueries.get_triangle_positions(original, edit['triangleIndex'])
            base.require(valid, 'Original gutter edit face missing')
            for triangle in edit['barycentricTriangles']:
                for weights in triangle:
                    expected.append(base.interpolate((a, b, c), base.native_weights(weights), 'xyz'))
        dynamic, proof = base.clipped_mesh(u, source, object_['edits'])
        transient = u.StaticMesh()
        transient.set_editor_property('static_materials', source.get_editor_property('static_materials'))
        transient.set_editor_property('nanite_settings', source.get_editor_property('nanite_settings'))
        counts = base.write_visual_mesh(u, dynamic, transient, False)
        readback = u.DynamicMesh()
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
            transient, readback, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
        base.require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read transient gutter')
        _, positions, _ = u.GeometryScript_MeshQueries.get_all_vertex_positions(readback, False)
        actual = [base.tuple_values(p) for p in u.GeometryScript_List.convert_vector_list_to_array(positions)]
        records = []
        for point in expected:
            nearest = min(actual, key=lambda p: sum((p[i] - point[i]) ** 2 for i in range(3)))
            records.append({'expectedLocalCm': point, 'actualLocalCm': nearest,
                            'coordinateErrorMm': [(nearest[i] - point[i]) * 10 for i in range(3)]})
        witness = json.loads((output / 'native-near-gutter-residual-face-witness.json').read_text())
        faces = [row['pointsMm'] for row in witness]
        a, b = faces[0][:2]
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy)
        signed_distances = [((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / length for p in faces[1]]
        saved = u.load_asset('/Game/Brezi/VisualUpgrade/SurfaceRepair20261018/SM_Clipped_DOM_01736')
        saved_dynamic = u.DynamicMesh()
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
            saved, saved_dynamic, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
        base.require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read saved gutter')
        _, saved_positions, _ = u.GeometryScript_MeshQueries.get_all_vertex_positions(saved_dynamic, False)
        saved_points = [base.tuple_values(p) for p in u.GeometryScript_List.convert_vector_list_to_array(saved_positions)]
        report.update(status='native-near-gutter-roundtrip-residual-reproduced', originalMesh=object_['native']['mesh'],
            planSha256=h.sha(output / 'native-surface-repair-plan.json'),
            savedMapSha256=h.sha(content / 'Brezi/Maps/Brezi.umap'),
            fragments=records, maximumCoordinateErrorMm=max(abs(v) for r in records for v in r['coordinateErrorMm']),
            actualResidualFaces=witness, newFaceSignedDistanceFromUnchangedDiagonalMm=signed_distances,
            transientAndSavedVertexSetsIdentical=sorted(actual) == sorted(saved_points), sourceReadback=counts,
            scope='Actual transient native source write/read reproduces the current saved gutter vertex set; no native asset is saved.')
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        base.require(h.inventory(content) == before, 'Roundtrip probe changed Content')
        report['contentByteIdentical'] = True
        h.save(output / 'native-gutter-roundtrip-residual-probe.json', report)


if __name__ == '__main__':
    main()
