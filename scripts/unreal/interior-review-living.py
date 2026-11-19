"""Cooktop screen print, oven touch glass, woven rug and turned dining stoneware."""
from importlib import util
import math
from pathlib import Path
import struct
import zlib


def helper(name):
    spec = util.spec_from_file_location(name.replace('-', '_'), Path(__file__).with_name(name + '.py'))
    result = util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


base = helper('visual-upgrade-exterior')
box = helper('kitchen-wall-fit-import').box
require = base.require
TARGETS = {
    'hob': 'DOM_00720 · KITCHEN-RUN · varná doska · indukcia 800',
    'panel': 'DOM_00661 · KITCHEN-RUN · OVEN-ELEVATED · kontrolný displej',
    'rug': 'DOM_01437 · LIVING-103-SOFA-L · ručne tkaný greige koberec',
    'table': 'PH_DOM_01457 · LIVING-103-DINING · klasický dubový stôl · doska',
}
LINEN = '/Game/Brezi/Photoreal/Interior/Textures/T_Linen_normal_1a591b2acd'


class PrintMask:
    """Coverage of thin screen-printed strokes in centimetres, baked for normal mip filtering."""

    def __init__(self, pixels, centimeters):
        self.width, self.height = pixels
        self.size = centimeters
        self.data = bytearray(self.width * self.height)

    def line(self, a, b, width):
        sx, sy = self.width / self.size[0], self.height / self.size[1]
        ax, ay = a
        dx, dy = b[0] - ax, b[1] - ay
        length = dx * dx + dy * dy
        edge = (1 / sx + 1 / sy) * .25
        margin = width / 2 + edge
        xmin = max(0, math.floor((min(ax, b[0]) - margin) * sx))
        xmax = min(self.width, math.ceil((max(ax, b[0]) + margin) * sx))
        ymin = max(0, math.floor((min(ay, b[1]) - margin) * sy))
        ymax = min(self.height, math.ceil((max(ay, b[1]) + margin) * sy))
        for y in range(ymin, ymax):
            py = (y + .5) / sy - ay
            for x in range(xmin, xmax):
                px = (x + .5) / sx - ax
                t = max(0., min(1., (px * dx + py * dy) / length)) if length else 0.
                distance = math.hypot(px - t * dx, py - t * dy)
                alpha = max(0., min(1., (margin - distance) / (2 * edge)))
                index = y * self.width + x
                self.data[index] = max(self.data[index], round(255 * alpha))

    def arc(self, center, radius, start, stop, width):
        # Fractions of a complete turn in top-down texture space.
        count = max(4, math.ceil((stop - start) * max(20., radius * 18.)))
        previous = None
        for i in range(count + 1):
            theta = math.tau * (start + (stop - start) * i / count)
            current = (center[0] + radius * math.cos(theta), center[1] + radius * math.sin(theta))
            if previous is not None:
                self.line(previous, current, width)
            previous = current

    def power(self, x, y, r, width):
        self.arc((x, y), r, -.16, .66, width)
        self.line((x, y - r * 1.15), (x, y - .08 * r), width)

    def write(self, path):
        def chunk(key, data):
            return struct.pack('>I', len(data)) + key + data + struct.pack('>I', zlib.crc32(key + data))
        # RGB permits the same BC mask sampler/compression on Metal and desktop RHIs.
        rows = []
        for y in range(self.height):
            line = self.data[y * self.width:(y + 1) * self.width]
            rgb = bytearray(self.width * 3)
            rgb[::3] = rgb[1::3] = rgb[2::3] = line
            rows.append(b'\0' + rgb)
        header = struct.pack('>IIBBBBB', self.width, self.height, 8, 2, 0, 0, 0)
        path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) +
                         chunk(b'IDAT', zlib.compress(b''.join(rows))) + chunk(b'IEND', b''))


def prints():
    hob = PrintMask((1024, 512), (80, 51))
    # Four local centers coincide with the original raised cross marks.
    for x in (17., 63.):
        for y in (14.5, 36.5):
            radius = 8.9 if ((x == 17.) == (y == 14.5)) else 7.8
            for i in range(4):
                hob.arc((x, y), radius, i / 4 + .017, (i + 1) / 4 - .017, .15)
    hob.power(32., 46.7, .55, .12)
    hob.line((36., 46.7), (36.9, 46.7), .12)
    for i in range(7):
        x = 38.35 + i * .53
        hob.line((x, 46.76 - .04 * i), (x, 46.86), .12)
    hob.line((43.2, 46.7), (44.1, 46.7), .12)
    hob.line((43.65, 46.25), (43.65, 47.15), .12)
    panel = PrintMask((512, 128), (15.6, 3.5))
    panel.power(1.65, 1.75, .52, .088)
    panel.arc((13.95, 1.75), .55, 0, 1, .086)
    panel.line((13.95, 1.39), (13.95, 1.75), .086)
    panel.line((13.95, 1.75), (14.16, 1.88), .086)
    # Quiet standby segments. The oven and all four zones are switched off.
    for x in (6.75, 7.58, 8.41):
        panel.line((x, 1.75), (x + .42, 1.75), .09)
    return {'hob': hob, 'panel': panel}


