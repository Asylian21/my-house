"""Shape existing garden grass blades in elevation without losing plan coverage."""
import hashlib
import math
import random
from collections import defaultdict

OWNER = 'scripts/unreal/exterior-photo-turf.py'


def require(value, message):
    if not value:
        raise RuntimeError(message)


def sculpt(points, triangles):
    """Identify each three-triangle ribbon from its connected native vertices."""
    neighbors = [set() for _ in points]
    for a, b, c in triangles:
        neighbors[a].update((b, c))
        neighbors[b].update((a, c))
        neighbors[c].update((a, b))
    result, visited, kinds = list(points), set(), defaultdict(int)
    for index in range(len(points)):
        if index in visited:
            continue
        group, queue = [], [index]
        visited.add(index)
        while queue:
            v = queue.pop()
            group.append(v)
            for n in neighbors[v] - visited:
                visited.add(n)
                queue.append(n)
        require(len(group) == 5, 'Unexpected grass blade topology ' + str(len(group)))
        root_a, root_b, shoulder_a, shoulder_b, tip = sorted(group, key=lambda v: (points[v][2], v))
        a, b = points[root_a], points[root_b]
        rx, ry, rz = [(a[k] + b[k]) * .5 for k in (0, 1, 2)]
        height = points[tip][2] - rz
        require(height > .1 and max(a[2], b[2]) < min(points[shoulder_a][2], points[shoulder_b][2]),
                'Grass blade root and crown ordering changed')
        # Coordinate seeds keep an individual tiller matched across all source LODs.
        rng = random.Random(f'{rx:.3f},{ry:.3f},{height:.3f}')
        clump = .5 + .5 * math.cos(rx * 1.03 + math.sin(ry * .76)) * math.sin(ry * 1.16 + rx * .27)
        kind = rng.random()
        if kind < .33:
            # Newly cut leaves emerge at different heights between taller tillers.
            form = 'short-regrowth'
            rise = height * (.47 + .26 * clump + rng.uniform(-.06, .06))
            shoulder = rise * rng.uniform(.66, .82)
            end = rise
        elif kind < .68:
            # Bent blades reach their highest point at the shoulder and fall back.
            form = 'laid-over'
            rise = height * (.56 + .24 * clump + rng.uniform(-.055, .055))
            shoulder = rise
            end = rise * rng.uniform(.57, .87)
        else:
            form = 'arching'
            rise = height * (.72 + .23 * clump + rng.uniform(-.035, .035))
            shoulder = rise * rng.uniform(.65, .81)
            end = rise
        kinds[form] += 1
        # Keep both basal vertices and EVERY horizontal coordinate exactly. The
        # original five vertices and UVs still span the same three XY triangles,
        # including the narrower masters abutting paving. Only elevation varies.
        for v, z in ((shoulder_a, shoulder), (shoulder_b, shoulder), (tip, end)):
            x, y, old_z = points[v]
            tilt = 0. if v == tip else old_z - (points[shoulder_a][2] + points[shoulder_b][2]) * .5
            result[v] = (x, y, rz + z + tilt * .6)
    require(sum(kinds.values()) * 3 == len(triangles), 'Unexpected garden blade triangle count')
    return result, dict(kinds)


def footprint(u, mesh, level):
    """Fingerprint the projected faces and their atlas UVs independently of vertex numbering."""
    description = mesh.get_static_mesh_description(level)
    require(description is not None, 'Missing authored grass LOD')
    faces = []
    for i in range(description.get_triangle_count()):
        corners = []
        for corner in range(3):
            vi = description.get_triangle_vertex_instance(u.TriangleID(id_value=i), corner)
            p = description.get_vertex_position(description.get_vertex_instance_vertex(vi))
            uv = description.get_vertex_instance_uv(vi, 0)
            corners.append((float(p.x), float(p.y), float(uv.x), float(uv.y)))
        faces.append(tuple(sorted(corners)))
    return hashlib.sha256(repr(sorted(faces)).encode()).hexdigest()


