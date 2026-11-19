"""Six static, individually sewn cotton cases for the occupied beds of the C/B/B house."""
import hashlib
import json
import math
from importlib import util
from pathlib import Path
import random
from urllib.request import urlopen

PIPELINE_FILES = ('garden-greenhouse-beds.py', 'rural-import.py','visual-upgrade-exterior.py','lawn-geometry.py')
IDS = (1185,1186,1208,1209,1275,1276)
MATTRESSES = {1185:1178,1186:1178,1208:1204,1209:1204,1275:1271,1276:1271}
NAMESPACE = '/Game/Brezi/VisualUpgrade/InteriorRooms/UpholsteryLODs/SM_Sculpted_'
SOURCE_CASE = '/Game/Brezi/VisualUpgrade/BeddingSculpture/Materials/M_SculptedLinen.M_SculptedLinen'
SCAN = 'https://polyhaven.com/a/stretch_poplin'
MAPS = {
    'nor_dx': ('nor_dx','17f43ebe349a25b21def62e69d5c3a938769140368fd82639a793b1819057560'),
    'Rough': ('rough','da4e8fd6176241d072616018c0ef8eec58880609658ed103f9f324d2b0331ad2'),
}
# Aperture diameters, not fixed camera distances. These UV-mapped shapes need no
# skinning, cloth simulation, Nanite or world-position evaluation at runtime.
U,V = 56,40
# Keep the two working-distance meshes within the previous 2192 / 714 budgets.
NEAR_TRIANGLES = 2*U*V + 15*2*(U+V)
LODS = ((1.,1.),(2191/NEAR_TRIANGLES,.32),(713/NEAR_TRIANGLES,.13))


def sibling(name):
    spec=util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    m=util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


native=sibling('garden-greenhouse-beds')
require=native.require


def scan_files(output):
    folder=Path(output)/'assets/pillow-cotton'
    folder.mkdir(exist_ok=True,parents=True)
    files={}
    for key,(suffix,digest) in MAPS.items():
        p=folder/(key+'.jpg')
        if not p.is_file():
            url='https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/stretch_poplin/stretch_poplin_'+suffix+'_1k.jpg'
            payload=urlopen(url,timeout=35).read()
            require(hashlib.sha256(payload).hexdigest()==digest,'Unrecognized cotton scan '+key)
            p.write_bytes(payload)
        require(hashlib.sha256(p.read_bytes()).hexdigest()==digest,'Cotton source changed: '+str(p))
        files[key]=p
    return files


# Front seam stress points in cut-panel coordinates, lateral bias crease angle,
# and displaced fill centre. Each pair was tucked and plumped independently.
DRAPE = {
    1185: ((-.72,-.12,.58), (+.54,-.37),  .25, -.15, -.23, .14),
    1186: ((-.66,+.11),     (-.32,),      -.60,  .20,  .26,-.31),
    1208: ((-.78,-.19),     (+.23,),       .54, -.23, -.12, .26),
    1209: ((-.53,.29,.71),  (-.58,+.12),  -.29,  .29,  .21,-.19),
    1275: ((-.68,.32),      (+.57,),      -.51,  .05, -.20,-.23),
    1276: ((-.38,.16,.67),  (-.61,+.18),   .41, -.32,  .18, .23),
}


def recipe(identity):
    rng=random.Random(identity*137)
    front,back,diagonal,bias_centre,pressure,shift=DRAPE[identity]
    folds=[]
    for along_x in (True,False):
        for edge in (-1,1):
            roots=(front if edge<0 else back) if along_x else (-.57,.41)
            for n,root in enumerate(roots):
                root+=rng.uniform(-.08,.08)
                length=rng.uniform(10.,19.) if along_x else rng.uniform(6.,13.)
                # The pillowcase is pulled tight along the headboard, with
                # longer, broader gathers at the freely moving front lip.
                width=rng.uniform(1.45,2.05)
                depth=rng.uniform(.96,1.68)
                if along_x and edge==1:
                    width*=1.60
                    depth*=.63
                if along_x and edge==-1 and n==0 and identity%2==0:
                    length+=3.7
                    depth*=1.20
                folds.append((along_x,edge,root,length,rng.uniform(-.51,.51),rng.uniform(-.30,.30),width,depth))
    return dict(phase=rng.uniform(-3.,3.),skew=rng.uniform(-.050,.050),roll=rng.uniform(-.045,.045),
                turn=math.radians(rng.uniform(-4.2,4.2)),offset=pressure,shift=shift,folds=folds,
                diagonal=diagonal,biasCentre=bias_centre,tuckSide=1 if identity%2 else -1)


