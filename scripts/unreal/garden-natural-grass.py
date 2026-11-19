"""Mown grass for the existing 40 parcel groups and a low sward around the glasshouse.

The source photographs are the same CC0 blade samples registered in the installed
house. The cuticle, fold, arc, tip and low creeping leaves are explicit geometry.
"""
from array import array
import hashlib
from importlib import util
import json
import math
from pathlib import Path
import random
import struct


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SOURCE = ROOT/'output/unreal/exterior-lawn-photo-variants-20261001-r2-study/lawn-photographic-variants.glb'
SOURCE_SHA = 'bd7a1cb68aab9a3fdf5705012ed7a6f8985d9e06f24e199f5110a9ab60ee4777'
PHOTO = '/Game/Brezi/Exterior20260926/Textures/T_Exterior_albedo_232ced222dbfef15'
OWNER = 'scripts/unreal/garden-natural-grass.py'


def mod(name):
    spec = util.spec_from_file_location(name.replace('-','_'),HERE/(name+'.py'))
    result = util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def require(ok,msg):
    if not ok:
        raise RuntimeError(msg)


def lerp(a,b,t):
    return tuple(x+(y-x)*t for x,y in zip(a,b))


def normal(v):
    return tuple(x/math.sqrt(sum(y*y for y in v)) for x in v)


class LeafMesh:
    def __init__(self):
        self.points,self.normals,self.uv,self.signal,self.faces = [],[],[],[],[]

    def vertex(self,position,n,uv,signal):
        self.points.append(position)
        self.normals.append(normal(n))
        self.uv.append(uv)
        self.signal.append(signal)
        return len(self.points)-1


def original_blades():
    raw = SOURCE.read_bytes()
    require(hashlib.sha256(raw).hexdigest()==SOURCE_SHA,'Registered lawn blade source changed')
    json_len = struct.unpack_from('<I',raw,12)[0]
    doc = json.loads(raw[20:20+json_len]); start = 28+json_len
    def attr(index,fmt):
        acc=doc['accessors'][index]; view=doc['bufferViews'][acc['bufferView']]
        at=start+view.get('byteOffset',0)+acc.get('byteOffset',0)
        return list(struct.iter_unpack('<'+fmt,raw[at:at+acc['count']*struct.calcsize('<'+fmt)]))
    groups={}
    for src in doc['meshes']:
        if not src['name'].endswith('_LOD0'):
            continue
        attrs=src['primitives'][0]['attributes']
        pts=[(x*100,z*100,y*100) for x,y,z in attr(attrs['POSITION'],'3f')]
        tex=attr(attrs['TEXCOORD_0'],'2f')
        require(len(pts)%5==0 and len(pts)==len(tex),'Unrecognized blade ribbon')
        groups['SM_'+src['name']]=[(pts[i:i+5],tex[i:i+5]) for i in range(0,len(pts),5)]
    require(len(groups)==20,'Missing an original lawn master')
    return groups


