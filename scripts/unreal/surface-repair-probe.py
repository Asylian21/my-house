"""Exercise native attribute interpolation without saving any native asset."""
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
    report = {'status': 'pending'}
    try:
        mesh = u.load_asset('/Game/Brezi/Geometry/brezi-twin/StaticMeshes/DOM_00999')
        importer.require(mesh is not None, 'Probe source mesh missing')
        dynamic, proof = importer.clipped_mesh(u, mesh, [{'triangleIndex': 0,
            'barycentricTriangles': [[[1, 0, 0], [.5, .5, 0], [.5, 0, .5]]]}])
        report.update(status='native-barycentric-attribute-interpolation-verified', proof=proof,
                      dynamicTriangles=dynamic.get_triangle_count())
        levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
        actors = u.get_editor_subsystem(u.EditorActorSubsystem)
        importer.require(levels.load_level('/Game/Brezi/Maps/Brezi'), 'Probe map missing')
        baseline = importer.witness(u, actors, h)
        expected = json.loads(json.dumps(baseline))
        door = importer.repair_door_bindings(u, actors, output / 'Project/BreziTwin', expected)
        importer.verify_doors(u, actors, output / 'Project/BreziTwin', door)
        importer.require(importer.witness(u, actors, h) == expected, 'Door tags changed unrelated native state')
        report['doorBindingProbe'] = {k: v for k, v in door.items() if k != 'changes'}
        report['doorBindingProbe'].update(savedReloaded=False, validatedInMemory=True)
        h.save(output / 'native-surface-attribute-probe.json', report)
        source = next(a for a in actors.get_all_level_actors() if a.actor_has_tag('DOM_00999'))
        duplicate = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(0, 0, 0))
        importer.require(duplicate is not None, 'Native visual spawning unavailable')
        component = duplicate.get_component_by_class(u.StaticMeshComponent)
        component.set_collision_profile_name('NoCollision')
        component.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        component.set_editor_property('can_ever_affect_navigation', False)
        component.set_editor_property('generate_overlap_events', False)
        importer.require(not component.get_editor_property('generate_overlap_events')
                         and component.get_collision_enabled() == u.CollisionEnabled.NO_COLLISION,
                         'Duplicated visual retained collision')
        source_component = source.get_component_by_class(u.StaticMeshComponent)
        importer.copy_render_settings(source_component, component)
        properties = importer.FLAGS + importer.RENDER_SETTINGS
        importer.require(importer.render_settings(source_component) == importer.render_settings(component),
                         'Visual render setting inheritance differs')
        for key in importer.FLAGS:
            importer.require(bool(component.get_editor_property(key)) == bool(source_component.get_editor_property(key)),
                             'Visual rendering pass differs: ' + key)
        report['renderSettingsInherited'] = list(properties)
        actors.destroy_actor(duplicate)
        materials = {}
        for actor in actors.get_all_level_actors():
            for c in actor.get_components_by_class(u.StaticMeshComponent):
                for slot in range(c.get_num_materials()):
                    material = c.get_material(slot)
                    if not material or material.get_path_name() in materials:
                        continue
                    base = material.get_base_material()
                    row = {'base': base.get_path_name(), 'blend': str(base.get_editor_property('blend_mode'))}
                    for property_ in ('WORLD_POSITION_OFFSET', 'MATERIAL_ATTRIBUTES', 'DISPLACEMENT', 'PIXEL_DEPTH_OFFSET'):
                        enum = getattr(u.MaterialProperty, 'MP_' + property_, None)
                        row[property_] = bool(u.MaterialEditingLibrary.get_material_property_input_node(base, enum)) if enum else False
                    materials[material.get_path_name()] = row
        h.save(output / 'native-surface-material-roots.json', {'status': 'native-material-depth-roots-audited',
                                                              'materials': materials})
        report['materialDepthRoots'] = len(materials)
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        importer.require(before == h.inventory(content), 'Probe changed native Content')
        report['contentByteIdentical'] = True
        h.save(output / 'native-surface-attribute-probe.json', report)


if __name__ == '__main__':
    main()