def import_print(u, mask, asset, output, folder):
    folder_path = output / 'living-prints'
    folder_path.mkdir(exist_ok=True)
    path = folder_path / (asset + '.png')
    mask.write(path)
    task = u.AssetImportTask()
    for key, value in dict(filename=str(path), destination_path=folder, destination_name=asset,
                           automated=True, save=False, replace_existing=False, factory=u.TextureFactory()).items():
        task.set_editor_property(key, value)
    u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    texture, = task.get_objects()
    texture.set_editor_property('srgb', False)
    texture.set_editor_property('compression_settings', u.TextureCompressionSettings.TC_MASKS)
    texture.set_editor_property('address_x', u.TextureAddress.TA_CLAMP)
    texture.set_editor_property('address_y', u.TextureAddress.TA_CLAMP)
    require(u.EditorAssetLibrary.save_loaded_asset(texture, False), 'Could not save print ' + asset)
    return texture


def sample(u, g, m, role, texture, sampler, uv):
    node = g.node(m, role, u.MaterialExpressionTextureSample, texture=texture, sampler_type=sampler)
    require(g.lib.connect_material_expressions(uv, '', node, 'UVs'), 'Could not map ' + role)
    return node


def finish(u, g, name, source, directory):
    asset = directory + '/' + name
    require(not g.assets.does_asset_exist(asset), 'Expected fresh material ' + asset)
    return g.assets.duplicate_asset(source.get_path_name().split('.')[0], asset)


def complete(g, m):
    require(not list(g.lib.recompile_material(m)) and g.assets.save_loaded_asset(m, False),
            'Material did not compile: ' + m.get_name())


def make_printed_glass(u, g, source, directory, output, role, mask, bounds):
    display = role == 'panel'
    name = 'StandbyPanel' if display else 'InductionCeramic'
    texture = import_print(u, mask, 'T_' + name, output, directory)
    m = finish(u, g, 'M_' + name, source, directory)
    lo, hi = bounds['min'], bounds['max']
    wpos = g.node(m, 'world-cm', u.MaterialExpressionWorldPosition)
    width = hi[0] - lo[0]
    # The operator looks north from negative UE Y. Screen-right is west (negative X).
    if display:
        expr = f'return float2(({hi[0]:.7f}-P.x)/{width:.7f},({hi[2]:.7f}-P.z)/{(hi[2]-lo[2]):.7f});'
    else:
        expr = f'return float2(({hi[0]:.7f}-P.x)/{width:.7f},({hi[1]:.7f}-P.y)/{(hi[1]-lo[1]):.7f});'
    uv = g.custom(m, 'glass-print-projection', expr, {'P': (wpos, '')}, 2)
    mask_node = sample(u, g, m, 'glass-print', texture, u.MaterialSamplerType.SAMPLERTYPE_MASKS, uv)
    ink = {'Ink': (mask_node, 'R')}
    if display:
        original = g.input(m, 'BASE_COLOR')
        color = g.custom(m, 'glazed-icons', 'return lerp(Base,float3(.21,.209,.195),Ink);',
                         dict(ink, Base=original), 3)
    else:
        color = g.custom(m, 'ceramic-with-ink',
                         'return lerp(float3(.007,.009,.011),float3(.26,.253,.234),Ink);', ink, 3)
    g.out(color, 'BASE_COLOR')
    roughness = g.custom(m, 'glass-and-enamel-roughness', 'return lerp(.095,.41,Ink);', ink, 1)
    g.out(roughness, 'ROUGHNESS')
    complete(g, m)
    return m


