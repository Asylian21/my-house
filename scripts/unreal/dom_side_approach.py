"""Adapt the R14 east pedestrian entrance, with per-mesh evidence before and after reload."""
import json
import math
from pathlib import Path
import runpy
import shutil


SOURCE = Path(__file__).resolve().parents[2] / 'lib/side-access.json'
NAMESPACE = '/Game/Brezi/VisualUpgrade/Dom2/Access/Side'
LOWER = 'COLL_1ae127e9f1fef0c1bf17'
UPPER = 'COLL_d35d193ddb56c700979f'
GATE = 'Dom 2 / DomGatePedestrian / '
LABELS = {
    LOWER, UPPER,
    'DOM_00001', 'parcel_outer_raw_soil',
    'DOM_00007', 'DOM_00008', 'verge_DOM_00007', 'verge_DOM_00008',
    'DOM_00051', 'DOM_00052', 'DOM_00053', 'DOM_00058', 'DOM_00059',
    'DOM_01830', 'DOM_01832', 'DOM_01833', 'DOM_01834', 'DOM_01845', 'DOM_01959',
    'VU_Clipped_DOM_00051', 'VU_Clipped_DOM_00052', 'VU_SurfaceRoundtripR1_DOM_00059',
    'VU_Clipped_DOM_01830', 'VU_Clipped_DOM_01833', 'VU_Clipped_DOM_01834', 'VU_Clipped_DOM_01845',
}


def _mesh(u, asset, level=0, high=False):
    kind = u.GeometryScriptLODType.HI_RES_SOURCE_MODEL if high else u.GeometryScriptLODType.SOURCE_MODEL
    lod = u.GeometryScriptMeshReadLOD(lod_type=kind, lod_index=level)
    dynamic = u.DynamicMesh()
    _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
        asset, dynamic, u.GeometryScriptCopyMeshFromAssetOptions(), lod, False)
    if outcome != u.GeometryScriptOutcomePins.SUCCESS:
        raise RuntimeError('Cannot read ' + asset.get_path_name())
    _, positions, gaps = u.GeometryScript_MeshQueries.get_all_vertex_positions(dynamic, False)
    if gaps:
        raise RuntimeError('Non-contiguous vertices in ' + asset.get_path_name())
    points = [(p.x, p.y, p.z) for p in u.GeometryScript_List.convert_vector_list_to_array(positions)]
    return dynamic, points


PLANTS = ('plants_', 'EX_grass_', 'EX_meadow_', 'EX_groundcover_', 'EX_shrub_', 'EX_nettle_',
          'EX_ornamental_', 'Photo garden | ', 'R34_fern_', 'R36_periwinkle_', 'EX_lawn_photo_')


def _roots(u, scene):
    for path, actor in scene.items():
        if not actor.get_actor_label().startswith(PLANTS):
            continue
        c = actor.get_component_by_class(u.InstancedStaticMeshComponent)
        if not c:
            continue
        origin, ext, _ = u.SystemLibrary.get_component_bounds(c)
        if origin.x + ext.x < 1240 or origin.x - ext.x > 1930 or origin.y + ext.y < -50 or origin.y - ext.y > 260:
            continue
        rows = []
        for i in range(c.get_instance_count()):
            t = c.get_instance_transform(i, True)
            point = (t[1] if isinstance(t, tuple) else t).translation
            if 1240 < point.x < 1930 and -50 < point.y < 260:
                rows.append([i, point.x, point.y, point.z])
        if rows:
            yield path, c, rows


def _in_path(x, y):
    # Allow for the spread of leaves beyond their roots on either shoulder.
    return 1284. <= x <= 1900. and 3. <= y <= 207.


def _clear_grass(u, scene, expected):
    clear = runpy.run_path(str(Path(__file__).with_name('garden-gate-clear.py')))['filter_roots']
    changed = []
    count = 0
    for path, c, rows in _roots(u, scene):
        remove = [i for i, x, y, _ in rows if _in_path(x, y)]
        if not remove:
            continue
        record = clear(c, scene[path], remove)
        row, = expected[path]['components']
        if not all(row[key] == value for key, value in record['before'].items()):
            raise RuntimeError('Unexpected donor vegetation: ' + path)
        row.update(record['after'])
        changed.append(path)
        count += len(remove)
    if len(changed) != 7 or count != 53:
        raise RuntimeError('Unexpected number of roots on the approach')
    return changed


