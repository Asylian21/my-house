"""Replace the raised rear mulch slab with a planted soil strip joined to the field."""
from importlib import util
from math import ceil, cos, dist, radians, sin, tan
from pathlib import Path


HERE = Path(__file__).resolve().parent
MESH = '/Game/Brezi/Geometry/brezi-twin/StaticMeshes/DOM_01836.DOM_01836'
OLD_MATERIAL = '/Game/Brezi/ModelRefresh/Materials/M_MAT_0101.M_MAT_0101'
SOIL = '/Game/Brezi/Exterior20260926/Materials/M_context_garden_soil'
ACTOR = '/Game/Brezi/Maps/Brezi.Brezi:PersistentLevel.brezi-twin_node_1836'
# Endpoints of the parcel and field RENDER_DATA triangles, at z=-6.5 and -20
# respectively. The living-hedge centreline is a further 10 cm inside this edge.
WEST = (-1622.391357421875, -1240.0)
EAST = (1583.108642578125, -1369.7)
LENGTH = dist(WEST,EAST)
TX,TY = (EAST[0]-WEST[0])/LENGTH, (EAST[1]-WEST[1])/LENGTH
SKY_SAMPLES = {
    'corner-aerial': ((-2550.,-2410.,1780.), (.6565205457932315,.5641747986083462,-.500687097463665), 72.,
                      ((1991,1861),(1443,1427),(1261,1282),(1055,1122),(897,995),(786,908))),
    'corner-field-eye': ((-1040.,-1835.,176.), (-.3984235695618332,.9117770151833019,-.09960589240118192), 72.,
                         ((700,1729),(1300,1647),(2750,1450))),
    'corner-field': ((-48.,-3270.,590.), (.015072752222805907,.9705938868183234,-.24025053384192435), 84.,
                     ((3232,1187),(2842,1192),(2353,1194),(1953,1197),(1417,1201),(908,1204),(498,1207))),
}


def module(name):
    spec=util.spec_from_file_location(name.replace('-','_'),HERE/(name+'.py'))
    value=util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def require(ok,message):
    if not ok:
        raise RuntimeError(message)


def point(s,d,z):
    return WEST[0]+TX*s-TY*d,WEST[1]+TY*s+TX*d,z


def geometry():
    part=module('garden-greenhouse-beds').Part('FieldHedgeSoil')
    count=ceil(LENGTH/12.)
    rows=[]
    for i in range(count+1):
        s=LENGTH*i/count
        detail=.49*sin(s*.039+.8)+.31*cos(s*.064)+.20*sin(s*.143-2.2)
        wave=.5*sin(s*.0156)+.34*sin(s*.031-1.7)+.16*cos(s*.082)
        inner=108.+6.4*wave+2.3*detail
        # The toe penetrates the -20 cm DMR. Shoulder and soil sit above the
        # -5.6..-6.5 cm lawn, then sink through it at the meandering inside edge.
        section=((-33.-2.9*wave,-21.55),(-23.5-1.3*detail,-18.55+.28*detail),
                 (-13.2+1.25*wave,-14.6+.36*detail),(-5.6+.6*detail,-8.8+.25*wave),
                 (-1.8+.19*detail,-5.04+.14*detail),(3.4+.43*detail,-4.85+.17*wave),
                 (16.2+.8*wave,-4.35+.32*detail),(37.7+1.9*wave,-4.41+.41*wave),
                 (65.+3.*detail,-4.73+.30*detail),(inner-13.,-4.80+.33*wave),
                 (inner-4.1,-5.03+.25*detail),(inner,-7.36))
        row=[]
        for d,z in section:
            # Parcel side lines only deviate from perpendicular by the measured
            # factors below. At field grade, overlap the western return/end caps.
            left=.00031*max(d,0.)-1.4-.41*max(-d,0.)
            right=LENGTH-.03695*max(d,0.)+1.3+.20*max(-d,0.)
            station=left+(right-left)*i/count
            shoulder=min(max(d/12.,0.),1.)
            end=min(s,LENGTH-s)
            if end<16. and d>3.4:
                z-=max(0.,1.-end/16.)*2.6*shoulder
            row.append(point(station,d,z))
        rows.append(row)
    n=len(rows[0])
    faces=[]
    uv=[]
    for i,row in enumerate(rows):
        arc=0.
        for j,p in enumerate(row):
            if j:
                arc+=dist(p,row[j-1])
            uv.append(((.936*i*LENGTH/count+.352*arc)/165.,(-.352*i*LENGTH/count+.936*arc)/165.))
            if i<count and j<n-1:
                a=i*n+j
                faces.append((a,a+n,a+n+1,a+1))
    part.surface([p for row in rows for p in row],faces,uv)
    for i in (0,count):
        for a,b in zip(rows[i],rows[i][1:]):
            cap=(a,(a[0],a[1],-22.5),(b[0],b[1],-22.5),b)
            part.face(tuple(reversed(cap)) if i==0 else cap)
    return part.row


