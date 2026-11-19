"""Add the shared C/B/B firewood store to a clone of the currently selected garden."""
from datetime import datetime, timezone
from importlib import util
import json
import math
import os
from pathlib import Path


HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('firewood_visual', HERE/'visual-upgrade-import.py')
visual = util.module_from_spec(spec)
spec.loader.exec_module(visual)
require = visual.require
NAMESPACE = visual.NAMESPACE + '/GardenFirewood'
TAG = 'BreziFirewoodRack'


def show_in_editor(u, data):
    """Frame the open face in the active editor viewport after preserving the saved map."""
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    viewport = levels.get_active_viewport_config_key()
    if viewport not in levels.get_viewport_config_keys():
        return
    x, y, z = data['hull']['center']
    yaw = math.radians(data['hull']['yaw'])
    # Look along the aisle from the house side, a little streetward of the stack.
    eye = u.Vector(x + 215*math.sin(yaw) - 145*math.cos(yaw),
                   y - 215*math.cos(yaw) - 145*math.sin(yaw), z + 84)
    target = u.Vector(x, y, z)
    levels.set_level_viewport_camera_info(eye, u.MathLibrary.find_look_at_rotation(eye, target), viewport)


def place(u, actors, label, center, yaw=0.):
    actor = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(*center), u.Rotator(0., 0., yaw))
    require(actor, 'Cannot place ' + label)
    actor.set_actor_label(label)
    actor.set_folder_path('Brezi/Garden/Firewood')
    actor.set_editor_property('tags', ['BreziGenerated', 'BreziVisualUpgrade20261008', TAG])
    component = actor.get_component_by_class(u.StaticMeshComponent)
    component.set_mobility(u.ComponentMobility.STATIC)
    component.set_editor_property('can_ever_affect_navigation', False)
    component.set_editor_property('generate_overlap_events', False)
    return actor, component


def add_hull(u, actors, hull):
    a, c = place(u, actors, 'Firewood store | walking collision', hull['center'], hull['yaw'])
    require(c.set_static_mesh(u.EditorAssetLibrary.load_asset('/Engine/BasicShapes/Cube.Cube')),
            'Could not create firewood walking hull')
    a.set_actor_scale3d(u.Vector(*(dim/100. for dim in hull['size'])))
    a.set_actor_hidden_in_game(True)
    c.set_visibility(False)
    c.set_hidden_in_game(True)
    c.set_render_in_main_pass(False)
    c.set_render_in_depth_pass(False)
    c.set_cast_shadow(False)
    c.set_visible_in_ray_tracing(False)
    c.set_affect_distance_field_lighting(False)
    c.set_affect_dynamic_indirect_lighting(False)
    c.set_affect_indirect_lighting_while_hidden(False)
    c.set_editor_property('can_character_step_up_on', u.CanBeCharacterBase.ECB_NO)
    c.set_collision_profile_name('Custom')
    c.set_collision_enabled(u.CollisionEnabled.QUERY_ONLY)
    c.set_collision_object_type(u.CollisionChannel.ECC_WORLD_STATIC)
    c.set_collision_response_to_all_channels(u.CollisionResponseType.ECR_IGNORE)
    c.set_collision_response_to_channel(u.CollisionChannel.ECC_PAWN, u.CollisionResponseType.ECR_BLOCK)
    return a.get_path_name()


