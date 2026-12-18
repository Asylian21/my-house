"""C/B/B 1.07. Default east-wall boiler assembly and the original switchable layout."""
from copy import deepcopy
from datetime import datetime, timezone
from importlib import util
import json
from math import dist
import os
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_visual', HERE / 'visual-upgrade-import.py')
visual = util.module_from_spec(spec)
spec.loader.exec_module(visual)
import dom_boiler_walking as walking
import dom_boiler_flue as flue

require = visual.require
hardware = visual.module('interior-textiles-utility.py')
NAMESPACE = visual.NAMESPACE + '/Dom2/Boiler'
FITOUT = 'TECHNICAL-PLUS15-DBOS800'
REAR = walking.REAR
BODY = (REAR[0] - 200.5, REAR[1] + 1005.1, 1)
HOPPER = (BODY[0] - 2 * (264.2 - 200.5), BODY[1], 1)
FEED = (REAR[0] + 200.5, BODY[1], -1)
KEYS = ('Steel', 'Graphite', 'Enamel', 'Amber', 'Instruments')
VIEWS = 'Data/viewpoints.json'
CAMERAS = 'dom-boiler-views.json'
LAYOUT_TAG = 'BreziTechMove='
LAYOUT_COUNTS = dict(Unit=50, Cabinet=42, Proxy=5, Old=26, Wall=9)


def tag_layout(u, actor, role, row=None):
    """Keep the original component visibility and collision state, including hidden walking proxies."""
    tags = sorted(map(str, actor.get_editor_property('tags')))
    require(role in LAYOUT_COUNTS and not any(t.startswith(LAYOUT_TAG) for t in tags),
            'Invalid or duplicate layout tag on ' + actor.get_actor_label())
    actor.modify()
    tags = sorted([*tags, LAYOUT_TAG + role])
    actor.set_editor_property('tags', tags)
    if row is not None:
        row['tags'] = tags
    if role in ('Old', 'Wall'):
        component = actor.get_component_by_class(u.StaticMeshComponent)
        component.modify()
        component.set_editor_property('cast_hidden_shadow', False)
        component.set_affect_indirect_lighting_while_hidden(False)
    if role == 'Old':
        actor.set_actor_hidden_in_game(True)
        if row is not None:
            row['hidden'] = True


def verify_layouts(rows, original, copies):
    counts = dict.fromkeys(LAYOUT_COUNTS, 0)
    for path, row in rows.items():
        roles = [t[len(LAYOUT_TAG):] for t in row['tags'] if t.startswith(LAYOUT_TAG)]
        if not roles:
            continue
        require(len(roles) == 1 and roles[0] in counts, 'Unexpected layout tags on ' + path)
        role = roles[0]
        counts[role] += 1
        component, = row['components']
        require(row['hidden'] == (role in ('Old', 'Proxy')) and
                component['visible'] == (role != 'Proxy') and component['hiddenInGame'] == (role == 'Proxy'),
                'Unexpected layout visibility on ' + path)
        if role in ('Old', 'Wall'):
            require('NO_COLLISION' in component['collision'], 'Switchable detail blocks walking: ' + path)
    require(counts == LAYOUT_COUNTS and len(copies) == len(set(copies.values())) == len(KEYS),
            'Incomplete technical room layout: ' + str(counts))
    for source, duplicate in copies.items():
        before, = original[source]['components']
        after, = rows[duplicate]['components']
        require(LAYOUT_TAG + 'Old' in rows[duplicate]['tags'] and LAYOUT_TAG + 'Wall' in rows[source]['tags']
                and {**after, 'path': before['path']} == before, 'Changed original hardware: ' + source)
    return dict(default='Wall', counts=counts, copies=copies)


def pose_for(label):
    """Meshes were baked in world coordinates. Rotate the doors and display, never mirror them."""
    name = label.split(' · ')[0]
    if name in walking.OFFSETS_CM:
        return (*walking.OFFSETS_CM[name], 1)
    if label == 'Interior finish | BoilerEnamel':
        return BODY
    match = re.match(r'(?:VU_Clipped_)?DOM_(\d{5}) · ', label)
    if not match or FITOUT not in label:
        return None
    item = int(match[1])
    if not 778 <= item <= 824 or item == 822:  # replace the ceiling riser
        return None
    if item in (813, 814, 819):  # diagonal auger, motor and flexible hose
        return FEED
    if 805 <= item <= 812 or item == 824:
        return HOPPER
    return BODY


def placed(pose, point):
    dx, dy, sign = pose
    x, y, z = point
    return (dx + sign*y, dy - x, z)