def capture(u, scene, out, stage):
    records = {}
    for path, actor in scene.items():
        name = actor.get_actor_label().split(' · ')[0]
        if name not in LABELS and not name.startswith(GATE):
            continue
        c = actor.get_component_by_class(u.StaticMeshComponent)
        asset = c.get_editor_property('static_mesh')
        dynamic, points = _mesh(u, asset)
        _, triangles, _ = u.GeometryScript_MeshQueries.get_all_triangle_indices(dynamic, False)
        faces = [(v.x, v.y, v.z) for v in u.GeometryScript_List.convert_triangle_list_to_array(triangles)]
        records[name] = dict(actor=path, asset=asset.get_path_name(), levels=asset.get_num_lods(),
                             points=points, faces=faces)
    if LABELS - records.keys():
        raise RuntimeError('Missing side entrance objects: ' + str(sorted(LABELS - records.keys())))
    (out / ('side-' + stage + '.json')).write_text(json.dumps(records, separators=(',', ':')))
    roots = {p: rows for p, _, rows in _roots(u, scene)}
    (out / ('side-grass-' + stage + '.json')).write_text(json.dumps(roots, separators=(',', ':')))

# Only the two fence bays touching the entrance change length. Dense verge
# overlays follow their matching walkable triangles. The road and fence posts
# in the rest of the parcel are retained as captured in R14.
WALK = {'DOM_00007', 'DOM_00008', 'DOM_00058'}
TERRAIN = {'DOM_00001', 'parcel_outer_raw_soil'}
EDIT = LABELS - {'DOM_01833', 'VU_Clipped_DOM_01833', 'DOM_01959'}


def _plan(q):
    return (q['x'] - 15200.) / 10., (10800. - q['y']) / 10.


def _terrain(x, y, z):
    # Straighten both traces of the former dogleg, feathering the offset
    # to zero on the surrounding lawn. Keep the old bend 1 mm under the
    # paving, so the triangulated shoulder still has a nonzero area.
    if x < 1283.75 or y < -400. or y > 640.:
        return x, y, z
    lo = 45. - 70. * min(1., (x - 1283.8) / (1430.54047 - 1283.8))
    lo += .1 * max(0., (x - 1430.54047) / (1587.90866 - 1430.54047))
    hi = 224.9 - 70. * min(1., (x - 1283.8) / (1439.31565 - 1283.8))
    hi += .1 * max(0., (x - 1439.31565) / (1588.50866 - 1439.31565))
    top = 195. - .1 * max(0., 1. - abs(x - 1439.31565) / 145.)
    if y <= lo:
        ny = y + (15. - lo) * (y + 400.) / (lo + 400.)
    elif y >= hi:
        ny = y + (top - hi) * (640. - y) / (640. - hi)
    else:
        ny = 15. + (top - 15.) * (y - lo) / (hi - lo)
    # Keep the cosmetic lip under the ramp at the road reserve.
    if x > 1510. and 14.8 <= ny <= 195.2:
        z = min(z, -1.7 - 9.5 * (x - 1283.8) / (1899.186 - 1283.8))
    return x, ny, z