def gaussian(x):
    return math.exp(-x*x) if abs(x)<6 else 0.


def pillow(identity, bounds):
    lo,hi=bounds
    cx,cy=tuple((a+b)*.5 for a,b in zip(lo,hi))[:2]
    ext=[b-a for a,b in zip(lo,hi)]
    long_y=ext[1]>ext[0]
    hx,hy=sorted((ext[0]/2,ext[1]/2),reverse=True)
    h=ext[2]
    params=recipe(identity)
    phase=params['phase'];turn=params['turn']
    width_cm,height_cm=29.1023324,28.0800015  # Poly Haven's scan length and breadth.
    # The original mattress top lies 5 mm above the R8 contact patch.
    mattress=lo[2]+.5

    def panel(u,v):
        # Cut rectangles with concave sewn sides and loose, tapered dog ears.
        a,b=abs(u),abs(v)
        m=max(a,b)
        rounding=m/(a**6.8+b**6.8)**(1/6.8) if m else 1.
        x=u*hx*rounding*(1.-.045*(1.-b*b)*a**2)
        y=v*hy*rounding*(1.-.078*(1.-a*a)*b**2)
        x+=hy*params['skew']*v + .54*math.sin(3*v+phase)*a*a
        y+=hx*params['roll']*u + .68*math.sin(4*u+phase)*b*b
        x,y=x*math.cos(turn)-y*math.sin(turn),x*math.sin(turn)+y*math.cos(turn)
        if long_y: x,y=-y,x
        return x+cx,y+cy

    def seam(u,v):
        # A narrow welt changes level with the fill; three lowered corner
        # tips and one gently upturned ear avoid a rigid rectangular piping.
        a,b=abs(u),abs(v)
        z=h*(.295+.051*math.sin(2.5*u+phase)+.028*v+.023*math.sin(4*v-phase))
        corner=gaussian((1.-a)/.32)*gaussian((1.-b)/.38)
        z+=corner*(1.4 if u*params['tuckSide']>0 and v>0 else -1.35)
        return z

    def surface(u,v):
        a,b=abs(u),abs(v)
        if a>=1. or b>=1.:
            return seam(u,v)
        inflation=max(0.,(1-a**3.1)*(1-b**2.8))**.59
        # Down filling shifts towards one shoulder; an off-centre pressure
        # hollow stays broad just below the crown.
        fullness=.73+.107*math.sin(2.3*u+phase*.52)+.12*params['tuckSide']*u+.09*params['shift']*v+.043*u*v
        bowl=3.04*gaussian((u-params['offset'])/.44)*gaussian((v-params['shift'])/.52)
        z=seam(u,v)+h*inflation*fullness-bowl*inflation
        # An envelope opening has a pressed, turned-under hem on one short
        # end. A longer low-amplitude bias crease crosses the upper panel.
        hem=(1.-params['tuckSide']*u)*hx
        z+=inflation*(.39*gaussian((hem-4.5)/1.45)-.31*gaussian((hem-6.1)/1.20))
        bias=(v-params['diagonal']*u+.11*math.sin(3.2*u+phase)-params['biasCentre'])*hy
        taper=gaussian((u+.27*params['tuckSide'])/.48)*inflation
        z+=(.70*gaussian((bias-1.91)/1.83)-.78*gaussian(bias/1.41))*taper
        for along_x,edge,root,length,bias,bend,width,depth in params['folds']:
            along,across,size,half=(u,v,hx,hy) if along_x else (v,u,hy,hx)
            inward=(1.-edge*across)*half
            t=inward/length
            if t>=1. or t<=0.:continue
            centre=root*size+inward*(bias+bend*t)
            off=along*size-centre
            # At the stitch the folds pinch. Inboard they widen and decay
            # into the fill. One raised lip sits beside each compressed tuck.
            w=width*(.70+.85*t)
            fade=math.sin(math.pi*t)**.87*(1.-.29*t)
            z+=depth*fade*(.48*gaussian((off-w*1.8)/(w*1.26))-gaussian(off/w))
        return z

    points=[];uv=[];faces=[]
    def vertex(u,v,z,uv0):
        x,y=panel(u,v)
        points.append((x,y,z));uv.append(uv0)
        return len(points)-1
    def topid(i,j):
        return j*(U+1)+i
    for j in range(V+1):
        v=2*j/V-1.
        for i in range(U+1):
            u=2*i/U-1.
            vertex(u,v,surface(u,v),((u+1)*hx/width_cm,(v+1)*hy/height_cm))
    for j in range(V):
        for i in range(U):
            faces.append((topid(i,j),topid(i+1,j),topid(i+1,j+1),topid(i,j+1)))
    coords=([(i,0) for i in range(U)] + [(U,j) for j in range(V)] +
            [(i,V) for i in range(U,0,-1)] + [(0,j) for j in range(V,0,-1)])
    outer=[(2*i/U-1.,2*j/V-1.) for i,j in coords]
    # Sewn rolled edge (about 3 mm) followed by a compressed gusset and a
    # broad underside footprint. All are one closed mesh and one material.
    distances=[0.]
    for n,(u,v) in enumerate(outer):
        prev=outer[n-1]
        if n:distances.append(distances[-1]+math.dist(panel(u,v),panel(*prev)))
    circumference=distances[-1]+math.dist(panel(*outer[-1]),panel(*outer[0]))
    # Separate UV charts keep UV gradients finite around the sides. They share
    # positions exactly; analytic/averaged normals are joined after export.
    def band(scale,zfn,tex_v):
        indices=[]
        for k,(u,v) in enumerate(outer+[outer[0]]):
            distance=(distances+[circumference])[k]
            indices.append(vertex(u*scale,v*scale,zfn(u,v),(distance/width_cm,tex_v/height_cm)))
        return indices
    previous=band(1.,seam,0.)
    for scale,zfn,tex_v in [
        (1.003,lambda u,v:seam(u,v)-.14,-.18),
        (1.001,lambda u,v:seam(u,v)-.30,-.37),
        (.989,lambda u,v:seam(u,v)-.43,-.59),
        (.974,lambda u,v:seam(u,v)-.73,-.94),
        (.92,lambda u,v:max(.28,seam(u,v)*.58),-2.45),
        (.80,lambda u,v:.30+.42*(.5+.5*math.cos(phase+u*2.7)), -4.7),
    ]:
        current=band(scale,zfn,tex_v)
        for k in range(len(outer)):faces.append((previous[k],current[k],current[k+1],previous[k+1]))
        previous=current
    # The underside is below mattress level over a finite area. It is monotonic
    # instead of being flattened into a stack of coincident faces.
    previous=band(.80,lambda u,v:.30+.42*(.5+.5*math.cos(phase+u*2.7)),-4.7)
    inner=[]
    for u,v in outer:
        inner.append(vertex(u*.60,v*.60,.045+.055*(1.+math.sin(u+v+phase)),((u*.6+1)*hx/width_cm,(v*.6+1)*hy/height_cm)))
    for k in range(len(outer)):
        landing=(k+1)%len(outer)
        faces.append((previous[k],inner[k],inner[landing],previous[k+1]))
    bottom=vertex(0,0,0.,(hx/width_cm,hy/height_cm))
    for k in range(len(outer)):faces.append((inner[k],bottom,inner[(k+1)%len(outer)]))
    # Normalize the slight cut-panel skew and the independently varied fill
    # back to precisely the inherited plan envelope, mattress contact and loft.
    raw=[[op(p[q] for p in points) for q in range(3)] for op in (min,max)]
    points=[tuple(lo[k]+(p[k]-raw[0][k])*ext[k]/(raw[1][k]-raw[0][k]) for k in range(3)) for p in points]
    # Native Part expects clockwise indices internally and converts once.
    part=native.Part('Pillow'+str(identity))
    part.surface(points,faces,uv)
    require(min(p[2] for p in points)<mattress and sum(p[2]<mattress for p in points)>80,
            'Pillow no longer has broad contact')
    return part.row