def component(u,actors):
    a=next(a for a in actors.get_all_level_actors() if a.get_path_name()==ACTOR)
    c=a.get_component_by_class(u.StaticMeshComponent)
    require(c.get_name()=='StaticMeshComponent0' and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION
            and c.is_visible() and not c.get_editor_property('hidden_in_game')
            and c.get_editor_property('render_in_main_pass'),'Unexpected rear mulch component')
    t=c.get_world_transform()
    for v in ((0.,0.,0.),(1.,0.,0.),(0.,1.,0.),(0.,0.,1.)):
        require((t.transform_location(u.Vector(*v))-u.Vector(*v)).length()<.0001,'Field mulch transform changed')
    return a,c


def apply(u,actors,output,namespace):
    a,c=component(u,actors)
    original=c.get_editor_property('static_mesh')
    require(original.get_path_name()==MESH and c.get_num_materials()==1
            and c.get_material(0).get_path_name()==OLD_MATERIAL,'Unexpected original mulch mesh/material')
    source=geometry()
    folder=Path(output)/'assets/field-hedge'
    folder.mkdir(parents=True,exist_ok=True)
    glb=folder/'FieldHedgeSoil.glb'
    module('rural-import').write_glb(glb,{'meshes':[source]})
    bounds=[[f(p[k] for p in source['verticesCm']) for k in range(3)] for f in (min,max)]
    metadata={'FieldHedgeSoil':dict(id=source['id']+'_LOD0',bounds=bounds,triangles=len(source['indices'])//3)}
    mesh=module('garden-greenhouse-beds').import_geometry(u,namespace+'/FieldHedgeSoil',glb,metadata)['FieldHedgeSoil']
    soil=u.EditorAssetLibrary.load_asset(SOIL)
    a.modify()
    c.modify()
    require(soil and c.set_static_mesh(mesh),'Could not bind field bank')
    c.set_material(0,soil)
    row=dict(actor=a.get_path_name(),component=c.get_path_name())
    return dict(addedActors=[],renderChanges=[dict(row,before={'mesh':MESH},after={'mesh':mesh.get_path_name()})],
                bindings=[dict(row,slot=0,before=OLD_MATERIAL,after=soil.get_path_name())],
                lengthCm=LENGTH,triangles=metadata['FieldHedgeSoil']['triangles'])


def verify(u,actors,report):
    _,c=component(u,actors)
    mesh=c.get_editor_property('static_mesh')
    require(mesh.get_path_name()==report['renderChanges'][0]['after']['mesh'] and c.get_material(0).get_path_name()==
            report['bindings'][0]['after'] and mesh.get_num_triangles(0)==report['triangles'], 'Saved field bank differs')
    dyn=u.DynamicMesh()
    _,res=u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(mesh,dyn,u.GeometryScriptCopyMeshFromAssetOptions(),
              u.GeometryScriptMeshReadLOD(lod_type=u.GeometryScriptLODType.RENDER_DATA),False)
    require(res==u.GeometryScriptOutcomePins.SUCCESS,'Cannot read compiled field bank triangles')
    sp=next(getattr(u,n) for n in dir(u) if n.startswith('GeometryScript') and
            hasattr(getattr(u,n),'find_nearest_ray_intersection_with_mesh'))
    _,bvh=sp.build_bvh_for_mesh(dyn)
    opts=u.GeometryScriptSpatialQueryOptions()
    def ray(origin,direction):
        _,h,_=sp.find_nearest_ray_intersection_with_mesh(dyn,bvh,origin,direction,opts)
        require(h.hit,'Open field-to-parcel seam '+str(origin))
        return [round(getattr(h.hit_position,k),3) for k in 'xyz']
    samples={}
    for name,(eye,direction,fov,pixels) in SKY_SAMPLES.items():
        fwd=u.Vector(*direction)
        right=u.Vector(-fwd.y,fwd.x,0.).normal()
        up=fwd.cross(right).normal()
        lens=tan(radians(fov/2.))/1920.
        samples[name]=[ray(u.Vector(*eye),fwd+right*((x+.5-1920.)*lens)+up*((1080.-y-.5)*lens)) for x,y in pixels]
    # Cover the entire metric length including true corners, at multiple
    # intermediate elevations between original parcel and field.
    count=0
    for i in range(82):
        s=LENGTH*i/81
        for z in (-17.,-13.5,-10.,-7.1):
            ray(u.Vector(*point(s,-62.,z)),u.Vector(-TY,TX,0.))
            count+=1
    return dict(terrainJoinLengthCm=LENGTH,renderCoverageProbes=count,previouslyOpenPixels=samples)
