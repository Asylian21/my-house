"""Tailor the visible C/B/B sofa cushions and place two loose cushions on its chaise.

All coordinates are centimetres in the existing baked sofa frame. Cushions,
welts and armrests keep their metric, world-space woven cloth. UV0 supplies
the tangent builder with a usable chart for each shell.
"""
from importlib import util
from math import cos, exp, pi, sin, sqrt, tau
from pathlib import Path

OWNER = "scripts/unreal/interior-review-upholstery.py"
TAG = "BreziVisualUpgrade20261008"
SEATS = (1443, 1445, 1447, 1449)
BACKS = (1444, 1446, 1448)
ARMS = (1450, 1451)


def sibling(name):
    spec = util.spec_from_file_location(name.replace("-", "_"), Path(__file__).with_name(name + ".py"))
    module = util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


seating = sibling("visual-upgrade-seating")
throw = sibling("visual-upgrade-throw")
require = seating.require


def interpolate(a, b, t):
    return a + (b - a) * t


def clip(value):
    return max(0., min(1., value))


def pad_points(points, number):
    """Reshape an actual sewn pad in its local width/length/face frame."""
    axes = seating.axes_for(number)
    mid = [sum(p[k] for p in points) / len(points) for k in range(3)]
    local = [[sum((p[k] - mid[k]) * axis[k] for k in range(3)) for axis in axes] for p in points]
    lo, hi = throw.points_bounds(local)
    result = []
    is_seat = number in SEATS
    phase = number % 7 * .72
    for p, q in zip(points, local):
        u, v, t = [(q[i] - lo[i]) / (hi[i] - lo[i]) for i in range(3)]
        a, b = 2*u - 1, 2*v - 1
        # The filling crowns the seated face and falls away near the welt.
        # Back cushions taper at their shoulders with staggered stuffing creases.
        envelope = max(0., (1. - a*a)*(1. - b*b))
        face = t*t*(3. - 2.*t)
        crown = (3.7 if is_seat else 4.8) * envelope**.68
        edge = (1.8 if is_seat else 2.5) * (1. - envelope)**1.7
        pressure = exp(-((a-.12*sin(phase))/.49)**2 - ((b+.12)/.54)**2)
        # Short fabric folds begin at the sewn shoulders and decay into the loft.
        dart = 0.
        for side, where in ((1., -.48), (-1., .26)):
            d = 1. - side*a
            line = b - where - .1*sin(phase) + side*.53*d
            dart += exp(-d/.2) * exp(-(line/.075)**2) * (1.5 if is_seat else 2.0)
        depth = face * (crown - edge - (.95 if is_seat else 1.75)*pressure - dart)
        lateral = -.8 * a * abs(a)**3 * t * (b*b if is_seat else clip(v)**2)
        lengthwise = -b * abs(b)**3 * (.7 if is_seat else 1.4)*t*(.4 + .6*a*a)
        for_axis = (lateral, lengthwise, depth)
        result.append(tuple(p[k] + sum(dist*axis[k] for dist,axis in zip(for_axis,axes)) for k in range(3)))
    return result


def add_rings(triangles, a, b):
    for i in range(len(a)):
        j = (i+1) % len(a)
        triangles.extend(((a[i], a[j], b[j]), (a[i], b[j], b[i])))


def arm_shape(box):
    """A domed upholstered arm with rolled, rounded tips and a tucked upper seam."""
    lo, hi = box
    halfx, halfz = (hi[0]-lo[0])/2, (hi[2]-lo[2])/2
    cx, cz = lo[0]+halfx, lo[2]+halfz
    radius = 3.5
    sections = [(lo[1]+radius*(1-cos(t*pi/2)),radius*(1-sin(t*pi/2)))
                for t in (0., .25, .5, .75, 1.)]
    sections += [(interpolate(lo[1]+radius,hi[1]-radius,t/8),0.) for t in range(1,8)]
    sections += [(hi[1]-radius*(1-cos(t*pi/2)),radius*(1-sin(t*pi/2)))
                 for t in (1., .75, .5, .25, 0.)]
    points, triangles, previous = [], [], []
    # Clockwise in XZ; successive rings extend along positive Y.
    for y, tuck in sections:
        ring = []
        for i in range(56):
            angle = -tau*i/56
            x, z = cos(angle), sin(angle)
            sx = (1 if x >= 0 else -1)*abs(x)**.58
            sz = (1 if z >= 0 else -1)*abs(z)**.52
            seam = .18 * exp(-((sz-.69)/.055)**2)
            xw = cx + sx*(halfx-tuck*.76-seam)
            zw = cz + sz*(halfz-tuck)
            # Small longitudinal tension at the top, without an undulating silhouette.
            zw -= clip(sz)**3 * (.55+.35*cos((y-lo[1])*.035))
            ring.append(len(points))
            points.append((xw,y,zw))
        if previous:
            add_rings(triangles, previous, ring)
        else:
            first = ring
        previous = ring
    for ring, y, reverse in ((first, lo[1], True), (previous, hi[1], False)):
        center = len(points)
        points.append((cx,y,cz))
        for a,b in zip(ring,ring[1:]+ring[:1]):
            triangles.append((center,b,a) if reverse else (center,a,b))
    return points, triangles