def hardware_parts(records):
    """Rebuild the shared material batches without moving tank fittings or reversing LCD text."""
    atlas = visual.module('interior-textiles-utility-instruments.py').uv_rect
    parts = {k: hardware.geometry.Part(k) for k in (*KEYS, 'Brass')}
    hardware.boiler(parts, records, atlas)
    for part in parts.values():
        row = part.row
        row['verticesCm'] = [placed(BODY, v) for v in row['verticesCm']]

    feed = {k: hardware.geometry.Part(k) for k in KEYS}
    hardware.hopper_and_drive(feed, records)
    for key, part in feed.items():
        target = parts[key].row
        base = len(target['verticesCm'])
        target['verticesCm'].extend(placed(FEED, v) for v in part.row['verticesCm'])
        target['uvs'].extend(part.row['uvs'])
        # Restore outward normals after reflecting just the pellet accessories.
        indices = part.row['indices']
        for i in range(0, len(indices), 3):
            a, b, c = indices[i:i+3]
            target['indices'].extend((base+a, base+c, base+b))

    hardware.tank(parts, records, atlas)
    del parts['Brass']  # existing brass mesh is entirely on the 800 L tank
    return parts


def relocate(u, actors, expected):
    transform = visual.module('performance-optimize.py').transform
    moved = {}
    retained = []
    fixtures = {}
    cabinet = []
    for actor in actors.get_all_level_actors():
        label = actor.get_actor_label()
        if label.startswith('Heating B | ') and label.split(' | ')[1] in KEYS:
            fixtures[label.split(' | ')[1]] = actor
        pose = pose_for(label)
        key = label.split(' · ')[0]
        shelf = 'TECHNICAL-SHELVING-B · OPEN-SHELVING' in label and key != walking.SHELF
        original_only = shelf or key == 'DOM_00822' or label == 'Dom2 | Interior | Utility'
        storage = 'TECHNICAL-STORAGE-COMPACT-RESERVE · ' in label
        if pose is None and not original_only and not storage and key != walking.SHELF:
            continue
        path = actor.get_path_name()
        row = expected[path]
        component, = row['components']
        require(row['transform'] == component['transform'] == [[0,0,0],[0,0,0,1],[1,1,1]],
                'Expected a world-space utility mesh: ' + label)
        if original_only:
            require('NO_COLLISION' in component['collision'] and not any(
                t.startswith('BreziFitting=') for t in row['tags']), 'Unexpected interactive part: '+label)
            tag_layout(u, actor, 'Old', row)
            retained.append(path)
            continue
        actor.modify()
        if key == walking.SHELF:
            # Only the rectangular invisible mesh is reused. Its old shelf
            # identity, position and shape are removed from the walking data.
            translation, scale, yaw = walking.STACK_TRANSLATION, walking.STACK_SCALE, 0.
            c = actor.get_component_by_class(u.StaticMeshComponent)
            require(row['hidden'] and not component['visible'] and 'BreziHiddenCollision' in row['tags'],
                    'Expected a hidden rectangular blocker')
            row['label'] = walking.STACK+' · '+walking.STACK_SOURCE
            row['tags'] = sorted(['BreziGenerated', *walking.STACK_TAGS])
            component['tags'] = sorted(walking.STACK_TAGS)
            actor.set_actor_label(row['label'])
            actor.set_editor_property('tags', row['tags'])
            c.modify()
            c.set_editor_property('component_tags', component['tags'])
        elif storage:
            cabinet.append(path)
            translation, scale, yaw = (0.,walking.CABINET_DY,0.), (1.,1.,1.), 0.
        else:
            dx, dy, sign = pose
            translation, scale, yaw = (dx,dy,0.), (1.,sign,1.), -90.
        ok = actor.set_actor_location_and_rotation(u.Vector(*translation), u.Rotator(yaw=yaw), False, True)
        actor.set_actor_scale3d(u.Vector(*scale))
        actual = transform(actor.get_actor_transform())
        require(ok and dist(actual[0], translation) < .001 and dist(actual[2], scale) < .00001
                and abs(actor.get_actor_rotation().yaw - yaw) < .001, 'Incorrect pose: ' + label)
        row['transform'] = component['transform'] = actual
        role = 'Proxy' if key.startswith('COLL_') else 'Cabinet' if storage else 'Unit'
        tag_layout(u, actor, role, row)
        moved[path] = actual
    require(len(cabinet) == 43 and len(retained) == 21, 'Expected cabinet, 19 shelf meshes, contents and riser')
    require(len(moved) == 54 + len(cabinet) and set(fixtures) == set(KEYS),
            'Missing or duplicate heating parts')
    return moved, fixtures


