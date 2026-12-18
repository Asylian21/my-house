"""Lighting-independent PBR and motion for the C/B/B outdoor finishes.

All expression inputs derive from existing scanned surfaces or real-world cm.
The inexpensive signal changes smoothly with position and is shared by the
colour and specular lobes. No depth capture, extra translucency or scene ticks.
"""
import hashlib
from importlib import util
from pathlib import Path


def _module(name):
    spec = util.spec_from_file_location('brezi_dom2_'+name.replace('-', '_'),Path(__file__).with_name(name+'.py'))
    out = util.module_from_spec(spec)
    spec.loader.exec_module(out)
    return out


graph=_module('visual-upgrade-exterior')
lookup=_module('visual-upgrade-interior')
timber=_module('photoreal-exterior')
require=graph.require
OWNER='scripts/unreal/dom_exterior_materials.py'
TIMBER='BreziPhotorealExterior:'
BASE='/Game/Brezi/'
PHOTO=BASE+'VisualUpgrade/ExteriorPhoto/'
GARDEN=BASE+'VisualUpgrade/Garden'
PARCEL=GARDEN+'Wheel/Ground/M_PrivateMown_parcel.M_PrivateMown_parcel'
CHANNELS=('DomJets','DomRipple')


def classify(path):
    if not path or not path.startswith(BASE): return None
    address=path.split('.')[0]
    name=address.rsplit('/',1)[1]
    if address.startswith(PHOTO+'Envelope/'):
        return next((kind for kind in ('cladding','deck','plaster','roof') if name.startswith('M_'+kind+'_')),None)
    if address.startswith(PHOTO+'Pool/'):
        return {'M_water':'water','M_PoolCoping':'coping','M_floor_and_steps':'tile','M_walls':'tile'}.get(name)
    if address.startswith(PHOTO+'GardenGround/'):
        if name.startswith('M_access_'):return 'drive'
        if name.startswith(('M_street_','M_lane_','M_gravel_')):return 'road'
    if address.startswith(BASE+'VisualUpgrade/Solar/M_CoverGlassCells_'):return 'solar'
    if address.startswith(BASE+'VisualUpgrade/Exterior/M_powder_coated_'): return 'metal'
    if address.startswith(BASE+'Photoreal/Exterior/Materials/M_roof_'): return 'trim'
    if address.startswith(GARDEN):
        if name in ('M_MownGrass','M_CombedGateFescue'):return 'blade'
        if name.startswith('M_PrivateMown_'):return 'yard'
        if name=='M_ThujaCrown':return 'evergreen'
    if address.startswith(BASE+'Exterior20260926/Materials/'):
        if name=='M_context_village_wall':return 'wall'
        if name in ('M_context_village_roof','M_context_village_darkroof'):return 'shingles'
        if name in ('M_context_meadow','M_context_crop','M_context_distant_terrain'):return 'farmland'
        if name.startswith(('M_regional_green_leaf','M_regional_oak_leaf','M_ph_shrub_','M_garden_blade_','M_ph_tree_small_02_branches')):return 'leaf'
    if address.startswith(PHOTO+'Neighborhood/'):
        if name.startswith('M_stucco_'):return 'wall'
        if name in ('M_secondary_clay','M_secondary_slate','M_clay'):return 'shingles'
    if address==PHOTO+'Vineyard/M_TrellisLeaves':return 'leaf'
    return None


