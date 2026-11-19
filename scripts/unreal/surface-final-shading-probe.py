"""Read exact NORMAL roots and the remaining opposite contact witnesses."""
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
    inspector = base.module('surface-native-inspect.py')
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    content = output / 'Project/BreziTwin/Content'
    before = h.inventory(content)
    source_path = output / 'native-final-tangent-warning-material-review.json'
    source = json.loads(source_path.read_text())
    scene = json.loads((output / 'native-surfaces-final/scene.json').read_text())
    report = {'status': 'pending', 'sourceWarningReviewSha256': h.sha(source_path),
              'sourceMapSha256': h.sha(content / 'Brezi/Maps/Brezi.umap'),
              'scriptSha256': h.sha(__file__), 'nativeProcessId': os.getpid(), 'materials': []}
    try:
        base.require(report['sourceMapSha256'] == scene['sourceMapSha256'], 'Final contact export is stale')
        by_material = {}
        for row in source['rows']:
            for material in row['materials']:
                by_material.setdefault(material['asset'], []).append(row['mesh'])
        for path, meshes in by_material.items():
            material = u.load_asset(path)
            base.require(material is not None, 'Warned material missing')
            parent = material.get_base_material()
            graph = exterior.graph_snapshot(u, parent)
            normal = u.MaterialEditingLibrary.get_material_property_input_node(parent, u.MaterialProperty.MP_NORMAL)
            tangent_space = bool(parent.get_editor_property('tangent_space_normal'))
            flat_constant = False
            constant = None
            if normal and normal.get_class().get_name() == 'MaterialExpressionConstant3Vector':
                value = normal.get_editor_property('constant')
                constant = [float(getattr(value, key)) for key in 'rgb']
                flat_constant = constant == [0.0, 0.0, 1.0]
            dependencies = [node['class'] for node in graph['nodes']
                            if 'Tangent' in node['class'] or 'Transform' in node['class']]
            for node in graph['nodes']:
                code = node.get('values', {}).get('code', '')
                if any(token in code for token in ('TangentToWorld', 'VertexTangent', 'GetTangent')):
                    dependencies.append(node['role'])
            status = 'world-space-normal' if not tangent_space else 'flat-tangent-normal-constant' if flat_constant \
                else 'no-connected-normal-input' if normal is None and not graph['flags']['use_material_attributes'] \
                else 'tangent-normal-graph-needs-review'
            report['materials'].append({'asset': path, 'base': parent.get_path_name(), 'meshes': meshes,
                'tangentSpaceNormal': tangent_space, 'normalRootClass': normal.get_class().get_name() if normal else None,
                'normalConstantRgb': constant, 'status': status, 'graphTangentOrTransformDependencies': dependencies,
                'graph': graph})
        levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
        actors = u.get_editor_subsystem(u.EditorActorSubsystem)
        base.require(levels.load_level('/Game/Brezi/Maps/Brezi'), 'Final contact map missing')
        by_path = {actor.get_path_name(): actor for actor in actors.get_all_level_actors()}
        contacts = []
        for row in scene['objects']:
            patio = 'DOM_02017' in row['name']
            if row['id'] not in ('DOM_00446', 'DOM_01958', 'DOM_00740') \
                    and row['name'] not in ('RD_SINK_CORNER_3', 'RD_SINK_CORNER_4') and not patio:
                continue
            actor = by_path[row['native']['actor']]
            component = next(c for c in actor.get_components_by_class(u.StaticMeshComponent)
                             if c.get_path_name() == row['native']['component'])
            witness = inspector.triangle_attribute_witness(u, component, 'DOM_02017' if patio else row['id'], h)
            witness['finalSceneObjectId'] = row['id']
            contacts.append(witness)
        base.require(len(contacts) == 6, 'Expected six remaining opposite contact witnesses')
        h.save(output / 'native-final-additional-contact-attributes.json',
               {'status': 'native-opposite-face-attributes-read', 'sourceMapSha256': report['sourceMapSha256'],
                'nativeProcessId': os.getpid(), 'objects': contacts})
        report['additionalContactAttributesSha256'] = h.sha(output / 'native-final-additional-contact-attributes.json')
        report['status'] = 'native-warning-normal-inputs-and-final-contacts-read'
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        base.require(h.inventory(content) == before, 'Read-only final shading probe changed Content')
        report['contentByteIdentical'] = True
        h.save(output / 'native-final-warning-shader-graphs.json', report)


if __name__ == '__main__':
    main()
