"""Close the exposed soil face between the parcel and its lower western neighbour."""
from importlib import util
from math import ceil, cos, hypot, radians, sin, sqrt, tan
from pathlib import Path


SOIL = '/Game/Brezi/Exterior20260926/Materials/M_context_garden_soil'
# The actual shared edge measured on DOM_00001, including its two corners.
# The living fence is inset 10 cm and stops 3 m short of the frontage.
WEST_EDGE = ((-1622.391357421875, -1240.0), (-1527.7913818359375, 1080.0))
NEIGHBOR_EYE = (-1990., -550., 165.)
NEIGHBOR_TARGET = (-1559., -510., 99.)
SKY_PIXELS_4K = ((1400,1932), (2550,1874), (380,1993))


def module(name):
    spec = util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    result = util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def require(ok,message):
    if not ok:
        raise RuntimeError(message)


def axes():
    a,b = WEST_EDGE
    length = hypot(b[0]-a[0],b[1]-a[1]); tx,ty = (b[0]-a[0])/length,(b[1]-a[1])/length
    return (tx,ty),(ty,-tx),length


def geometry(beds):
    # A sampled section lies on either side of the original 13.5 cm level
    # change. Both buried edges intersect existing ground. Very small nonuniform
    # undulations soften the bank while stalks naturally occlude its crest.
    part = beds.Part('HedgeBank')
    tangent,inward,length = axes()
    origin = WEST_EDGE[0]
    count = ceil(length/11.)
    profiles = []
    for i in range(count+1):
        y = length*i/count
        full = min(max((2030.-y)/60.,0.),1.)
        ripple = .47*sin(y*.033)+.32*sin(y*.085+1.1)+.21*cos(y*.144-1.4)
        crest = .3*sin(y*.063)+.23*cos(y*.113)
        # Offsets are from the actual property edge, positive towards the house.
        # A narrow lean earth face continues under the unplanted frontage.
        samples = ((-16.-15.*full-2.*ripple, -20.9),(-12.-11.*full-1.2*ripple,-17.8+.38*ripple),
                   (-7.-6.*full+.9*ripple,-13.9+.42*ripple),(-3.2-2.2*full+.65*ripple,-9.0+.34*ripple),
                   (-1.15+.2*ripple,-5.14+.12*crest),(1.7+.28*ripple,-5.43+.13*crest),
                   (5.9+.6*ripple,-7.55))
        row = [(origin[0]+tangent[0]*y+inward[0]*x,origin[1]+tangent[1]*y+inward[1]*x,z)for x,z in samples]
        profiles.append(row)
    n = len(profiles[0]);verts=[v for row in profiles for v in row];faces=[]
    for i in range(count):
        for j in range(n-1):
            a=i*n+j
            faces.append((a,a+1,a+1+n,a+n))
    # Physical UVs follow the earth bank face including its rise rather than
    # projecting the vertical face onto a sub-centimetre plan texture.
    uv=[]
    for i,row in enumerate(profiles):
        arc=0.;y=length*i/count
        for j,p in enumerate(row):
            if j:
                q=row[j-1];arc+=sqrt(sum((a-b)**2 for a,b in zip(p,q)))
            uv.append(((.93*y+.36*arc)/165.,(-.36*y+.93*arc)/165.))
    part.surface(verts,faces,uv)
    for i in (0,count):
        # End faces extend to the lower surveyed DMR datum below the grass.
        row=profiles[i]
        for p,q in zip(row,row[1:]):
            quad=(p,(p[0],p[1],-21.8),(q[0],q[1],-21.8),q)
            part.face(quad if i==0 else tuple(reversed(quad)))
    return part.row