def add_visuals(u, actors, data, folder):
    parts = data['parts']
    stats = {part['id']: dict(id=part['id']+'_LOD0', bounds=part['bounds'],
                              triangles=len(part['indices'])//3) for part in parts}
    glb = folder/'Firewood.glb'
    visual.module('rural-import.py').write_glb(glb, dict(meshes=parts))
    meshes = visual.module('garden-greenhouse-beds.py').import_geometry(u, NAMESPACE, glb, stats)
    assets = u.EditorAssetLibrary
    tools = u.AssetToolsHelpers.get_asset_tools()
    graph = visual.module('visual-upgrade-exterior.py').Writer(u, NAMESPACE)
    result = {}
    for part in parts:
        key = part['id']
        mesh = meshes[key]
        material = tools.create_asset('M_'+key, NAMESPACE+'/Finishes', u.Material, u.MaterialFactoryNew())
        require(material, 'Could not create finish for '+part['label'])
        graph.out(graph.vector(material, 'source-albedo', part['color']), 'BASE_COLOR')
        graph.out(graph.scalar(material, 'source-roughness', part['roughness']), 'ROUGHNESS')
        graph.out(graph.scalar(material, 'source-metallic', part['metallic']), 'METALLIC')
        require(not list(u.MaterialEditingLibrary.recompile_material(material) or []) and
                assets.save_loaded_asset(material, False), 'Could not compile '+key)
        mesh.set_material(0, material)
        mesh.set_editor_property('has_navigation_data', False)
        require(assets.save_loaded_asset(mesh, False), 'Could not save '+key)
        actor, component = place(u, actors, part['label'], data['origin'])
        require(component.set_static_mesh(mesh), 'Could not place '+key)
        component.set_collision_profile_name('NoCollision')
        component.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        component.set_material(0, material)
        result[actor.get_path_name()] = dict(triangles=stats[key]['triangles'], material=material.get_path_name(),
                                              mesh=mesh.get_path_name())
    return result


def check_scene(u, actors, original, renderers, blocker):
    witness = visual.witness(u, actors)
    visual.verify_witness(original, {p: r for p, r in witness.items() if p != blocker},
                          [dict(addedActors=list(renderers))])
    tagged = {a.get_path_name(): a for a in actors.get_all_level_actors() if a.actor_has_tag(TAG)}
    require(set(tagged) == set(renderers) | {blocker}, 'Unexpected rack actors')
    hull = tagged[blocker].get_component_by_class(u.StaticMeshComponent)
    require(not hull.is_visible() and hull.get_collision_enabled() == u.CollisionEnabled.QUERY_ONLY and
            hull.get_collision_response_to_channel(u.CollisionChannel.ECC_PAWN) == u.CollisionResponseType.ECR_BLOCK,
            'Rack lost its closed walking volume')
    for path, entry in renderers.items():
        comp = tagged[path].get_component_by_class(u.StaticMeshComponent)
        mesh = comp.get_editor_property('static_mesh')
        require(comp.is_visible() and mesh.get_path_name() == entry['mesh'] and
                comp.get_material(0).get_path_name() == entry['material'] and
                mesh.get_num_triangles(0) == entry['triangles'], 'Saved firewood mesh differs')
    return witness


def main():
    import unreal as u
    # project_dir() may be relative to the engine binary, particularly in a GUI session.
    project = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve()
    output = Path(os.environ.get('DOM_VISUAL_OUTPUT') or project.parents[1]).resolve()
    root = HERE.parents[1]
    require(output.parent == root/'output/unreal' and project == output/'Project/BreziTwin',
            'Open the firewood candidate project')
    content = project/'Content'
    clone = json.loads((output/'source-clone.json').read_bytes())
    require(clone['status'] == 'latest-installed-project-cloned-validated' and
            Path(clone['project']).resolve() == project and Path(clone['sourceProject']).resolve() != project,
            'Expected the isolated clone of the selected house')
    baseline = clone['sourceHashes']['Content']
    interactive = not os.environ.get('DOM_VISUAL_OUTPUT')
    payload = output/'assets/firewood/firewood.json'
    data = json.loads(payload.read_bytes())
    require(data['rackId'] == 'SITE-FIREWOOD-RACK' and len(data['parts']) > 1, 'Missing loaded firewood geometry')
    require(all(visual.sha(root/p) == digest for p, digest in data['sources'].items()), 'Re-export the current rack')
    report_path = output/'visual-import-report.json'
    previous = json.loads(report_path.read_bytes()) if report_path.exists() else {}
    if previous.get('status') == 'visual-upgrade-import-validated':
        require(previous.get('savedReloaded') and previous['sourceMapSha256'] == visual.sha(content/visual.MAP_FILE)
                and previous['sourceGeometrySha256'] == visual.sha(payload)
                and all(visual.sha(content/p) == previous['finalContentHashes'][p]
                        for p in previous['changedAssets']),
                'Saved rack or its source geometry differs')
        u.log('Firewood store already present in the saved C/B/B garden.')
        world = u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world()
        if interactive and world and world.get_path_name().split('.')[0] == visual.MAP:
            show_in_editor(u, data)
        return
    # A runtime-ready copy also stages the very same payload for Shipping.
    # It is the one allowed extra input when baking this copy in the editor.
    runtime_data = 'Data/firewood.json'
    before = visual.inventory(content)
    expected = dict(baseline)
    if runtime_data not in baseline and runtime_data in before:
        expected[runtime_data] = visual.sha(payload)
    require(before == expected, 'Candidate differs from its donor or its staged firewood geometry')
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    dirty_maps = u.EditorLoadingAndSavingUtils.get_dirty_map_packages()
    require(not dirty_maps, 'Save or discard the edited map before importing the firewood store')
    world = u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world()
    current_path = world.get_path_name().split('.')[0] if world else None
    del world
    if current_path != visual.MAP:
        require(levels.load_level(visual.MAP), 'Cannot open the cloned garden')
    original = visual.witness(u, actors)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        visual.audit(u, actors, output, original)
        return
    folder = output/'assets/firewood'
    report = dict(status='pending', activeDesign='C/B/B', streetAndRightSetbackMm=3000,
                  baselineContentHashes=baseline, nativeProcessId=os.getpid(), sourceGeometrySha256=visual.sha(payload))
    try:
        require(not any(a.actor_has_tag(TAG) for a in actors.get_all_level_actors()), 'Rack already in the map')
        renderers = add_visuals(u, actors, data, folder)
        blocker = add_hull(u, actors, data['hull'])
        updated = check_scene(u, actors, original, renderers, blocker)
        require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True)
                and levels.save_current_level(), 'Cannot save firewood store')
        require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
                'Cannot reload the firewood store')
        reloaded = check_scene(u, actors, original, renderers, blocker)
        require(updated == reloaded, 'Native scene changed on reload')
        final = visual.inventory(content)
        changed = sorted(p for p in baseline if final.get(p) != baseline[p])
        added = sorted(final.keys() - baseline.keys())
        require(changed == [visual.MAP_FILE] and added and
                all(p.startswith('Brezi/VisualUpgrade/GardenFirewood/') or
                    (p == runtime_data and final[p] == expected.get(p)) for p in added),
                'Unexpected native content change')
        report.update(status='visual-upgrade-import-validated', savedReloaded=True,
                      protectedGeometryCollisionAndPlacementPreserved=True, actorCountBefore=len(original),
                      actorCountAfter=len(reloaded), finalContentHashes=final, changedAssets=changed + added,
                      sourceMapSha256=final[visual.MAP_FILE], renderers=renderers, collisionActor=blocker,
                      hull=data['hull'], originCm=data['origin'])
        u.log('Firewood store saved and verified in the C/B/B garden.')
    except Exception as exc:
        report.update(status='failed', error=str(exc))
        raise
    finally:
        report['generatedAt'] = datetime.now(timezone.utc).isoformat()
        visual.save(output/'visual-import-report.json', report)
    if interactive:
        show_in_editor(u, data)


if __name__ == '__main__':
    main()
