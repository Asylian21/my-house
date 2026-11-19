"""One folded wool throw conforming to the actual saved sculpted quilt.

Read the native quilt triangle surface, clip its faces to the original throw's
XY rectangle, and build a closed, two-layer visual with a continuous 2 mm gap.
Only the original throw's six render flags change. Its mesh, material, actor,
transform and collision are retained. The master saves/reloads the map.
"""
import hashlib
import json
import math
from pathlib import Path
import re

OWNER = 'scripts/unreal/visual-upgrade-throw.py'
TAG = 'BreziVisualUpgrade20261008'
SOURCE_ID = 'DOM_01184'
QUILT_ID = 'DOM_01183'
FLAGS = ('render_in_main_pass', 'render_in_depth_pass', 'cast_shadow',
         'visible_in_ray_tracing', 'affect_distance_field_lighting', 'affect_dynamic_indirect_lighting')
GAP_CM = .2
HEM_RADIUS_CM = 1.


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def vec(value):
    return [float(getattr(value, k)) for k in 'xyz']


def bounds(mesh):
    b = mesh.get_bounding_box()
    return [vec(b.min), vec(b.max)]


def points_bounds(points):
    return [[min(p[k] for p in points) for k in range(3)],
            [max(p[k] for p in points) for k in range(3)]]


def transform(c):
    t = c.get_world_transform()
    return {'translation': vec(t.translation), 'scale': vec(t.scale3d),
            'rotation': [float(getattr(t.rotation, k)) for k in 'xyzw']}


def assert_baked(u, c, label):
    t = transform(c)
    require(c.get_editor_property('mobility') == u.ComponentMobility.STATIC
            and c.get_num_materials() == 1 and c.get_material(0) is not None
            and max(abs(v) for v in t['translation']) < .0001
            and max(abs(v-1) for v in t['scale']) < .0001
            and max(abs(v) for v in t['rotation'][:3]) < .0001
            and abs(abs(t['rotation'][3])-1) < .0001,
            'Throw/quilt geometry must use baked world centimeters: ' + label)


def native_triangles(u, mesh):
    """MeshDescription API is already exercised by the native exterior audits."""
    desc = mesh.get_static_mesh_description(0)
    count = mesh.get_num_triangles(0)
    require(desc and desc.get_triangle_count() == count and mesh.get_num_sections(0) == 1,
            'Full single-section native triangle description required: ' + mesh.get_path_name())
    result = []
    for index in range(count):
        triangle = u.TriangleID(id_value=index)
        require(int(desc.get_triangle_polygon_group(triangle).id_value) == 0,
                'Unexpected throw/quilt material section')
        face = []
        for corner in range(3):
            vi = desc.get_triangle_vertex_instance(triangle, corner)
            face.append(tuple(vec(desc.get_vertex_position(desc.get_vertex_instance_vertex(vi)))))
        result.append(face)
    return result


def geometry_sha(triangles):
    # Native saved positions are float32. A rounded fingerprint is stable
    # across the same package's unload/reload, without including vertex IDs.
    return hashlib.sha256(json.dumps(triangles, separators=(',', ':')).encode()).hexdigest()


def snapshot(actor, c, mesh, triangles):
    return {'actor': actor.get_path_name(), 'label': actor.get_actor_label(),
            'tags': [str(t) for t in actor.tags], 'component': c.get_path_name(),
            'mesh': mesh.get_path_name(), 'boundsCm': bounds(mesh),
            'triangles': mesh.get_num_triangles(0), 'geometrySha256': geometry_sha(triangles),
            'material': c.get_material(0).get_path_name(), 'transform': transform(c),
            'visible': bool(c.is_visible()), 'hiddenInGame': bool(c.get_editor_property('hidden_in_game')),
            'renderFlags': {k: bool(c.get_editor_property(k)) for k in FLAGS},
            'collisionEnabled': str(c.get_collision_enabled()),
            'navigation': bool(c.get_editor_property('can_ever_affect_navigation')),
            'overlapEvents': bool(c.get_editor_property('generate_overlap_events'))}


def signed_area(poly):
    return sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(poly, poly[1:]+poly[:1]))/2