def ribbon(mesh,pts,tex,i,level,basal,seed):
    rng=random.Random(seed+593*i)
    left,right,sl,sr,tip=pts
    root=lerp(left,right,.5); shoulder=lerp(sl,sr,.5)
    # Distribute the original basal points through the same proven disks. New
    # cross-sections stay inside the old blade's projected two-strip silhouette.
    # Bending is vertical, so an edge master cannot cross a paver or a flowerbed.
    variety=rng.random()
    tone=rng.uniform(.08,.90)
    long=variety>.67
    arch=variety<.28
    crown_z=tip[2]*rng.uniform(.81,1.07) if not basal else rng.uniform(1.25,2.00)
    if not basal and arch:
        crown_z*=.77
    z0=(root[2] if not basal else 0.)-.06
    # Keep the basal layer under the taller ryegrass. Its compact source patch
    # lives inside the smallest accepted ordinary tuft footprint.
    xy_scale=.55 if basal else 1.
    cut=rng.random()<.22
    uv_left,uv_right,uv_sl,uv_sr,uv_tip=tex
    widths=(.69 if long else .90)*rng.uniform(.87,1.03)
    spectral=rng.uniform(.93,1.0)
    if level==2:
        ts=(0.,.62,1.)
    elif level==1:
        ts=(0.,.55,1.)
    else:
        ts=(0.,.33,.70,1.)
    folded=level==0 and not basal
    rows=[]
    for step,t in enumerate(ts):
        if t<.57:
            v=t/.57
            l,r=lerp(left,sl,v),lerp(right,sr,v)
            tl,tr=lerp(uv_left,uv_sl,v),lerp(uv_right,uv_sr,v)
        else:
            v=(t-.57)/.43
            # The actual cut surface on recently mown leaves is curved across
            # a very narrow cut; the majority of leaves taper to a point.
            end=min(v,.937) if cut else v
            l,r=lerp(sl,tip,end),lerp(sr,tip,end)
            tl,tr=lerp(uv_sl,uv_tip,end),lerp(uv_sr,uv_tip,end)
        center=lerp(l,r,.5); span=(r[0]-l[0],r[1]-l[1])
        length=math.hypot(*span)
        across=(span[0]/length,span[1]/length) if length>1e-5 else normal((right[0]-left[0],right[1]-left[1],0.))[:2]
        face=(across[1],-across[0])
        # An upright root opens into a gentle keel before the tip rolls over.
        z=z0+crown_z*(t*(1.48-.48*t) if not arch else t*(2.50-1.64*t))
        tip_row=step==len(ts)-1
        cols=(0.,) if tip_row and (not cut or level>0) else ((-1.,0.,1.) if folded and not tip_row else (-1.,1.))
        row=[]
        for h in cols:
            # Width variations retain or narrow the old triangle at all stations;
            # the 3D keel lives in elevation, independently of this footprint.
            taper=widths*(1.-.24*t*t)
            x=(center[0]+span[0]*h*.5*taper)*xy_scale
            y=(center[1]+span[1]*h*.5*taper)*xy_scale
            ridged=(1.-abs(h))*.095*max(0.,1.-t)*(.48+.52*math.sin(t*math.pi))
            rolled=.075*h*math.sin(t*math.pi)*math.sin(.6+variety*4.2)
            n=(face[0]*.37+across[0]*h*.16,face[1]*.37+across[1]*h*.16,1.+.15*t)
            uv=lerp(tl,tr,.5+h*.39)
            row.append(mesh.vertex((x,y,z+ridged+rolled),n,uv,(tone,t*spectral)))
        if rows:
            prev=rows[-1]
            if len(row)==1:
                mesh.faces.extend((prev[k],prev[k+1],row[0]) for k in range(len(prev)-1))
            elif len(prev)==3 and len(row)==2:
                mesh.faces.extend(((prev[0],prev[1],row[0]),(prev[1],row[1],row[0]),(prev[1],prev[2],row[1])))
            else:
                for k in range(len(row)-1):
                    mesh.faces.extend(((prev[k],prev[k+1],row[k]),(prev[k+1],row[k+1],row[k])))
        rows.append(row)


def clover(mesh,tex,level):
    # A trifoliate stolon appears on under one percent of the low-sward HISM
    # patches. The three distinct heart-shaped leaflet silhouettes lie below the cut.
    theta=.53
    for j in range(3):
        a=theta+j*math.tau/3
        axis=(math.cos(a),math.sin(a)); side=(-axis[1],axis[0])
        verts=[]
        for q,w in ((0.,0.),(.36,-.26),(.67,-.33),(.86,-.20),(.81,0.),
                    (.9,.16),(.74,.31),(.41,.30)):
            x=.27+axis[0]*q+side[0]*w; y=1.12+axis[1]*q+side[1]*w
            z=1.68+q*.28-abs(w)*.14
            verts.append(mesh.vertex((x,y,z),(.13*axis[0],.13*axis[1],1.),tex,
                                     (2.30+(.14*j),q)))
        if level==0:
            mid=mesh.vertex((.27+.60*axis[0],1.12+.60*axis[1],1.86),(0.,0.,1.),tex,(2.30+(.14*j),.59))
            mesh.faces.extend((mid,verts[k],verts[(k+1)%8]) for k in range(8))
        else:
            mesh.faces.extend((verts[0],verts[k],verts[k+1]) for k in (1,2,4,5,6))
            mesh.faces.append((verts[0],verts[3],verts[4]))


