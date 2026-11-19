"""Replace the two office chair arm pads with closed continuous upholstery caps."""
from importlib import util
import json
import math
from pathlib import Path
import re
import struct


def sibling(name):
    spec=util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    module=util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


support=sibling('interior-review-supports')
require=support.require
IDS=(1411,1413)


def pad(identity, box):
    lo,hi=box
    cx,cy,cz=support.center(box)
    hx,hy,hz=[(b-a)*.5 for a,b in zip(lo,hi)]
    require(abs(2*hx-31)<.1 and abs(2*hy-8)<.01 and abs(2*hz-5.66)<.02, 'Office armrest envelope drift')
    cap=4.
    straight=hx-cap
    # Inclination comes from the original 0.02 rad seat-pad rotation.
    pitch=.02
    vertical=math.sqrt((hz-straight*pitch)**2-(cap*pitch)**2)
    radial=24
    steps=8
    rings=[(-straight+cap*math.sin(i*math.pi/(2*steps)), math.cos(i*math.pi/(2*steps)), math.sin(i*math.pi/(2*steps)))
           for i in range(-steps+1,1)]
    rings += [(straight+cap*math.sin(i*math.pi/(2*steps)), math.cos(i*math.pi/(2*steps)), math.sin(i*math.pi/(2*steps)))
              for i in range(steps)]
    vertices=[(cx-hx,cy,cz-pitch*hx)]
    normals=[(-1.,0.,0.)]; uvs=[(0.,.5)]
    faces=[]
    for x,r,slope in rings:
        for j in range(radial+1):
            angle=j*math.tau/radial-math.pi*.5
            cos,sin=math.cos(angle),math.sin(angle)
            vertices.append((cx+x,cy+hy*r*cos,cz+pitch*x+vertical*r*sin))
            nx,ny,nz=slope/cap,r*cos/hy,r*sin/vertical
            nx-=pitch*nz
            length=math.sqrt(nx*nx+ny*ny+nz*nz)
            normals.append((nx/length,ny/length,nz/length))
            uvs.append(((x+hx)/25.,j/radial*.82))
    end=len(vertices)
    vertices.append((cx+hx,cy,cz+pitch*hx));normals.append((1.,0.,0.));uvs.append((2*hx/25.,.5))
    for j in range(radial):
        faces.append((0,2+j,1+j))
        for k in range(len(rings)-1):
            a=1+k*(radial+1)+j; b=a+radial+1
            faces.append((a,a+1,b+1,b))
        a=end-radial-1+j
        faces.append((end,a,a+1))
    part=support.native.Part('OfficeArm'+str(identity))
    part.surface(vertices,faces,uvs)
    return part,normals


def prepare(output):
    directory=Path(output)/'assets/office-chair'
    directory.mkdir(parents=True, exist_ok=True)
    scene=json.loads((Path(output)/'geometry/scene.json').read_text())
    require(scene['activeDesign']==dict(variant='C',heatingLayout='B',livingLayout='B'),'Expected C/B/B')
    records={int(o['id'][4:]):o for o in scene['objects']}
    parts=[]; normals=[]; rows={}
    for ident in IDS:
        o=records[ident]
        require('mäkká opierka ruky' in o['name'] and o['materialNames']==['real-office-chair-fabric'],
                'Incorrect original office arm pad')
        source=support.bounds(o)
        part,n=pad(ident,source)
        rows[str(ident)]=dict(id=part.row['id']+'_LOD0',triangles=len(part.row['indices'])//3,
            bounds=[[op(p[k] for p in part.row['verticesCm']) for k in range(3)] for op in (min,max)])
        require(max(abs(x-y) for a,b in zip(source,rows[str(ident)]['bounds']) for x,y in zip(a,b))<.006,
                'Arm pad shell moved outside source bounds')
        parts.append(part.row);normals.append(n)
    glb=directory/'ArmPads.glb'
    sibling('rural-import').write_glb(glb,{'meshes':parts})
    # The common exporter averages face normals. This revolved surface has an
    # exact derivative; write identical analytic normals on each side of its UV
    # seam, at the pole and where either cap joins the central section.
    data=bytearray(glb.read_bytes())
    size=struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:20+size])
    for mesh,ns in zip(doc['meshes'],normals):
        accessor=doc['accessors'][mesh['primitives'][0]['attributes']['NORMAL']]
        start=28+size+doc['bufferViews'][accessor['bufferView']]['byteOffset']
        require(accessor['count']==len(ns),'Analytic normal count differs')
        for i,(x,y,z) in enumerate(ns):
            struct.pack_into('<3f',data,start+12*i,x,z,y)
    glb.write_bytes(data)
    return glb,rows


