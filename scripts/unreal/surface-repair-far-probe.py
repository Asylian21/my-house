"""Measure native float32 roundtrip error on an actual far-context mesh."""
import importlib.util
import math
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = '/Game/Brezi/ContextYardGround20261002R32/Geometry/yard-ground-r32/StaticMeshes/yard_ground_r32_yard_substrate_LOD0'


def main():
    import unreal as u
    spec = importlib.util.spec_from_file_location('surface_import', ROOT / 'scripts/unreal/surface-repair-import.py')
    importer = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(importer)
    h = importer.module('visual-upgrade-import.py')
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    content = output / 'Project/BreziTwin/Content'
    before = h.inventory(content)
    report = {'status': 'pending', 'sourceMesh': SOURCE}
    try:
        source = u.load_asset(SOURCE)
        importer.require(source is not None, 'Missing native far-context source')
        original = u.DynamicMesh()
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
            source, original, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
        importer.require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot inspect far-context source')
        _, positions, _ = u.GeometryScript_MeshQueries.get_all_vertex_positions(original, False)
        points = list(u.GeometryScript_List.convert_vector_list_to_array(positions))
        _, indices, _ = u.GeometryScript_MeshQueries.get_all_triangle_indices(original, False)
        triangles = list(u.GeometryScript_List.convert_triangle_list_to_array(indices))
        index, triangle = max(enumerate(triangles), key=lambda row: max(abs(points[i].y) for i in (row[1].x, row[1].y, row[1].z)))
        vertices = [points[i] for i in (triangle.x, triangle.y, triangle.z)]
        a, b, c = [tuple(float(getattr(v, k)) for k in 'xyz') for v in vertices]
        ab, ac = [[q - p for p, q in zip(a, vertex)] for vertex in (b, c)]
        normal = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]
        length = math.sqrt(sum(v * v for v in normal))
        importer.require(length > 1e-8, 'Selected far probe triangle is degenerate')
        normal = [v / length for v in normal]
        fragment = [[.11, .22, .67], [.31, .13, .56], [.09, .53, .38]]
        expected = [importer.interpolate(vertices, importer.native_weights(weights), 'xyz') for weights in fragment]
        dynamic, proof = importer.clipped_mesh(u, source, [{'triangleIndex': index, 'barycentricTriangles': [fragment]}])
        transient = u.StaticMesh()
        transient.set_editor_property('static_materials', source.get_editor_property('static_materials'))
        transient.set_editor_property('nanite_settings', source.get_editor_property('nanite_settings'))
        has_hi_res = u.GeometryScript_AssetUtils.get_num_static_mesh_lods_of_type(source, u.GeometryScriptLODType.HI_RES_SOURCE_MODEL) > 0
        readback_proof = importer.write_visual_mesh(u, dynamic, transient, has_hi_res)
        readback = u.DynamicMesh()
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
            transient, readback, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
        importer.require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read transient far mesh')
        _, values, _ = u.GeometryScript_MeshQueries.get_all_vertex_positions(readback, False)
        actual_points = [tuple(float(getattr(v, k)) for k in 'xyz') for v in u.GeometryScript_List.convert_vector_list_to_array(values)]
        nearest = [min(actual_points, key=lambda p: sum((p[i] - target[i]) ** 2 for i in range(3))) for target in expected]
        coordinate_errors = [max(abs(p[i] - q[i]) for i in range(3)) * 10 for p, q in zip(expected, nearest)]
        plane_errors = [abs(sum((p[i] - a[i]) * normal[i] for i in range(3))) * 10 for p in nearest]
        report.update(status='native-far-context-float-roundtrip-measured', sourceTriangleIndex=index,
            sourceNormal=normal, sourceTriangleCm=[a, b, c], expectedFragmentCm=expected, actualFragmentCm=nearest,
            coordinateRoundtripErrorsMm=coordinate_errors, sourcePlaneDepartureMm=plane_errors,
            maximumCoordinateErrorMm=max(coordinate_errors), maximumPlaneDepartureMm=max(plane_errors),
            geometry=proof, sourceReadback=readback_proof,
            scope='One actual far-context fragment; full native after-export overlap audit remains authoritative.')
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        importer.require(before == h.inventory(content), 'Far-context transient probe changed Content')
        report['contentByteIdentical'] = True
        h.save(output / 'native-surface-far-float-probe.json', report)


if __name__ == '__main__':
    main()