def make_rug(u, g, source, directory, bounds):
    m = finish(u, g, 'M_BoundFlatweave', source, directory)
    lo, hi = bounds['min'], bounds['max']
    position = g.node(m, 'yarn-cm', u.MaterialExpressionWorldPosition)
    p = {'P': (position, '')}
    edge = g.custom(m, 'distance-to-cloth-edge',
                    f'float2 d=min(P.xy-float2({lo[0]:.6f},{lo[1]:.6f}),'
                    f'float2({hi[0]:.6f},{hi[1]:.6f})-P.xy); return min(d.x,d.y);', p, 1)
    uv = g.custom(m, 'coarse-weave-physical-scale', 'return P.xy/float2(58.,58.1);', p, 2)
    normal = sample(u, g, m, 'woven-face', g.assets.load_asset(LINEN), u.MaterialSamplerType.SAMPLERTYPE_NORMAL, uv)
    color = g.custom(m, 'bound-edge-and-woven-color', """
float edge=1.-smoothstep(1.45,1.72,E);
float stitch=1.-smoothstep(.20,.37,abs(E-3.9));
float band=1.-smoothstep(1.35,1.65,abs(E-7.15));
float yarn=saturate(.5+dot(N.xy,float2(.62,.37)));
float3 wool=Base*float3(.95,.975,1.012)*lerp(.73,1.25,yarn);
return wool*(1.-.32*edge-.26*stitch-.095*band);""",
                     {'Base': g.input(m, 'BASE_COLOR'), 'E': (edge, ''), 'N': (normal, 'RGB')}, 3)
    g.out(color, 'BASE_COLOR')
    relief = g.custom(m, 'soft-pile-relief', 'return normalize(float3(N.xy*.64,max(.15,N.z)));',
                      {'N': (normal, 'RGB')}, 3)
    g.out(relief, 'NORMAL')
    g.out(g.scalar(m, 'wool-roughness', .91), 'ROUGHNESS')
    complete(g, m)
    return m


# Radial profile of a shallow, wheel-thrown bowl in centimetres. Runs from
# the underside through the rounded rim to the upper center, with a flat foot ring.
PROFILE = ((.8,.55),(4.2,.55),(5.4,.54),(5.73,.47),(5.87,.13),(6.02,0),
           (6.48,0),(6.68,.12),(6.77,.53),(7.13,.7),(8.63,.94),(10.23,1.4),
           (11.86,2.13),(13.23,3.06),(14.29,4.08),(15.0,5.03),(15.34,5.68),
           (15.46,6.01),(15.42,6.17),(15.27,6.25),(15.08,6.2),(14.94,6.01),
           (14.66,5.5),(14.14,4.86),(13.37,4.11),(12.37,3.39),(11.16,2.75),
           (9.69,2.12),(8.07,1.68),(6.42,1.39),(4.72,1.25),(2.9,1.2),(.8,1.18))


def bowl_geometry(segments=64):
    vertices = [(0., 0., .55)]
    triangles = []
    for radius, z in PROFILE:
        for i in range(segments):
            theta = math.tau * i / segments
            # At most a millimetre of form variation, confined to the rim.
            rim = max(0., (radius - 7.) / 9.)
            r = radius + rim * (.08 * math.sin(3 * theta + .73) + .04 * math.cos(5 * theta))
            top = z + rim * .095 * math.sin(2 * theta + .58)
            vertices.append((r * math.cos(theta), r * math.sin(theta), top))
    center = len(vertices)
    vertices.append((0., 0., 1.18))
    for i in range(segments):
        j = (i + 1) % segments
        triangles.append((0, 1 + i, 1 + j))
        for ring in range(len(PROFILE) - 1):
            a = 1 + ring * segments
            b = a + segments
            triangles.extend(((a+i,b+i,a+j), (b+i,b+j,a+j)))
        a = 1 + (len(PROFILE) - 1) * segments
        triangles.append((a+i,center,a+j))
    return vertices, triangles