def apply(u,actors,output,namespace):
    folder=namespace+'/OfficeChair'
    glb,rows=prepare(output)
    meshes=support.native.import_geometry(u,folder,glb,rows)
    mat=u.AssetToolsHelpers.get_asset_tools().create_asset('M_GraphiteArmFabric',folder,u.Material,u.MaterialFactoryNew())
    require(mat,'Could not create woven armrest finish')
    graph=sibling('visual-upgrade-exterior').Writer(u,folder)
    scan=u.EditorAssetLibrary.load_asset('/Game/Brezi/Photoreal/Interior/Textures/T_Linen_albedo_dca61aacd6')
    require(scan,'Missing inherited photographed linen')
    tex=graph.node(mat,'woven-linen-pigment',u.MaterialExpressionTextureSample,texture=scan,
                   sampler_type=u.MaterialSamplerType.SAMPLERTYPE_COLOR)
    color=graph.custom(mat,'charcoal-fibre','float l=dot(Scan,float3(.2126,.7152,.0722)); '
                       'return float3(.0086,.0097,.0110)*clamp(.84+l*.65,.84,1.26);',{'Scan':(tex,'RGB')},3)
    graph.out(color,'BASE_COLOR')
    graph.out(graph.scalar(mat,'diffuse-woven-surface',.82),'ROUGHNESS')
    graph.out(graph.scalar(mat,'soft-dielectric-sheen',.22),'SPECULAR')
    require(not list(u.MaterialEditingLibrary.recompile_material(mat) or [])
            and u.EditorAssetLibrary.save_loaded_asset(mat,False),'Office arm fabric failed')
    report=dict(addedActors=[],bindings=[],renderChanges=[],pads={})
    for a in actors.get_all_level_actors():
        match=re.match(r'^DOM_(01411|01413) · ', a.get_actor_label())
        if not match: continue
        ident=str(int(match[1]))
        c=a.get_component_by_class(u.StaticMeshComponent)
        source=c.get_editor_property('static_mesh')
        require(source.get_name()==match[0][:9] and c.is_visible() and c.get_num_materials()==1
                and c.get_editor_property('render_in_main_pass') and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,
                'Unexpected armrest source: '+a.get_actor_label())
        before=c.get_material(0).get_path_name()
        require(before.endswith('M_cloth_adf8d549c9f6947f'),'Unexpected office fabric')
        mesh=meshes[ident]
        mesh.set_material(0,mat)
        mesh.set_editor_property('has_navigation_data',False)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False) and c.set_static_mesh(mesh),'Cannot bind armrest')
        c.set_material(0,mat)
        report['bindings'].append(dict(actor=a.get_path_name(),component=c.get_path_name(),slot=0,before=before,after=mat.get_path_name()))
        report['renderChanges'].append(dict(actor=a.get_path_name(),component=c.get_path_name(),
            before={'mesh':source.get_path_name()},after={'mesh':mesh.get_path_name()}))
        report['pads'][ident]=dict(actor=a.get_path_name(),mesh=mesh.get_path_name(),material=mat.get_path_name(),**rows[ident])
    require(set(report['pads'])==set(map(str,IDS)),'Both existing arm pads are required')
    return report


def verify(u,actors,report):
    world={a.get_path_name():a for a in actors.get_all_level_actors()}
    for r in report['pads'].values():
        c=world[r['actor']].get_component_by_class(u.StaticMeshComponent)
        mesh=c.get_editor_property('static_mesh')
        require(mesh.get_path_name()==r['mesh'] and mesh.get_num_triangles(0)==r['triangles'] and
                c.get_material(0).get_path_name()==r['material'] and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,
                'Office armrest mesh or shader drift after reload')
    return dict(pads=2,actorsAdded=0,sourceTriangles=2016,
                shapedTriangles=sum(r['triangles'] for r in report['pads'].values()))