def _adapt(name, point, spec):
    x, y, z = point
    if name in TERRAIN:
        return _terrain(x, y, z)
    base = name.removeprefix('VU_Clipped_').removeprefix('VU_SurfaceRoundtripR1_').removeprefix('verge_')
    if base in {'DOM_00058', 'DOM_00059'}:
        # Keep the 6-point outline and place the intermediate pair at the
        # exact boundary. Both edges now run straight from door to road.
        end = 'End' if y < 100. else 'Start'
        road, edge = _plan(spec['curb']['gate' + end])
        face = (spec['doorFaceXmm'] - 15200.) / 10.
        target = face if x < 1300. else road if x > 1800. else _plan(spec['boundary' + end + 'Mm'])[0]
        grade = -1.5 - 9.5 * (target - face) / (_plan(spec['curb']['gateStart'])[0] - face)
        return target, edge, -12. if z < -11.5 else grade
    if base in {'DOM_00007', 'DOM_00008'}:
        # Feather back to the original straight segment's far end.
        upper = base == 'DOM_00007'
        origin, old, anchor = ((1588.60866, 155., 780.) if upper else (1588.00866, -25., -1369.7))
        px, py = _plan(spec['boundaryStartMm' if upper else 'boundaryEndMm'])
        blend = min(1., max(0., (y - anchor) / (old - anchor)))
        return x + (px - origin) * blend, y + (py - old) * blend, z
    if base in {'DOM_00051', 'DOM_00052', 'DOM_00053'}:
        # Keep each kerb profile, depth and five original transition levels.
        if x < 1880. or y < -76. or y > 206.:
            return point
        if y >= 155. - .1:
            a, b, old_x, old_y = 'gateStart', 'transitionStart', 1899.00866, 155.
        else:
            a, b, old_x, old_y = 'gateEnd', 'transitionEnd', 1898.40866, -25.
        step = round((y - old_y) / 10.)
        sx, sy = _plan(spec['curb'][a])
        ex, ey = _plan(spec['curb'][b])
        return (sx + abs(step) * (ex - sx) / 5 + x - old_x - step * .04,
                sy + abs(step) * (ey - sy) / 5 + y - old_y - step * 10., z)
    if base not in {LOWER, UPPER, 'DOM_01830', 'DOM_01832', 'DOM_01834', 'DOM_01845'}:
        raise ValueError('Unexpected side geometry: ' + name)
    if x < 1550. or not -8. < y < 138.:
        return point
    # Carry every local cut around the jamb with the same rigid transform as
    # the wicket. Vertices at the next fixed posts and all mitres stay put.
    a, b = (_plan(spec['gate'][k]) for k in ('physicalStartMm', 'physicalEndMm'))
    angle = math.atan2(b[0] - a[0], a[1] - b[1]) + math.asin(.4 / 120.)
    c, s = math.cos(angle), math.sin(angle)
    dx, dy = x - 1578.3088, y - 65.0363
    return ((a[0] + b[0]) / 2. + c * dx - s * dy,
            (a[1] + b[1]) / 2. + s * dx + c * dy, z)


def _path(u, points):
    # Reusing the bent path's original fan on a straight edge would leave
    # one degenerate triangle. Two quads share the parcel boundary instead.
    low, high = (sorted([p for p in points if (p[1] < 100.) == side]) for side in (True, False))
    if len(low) != 3 or len(high) != 3:
        raise ValueError('Expected the R14 six-vertex path')
    vertices = low + high
    faces = [(0, 3, 1), (3, 4, 1), (1, 4, 2), (4, 5, 2)]
    buffers = u.GeometryScriptSimpleMeshBuffers()
    buffers.set_editor_property('vertices', [u.Vector(*p) for p in vertices])
    buffers.set_editor_property('triangles', [u.IntVector(*f) for f in faces])
    buffers.set_editor_property('uv0', [u.Vector2D(x / 100., y / 100.) for x, y, _ in vertices])
    dynamic = u.DynamicMesh()
    u.GeometryScript_MeshEdits.append_buffers_to_mesh(dynamic, buffers)
    u.GeometryScript_Normals.compute_split_normals(dynamic, u.GeometryScriptSplitNormalsOptions(),
                                                   u.GeometryScriptCalculateNormalsOptions())
    return dynamic


def _gate_transform(u, actor, row, gate):
    start, end = (gate[k] for k in ('physicalStartMm', 'physicalEndMm'))
    mid = ((start['x'] + end['x'] - 30400.) / 20, (21600. - start['y'] - end['y']) / 20, 80.)
    yaw = math.degrees(math.atan2(end['x'] - start['x'], end['y'] - start['y']))
    component, = row['components']
    if (row['transform'] != component['transform'] or
            math.dist(row['transform'][0], (1578.3088, 65.0363, 80.)) > .001):
        raise RuntimeError('Unexpected donor wicket location')
    actor.modify()
    if not actor.set_actor_location_and_rotation(u.Vector(*mid), u.Rotator(yaw=yaw), False, True):
        raise RuntimeError('Could not reposition ' + row['label'])
    t = actor.get_actor_transform()
    pose = [[float(getattr(value, axis)) for axis in axes] for value, axes in (
        (t.translation, 'xyz'), (t.rotation, 'xyzw'), (t.scale3d, 'xyz'))]
    if math.dist(pose[0], mid) > .001 or abs(actor.get_actor_rotation().yaw - yaw) > .001:
        raise RuntimeError('Wicket did not retain the requested pose')
    row['transform'] = component['transform'] = pose