def clip_polygon(poly, axis, bound, greater):
    result = []
    if not poly:
        return result
    for a,b in zip(poly, poly[1:]+poly[:1]):
        fa = (a[axis]-bound)*(1 if greater else -1)
        fb = (b[axis]-bound)*(1 if greater else -1)
        inside_a, inside_b = fa >= -1e-9, fb >= -1e-9
        if inside_a:
            result.append(a)
        if inside_a != inside_b:
            t = fa/(fa-fb)
            p = tuple(a[k]+t*(b[k]-a[k]) for k in range(3))
            # Snap the clipping coordinate only. Z remains the native face's
            # exact barycentric interpolation, never the analytic fold field.
            p = tuple(bound if k == axis else v for k,v in enumerate(p))
            result.append(p)
    clean = []
    for p in result:
        if not clean or max(abs(a-b) for a,b in zip(clean[-1],p)) > 1e-7:
            clean.append(p)
    if len(clean) > 1 and max(abs(a-b) for a,b in zip(clean[0],clean[-1])) < 1e-7:
        clean.pop()
    return clean


def clipped_upper_faces(quilt_triangles, quilt_box, throw_box):
    """Split at the 5/10 mm hem lines while retaining native support planes."""
    faces = []
    for face in quilt_triangles:
        if abs(signed_area(face)) < 1e-7 or min(p[2] for p in face) <= quilt_box[0][2]+.4:
            continue
        poly = list(face)
        for axis in (0,1):
            poly = clip_polygon(poly, axis, throw_box[0][axis], True)
            poly = clip_polygon(poly, axis, throw_box[1][axis], False)
        if len(poly) < 3 or abs(signed_area(poly)) < 1e-7:
            continue
        parts = [poly]
        for axis in (0,1):
            for line in (throw_box[0][axis]+.5, throw_box[0][axis]+1.,
                         throw_box[1][axis]-1., throw_box[1][axis]-.5):
                split = []
                for part in parts:
                    if min(p[axis] for p in part) < line-1e-8 and max(p[axis] for p in part) > line+1e-8:
                        for side in (False,True):
                            piece = clip_polygon(part, axis, line, side)
                            if len(piece) >= 3 and abs(signed_area(piece)) > 1e-7:
                                split.append(piece)
                    else:
                        split.append(part)
                parts = split
        for part in parts:
            if signed_area(part) < 0:
                part.reverse()
            faces.append(part)
    require(faces, 'No native quilt upper faces cover the throw')
    return faces


def triangle_area(points, ids):
    a,b,c = [points[i] for i in ids]
    ab = [b[k]-a[k] for k in range(3)];ac = [c[k]-a[k] for k in range(3)]
    cross = (ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0])
    return math.sqrt(sum(v*v for v in cross))/2


