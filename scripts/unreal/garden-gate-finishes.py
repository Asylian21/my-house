"""Photomatched moulded outdoor service cabinets, hardware and three small face markings."""
from importlib import util
from pathlib import Path
import hashlib


HERE = Path(__file__).resolve().parent
ATLAS = HERE/'garden-gate-finish-assets'/'PillarMarks.png'
ATLAS_DIGEST = 'ced466908ec7e27ae08e05f62d4e80ff126626d2a2d98b3c091b4db830b7640a'
NAMES = {'shell':'M_CabinetHousing','frame':'M_CabinetLip','trim':'M_BlackGasketAndLatch',
         'black':'M_GraphiteAccessCover','metal':'M_ZincFixings',
         'warning':'M_CautionPlate','label':'M_SupplyStockLabel','badge':'M_MouldedMark'}
# Calibrated diffuse reflectance (linear RGB), roughness, metallic, specular,
# and the strength of sparse patina carried across each assembled part.
SURFACES = {
    'shell': ((.613,.627,.600), .62, 0., .38, 1.),
    'frame': ((.549,.561,.535), .64, 0., .36, .86),
    'trim':  ((.012,.014,.015), .58, 0., .34, .19),
    'black': ((.044,.049,.053), .51, 0., .39, .26),
    'metal': ((.49,.50,.48), .43, .82, .50, .18),
}
MARKS = {'warning':((0.,0.),.51),'badge':((.5,0.),.63),'label':((0.,.5),.68)}