def dining_bowl(u, g, actors, table, folder):
    lo, hi = (box(table)[key] for key in ('min', 'max'))
    # A low piece in the middle third keeps all six place settings open.
    center = ((lo[0]+hi[0])*.5 + 4., (lo[1]+hi[1])*.5 - 13., hi[2])
    points, triangles = bowl_geometry()
    mesh = u.DynamicMesh()
    vertices = u.GeometryScript_List.convert_array_to_vector_list([u.Vector(*p) for p in points])
    u.GeometryScript_MeshEdits.add_vertices_to_mesh(mesh, vertices)
    tri_list = u.GeometryScript_List.convert_array_to_triangle_list([u.IntVector(*t) for t in triangles])
    _, ids = u.GeometryScript_MeshEdits.add_triangles_to_mesh(mesh, tri_list)
    require(len(u.GeometryScript_List.convert_index_list_to_array(ids)) == len(triangles), 'Incomplete ceramic shell')
    u.GeometryScript_UVs.set_num_uv_sets(mesh, 1)
    u.GeometryScript_UVs.set_mesh_u_vs_from_box_projection(mesh, 0, u.Transform(), u.GeometryScriptMeshSelection())
    u.GeometryScript_Normals.compute_split_normals(mesh, u.GeometryScriptSplitNormalsOptions(opening_angle_deg=55.),
                                                  u.GeometryScriptCalculateNormalsOptions())
    target = folder + '/SM_TurnedStoneware'
    require(not g.assets.does_asset_exist(target), 'Expected fresh bowl mesh')
    asset = g.assets.duplicate_asset('/Engine/BasicShapes/Cylinder', target)
    _, result = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(mesh, asset,
        u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True), u.GeometryScriptMeshWriteLOD(), False)
    require(result == u.GeometryScriptOutcomePins.SUCCESS and asset.get_num_triangles(0) == len(triangles),
            'Could not create tableware mesh')
    m = u.AssetToolsHelpers.get_asset_tools().create_asset('M_SageStoneware',folder,u.Material,u.MaterialFactoryNew())
    require(m, 'Could not create glaze')
    position = g.node(m, 'stoneware-centimetres', u.MaterialExpressionWorldPosition)
    ceramic = g.custom(m, 'glaze-over-clay', f"""
float3 p=P-float3({center[0]:.7f},{center[1]:.7f},{center[2]:.7f});
float r=length(p.xy);
float pooled=smoothstep(14.4,15.3,r);
float throwLine=.5+.5*sin(r*7.5+.19*sin(p.x*.67));
float foot=(1.-smoothstep(.43,.83,p.z));
return lerp(lerp(float3(.145,.215,.188),float3(.097,.159,.139),pooled)
            *lerp(.97,1.025,throwLine),float3(.245,.172,.113),foot);""", {'P': (position,'')}, 3)
    g.out(ceramic,'BASE_COLOR')
    roughness = g.custom(m,'satin-glazed-body',f'return lerp(.62,.245,smoothstep(.43,.88,P.z-({center[2]:.7f})));',
                         {'P':(position,'')},1)
    g.out(roughness,'ROUGHNESS')
    complete(g,m)
    asset.set_material(0,m)
    require(g.assets.save_loaded_asset(asset,False),'Cannot save tableware mesh')
    actor = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(*center),u.Rotator())
    actor.set_actor_label('VU_DiningTurnedStoneware')
    actor.set_editor_property('tags',[u.Name('BreziVisualUpgrade20261008')])
    actor.set_folder_path('Brezi/VisualUpgrade/InteriorRooms/Living')
    actor.set_actor_enable_collision(False)
    c = actor.get_component_by_class(u.StaticMeshComponent)
    c.set_mobility(u.ComponentMobility.STATIC)
    require(c.set_static_mesh(asset), 'Could not attach the ceramic bowl')
    c.set_material(0,m)
    c.set_collision_profile_name('NoCollision')
    c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    c.set_editor_property('can_ever_affect_navigation',False)
    c.set_editor_property('generate_overlap_events',False)
    return dict(actor=actor.get_path_name(), mesh=asset.get_path_name(), triangles=len(triangles), contactCm=center[2])


def apply(u, actors, output, namespace):
    directory = namespace + '/Living'
    labels = {a.get_actor_label(): a for a in actors.get_all_level_actors()}
    components = {key: labels[label].get_component_by_class(u.StaticMeshComponent) for key,label in TARGETS.items()}
    for role, component in components.items():
        require(component.is_visible() and component.get_editor_property('render_in_main_pass')
                and component.get_num_materials()==1, 'Occupied room surface is missing: ' + role)
    g = base.Writer(u, directory)
    masks = prints()
    bindings = []
    for role in ('hob','panel','rug'):
        component = components[role]
        src = component.get_material(0)
        bounds = box(component)
        if role == 'rug':
            m = make_rug(u,g,src,directory,bounds)
        else:
            m = make_printed_glass(u,g,src,directory,Path(output),role,masks[role],bounds)
        component.set_material(0,m)
        bindings.append(dict(actor=labels[TARGETS[role]].get_path_name(),component=component.get_path_name(),slot=0,
                             before=src.get_path_name(),after=m.get_path_name()))
    stoneware = dining_bowl(u,g,actors,components['table'],directory)
    return dict(kind='living-kitchen-dining', bindings=bindings, addedActors=[stoneware['actor']],
                stoneware=stoneware, printDimensions={key:[v.width,v.height] for key,v in masks.items()})


def verify(u, actors, report):
    live = {a.get_path_name():a for a in actors.get_all_level_actors()}
    for row in report['bindings']:
        c = live[row['actor']].get_component_by_class(u.StaticMeshComponent)
        require(c.get_material(0).get_path_name()==row['after'],'Room material lost after reload')
    proof = report['stoneware']
    bowl = live[proof['actor']].get_component_by_class(u.StaticMeshComponent)
    m = bowl.get_editor_property('static_mesh')
    require(m.get_path_name()==proof['mesh'] and m.get_num_triangles(0)==proof['triangles']
            and abs(box(bowl)['min'][2]-proof['contactCm']) < .025 and not bowl.get_editor_property('can_ever_affect_navigation')
            and bowl.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION, 'Dining bowl support changed after reload')
    return dict(materialSlots=len(report['bindings']), stonewareTriangles=proof['triangles'], footOnTable=True)