def _write(u, asset, name, spec, adapt=_adapt, namespace=NAMESPACE):
    # Duplicate before writing so that the source meshes, materials, UVs,
    # separate collision components and the rest of the site remain intact.
    library = u.EditorAssetLibrary
    path = namespace + '/SM_' + name
    if library.does_asset_exist(path):
        raise RuntimeError('Target already exists: ' + path)
    copy = library.duplicate_asset(asset.get_path_name(), path)
    if not copy:
        raise RuntimeError('Could not copy ' + name)
    levels = [(i, False) for i in range(asset.get_num_lods())]
    if name in TERRAIN and u.GeometryScript_AssetUtils.get_num_static_mesh_lods_of_type(
            asset, u.GeometryScriptLODType.HI_RES_SOURCE_MODEL):
        levels.append((0, True))
    for level, high in levels:
        dynamic, points = _mesh(u, asset, level, high)
        adapted = [adapt(name, p, spec) for p in points]
        if level == 0 and not any(math.dist(a, b) > .001 for a, b in zip(adapted, points)):
            raise RuntimeError('Unchanged access mesh: ' + name)
        if name == 'DOM_00058':
            dynamic = _path(u, adapted)
        else:
            vectors = u.GeometryScript_List.convert_array_to_vector_list([u.Vector(*p) for p in adapted])
            u.GeometryScript_MeshEdits.set_all_mesh_vertex_positions(dynamic, vectors)
        target = (u.GeometryScriptMeshWriteLOD(write_hi_res_source=True) if high
                  else u.GeometryScriptMeshWriteLOD(lod_index=level))
        options = (u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_normals=False,
                   enable_recompute_tangents=False, enable_remove_degenerates=False) if name in TERRAIN
                   else u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True))
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(dynamic, copy, options, target, False)
        if outcome != u.GeometryScriptOutcomePins.SUCCESS:
            raise RuntimeError('Could not reshape ' + name)
    if name in WALK or name in (LOWER, UPPER, 'DOM_00001'):
        body = copy.get_editor_property('body_setup')
        body.set_editor_property('collision_trace_flag', u.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
    if not library.save_loaded_asset(copy, only_if_is_dirty=False):
        raise RuntimeError('Could not save ' + path)
    return copy


def move(u, scene, expected):
    spec = json.loads(SOURCE.read_bytes())
    changed = {}
    for path, row in expected.items():
        name = row['label'].split(' · ')[0]
        if name.startswith(GATE):
            _gate_transform(u, scene[path], row, spec['gate'])
        elif name in EDIT:
            actor = scene[path]
            component, = row['components']
            c = actor.get_component_by_class(u.StaticMeshComponent)
            if component['transform'] != [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]]:
                raise RuntimeError('Expected world-space mesh: ' + name)
            source = c.get_editor_property('static_mesh')
            target = _write(u, source, name, spec)
            actor.modify()
            c.modify()
            if not c.set_static_mesh(target):
                raise RuntimeError('Could not bind ' + name)
            component['mesh'] = target.get_path_name()
        else:
            continue
        changed[name] = path
    if changed.keys() != EDIT | {GATE + suffix for suffix in ('Wicket', 'WicketHardware', 'Collision')}:
        raise RuntimeError('Incomplete east entrance')
    return sorted([*changed.values(), *_clear_grass(u, scene, expected)])


def update_data(out, content):
    spec = json.loads(SOURCE.read_bytes())
    donor = json.loads((out / 'side-before.json').read_bytes())

    def bounds(name):
        points = [_adapt(name, p, spec) for p in donor[name]['points']]
        return {key: [fn(values) for values in zip(*points)] for key, fn in (('min', min), ('max', max))}

    final = out / 'final-geometry'
    final.mkdir(exist_ok=False)
    shutil.copyfile(out / 'geometry/scene.json', final / 'scene.json')
    for filename, groups, names, key in (
            ('walking.json', ('walkSurfaces', 'staticBlockers'), WALK, 'objectId'),
            ('hidden-collision.json', ('objects',), {LOWER, UPPER}, 'id')):
        path = content / 'Data' / filename
        source = path.read_bytes()
        if source != (out / 'geometry' / filename).read_bytes():
            raise RuntimeError('Unexpected source ' + filename)
        data = json.loads(source)
        for group in groups:
            hits = [v for v in data[group] if v[key] in names]
            if {v[key] for v in hits} != names or len(hits) != len(names):
                raise RuntimeError('Unexpected collision records: ' + group)
            for record in hits:
                record['nativeBoundsCm'] = bounds(record[key])
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + '\n')
        shutil.copyfile(path, final / filename)
