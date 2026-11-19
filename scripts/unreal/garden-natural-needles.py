"""Remove the white scanning bed from Thuja fringes and shade the 87 planted crowns."""
from array import array
import hashlib
from importlib import util
import json
from pathlib import Path
import subprocess


HERE = Path(__file__).resolve().parent
REGISTERED = HERE / 'garden-greenhouse-hedge-assets'
HEDGE = '/Game/Brezi/VisualUpgrade/GardenHarvest/Hedge'
ORIGINAL = HEDGE + '/M_EvergreenSprays'
SIDES = {'west': 'BreziWestEvergreenHedge', 'field': 'BreziFieldArborvitae'}
ATLAS_NAME = 'T_ThujaSpraysWithoutScanMatte'

GROWTH = """
float height = saturate(P.z / 205.);
float envelope = max(13., 52. * (1. - .69 * pow(height, 1.65)));
float shell = smoothstep(.34, 1.03, length(P.xy) / envelope);
return float4(shell, height, saturate(Pigment), saturate(Flush));
"""
PIGMENT = """
if (UV.y >= .75) return Source * float3(.85,.86,.83);
float shell = Age.x, height = Age.y, stock = Age.z, flush = Age.w;
float tip = smoothstep(.65, .99, 1. - frac(UV.y * 4.));
float liveTip = tip * lerp(.11, .90, shell) * lerp(.22, .85, flush);
float3 stockTint = lerp(float3(.51,.73,.74), float3(.86,.98,.62), stock);
float3 tipTint = lerp(stockTint, float3(1.15,1.11,.67), liveTip);
float selfShade = lerp(.61,1.,shell) * lerp(.88,1.,height);
return saturate(Source * tipTint * selfShade);
"""
TRANSMISSION = """
float tip = smoothstep(.69, .99, 1. - frac(UV.y * 4.));
return UV.y < .75 ? Source * float3(.21,.20,.13) * lerp(.64,1.,tip) : float3(0.,0.,0.);
"""
CROWN_NORMAL = """
// A gently upward clump normal stays continuous around a twig's two faces.
return normalize(float3(P.xy, 16. + 14. * saturate(P.z / 205.)));
"""
NEEDLE_NORMAL = """
float3 axis = normalize(Crown);
float3 leaf = normalize(Scan);
if (UV.y >= .75) return leaf * Facing;
leaf *= dot(leaf,axis) < 0. ? -1. : 1.;
return normalize(lerp(axis,leaf,.31));
"""
ROUGHNESS = """
return UV.y >= .75 ? Source : clamp(.74 + .56 * (Source - .63),.60,.88);
"""
OCCLUSION = """
return UV.y >= .75 ? 1. : lerp(.66,1.,Growth.x);
"""


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def smoothstep(left, right, value):
    t = min(1., max(0., (value-left)/(right-left)))
    return t*t*(3.-2.*t)


def extend_pigment(tile):
    # The scanner's matte is near white even under partially covered edge
    # pixels. Propagate real interior pigment per spray in its own UV tile.
    # A queue indexes contiguous pixel storage; the silhouette stays intact.
    pixels = list(tile.getdata())
    width, height = tile.size
    nearest = array('i', [-1]) * len(pixels)
    frontier = array('i')
    for i, (r, g, b, a) in enumerate(pixels):
        if a >= 248 and g-b >= 15 and min(r, g, b) < 144:
            frontier.append(i)
            nearest[i] = i
    require(frontier, 'Photographic spray has no measured pigmented interior')
    k = 0
    while k < len(frontier):
        i = frontier[k]
        k += 1
        adjacent = []
        if i % width: adjacent.append(i-1)
        if i % width != width-1: adjacent.append(i+1)
        if i >= width: adjacent.append(i-width)
        if i < width*(height-1): adjacent.append(i+width)
        for j in adjacent:
            if nearest[j] == -1:
                nearest[j] = nearest[i]
                frontier.append(j)
    for i, (r, g, b, a) in enumerate(pixels):
        if i == nearest[i]:
            continue
        low = min(r, g, b)
        white_matte = smoothstep(150,211,low) * (1.-smoothstep(12,47,max(r,g,b)-low))
        keep = smoothstep(203,249,a) * (1.-white_matte)
        source = pixels[nearest[i]]
        pixels[i] = tuple(round(source[c] + keep*(v-source[c])) for c,v in enumerate((r,g,b))) + (a,)
    tile.putdata(pixels)
    return tile


