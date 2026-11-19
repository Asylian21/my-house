"""Metric oak planks and porcelain courses, shared across the fixed C/B/B interior.

Prepare inputs with: uv run --with numpy --with pillow scripts/unreal/interior-review-surfaces.py OUTPUT
The editor then calls apply and verify in the isolated map.
"""
from collections import Counter
import hashlib
from importlib import util
import json
from pathlib import Path
import random


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SPECS = {
    'Oak': dict(semantic='real-interior-vinyl-oak', count=21, period=(640, 320), pixels=(4096, 2048),
                unit=(160, 20), color=(204, 177, 140), rough=.58, width=.10, depth=.028),
    'WallPorcelain': dict(semantic='real-interior-wall-tile', count=33, period=(240, 240), pixels=(2048, 2048),
                         unit=(60, 30), color=(224, 225, 220), rough=.32, width=.20, depth=.065),
    'FloorPorcelain': dict(semantic='real-interior-tile', count=9, period=(240, 240), pixels=(2048, 2048),
                          unit=(60, 60), color=(193, 192, 187), rough=.40, width=.23, depth=.075),
}
BASIS = """float3 n=normalize(N), a=abs(n), t,v;
if(a.z>=a.x && a.z>=a.y){ t=float3(1,0,0); v=float3(0,sign(n.z),0); }
else if(a.x>=a.y){ t=float3(0,sign(n.x),0); v=float3(0,0,1); }
else { t=float3(-sign(n.y),0,0); v=float3(0,0,1); }
"""
# Opposite wall faces still meet the same (centimetre-anchored) grout courses.
NORMAL = BASIS + 'return normalize(t*D.x+v*D.y+n*D.z)*Face;'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def source_maps(wood):
    if wood:
        source = json.loads((HERE/'archviz-material-inputs.json').read_bytes())['assets']['oak_veneer_01']
        keys = ('albedo', 'normal', 'roughness')
    else:
        source = json.loads((HERE/'pool-coping/inputs.json').read_bytes())
        keys = ('Diffuse', 'nor_gl', 'Rough')
    result = [source['maps'][key] for key in keys]
    for item in result:
        require(digest(ROOT/item['path']) == item['sha256'], 'Surface source mismatch: ' + item['path'])
    return result


