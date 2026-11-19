"""Continue the garden sward through the vehicle gate across its private entrance apron."""
from collections import Counter, defaultdict
from importlib import util
import math
from pathlib import Path
import random


HERE=Path(__file__).resolve().parent
TAG='BreziWheelApronTurf'
CELL=64.
ROUGH=('EX_grass_-1_0_grass_bermuda_clump_a_12000','EX_grass_-1_0_grass_bermuda_clump_c_12000')


def module(name):
    spec=util.spec_from_file_location(name.replace('-','_'),HERE/(name+'.py'))
    m=util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


grass=module('garden-gate-grass')
frame=module('garden-wheel-layout')
require=grass.require


def stock(output):
    clone=grass.read(Path(output)/'source-clone.json')
    baseline=grass.read(grass.read(clone['packageReceiptPath'])['importReportPath'])
    donor,=[s for s in baseline['passes'] if 'replantedSources' in s and 'planFile' in s]
    require(grass.digest(donor['planFile'])==donor['planSha256'],'Unexpected donor for the entrance turf')
    tiles=defaultdict(list)
    for key,rows in grass.read(donor['planFile'])['groups'].items():
        if not key.startswith('SM_'):
            continue
        # These committed 64-cm samples were rooted well inland before the
        # previous wheel traces began. Their blue-noise spacing is preserved.
        for x,y,z,yaw,s,sz,tilt,_ in rows:
            gx,gy=math.floor(x/CELL),math.floor(y/CELL)
            if -21<=gx<=-16 and 0<=gy<=3 and abs(tilt)<1e-6 and abs(s-sz)<1e-6:
                family,variant=key.split('_')[3:5]
                master='SM_lawn_photo_'+family+'_'+str(int(variant)%3)+'_LOD0'
                tiles[gx,gy].append((x-(gx+.5)*CELL,y-(gy+.5)*CELL,yaw,s,master))
    tiles=[t for _,t in sorted(tiles.items()) if 207<len(t)<260]
    require(len(tiles)>=15,'Insufficient unpressed garden sward windows')
    return donor,tiles


def clearance(x,y):
    gate=frame.gate
    # The soil front edge is the parcel line at 1080 cm. The public strip
    # beyond it, the longitudinal drive pavers and the rail remain untouched.
    west=gate.STREET_PARCEL_CORNER_CM[0]
    limits=min(x-west,-871.-x,y-gate.RAIL_THRESHOLD_CM[3],gate.STREET_PARCEL_CORNER_CM[1]-y)
    l,b,r,t=gate.CABINET_ENVELOPE_XY_CM
    dist_to_box=math.hypot(max(l-x,0.,x-r),max(b-y,0.,y-t))
    return min(limits,dist_to_box)


def source_meshes(u, actors, donor):
    live={a.get_path_name():a for a in actors.get_all_level_actors()}
    names={a.get_actor_label():a for a in live.values()}
    require(not any(a.actor_has_tag(TAG) for a in live.values()),'Entrance apron was already planted')
    refs={}
    for path,s in donor['groups'].items():
        key=s['key']
        if key.startswith('Base') or int(key.split('_')[4])<3:
            a=live[path]
            require(a.actor_has_tag('BreziGateGardenTurf'),'Missing planted donor '+key)
            refs[key]=a
    for label in ROUGH:
        a=names[label]
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        mesh=c.get_editor_property('static_mesh')
        require(mesh.get_name().startswith('PH_grass_bermuda_clump_'),'Unrecognized photographed grass '+label)
        refs[label]=a
    return refs


def mesh_options(u, references):
    result={}
    for key,a in references.items():
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        mesh=c.get_editor_property('static_mesh')
        mats=[c.get_material(i) for i in range(c.get_num_materials())]
        require(mesh and mats and all(mats),'Missing occupied grass materials on '+key)
        b=mesh.get_bounds()
        r=math.hypot(abs(b.origin.x)+b.box_extent.x,abs(b.origin.y)+b.box_extent.y)
        result[key]=(mesh,mats,r)
    return result