def cushion_shape(width, height, loft, center_x, center_y, lean, roll, turn, phase, n=24):
    """Two cut panels, four radial welt rings and short tension folds, all closed."""
    points, triangles = [], []
    def point(a,b,side,expand=0.,edge_depth=0.):
        nx, nz = abs(a), abs(b)
        # Corners stay pinched while the long bias edges pull inward between them.
        x = (width/2 + expand)*a*(1 - .061*nz**4 - .041*(1-b*b))
        z = (height/2 + expand)*b*(1 - .072*nx**4 - .05*(1-a*a))
        envelope = max(0., (1.-a*a)*(1.-b*b))
        bulge = loft*envelope**.60*(1. + .05*sin(2.8*a+phase)-.09*b)
        folds = 0.
        for sign, start in ((1.,-.42),(-1.,.31)):
            distance = 1-sign*a
            line = b-start+.47*sign*distance+.1*sin(phase)
            folds += exp(-distance/.25)*exp(-(line/.085)**2)
        depth = side*(.25+bulge) - side*min(bulge*.45, 1.9*folds) + edge_depth
        # The top seam dips slightly midway across the filling. The lower quarter
        # carries more loft from gravity, and the two covers have differing poses.
        z -= 1.25*clip(b)**3*exp(-((a-.12*cos(phase))/.33)**2)
        lateral = x*cos(roll)-z*sin(roll)
        vertical = z*cos(roll)+x*sin(roll)
        forward = depth*cos(lean)-vertical*sin(lean)
        up = vertical*cos(lean)+depth*sin(lean)
        p = (center_x-forward*cos(turn)-lateral*sin(turn),
             center_y+lateral*cos(turn)-forward*sin(turn), up)
        points.append(p)
        return len(points)-1

    # Winding on the face points outward, toward the open seat (-world X).
    rim_coords = ([(i,0) for i in range(n)] + [(n,j) for j in range(n)] +
                  [(i,n) for i in range(n,0,-1)] + [(0,j) for j in range(n,0,-1)])
    rings = []
    for side in (1,-1):
        grid = [[point(2*i/n-1,2*j/n-1,side) for i in range(n+1)] for j in range(n+1)]
        for j in range(n):
            for i in range(n):
                a,b,c,d = grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]
                triangles.extend(((a,c,b),(a,d,c)) if side==1 else ((a,b,c),(a,c,d)))
        rings.append([grid[j][i] for i,j in rim_coords])
    # A 4 mm self-fabric welt runs uninterrupted around the sewn perimeter.
    ring = rings[0]
    for expand, depth in ((.12,.20),(.21,0.),(.12,-.20)):
        layer = [point(2*i/n-1,2*j/n-1,0,expand,depth) for i,j in rim_coords]
        add_rings(triangles,ring,layer)
        ring = layer
    add_rings(triangles,ring,rings[1])
    return points, triangles