def apply(u,actors,output,namespace):
    beds=module('garden-greenhouse-beds');row=geometry(beds)
    folder=Path(output)/'assets/hedge-bank';folder.mkdir(parents=True,exist_ok=True)
    glb=folder/'HedgeBank.glb'
    module('rural-import').write_glb(glb,{'meshes':[row]})
    pts=row['verticesCm'];bounds=[[f(p[k] for p in pts) for k in range(3)]for f in (min,max)]
    data={'HedgeBank':dict(id='GardenHedgeBank_LOD0',triangles=len(row['indices'])//3,bounds=bounds)}
    mesh=beds.import_geometry(u,namespace+'/HedgeGround',glb,data)['HedgeBank']
    soil=u.EditorAssetLibrary.load_asset(SOIL)
    require(soil,'Missing photographed farm soil finish')
    a=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(),u.Rotator())
    a.set_actor_label('Western boundary | earth beneath the hedge')
    a.set_folder_path('Brezi/GardenGreenhouse/Hedge')
    a.set_editor_property('tags',['BreziGenerated','BreziVisualUpgrade20261008','BreziWestHedgeEarth'])
    c=a.get_component_by_class(u.StaticMeshComponent);c.set_mobility(u.ComponentMobility.STATIC)
    require(c.set_static_mesh(mesh),'Missing western bank geometry')
    c.set_material(0,soil);c.set_collision_profile_name('NoCollision')
    c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION);c.set_editor_property('can_ever_affect_navigation',False)
    c.set_editor_property('generate_overlap_events',False)
    return dict(addedActors=[a.get_path_name()],mesh=mesh.get_path_name(),soil=soil.get_path_name(),
                edgeCm=WEST_EDGE,triangles=data['HedgeBank']['triangles'])


def verify(u,actors,report):
    actor=next(a for a in actors.get_all_level_actors()if a.get_path_name()==report['addedActors'][0]);c=actor.get_component_by_class(u.StaticMeshComponent)
    mesh=c.get_editor_property('static_mesh');require(c.is_visible() and not c.get_editor_property('hidden_in_game')
        and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and mesh.get_path_name()==report['mesh']
        and c.get_material(0).get_path_name()==report['soil'],'Western soil strip differs after reload')
    # Check the compiled render LOD directly (this visual ground has no query
    # collision), including the exact pixels previously showing the sky dome.
    dyn=u.DynamicMesh();_,result=u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(mesh,dyn,
        u.GeometryScriptCopyMeshFromAssetOptions(),u.GeometryScriptMeshReadLOD(lod_type=u.GeometryScriptLODType.RENDER_DATA),False)
    require(result==u.GeometryScriptOutcomePins.SUCCESS,'Cannot read western bank render LOD')
    spatial=next(getattr(u,n)for n in dir(u)if n.startswith('GeometryScript')and hasattr(getattr(u,n),'find_nearest_ray_intersection_with_mesh'))
    _,bvh=spatial.build_bvh_for_mesh(dyn);opts=u.GeometryScriptSpatialQueryOptions()
    def ray(p,d):
        _,hit,_=spatial.find_nearest_ray_intersection_with_mesh(dyn,bvh,p,d,opts)
        require(hit.hit,'Open gap in hedge bank at '+str(p))
        return [round(getattr(hit.hit_position,k),3)for k in 'xyz']
    eye=u.Vector(*NEIGHBOR_EYE);forward=(u.Vector(*NEIGHBOR_TARGET)-eye).normal()
    right=u.Vector(-40.,431.,0.).normal();up=forward.cross(right).normal();s=tan(radians(33.))
    pixels={}
    for x,y in SKY_PIXELS_4K:
        direction=forward+right*(((x+.5)-1920)/1920*s)+up*((1080-(y+.5))/1920*s)
        pixels[str((x,y))]=ray(eye,direction)
    tangent,inward,length=axes();samples=[]
    for station in (2.,37.,180.,460.,770.,1010.,1410.,1780.,2010.,2080.,2190.,length-2.):
        x,y=(WEST_EDGE[0][k]+tangent[k]*station for k in (0,1));normal=u.Vector(*inward,0.)
        for z in (-16.5,-12.,-7.):
            samples.append(ray(u.Vector(x,y,z)-normal*52.,normal))
    return dict(previouslyOpenPixels=pixels,renderCoverageProbes=len(samples),terrainStepHeightCm=13.5)
