"""Non-destructive C/B/B interior authoring for the Dom 2 editor commandlet.

The host owns the open map and save/reload. The material and mesh packages
created here are standalone. No runtime import, texture baking or Python.
"""
from collections import Counter
import hashlib
from importlib import util
import math
from pathlib import Path
from random import Random
import re
import struct
import zlib


def _load():
    spec = util.spec_from_file_location('dom_interior_geometry', Path(__file__).with_name('dom_interior_geometry.py'))
    module = util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


geo = _load()
require = geo.geo.require
materials = geo.sibling('visual-upgrade-exterior')
TAG = 'DomInterior2'
# One linear RGBA map per finish family. RG = micro slopes, B = pigment,
# A = surface roughness. Physical repeat length, slope strength, albedo
# modulation, roughness modulation, warm/cool reflectance tint.
FINISH = {
    'Pores': (28., .074, .148, .14, (1.025, .984, .937)),
    'Mineral': (43., .065, .134, .20, (1.025, 1.015, 1.0)),
    'Limewash': (54., .060, .067, .12, (1.013, 1., .974)),
    'Twill': (14., .145, .192, .13, (1.015, .995, .967)),
    'Ceramic': (22., .027, .031, .092, (1., 1., 1.)),
}
MAPS = {'Pores':'Oak', 'Twill':'Weave', 'Mineral':'Grain', 'Limewash':'Grain', 'Ceramic':'Grain'}


def png(path, size, rgba):
    def chunk(tag, data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I', zlib.crc32(tag+data))
    header = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    lines = b''.join(b'\0'+rgba[i:i+size*4] for i in range(0,len(rgba),size*4))
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(lines))+chunk(b'IEND',b''))


