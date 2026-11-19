"""Photographed, light-filtering linen for single-surface gathered window curtains."""
import hashlib
import json
from importlib import util
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
MANIFEST = HERE / 'photoreal-interior-inputs.json'
OWNER = Path(__file__).name
TEXTURE = 'T_CurtainLinen'
MATERIAL = 'M_GatheredLinen'
SIZE = 1024


def require(value, message):
    if not value:
        raise RuntimeError(message)
    return value


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def scan():
    data = json.loads(MANIFEST.read_bytes())['assets']['rough_linen']
    require(data['license'] == 'CC0-1.0' and len(data['physicalSizeCm']) == 2, 'Unexpected linen scan provenance')
    return data


def prepare(output):
    from PIL import Image, ImageOps

    data = scan()
    sampled = {}
    for name in ('albedo', 'ao', 'normal'):
        source = data['maps'][name]
        path = ROOT / source['path']
        require(digest(path) == source['sha256'], 'Changed linen scan input: ' + name)
        with Image.open(path) as img:
            sampled[name] = img.convert('RGB').resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    # A flat dye rescales the photographed yarns to the approved warm white.
    # Deep inter-yarn valleys transmit more light. Ao and diffuse registered
    # photos of the same swatch retain the spatially irregular weave.
    diffuse = ImageOps.autocontrast(sampled['albedo'].convert('L'), cutoff=1)
    cavities = ImageOps.autocontrast(sampled['ao'].getchannel('R'), cutoff=1)
    threads = Image.blend(diffuse, cavities, .64)
    # A long yarn has locally thick and thin runs. Integrating along warp
    # and weft picks out these measured runs in the photo. They stay visible
    # a little farther away than individual fibers when TSR selects a lower mip.
    def yarn_runs(size):
        integrated = threads.resize(size, Image.Resampling.BOX)
        integrated = ImageOps.autocontrast(integrated, cutoff=1)
        return integrated.resize(threads.size, Image.Resampling.BICUBIC)

    warp = yarn_runs((SIZE // 4, SIZE // 32))
    weft = yarn_runs((SIZE // 24, SIZE // 4))
    yarn = Image.blend(threads, Image.blend(warp, weft, .42), .52)
    normal = sampled['normal']
    packed = Image.merge('RGB', (normal.getchannel('R'), ImageOps.invert(normal.getchannel('G')), yarn))
    folder = output / 'assets/curtain-textile'
    folder.mkdir(parents=True, exist_ok=True)
    image = folder / 'linen.png'
    packed.save(image, optimize=True)
    receipt = dict(sha256=digest(image), recipeSha256=digest(Path(__file__)), manifestSha256=digest(MANIFEST),
                   scan=data['page'], license=data['license'], size=SIZE, dimensionsCm=data['physicalSizeCm'],
                   sources={name: data['maps'][name]['sha256'] for name in sampled})
    (folder / 'linen.json').write_text(json.dumps(receipt, indent=2) + '\n')
    return receipt


def import_texture(u, folder, output):
    image = output / 'assets/curtain-textile/linen.png'
    receipt = json.loads(image.with_suffix('.json').read_bytes())
    data = scan()
    require(digest(image) == receipt['sha256'] and digest(Path(__file__)) == receipt['recipeSha256']
            and digest(MANIFEST) == receipt['manifestSha256']
            and receipt['sources'] == {k: data['maps'][k]['sha256'] for k in ('albedo','ao','normal')},
            'Regenerate the registered curtain weave before import')
    task = u.AssetImportTask()
    for key, value in dict(filename=str(image), destination_path=folder, destination_name=TEXTURE,
                           automated=True, save=False, replace_existing=False, factory=u.TextureFactory()).items():
        task.set_editor_property(key, value)
    u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    imported = task.get_objects()
    require(len(imported) == 1 and isinstance(imported[0],u.Texture2D), 'Could not import packed curtain scan')
    texture = imported[0]
    texture.set_editor_property('compression_settings', u.TextureCompressionSettings.TC_MASKS)
    texture.set_editor_property('srgb', False)
    texture.set_editor_property('mip_gen_settings', u.TextureMipGenSettings.TMGS_FROM_TEXTURE_GROUP)
    texture.set_editor_property('never_stream', False)
    for key in ('address_x','address_y'):
        texture.set_editor_property(key, u.TextureAddress.TA_WRAP)
    u.EditorAssetLibrary.set_metadata_tag(texture, 'CurtainScanPackedSha256', receipt['sha256'])
    require(u.EditorAssetLibrary.save_loaded_asset(texture, False), 'Could not save curtain scan')
    return texture


def make(u, namespace, output):
    assets, tools = u.EditorAssetLibrary, u.AssetToolsHelpers.get_asset_tools()
    folder = namespace + '/CurtainFabric'
    assets.make_directory(folder)
    require(not assets.does_asset_exist(folder + '/' + MATERIAL), 'Expected fresh curtain assets')
    texture = import_texture(u, folder, output)
    mat = require(tools.create_asset(MATERIAL, folder, u.Material, u.MaterialFactoryNew()), 'Cannot create curtain fabric')
    mat.set_editor_property('blend_mode', u.BlendMode.BLEND_TRANSLUCENT)
    mat.set_editor_property('two_sided', True)
    mat.set_editor_property('shading_model', u.MaterialShadingModel.MSM_DEFAULT_LIT)
    mat.set_editor_property('translucency_lighting_mode', u.TranslucencyLightingMode.TLM_SURFACE)
    mat.set_editor_property('refraction_method', u.RefractionMode.RM_NONE)
    mat.set_editor_property('screen_space_reflections', False)

    spec = util.spec_from_file_location('curtain_writer', HERE / 'realism-materials.py')
    writer_module = util.module_from_spec(spec)
    spec.loader.exec_module(writer_module)
    writer = writer_module.Writer(u, {})
    width, height = scan()['physicalSizeCm']
    uv = writer.node(mat, 'cloth-uv-in-unfolded-metres', u.MaterialExpressionTextureCoordinate,
                     u_tiling=100 / width, v_tiling=100 / height)
    cloth = writer.node(mat, 'linen-normal-xy-yarn-density', u.MaterialExpressionTextureSample,
                        texture=texture, sampler_type=u.MaterialSamplerType.SAMPLERTYPE_MASKS)
    writer.connect(uv, '', cloth, 'UVs')
    hemming = writer.node(mat, 'sewn-hem-and-heading', u.MaterialExpressionVertexColor)
    normal = writer.node(mat, 'geometric-fabric-normal', u.MaterialExpressionVertexNormalWS)
    view = writer.node(mat, 'view-direction', u.MaterialExpressionCameraVectorWS)
    types = u.CustomMaterialOutputType
    color = writer.custom(mat, 'ivory-yarns', 'return float3(.760,.745,.687) * (.70 + .55 * Yarn);',
                          {'Yarn': (cloth, 'B')}, types.CMOT_FLOAT3)
    relief = writer.custom(mat, 'fine-fibre-relief',
                           'float2 n = (Fabric.rg * 2. - 1.) * .34; return float3(n,sqrt(saturate(1.-dot(n,n))));',
                           {'Fabric': (cloth, 'RGB')}, types.CMOT_FLOAT3)
    opacity = writer.custom(mat, 'light-through-warp-and-weft', """
float layers = lerp(1.,1.85,saturate(Hem));
float cosine = max(.34,abs(dot(GeometryNormal,Eye)));
float opticalDepth = (.42 + 1.50*Yarn) * layers;
return 1.-exp2(-opticalDepth/cosine);
""", {'Yarn': (cloth,'B'), 'GeometryNormal': (normal,''), 'Eye': (view,''), 'Hem': (hemming,'R')},
                            types.CMOT_FLOAT1)
    for node, channel in ((color,'BASE_COLOR'),(relief,'NORMAL'),(opacity,'OPACITY')):
        writer.out(node,'',channel)
    writer.out(writer.scalar(mat,'dry-yarn-roughness',.89),'','ROUGHNESS')
    writer.out(writer.scalar(mat,'dry-fibre-specular',.25),'','SPECULAR')
    u.MaterialEditingLibrary.recompile_material(mat)
    assets.set_metadata_tag(mat,'BreziGeneratedBy',OWNER)
    require(assets.save_loaded_asset(mat,False),'Could not save curtain material')
    verify_material(u, mat.get_path_name())
    return mat


def verify_material(u, path):
    assets, edit = u.EditorAssetLibrary, u.MaterialEditingLibrary
    mat = require(assets.load_asset(path), 'Missing curtain material')
    nodes = edit.get_material_expressions(mat)
    textures = [n for n in nodes if isinstance(n, u.MaterialExpressionTextureSample)]
    require(len(textures) == 1 and mat.get_editor_property('two_sided')
            and mat.get_editor_property('blend_mode') == u.BlendMode.BLEND_TRANSLUCENT
            and mat.get_editor_property('translucency_lighting_mode') == u.TranslucencyLightingMode.TLM_SURFACE
            and mat.get_editor_property('refraction_method') == u.RefractionMode.RM_NONE
            and not mat.get_editor_property('screen_space_reflections'), 'Curtain lighting budget changed')
    texture = textures[0].get_editor_property('texture')
    require(texture and texture.get_name() == TEXTURE and not texture.get_editor_property('srgb')
            and not texture.get_editor_property('never_stream') and
            texture.get_editor_property('mip_gen_settings') == u.TextureMipGenSettings.TMGS_FROM_TEXTURE_GROUP,
            'Incorrect cloth data sampling or streaming')
    for name in ('BASE_COLOR','NORMAL','OPACITY'):
        require(edit.get_material_property_input_node(mat,getattr(u.MaterialProperty,'MP_'+name)),
                'Disconnected curtain shader output: '+name)
    return dict(textureSamples=1, photoPatchCm=scan()['physicalSizeCm'], resolution=SIZE, refraction=False,
                twoSided=True, physicalThicknessFromSeams=True)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    print(json.dumps(prepare(parser.parse_args().output), indent=2))
