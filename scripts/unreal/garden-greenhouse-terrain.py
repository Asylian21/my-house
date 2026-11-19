"""Cut the greenhouse stair and planting beds out of the native ground meshes in place."""
from collections import Counter
from importlib import util
from pathlib import Path


# Non-overlapping rectangles, in native centimetres along the greenhouse axes.
CUT = ((-93.5, 93.5, -122., 123.), (-46., 46., -213., -122.))
FLOORS = ('DOM_00000', 'DOM_00001')


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def helper():
    spec = util.spec_from_file_location('greenhouse_native_mesh_repair', Path(__file__).with_name('surface-repair-import.py'))
    module = util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def area(polygon):
    if len(polygon) < 3:
        return 0.
    x, y = polygon[0][:2]
    return abs(sum((p[0]-x)*(q[1]-y) - (q[0]-x)*(p[1]-y)
                   for p, q in zip(polygon[1:], polygon[2:]))) * .5


def split(polygon, axis, threshold, direction):
    inside, outside = [], []
    for a, b in zip(polygon, polygon[1:] + polygon[:1]):
        d1, d2 = direction*(a[axis]-threshold), direction*(b[axis]-threshold)
        (inside if d1 >= 0. else outside).append(a)
        if (d1 > 0. > d2) or (d1 < 0. < d2):
            t = d1/(d1-d2)
            intersection = tuple(start+(end-start)*t for start, end in zip(a,b))
            inside.append(intersection)
            outside.append(intersection)
        elif d1 == 0.:
            outside.append(a)
    return inside, outside


def subtract(polygon, rect):
    left,right,front,rear = rect
    if min(p[0] for p in polygon)>=right or max(p[0] for p in polygon)<=left or \
       min(p[1] for p in polygon)>=rear or max(p[1] for p in polygon)<=front:
        return [polygon], 0.
    center, pieces = polygon, []
    for axis, threshold, direction in ((0,left,1.), (0,right,-1.), (1,front,1.), (1,rear,-1.)):
        center, outside = split(center, axis, threshold, direction)
        if area(outside) > 1e-7:
            pieces.append(outside)
        if area(center) < 1e-7:
            return [polygon], 0.
    return pieces, area(center)


def clip_triangle(points):
    # Every generated point carries barycentric weights in the source triangle,
    # allowing all UVs, colors, split normals and material slots to be retained.
    pieces = [[tuple(p[:2]) + tuple(float(i == j) for j in range(3)) for i, p in enumerate(points)]]
    removed = 0.
    for rect in CUT:
        keep = []
        for poly in pieces:
            outside, lost = subtract(poly, rect)
            keep.extend(outside)
            removed += lost
        pieces = keep
    return pieces, removed


def read_mesh(u, source):
    mesh = u.DynamicMesh()
    _, result = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
        source, mesh, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
    require(result == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read ground mesh ' + source.get_name())
    return mesh


def triangles(u, mesh, transform, layout):
    for i in range(mesh.get_triangle_count()):
        valid, *verts = u.GeometryScript_MeshQueries.get_triangle_positions(mesh, i)
        require(valid, 'Missing native ground triangle')
        world = [transform.transform_location(v) for v in verts]
        yield i, [layout.local_point(v.x, v.y, v.z) for v in world]


def face_key(points):
    return tuple(sorted(tuple(round(v, 3) for v in p) for p in points))


def bindings(u, actors, namespace, layout):
    repair = helper()
    records, changes = [], []
    for actor in actors.get_all_level_actors():
        key = actor.get_actor_label().split(' · ')[0]
        if key not in FLOORS:
            continue
        c = actor.get_component_by_class(u.StaticMeshComponent)
        transform, source = c.get_world_transform(), c.get_editor_property('static_mesh')
        require(source.get_name() == key and source.get_num_lods() == 1 and
                source.get_editor_property('complex_collision_mesh') is None and
                source.get_editor_property('body_setup').get_editor_property('collision_trace_flag') ==
                u.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE, 'Unexpected donor terrain collision ' + key)
        edits, removed, unchanged, total = [], 0., Counter(), 0.
        for i, points in triangles(u,read_mesh(u,source),transform,layout):
            pieces,lost = clip_triangle(points)
            total += area(points)
            if lost < 1e-7:
                unchanged[face_key(points)] += 1
                continue
            kept = []
            for p in pieces:
                for j in range(1,len(p)-1):
                    tri = (p[0],p[j],p[j+1])
                    if area(tri) <= 1e-7:
                        continue
                    # Existing surface repair writer takes OBJ orientation, the
                    # reverse of the current native corner ordering (0,1,2).
                    kept.append([[q[2],q[4],q[3]] for q in (tri[0],tri[2],tri[1])])
            edits.append(dict(triangleIndex=i,barycentricTriangles=kept))
            removed += lost
        record = dict(id=key, actor=actor.get_path_name(), component=c.get_path_name(), source=source.get_path_name(),
                      originalProjectedAreaCm2=total, removedProjectedAreaCm2=removed, changedTriangles=len(edits),
                      unaffectedTriangles=sum(unchanged.values()))
        records.append(record)
        if not edits:
            continue  # This donor layer already has a hole underneath the excavation.
        path = namespace+'/Site/SM_'+key+'_Excavated'
        require(not u.EditorAssetLibrary.does_asset_exist(path), 'Fresh excavation namespace required')
        replacement = u.EditorAssetLibrary.duplicate_asset(source.get_path_name(),path)
        require(replacement, 'Could not duplicate native terrain mesh')
        cut, _ = repair.clipped_mesh(u,source,edits)
        repair.write_visual_mesh(u,cut,replacement,False)
        body = replacement.get_editor_property('body_setup')
        body.set_editor_property('collision_trace_flag',u.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
        require(u.EditorAssetLibrary.save_loaded_asset(replacement,False),'Cannot save excavated terrain')
        # Certify the actual reconstructed native mesh. All untouched original
        # faces must still exist, and all remaining area lies outside the hole.
        after = list(triangles(u,read_mesh(u,replacement),transform,layout))
        keys = Counter(face_key(p) for _,p in after)
        actual_area = sum(area(p) for _,p in after)
        hole_overlap = sum(clip_triangle(p)[1] for _,p in after)
        require(not (unchanged-keys) and hole_overlap < 1.5 and abs(total-removed-actual_area)<3.,
                f'Uncertified excavation {key}: overlap={hole_overlap}, area residual={total-removed-actual_area}')
        record.update(mesh=replacement.get_path_name(),nativeReadbackResidualCm2=total-removed-actual_area,
                      nativeReadbackHoleOverlapCm2=hole_overlap)
        actor.modify()
        c.modify()
        require(c.set_static_mesh(replacement),'Cannot bind excavated parcel')
        changes.append(dict(actor=actor.get_path_name(),component=c.get_path_name(),before={'mesh':source.get_path_name()},
                            after={'mesh':replacement.get_path_name()}))
    require({r['id'] for r in records}==set(FLOORS), 'Missing native protected terrain')
    return changes, records