def palette(size):
    pigments = [bytes.fromhex(hex_rgb)+bytes([round(r*255)]) for hex_rgb,r in geo.PALETTE.values()]
    return b''.join(pigments[min(len(pigments)-1,(8*y//size)*8+8*x//size)]
                    for y in range(size) for x in range(size))


def field(rng, nx, ny, size):
    """Toroidal cubic interpolation for seam-free multi-scale physical variation."""
    lattice = [[rng.uniform(-1,1) for _ in range(nx)] for _ in range(ny)]
    def cell(i,n):
        s = i*n/size
        u = s-int(s)
        return int(s), (int(s)+1)%n, u*u*(3-2*u)
    cols = [cell(x,nx) for x in range(size)]
    for y in range(size):
        a,b,v = cell(y,ny)
        row = [(1-v)*f+v*g for f,g in zip(lattice[a],lattice[b])]
        for c,d,w in cols:
            yield row[c]+w*(row[d]-row[c])


def surface(kind,size):
    rng = Random('Dom2-interior-'+kind)
    woven,oak = kind=='Weave',kind=='Oak'
    heights, colour, rough = [], [], []
    scales = [(6,3), (37,7), (109,23)] if oak else [(5,5),(21,21),(76,76)]
    fields = [field(rng, *dims, size) for dims in scales]
    for i, (a,b,c) in enumerate(zip(*fields)):
        fleck = rng.uniform(-1.,1.)
        if woven:
            # 1.75 mm yarn pitch. The over-under crossing offsets every other yarn.
            u = math.tau*(i%size)*40/size+.23*a
            v = math.tau*(i//size)*40/size+.26*b
            relief = .5*(math.cos(u+v)+math.cos(u-v))+.22*(math.cos(u*2)+math.cos(v*2))
            heights.append(.63*relief+.24*c+.11*fleck)
            colour.append(.34*relief+.48*b+.26*a+.24*fleck)
        elif oak:
            pore = max(0., -c-.15)**1.4
            heights.append(.17*b-.82*pore+.06*fleck)
            colour.append(.28*a+.42*b-.93*pore+.13*fleck)
        else:
            inclusion = .42 if fleck>.965 else -.35 if fleck<-.966 else 0
            heights.append(.36*c+.19*fleck+.32*b+inclusion)
            colour.append(.38*a+.33*b+.28*c+.2*fleck+inclusion)
        rough.append(.28*a-.31*b+.37*c+.19*fleck)
    data = bytearray()
    for i,value in enumerate(heights):
        y, x = divmod(i,size)
        du = heights[y*size+(x-1)%size]-heights[y*size+(x+1)%size]
        dv = heights[(i-size)%len(heights)]-heights[(i+size)%len(heights)]
        data.extend(max(0,min(255,round(127.5+127.5*v))) for v in (du,dv,colour[i],rough[i]))
    return data


def make_maps(directory):
    directory.mkdir(exist_ok=True, parents=True)
    result = {}
    for kind in ('Palette','Grain','Oak','Weave'):
        size = 256
        path = directory/('T_DomInterior'+kind+'.png')
        png(path,size,palette(size) if kind=='Palette' else surface(kind,size))
        result[kind] = path
    return result


def texture(u, folder, path, color):
    task = u.AssetImportTask()
    for k,v in dict(filename=str(path),destination_path=folder+'/Textures',destination_name=path.stem,
                    automated=True,save=False,replace_existing=False,factory=u.TextureFactory()).items():
        task.set_editor_property(k,v)
    u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    tex, = task.get_objects()
    tex.set_editor_property('compression_settings', u.TextureCompressionSettings.TC_DEFAULT if color
                            else u.TextureCompressionSettings.TC_MASKS)
    tex.set_editor_property('srgb',color)
    tex.set_editor_property('address_x',u.TextureAddress.TA_WRAP)
    tex.set_editor_property('address_y',u.TextureAddress.TA_WRAP)
    require(u.EditorAssetLibrary.save_loaded_asset(tex,False),'Could not save Dom texture '+path.stem)
    return tex


def project(u, g, m, tex, local, n, period, grain=False):
    # Materials are projected in centimetres, with the original scan UVs retained.
    # A skewed plane avoids collapsed chart derivatives on vertical return faces.
    code = ('return float2(P.x+P.y+.07*P.z, P.z+.65*P.y-.16*P.x)/' if grain else
            'float3 a=abs(N); float2 uv=a.z>=max(a.x,a.y)?P.xy:(a.x>=a.y?P.yz:P.xz); return uv/')
    uv = g.custom(m,'centimetre-mapping',code+f'{period:.4f};',dict(P=(local,''), N=(n,'')),2)
    sample = g.node(m,'surface-slopes-variation-roughness',u.MaterialExpressionTextureSample,
                    texture=tex,sampler_type=u.MaterialSamplerType.SAMPLERTYPE_MASKS)
    require(g.lib.connect_material_expressions(uv,'',sample,'UVs'),'Cannot set finish map scale')
    return sample


def save_material(g, m):
    errors = list(g.lib.recompile_material(m) or [])
    require(not errors,'Dom finish compilation failed '+str(errors))
    require(g.assets.save_loaded_asset(m,False),'Cannot save Dom interior material '+m.get_name())
    return m


def create_object_finish(u,g,folder,textures):
    m = u.AssetToolsHelpers.get_asset_tools().create_asset('M_HandmadeObjects',folder,u.Material,u.MaterialFactoryNew())
    require(m, 'Could not create furnishing material')
    m.set_editor_property('tangent_space_normal',False)
    local = g.node(m,'local-space',u.MaterialExpressionLocalPosition)
    n = g.node(m,'surface-normal',u.MaterialExpressionVertexNormalWS)
    uv = g.node(m,'swatch-address',u.MaterialExpressionTextureCoordinate)
    base = g.node(m,'colour-and-finish',u.MaterialExpressionTextureSample,texture=textures['Palette'],
                  sampler_type=u.MaterialSamplerType.SAMPLERTYPE_COLOR)
    detail = project(u,g,m,textures['Grain'],local,n,18.)
    g.out(g.custom(m,'ceramic-stoneware-and-oil', '''
float amp=UV.y<.125?.24:(UV.y>.375 && UV.y<.625?.36:.145);
return saturate(Tint*(1.+amp*(D.b-.5)));''',
                   dict(UV=(uv,''),Tint=(base,'RGB'),D=(detail,'RGB')),3),'BASE_COLOR')
    g.out(g.custom(m,'finish-polish','return clamp(R+.095*(V-.5),.11,.97);',
                   dict(R=(base,'A'),V=(detail,'A')),1),'ROUGHNESS')
    g.out(g.custom(m,'metal-swatch-row','return step(.875,UV.y)*.93;',dict(UV=(uv,'')),1),'METALLIC')
    g.out(g.custom(m,'micro-relief','''
float3 t=normalize(cross(abs(N.z)>.94?float3(0,1,0):float3(0,0,1),N));
return normalize(N+(.028+.060*R)*((D.x-.5)*t+(D.y-.5)*cross(N,t)));''',
                   dict(N=(n,''),R=(base,'A'),D=(detail,'RGB')),3),'NORMAL')
    return save_material(g,m)


def family(label, name):
    ids = list(map(int,re.findall(r'DOM_(\d{5})',label)))
    if ids and not any(446<=i<=1650 for i in ids):
        return None
    if name.startswith(('M_oak_','M_bookmatch')) or name=='M_Oak':
        return 'Pores'
    if name.startswith(('M_honed_stone_', 'M_laminate')):
        return 'Mineral'
    if name.startswith(('M_ceramic_','M_WallPorcelain','M_FloorPorcelain')):
        return 'Ceramic'
    if name.startswith(('M_Woven_', 'M_cloth_', 'M_OffWhiteCottonPoplin', 'M_SculptedLinen', 'M_rug')):
        return 'Twill'
    if name.startswith(('M_quiet_mineral_plaster_2ab931','M_quiet_mineral_plaster_c65481')):
        return 'Limewash'
    return None


def reproject_oak(u,g,m,local,n,roles):
    """The original position hash changed the stain every frame on a sliding door."""
    uv = roles.get('BreziRealism:coherent-metric-uv')
    normal = roles.get('BreziRealism:coherent-scan-normal')
    if not uv or not isinstance(normal,u.MaterialExpressionCustom):
        return False
    if g.lib.get_material_property_input_node(m,u.MaterialProperty.MP_NORMAL) != normal:
        return False
    ln = g.node(m,'panel-space-normal',u.MaterialExpressionTransform,
                transform_source_type=u.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_WORLD,
                transform_type=u.MaterialVectorCoordTransform.TRANSFORM_LOCAL)
    require(g.lib.connect_material_expressions(n,'',ln,''),'Panel normal transform')
    for origin,target,pin in ((local,uv,'Position'), (ln,uv,'NormalWS'), (ln,normal,'NormalWS')):
        require(g.lib.connect_material_expressions(origin,'',target,pin),'Panel coordinates '+pin)
    code = str(uv.get_editor_property('code'))
    require('float2 uv=' in code and 'return uv+PhaseWeight' in code, 'Unexpected oak mapping')
    # One uninterrupted veneer across adjacent cabinet fronts. Keep the 183 cm scan.
    uv.set_editor_property('code',code.split('// ObjectPositionWS')[0]+'\nreturn uv;')
    ws = g.node(m,'restored-panel-normal',u.MaterialExpressionTransform,
                transform_source_type=u.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_LOCAL,
                transform_type=u.MaterialVectorCoordTransform.TRANSFORM_WORLD)
    require(g.lib.connect_material_expressions(normal,'',ws,''),'Panel world normal transform')
    g.out(ws,'NORMAL')
    return True


def woven(u,g,m,sample,roles):
    """Share one packed micro-map instead of nine separate triplanar textures.

    The three original colour scans, source colour correction, Cloth model,
    hand-tuned grazing sheen and the sewn-edge functions remain connected.
    """
    prefix = 'BreziPhotorealInterior:'
    replacements = {
        'fiber-normal': (('NX','NY','NZ'), '''
float3 n=normalize(LocalNormal);
float3 T=normalize(cross(abs(n.z)>.93?float3(0,1,0):float3(0,0,1),n));
float2 slope=(NX.xy-.5)*.51;
return normalize(n+Strength*(T*slope.x+cross(n,T)*slope.y));'''),
        'woven-roughness': (('Scan',),'return clamp(Base+(Scan.b-.5)*.19,.67,.969);'),
        'fiber-cavity': (('Scan',),'return saturate(.945+.11*(Scan.b-.5));'),
    }
    for role, (pins, code) in replacements.items():
        dest = roles[prefix+role]
        for pin in pins:
            require(g.lib.connect_material_expressions(sample,'RGB',dest,pin),'Missing upholstery input '+role)
        dest.set_editor_property('code',code)


def duplicate_finish(u,g,folder,old,kind,textures):
    path = folder+'/M_Dom2_'+old.get_name().removeprefix('M_')
    require(not g.assets.does_asset_exist(path), 'Use a fresh interior namespace '+path)
    m = g.assets.duplicate_asset(old.get_path_name().split('.')[0],path)
    require(m,'Cannot copy '+old.get_name())
    period,relief,contrast,rough,tint = FINISH[kind]
    local = g.node(m,'local-centimetres',u.MaterialExpressionLocalPosition)
    n = g.node(m,'surface-normal',u.MaterialExpressionVertexNormalWS)
    roles = {str(node.get_editor_property('desc')):node for node in g.lib.get_material_expressions(m)
             if isinstance(node,u.MaterialExpressionCustom)}
    sample = project(u,g,m,textures[MAPS[kind]],local,n,period,
                     grain=kind=='Pores' and old.get_name()!='M_Oak')
    is_cloth = m.get_editor_property('use_material_attributes')
    anchored = kind=='Pores' and reproject_oak(u,g,m,local,n,roles)
    if is_cloth:
        woven(u,g,m,sample,roles)
    else:
        def source(prop, fallback):
            if not g.lib.get_material_property_input_node(m,getattr(u.MaterialProperty,'MP_'+prop)):
                return fallback,''
            return g.input(m,prop)
        origin = g.input(m,'BASE_COLOR')
        inputs = dict(Src=origin,D=(sample,'RGB'))
        code = f'return saturate(Src*float3({tint[0]},{tint[1]},{tint[2]})*(1.+{contrast}*(D.b-.5)));'
        g.out(g.custom(m,'pigment-and-patina',code,inputs,3),'BASE_COLOR')
        old_rough = source('ROUGHNESS',g.scalar(m,'satin',.58))
        g.out(g.custom(m,'finish-roughness',f'return clamp(R+{rough}*(D-.5),.13,.97);',
                       {'R':old_rough,'D':(sample,'A')},1),'ROUGHNESS')
        tangent = m.get_editor_property('tangent_space_normal')
        normal = source('NORMAL',g.vector(m,'flat-normal',(0,0,1)) if tangent else n)
        code = 'float2 d=(D.xy-.5)*'+str(relief)+';'
        if tangent:
            code += 'return normalize(Src+float3(d,0));'
        else:
            code += '''
float3 t=normalize(cross(abs(N.z)>.94?float3(0,1,0):float3(0,0,1),N));
return normalize(Src+d.x*t+d.y*cross(N,t));'''
        g.out(g.custom(m,'sealed-surface-relief',code,dict(D=(sample,'RGB'),N=(n,''),Src=normal),3),'NORMAL')
    return save_material(g,m),bool(is_cloth),bool(anchored)


def finishes(u,g,folder,actors,textures):
    counts,materials_used,bindings = Counter(),{},[]
    for actor in actors:
        label = actor.get_actor_label()
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if not c.is_visible() or c.get_editor_property('hidden_in_game') or not c.get_editor_property('render_in_main_pass'):
                continue
            for index in range(c.get_num_materials()):
                source = c.get_material(index)
                if not source or not isinstance(source,u.Material):
                    continue
                kind = family(label,source.get_name())
                if not kind or source.get_editor_property('blend_mode')!=u.BlendMode.BLEND_OPAQUE:
                    continue
                key = source.get_path_name()
                if key not in materials_used:
                    materials_used[key] = duplicate_finish(u,g,folder,source,kind,textures)
                replacement,cloth,anchored = materials_used[key]
                c.modify(True)
                c.set_material(index,replacement)
                require(c.get_material(index)==replacement,'Could not bind '+label)
                bindings.append(dict(actor=actor.get_path_name(),slot=index,component=c.get_path_name(),
                                     before=key,after=replacement.get_path_name()))
                counts[kind]+=1
                if cloth:
                    counts['packedCloth']+=1
                if anchored:
                    counts['localOak']+=1
    require(all(counts[k] for k in FINISH), 'Incomplete interior surface coverage '+str(counts))
    return dict(finishes=dict(counts),uniqueFinishes=len(materials_used),bindings=bindings)


def run(unreal, namespace):
    u = unreal
    folder = namespace.rstrip('/')+'/Interior'
    require(folder=='/Game/Brezi/VisualUpgrade/Dom2/Interior','Unexpected Dom 2 content destination')
    output = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_saved_dir()))/'Dom2Interior'
    paths = make_maps(output)
    subsystem = u.get_editor_subsystem(u.EditorActorSubsystem)
    actors = list(subsystem.get_all_level_actors())
    seat, = [a for a in actors if a.get_actor_label()=='VU_Seating_DOM_01443']
    component = seat.get_component_by_class(u.StaticMeshComponent)
    sofa = geo.sibling('interior-review-upholstery')
    sofa.throw.assert_baked(u,component,'DOM_01443')
    top = sofa.SeatContact(sofa.throw.native_triangles(u,component.get_editor_property('static_mesh'))).top
    glb,stats = geo.create_glb(output,top)
    meshes = geo.geo.import_geometry(u,folder,glb,stats)
    textures = {k:texture(u,folder,p,k=='Palette') for k,p in paths.items()}
    graph = materials.Writer(u,folder)
    material = create_object_finish(u,graph,folder,textures)
    report = finishes(u,graph,folder,actors,textures)
    report['groups'] = stats
    report['triangles'] = sum(x['triangles'] for x in stats.values())
    report['addedActors'] = []
    report['stagedInputs'] = {p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in [glb,*paths.values()]}
    for key,mesh in meshes.items():
        mesh.set_material(0,material)
        mesh.set_editor_property('has_navigation_data',False)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save '+key)
        a = subsystem.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator())
        a.set_actor_label('Dom2 | Interior | '+key)
        a.set_folder_path('Brezi/Interior/Dom2')
        a.set_editor_property('tags',[TAG, TAG+'='+key])
        a.set_actor_enable_collision(False)
        c = a.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        require(c.set_static_mesh(mesh),'Cannot set '+key)
        c.set_material(0,material)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        c.set_editor_property('affect_distance_field_lighting',False)
        c.set_editor_property('visible_in_ray_tracing',False)
        c.set_editor_property('ld_max_draw_distance',1800.)
        require(c.get_num_materials()==1 and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,
                'Unexpected decorative component state '+key)
        report['addedActors'].append(a.get_path_name())
    return report