def rebind(u, actors, out, fixtures, expected):
    records = hardware.service.source_records(json.loads((out / 'geometry/scene.json').read_bytes()))
    parts = hardware_parts(records)
    parts.update(flue.geometry(hardware))
    glb, meta = hardware.export_hardware(out, parts)
    meshes = hardware.geometry.import_geometry(u, NAMESPACE, glb, meta)
    components = {k: a.get_component_by_class(u.StaticMeshComponent) for k, a in fixtures.items()}
    materials = {k: c.get_material(0) for k, c in components.items()}
    for key, (_, colour, roughness, metallic) in flue.FINISHES.items():
        materials[key] = hardware.service.authored_material(
            u, NAMESPACE, 'M_Flue'+key, colour, roughness, metallic)
    lods = hardware.finish_meshes(u, meshes, materials, meta)
    for key in meta:
        meta[key].update(mesh=meshes[key].get_path_name(), lods=lods[key])
    obsolete = {'Steel': hardware.geometry.Part('Steel')}
    hardware.flue_supports(obsolete)
    copies = {}
    for key, component in components.items():
        old = component.get_editor_property('static_mesh')
        removed = len(obsolete[key].row['indices'])//3 if key in obsolete else 0
        require(old.get_num_triangles(0) == meta[key]['triangles']+removed, 'Lost hardware: ' + key)
        # The original batches include both stationary tank fittings and the old boiler geometry.
        # Preserve these exact meshes and overrides without duplicating any shared asset files.
        actor = fixtures[key]
        path = actor.get_path_name()
        # DuplicateActor requires an editor selection context that a headless
        # import does not have. Bind a new actor to the untouched donor asset.
        copy = actors.spawn_actor_from_class(u.StaticMeshActor, u.Vector(0,0,0), u.Rotator())
        require(copy and copy.get_path_name() not in expected, 'Cannot preserve hardware: ' + key)
        copy.set_actor_label('Dom / Technická miestnosť / Pôvodná zostava / ' + key)
        copy.set_folder_path('Brezi/Interior/Technical/Original')
        copy.set_editor_property('tags', ['BreziVisualUpgrade20261008'])
        original = copy.get_component_by_class(u.StaticMeshComponent)
        original.set_mobility(u.ComponentMobility.STATIC)
        original.set_collision_profile_name('NoCollision')
        original.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        original.set_editor_property('can_ever_affect_navigation', False)
        original.set_editor_property('generate_overlap_events', False)
        require(original.set_static_mesh(old), 'Cannot bind original hardware: ' + key)
        original.set_material(0, materials[key])
        tag_layout(u, copy, 'Old')
        copies[path] = copy.get_path_name()
        tag_layout(u, actor, 'Wall', expected[path])
        component.modify()
        require(component.set_static_mesh(meshes[key]), 'Cannot replace hardware: ' + key)
        row, = expected[path]['components']
        row['mesh'] = meshes[key].get_path_name()
    stack = flue.install(u, actors, hardware, meshes, materials, meta)
    for actor in actors.get_all_level_actors():
        if actor.get_path_name() in stack['addedActors']:
            tag_layout(u, actor, 'Wall')
    return {key:meta[key] for key in KEYS}, stack, copies


def check_bounds(u, actors, bounds):
    """Measure native collision surfaces and check the moved display and flue in the reopened map."""
    checked = {}
    for actor in actors.get_all_level_actors():
        label = actor.get_actor_label()
        key = label.split(' · ')[0]
        tags = set(map(str, actor.get_editor_property('tags')))
        if key == 'DOM_00822' or 'TECHNICAL-SHELVING-B' in label or label == 'Dom2 | Interior | Utility':
            require(LAYOUT_TAG + 'Old' in tags, 'Visible old riser, shelf or contents: ' + label)
        if tags.intersection((LAYOUT_TAG + 'Old', LAYOUT_TAG + 'Wall')):
            component = actor.get_component_by_class(u.StaticMeshComponent)
            require(not component.get_editor_property('cast_hidden_shadow') and
                    not component.get_editor_property('affect_indirect_lighting_while_hidden'),
                    'Hidden assembly affects lighting: ' + label)
        if key not in bounds and key not in ('DOM_00793', 'DOM_00846', 'DOM_00821'):
            continue
        component = actor.get_component_by_class(u.StaticMeshComponent)
        origin, extent, _ = u.SystemLibrary.get_component_bounds(component)
        box = {side: [getattr(origin, k) + sign*getattr(extent, k) for k in 'xyz']
               for side, sign in (('min', -1), ('max', 1))}
        if key in bounds:
            require(all(dist(box[s], bounds[key][s]) < .02 for s in box), 'Displaced collider: ' + key)
        elif key == 'DOM_00793':
            require(dist((origin.x, origin.y, origin.z), (1205.5, 196.8, 137.)) < 3., 'Misaligned control')
        elif key == 'DOM_00846':
            require(abs(origin.y-47.9)<.1 and abs(origin.x-1204.)<2., 'Misaligned shutter')
        else:
            require(dist((origin.x, box['max'][1], origin.z), next(flue.elbow_rings())[0]) < .02,
                    'Connector does not match the rear spigot')
        checked[key] = box
    require(len(checked) == len(bounds)+3, 'Missing boiler geometry')
    return checked