def build():
    original=original_blades()
    groups,items={},{}
    # Nested sets of identical blade identities retain their arc and pigment as
    # screen-space LODs discard the least salient fine blades.
    for index,(name,blades) in enumerate([*sorted(original.items()),('Base0',original['SM_lawn_photo_0_0_LOD0']),
                                           ('Base1',original['SM_lawn_photo_1_5_LOD0'])]):
        basal=name.startswith('Base')
        seed=7291+index*509
        order=list(range(len(blades)))
        random.Random(seed).shuffle(order)
        groups[name]=[]
        for level in range(3):
            mesh=LeafMesh()
            ratio=(.84,.59,.27)[level] if not basal else (.22,.14,.08)[level]
            for i in order[:max(4,round(len(order)*ratio))]:
                pts,tex=blades[i]
                ribbon(mesh,pts,tex,i,level,basal,seed)
            if name=='Base1':
                clover(mesh,blades[0][1][2],level)
            key=f'Mown{index:02}{chr(65+level)}'
            items[key]=mesh
            groups[name].append(key)
            require(max(math.hypot(x,y) for x,y,_ in mesh.points)<3.40 if basal else True,'Basal turf footprint grew')
    return groups,items


def prepare(output):
    sets,items=build()
    folder=Path(output)/'assets'/'mown-lawn'
    folder.mkdir(parents=True,exist_ok=True)
    binary=bytearray(); accessors=[]; views=[]; nodes=[]; meshes=[]; rows={}
    def accessor(values,width,kind,indices=False):
        binary.extend(b'\0'*(-len(binary)%4));offset=len(binary)
        buffer=array('I' if indices else 'f',(x for row in values for x in row)).tobytes()
        binary.extend(buffer)
        views.append(dict(buffer=0,byteOffset=offset,byteLength=len(buffer),target=34963 if indices else 34962))
        entry=dict(bufferView=len(views)-1,componentType=5125 if indices else 5126,type=kind,count=len(buffer)//(4*width))
        if kind=='VEC3':
            entry.update(min=list(map(min,zip(*values))),max=list(map(max,zip(*values))))
        accessors.append(entry)
        return len(accessors)-1
    for key,m in items.items():
        p=[(x/100,z/100,y/100)for x,y,z in m.points]
        n=[(x,z,y)for x,y,z in m.normals]
        attrs={'POSITION':accessor(p,3,'VEC3'),'NORMAL':accessor(n,3,'VEC3'),
               'TEXCOORD_0':accessor(m.uv,2,'VEC2'),'TEXCOORD_1':accessor(m.signal,2,'VEC2')}
        ind=accessor([(i,)for a,b,c in m.faces for i in (a,c,b)],1,'SCALAR',True)
        nodes.append({'name':key,'mesh':len(meshes)})
        meshes.append({'name':key,'primitives':[{'attributes':attrs,'indices':ind,'mode':4}]})
        rows[key]=dict(id=key,triangles=len(m.faces),bounds=[list(map(op,zip(*m.points)))for op in (min,max)])
    binary.extend(b'\0'*(-len(binary)%4))
    doc={'asset':{'version':'2.0','generator':OWNER},'scene':0,'scenes':[{'nodes':list(range(len(nodes)))}],
         'nodes':nodes,'meshes':meshes,'buffers':[{'byteLength':len(binary)}],'bufferViews':views,'accessors':accessors}
    js=json.dumps(doc,separators=(',',':'),allow_nan=False).encode();js+=b' '*(-len(js)%4)
    (folder/'NaturalLawn.glb').write_bytes(struct.pack('<4sII',b'glTF',2,28+len(js)+len(binary))
        +struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(binary),b'BIN\0')+binary)
    return folder,rows,sets