def prepare(output):
    output=Path(output)
    audit=json.loads((output/'visual-native-audit.json').read_text())
    scene=json.loads((output/'geometry/scene.json').read_text())
    require(scene['activeDesign']==dict(variant='C',heatingLayout='B',livingLayout='B'),'C/B/B required')
    rows=[];info={}
    for ident in IDS:
        name=f'DOM_{ident:05d}'
        records=[r for r in audit['meshes'] if r['label']=='VU_Sculpted_'+name and r['visible'] and r['renderInMainPass']]
        require(len(records)==1 and records[0]['materials']==[SOURCE_CASE]
                and records[0]['mesh'].split('.')[0]==NAMESPACE+name,'Expected exact native pillow '+name)
        donor=records[0]
        bounds=[donor['localBounds'][key] for key in ('min','max')]
        row=pillow(ident,bounds)
        info[str(ident)]=dict(id=row['id']+'_LOD0',bounds=bounds,triangles=len(row['indices'])//3,
            oldTriangles=donor['triangles'],donorMesh=donor['mesh'],donorActor=donor['actor'],contactZ=bounds[0][2])
        rows.append(row)
    folder=output/'assets/pillow-cotton'
    folder.mkdir(parents=True,exist_ok=True)
    path=folder/'SewnCases.glb'
    sibling('rural-import').write_glb(path,{'meshes':rows})
    smooth_chart_seams(path,rows)
    return path,info


