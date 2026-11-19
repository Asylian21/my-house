"""Small rounded edge visuals; original source geometry stays the collider."""
import hashlib
import json
import re
from pathlib import Path

TAG = 'BreziVisualUpgrade20261008'
FLAGS = ('render_in_main_pass', 'render_in_depth_pass', 'cast_shadow',
         'visible_in_ray_tracing', 'affect_distance_field_lighting', 'affect_dynamic_indirect_lighting')


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def radius_for(record):
    """Authoring radii in cm. Only solid furniture/frames, no structural walls."""
    name = record['name'].lower()
    metadata = record.get('metadata', {})
    if '· door ·' in name or any(metadata.get(k) for k in ('doorId', 'doorMotion', 'walkSurface', 'dynamicCameraOccluder')):
        return None
    if name.startswith('kitchen-'):
        if any(word in name for word in ('dubový blok', 'dvierka', 'zásuvky', 'zásuvka', 'nadstavba', 'bočnica', 'pracovná doska', 'kamenná doska')):
            return .12
    if name.startswith('living-103-dining') and any(word in name for word in ('dubová', 'dubový', 'dubové')):
        return .20
    if name.startswith('living-103-tv') and any(word in name for word in ('dub', 'skrinka', 'polica')):
        return .15
    if (record.get('group') == 'Windows' and record.get('materialNames') == ['real-glass-frame']
            and any(word in name for word in ('okno ', 'portál ', 'výplň otvoru ', 'presklenie', 'svetlík'))):
        return .08
    if (name.startswith(('c-bathroom-', 'bathroom-fitout-', 'wc-fitout-', 'c-bedroom-',
                         'c-boy-', 'c-girl-', 'office-fitout-', 'office-'))
            and any(word in name for word in ('skrinka', 'dubový', 'dubová', 'bezúchytkové čelo', 'polica', 'skriňa'))):
        materials = ' '.join(record.get('materialNames', [])).lower()
        if not any(word in materials for word in ('fabric', 'upholstery', 'woven', 'rug', 'glass', 'mirror', 'light', 'display')):
            return .12
    return None


def bounds(mesh):
    b = mesh.get_bounding_box()
    return [[float(getattr(v, k)) for k in 'xyz'] for v in (b.min, b.max)]