class SeatContact:
    def __init__(self, faces):
        self.cells = {}
        for face in faces:
            lo,hi = throw.points_bounds(face)
            a,b,c = face
            det = (b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
            if abs(det)<1e-7 or hi[2]<38:
                continue
            for i in range(int(lo[0]//8),int(hi[0]//8)+1):
                for j in range(int(lo[1]//8),int(hi[1]//8)+1):
                    self.cells.setdefault((i,j),[]).append((a,b,c,det))

    def top(self,x,y):
        hits = []
        for a,b,c,det in self.cells.get((int(x//8),int(y//8)),[]):
            u = ((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/det
            v = ((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/det
            if min(u,v,1-u-v) >= -1e-6:
                hits.append(u*a[2]+v*b[2]+(1-u-v)*c[2])
        return max(hits) if hits else None

    def settle(self,points):
        heights = [self.top(p[0],p[1]) for p in points]
        lowest = min(p[2] for p in points)
        gap = min(p[2]-h for p,h in zip(points,heights) if h is not None and p[2] < lowest+5.)
        # A 1.5 cm compression distributes support over an area; the residual
        # slope avoids collapsing neighbouring faces onto a coincident plane.
        result = []
        for (x,y,z),h in zip(points,heights):
            z -= gap + 1.5
            if h is not None and z<h:
                z = h + .10*(z-h)
            result.append((x,y,z))
        return result


def mesh_from_faces(u,points,triangles):
    edit, lists = u.GeometryScript_MeshEdits, u.GeometryScript_List
    dynamic = u.DynamicMesh()
    positions = lists.convert_array_to_vector_list([u.Vector(*p) for p in points])
    edit.add_vertices_to_mesh(dynamic,positions)
    # The generating functions describe positive signed volumes. UE GeometryCore
    # computes face normals as (C-A) cross (B-A), so reverse handedness once.
    values = lists.convert_array_to_triangle_list([u.IntVector(a,c,b) for a,b,c in triangles])
    _, ids = edit.add_triangles_to_mesh(dynamic,values)
    imported = list(lists.convert_index_list_to_array(ids))
    require(len(imported)==len(triangles) and min(imported)>=0,"Invalid upholstered topology")
    u.GeometryScript_UVs.set_num_uv_sets(dynamic,1)
    u.GeometryScript_UVs.set_mesh_u_vs_from_box_projection(dynamic,0,u.Transform(),u.GeometryScriptMeshSelection())
    return dynamic


def save_mesh(u,source,dynamic,path):
    assets = u.EditorAssetLibrary
    require(not assets.does_asset_exist(path),"Expected a fresh upholstery namespace")
    mesh = assets.duplicate_asset(source.get_path_name().split(".")[0],path)
    require(mesh is not None,"Could not clone sofa mesh")
    u.GeometryScript_Normals.compute_split_normals(dynamic,u.GeometryScriptSplitNormalsOptions(opening_angle_deg=72.),
                                                   u.GeometryScriptCalculateNormalsOptions())
    _,outcome = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(dynamic,mesh,
        u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True),u.GeometryScriptMeshWriteLOD(),False)
    require(outcome==u.GeometryScriptOutcomePins.SUCCESS and mesh.get_num_sections(0)==1,"Could not write one-section sofa mesh")
    assets.set_metadata_tag(mesh,"BreziGeneratedBy",OWNER)
    require(assets.save_loaded_asset(mesh,False),"Could not save sculpted upholstery")
    return mesh


def apply(u, actors, output, namespace):
    targets = {}
    for actor in actors.get_all_level_actors():
        label = actor.get_actor_label()
        if not label.startswith("VU_Seating_DOM_"):
            continue
        number = int(label.rsplit("_",1)[1])
        if not 1443<=number<=1452:
            continue
        c = actor.get_component_by_class(u.StaticMeshComponent)
        mesh = c.get_editor_property("static_mesh")
        require(mesh.get_name()==f"SM_Shaped_DOM_{number:05d}" and c.is_visible()
                and c.get_editor_property("render_in_main_pass") and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,
                "Expected the current collision-free seating visual " + label)
        throw.assert_baked(u,c,label)
        targets[number] = (actor,c,mesh)
    require(len(targets)==10,"Missing native sofa visual")
    folder = namespace + "/Upholstery"
    report = {"bindings":[],"addedActors":[],"renderChanges":[],"pieces":[]}
    seat_meshes = {}
    for number in (*SEATS,*BACKS,*ARMS,1452):
        actor,c,source = targets[number]
        material = c.get_material(0)
        if number in ARMS:
            points,triangles = arm_shape(throw.bounds(source))
            dynamic = mesh_from_faces(u,points,triangles)
        elif number==1452:
            # Fit a sewn shell to the existing olive cushion's centre, width
            # and height, leaning back against its original centre seat.
            lo,hi = throw.bounds(source)
            width, height = hi[0]-lo[0], hi[2]-lo[2]
            points,triangles = cushion_shape(width,height,8.3,0.,0.,.22,-.04,.065,1.23)
            cx,cy = (lo[0]+hi[0])/2, (lo[1]+hi[1])/2
            points = [(cx-y,cy+x,z) for x,y,z in points]
            contact = SeatContact(throw.native_triangles(u,seat_meshes[1445]))
            dynamic = mesh_from_faces(u,contact.settle(points),triangles)
        else:
            dynamic = u.DynamicMesh()
            _,outcome = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(source,dynamic,
                u.GeometryScriptCopyMeshFromAssetOptions(),u.GeometryScriptMeshReadLOD(),False)
            require(outcome==u.GeometryScriptOutcomePins.SUCCESS,"Cannot read seating source")
            u.GeometryScript_MeshRepair.compact_mesh(dynamic)
            _,listing,gaps = u.GeometryScript_MeshQueries.get_all_vertex_positions(dynamic,False)
            require(not gaps,"Unexpected non-contiguous seat mesh")
            points = [tuple(throw.vec(v)) for v in u.GeometryScript_List.convert_vector_list_to_array(listing)]
            positions = [u.Vector(*p) for p in pad_points(points,number)]
            u.GeometryScript_MeshEdits.set_all_mesh_vertex_positions(dynamic,u.GeometryScript_List.convert_array_to_vector_list(positions))
            # The inherited sewn welts have collapsed UV triangles. The bound
            # cloth uses local/world position for its scan and weave, independent
            # of UV0; assign charts on the shaped shell for MikkTSpace instead.
            frame = u.Transform(location=u.Vector(*[sum(x)/len(x) for x in zip(*points)]),
                                scale=u.Vector(100.,100.,100.))
            u.GeometryScript_UVs.set_mesh_u_vs_from_box_projection(dynamic,0,frame,u.GeometryScriptMeshSelection(),1)
        mesh = save_mesh(u,source,dynamic,folder+f"/SM_Padded_{number}")
        c.set_static_mesh(mesh)
        require(c.get_material(0)==material,"Pad lost its woven cloth")
        before,after = source.get_path_name(),mesh.get_path_name()
        report["renderChanges"].append({"actor":actor.get_path_name(),"component":c.get_path_name(),
                                         "before":{"mesh":before},"after":{"mesh":after}})
        report["pieces"].append({"actor":actor.get_path_name(),"mesh":after,"material":material.get_path_name(),
                                 "oldTriangles":source.get_num_triangles(0),"triangles":mesh.get_num_triangles(0)})
        if number in SEATS:
            seat_meshes[number] = mesh
    chaise_mesh = seat_meshes[1449]
    bounds = throw.bounds(chaise_mesh)
    contact = SeatContact(throw.native_triangles(u,chaise_mesh))
    # The deeper square rests at the end of the chaise. A lower accent cushion
    # sits just ahead of it, overlapping its corner and resting against the arm.
    specs = (("Square",1449,44.,43.,9.,5.0,25.,.29,-.09,.11,.7),
             ("Lumbar",1452,39.,32.,7.1,12.3,58.,.25,.055,-.15,2.35))
    for label, ref, width,height,loft,inside,along,lean,roll,turn,phase in specs:
        points,triangles = cushion_shape(width,height,loft,bounds[1][0]-inside,bounds[0][1]+along,lean,roll,turn,phase)
        points = contact.settle(points)
        _,source_comp,source = targets[ref]
        mesh = save_mesh(u,source,mesh_from_faces(u,points,triangles),folder+"/SM_Loose"+label)
        actor = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator(0,0,0))
        actor.set_actor_label("Interior_Chaise_"+label)
        actor.set_editor_property("tags",[u.Name(TAG)])
        actor.set_folder_path("Brezi/VisualUpgrade/Interior/Upholstery")
        c = actor.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_static_mesh(mesh)
        material = source_comp.get_material(0)
        c.set_material(0,material)
        c.set_collision_profile_name("NoCollision")
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property("generate_overlap_events",False)
        c.set_editor_property("can_ever_affect_navigation",False)
        report["addedActors"].append(actor.get_path_name())
        report["pieces"].append({"actor":actor.get_path_name(),"mesh":mesh.get_path_name(),"material":material.get_path_name(),
                                 "oldTriangles":0,"triangles":mesh.get_num_triangles(0)})
    return report


def verify(u,actors,report):
    current = {a.get_path_name():a for a in actors.get_all_level_actors()}
    for piece in report["pieces"]:
        c = current[piece["actor"]].get_component_by_class(u.StaticMeshComponent)
        mesh = c.get_editor_property("static_mesh")
        require(mesh.get_path_name()==piece["mesh"] and mesh.get_num_triangles(0)==piece["triangles"]
                and c.get_material(0).get_path_name()==piece["material"]
                and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,"Saved sofa visual differs")
    old = sum(p["oldTriangles"] for p in report["pieces"])
    new = sum(p["triangles"] for p in report["pieces"])
    require(old-new>48000,"Expected a net triangle reduction in the sofa")
    return {"status":"sofa-verified","pieces":len(report["pieces"]),"oldTriangles":old,"newTriangles":new}