def author(u, original, namespace):
    assets, geo = u.EditorAssetLibrary, u.GeometryScript_AssetUtils
    path = namespace + '/Turf/SM_' + original.get_name()
    require(not assets.does_asset_exist(path), 'Turf asset already exists: ' + path)
    mesh = assets.duplicate_asset(original.get_path_name(), path)
    require(mesh, 'Could not copy grass master')
    lods, styles = [], None
    for level in range(original.get_num_lods()):
        read_lod = u.GeometryScriptMeshReadLOD(lod_type=u.GeometryScriptLODType.SOURCE_MODEL, lod_index=level)
        dynamic = u.DynamicMesh()
        _, outcome = geo.copy_mesh_from_static_mesh_v2(
            original, dynamic, u.GeometryScriptCopyMeshFromAssetOptions(), read_lod, False)
        require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Could not read lawn LOD ' + str(level))
        _, positions, gaps = u.GeometryScript_MeshQueries.get_all_vertex_positions(dynamic, False)
        _, indices, tri_gaps = u.GeometryScript_MeshQueries.get_all_triangle_indices(dynamic, False)
        require(not gaps and not tri_gaps, 'Expected dense source grass mesh')
        points = [(p.x, p.y, p.z) for p in u.GeometryScript_List.convert_vector_list_to_array(positions)]
        tris = [(t.x, t.y, t.z) for t in u.GeometryScript_List.convert_triangle_list_to_array(indices)]
        shaped, counts = sculpt(points, tris)
        if level == 0:
            styles = counts
        vectors = u.GeometryScript_List.convert_array_to_vector_list([u.Vector(*p) for p in shaped])
        u.GeometryScript_MeshEdits.set_all_mesh_vertex_positions(dynamic, vectors)
        u.GeometryScript_Normals.compute_split_normals(dynamic, u.GeometryScriptSplitNormalsOptions(opening_angle_deg=110.),
                                                      u.GeometryScriptCalculateNormalsOptions())
        write_lod = u.GeometryScriptMeshWriteLOD(lod_index=level)
        _, outcome = geo.copy_mesh_to_static_mesh(dynamic, mesh, u.GeometryScriptCopyMeshToAssetOptions(
            enable_recompute_tangents=True), write_lod, False)
        require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Could not write shaped lawn LOD')
        original_hash = footprint(u, original, level)
        require(mesh.get_num_triangles(level) == original.get_num_triangles(level)
                and footprint(u, mesh, level) == original_hash, 'Garden blade coverage or budget changed')
        lods.append({'triangles': len(tris), 'footprint': original_hash})
    assets.set_metadata_tag(mesh, 'BreziGeneratedBy', OWNER)
    require(assets.save_loaded_asset(mesh, only_if_is_dirty=False), 'Could not save shaped lawn')
    return mesh, {'source': original.get_path_name(), 'mesh': mesh.get_path_name(), 'lods': lods, 'styles': styles}


def apply(u, actors, output, namespace):
    meshes, materials, changes, checked = {}, {}, [], []
    instances = 0
    for actor in actors.get_all_level_actors():
        if not actor.get_actor_label().startswith('EX_lawn_photo_'):
            continue
        c = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c and c.get_num_materials() == 1 and c.get_instance_count() > 0, 'Missing garden grass group')
        src, mat = c.get_editor_property('static_mesh'), c.get_material(0)
        require(src and src.get_name().startswith('lawn_photo_') and mat and
                mat.get_path_name().startswith(namespace + '/GardenGround/M_blade_'), 'Garden shader pass required')
        source = src.get_path_name()
        if source not in meshes:
            meshes[source], entry = author(u, src, namespace)
            checked.append(entry)
        actor.modify()
        c.modify()
        count = c.get_instance_count()
        require(c.set_static_mesh(meshes[source]) and c.get_material(0) == mat and c.get_instance_count() == count,
                'Turf mesh swap changed its existing material or instance count')
        material_path = mat.get_path_name()
        materials[c.get_path_name()] = material_path
        changes.append({'actor': actor.get_path_name(), 'component': c.get_path_name(),
                        'before': {'mesh': source}, 'after': {'mesh': meshes[source].get_path_name()}})
        instances += count
    require(len(meshes) == 20 and len(changes) == 40, 'Garden turf group coverage changed')
    return {'owner': OWNER, 'renderChanges': changes, 'retainedMaterials': materials,
            'masters': checked, 'instances': instances, 'addedActors': []}


def verify(u, actors, report):
    components = {a.get_path_name(): a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
                  for a in actors.get_all_level_actors() if a.get_actor_label().startswith('EX_lawn_photo_')}
    for change in report['renderChanges']:
        c = components[change['actor']]
        require(c.get_editor_property('static_mesh').get_path_name() == change['after']['mesh']
                and c.get_material(0).get_path_name() == report['retainedMaterials'][c.get_path_name()],
                'Saved turf binding changed')
    for row in report['masters']:
        mesh = u.EditorAssetLibrary.load_asset(row['mesh'])
        require(mesh and mesh.get_num_lods() == len(row['lods']), 'Saved turf LODs changed')
        for i, level in enumerate(row['lods']):
            require(mesh.get_num_triangles(i) == level['triangles'] and footprint(u, mesh, i) == level['footprint'],
                    'Saved turf coverage or triangle count changed')
    return {'groups': len(components), 'masters': len(report['masters']), 'instances': report['instances']}