# Position is measured in centimetres from the shared assembly origin on grade.
SIGNAL = """
struct CabinetSurface {
    float cell(float3 i) {
        i = frac(i * float3(.1031,.11369,.13787));
        i += dot(i, i.yzx + 19.19);
        return frac((i.x+i.y)*i.z);
    }
    float noise(float3 p) {
        float3 i=floor(p), f=frac(p);
        f=f*f*(3.-2.*f);
        float4 a=float4(cell(i),cell(i+float3(1,0,0)),cell(i+float3(0,1,0)),cell(i+float3(1,1,0)));
        float4 b=float4(cell(i+float3(0,0,1)),cell(i+float3(1,0,1)),cell(i+float3(0,1,1)),cell(i+1.));
        float4 c=lerp(a,b,f.z);
        return lerp(lerp(c.x,c.y,f.x),lerp(c.z,c.w,f.x),f.y);
    }
};
CabinetSurface s;
float footprint=max(length(ddx(P)),length(ddy(P)));
float broad=s.noise(P*.091);
float runs=s.noise(P*float3(.50,.50,.019)+float3(7.1,2.8,11.));
float micro=(s.noise(P*7.4)-.5)*(1.-smoothstep(.055,.18,footprint));
float grit=(s.noise(P*1.8+float3(9.,3.,12.))-.5)*(1.-smoothstep(.15,.83,footprint));
float splash=1.-smoothstep(2.,29.,P.z + 5.*(broad-.5));
float dust=splash*smoothstep(.24,.76,runs)+.075*smoothstep(.63,.86,runs);
return float4(broad-.5,dust,micro,grit);
"""
COLOR = """
float slight=1.+Patina*(.017*Signal.x+.017*Signal.z+.013*Signal.w);
float dirt=clamp(Patina*Signal.y*.17,0.,.18);
return lerp(Reflectance*slight,float3(.225,.181,.127),dirt);
"""
ROUGHNESS = 'return clamp(Finish+.024*Signal.x+.036*Signal.z+.056*Signal.y,.36,.79);'
NORMAL = """
// Convert shallow local stipple relief to a world-space normal. Its slope fades
// out at distance so the cabinet does not glitter in the normal walking view.
float h=.007*Signal.z+.004*Signal.w;
float3 n=normalize(GeometricNormal), a=ddx(W), b=ddy(W);
float3 t=cross(b,n), v=cross(n,a);
float det=dot(a,t);
return normalize(abs(det)*n-sign(det)*(ddx(h)*t+ddy(h)*v)+n*1e-6);
"""


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def create_atlas(oriented_photo, target):
    """Rebuild the small graphic source from an upright/EXIF-oriented copy of IMG_8301."""
    from PIL import Image, ImageOps, ImageDraw, ImageFilter
    im=ImageOps.exif_transpose(Image.open(oriented_photo)).convert('RGB')
    require(im.width*4==im.height*3,'Expected upright 3:4 cabinet photo')
    out=Image.new('RGBA',(512,512),(75,74,68,0))
    scale=im.width/1200
    def cut(bounds, size):
        crop=im.crop(tuple(round(i*scale) for i in bounds))
        return crop.resize(size,Image.Resampling.LANCZOS)
    def clamp(v):
        return max(0.,min(1.,v))
    # Separate the actual photographed flash, printed yellow and dark backing
    # from the gray cabinet. No broad photographed lighting is baked onto it.
    warning=cut((296,404,365,471),(236,230))
    rgba=[]
    for r,g,b in warning.getdata():
        yellow=clamp((r-b-10.)/125.)
        alpha=max(clamp((183.-max(r,g,b))/66.),clamp((r-b-18.)/70.))
        dark=clamp((r+g+b-35.)/220.)
        base=(24.+20.*dark,26.+18.*dark,24.+15.*dark)
        warm=(246.,197.+.11*min(g,230),39.+.15*min(b,90))
        rgba.append(tuple(round(a+(v-a)*yellow) for a,v in zip(base,warm))+(round(255*alpha),))
    patch=Image.new('RGBA',warning.size)
    patch.putdata(rgba)
    out.paste(patch,(10,13))

    badge=cut((391,210,428,285),(111,225)).convert('L')
    # Isolate both sides of the real embossed ridge and the faint handwritten
    # lot mark against the cabinet itself. The tiny manufacturer's print is
    # softened at its photographic resolution.
    soft=badge.filter(ImageFilter.GaussianBlur(9))
    original=list(badge.getdata())
    background=list(soft.getdata())
    badge_rgba=[]
    for i,(value,average) in enumerate(zip(original,background)):
        x,y=i%badge.width,i//badge.width
        delta=value-average
        edge=clamp(min(x,badge.width-1-x,y,badge.height-1-y)/6.)
        ink=y>128
        alpha=clamp((abs(delta)-(5. if ink else 6.))/31.)*edge
        if ink:
            color=(99,103,99)
            if delta>=0: alpha=0.
        elif delta<0:
            color=(149,154,148)
        else:
            color=(224,227,219)
        badge_rgba.append(color+(round(255*alpha),))
    patch=Image.new('RGBA',badge.size)
    patch.putdata(badge_rgba)
    # A portrait UV quad displays this tile at the physical aspect of the mark.
    out.paste(patch.resize((208,236),Image.Resampling.LANCZOS),(280,10))

    # The small white stock label carries abstract reproduction of the visible
    # dark/light printing. These bars intentionally have no encoded characters.
    lab=Image.new('RGBA',(496,240),(224,225,215,0))
    dr=ImageDraw.Draw(lab)
    dr.rounded_rectangle((13,13,482,227),radius=11,fill=(214,214,200,255))
    dr.rounded_rectangle((16,16,478,223),radius=8,fill=(236,238,225,255))
    x=57
    for i,width in enumerate((4,12,5,3,9,4,11,6,4,15,4,8,5,12,5,3,7,9,4,8,4)):
        shade=(62,66,60) if i%4 else (99,103,91)
        dr.rectangle((x,51+i%3,x+width,158-(i%4)*2),fill=shade+(255,))
        x+=width+(4,7,3,5,8)[i%5]
    for x1,y1,x2,y2 in ((54,173,113,177),(151,173,208,177),(235,174,270,178),
                         (335,50,351,53),(335,61,365,64),(335,72,357,75)):
        dr.rectangle((x1,y1,x2,y2),fill=(138,144,128,255))
    # The physical quad is rectangular. Keep the subject's aspect once the
    # shader retargets the square atlas tile onto the tall or wide quad.
    out.paste(lab.resize((244,244),Image.Resampling.LANCZOS),(6,262))
    target=Path(target)
    target.parent.mkdir(parents=True,exist_ok=True)
    out.save(target,optimize=True)