# RGB = base colour multiplier, W = change to roughness. Coverage of the small
# features is filtered in cm instead of sharpening a distant unresolvable grid.
PLASTER = """
float x=P.x+P.y;
float breakup=sin(.22*x+.4*sin(P.z*.31))+sin(x*.075-P.z*.09);
float cap=1.-smoothstep(.2,19.+2.8*breakup,max(P.z,0.));
float foot=1.-smoothstep(2.,4.7,P.z);
float drip=(.5+.5*sin(.051*x+sin(.39*x)))*smoothstep(250.,317.,P.z);
float tint=1.-.094*cap-.095*foot-.049*drip;
return float4(tint*float3(1.,.992-.012*cap,.981-.038*cap),-.043*cap+.03*drip);
"""
ROOF = """
bool wing=abs(N.x)>abs(N.y);
float q=wing?(P.y+1122.)/72.:(P.x+840.)/76.;
float pan=frac(q);
float fade=1.-smoothstep(.14,.43,fwidth(q));
float phase=frac(floor(q)*.78519+floor(q)*floor(q)*.9621)-.5;
float fall=saturate((P.z-312.5)/243.5);
float streak=sin(pan*18.85+phase*6.)*sin(pan*37.7+fall*2.)*fade;
float lip=1.-smoothstep(.0,.13,min(pan,1.-pan));
float bead=1.-smoothstep(.003,.030,fall);
float pigment=phase*fade+.27*streak;
float grey=.98+.11*pigment-.075*lip*fade-.072*bead;
return float4(grey,grey,grey+.012*pigment,.064*pigment+.03*bead);
"""
SOLAR = """
float2 grid=float2((P.x-590.4)/155.,(-439.-P.y)/110.);
float2 local=frac(grid)*float2(155.,110.);
float rim=1.-smoothstep(.3,4.,min(min(local.x,143.2-local.x),min(local.y,102.-local.y)));
float runoff=.5+.5*sin(.21*P.y+sin(.47*P.y)+.001*P.x);
float dust=rim*(.25+.75*runoff);
return float4(1.+.14*dust,1.+.105*dust,1.+.035*dust,.012+.038*dust);
"""
METAL = """
float m=sin(dot(P,float3(.48,.73,.11))+.3*sin(P.z*.9));
float foot=1.-smoothstep(-2.,14.,P.z);
float grey=.96-.06*foot;
return float4(grey,grey,grey+.011,.014*m+.025*foot);
"""
# Reuse the same metre-scale patches in the lawn scan and fine blades.
# The grass shader already computes a per-pixel soil mask. Feed that pigment
# directly rather than running two different sets of trigonometry per pixel.
SOIL = """
float zone=.55*sin(dot(P.xy,float2(.0091,.0129))+.63*sin(P.x*.027))
 +.32*sin(dot(P.xy,float2(-.031,.0207)))+.13*sin(P.y*.079+.028*P.x);
"""
TURF = SOIL+"""
float dry=smoothstep(.22,.96,zone);
float shade=smoothstep(.16,.88,-zone);
float3 grass=float3(1.05,1.,1.1)+float3(.28,.067,.054)*dry-float3(.18,.093,.076)*shade;
return float4(grass,.036*dry-.023*shade);
"""
BLADE_COLOUR = """
// Soil variation is a low-frequency tint. Blade age, tufts, root shadows,
// leaf veins and the sparse dry tips remain in the original photographic mask.
float dry=saturate(zone*1.35-.31);
float shade=saturate(-zone*1.39-.23);
return foliage*(float3(1.05,1.,1.1)+float3(.28,.067,.054)*dry-float3(.18,.093,.076)*shade);
"""
LEAF = """
float wave=frac(dot(P,float3(.008276,.004934,.00382))+.25);
float d=1.-4.*abs(wave-.5);
float height=saturate((P.z+6.5)/186.);
float crown=.87+.17*height+.07*d;
return float4(crown+.055*d,crown,crown-.053*d,.021*d);
"""
FARMLAND = """
float grade=.5+.5*cos(dot(P.xy,float2(.0016,-.00126))+.8*sin(P.y*.004));
float cover=.5+.5*cos(dot(P.xy,float2(.013,.025))+.37*sin(P.x*.019));
return float4(.86+.17*grade+.05*cover,.91+.093*grade+.06*cover,.96+.076*cover,.015*grade);
"""
WALL = """
float stain=(.65+.35*sin(.087*(P.x+P.y)))*(1.-smoothstep(-5.,69.,P.z));
float age=.42+.41*sin(.0067*(P.x-P.y))+.16*sin(.084*(P.x+P.y)+.019*P.z);
return float4(.98-.095*age-.13*stain,.99-.104*age-.14*stain,1.-.11*age-.18*stain,-.034*stain);
"""
SHINGLES = """
float2 uv=P.xy/float2(26.,33.);
float shade=frac(dot(floor(uv),float2(.713,.68)))-.5;
float fade=1.-smoothstep(.13,.5,max(fwidth(uv.x),fwidth(uv.y)));
float chip=1.-smoothstep(.009,.048,min(frac(uv.x),frac(uv.y)));
float v=.99+fade*(.17*shade-.14*chip);
return float4(v,v-.016*shade*fade,v-.028*shade*fade,.051*shade*fade);
"""
ROAD = """
float variation=.5+.5*sin(.012*P.x+.032*P.y+sin(P.x*.073)*.21);
float hair=.49*sin(.029*P.x+.11*P.y)+.51*sin(.23*P.x+.041*P.y);
float grey=.94+.091*variation+.034*hair;
return float4(grey,grey,grey+.008,.075*(variation-.44)+.023*hair);
"""
DRIVE = """
bool side=P.x>1260.;
float2 q=side?P.yx:P.xy;
float width=side?50.:(P.x<0.?60.:50.);
float2 uv=(q-(side?float2(-25.,1284.):float2((q.x<0.?-871.:621.5),780.)))/float2(width,60.);
float2 pix=max(fwidth(uv),float2(.0001,.0001));
float2 joint=abs(frac(uv+.5)-.5);
float2 coverage=1.-smoothstep(.001,pix+.005,joint);
float fade=1.-smoothstep(.15,.55,max(pix.x,pix.y));
float phase=frac(dot(floor(uv),float2(.717,.437)))-.5;
float recess=max(coverage.x,coverage.y)*min(1.,.008/max(pix.x,pix.y))*fade;
float grey=1.-.45*recess+.12*phase*fade;
return float4(grey+.024,grey,grey-.027,.042*phase*fade+.049*recess);
"""
# d is signed distance from water to rim. Coherent but nonuniform wetness is
# strongest at the immediate spill edge. The glaze itself retains its scan.
RIM = """
float2 q=abs(P.xy-float2(-46.,-395.))-float2(300.,135.);
float d=max(q.x,q.y);
float wet=1.-smoothstep(.4,6.+2.5*sin((P.x+P.y)*.4)+1.2*sin(P.y*.87),d);
float streak=.5+.5*sin(.153*P.x+.0601*P.y);
float grey=.952-.117*wet+.035*streak;
return float4(grey,grey+.021,grey+.032,-.19*wet+.021*streak);
"""
TILE = """
float depth=saturate((-P.z-1.2)/140.);
float2 delta=abs(P.xy-float2(-46.,-395.))-float2(300.,135.);
float foot=smoothstep(.86,1.,depth)*(1.-smoothstep(.02,5.,abs(max(delta.x,delta.y))));
float lip=1.-smoothstep(.2,2.,abs(P.z+1.2));
return float4(float3(1.-.13*depth,1.-.025*depth,1.+.036*depth)*(1.-.14*foot-.092*lip),-.02);
"""
WOOD=timber.BASIS+"""
float board=Q.y/PitchCm;
float fade=1.-smoothstep(.09,.45,fwidth(board));
float phase=frac(floor(board)*.618034)-.5;
float seam=abs(frac(board+.5)-.5)*PitchCm;
float mill=1.-smoothstep(.02,.24,seam);
float fiber=.5+.5*sin(Q.y*1.72+.29*sin(Q.x*.026)+phase);
float shade=fade*(.162*phase-.31*mill+.028*(fiber-.5));
float grey=1.+shade;
float2 d=abs(Position.xy-float2(-46.,-395.))-float2(330.,165.);
float wet=(1.-smoothstep(0.,13.,abs(max(d.x,d.y))))*Deck*(.6+.4*fiber);
float foot=(1.-smoothstep(0.,19.,Position.z))*(1.-Deck);
float satin=.08*phase*fade+.075*mill*fade-.12*wet-.026*foot;
return float4(float3(grey+.026,grey,grey-.028)*(1.-.08*wet-.073*foot),satin);
"""
# A small eased edge normal is resolved before the joint falls below a pixel.
BOARD_NORMAL=timber.BASIS+"""
float phase=Q.y/PitchCm;
float j=(frac(phase+.5)-.5)*PitchCm;
float slope=.155*sign(j)*(1.-smoothstep(.035,.255,abs(j)));
float fade=1.-smoothstep(.02,.13,fwidth(phase));
return normalize(Src-B*fade*slope*sign(dot(N,Src)));
"""
BREEZE = """
float g=sin(dot(P.xy,float2(.027,.015))-Clock*2.15);
float h=sin(dot(P.xy,float2(-.012,.037))-Clock*1.43+.36*g);
float a=saturate((P.z+6.5)*InvHeight);
float gust=(.68*g+.32*h)*a*a*Strength;
return Existing+float3(gust,.47*gust,-.055*abs(gust));
"""
# World XY in centimetres. The actor updates the origin and pulse envelope via
# a single MID. Jet positions are registered to the two installed return nozzles.
SURFACE = """
float2 q=P.xy-Ripple.xy;
float dist=max(.1,length(q));
float reach=54.+clamp(Ripple.a,0.,4.)*64.;
float pulse=saturate(Ripple.z)*(1.-smoothstep(6.,reach,dist));
float resolve=1.-smoothstep(2.2,9.,fwidth(dist));
float slope=.116*pulse*resolve*sin(.31*dist-Clock*6.1);
float2 perturb=q*rcp(dist)*slope;
float u=max(0.,P.x+346.);
float v=abs(P.y+395.)-52.;
float drive=exp2(-.017*u-.0019*v*v)*saturate(Jets);
float mask=1.-smoothstep(1.6,6.,max(fwidth(P.x),fwidth(P.y)));
perturb+=mask*drive*float2(.076*sin(.43*u-Clock*5.7+.3*sin(v*.65)),
                            .042*sin(.21*u+v*.45-Clock*3.4));
return normalize(Src+float3(perturb,0.));
"""
SIGNAL={'plaster':PLASTER,'roof':ROOF,'solar':SOLAR,'metal':METAL,'trim':METAL,
        'yard':TURF,'evergreen':LEAF,'leaf':LEAF,'farmland':FARMLAND,
        'wall':WALL,'shingles':SHINGLES,'road':ROAD,'drive':DRIVE,'coping':RIM,'tile':TILE}


