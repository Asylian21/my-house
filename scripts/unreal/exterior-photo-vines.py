"""Rebuild the three vineyard crowns with smaller scanned shoots on each trellis.

Every native row root and cull distance stays in place. Each master carries
three local shoot origins with smaller leaves and the same leaf atlas/UVs.
"""
import importlib.util
import math
from pathlib import Path

PREFIX = '/Game/Brezi/Exterior20260926/Geometry/Plants_3/vine_broadleaf/StaticMeshes/PH_vine_broadleaf_'
SOURCE_MATERIAL = '/Game/Brezi/Exterior20260926/Materials/M_ph_shrub_01'
STAGE = 'Vineyard'
LEAF_COLOR = '''
float3 c=max(Source,0.);
float l=dot(c,float3(.2126,.7152,.0722));
float blueFloor=.23*l;
float3 leaf=lerp(l.xxx,c,.78)*float3(.46,.65,.72);
leaf.b=max(leaf.b,blueFloor);
return saturate(leaf*(.93+.14*Variation));
'''


def require(value, message):
    if not value:
        raise RuntimeError(message)


def finish_material(u, namespace):
    path = namespace + '/' + STAGE + '/M_TrellisLeaves'
    a = u.EditorAssetLibrary
    require(not a.does_asset_exist(path), 'Use a fresh vineyard asset namespace.')
    mat = a.duplicate_asset(SOURCE_MATERIAL, path)
    require(mat, 'Missing vineyard leaf material.')
    spec = importlib.util.spec_from_file_location('brezi_vine_material_writer',
                                                Path(__file__).with_name('visual-upgrade-exterior.py'))
    w = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(w)
    writer = w.Writer(u, namespace)
    color = writer.custom(mat, 'vine-leaf-reflectance', LEAF_COLOR,
                          {'Source': writer.input(mat, 'BASE_COLOR'),
                           'Variation': (writer.node(mat, 'crown-variation', u.MaterialExpressionPerInstanceRandom), '')}, 3)
    writer.out(color, 'BASE_COLOR')
    transmit = writer.custom(mat, 'vine-leaf-backlight', 'return Source*float3(.55,.68,.70);',
                             {'Source': writer.input(mat, 'SUBSURFACE_COLOR')}, 3)
    writer.out(transmit, 'SUBSURFACE_COLOR')
    u.MaterialEditingLibrary.recompile_material(mat)
    require(a.save_loaded_asset(mat, only_if_is_dirty=False), 'Cannot save vineyard foliage material.')
    return mat


def crowns(u, variant, namespace, mat):
    a = u.EditorAssetLibrary
    source = a.load_asset(PREFIX + variant + '_LOD2')
    master = a.load_asset(PREFIX + variant + '_LOD0')
    require(source and master, 'Missing native vineyard scan ' + variant)
    path = namespace + '/' + STAGE + '/SM_Trellis_' + variant.upper()
    require(not a.does_asset_exist(path), 'Vineyard mesh already exists.')
    mesh = a.duplicate_asset(master.get_path_name(), path)
    require(mesh, 'Cannot create vineyard master.')
    part, result = u.DynamicMesh(), u.DynamicMesh()
    _, outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
        source, part, u.GeometryScriptCopyMeshFromAssetOptions(), u.GeometryScriptMeshReadLOD(), False)
    require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot read source shoot.')
    # Lowest shoot grows from the existing root. The two lateral shoot starts
    # are inside its crown at trellis-wire heights, with asymmetric tips.
    variant_yaw = {'a': 0., 'b': 21., 'c': -17.}[variant]
    for x, y, z, scale, yaw in ((-2, 0, 0, .50, -21), (-12, 1, 50, .57, 53), (12, -1, 41, .60, -48)):
        t = u.Transform()
        angle = math.radians(yaw + variant_yaw) / 2
        t.set_editor_property('rotation', u.Quat(0., 0., math.sin(angle), math.cos(angle)))
        t.set_editor_property('translation', u.Vector(x, y, z))
        t.set_editor_property('scale3d', u.Vector(scale, scale, scale))
        u.GeometryScript_MeshEdits.append_mesh(result, part, t)
    lod_count = master.get_num_lods()
    require(1 <= lod_count <= 3, 'Unexpected original vineyard LOD count.')
    mesh.set_material(0, mat)
    for i in range(lod_count):
        if i:
            u.GeometryScript_MeshSimplification.apply_simplify_to_triangle_count(
                result, (0, 4800, 1850)[i], u.GeometryScriptSimplifyMeshOptions())
        target = u.GeometryScriptMeshWriteLOD()
        target.set_editor_property('lod_index', i)
        _, outcome = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(
            result, mesh, u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True), target, False)
        require(outcome == u.GeometryScriptOutcomePins.SUCCESS, 'Cannot write trellis LOD ' + str(i))
    require(a.save_loaded_asset(mesh, only_if_is_dirty=False), 'Cannot save vineyard crown.')
    return mesh


def apply(u, actors, output, namespace):
    targets = []
    for actor in actors.get_all_level_actors():
        if not actor.get_actor_label().startswith('EX_vine_'):
            continue
        c = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        if not c or not c.get_instance_count():
            continue
        mesh = c.get_editor_property('static_mesh')
        old = c.get_material(0)
        name = mesh.get_path_name().split('.')[0] if mesh else ''
        matching = [v for v in 'abc' if name == PREFIX + v + '_LOD0']
        require(len(matching) == 1 and old and old.get_path_name().split('.')[0] == SOURCE_MATERIAL,
                'Unexpected foliage bound to vineyard row ' + actor.get_actor_label())
        targets.append((actor, c, matching[0]))
    require(targets, 'No vineyard source groups were found.')
    material = finish_material(u, namespace)
    meshes = {key: crowns(u, key, namespace, material) for key in 'abc'}
    report = {'stage': 'vineyard', 'rows': {}, 'roots': 0, 'bindings': [], 'renderChanges': [],
              'material': material.get_path_name(),
              'trianglesByLOD': {k: [m.get_num_triangles(i) for i in range(m.get_num_lods())] for k, m in meshes.items()}}
    for actor, c, key in targets:
        count = c.get_instance_count()
        row = {'actor': actor.get_path_name(), 'component': c.get_path_name()}
        previous_mesh = c.get_editor_property('static_mesh').get_path_name()
        previous_material = c.get_material(0).get_path_name()
        require(c.set_static_mesh(meshes[key]), 'Cannot bind vineyard crown.')
        c.set_material(0, material)
        actor.synchronize_instance_bounds()
        report['renderChanges'].append(dict(row, before={'mesh': previous_mesh}, after={'mesh': meshes[key].get_path_name()}))
        report['bindings'].append(dict(row, slot=0, before=previous_material, after=material.get_path_name()))
        report['rows'][actor.get_path_name()] = [meshes[key].get_path_name(), count]
        report['roots'] += count
    return report


def verify(u, actors, report):
    found = 0
    for actor in actors.get_all_level_actors():
        expected = report['rows'].get(actor.get_path_name())
        if not expected:
            continue
        c = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c and c.get_editor_property('static_mesh').get_path_name() == expected[0] and
                c.get_instance_count() == expected[1] and c.get_material(0).get_path_name() == report['material'],
                'Saved vineyard does not match its planting plan.')
        found += 1
    require(found == len(report['rows']), 'Missing vineyard groups after reload.')
    return {'verifiedVineyardGroups': found, 'preservedVineRoots': report['roots']}