def writer(u, namespace):
    spec=util.spec_from_file_location('front_gate_native_material_writer', HERE/'visual-upgrade-exterior.py')
    script=util.module_from_spec(spec)
    spec.loader.exec_module(script)
    return script.Writer(u,namespace)


def surface(u, g, m, key):
    reflectance,rough,metallic,specular,patina=SURFACES[key]
    m.set_editor_property('tangent_space_normal',False)
    local=g.node(m,'cabinet-local-centimetres',u.MaterialExpressionLocalPosition,
                 local_origin=u.LocalPositionOrigin.INSTANCE)
    sig=g.custom(m,'mould-texture-and-ground-contact',SIGNAL,{'P':(local,'')},4)
    base=g.custom(m,'powder-and-pigment',COLOR,{'Reflectance':(g.vector(m,'material-reflectance',reflectance),''),
                  'Signal':(sig,''),'Patina':(g.scalar(m,'surface-age',patina),'')},3)
    gloss=g.custom(m,'weathered-sheen',ROUGHNESS,{'Finish':(g.scalar(m,'body-roughness',rough),''),
                                      'Signal':(sig,'')},1)
    n=g.node(m,'geometric-normal',u.MaterialExpressionVertexNormalWS)
    w=g.node(m,'world-centimetres',u.MaterialExpressionWorldPosition)
    detail=g.custom(m,'moulded-microrelief',NORMAL,{'Signal':(sig,''),'W':(w,''),'GeometricNormal':(n,'')},3)
    for node,prop in ((base,'BASE_COLOR'),(gloss,'ROUGHNESS'),(detail,'NORMAL'),
                      (g.scalar(m,'metal-content',metallic),'METALLIC'),
                      (g.scalar(m,'surface-specular',specular),'SPECULAR')):
        g.out(node,prop)


def marking(u, g, m, key, atlas):
    (ox,oy),rough=MARKS[key]
    m.set_editor_property('blend_mode',u.BlendMode.BLEND_MASKED)
    m.set_editor_property('opacity_mask_clip_value',.27)
    uv=g.node(m,'panel-uv',u.MaterialExpressionTextureCoordinate)
    rect=g.custom(m,'atlas-rectangle',f'return saturate(UV)*.5 + float2({ox:.1f},{oy:.1f});',
                  {'UV':(uv,'')},2)
    sample=g.node(m,'photographed-face-mark',u.MaterialExpressionTextureSample,texture=atlas,
                  sampler_type=u.MaterialSamplerType.SAMPLERTYPE_COLOR)
    lib=u.MaterialEditingLibrary
    require(lib.connect_material_expressions(rect,'',sample,'UVs'),'Cannot bind the cabinet graphic UV')
    for chan,prop in (('RGB','BASE_COLOR'),('A','OPACITY_MASK')):
        require(lib.connect_material_property(sample,chan,getattr(u.MaterialProperty,'MP_'+prop)),
                'Cannot bind the cabinet graphic '+prop)
    g.out(g.scalar(m,'print-surface-roughness',rough),'ROUGHNESS')
    g.out(g.scalar(m,'ink-reflection',.35),'SPECULAR')