def _base(writer, material, prop, default):
    u=writer.u
    if not writer.lib.get_material_property_input_node(material,getattr(u.MaterialProperty,'MP_'+prop)):
        return writer.scalar(material, 'fallback-'+prop, default), ''
    return writer.input(material,prop)


def breeze(writer, material, p, height, strength):
    u=writer.u
    clock=writer.node(material,'gust-seconds',u.MaterialExpressionTime)
    wpo=writer.lib.get_material_property_input_node(material,u.MaterialProperty.MP_WORLD_POSITION_OFFSET)
    initial=writer.input(material,'WORLD_POSITION_OFFSET') if wpo else (writer.vector(material,'at-rest',(0.,0.,0.)),'')
    wind=writer.custom(material,'stem-tip-motion',BREEZE,dict(
        Existing=initial, P=(p,''), Clock=(clock,''),
        InvHeight=(writer.scalar(material,'reciprocal-blade-height',1./height),''),
        Strength=(writer.scalar(material,'motion-in-cm',strength),'')),3)
    writer.out(wind,'WORLD_POSITION_OFFSET')


def ripples(writer,m,p):
    u=writer.u
    require(m.get_editor_property('shading_model')==u.MaterialShadingModel.MSM_SINGLE_LAYER_WATER and
            not m.get_editor_property('tangent_space_normal'),'Unexpected pool shading model')
    jets=writer.node(m,'water-circulation',u.MaterialExpressionScalarParameter,
                     parameter_name=CHANNELS[0],default_value=0.)
    ripple=writer.node(m,'swimmer-radial-wave',u.MaterialExpressionVectorParameter,
                       parameter_name=CHANNELS[1],default_value=u.LinearColor(0.,0.,0.,0.))
    clock=writer.node(m,'surface-seconds',u.MaterialExpressionTime)
    normal=writer.custom(m,'interactive-wave-slope',SURFACE,dict(
        P=(p,''),Clock=(clock,''),Jets=(jets,''),Ripple=(ripple,'RGBA'),Src=writer.input(m,'NORMAL')),3)
    writer.out(normal,'NORMAL')