def material(u,namespace):
    g=mod('visual-upgrade-exterior').Writer(u,namespace)
    lib=u.MaterialEditingLibrary
    m=u.AssetToolsHelpers.get_asset_tools().create_asset('M_MownGrass',namespace+'/Turf',u.Material,u.MaterialFactoryNew())
    require(m,'Could not create lawn material')
    m.set_editor_property('two_sided',True)
    m.set_editor_property('tangent_space_normal',False)
    m.set_editor_property('blend_mode',u.BlendMode.BLEND_MASKED)
    m.set_editor_property('opacity_mask_clip_value',.5)
    foliage=next(getattr(u.MaterialShadingModel,k) for k in dir(u.MaterialShadingModel)
                 if k.replace('_','').upper()=='MSMTWOSIDEDFOLIAGE')
    m.set_editor_property('shading_model',foliage)
    usage=next(getattr(u.MaterialUsage,k) for k in dir(u.MaterialUsage)
               if k.replace('_','').upper()=='MATUSAGEINSTANCEDSTATICMESHES')
    lib.set_base_material_usage(m,usage,True)
    pos=g.node(m,'world-position-cm',u.MaterialExpressionWorldPosition)
    texcoord=g.node(m,'photographed-leaf-crop',u.MaterialExpressionTextureCoordinate,coordinate_index=0)
    leaf=g.node(m,'tiller-pigment-and-height',u.MaterialExpressionTextureCoordinate,coordinate_index=1)
    instance=g.node(m,'individual-tuft',u.MaterialExpressionPerInstanceRandom)
    photo=u.EditorAssetLibrary.load_asset(PHOTO)
    require(photo,'Missing photographed grass leaf')
    sample=g.node(m,'cc0-grass-medium-02',u.MaterialExpressionTextureSample,
                  texture=photo,sampler_type=u.MaterialSamplerType.SAMPLERTYPE_COLOR)
    require(lib.connect_material_expressions(texcoord,'',sample,'UVs'),'Cannot bind blade photograph')
    wear_api=mod('garden-natural-wear')
    layout=wear_api.FRAME
    off=layout.CENTER_CM
    limited=f'if (any(abs(P.xy-float2({off[0]:.8f},{off[1]:.8f}))>float2(560.,560.))) return 0.;\n'
    wear=g.custom(m,'foot-traffic-wear',limited+wear_api.code(),{'P':(pos,'')},1)
    wet={'Wear':(wear,''),'Leaf':(leaf,''),'P':(pos,''),'Tuft':(instance,'')}
    color=g.custom(m,'fresh-rye-and-fescue',"""
float t=saturate(Leaf.y), age=frac(Leaf.x);
float macro=.5+.28*sin(dot(P.xy,float2(.0083,.0051)))+.19*sin(dot(P.xy,float2(-.0108,.0151))+.7);
float cultivar=.48*age+.19*Tuft+.33*macro;
float3 root=lerp(float3(.040,.067,.028),float3(.056,.084,.037),cultivar);
float3 pigment=lerp(float3(.044,.090,.030),float3(.072,.111,.045),cultivar);
float3 foliage=lerp(root,pigment,smoothstep(.04,.85,t));
float chlorophyll=dot(Photo,float3(.20,.68,.12));
// The calibrated blade photo contributes veins and longitudinal grain. Its
// photographed highlight and black edge pixels must not become emitted pigment.
foliage*=clamp(.94+.24*chlorophyll,.94,1.09);
float dry=smoothstep(.83,.98,age)*smoothstep(.71,1.,t);
foliage=lerp(foliage,float3(.127,.125,.062),dry*.28);
foliage=lerp(foliage,float3(.086,.091,.044),Wear*(.19+.13*t));
if(Leaf.x>=2.) foliage=lerp(float3(.048,.088,.037),float3(.074,.115,.052),t)
    *(1.+.07*(1.-smoothstep(.045,.17,abs(t-.60))));
return foliage;""",{**wet,'Photo':(sample,'RGB')},3)
    g.out(color,'BASE_COLOR')
    g.out(g.custom(m,'thin-leaf-transmission','return Color*float3(.20,.30,.15);',{'Color':(color,'')},3),'SUBSURFACE_COLOR')
    g.out(g.scalar(m,'cuticle-roughness',.82),'ROUGHNESS')
    g.out(g.scalar(m,'restrained-wax-reflection',.17),'SPECULAR')
    vertex_normal=g.node(m,'smooth-fold-normal',u.MaterialExpressionVertexNormalWS)
    g.out(g.custom(m,'canopy-oriented-lighting',
          'return normalize(float3(N.xy, max(.55,N.z)));',{'N':(vertex_normal,'')},3),'NORMAL')
    crouch=g.custom(m,'pressed-leaf-height','return float3(0.,0.,-Wear*.69*clamp(P.z+6.5,0.,8.));',
                    {'Wear':(wear,''),'P':(pos,'')},3)
    g.out(crouch,'WORLD_POSITION_OFFSET')
    # Clip exactly the actual courtyard/steps, including the instances crossing
    # their boundary. Darkening the ground does not cut physical leaf silhouettes.
    site=mod('garden-greenhouse-site')
    junction=layout.JUNCTION_CM
    wx,wy=layout.WEST_FENCE_CM[1][0]-junction[0],layout.WEST_FENCE_CM[1][1]-junction[1]
    length=math.hypot(wx,wy); west=(wy/length,-wx/length)
    fx,fy=layout.FIELD_FENCE_CM[1][0]-junction[0],layout.FIELD_FENCE_CM[1][1]-junction[1]
    length=math.hypot(fx,fy); field=(-fy/length,fx/length)
    cover=g.custom(m,'trampled-and-hedge-roots',f"""
float2 D=P.xy-float2({junction[0]:.8f},{junction[1]:.8f});
float west=dot(D,float2({west[0]:.10f},{west[1]:.10f}));
float field=dot(D,float2({field[0]:.10f},{field[1]:.10f}));
float westAlong=dot(D,float2({-west[1]:.10f},{west[0]:.10f}));
float fieldAlong=dot(D,float2({field[1]:.10f},{-field[0]:.10f}));
float shade=0.;
if(westAlong>=0. && westAlong<2000.) shade=1.-smoothstep(23.,72.,west);
if(fieldAlong>=0. && fieldAlong<3185.) shade=max(shade,1.-smoothstep(25.,77.,field));
float rank=frac(frac(Leaf.x)*2.71828+Tuft*.941);
float show=step(max(.77*Wear,shade*.97),rank);
if(Leaf.x>=2.) show*=step(.986,Tuft);
return show;""",wet,1)
    crop=g.custom(m,'greenhouse-and-approach-footprint',site.mask_code(layout),
                  {'P':(pos,''),'Coverage':(cover,'')},1)
    g.out(crop,'OPACITY_MASK')
    require(not lib.recompile_material(m),'Could not compile mown grass material')
    u.EditorAssetLibrary.set_metadata_tag(m,'BreziGeneratedBy',OWNER)
    require(u.EditorAssetLibrary.save_loaded_asset(m,False),'Could not save mown grass material')
    return m


def apply(u,actors,output,namespace):
    folder,rows,sets=prepare(output)
    mat=material(u,namespace)
    report=mod('garden-natural-grass-native').apply(u,actors,namespace,folder,rows,sets,mat)
    report.update(sourceSha256=SOURCE_SHA,bladePhotograph=PHOTO,biologicalDetail='Fescue and ryegrass ribbons, low basal leaves and sparse white clover.')
    return report


def verify(u,actors,report):
    return mod('garden-natural-grass-native').verify(u,actors,report)


if __name__=='__main__':
    import sys
    folder,rows,sets=prepare(sys.argv[1])
    print(f'{len(sets)} turf masters, {len(rows)} LOD sources in {folder}')