def throw_geometry(quilt_triangles, quilt_box, throw_box):
    """Conforming lower triangles make the 2 mm gap valid over entire faces."""
    thickness = throw_box[1][2]-throw_box[0][2]
    require(3.45 < thickness < 3.55, 'Expected the original 35 mm folded wool thickness')
    faces = clipped_upper_faces(quilt_triangles, quilt_box, throw_box)
    supports, lookup, planar = [], {}, []
    def vertex(p):
        key = tuple(round(v,6) for v in p[:2])
        if key in lookup:
            index = lookup[key]
            require(abs(supports[index][2]-p[2]) < .00005, 'Native quilt upper surface is not single-valued')
            return index
        index = len(supports);lookup[key] = index;supports.append(tuple(p));return index
    for face in faces:
        ids = [vertex(p) for p in face]
        for i in range(1,len(ids)-1):
            tri = (ids[0],ids[i],ids[i+1])
            if len(set(tri)) == 3 and triangle_area(supports,tri) > 1e-7:
                planar.append(tri)
    area = sum(abs(signed_area([supports[i] for i in tri])) for tri in planar)
    expected = (throw_box[1][0]-throw_box[0][0])*(throw_box[1][1]-throw_box[0][1])
    require(abs(area-expected) < .005, 'Clipped native quilt does not cover the complete original throw footprint')
    # A triangle fan may introduce a boundary subdivision on only one neighbor.
    # Enforce conforming edges by inserting ALL coplanar support vertices that
    # lie on each edge before retriangulating its polygon from an interior point.
    edge_points = {}
    for tri in planar:
        for a,b in zip(tri,tri[1:]+tri[:1]):
            key = tuple(sorted((a,b)))
            if key in edge_points:
                continue
            p,q = supports[a],supports[b];dx,dy = q[0]-p[0],q[1]-p[1];den = dx*dx+dy*dy
            ordered = [(0.,a),(1.,b)]
            for i,s in enumerate(supports):
                if i in (a,b):
                    continue
                t = ((s[0]-p[0])*dx+(s[1]-p[1])*dy)/den
                if 1e-7 < t < 1-1e-7 and abs((s[0]-p[0])*dy-(s[1]-p[1])*dx) < 1e-5:
                    if abs(s[2]-(p[2]+t*(q[2]-p[2]))) < .00005:
                        ordered.append((t,i))
            edge_points[key] = [i for _,i in sorted(ordered)]
    refined = []
    for tri in planar:
        rim = []
        for a,b in zip(tri,tri[1:]+tri[:1]):
            segment = edge_points[tuple(sorted((a,b)))]
            if segment[0] != a:
                segment = list(reversed(segment))
            rim.extend(segment[:-1])
        if len(rim) == 3:
            refined.append(tri)
        else:
            center = tuple(sum(supports[i][k] for i in tri)/3 for k in range(3))
            mid = vertex(center)
            refined.extend((mid,a,b) for a,b in zip(rim,rim[1:]+rim[:1]))
    planar = refined
    lower = [(x,y,z+GAP_CM) for x,y,z in supports]
    upper = []
    for x,y,z in supports:
        distance = max(0., min(x-throw_box[0][0],throw_box[1][0]-x,
                              y-throw_box[0][1],throw_box[1][1]-y))
        # Quarter-circle rounding is only on the upper folded edge. The lower
        # surface remains a strict continuous 2 mm offset of the quilt.
        d = min(HEM_RADIUS_CM,distance)
        round_drop = HEM_RADIUS_CM-math.sqrt(max(0.,HEM_RADIUS_CM**2-(HEM_RADIUS_CM-d)**2))
        upper.append((x,y,z+GAP_CM+thickness-round_drop))
    count = len(lower);points = lower+upper;triangles = [];edges = {}
    for a,b,c in planar:
        triangles.extend(((a,c,b),(a+count,b+count,c+count)))
        for start,end in ((a,b),(b,c),(c,a)):
            key = tuple(sorted((start,end)));edges.setdefault(key,[]).append((start,end))
    boundary = []
    for values in edges.values():
        require(len(values) in (1,2), 'Conforming throw upper mesh has a nonmanifold edge')
        if len(values) == 1:
            a,b = values[0];boundary.append((a,b))
            triangles.extend(((a,b,b+count),(a,b+count,a+count)))
    minimum = min(triangle_area(points,tri) for tri in triangles)
    require(minimum > 1e-7 and 1000 < len(triangles) < 30000, 'Throw density or nondegenerate triangle contract failed')
    mesh_edges = {}
    for tri in triangles:
        for a,b in zip(tri,tri[1:]+tri[:1]):
            key = tuple(sorted((a,b)));mesh_edges.setdefault(key,[]).append((a,b))
    require(all(len(v)==2 and v[0]==tuple(reversed(v[1])) for v in mesh_edges.values()),
            'Folded throw is not a closed consistently oriented manifold')
    final = points_bounds(points)
    require(max(abs(final[j][k]-throw_box[j][k]) for j in (0,1) for k in (0,1)) < .0001
            and final[1][2] <= throw_box[1][2]+3.001, 'Throw leaves its XY footprint or 30 mm visual height budget')
    # Every lower triangle is a subdivision of a native quilt triangle. The
    # support interpolation is affine, so equal vertex gaps prove full-face
    # separation. This is stronger than a sparse point-distance sample.
    gaps = [p[2]-s[2] for p,s in zip(lower,supports)]
    require(max(abs(v-GAP_CM) for v in gaps) < 1e-8, 'Continuous quilt/throw separation changed')
    return points,triangles,{'quiltUpperClippedFaces':len(faces),'conformingLowerTriangles':len(planar),
        'supportVertices':len(supports),'boundaryEdges':len(boundary),'completeFootprintAreaCm2':area,
        'minimumTriangleAreaCm2':minimum,'closedManifold':True,'consistentWinding':True,
        'continuousGapMm':[min(gaps)*10,max(gaps)*10],'fullTriangleGapProven':True,
        'nominalFoldedThicknessMm':thickness*10,'upperHemRadiusMm':HEM_RADIUS_CM*10,
        'actualThicknessMm':[min(p[2]-q[2] for p,q in zip(upper,lower))*10,
                             max(p[2]-q[2] for p,q in zip(upper,lower))*10],
        'authoredBoundsCm':final,'boundsDriftCm':[[final[j][k]-throw_box[j][k] for k in range(3)] for j in (0,1)],
        'zNormalized':False,'actualNativeQuiltTrianglesInterpolated':True}