def blade_shader(role,code):
    """Keep dynamic wind on the sparse verge only, not the dense instanced lawn.

    All HISM positions, static height variation, footprint and wheel displacement
    still come from the installed material. Tighten expensive regions whose
    support is known in centimetres (wear and pressure both have finite extent).
    """
    if role=='007:fresh-rye-and-fescue':
        start=code.index('float soilPatch=')
        end=code.index('float vigor=',start)
        require(code.count('return foliage;')==1,'Unexpected leaf composition')
        return (code[:start]+SOIL+'float soilPatch=.5+.49*zone;\n'+code[end:]).replace(
            'return foliage;',BLADE_COLOUR)
    if role=='006:foot-traffic-wear':
        # -15 < d < 202 implies -433 < local.y < -216. The curved path,
        # footprints and scuff cover only -137 < local.x < 30. The enclosing
        # world rectangle includes clearance after the measured garden yaw.
        check,body=code.split('\n',1)
        require('float2(560.,560.)' in check and 'smoothstep(163.,202.,d)' in body,
                'Unexpected greenhouse footprint bounds')
        return ('[branch] if(any(abs(P.xy-float2(-1300.,-656.))>float2(96.,125.))) return 0.;\n'
                +body)
    require(role=='001:wheel-blade-pressure' and '78.00000000' in code and
            'if(d<=0. || d>=672.)' in code,'Unexpected wheel tracks')
    # Axis wobble <= 8.1 cm; tire and shoulder <= 21.39 cm. Outside this
    # corridor there is no wheel bend or polish, even at the widest point.
    return code.replace('if(d<=0. || d>=672.)',
                        '[branch] if(d<=0. || d>=672. || abs(abs(P.x+1086.5)-78.)>31.)')