def apply(u, actors, output, namespace='/Game/Brezi/VisualUpgrade'):
    output = Path(output)
    scene_path = output / 'geometry/scene.json'
    require(scene_path.is_file(), 'Staged source geometry is required: ' + str(scene_path))
    clone = json.loads((output / 'source-clone.json').read_text())
    pin = clone.get('geometry', {})
    require(Path(pin.get('directory', '')).resolve() == scene_path.parent.resolve(), 'Clone geometry directory pin mismatch')
    scene_hash = hashlib.sha256(scene_path.read_bytes()).hexdigest()
    require(scene_hash == pin.get('inputHashes', {}).get('scene.json'), 'Staged scene does not match clone geometry input hash')
    donor_scene = Path(pin.get('sourceDirectory', '')) / 'scene.json'
    require(donor_scene.is_file() and hashlib.sha256(donor_scene.read_bytes()).hexdigest() == scene_hash,
            'Staged scene does not match validated source geometry')
    scene = json.loads(scene_path.read_text())
    require(scene.get('activeDesign') == {'variant': 'C', 'livingLayout': 'B', 'heatingLayout': 'B'}, 'Only active C/B/B is supported')
    placement = scene['house']['placement']
    require(placement['streetSetbackMm'] == placement['eastSetbackMm'] == 3000, 'Source setback contract changed')
    records = {o['id']: o for o in scene['objects']}
    require(hasattr(u, 'GeometryScript_AssetUtils'), 'GeometryScripting editor plugin is required')
    library = u.EditorAssetLibrary
    report = {'kind': 'rounded-house-edges', 'bindings': [], 'materials': [],
              'scenePath': str(scene_path.resolve()), 'sourceScenePath': str(donor_scene.resolve()), 'sceneSha256': scene_hash,
              'renderChanges': [], 'addedActors': [], 'meshes': [], 'skipped': []}
    targets = []
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if isinstance(c, u.InstancedStaticMeshComponent) or not c.is_visible() or c.get_editor_property('hidden_in_game'):
                continue
            if not c.get_editor_property('render_in_main_pass') or c.get_editor_property('mobility') != u.ComponentMobility.STATIC:
                continue
            mesh = c.get_editor_property('static_mesh')
            if not mesh:
                continue
            ids = set(re.findall(r'DOM_[0-9]{5}', actor.get_actor_label() + ' ' + mesh.get_name() + ' ' + str(actor.tags)))
            if len(ids) != 1 or next(iter(ids)) not in records:
                continue
            id_ = next(iter(ids))
            radius = radius_for(records[id_])
            if radius is None or c.get_num_materials() != 1:
                continue
            if (original_path := mesh.get_path_name()).startswith('/Game/Brezi/Photoreal/Geometry/'):
                report['skipped'].append({'id': id_, 'source': original_path, 'reason': 'existing-authored-rounded-geometry-preserved'})
                continue
            # Keep compound props and previously soft furniture outside this pass.
            if mesh.get_num_triangles(0) > 1000:
                report['skipped'].append({'id': id_, 'reason': 'already-detailed-or-compound-mesh'})
                continue
            targets.append((id_, actor, c, mesh, radius))
    for id_, actor, c, original, radius in targets:
        dynamic = u.DynamicMesh()
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
            original, dynamic, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
        require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read source edge mesh: ' + id_)
        weld = u.GeometryScriptWeldEdgesOptions(tolerance=.0001, only_unique_pairs=True)
        u.GeometryScript_MeshRepair.weld_mesh_edges(dynamic, weld)
        _, selection = u.GeometryScript_MeshSelection.select_mesh_sharp_edges(dynamic, 80.0)
        _, edge_count = u.GeometryScript_MeshSelection.get_mesh_unique_selection_info(dynamic, selection)
        if edge_count == 0:
            report['skipped'].append({'id': id_, 'reason': 'no-hard-right-angle-edges'})
            continue
        extent = bounds(original)
        smallest = min(b - a for a, b in zip(*extent))
        bevel = min(radius, smallest * .08)
        if bevel < .015:
            report['skipped'].append({'id': id_, 'reason': 'thin-detail-preserved'})
            continue
        options = u.GeometryScriptMeshBevelSelectionOptions(bevel_distance=bevel, infer_material_id=True,
                                                            subdivisions=2, round_weight=1.0)
        u.GeometryScript_MeshModeling.apply_mesh_bevel_edge_selection(dynamic, selection, options)
        u.GeometryScript_Normals.compute_split_normals(dynamic,
            u.GeometryScriptSplitNormalsOptions(opening_angle_deg=60.0), u.GeometryScriptCalculateNormalsOptions())
        path = namespace + '/Geometry/SM_Rounded_' + id_
        mesh = library.duplicate_asset(original.get_path_name().split('.')[0], path)
        require(mesh is not None, 'Cannot clone source edge mesh')
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(
            dynamic, mesh, u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True), u.GeometryScriptMeshWriteLOD(), False)
        require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot write rounded edge mesh')
        require(mesh.get_num_triangles(0) > original.get_num_triangles(0), 'Bevel did not add edge geometry')
        after_bounds = bounds(mesh)
        # Rounding cuts the existing silhouette inward, with at most a local bevel radius.
        require(max(abs(a - b) for aa, bb in zip(extent, after_bounds) for a, b in zip(aa, bb)) <= bevel * 2 + .005,
                'Rounded edge moved source bounds beyond authoring radius')
        require(library.save_loaded_asset(mesh, only_if_is_dirty=False), 'Cannot save rounded edge mesh')
        visual = actors.spawn_actor_from_class(u.StaticMeshActor, actor.get_actor_location(), actor.get_actor_rotation())
        require(visual is not None, 'Cannot create rounded edge visual')
        visual.set_actor_label('VU_Rounded_' + id_)
        visual.set_editor_property('tags', [u.Name(TAG)])
        visual.set_folder_path('Brezi/VisualUpgrade/RoundedEdges')
        vc = visual.get_component_by_class(u.StaticMeshComponent)
        vc.set_mobility(u.ComponentMobility.STATIC)
        vc.set_static_mesh(mesh)
        vc.set_world_transform(c.get_world_transform(), False, False)
        vc.set_material(0, c.get_material(0))
        vc.set_collision_profile_name('NoCollision')
        vc.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        vc.set_editor_property('can_ever_affect_navigation', False)
        vc.set_editor_property('generate_overlap_events', False)
        previous = {'renderFlags': {name: bool(c.get_editor_property(name)) for name in FLAGS}}
        for name in FLAGS:
            c.set_editor_property(name, False)
        report['renderChanges'].append({'actor': actor.get_path_name(), 'component': c.get_path_name(),
            'before': previous, 'after': {'renderFlags': {name: False for name in FLAGS}}})
        report['addedActors'].append(visual.get_path_name())
        report['meshes'].append({'id': id_, 'sourceName': records[id_]['name'], 'source': original.get_path_name(),
            'visual': mesh.get_path_name(), 'bevelRadiusMm': bevel * 10, 'sharpEdges': edge_count,
            'beforeTriangles': original.get_num_triangles(0), 'afterTriangles': mesh.get_num_triangles(0),
            'beforeBoundsCm': extent, 'afterBoundsCm': after_bounds})
    report['status'] = 'rounded-edges-authored' if report['meshes'] else 'existing-edge-detail-preserved-no-new-hard-edge-targets'
    return report