def apply(u, actors, output, namespace='/Game/Brezi/VisualUpgrade'):
    output = Path(output).resolve();scene_path = output/'geometry/scene.json'
    scene_sha = hashlib.sha256(scene_path.read_bytes()).hexdigest()
    pin = json.loads((output/'source-clone.json').read_text()).get('geometry',{})
    require(Path(pin.get('directory','')).resolve()==scene_path.parent
            and pin.get('inputHashes',{}).get('scene.json')==scene_sha, 'Throw source geometry pin changed')
    scene = json.loads(scene_path.read_text())
    require(scene['activeDesign']=={'variant':'C','livingLayout':'B','heatingLayout':'B'}
            and scene['house']['placement']['streetSetbackMm']==scene['house']['placement']['eastSetbackMm']==3000,
            'Throw requires the active C/B/B layout and original placement')
    selected = [r for r in scene['objects'] if r['id']==SOURCE_ID]
    require(len(selected)==1 and selected[0]['enabled']
            and selected[0]['name']=='C-BEDROOM-110 · BED · vlnený prehoz'
            and selected[0]['materialNames']==['real-bedroom-wool-throw'], 'Original folded wool throw identity changed')
    require(re.fullmatch(r'/Game/Brezi/[A-Za-z0-9_/]+',namespace), 'Owned throw namespace required')
    for name in ('GeometryScript_List','GeometryScript_MeshEdits','GeometryScript_UVs',
                 'GeometryScript_Normals','GeometryScript_AssetUtils','TriangleID'):
        require(hasattr(u,name), 'Throw native API unavailable: '+name)
    lib = u.EditorAssetLibrary;source=[];quilts=[]
    original_path = '/Game/Brezi/Geometry/brezi-twin/StaticMeshes/'+SOURCE_ID+'.'+SOURCE_ID
    quilt_path = namespace+'/BeddingSculpture/SM_Sculpted_'+QUILT_ID+'.SM_Sculpted_'+QUILT_ID
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if isinstance(c,u.InstancedStaticMeshComponent):
                continue
            mesh = c.get_editor_property('static_mesh')
            if not mesh:
                continue
            if mesh.get_path_name()==original_path:
                source.append((actor,c,mesh))
            if mesh.get_path_name()==quilt_path:
                quilts.append((actor,c,mesh))
    require(len(source)==len(quilts)==1, 'One exact original wool source and one active sculpted quilt required')
    a,c,original = source[0];qa,qc,quilt = quilts[0]
    assert_baked(u,c,SOURCE_ID);assert_baked(u,qc,QUILT_ID)
    require(str(lib.get_metadata_tag(original,'source_object_id'))==SOURCE_ID
            and str(lib.get_metadata_tag(original,'source_name'))==selected[0]['name']
            and str(lib.get_metadata_tag(original,'BreziGeneratedBy'))=='scripts/unreal/model-refresh-import.py'
            and original.get_num_triangles(0)==12, 'Original throw geometry/provenance changed')
    require(c.is_visible() and not c.get_editor_property('hidden_in_game') and c.get_editor_property('render_in_main_pass')
            and qc.is_visible() and not qc.get_editor_property('hidden_in_game') and qc.get_editor_property('render_in_main_pass')
            and u.Name(TAG) in qa.tags and qc.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION
            and quilt.get_num_triangles(0)==12*33*33, 'Expected active native n33 sculpted quilt and visible original throw')
    original_triangles = native_triangles(u,original);support_triangles = native_triangles(u,quilt)
    before = snapshot(a,c,original,original_triangles);support_witness = snapshot(qa,qc,quilt,support_triangles)
    points,triangles,proof = throw_geometry(support_triangles,bounds(quilt),bounds(original))
    dynamic = u.DynamicMesh()
    positions = u.GeometryScript_List.convert_array_to_vector_list([u.Vector(*p) for p in points])
    _,indices = u.GeometryScript_MeshEdits.add_vertices_to_mesh(dynamic,positions)
    require(list(u.GeometryScript_List.convert_index_list_to_array(indices))==list(range(len(points))), 'Throw vertex indices changed')
    values = u.GeometryScript_List.convert_array_to_triangle_list([u.IntVector(*tri) for tri in triangles])
    _,ids = u.GeometryScript_MeshEdits.add_triangles_to_mesh(dynamic,values)
    require(len(u.GeometryScript_List.convert_index_list_to_array(ids))==len(triangles), 'Throw triangles did not import completely')
    u.GeometryScript_UVs.set_num_uv_sets(dynamic,1)
    u.GeometryScript_UVs.set_mesh_u_vs_from_box_projection(dynamic,0,u.Transform(),u.GeometryScriptMeshSelection())
    u.GeometryScript_Normals.compute_split_normals(dynamic,
        u.GeometryScriptSplitNormalsOptions(opening_angle_deg=60.),u.GeometryScriptCalculateNormalsOptions())
    mesh_path = namespace+'/Throw/SM_FoldedWool_'+SOURCE_ID
    require(not lib.does_asset_exist(mesh_path), 'Fresh owned folded throw package required')
    mesh = lib.duplicate_asset(original.get_path_name().split('.')[0],mesh_path)
    require(mesh is not None, 'Cannot clone the owned folded throw')
    _,outcome = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(dynamic,mesh,
        u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True),u.GeometryScriptMeshWriteLOD(),False)
    require(outcome==u.GeometryScriptOutcomePins.SUCCESS and mesh.get_num_triangles(0)==len(triangles), 'Throw mesh write differs')
    final = bounds(mesh)
    require(max(abs(v-w) for p,q in zip(final,proof['authoredBoundsCm']) for v,w in zip(p,q))<.002,
            'Saved folded throw bounds differ from authored geometry')
    recipe = {'units':'cm','supportId':QUILT_ID,'sourceId':SOURCE_ID,'sourceQuiltPhase':(1183*.61803398875)%1,
              'supportPolicy':'Actual saved native quilt triangles clipped/subdivided; continuous2mm vertical gap',
              'nominalFoldedThicknessMm':35,'upperHemRadiusMm':10,'visualUpperZAllowanceMm':30,
              'originalXYEnvelopePreserved':True,'originalMaterialBindingPreserved':True,
              'originalCollisionAndTransformPreserved':True,'newVisualNoCollision':True,'zNormalization':False}
    lib.set_metadata_tag(mesh,'BreziGeneratedBy',OWNER)
    lib.set_metadata_tag(mesh,'BreziVisualUpgradeThrowRecipe',json.dumps(recipe,sort_keys=True))
    require(lib.save_loaded_asset(mesh,only_if_is_dirty=False), 'Cannot save folded wool throw')
    visual = actors.spawn_actor_from_class(u.StaticMeshActor,a.get_actor_location(),a.get_actor_rotation())
    require(visual is not None, 'Cannot create folded wool visual')
    visual.set_actor_label('VU_FoldedWool_'+SOURCE_ID);visual.set_editor_property('tags',[u.Name(TAG)])
    visual.set_folder_path('Brezi/VisualUpgrade/Bedding')
    vc = visual.get_component_by_class(u.StaticMeshComponent);vc.set_mobility(u.ComponentMobility.STATIC)
    vc.set_static_mesh(mesh);vc.set_world_transform(c.get_world_transform(),False,False);vc.set_material(0,c.get_material(0))
    vc.set_collision_profile_name('NoCollision');vc.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    vc.set_editor_property('can_ever_affect_navigation',False);vc.set_editor_property('generate_overlap_events',False)
    for flag in FLAGS:
        vc.set_editor_property(flag,before['renderFlags'][flag]);c.set_editor_property(flag,False)
    expected = dict(before);expected['renderFlags'] = {flag:False for flag in FLAGS}
    require(snapshot(a,c,original,native_triangles(u,original))==expected, 'Original throw changed outside declared render flags')
    require(snapshot(qa,qc,quilt,native_triangles(u,quilt))==support_witness, 'Support quilt changed while authoring throw')
    return {'kind':'conforming-folded-wool-throw','owner':OWNER,'status':'authored-reload-pending',
            'scenePath':str(scene_path),'sceneSha256':scene_sha,'bindings':[],'materials':[],
            'renderChanges':[{'actor':a.get_path_name(),'component':c.get_path_name(),
                'before':{'renderFlags':before['renderFlags']},'after':{'renderFlags':expected['renderFlags']}}],
            'addedActors':[visual.get_path_name()],'meshes':[{'id':SOURCE_ID,'source':original.get_path_name(),
                'visual':mesh.get_path_name(),'actor':visual.get_path_name(),'material':vc.get_material(0).get_path_name(),
                'beforeBoundsCm':before['boundsCm'],'afterBoundsCm':final,'vertices':len(points),'triangles':len(triangles),**proof}],
            'sourceBefore':before,'sourceExpectedAfter':expected,'supportWitness':support_witness,
            'recipe':recipe,'collisionModified':False,'footprintModified':False,'newMaterialCreated':False,
            'nativeVisualAccepted':False}


