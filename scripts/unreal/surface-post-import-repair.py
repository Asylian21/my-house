"""Apply an audited actual-native follow-up without editing original assets."""
import json
import os
from pathlib import Path
from datetime import datetime, timezone
import importlib.util

ROOT = Path(__file__).resolve().parents[2]


def validate_fragments(base, edit):
    area_fraction = 0.0
    for triangle in edit['barycentricTriangles']:
        base.require(len(triangle) == 3, 'Follow-up fragment is not a triangle')
        for weights in triangle:
            base.native_weights(weights)
        a, b, c = triangle
        signed = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])
        base.require(signed >= -1e-10, 'Follow-up fragment reverses the authored face')
        area_fraction += max(0.0, signed)
    base.require(area_fraction <= 1.00000001, 'Follow-up fragments exceed the original triangle area')


def main():
    import unreal as u
    spec = importlib.util.spec_from_file_location('surface_import', ROOT / 'scripts/unreal/surface-repair-import.py')
    base = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(base)
    h = base.module('visual-upgrade-import.py')
    require = base.require
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    require(Path(u.Paths.project_dir()).resolve() == project, 'Wrong isolated follow-up project')
    plan_path = output / os.environ.get('DOM_SURFACE_FOLLOWUP_PLAN', 'native-surface-followup-plan.json')
    plan = json.loads(plan_path.read_text())
    require(plan['status'] == 'native-post-import-surface-plan-validated', 'Audited post-import plan required')
    report_path = output / 'visual-import-report.json'
    previous_bytes = report_path.read_bytes()
    require(h.sha(report_path) == plan['previousImportReportSha256'], 'Follow-up import report binding changed')
    previous = json.loads(previous_bytes)
    require(previous['status'] == 'visual-upgrade-import-validated' and previous['savedReloaded'],
            'Successful previous native import required')
    clone = json.loads((output / 'source-clone.json').read_text())
    content = project / 'Content'
    baseline = h.inventory(content)
    require(baseline == previous['finalContentHashes'], 'Previous native imported Content changed')
    require(h.sha(content / base.MAP_FILE) == plan['sourceMapSha256'], 'Follow-up actual-native map is stale')
    require(h.sha(plan['sourceScenePath']) == plan['sourceSceneSha256']
            and h.sha(plan['sourceObjPath']) == plan['sourceObjSha256'], 'Follow-up native export changed')
    scene = json.loads(Path(plan['sourceScenePath']).read_text())
    require(scene.get('coordinateEncoding') == '%.17g', 'Exact actual-native coordinate export required')
    for name, digest in plan['pipelineFiles'].items():
        require(h.sha(ROOT / name) == digest, 'Follow-up authoring pipeline changed: ' + name)
    for field in ('inputFiles', 'proofInputs'):
        for name, digest in plan.get(field, {}).items():
            require(h.sha(Path(name)) == digest, 'Follow-up diagnostic input changed: ' + name)
    for name, value in plan.get('proof', {}).items():
        if name.endswith('Path') and name[:-4] + 'Sha256' in plan['proof']:
            require(h.sha(Path(value)) == plan['proof'][name[:-4] + 'Sha256'],
                    'Follow-up geometric proof input changed: ' + name)
    stage = plan.get('stage', 'ReverseShellR1')
    require(stage and all(c.isalnum() for c in stage), 'Invalid owned repair stage namespace')
    namespace = '/Game/Brezi/VisualUpgrade/SurfaceRepair20261018/' + stage
    archive = output / 'repair-stages' / stage
    archive.mkdir(parents=True, exist_ok=False)
    (archive / 'previous-visual-import-report.json').write_bytes(previous_bytes)
    (archive / 'before-map.umap').write_bytes((content / base.MAP_FILE).read_bytes())
    require(h.sha(archive / 'before-map.umap') == plan['sourceMapSha256'], 'Follow-up recovery map differs')
    report = json.loads(previous_bytes)
    report.update(status='pending', nativeProcessId=os.getpid(), previousImportReportSha256=h.sha(report_path),
                  previousImportReportPath=str(archive / 'previous-visual-import-report.json'),
                  visualQualityAccepted=False)
    report.setdefault('followupStages', []).append({'stage': stage, 'planSha256': h.sha(plan_path),
        'planPath': str(plan_path), 'beforeContentHashes': baseline, 'objects': len(plan['objects']),
        'beforeMapBackupPath': str(archive / 'before-map.umap'), 'beforeMapSha256': plan['sourceMapSha256']})
    pipeline = {str(ROOT / name): digest for name, digest in plan['pipelineFiles'].items()}
    for name in ('surface-post-import-repair.py', 'surface-repair-import.py', 'visual-upgrade-import.py',
                 'kitchen-wall-fit-import.py', 'doors.py'):
        path = ROOT / 'scripts/unreal' / name
        pipeline[str(path)] = h.sha(path)
    report['pipelineFiles'].update(pipeline)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    require(levels.load_level(base.MAP), 'Cannot load native follow-up map')
    original = base.witness(u, actors, h)
    h.save(archive / 'before-witness.json', original)
    report['followupStages'][-1]['actorCountBefore'] = len(original)
    by_path = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    passes = [{'pass': 'actual-native-' + stage, 'bindings': [], 'renderChanges': [], 'addedActors': []}]
    try:
        for object_ in plan['objects']:
            native = object_['native']
            actor = by_path[native['actor']]
            component = next(c for c in actor.get_components_by_class(u.StaticMeshComponent)
                             if c.get_path_name() == native['component'])
            source = component.get_editor_property('static_mesh')
            require(source.get_path_name() == native['mesh'] and source.get_num_lods() == 1,
                    'Follow-up native mesh or single LOD binding differs')
            require(actor.get_class() == u.StaticMeshActor.static_class()
                    and len(actor.get_components_by_class(u.StaticMeshComponent)) == 1,
                    'Only simple static mesh actors may receive a follow-up visual')
            require(component.get_editor_property('mobility') == u.ComponentMobility.STATIC
                    and not actor.actor_has_tag('BreziDoorMovable'), 'Dynamic follow-up source is forbidden')
            require(not original[actor.get_path_name()]['hidden'] and component.is_visible()
                    and not component.get_editor_property('hidden_in_game')
                    and component.get_editor_property('render_in_main_pass'), 'Follow-up source is not rendered')
            depth = [base.material_depth_state(u, component.get_material(slot))
                     for slot in range(component.get_num_materials()) if component.get_material(slot)]
            require(all(row['staticDepthVerified'] for row in depth), 'Follow-up depth is animated or unresolved')
            dynamic = u.DynamicMesh()
            _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
                source, dynamic, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
            require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read actual follow-up source')
            edits = object_['edits']
            require(edits, 'Empty follow-up repair')
            for edit in edits:
                validate_fragments(base, edit)
                valid, a, b, c = u.GeometryScript_MeshQueries.get_triangle_positions(dynamic, edit['triangleIndex'])
                require(valid, 'Follow-up face ID missing')
                points = []
                for vertex in (a, c, b):
                    point = component.get_world_transform().transform_location(vertex)
                    points.append([point.x * 10, -point.y * 10, point.z * 10])
                require(points == edit['originalTriangleMm'],
                        'Follow-up original face differs from exact %.17g native export')
            # Exact full-precision binding was checked above. The shared edit
            # engine keeps authored UVs/normals/material slots on retained faces.
            dynamic, proof = base.clipped_mesh(u, source, edits)
            proof['sourceFaceBinding'] = 'Exact native ID and full-precision %.17g transformed triangle corners'
            source_nanite = base.nanite_state(source)
            source_hi_res = u.GeometryScript_AssetUtils.get_num_static_mesh_lods_of_type(
                source, u.GeometryScriptLODType.HI_RES_SOURCE_MODEL) > 0
            visual_actor = None
            if proof['afterTriangles']:
                path = namespace + '/SM_Repair_' + object_['id']
                require(not u.EditorAssetLibrary.does_asset_exist(path), 'Fresh follow-up visual asset required')
                replacement = u.EditorAssetLibrary.duplicate_asset(source.get_path_name(), path)
                require(replacement is not None, 'Cannot copy follow-up visual source')
                proof['nativeSourceAndRenderReadback'] = base.write_visual_mesh(u, dynamic, replacement, source_hi_res)
                require(base.nanite_state(replacement) == source_nanite, 'Follow-up Nanite settings differ')
                source_id = native.get('sourceId')
                if not source_id:
                    source_id, _ = base.module('kitchen-wall-fit-import.py').source_identity(u, actor, component)
                u.EditorAssetLibrary.set_metadata_tag(replacement, 'photoreal_source_id', source_id or object_['id'])
                u.EditorAssetLibrary.set_metadata_tag(replacement, 'visual_only', 'true')
                u.EditorAssetLibrary.set_metadata_tag(replacement, 'BreziSurfaceFollowupPlanSha256', h.sha(plan_path))
                visual_actor = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(0, 0, 0))
                require(visual_actor is not None, 'Cannot spawn follow-up visual')
                visual_actor.set_actor_label('VU_' + stage + '_' + object_['id'] + ' · ' + object_.get('name', ''))
                visual_actor.tags = ['BreziVisualUpgrade20261008', 'BreziStrictCoplanarRepair', object_['id']]
                visual = visual_actor.get_component_by_class(u.StaticMeshComponent)
                visual.set_editor_property('component_tags', [u.Name('BreziStrictCoplanarRepair')])
                visual.set_mobility(u.ComponentMobility.STATIC)
                visual.set_static_mesh(replacement)
                visual.set_world_transform(component.get_world_transform(), False, True)
                for slot in range(component.get_num_materials()):
                    visual.set_material(slot, component.get_material(slot))
                base.copy_render_settings(component, visual)
                visual.set_editor_property('affect_distance_field_lighting', False)
                visual.set_editor_property('affect_dynamic_indirect_lighting', False)
                visual.set_collision_profile_name('NoCollision')
                visual.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
                visual.set_editor_property('can_ever_affect_navigation', False)
                visual.set_editor_property('generate_overlap_events', False)
                passes[0]['addedActors'].append(visual_actor.get_path_name())
            flags_before = {flag: bool(component.get_editor_property(flag)) for flag in base.FLAGS}
            flags_after = {flag: flags_before[flag] if flag in
                ('affect_distance_field_lighting', 'affect_dynamic_indirect_lighting') else False for flag in base.FLAGS}
            for flag, value in flags_after.items():
                component.set_editor_property(flag, value)
            passes[0]['renderChanges'].append({'actor': actor.get_path_name(), 'component': component.get_path_name(),
                'before': {'renderFlags': flags_before}, 'after': {'renderFlags': flags_after}})
            report['surfaceRepairs'].append({'id': object_['id'], 'native': native, **proof, 'repairStage': stage,
                'replacementActor': visual_actor.get_path_name() if visual_actor else None,
                'nativeMaterialDepth': depth, 'sourceNaniteSettingsPreserved': source_nanite,
                'sourceAndVisualLodCount': 1})
        expected = h.expected_witness(original, passes)
        before_save = base.witness(u, actors, h)
        h.verify_witness(expected, before_save, passes)
        require(u.EditorAssetLibrary.save_directory(namespace, only_if_is_dirty=True, recursive=True),
                'Cannot save follow-up visual namespace')
        require(levels.save_current_level(), 'Cannot save follow-up map')
        require(u.EditorLoadingAndSavingUtils.new_blank_map(False), 'Cannot unload follow-up map')
        require(levels.load_level(base.MAP), 'Cannot reload follow-up map')
        reloaded = base.witness(u, actors, h)
        h.verify_witness(expected, reloaded, passes)
        additions = {c['path']: path for path in passes[0]['addedActors'] for c in before_save[path]['components']}
        roundtrip = base.module('kitchen-wall-fit-import.py').verify_saved_witness(before_save, reloaded, additions)
        base.verify_doors(u, actors, project, report['doorBindings'])
        after = h.inventory(content)
        require(baseline.keys() <= after.keys(), 'Follow-up removed an existing asset')
        changed_now = [name for name in baseline if baseline[name] != after[name]]
        additions_now = sorted(after.keys() - baseline.keys())
        require(changed_now == [base.MAP_FILE], 'Follow-up changed an existing asset: ' + str(changed_now))
        prefix = namespace.removeprefix('/Game/') + '/'
        require(all(name.startswith(prefix) for name in additions_now), 'Follow-up asset escaped its owned namespace')
        original_hashes = clone['sourceHashes']['Content']
        changed_original = [name for name in original_hashes if original_hashes[name] != after[name]]
        all_additions = sorted(after.keys() - original_hashes.keys())
        require(changed_original == [base.MAP_FILE], 'Follow-up changed protected original Content')
        require(h.inventory(Path(clone['sourceProject']) / 'Content') == original_hashes, 'Original donor changed')
        require(all(h.sha(path) == digest for path, digest in report['pipelineFiles'].items()),
                'Native follow-up pipeline changed while running')
        report['followupStages'][-1].update(afterContentHashes=after, savedReloaded=True,
            changedExistingAssets=changed_now, addedAssets=additions_now, maximumTransformRoundtripError=roundtrip,
            actorCountAfter=len(reloaded))
        h.save(archive / 'after-witness.json', reloaded)
        report['followupStages'][-1]['beforeWitnessSha256'] = h.sha(archive / 'before-witness.json')
        report['followupStages'][-1]['afterWitnessSha256'] = h.sha(archive / 'after-witness.json')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True,
            protectedGeometryCollisionAndPlacementPreserved=True,
            passes=report['passes'] + passes, actorCountAfter=len(reloaded),
            changedAssets=changed_original + all_additions, finalContentHashes=after,
            sourceMapSha256=h.sha(content / base.MAP_FILE), addedAssets=len(all_additions),
            originalCollisionWalkingDoorMotionAndMaterialsByteIdentical=True)
        h.save(output / 'visual-final-witness.json', reloaded)
        u.log('BREZI_POST_IMPORT_SURFACE_REPAIR_VALIDATED')
    except Exception as error:
        report.update(status='failed', error=str(error), failedContentHashes=h.inventory(content))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        h.save(report_path, report)


if __name__ == '__main__':
    main()