def populate(tiles,radii):
    rng=random.Random(437219)
    regular=defaultdict(list); bins=defaultdict(list)
    counts=Counter()
    g=frame.GroundHeight()
    def put(key,x,y,yaw,s,sz):
        regular[key].append((x,y,g.elevation(x,y),yaw,s,sz,0.,0))
    for i in range(-24,-13):
        for j in range(12,17):
            sample=rng.choice(tiles); turn=rng.randrange(4)
            for dx,dy,yaw,s,key in sample:
                for _ in range(turn): dx,dy=-dy,dx
                x,y=(i+.5)*CELL+dx,(j+.5)*CELL+dy
                mask=frame.apron_weight(x,y)
                if mask<=.001 or rng.random()>=mask or clearance(x,y)<=radii[key]*s+.4 or grass.near_roots(bins,x,y):
                    continue
                bins[grass.root_cell(x,y)].append((x,y))
                angle=yaw+turn*90.
                # Unmown shoulders have slightly taller leaf tips. There is
                # no lane, compression, tilt, or paired marks on this frontage.
                put(key,x,y,angle,s,s*(1.+.12*(1.-mask)))
                counts['ordinary']+=1
                if rng.random()<.52:
                    base='Base'+str(rng.randrange(2))
                    if clearance(x,y)>radii[base]*s+.4:
                        put(base,x,y,angle,s,s)
                        counts['basal']+=1
    # The old planned driveway cut off the higher, photographed verge grasses
    # at X=-1315 cm. A few isolated real grass rosettes carry their scale
    # around either side of that obsolete line and toward the unmown road edge.
    # The existing tall vegetation and every public root retain their positions.
    sites=[]
    for _ in range(1600):
        if len(sites)==17: break
        x,y=rng.uniform(-1387.,-904.),rng.uniform(818.,1068.)
        w=frame.apron_weight(x,y)
        side=1.-frame.smooth(-1292.,-1199.+11.*math.sin(y*.035),x)
        outward=frame.smooth(936.,1030.,y)
        stubble=max(.68*side,.65*outward)*(1.-.75*w)
        if rng.random()>=stubble or any(math.hypot(x-a,y-b)<32. for a,b in sites):continue
        key=rng.choice(ROUGH)
        s=rng.uniform(.41,.74)*(.83+.30*(1.-w))
        if clearance(x,y)<=radii[key]*s+2.:continue
        sites.append((x,y));put(key,x,y,rng.uniform(0.,360.),s,s*rng.uniform(.72,.95))
    counts['vergeRosettes']=len(sites)
    require(2600<counts['ordinary']<7300 and 1100<counts['basal']<3800 and counts['vergeRosettes']==17,
            'Unexpected physical coverage on the private apron: '+str(counts))
    return regular,dict(counts)


def apply(u,actors,output,namespace):
    donor,tiles=stock(output)
    refs=source_meshes(u,actors,donor); options=mesh_options(u,refs)
    planted,counts=populate(tiles,{k:v[2] for k,v in options.items()})
    cls=u.load_class(None,'/Script/BreziTwin.BreziVegetationPatch')
    groups={}
    for key,rows in sorted(planted.items()):
        mesh,mats,radius=options[key]
        a=actors.spawn_actor_from_class(cls,u.Vector(),u.Rotator())
        a.set_actor_label('Private gate apron | '+key)
        basal=key.startswith('Base')
        tags=['BreziGenerated','BreziVisualUpgrade20261008',TAG]
        if not basal:
            tags.append('BreziLawnDetail')
        a.set_editor_property('tags',tags)
        a.set_actor_enable_collision(False)
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision');c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        for p in ('can_ever_affect_navigation','generate_overlap_events','cast_shadow','visible_in_ray_tracing',
                  'affect_distance_field_lighting'):
            c.set_editor_property(p,False)
        c.set_editor_property('affect_dynamic_indirect_lighting',not basal)
        require(a.set_detail_density_scaling(not basal) and c.set_static_mesh(mesh),'Cannot plant '+key)
        c.set_cull_distances(*(grass.native.CULL if basal else (3200,4000)))
        for i,m in enumerate(mats):c.set_material(i,m)
        indices=c.add_instances([grass.ue_transform(u,r) for r in rows],True,True,False)
        require(list(indices)==list(range(len(rows))),'Incomplete private entrance lawn')
        a.synchronize_instance_bounds()
        groups[a.get_path_name()]=dict(key=key,donor=refs[key].get_path_name(),component=c.get_path_name(),
            count=len(rows),mesh=mesh.get_path_name(),materials=[m.get_path_name() for m in mats],radiusCm=radius,
            orderedWorldTransformsSha256=grass.native.transforms_digest(c),policy=grass.native.detail_policy(a,c))
    return dict(addedActors=list(groups),groups=groups,renderChanges=[],counts=counts,oldDonorPlan=donor['planSha256'])