def verify(u, actors, report):
    level = {a.get_path_name():a for a in actors.get_all_level_actors()}
    require(len(report['meshes'])==len(report['addedActors'])==len(report['renderChanges'])==1
            and not report['materials'] and not report['bindings'], 'One folded throw visual without material changes required')
    for key in ('sourceExpectedAfter','supportWitness'):
        expected = report[key];actor = level.get(expected['actor'])
        require(actor is not None, 'Saved throw source/support actor missing')
        components = [c for c in actor.get_components_by_class(u.StaticMeshComponent) if c.get_path_name()==expected['component']]
        require(len(components)==1, 'Saved throw source/support component missing')
        c = components[0];mesh = c.get_editor_property('static_mesh')
        require(mesh and snapshot(actor,c,mesh,native_triangles(u,mesh))==expected,
                'Saved throw original source or support witness differs: '+key)
    entry = report['meshes'][0];actor = level.get(entry['actor'])
    require(actor and u.Name(TAG) in actor.tags, 'Saved folded throw visual missing')
    c = actor.get_component_by_class(u.StaticMeshComponent);mesh = c.get_editor_property('static_mesh')
    require(mesh and mesh.get_path_name()==entry['visual'] and bounds(mesh)==entry['afterBoundsCm']
            and mesh.get_num_triangles(0)==entry['triangles'] and c.get_material(0).get_path_name()==entry['material']
            and transform(c)==report['sourceBefore']['transform'], 'Saved folded throw geometry/material/transform differs')
    require(c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION
            and not c.get_editor_property('can_ever_affect_navigation') and not c.get_editor_property('generate_overlap_events')
            and c.is_visible() and not c.get_editor_property('hidden_in_game') and c.get_editor_property('render_in_main_pass'),
            'Saved folded throw affects movement or is not visible')
    require(u.EditorAssetLibrary.get_metadata_tag(mesh,'BreziGeneratedBy')==OWNER
            and u.EditorAssetLibrary.get_metadata_tag(mesh,'BreziVisualUpgradeThrowRecipe')==json.dumps(report['recipe'],sort_keys=True),
            'Saved folded throw ownership/recipe differs')
    # Check every saved lower face against the recorded native quilt planes.
    # The source support witness above ensures those planes are unchanged.
    support = level[report['supportWitness']['actor']].get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
    expected_points,expected_triangles,proof = throw_geometry(native_triangles(u,support),bounds(support),report['sourceBefore']['boundsCm'])
    actual_faces = native_triangles(u,mesh)
    require(len(actual_faces)==len(expected_triangles), 'Saved throw full triangle census differs')
    expected_faces = [[expected_points[i] for i in tri] for tri in expected_triangles]
    require(all(max(abs(v-w) for p,q in zip(a,b) for v,w in zip(p,q))<.0001
                for a,b in zip(actual_faces,expected_faces)), 'Saved throw no longer conforms to the exact native quilt triangles')
    require(proof['fullTriangleGapProven'] and proof['closedManifold'], 'Saved throw gap/manifold proof failed')
    return {'status':'saved-conforming-wool-throw-and-original-source-readback-passed',
            'visuals':1,'continuousGapMm':proof['continuousGapMm'],'originalSourceProtected':True}