def static_blades(u,m,before):
    roles=['006:foot-traffic-wear','007:fresh-rye-and-fescue']
    if before.endswith('.M_CombedGateFescue'):
        roles.append('001:wheel-blade-pressure')
    for role in roles:
        node=lookup.role_node(u,m,'BreziVisualUpgradeExterior:'+role,'MaterialExpressionCustom')
        node.set_editor_property('code',blade_shader(role,str(node.get_editor_property('code'))))


def tint(writer,m,p,kind):
    u=writer.u
    if kind=='plaster':
        for name,value in [('finish-contrast',.161),('normal-strength',.31),('roughness-amplitude',.32)]:
            lookup.role_node(u,m,'BreziRealism:'+name,'MaterialExpressionConstant').set_editor_property('r',value)
    if kind in ('deck','cladding'):
        keys={'Position':'position','NormalWS':'vertex-normal','Grain':'vector-1','AnchorCm':'vector-2','PitchCm':'scalar-3'}
        inputs={name:(lookup.role_node(u,m,TIMBER+role),'') for name,role in keys.items()}
        s=writer.custom(m,'sawn-joint-weather',WOOD,{**inputs,'Deck':(writer.scalar(m,'horizontal',float(kind=='deck')),'')},4)
        require(not m.get_editor_property('tangent_space_normal'),'Expected world-space grain')
        n=writer.custom(m,'eased-joint-normal',BOARD_NORMAL,{**inputs,'Src':writer.input(m,'NORMAL')},3)
        writer.out(n,'NORMAL')
    else:
        pins={'P':(p,'')}
        if kind=='roof':
            pins['N']=(writer.node(m,'sheet-face',u.MaterialExpressionVertexNormalWS),'')
        s=writer.custom(m,kind+'-patina',SIGNAL[kind],pins,4)
    color=writer.custom(m,kind+'-colour','return saturate(Original.rgb*Tint.rgb);',
                         {'Original':writer.input(m,'BASE_COLOR'),'Tint':(s,'')},3)
    writer.out(color,'BASE_COLOR')
    rough=writer.custom(m,kind+'-roughness','return clamp(Original.r+Tint.a,.04,.98);',
                         {'Original':_base(writer,m,'ROUGHNESS',.5),'Tint':(s,'')},1)
    writer.out(rough,'ROUGHNESS')


def persist(u,m,kind):
    errors=list(u.MaterialEditingLibrary.recompile_material(m))
    require(not errors,'Outdoor material errors in '+m.get_path_name()+': '+str(errors))
    u.EditorAssetLibrary.set_metadata_tag(m,'BreziGeneratedBy',OWNER)
    u.EditorAssetLibrary.set_metadata_tag(m,'DomExteriorFinish',kind)
    require(u.EditorAssetLibrary.save_loaded_asset(m,False),'Could not save '+m.get_path_name())
    return m


def share_parcel_samplers(u,m):
    # Metal SM5 has 16 sampler slots. The parcel also includes the road verge
    # function. Reuse its existing shared world sampler for the three repeating
    # scans, retaining all nine phase samples, UV derivatives and texture mips.
    # Permission masks and aerial imagery in the verge have separate addressing.
    nodes=[]
    for role in ('albedo','normal','roughness'):
        for i in range(3):
            desc=f'BreziPhotorealLawn:{role}-phase-{i}'
            node=lookup.role_node(u,m,desc,'MaterialExpressionTextureSample')
            texture=node.get_editor_property('texture')
            require(texture and all(texture.get_editor_property(axis)==u.TextureAddress.TA_WRAP
                                    for axis in ('address_x','address_y')) and
                    node.get_editor_property('mip_value_mode')==u.TextureMipValueMode.TMVM_DERIVATIVE,
                    'Expected repeating derivative lawn scan '+desc)
            nodes.append(node)
    shared=u.SamplerSourceMode.SSM_WRAP_WORLD_GROUP_SETTINGS
    for node in nodes:
        node.set_editor_property('sampler_source',shared)
        require(node.get_editor_property('sampler_source')==shared,'Parcel sampler override failed')


