"""Remove kitchen sill/worktop Z fighting in an isolated installed-scene clone.

Only the visible sill is replaced. Its original source, collision/walking data,
window opening, worktop and all other house/exterior objects remain protected.
"""
import importlib.util
import json
import os
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
MAP = '/Game/Brezi/Maps/Brezi'
MAP_FILE = 'Brezi/Maps/Brezi.umap'
NAMESPACE = '/Game/Brezi/VisualUpgrade/WindowSill'


def require(ok, why):
    if not ok:
        raise RuntimeError(why)


def module(name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), ROOT / 'scripts/unreal' / name)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def verify_visual(u, actors, plan, source_path, visual_path):
    by_path = {actor.get_path_name(): actor for actor in actors.get_all_level_actors()}
    source_actor = by_path[source_path]
    source = source_actor.get_component_by_class(u.StaticMeshComponent)
    require(not source.is_visible() and source.get_editor_property('hidden_in_game'), 'Original sill is still rendered')
    visual_actor = by_path[visual_path]
    visual = visual_actor.get_component_by_class(u.StaticMeshComponent)
    require(visual.is_visible() and not visual.get_editor_property('hidden_in_game'), 'Repaired sill is hidden')
    require(visual.get_editor_property('static_mesh').get_path_name().startswith(NAMESPACE + '/'), 'Wrong visual namespace')
    require(visual.get_collision_enabled() == u.CollisionEnabled.NO_COLLISION
            and not visual.get_editor_property('can_ever_affect_navigation')
            and not visual.get_editor_property('generate_overlap_events'), 'Visual sill changed navigation/collision')
    measured = module('kitchen-wall-fit-import.py').box(visual)
    require(module('kitchen-wall-fit-import.py').near(measured, plan['afterCm']), 'Trimmed sill bounds differ from source')
    active = []
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            mesh = c.get_editor_property('static_mesh')
            if not mesh or not c.is_visible() or c.get_editor_property('hidden_in_game'):
                continue
            tags = u.EditorAssetLibrary
            ids = [str(tags.get_metadata_tag(mesh, key)) for key in ('source_object_id', 'photoreal_source_id')]
            if plan['sourceId'] in ids:
                active.append(c.get_path_name())
    require(active == [visual.get_path_name()], 'Expected exactly one visible sill representation: ' + str(active))
    return measured