def bake(kind, directory):
    import numpy as np
    from PIL import Image

    spec = SPECS[kind]
    wood = kind == 'Oak'
    sources = source_maps(wood)
    width, height = spec['pixels']
    period_x, period_y = spec['period']
    unit_x, unit_y = spec['unit']
    texel = period_x / width
    require(abs(texel - period_y/height) < 1.e-6, 'Surface map must have square physical texels')
    nx, ny = int(unit_x / texel), int(unit_y / texel)
    # Downsample each source once to the final world-space pixel density. This
    # averages fine pores before a crop, rather than undersampling a 4K image.
    side = round((183.0 if wood else 50.0) / texel)
    def load_image(index, mode):
        with Image.open(ROOT/sources[index]['path']) as image:
            return np.asarray(image.convert(mode).resize((side, side), Image.Resampling.LANCZOS), dtype=np.float32)
    rgb, nmap, rmap = load_image(0, 'RGB'), load_image(1, 'RGB'), load_image(2, 'L') / 255.
    mean_color = rgb.mean(axis=(0, 1), dtype=np.float64).astype(np.float32)
    mean_rough = rmap.mean()
    color = np.empty((height, width, 4), dtype=np.uint8)
    normal = np.empty((height, width, 3), dtype=np.uint8)
    xx, yy = np.meshgrid(np.arange(nx), np.arange(ny))
    dx = np.minimum(xx+.5, nx-.5-xx) * texel
    dy = np.minimum(yy+.5, ny-.5-yy) * texel
    edge = np.minimum(dx, dy)
    half_width = spec['width']*.5
    # Pixel-integrated edge coverage; roughness rises inside recessed joints.
    seam = np.clip((half_width + texel*.5 - edge) / texel, 0, 1)
    shoulder = max(texel, spec['width']*.68)
    bevel = np.clip((edge-half_width+texel*.25)/shoulder, 0, 1)
    h = spec['depth'] * (bevel*bevel*(3.-2.*bevel)-1.)
    slope_y, slope_x = np.gradient(h, texel)
    # The periodically adjacent pieces provide the opposite slope at the joint.
    rng = random.Random(217431)
    # Start each row at a board offset; 64 independent scan patches repeat over 20.48 m².
    shifts = (0, 61, 112, 32, 96, 148, 75, 18, 106, 48, 136, 82, 10, 68, 124, 40)
    source_slope = .17 if wood else .09
    for row in range(height//ny):
        shift = round(shifts[row] / texel) if wood else 0
        ys = slice(row*ny, (row+1)*ny)
        for col in range(width//nx):
            ax, ay = rng.randrange(side), rng.randrange(side)
            flip = rng.choice((-1, 1))
            # Veneer grain in the source runs down the photograph. Its normals
            # are GL: X points right, Y up. The output frame follows +U/+V.
            if wood:
                sx, sy = (ax+flip*yy)%side, (ay+flip*xx)%side
            else:
                sx, sy = (ax+flip*xx)%side, (ay+flip*yy)%side
            photo = rgb[sy, sx]
            if wood:
                tone = (photo - mean_color)*.67
            else:
                mineral = np.sum((photo-mean_color)*[.2126,.7152,.0722], axis=2, dtype=np.float32)
                tone = .22*mineral[..., None]
            body = spec['color'] + tone + rng.uniform(-4,4)*(1 if wood else .58)
            grout = np.array(spec['color'])*(0.69 if wood else .80)
            albedo = body + (grout-body)*seam[...,None]
            rough = spec['rough'] + (rmap[sy,sx]-mean_rough)*(.17 if wood else .25)
            rough += (.75-rough)*seam
            dn = nmap[sy,sx]/127.5-1.
            normal_x = (-dn[:,:,1] if wood else dn[:,:,0])*flip
            normal_y = (dn[:,:,0] if wood else -dn[:,:,1])*flip
            tx, ty = normal_x*source_slope - slope_x, normal_y*source_slope - slope_y
            inv = 1./np.sqrt(1.+tx*tx+ty*ty)
            packed_normal = np.stack([tx*inv,ty*inv,inv],axis=2)*127.5+127.5
            xs = (np.arange(nx) + col*nx + shift) % width
            color[ys, xs, :3] = np.clip(np.rint(albedo),0,255)
            color[ys, xs, 3] = np.rint(np.clip(rough,0,1)*255.)
            normal[ys, xs] = np.clip(np.rint(packed_normal),0,255)
    files = {}
    for role, data in [('ColorRoughness',color),('Normal',normal)]:
        name = kind+role+'.png'
        Image.fromarray(data).save(directory/name, compress_level=2)
        files[name] = digest(directory/name)
    return dict(files=files, sources=[s['sha256'] for s in sources], periodCm=spec['period'],
                unitCm=spec['unit'], finish=spec['semantic'], jointWidthMm=spec['width']*10)


def prepare(output):
    directory = Path(output).resolve()/'assets'/'interior-finishes'
    directory.mkdir(parents=True, exist_ok=True)
    result = {kind:bake(kind,directory) for kind in SPECS}
    (directory/'textures.json').write_text(json.dumps(result, indent=2)+'\n')


def textures(u, directory, prefix, kind, manifest):
    result = []
    for role in ('ColorRoughness','Normal'):
        name = kind+role
        source = directory/(name+'.png')
        require(digest(source)==manifest[kind]['files'][source.name], 'Prepared finish texture changed: '+name)
        task = u.AssetImportTask()
        for prop, value in dict(filename=str(source), destination_path=prefix+'/Textures', destination_name='T_'+name,
                                automated=True, save=False, replace_existing=False, factory=u.TextureFactory()).items():
            task.set_editor_property(prop,value)
        u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        texture, = task.get_objects()
        is_color = role=='ColorRoughness'
        texture.set_editor_property('compression_settings',u.TextureCompressionSettings.TC_DEFAULT if is_color else u.TextureCompressionSettings.TC_NORMALMAP)
        texture.set_editor_property('srgb',is_color)
        texture.set_editor_property('flip_green_channel',False)
        texture.set_editor_property('address_x',u.TextureAddress.TA_WRAP)
        texture.set_editor_property('address_y',u.TextureAddress.TA_WRAP)
        require(u.EditorAssetLibrary.save_loaded_asset(texture,False), 'Saving interior finish texture failed')
        result.append(texture)
    return result


def finish(u, directory, prefix, kind, manifest, old):
    spec = util.spec_from_file_location('brezi_surface_writer', HERE/'realism-materials.py')
    helper = util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    writer = helper.Writer(u,{})
    assets, lib = u.EditorAssetLibrary, u.MaterialEditingLibrary
    material = assets.duplicate_asset(old.get_path_name(), prefix+'/M_'+kind)
    require(material is not None, 'Cannot create architectural finish '+kind)
    # Keep inherited blend and two-sided flags, drop the detached legacy graph.
    lib.delete_all_material_expressions(material)
    material.set_editor_property('tangent_space_normal',False)
    position = writer.node(material,'finish-position',u.MaterialExpressionWorldPosition)
    geometry = writer.node(material,'finish-vertex-normal',u.MaterialExpressionVertexNormalWS)
    coords = {'P':(position,''),'N':(geometry,'')}
    px,py = SPECS[kind]['period']
    uv = writer.custom(material, 'continuous-room-surface',
                       BASIS+f'return float2(dot(P,t)/{px}.0,dot(P,v)/{py}.0);',coords,u.CustomMaterialOutputType.CMOT_FLOAT2)
    color, detail = textures(u,directory,prefix,kind,manifest)
    sample = writer.node(material,'color-roughness',u.MaterialExpressionTextureSample,
                         texture=color,sampler_type=u.MaterialSamplerType.SAMPLERTYPE_COLOR)
    nmap = writer.node(material,'pore-and-joint-normal',u.MaterialExpressionTextureSample,
                       texture=detail,sampler_type=u.MaterialSamplerType.SAMPLERTYPE_NORMAL)
    writer.connect(uv,'',sample,'UVs')
    writer.connect(uv,'',nmap,'UVs')
    writer.out(sample,'RGB','BASE_COLOR')
    writer.out(sample,'A','ROUGHNESS')
    side = writer.node(material,'finish-face-sign',u.MaterialExpressionTwoSidedSign)
    out = writer.custom(material,'physical-joint-and-relief-normal',NORMAL,
                        {'N':(geometry,''),'D':(nmap,'RGB'),'Face':(side,'')},u.CustomMaterialOutputType.CMOT_FLOAT3)
    writer.out(out,'','NORMAL')
    writer.out(writer.scalar(material,'dielectric-finish',.44),'','SPECULAR')
    errors = list(lib.recompile_material(material) or [])
    require(not errors,'Failed surface shader: '+str(errors))
    require(assets.save_loaded_asset(material,False),'Saving architectural finish failed')
    return material


def apply(u, actors, output, namespace):
    output = Path(output)
    scene = json.loads((output/'geometry/scene.json').read_bytes())
    by_name = {spec['semantic']:k for k,spec in SPECS.items()}
    ids = {r['id']:by_name[r['materialNames'][0]] for r in scene['objects']
           if len(r['materialNames'])==1 and r['materialNames'][0] in by_name and r['enabled']}
    selected = []
    seen = set()
    for actor in actors.get_all_level_actors():
        matches = [str(tag) for tag in actor.tags if str(tag) in ids]
        if not matches:
            continue
        identity, = matches
        component = actor.get_component_by_class(u.StaticMeshComponent)
        if not component or not component.is_visible() or not component.get_editor_property('render_in_main_pass'):
            continue
        mesh = component.get_editor_property('static_mesh')
        # Coplanar repairs replace a subset of the original cladding with
        # clipped visible meshes. The preserved source meshes still own collision.
        require(mesh and mesh.get_name() in (identity, 'SM_Clipped_'+identity)
                and component.get_num_materials()==1 and identity not in seen,
                'Ambiguous structural finish '+identity)
        seen.add(identity)
        selected.append((actor,component,component.get_material(0),ids[identity]))
    counts = Counter(row[3] for row in selected)
    require(seen == set(ids) and counts=={k:s['count'] for k,s in SPECS.items()},
            'Surface coverage differs: '+str(counts))
    directory = output/'assets/interior-finishes'
    manifest = json.loads((directory/'textures.json').read_bytes())
    materials, bindings = {}, []
    for actor,component,old,kind in selected:
        if kind not in materials:
            materials[kind] = (old.get_path_name(), finish(u,directory,namespace+'/Surfaces',kind,manifest,old))
        source, material = materials[kind]
        require(source==old.get_path_name(), 'Unexpected additional base finish in '+kind)
        actor.modify()
        component.modify()
        component.set_material(0,material)
        bindings.append(dict(actor=actor.get_path_name(), component=component.get_path_name(),slot=0,
                             before=source,after=material.get_path_name()))
    return dict(bindings=bindings, finishCounts=dict(counts), textures=manifest, renderedTextureReadsPerPixel=2,
                materials={k:m.get_path_name() for k,(_,m) in materials.items()})


def verify(u, actors, report):
    lib = u.MaterialEditingLibrary
    for kind,path in report['materials'].items():
        material = u.EditorAssetLibrary.load_asset(path)
        sample = lib.get_material_property_input_node(material,u.MaterialProperty.MP_BASE_COLOR)
        roughness = lib.get_material_property_input_node(material,u.MaterialProperty.MP_ROUGHNESS)
        normal = lib.get_material_property_input_node(material,u.MaterialProperty.MP_NORMAL)
        channel = lib.get_material_property_input_node_output_name(material,u.MaterialProperty.MP_ROUGHNESS)
        if isinstance(channel, tuple):
            channel = channel[-1]
        require(sample and roughness==sample and str(channel)=='A'
                and normal and str(normal.get_editor_property('code'))==NORMAL, 'Architectural finish outputs differ: '+kind)
        # A duplicate may retain editor-only orphan expression UObjects after
        # reload. Traverse the compiled roots; only reachable samples execute.
        pending = [n for prop in ('BASE_COLOR','NORMAL','ROUGHNESS','SPECULAR','METALLIC',
                                   'AMBIENT_OCCLUSION','EMISSIVE_COLOR','WORLD_POSITION_OFFSET',
                                   'OPACITY','OPACITY_MASK')
                   if (n := lib.get_material_property_input_node(material,getattr(u.MaterialProperty,'MP_'+prop)))]
        seen = set()
        reads = []
        while pending:
            expression = pending.pop()
            path_name = expression.get_path_name()
            if path_name in seen:
                continue
            seen.add(path_name)
            if isinstance(expression,u.MaterialExpressionTextureSample):
                texture = expression.get_editor_property('texture')
                reads.append(texture.get_name() if texture else None)
            pending.extend(n for n in lib.get_inputs_for_material_expression(material,expression) if n)
        require(sorted(reads)==sorted(['T_'+kind+'ColorRoughness','T_'+kind+'Normal']),
                'Unexpected connected image samples on '+kind+': '+str(reads))
    return {'finishCounts':report['finishCounts'], 'checkedMaterialCount':len(report['materials'])}


if __name__=='__main__':
    import sys
    prepare(sys.argv[1])