def rendered_ground(u,actors,samples):
    """Intersect the actual loaded LOD0 sections under sampled leaf roots."""
    spatial=next(getattr(u,n) for n in dir(u) if n.startswith('GeometryScript')
                 and hasattr(getattr(u,n),'find_nearest_ray_intersection_with_mesh'))
    options=u.GeometryScriptSpatialQueryOptions()
    layers=[]
    for a in actors.get_all_level_actors():
        if not (a.actor_has_tag('DOM_00001') or a.get_actor_label()=='parcel_outer_raw_soil'):
            continue
        c=a.get_component_by_class(u.StaticMeshComponent)
        mesh=c.get_editor_property('static_mesh')
        geometry=u.DynamicMesh()
        _,outcome=u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(
            mesh,geometry,u.GeometryScriptCopyMeshFromAssetOptions(),
            u.GeometryScriptMeshReadLOD(lod_type=u.GeometryScriptLODType.RENDER_DATA),False)
        require(outcome==u.GeometryScriptOutcomePins.SUCCESS,'Cannot read native gate soil faces')
        _,bvh=spatial.build_bvh_for_mesh(geometry)
        layers.append((c.get_world_transform(),geometry,bvh,a.get_actor_label()))
    require(len(layers)==2,'Expected the actual private soil and flat parcel receivers')
    errors=[];top=Counter()
    for x,y,z in samples:
        hits=[]
        for transform,geometry,bvh,label in layers:
            start=transform.inverse_transform_location(u.Vector(x,y,30.))
            direction=transform.inverse_transform_location(u.Vector(x,y,-30.))-start
            _,hit,_=spatial.find_nearest_ray_intersection_with_mesh(geometry,bvh,start,direction,options)
            if hit.hit:
                hits.append((transform.transform_location(hit.hit_position).z,label))
        require(hits,'No rendered soil beneath native apron at '+str((x,y)))
        actual,label=max(hits);errors.append(abs(actual-z));top[label]+=1
    require(max(errors)<.12,'Apron roots miss their uppermost rendered soil: '+str(max(errors)))
    return dict(sampledRoots=len(samples),maxRenderTriangleGradeErrorCm=max(errors),uppermostSurfaces=dict(top))


def verify(u,actors,report):
    live={a.get_path_name():a for a in actors.get_all_level_actors() if a.actor_has_tag(TAG)}
    require(set(live)==set(report['groups'])==set(report['addedActors']),'Saved private apron actor census changed')
    grade=frame.GroundHeight()
    contacts=[];clearances=[];depths=[];tracks=[];samples=[]
    bands=[(799.,849.),(849.,899.),(899.,949.),(949.,999.),(999.,1049.),(1049.,1079.)]
    measured=Counter()
    for path,a in live.items():
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent); r=report['groups'][path]
        require(c and c.get_path_name()==r['component'] and c.get_instance_count()==r['count']
                and c.get_editor_property('static_mesh').get_path_name()==r['mesh']
                and [c.get_material(i).get_path_name() for i in range(c.get_num_materials())]==r['materials']
                and grass.native.transforms_digest(c)==r['orderedWorldTransformsSha256']
                and grass.native.detail_policy(a,c)==r['policy']
                and a.actor_has_tag('BreziLawnDetail')==(not r['key'].startswith('Base'))
                and bool(c.get_editor_property('affect_dynamic_indirect_lighting'))==(not r['key'].startswith('Base'))
                and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION
                and not c.get_editor_property('can_ever_affect_navigation'),'Private apron component changed '+path)
        for i in range(c.get_instance_count()):
            t=grass.native.instance(c,i)
            p=t.translation
            contacts.append(abs(p.z-grade.elevation(p.x,p.y)))
            clearances.append(clearance(p.x,p.y)-r['radiusCm']*max(t.scale3d.x,t.scale3d.y))
            depths.append(p.y)
            if r['key'].startswith('SM_') and -1270.<p.x< -925.:
                for lo,hi in bands:
                    if lo<=p.y<hi:
                        measured[lo]+=1
                        break
            if i%max(1,r['count']//12)==0:
                samples.append((p.x,p.y,p.z))
            tracks.append(frame.track_weight(p.x,p.y))
    require(max(contacts)<.015 and min(clearances)>.36 and max(tracks)==0.,
            'Apron leaf or root crosses its private clearance or has lost its supporting soil')
    densities=[measured[lo]*10000./(345.*(hi-lo)) for lo,hi in bands]
    require(densities[0]>420. and .83<densities[1]/densities[0]<1.13 and
            densities[1]>densities[2]>densities[3]>densities[4]>densities[5],
            'The private apron no longer grades away from the rail')
    return dict(groups=len(live),roots=len(contacts),counts=report['counts'],minYcm=min(depths),maxYcm=max(depths),
                regularRootsPerSquareMetre=[dict(yCm=[lo,hi],density=round(d,2)) for (lo,hi),d in zip(bands,densities)],
                maxRootGradeErrorCm=max(contacts),minLeafEnvelopeClearanceCm=min(clearances),outsideWheelWeight=max(tracks),
                nativeSurfaceContact=rendered_ground(u,actors,samples))
