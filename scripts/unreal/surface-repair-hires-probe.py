"""Verify primary/HiRes native mesh writes on a transient in-memory asset."""
import importlib.util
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
    report = {'status': 'pending'}
    try:
        source = u.load_asset('/Game/Brezi/Geometry/brezi-twin/StaticMeshes/DOM_00999')
        importer.require(source is not None, 'Missing native source probe asset')
        source_hi_res = u.GeometryScript_AssetUtils.get_num_static_mesh_lods_of_type(
            source, u.GeometryScriptLODType.HI_RES_SOURCE_MODEL)
        dynamic, proof = importer.clipped_mesh(u, source, [{'triangleIndex': 0,
            'barycentricTriangles': [[[1, 0, 0], [.5, .5, 0], [.5, 0, .5]]]}])
        transient = u.StaticMesh()
        importer.require(transient.get_path_name().startswith('/Engine/Transient'), 'Probe target must be transient')
        transient.set_editor_property('static_materials', source.get_editor_property('static_materials'))
        transient.set_editor_property('nanite_settings', source.get_editor_property('nanite_settings'))
        readback = importer.write_visual_mesh(u, dynamic, transient, True)
        target_hi_res = u.GeometryScript_AssetUtils.get_num_static_mesh_lods_of_type(
            transient, u.GeometryScriptLODType.HI_RES_SOURCE_MODEL)
        importer.require(target_hi_res == 1, 'Transient HiRes source write was not retained')
        report.update(status='native-primary-and-hires-source-writes-verified', sourceHiResLods=source_hi_res,
                      transientHiResLods=target_hi_res, geometry=proof, readback=readback)
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        importer.require(before == h.inventory(content), 'Transient probe changed native Content')
        report['contentByteIdentical'] = True
        h.save(output / 'native-surface-hires-probe.json', report)


if __name__ == '__main__':
    main()