def create(u, namespace):
    assets=u.EditorAssetLibrary
    tools=u.AssetToolsHelpers.get_asset_tools()
    g=writer(u,namespace)
    parent=namespace.rstrip('/')+'/CabinetFinishes'
    require(hashlib.sha256(ATLAS.read_bytes()).hexdigest()==ATLAS_DIGEST,'Unexpected cabinet graphic atlas')
    path=parent+'/T_PillarMarks'
    require(not assets.does_asset_exist(path),'Cabinet finish namespace already in use')
    task=u.AssetImportTask()
    for k,v in dict(filename=str(ATLAS),destination_path=parent,destination_name='T_PillarMarks',
                    automated=True,replace_existing=False,save=False,factory=u.TextureFactory()).items():
        task.set_editor_property(k,v)
    tools.import_asset_tasks([task])
    atlas,=task.get_objects()
    atlas.set_editor_property('srgb',True)
    atlas.set_editor_property('compression_settings',u.TextureCompressionSettings.TC_DEFAULT)
    atlas.set_editor_property('do_scale_mips_for_alpha_coverage',True)
    atlas.set_editor_property('alpha_coverage_thresholds',u.Vector4(0.,0.,0.,.27))
    require(assets.save_loaded_asset(atlas,False),'Could not save the three small cabinet markings')
    result={}
    for key,name in NAMES.items():
        m=tools.create_asset(name,parent,u.Material,u.MaterialFactoryNew())
        require(m,'Could not create native cabinet material '+key)
        if key in MARKS:
            marking(u,g,m,key,atlas)
        else:
            surface(u,g,m,key)
        errors=list(u.MaterialEditingLibrary.recompile_material(m) or [])
        require(not errors and assets.save_loaded_asset(m,False),f'Could not save {name}: {errors}')
        result[key]=m
    return result


def verify(u, namespace):
    parent=namespace.rstrip('/')+'/CabinetFinishes'
    atlas=u.EditorAssetLibrary.load_asset(parent+'/T_PillarMarks')
    lib=u.MaterialEditingLibrary
    result={}
    require(atlas and atlas.get_editor_property('srgb') and atlas.get_editor_property('do_scale_mips_for_alpha_coverage'),
            'Lost signage texture after native reload')
    for key,name in NAMES.items():
        m=u.EditorAssetLibrary.load_asset(parent+'/'+name)
        require(m,'Missing saved cabinet finish '+key)
        def root(prop):
            return lib.get_material_property_input_node(m,getattr(u.MaterialProperty,'MP_'+prop))
        if key in MARKS:
            src=root('OPACITY_MASK')
            require(src==root('BASE_COLOR') and src.get_editor_property('texture')==atlas
                    and m.get_editor_property('blend_mode')==u.BlendMode.BLEND_MASKED
                    and abs(m.get_editor_property('opacity_mask_clip_value')-.27)<.001,
                    'Saved cabinet face graphic or cutout differs')
            uv,=[node for node in lib.get_inputs_for_material_expression(m,src) if node]
            expected=MARKS[key][0]
            require(f'float2({expected[0]:.1f},{expected[1]:.1f})' in uv.get_editor_property('code'),
                    'Wrong saved graphic tile '+key)
        else:
            require(m.get_editor_property('blend_mode')==u.BlendMode.BLEND_OPAQUE and
                    all(root(p) for p in ('BASE_COLOR','NORMAL','ROUGHNESS','SPECULAR','METALLIC')) and
                    abs(root('METALLIC').get_editor_property('r')-SURFACES[key][2])<.0001 and
                    abs(root('SPECULAR').get_editor_property('r')-SURFACES[key][3])<.0001,
                    'Incomplete PBR graph '+key)
        result[key]=m.get_path_name()
    return dict(materials=result,graphicAtlas=atlas.get_path_name(),graphicAtlasSha256=ATLAS_DIGEST,
                metricMaterialCoordinates=True)


if __name__=='__main__':
    import sys
    if len(sys.argv)==4 and sys.argv[1]=='--extract':
        create_atlas(sys.argv[2],sys.argv[3])