def smooth_chart_seams(path,rows):
    """Average matching normals across texture seams, without merging their UVs."""
    import struct
    from collections import defaultdict
    data=bytearray(path.read_bytes())
    size=struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:20+size])
    for obj,row in zip(doc['meshes'],rows):
        desc=doc['accessors'][obj['primitives'][0]['attributes']['NORMAL']]
        start=28+size+doc['bufferViews'][desc['bufferView']]['byteOffset']
        positions=row['verticesCm']
        require(len(positions)==desc['count'],'Unexpected cotton normal count')
        groups=defaultdict(list)
        for i,p in enumerate(positions):
            groups[tuple(round(v,7) for v in p)].append(i)
        for group in groups.values():
            if len(group)<2:continue
            values=[struct.unpack_from('<3f',data,start+12*i) for i in group]
            n=[sum(v[k] for v in values) for k in range(3)]
            length=math.sqrt(sum(q*q for q in n))
            require(length>.09,'Contradictory cotton normals at seam')
            for i in group:struct.pack_into('<3f',data,start+12*i,*[q/length for q in n])
    path.write_bytes(data)


def material(u,folder,paths):
    assets=u.EditorAssetLibrary
    g=sibling('visual-upgrade-exterior').Writer(u,folder)
    texs={}
    for k,p in paths.items():
        task=u.AssetImportTask()
        for key,v in dict(filename=str(p),destination_path=folder+'/Textures',destination_name='T_Poplin_'+k,
                          automated=True,save=False,replace_existing=False,factory=u.TextureFactory()).items():
            task.set_editor_property(key,v)
        u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        texture,=task.get_objects()
        texture.set_editor_property('compression_settings',u.TextureCompressionSettings.TC_NORMALMAP if k=='nor_dx'
                                    else u.TextureCompressionSettings.TC_MASKS)
        texture.set_editor_property('srgb',False)
        texture.set_editor_property('flip_green_channel',False)
        texture.set_editor_property('max_texture_size',1024)
        # Provider's 1K maps are slightly rectangular. UE needs power-of-two
        # dimensions to generate a streamable mip chain.
        texture.set_editor_property('power_of_two_mode',u.TexturePowerOfTwoSetting.RESIZE_TO_SPECIFIC_RESOLUTION)
        texture.set_editor_property('resize_during_build_x',1024)
        texture.set_editor_property('resize_during_build_y',1024)
        texture.set_editor_property('never_stream',False)
        require(assets.save_loaded_asset(texture,False),'Cannot save cotton scan')
        texs[k]=texture
    mat=u.AssetToolsHelpers.get_asset_tools().create_asset('M_OffWhiteCottonPoplin',folder,u.Material,u.MaterialFactoryNew())
    require(mat,'Cannot create new cotton percale finish')
    normal=g.node(mat,'poplin-relief',u.MaterialExpressionTextureSample,texture=texs['nor_dx'],
                  sampler_type=u.MaterialSamplerType.SAMPLERTYPE_NORMAL)
    micro=g.node(mat,'cotton-microtexture',u.MaterialExpressionTextureSample,texture=texs['Rough'],
                 sampler_type=u.MaterialSamplerType.SAMPLERTYPE_MASKS)
    g.out(g.custom(mat,'subdued-fibre-normal','return normalize(float3(N.xy*.31,max(N.z,.64)));',{'N':(normal,'RGB')},3),'NORMAL')
    g.out(g.custom(mat,'cotton-roughness','return .70+R*.20;',{'R':(micro,'R')},1),'ROUGHNESS')
    g.out(g.custom(mat,'warm-white-yarn','return float3(.735,.709,.654)*(.96+.068*R);',{'R':(micro,'R')},3),'BASE_COLOR')
    g.out(g.scalar(mat,'soft-yarn-dielectric',.24),'SPECULAR')
    require(not list(u.MaterialEditingLibrary.recompile_material(mat) or []) and assets.save_loaded_asset(mat,False),
            'Cannot compile/save cotton case')
    return mat


