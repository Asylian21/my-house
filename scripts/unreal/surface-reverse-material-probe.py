"""Read actual shader graphs used by the opposite-face attribute witness."""
import importlib.util
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def main():
    import unreal as u
    spec = importlib.util.spec_from_file_location('surface_import', ROOT / 'scripts/unreal/surface-repair-import.py')
    base = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(base)
    h = base.module('visual-upgrade-import.py')
    exterior = base.module('exterior-materials.py')
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    content = output / 'Project/BreziTwin/Content'
    witness_path = output / 'native-surfaces-after/opposite-face-attributes.json'
    witness = json.loads(witness_path.read_text())
    before = h.inventory(content)
    report = {'status': 'pending', 'sourceAttributeWitnessSha256': h.sha(witness_path),
              'sourceMapSha256': h.sha(content / 'Brezi/Maps/Brezi.umap'), 'materials': []}
    try:
        by_material = {}
        for row in witness['objects']:
            for material in row['materials']:
                by_material.setdefault(material['asset'], []).append(row['id'])
        for path, source_ids in by_material.items():
            material = u.load_asset(path)
            base.require(material is not None, 'Actual reverse material missing')
            parent = material.get_base_material()
            graph = exterior.graph_snapshot(u, parent)
            parameters = []
            for node in u.MaterialEditingLibrary.get_material_expressions(parent):
                cls = node.get_class().get_name()
                if cls in ('MaterialExpressionScalarParameter', 'MaterialExpressionVectorParameter'):
                    value = node.get_editor_property('default_value')
                    if cls == 'MaterialExpressionVectorParameter':
                        value = [float(getattr(value, key)) for key in 'rgba']
                    parameters.append({'name': str(node.get_editor_property('parameter_name')),
                                       'class': cls, 'default': value})
            report['materials'].append({'asset': path, 'base': parent.get_path_name(),
                                        'sourceIds': source_ids, 'graph': graph, 'parameters': parameters})
        report['status'] = 'native-reverse-face-material-graphs-read'
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        base.require(h.inventory(content) == before, 'Read-only material probe changed native Content')
        report['contentByteIdentical'] = True
        h.save(output / 'native-reverse-material-graphs.json', report)


if __name__ == '__main__':
    main()