def main():
    import unreal as u
    h = module('visual-upgrade-import.py')
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    require(Path(u.Paths.project_dir()).resolve() == project, 'Wrong isolated sill project')
    plan_path = output / 'kitchen-sill-repair-plan.json'
    plan = json.loads(plan_path.read_text())
    require(plan['status'] == 'kitchen-sill-visual-repair-plan-validated', 'Validated source sill plan required')
    require(h.sha(plan['baselineScenePath']) == plan['baselineSceneSha256'], 'Baseline source scene changed')
    require(h.sha(plan['visualSourceScenePath']) == plan['visualSourceSceneSha256'], 'Revised source scene changed')
    for name, digest in plan['visualSourceFiles'].items():
        require(h.sha(ROOT / name) == digest, 'Source changed after visual export: ' + name)
    clone = json.loads((output / 'source-clone.json').read_text())
    content = project / 'Content'
    baseline = h.inventory(content)
    require(baseline == clone['sourceHashes']['Content'], 'Fresh isolated content required')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    require(levels.load_level(MAP), 'Cannot load current native house')
    original = h.witness(u, actors)
    h.audit(u, actors, output, original)
    require(not (output / 'visual-import-report.json').exists(), 'Fresh import report required')
    selected = []
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            mesh = c.get_editor_property('static_mesh')
            if not mesh:
                continue
            identity = str(u.EditorAssetLibrary.get_metadata_tag(mesh, 'source_object_id'))
            ph = str(u.EditorAssetLibrary.get_metadata_tag(mesh, 'photoreal_source_id'))
            require(ph != plan['sourceId'], 'A sill replacement already exists')
            if identity == plan['sourceId']:
                selected.append((actor, c, mesh))
    require(len(selected) == 1, 'Exactly one source kitchen sill required')
    actor, component, mesh = selected[0]
    require(component.is_visible() and not component.get_editor_property('hidden_in_game'), 'Source sill no longer active')
    require(component.get_collision_enabled() == u.CollisionEnabled.NO_COLLISION, 'Source sill collision requires separate review')
    kitchen = module('kitchen-wall-fit-import.py')
    require(kitchen.near(kitchen.box(component), plan['beforeCm']), 'Source native sill differs from source plan')
    transform = component.get_world_transform()
    require(max(abs(v) for v in kitchen.vec(transform.translation)) < .0001
            and max(abs(v - 1) for v in kitchen.vec(transform.scale3d)) < .0001
            and max(abs(float(getattr(transform.rotation, key))) for key in 'xyz') < .0001,
            'Expected baked native source sill')
    report = {'schemaVersion': 1, 'status': 'pending', 'nativeProcessId': os.getpid(),
        'project': str(project), 'activeDesign': 'C/B/B', 'streetAndRightSetbackMm': 3000,
        'baselineContentHashes': baseline, 'planSha256': h.sha(plan_path), 'visualQualityAccepted': False,
        'targetedVisualGeometryChange': plan,
        'protectedGeometryDefinition': 'Original source meshes/collision/data and all non-target visual geometry; the one trimmed sill replacement is explicitly declared.',
        'pipelineFiles': {str(ROOT / 'scripts/unreal' / name): h.sha(ROOT / 'scripts/unreal' / name)
            for name in ('kitchen-sill-repair-import.py', 'kitchen-sill-repair.mjs', 'kitchen-wall-fit-import.py', 'visual-upgrade-import.py')}}
    try:
        replacement_path = NAMESPACE + '/SM_EAST04_SillJoint'
        require(not u.EditorAssetLibrary.does_asset_exist(replacement_path), 'Fresh sill replacement namespace required')
        replacement = u.EditorAssetLibrary.duplicate_asset(mesh.get_path_name(), replacement_path)
        require(replacement is not None, 'Cannot preserve source sill as an owned visual copy')
        for key in list(u.EditorAssetLibrary.get_metadata_tag_values(replacement)):
            u.EditorAssetLibrary.remove_metadata_tag(replacement, key)
        for key, value in {'photoreal_source_id': plan['sourceId'], 'source_name': plan['sourceName'],
                           'visual_only': 'true', 'BreziSillRevision': 'EAST04-WORKTOP-JOINT-2MM'}.items():
            u.EditorAssetLibrary.set_metadata_tag(replacement, key, value)
        visual_actor = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(0, 0, 0))
        require(visual_actor is not None, 'Cannot create repaired sill actor')
        visual_actor.set_actor_label('VU_EAST04_SillJoint · ' + plan['sourceName'])
        visual_actor.tags = ['BreziVisualUpgrade20261008', 'BreziKitchenSillJoint', plan['sourceId']]
        visual = visual_actor.get_component_by_class(u.StaticMeshComponent)
        visual.set_mobility(u.ComponentMobility.STATIC)
        visual.set_static_mesh(replacement)
        for slot in range(component.get_num_materials()):
            visual.set_material(slot, component.get_material(slot))
        transform.scale3d = u.Vector(*plan['scale'])
        transform.translation = u.Vector(*plan['translationCm'])
        visual.set_world_transform(transform, False, True)
        visual.set_collision_profile_name('NoCollision')
        visual.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        visual.set_editor_property('can_ever_affect_navigation', False)
        visual.set_editor_property('generate_overlap_events', False)
        component.set_visibility(False, True)
        component.set_hidden_in_game(True)
        passes = [{'pass': 'source-derived-kitchen-sill-joint', 'bindings': [],
            'renderChanges': [{'actor': actor.get_path_name(), 'component': component.get_path_name(),
                'before': {'visible': True, 'hiddenInGame': False},
                'after': {'visible': False, 'hiddenInGame': True}}], 'addedActors': [visual_actor.get_path_name()]}]
        expected = h.expected_witness(original, passes)
        before_save = h.witness(u, actors)
        report['passes'] = passes
        report['preSaveVisualWitness'] = before_save[visual_actor.get_path_name()]
        h.verify_witness(expected, before_save, passes)
        verify_visual(u, actors, plan, actor.get_path_name(), visual_actor.get_path_name())
        source_path, visual_path = actor.get_path_name(), visual_actor.get_path_name()
        visual_component_path = visual.get_path_name()
        require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True), 'Cannot save sill visual')
        require(levels.save_current_level(), 'Cannot save repaired map')
        require(u.EditorLoadingAndSavingUtils.new_blank_map(False), 'Cannot unload repaired map')
        require(levels.load_level(MAP), 'Cannot reload repaired map')
        reloaded = h.witness(u, actors)
        h.verify_witness(expected, reloaded, passes)
        # Permit only double roundtrip noise on the declared visual transform.
        maximum_transform_roundtrip_error = kitchen.verify_saved_witness(before_save, reloaded,
            {visual_component_path: visual_path})
        measured = verify_visual(u, actors, plan, source_path, visual_path)
        after = h.inventory(content)
        require(baseline.keys() <= after.keys(), 'Original asset removed')
        changed = [name for name in baseline if baseline[name] != after[name]]
        added = sorted(after.keys() - baseline.keys())
        require(changed == [MAP_FILE], 'Unexpected original asset delta: ' + str(changed))
        require(len(added) == 1 and added[0].startswith('Brezi/VisualUpgrade/WindowSill/'), 'Unexpected visual asset additions')
        require(h.inventory(Path(clone['sourceProject']) / 'Content') == baseline, 'Read-only donor Content changed')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True,
            protectedGeometryCollisionAndPlacementPreserved=True, passes=passes,
            actorCountBefore=len(original), actorCountAfter=len(reloaded), measuredTrimmedBoundsCm=measured,
            changedAssets=changed + added, finalContentHashes=after, sourceMapSha256=h.sha(content / MAP_FILE),
            addedAssets=len(added), originalSourceHidden=True, visibleSillRepresentations=1,
            maximumTransformRoundtripError=maximum_transform_roundtrip_error,
            originalCollisionAndWalkingDataByteIdentical=True)
        h.save(output / 'visual-final-witness.json', reloaded)
        u.log('BREZI_KITCHEN_SILL_REPAIR_VALIDATED')
    except Exception as error:
        report.update(status='failed', error=str(error), failedContentHashes=h.inventory(content))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        h.save(output / 'visual-import-report.json', report)


if __name__ == '__main__':
    main()