def apply(u,actors,output,namespace):
    path,info=prepare(output)
    folder=namespace+'/Pillows'
    meshes=native.import_geometry(u,folder,path,info)
    shared=material(u,folder,scan_files(output))
    tool=sibling('lawn-geometry')
    editor=tool.static_mesh_subsystem(u)
    lod=u.StaticMeshReductionOptions()
    lod.set_editor_property('auto_compute_lod_screen_size',False)
    lod.set_editor_property('reduction_settings',[u.StaticMeshReductionSettings(percent_triangles=r,screen_size=s) for r,s in LODS])
    world={a.get_path_name():a for a in actors.get_all_level_actors()}
    report=dict(bindings=[],renderChanges=[],addedActors=[],caseMeshes=[],scan=SCAN,
                scanPhysicalSizeCm=[29.1023,28.08],sampleCount=2,textureSize=[1024,1024])
    for key,row in info.items():
        a=world[row['donorActor']]
        c=a.get_component_by_class(u.StaticMeshComponent)
        require(c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and c.get_editor_property('static_mesh').get_path_name()==row['donorMesh']
                and c.get_num_materials()==1 and c.get_material(0).get_path_name()==SOURCE_CASE,'Pillow actor no longer matches')
        mesh=meshes[key]
        mesh.set_material(0,shared)
        mesh.set_editor_property('has_navigation_data',False)
        require(editor.set_lods(mesh,lod)==3,'Could not create classic cotton mesh LODs')
        tool.finish_static_mesh_compilation(u)
        mesh.modify(True)
        require(editor.set_lod_screen_sizes(mesh,[s for _,s in LODS]),'Could not set pillow LOD distances')
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save cotton visual')
        require(c.set_static_mesh(mesh),'Cannot replace cushion mesh')
        c.set_material(0,shared)
        report['bindings'].append(dict(actor=a.get_path_name(),component=c.get_path_name(),slot=0,before=SOURCE_CASE,after=shared.get_path_name()))
        report['renderChanges'].append(dict(actor=a.get_path_name(),component=c.get_path_name(),before={'mesh':row['donorMesh']},after={'mesh':mesh.get_path_name()}))
        report['caseMeshes'].append(dict(actor=a.get_path_name(),mesh=mesh.get_path_name(),material=shared.get_path_name(),**row,
                                        trianglesByLOD=[mesh.get_num_triangles(i) for i in range(3)]))
    return report


def verify(u,actors,report):
    world={a.get_path_name():a for a in actors.get_all_level_actors()}
    for row in report['caseMeshes']:
        c=world[row['actor']].get_component_by_class(u.StaticMeshComponent)
        mesh=c.get_editor_property('static_mesh')
        require(c.get_material(0).get_path_name()==row['material'] and mesh.get_path_name()==row['mesh']
                and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Changed saved pillow/collision')
        counts=[mesh.get_num_triangles(i) for i in range(3)]
        require(counts==row['trianglesByLOD'] and counts[0]==row['triangles'] and counts[0]>counts[1]>counts[2]>128,
                'Unexpected saved pillow LODs')
        require(all(mesh.get_num_sections(i)==1 for i in range(3)),'Extra pillow draw section')
    return dict(cases=len(report['caseMeshes']),materials=1,additionalRenderers=0,normalAndRoughnessSamples=2,
                sourceTriangles=sum(r['oldTriangles'] for r in report['caseMeshes']),
                totalTrianglesByLOD=[sum(r['trianglesByLOD'][i] for r in report['caseMeshes']) for i in range(3)])