def recoat(u,namespace,source,kind):
    writer=graph.Writer(u,namespace)
    before=source.get_path_name()
    suffix=hashlib.sha256(before.encode()).hexdigest()[:10]
    path=namespace+'/Exterior/Surface/M_'+kind+'_'+suffix
    require(not writer.assets.does_asset_exist(path),'Use fresh surface namespace '+path)
    m=writer.assets.duplicate_asset(before,path)
    require(m and isinstance(m,u.Material),'Missing owned outdoor material '+before)
    if kind=='yard' and before==PARCEL:
        share_parcel_samplers(u,m)
    if kind=='blade':
        static_blades(u,m,before)
    else:
        p=writer.node(m,'native-centimetres',u.MaterialExpressionWorldPosition)
        if kind=='water':ripples(writer,m,p)
        else:tint(writer,m,p,kind)
    return persist(u,m,kind)


# Coloured powder paint is a dielectric. Hardware, track and contact surfaces
# have the high reflectance and low diffuse energy of brushed stainless steel.
FINISHES={
    'Graphite':((.041,.051,.056),.345,0.),
    'Steel':((.56,.59,.60),.286,1.),
    'Zinc':((.27,.291,.302),.402,.91),
    'Concrete':((.312,.295,.259),.825,0.),
    'Fascia':((.225,.148,.096),.57,0.),
    'Grass':((.073,.129,.026),.815,0.),
    'Leaf':((.056,.127,.028),.685,0.),
    'Petal':((.788,.752,.656),.61,0.),
    'Pollen':((.73,.34,.026),.745,0.)
}
FINISH_CODE="""
float low=.5+.5*sin(.22*(P.x+P.y)+.7*cos(.14*P.z));
float3 phase=P*float3(28.,36.,25.);
float fade=1.-smoothstep(.82,3.8,max(fwidth(phase.x),max(fwidth(phase.y),fwidth(phase.z))));
float grain=sin(phase.x+phase.y+phase.z+.78*sin(phase.y))*fade;
float gloss=.034*grain+.037*(low-.5);
return float4(Palette*(.97+.06*low+.045*grain),clamp(Satin+gloss,.06,.96));
"""


def fresh(u,namespace,finish):
    writer=graph.Writer(u,namespace)
    base,rough,metal=FINISHES[finish]
    m=u.AssetToolsHelpers.get_asset_tools().create_asset('M_'+finish,namespace+'/Exterior/Details',
                                                         u.Material,u.MaterialFactoryNew())
    require(m,'Cannot create Dom finish '+finish)
    p=writer.node(m,'detail-cm',u.MaterialExpressionWorldPosition)
    if finish in ('Grass','Leaf','Petal','Pollen'):
        m.set_editor_property('two_sided',True)
        color=writer.custom(m,'under-canopy',"""
float h=saturate((P.z+6.5)/5.7);
float t=.52+.61*h+.105*sin(dot(P.xy,float2(.51,.68)));
return float4(Palette*t,Satin);
""",{'Palette':(writer.vector(m,'reflectance',base),''),'Satin':(writer.scalar(m,'cuticle',rough),''),'P':(p,'')},4)
        breeze(writer,m,p,6.1,.38)
    else:
        code=FINISH_CODE
        if finish=='Fascia':
            code=code.replace('float low=.5+.5*sin(.22*(P.x+P.y)+.7*cos(.14*P.z));',
                              'float low=.5+.5*sin(9.*P.z+1.5*sin(.37*P.z+.044*(P.x+P.y)));')
        color=writer.custom(m,'mill-finish',code,{'P':(p,''),'Palette':(writer.vector(m,'reflectance',base),''),
                                              'Satin':(writer.scalar(m,'satin',rough),'')},4)
    writer.out(writer.custom(m,'tint','return Finish.rgb;',{'Finish':(color,'')},3),'BASE_COLOR')
    writer.out(writer.custom(m,'sheen','return Finish.a;',{'Finish':(color,'')},1),'ROUGHNESS')
    writer.out(writer.scalar(m,'conductivity',metal),'METALLIC')
    return persist(u,m,finish)