def main():
    import unreal as u
    import dom_fittings
    out = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = out / 'Project/BreziTwin'
    content = project / 'Content'
    clone = json.loads((out / 'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project
            and clone['project'] == str(project) and Path(clone['sourceProject']) != project
            and clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000,
            'Expected an isolated C/B/B project')
    baseline = clone['sourceHashes']['Content']
    prefix = NAMESPACE.removeprefix('/Game/') + '/'
    require(visual.inventory(content) == baseline and not (out / 'visual-package.json').exists()
            and not any(p.startswith(prefix) for p in baseline), 'Expected original donor content')
    files = {Path(__file__).name, 'dom_boiler_flue.py', 'dom_boiler_walking.py', 'dom_fittings.py', CAMERAS,
             'visual-upgrade-import.py', 'performance-optimize.py', 'interior-textiles-utility.py',
             *hardware.PIPELINE_FILES}
    pins = {f: visual.sha(HERE / f) for f in files}
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) > 6000, 'Incomplete scene')
    visual.audit(u, actors, out, original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    original_bindings = dom_fittings.verify(u)
    expected = deepcopy(original)
    moved, fixtures = relocate(u, actors, expected)
    geometry, stack, copies = rebind(u, actors, out, fixtures, expected)
    additions = [*stack['addedActors'], *copies.values()]
    fittings = json.loads((content / walking.FITTINGS).read_bytes())
    walking.move_shutter(fittings)
    visual.save(content / walking.FITTINGS, fittings)
    bindings = dom_fittings.verify(u)
    require({**original_bindings, 'dataSha256':bindings['dataSha256']} == bindings, 'Fitting count changed')
    viewpoints = json.loads((content / VIEWS).read_bytes())
    room, = (v for v in viewpoints['views'] if v['id']=='room-1-07')
    room.update(targetCm=[1166,224,109],horizontalFovDegrees=100,
                source='C/B/B 1.07 · east-wall heating, original walking position',
                presentation=dict(intent='View of the side flue and hopper', roomId='ROOM-1-07',
                                  eyeElevationMm=1650, targetElevationMm=1090))
    viewpoints['views'].extend(json.loads((HERE / CAMERAS).read_bytes()))
    visual.save(content / VIEWS, viewpoints)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
            'Could not save boiler assets')
    before = visual.witness(u, actors)
    visual.verify_witness(expected, before, [dict(addedActors=additions)])
    require(levels.save_current_level(), 'Could not save heating layout')
    del fixtures
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
            'Could not reopen the saved level')
    after = visual.witness(u, actors)
    require(after == before and dom_fittings.verify(u) == bindings, 'Scene changed during save or reload')
    layouts = verify_layouts(after, original, copies)
    visual.save(out / 'dom2-reloaded-witness.json', after)
    collision = walking.update(out, content)
    checked = check_bounds(u, actors, collision['nativeBoundsCm'])
    final = visual.inventory(content)
    changed = [visual.MAP_FILE, walking.FILE, walking.FITTINGS, VIEWS]
    require(all(final.get(p) == h for p, h in baseline.items() if p not in changed),
            'Unexpected changes to existing assets')
    assets = sorted(final.keys() - baseline.keys())
    require(assets and all(p.startswith(prefix) for p in assets), 'Unexpected new assets')
    require(all(visual.sha(HERE / f) == h for f, h in pins.items()), 'Importer changed during execution')
    visual.save(out / 'visual-import-report.json', dict(
        schemaVersion=1, activeDesign='C/B/B', streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated', nativeProcessId=os.getpid(), savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True, pipelineFiles=pins,
        baselineContentHashes=baseline, finalContentHashes=final, changedAssets=changed + assets,
        sourceMapSha256=final[visual.MAP_FILE], verifiedOriginalActors=len(original),
        verifiedReloadedActors=len(after), addedActors=additions, removedActors={}, technicalLayouts=layouts,
        changedActors=sorted(p for p in expected if original[p] != after[p]), bindings=bindings,
        boilerWalking=collision, nativeBoundsCm=checked,
        passes=[dict(kind='heating-b', movedActors=moved, geometry=geometry), stack],
        generatedAt=datetime.now(timezone.utc).isoformat()))


if __name__ == '__main__':
    main()