def prepare_atlas(output):
    from PIL import Image
    assets = Path(output) / 'assets' / 'thuja'
    assets.mkdir(parents=True, exist_ok=True)
    info = json.loads((REGISTERED/'source.json').read_text())
    source = REGISTERED/'T_ConiferColor.png'
    require(digest(source.read_bytes()) == info['files'][source.name], 'Registered Thuja scan changed')
    with Image.open(source) as src:
        original = src.convert('RGBA')
    derived = original.copy()
    w, h = original.width//2, original.height//4
    for tile in range(6):
        x, y = (tile%2)*w, (tile//2)*h
        derived.paste(extend_pigment(original.crop((x,y,x+w,y+h))), (x,y))
    alpha = original.getchannel('A').tobytes()
    require(derived.getchannel('A').tobytes() == alpha and
            original.crop((0,3*h,2*w,4*h)).tobytes() == derived.crop((0,3*h,2*w,4*h)).tobytes(),
            'Needle coverage or calibrated bark changed')
    filename = assets/(ATLAS_NAME+'.png')
    derived.save(filename)
    # Measure the problematic partially covered photo fringe and keep its
    # median before/after in the reproducible source receipt.
    def median_fringe(image):
        hist = [[0]*256 for _ in range(3)]
        total = 0
        for r,g,b,a in image.crop((0,0,2*w,3*h)).getdata():
            if 65 <= a <= 100:
                for counts, v in zip(hist, (r,g,b)): counts[v] += 1
                total += 1
        def middle(counts):
            count = 0
            for i,n in enumerate(counts):
                count += n
                if count*2 >= total: return i
        return [middle(channel) for channel in hist]
    result = dict(sourceSha256=digest(source.read_bytes()), derivedSha256=digest(filename.read_bytes()),
                  alphaSha256=digest(alpha), size=list(original.size), originalFringeMedianSRGB=median_fringe(original),
                  correctedFringeMedianSRGB=median_fringe(derived), barkTexelsUnchanged=True)
    (assets/'source.json').write_text(json.dumps(result,indent=2)+'\n')
    return result


def role(u, m, name):
    matches = [n for n in u.MaterialEditingLibrary.get_material_expressions(m)
               if str(n.get_editor_property('desc')).endswith(':'+name)]
    require(len(matches) == 1, 'Missing or ambiguous Thuja material node ' + name)
    return matches[0]


def graph_writer(u, namespace):
    spec = util.spec_from_file_location('natural_needle_writer', HERE/'visual-upgrade-exterior.py')
    module = util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.Writer(u, namespace)


def material(u, namespace, output):
    assets, lib = u.EditorAssetLibrary, u.MaterialEditingLibrary
    graph = graph_writer(u, namespace)
    parent = namespace.rstrip('/')+'/Hedge'
    target = parent+'/M_ThujaCrown'
    source = assets.load_asset(ORIGINAL)
    require(source and not assets.does_asset_exist(target) and not assets.does_asset_exist(parent+'/'+ATLAS_NAME),
            'Expected fresh native hedge material and atlas destination')
    # This is a derived color scan. The signed original photos, normal, roughness,
    # and opacity mask wiring are retained in the donor package.
    subprocess.run(['/usr/bin/python3', str(Path(__file__)), '--atlas', str(output)], check=True)
    directory = Path(output)/'assets'/'thuja'
    receipt = json.loads((directory/'source.json').read_text())
    task = u.AssetImportTask()
    for k,v in dict(filename=str(directory/(ATLAS_NAME+'.png')), destination_path=parent,
                    destination_name=ATLAS_NAME, automated=True, replace_existing=False, save=False,
                    factory=u.TextureFactory()).items():
        task.set_editor_property(k,v)
    u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    texture, = task.get_objects()
    before = role(u, source, 'Color').get_editor_property('texture')
    for key in ('compression_settings','srgb','do_scale_mips_for_alpha_coverage','alpha_coverage_thresholds',
                'filter','lod_group','mip_gen_settings','address_x','address_y'):
        texture.set_editor_property(key, before.get_editor_property(key))
    require(assets.save_loaded_asset(texture, False), 'Cannot save decontaminated scanned Thuja texture')
    m = assets.duplicate_asset(source.get_path_name(),target)
    require(m, 'Cannot duplicate the native arborvitae material')
    m.set_editor_property('tangent_space_normal',False)
    color = role(u,m,'new-growth-and-seasoned-needles')
    sub = role(u,m,'needle-transmission')
    old_random = role(u,m,'individual-growth')
    uv = role(u,m,'spray-position')
    role(u,m,'Color').set_editor_property('texture',texture)
    color.set_editor_property('code',PIGMENT)
    sub.set_editor_property('code',TRANSMISSION)
    role(u,m,'needle-wax').set_editor_property('r',.14)
    local = graph.node(m,'thuja-instance-position',u.MaterialExpressionLocalPosition,
                       local_origin=u.LocalPositionOrigin.INSTANCE)
    pigment, flush = [graph.node(m,key,u.MaterialExpressionPerInstanceCustomData,
                                data_index=index, const_default_value=.5)
                      for index,key in enumerate(('plant-pigment','plant-flush'))]
    growth = graph.custom(m,'crown-light-and-growth',GROWTH,
                          {'P':(local,''), 'Pigment':(pigment,''), 'Flush':(flush,'')},4)
    def interpolate(origin, name):
        dest = graph.node(m,name,u.MaterialExpressionVertexInterpolator)
        require(lib.connect_material_expressions(origin,'',dest,'VS'),'Cannot interpolate '+name)
        return dest
    per_pixel = interpolate(growth,'leaf-growth')
    require(lib.connect_material_expressions(per_pixel,'',color,'Age'), 'Cannot grade the photographed needles')
    lib.delete_material_expression(m,old_random)
    radial = graph.custom(m,'crown-directions',CROWN_NORMAL, {'P':(local,'')},3)
    src, dst = u.MaterialVectorCoordTransformSource, u.MaterialVectorCoordTransform
    def world(value,channel,origin,name):
        node=graph.node(m,name,u.MaterialExpressionTransform,transform_source_type=origin,
                        transform_type=dst.TRANSFORM_WORLD)
        require(lib.connect_material_expressions(value,channel,node,''),'Cannot transform '+name)
        return node
    axis = interpolate(world(radial,'',src.TRANSFORMSOURCE_INSTANCE,'world-crown-directions'),'world-crown-axis')
    scan = world(role(u,m,'Normal'),'RGB',src.TRANSFORMSOURCE_TANGENT,'scanned-spray-normal')
    face = graph.node(m,'front-or-back',u.MaterialExpressionTwoSidedSign)
    normal = graph.custom(m,'clumped-spray-normal',NEEDLE_NORMAL,
                          {'Crown':(axis,''),'Scan':(scan,''),'Facing':(face,''),'UV':(uv,'')},3)
    rough = graph.custom(m,'dry-needle-wax',ROUGHNESS,{'Source':(role(u,m,'Roughness'),'R'),'UV':(uv,'')},1)
    ao = graph.custom(m,'shaded-crown-interior',OCCLUSION,{'Growth':(per_pixel,''),'UV':(uv,'')},1)
    for node, prop in [(normal,'NORMAL'),(rough,'ROUGHNESS'),(ao,'AMBIENT_OCCLUSION')]:
        graph.out(node,prop)
    errors = list(lib.recompile_material(m) or [])
    require(not errors and assets.save_loaded_asset(m, False), f'Could not compile Thuja material: {errors}')
    return m, receipt


def planted(u, actors):
    result = {}
    counts = {}
    for side,tag in SIDES.items():
        groups = [a for a in actors.get_all_level_actors() if a.actor_has_tag(tag)]
        require(len(groups)==3, 'Unexpected arborvitae actor count on '+side)
        for a in groups:
            c = a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
            require(c and c.get_num_materials()==1, 'Unexpected evergreen component '+a.get_path_name())
            result[a.get_path_name()] = (a,c,side)
        counts[side] = sum(c.get_instance_count() for _,c,s in result.values() if s==side)
    require(counts=={'west':34,'field':53},'The installed 87 arborvitae do not match both boundaries')
    return result


def stocks(c):
    require(c.get_editor_property('num_custom_data_floats')==2,'Missing per-tree growth channels')
    rows = list(c.get_editor_property('per_instance_sm_custom_data'))
    require(len(rows)==2*c.get_instance_count() and all(0<=x<=1 for x in rows),'Invalid native Thuja growth data')
    return [[round(p,6),round(f,6)] for p,f in zip(rows[::2],rows[1::2])]


def apply(u, actors, output, namespace):
    groups = planted(u,actors)
    source = u.EditorAssetLibrary.load_asset(ORIGINAL)
    for _,c,_ in groups.values():
        require(c.get_material(0)==source, 'Unexpected native Thuja material donor')
        stocks(c)
    m, scan = material(u,namespace,output)
    bindings, per_tree = [], {}
    for path,(a,c,side) in sorted(groups.items()):
        a.modify()
        c.modify()
        c.set_material(0,m)
        require(c.get_material(0)==m, 'Cannot bind the living arborvitae material')
        per_tree[path] = stocks(c)
        bindings.append(dict(actor=path,component=c.get_path_name(),slot=0,side=side,
                             before=source.get_path_name(),after=m.get_path_name()))
    info=json.loads((REGISTERED/'source.json').read_text())
    credit={k:info[k] for k in ('title','creator','source','license','licenseUrl','attribution')}
    credit['modifications']=('Removed white scan-matte contamination at twig fringes using the nearest true interior '
        'pigment within each original photographic spray. Retained photographed alpha coverage. '
        'Graded mature growth and young tips per plant, with crown shading and filtered spray normals.')
    return dict(bindings=bindings,addedActors=[],scan=scan,perTreeGrowth=per_tree,
                material=m.get_path_name(),gardenAssetCredit=credit)


def verify(u, actors, report):
    lib = u.MaterialEditingLibrary
    groups = planted(u,actors)
    require(len(report['bindings'])==6 and
            set(groups)=={b['actor'] for b in report['bindings']}==set(report['perTreeGrowth']),
            'Arborvitae finish coverage changed')
    all_stocks=[]
    for b in report['bindings']:
        _,c,side=groups[b['actor']]
        m=c.get_material(0)
        values=stocks(c)
        require(side==b['side'] and c.get_path_name()==b['component'] and m.get_path_name()==b['after']==report['material']
                and values==report['perTreeGrowth'][b['actor']], 'Saved Thuja finish or growth data changed')
        all_stocks.extend(values)
    require(len(set(map(tuple,all_stocks)))>=70 and all(max(t)-min(t)>.38 for t in zip(*all_stocks)),
            'Insufficient measured planting variation on the 87 trees')
    source=u.EditorAssetLibrary.load_asset(ORIGINAL)
    for prop,name in [('NORMAL','clumped-spray-normal'),('ROUGHNESS','dry-needle-wax'),('OPACITY_MASK','Color'),
                      ('AMBIENT_OCCLUSION','shaded-crown-interior'),('BASE_COLOR','new-growth-and-seasoned-needles'),
                      ('SUBSURFACE_COLOR','needle-transmission'),('SPECULAR','needle-wax')]:
        require(lib.get_material_property_input_node(m,getattr(u.MaterialProperty,'MP_'+prop))==role(u,m,name),
                'Detached saved Thuja '+prop)
    def texture(material, name):
        return role(u,material,name).get_editor_property('texture')
    corrected=texture(m,'Color')
    require(str(lib.get_material_property_input_node_output_name(m,u.MaterialProperty.MP_OPACITY_MASK))=='A'
            and corrected.get_name()==ATLAS_NAME and corrected.get_editor_property('do_scale_mips_for_alpha_coverage')
            and abs(m.get_editor_property('opacity_mask_clip_value')-.29)<.0001
            and m.get_editor_property('shading_model')==source.get_editor_property('shading_model')
            and m.get_editor_property('two_sided') and not m.get_editor_property('tangent_space_normal'),
            'Photographed Thuja coverage or shading model lost')
    for name in ('Roughness','Normal'):
        require(texture(m,name)==texture(source,name),'Registered Thuja scan changed: '+name)
    for i,name in enumerate(('plant-pigment','plant-flush')):
        require(role(u,m,name).get_editor_property('data_index')==i,'Wrong per-instance Thuja channel')
    return dict(verifiedBindings=6,verifiedPlants=len(all_stocks),distinctGrowthPairs=len(set(map(tuple,all_stocks))),
                pigmentRange=[min(v[0] for v in all_stocks),max(v[0] for v in all_stocks)],
                flushRange=[min(v[1] for v in all_stocks),max(v[1] for v in all_stocks)],
                scan=report['scan'],normalAndRoughnessSourceVerified=True)


if __name__=='__main__':
    import sys
    if len(sys.argv)==3 and sys.argv[1]=='--atlas':
        prepare_atlas(sys.argv[2])
