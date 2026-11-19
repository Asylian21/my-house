"""Continue mown turf across the obsolete parcel rectangles up to the real garden edges."""
from collections import Counter, defaultdict
from hashlib import blake2s, sha256
from importlib import util
from pathlib import Path
import json
import math
import random
import struct


HERE=Path(__file__).resolve().parent
spec=util.spec_from_file_location('restored_playing_lawn',HERE/'garden-gate-grass-r2.py')
previous=util.module_from_spec(spec); spec.loader.exec_module(previous)
base=previous.base
require=base.require
layout=base.module('garden-wheel-layout')
GATE=base.DATA/'garden-gate-20261118-r2/visual-import-report.json'
GATE_PLAN=base.DATA/'garden-gate-20261118-r2/assets/gate-lawn/placements.json'
TAG='BreziWheelJoinTurf'
FLAGS=('render_in_main_pass','render_in_depth_pass','cast_shadow','visible_in_ray_tracing',
       'affect_distance_field_lighting','affect_dynamic_indirect_lighting')


def noise(x,y):
    return 6.*math.sin(x*.025+y*.034)+4.7*math.sin(x*.046-y*.015)+2.7*math.cos(x*.063+y*.041)


def random_xy(x,y):
    raw=blake2s(struct.pack('<ii',round(x*100),round(y*100)),digest_size=8).digest()
    a,b=struct.unpack('<II',raw)
    return (a+.5)/4294967296.,b%2


def mix(a,b,value):
    return base.wear.smooth(a,b,value)


class Garden:
    def __init__(self,lawn):
        self.hard=[]; self.frame=base.wear.FRAME
        for shape in lawn['exclusions']:
            if shape['id'].split('/')[0] in base.SOURCE_IDS:
                continue
            pts=[(p[0]/10.,-p[1]/10.) for p in shape['polygonSourceMm']]
            self.hard.append((base.box(pts),previous.segments(pts)))
        beds=base.module('garden-greenhouse-beds')
        for x0,y0,x1,y1 in (beds.PAD,beds.APPROACH):
            pts=[self.frame.world_point(x,y)[:2] for x,y in ((x0,y0),(x1,y0),(x1,y1),(x0,y1))]
            self.hard.append((base.box(pts),previous.segments(pts)))

    def soft_ground(self,x,y):
        for bounds,ring in self.hard:
            if base.inside_box(bounds,x,y,6.5) and base.inside_or_near(x,y,ring,6.5):
                return False
        return True

    def area(self,x,y):
        # Entire dune of original narrow margin plants is replaced. Distinct
        # physical edges (terrace, greenhouse/pad, gravel) keep their own roots.
        if not (-1630.<x<1405. and -1390.<y<211.):
            return None,0.
        n=noise(x,y)
        if -1577.<x<-882.5 and -317.<y<183.:
            along=y+40.
            w=(1.-mix(106.+n,196.+n,along)) if along>=0 else (1.-mix(154.+n,256.+n,-along))
            if w:
                return 'Playing',w
        if -1228.<y< -40. and x< -1450.:
            w=(1.-mix(25.+n*.4,63.+n*.8,x+1530.))
            if w:
                return 'West',w
        if y< -1134. and -1548.<x<1398.:
            w=(1.-mix(26.+n*.4,62.+n*.7,y+1200.))
            if w:
                return ('FieldWest' if x< -400. else ('FieldCentre' if x<425. else 'FieldEast')),w
        return None,0.

    def grass_cover(self,x,y):
        west=base.native.hedge_clearance((x,y),self.frame.WEST_FENCE_CM,True)
        rear=base.native.hedge_clearance((x,y),self.frame.FIELD_FENCE_CM,False)
        # The cut grass feathers under the western branches but leaves the dark
        # bank of the field hedge legible. Its measured, irregular inner toe
        # meets the turf at about 104–109 cm from the oblique fence line.
        n=noise(x,y)
        end=1.-mix(1274.+n,1397.+n,x) if y< -1134. else 1.
        return mix(50.+n*.6,76.+n*.55,west)*mix(96.+n*.41,110.+n*.46,rear)*end

    def basal_probability(self,x,y):
        # At this seam the predecessor basal law approached zero on BOTH sides:
        # the old greenhouse radius ended 1.3 m short, while the gate seed taper
        # started from zero on a different rectangle. Continue the registered
        # gate's underlying unscaled short growth to the older garden grass.
        west=1.-mix(-530.,-320.,x)
        hedge_dist=math.hypot(x-self.frame.CENTER_CM[0],y-self.frame.CENTER_CM[1])
        near_house=.52*west
        old=.65*(1.-mix(670.,800.,hedge_dist))*(1.-.34*base.wear.measure(x,y))
        return max(near_house,old)


def add_to_grid(grid,vertices,indices,modify):
    verts=[(x,y,modify(x,y,z)) for x,y,z in vertices]
    for i in range(0,len(indices),3):
        tri=[verts[j] for j in indices[i:i+3]]; a,b,c,d=base.box(tri)
        if c< -1624. or a>1290. or d< -1380. or b>190.:
            continue
        for gx in range(math.floor(a/60),math.floor(c/60)+1):
            for gy in range(math.floor(b/60),math.floor(d/60)+1):
                grid[gx,gy].append(tri)


class Surfaces:
    def __init__(self):
        self.raw=object.__new__(base.Heightfield); self.raw.grid=defaultdict(list)
        mesh=next(m for m in base.read(base.SURFACE)['meshes'] if m['id']=='parcel_outer_raw_soil')
        add_to_grid(self.raw.grid,mesh['verticesCm'],mesh['indices'],layout.vertex_z)
        self.bank=object.__new__(base.Heightfield); self.bank.grid=defaultdict(list)
        mesh=base.module('garden-corner-hedge-bank').geometry()
        add_to_grid(self.bank.grid,mesh['verticesCm'],mesh['indices'],lambda x,y,z:z)

    def elevation(self,x,y):
        return max(-6.5,self.raw.elevation(x,y),self.bank.elevation(x,y))


def selectors():
    initial=base.read(base.R2)['passes'][-1]; gate=base.read(GATE)['passes'][2]
    sel={p:r['master'] for p,r in {**initial['groups'],**initial['basal']}.items()}
    sel.update({p:r['key'] for p,r in gate['groups'].items()})
    return initial,gate,sel


def source_points(lawn,gateplan):
    dropped=set(gateplan['oldRootIndices'])
    for i,r in enumerate(lawn['lawnPlacements']):
        if i not in dropped:
            x,y,z=r['positionCm']; s=r['scale'][0]
            yield 'original','SM_'+r['meshId']+'_LOD0',[x,y,z,r['yawDeg'],s,s,0.,i]
    for k,rows in gateplan['groups'].items():
        if not k.startswith('Base'):
            for r in rows:
                yield 'gate',k,r


def hedge_master(k,index):
    variants=('SM_lawn_photo_0_0_LOD0','SM_lawn_photo_0_1_LOD0','SM_lawn_photo_0_5_LOD0')
    return 'SM_lawn_photo_1_3_LOD0' if 'photo_1_' in k else variants[index%3]


def prepare(output):
    lawn=base.read(base.LAWN); gate=base.read(GATE_PLAN); area=Garden(lawn); surface=Surfaces()
    rand=random.Random(1957119); src=lawn['lawnPlacements']; tiles=defaultdict(list); perimeter=set()
    for i,r in enumerate(src):
        x,y,_=r['positionCm']; cell=math.floor(x/base.TILE),math.floor(y/base.TILE)
        if r['edge']:
            perimeter.add(cell)
        else:
            tiles[cell].append(i)
    pool=[k for k,ids in sorted(tiles.items()) if k not in perimeter and 310<len(ids)<405]
    groups=defaultdict(list); occupied=defaultdict(list); extra=[]; stats=Counter(); sampled={}
    def put(which,k,r):
        groups[which+'|'+k].append(r)
    def basal(which,r):
        x,y=r[:2]; h,v=random_xy(x,y)
        if h<area.basal_probability(x,y):
            put(which,'Base'+str(v),r)
    for origin,k,r in source_points(lawn,gate):
        x,y=r[:2]; zone,w=area.area(x,y)
        if w and not area.soft_ground(x,y):
            w=0.
        # Stochastic re-homing on both sides keeps original spacing in the
        # outer feather. Original ordinary material and three LODs are retained.
        h,_=random_xy(x,y)
        if w<1.:
            occupied[base.root_cell(x,y)].append((x,y))
        if w and (w==1. or stable_pick(x,y)<w):
            stats['old'+('Compact' if '_edge_' in k else 'Regular')]+=1
            if w<1. and '_edge_' not in k and stable_cover(x,y)<area.grass_cover(x,y):
                rr=list(r); rr[2]=round(surface.elevation(x,y),5); put(zone,k if zone=='Playing' else hedge_master(k,r[7]),rr); basal(zone,rr)
            continue
        # Existing roots in the older play area receive basal detail only if the
        # earlier authored layer truly lacks it. Dedup against the actual native
        # basal XY census again before creation, including its float32 rounding.
        if (y<65. and x< -321. and y> -1206 and '_edge_' not in k and h<area.basal_probability(x,y)
                and area.soft_ground(x,y) and stable_cover(x,y)<area.grass_cover(x,y)):
            rr=list(r); rr[2]=round(surface.elevation(x,y),5); extra.append(rr)
    ranges=[(-1580,-320,-875,185),(-1640,-1260,-1445,-34),(-1570,-1380,1400,-1130)]
    dest=set()
    for a,b,c,d in ranges:
        dest.update((i,j) for i in range(math.floor(a/base.TILE),math.floor(c/base.TILE)+1)
                          for j in range(math.floor(b/base.TILE),math.floor(d/base.TILE)+1))
    sequence=sorted(dest); rand.shuffle(sequence)
    for i,j in sequence:
        origin=rand.choice(pool); turns=rand.randrange(4); ct=0
        for idx in tiles[origin]:
            old=src[idx]; x=old['positionCm'][0]-(origin[0]+.5)*base.TILE; y=old['positionCm'][1]-(origin[1]+.5)*base.TILE
            for _ in range(turns): x,y=-y,x
            x+=(i+.5)*base.TILE; y+=(j+.5)*base.TILE
            zone,w=area.area(x,y)
            if w<1. or stable_cover(x,y)>=area.grass_cover(x,y) or not area.soft_ground(x,y) or base.near_roots(occupied,x,y):
                continue
            k='SM_'+old['meshId']+'_LOD0'; scale=old['scale'][0]
            if zone!='Playing':
                k=hedge_master(k,idx)
            rr=[round(x,5),round(y,5),round(surface.elevation(x,y),5),round(old['yawDeg']+turns*90,5),scale,scale,0.,idx]
            put(zone,k,rr); basal(zone,rr); occupied[base.root_cell(x,y)].append((x,y));ct+=1
        if ct: sampled[f'{i},{j}']=[*origin,turns,ct]
    require(stats['oldCompact']>3000 and stats['oldRegular']>6000 and len(groups)>20,'Unexpected private border census')
    path=Path(output)/'assets/wheel-join/placements.json'; path.parent.mkdir(parents=True,exist_ok=True)
    inputs=(Path(__file__),Path(previous.__file__),Path(base.__file__),base.LAWN,base.R2,GATE,GATE_PLAN,base.SURFACE,
            HERE/'garden-wheel-layout.py',HERE/'garden-corner-hedge-bank.py')
    plan=dict(groups=dict(sorted(groups.items())),supplementalBasal=extra,sourceCounts=dict(stats),sourceTiles=sampled,
              dependencies={str(p):base.digest(p) for p in inputs})
    with path.open('w') as f:json.dump(plan,f,separators=(',',':'),allow_nan=False)
    return plan


def stable_pick(x,y):
    # Five-mm quantization is much wider than native float32 round-off. The
    # double-to-float conversion is made explicit to agree on fringe decisions.
    x,y=struct.unpack('<ff',struct.pack('<ff',x,y));a,b=round(x*2.),round(y*2.)
    return ((a*1580030173 ^ b*19349663)&0xffffffff)/4294967296.


def stable_cover(x,y):
    a,b=round(x*10.),round(y*10.)
    return ((a*100081 ^ b*184967)*22937293&0xffffffff)/4294967296.


def read_flags(c):
    return {k:bool(c.get_editor_property(k)) for k in FLAGS}


def restore_detail_lighting(actor,c,report):
    tags=sorted(map(str,actor.get_editor_property('tags'))); before=read_flags(c)
    require('BreziGateGardenTurf' in tags and 'BreziLawnDetail' not in tags and not before['affect_dynamic_indirect_lighting'],
            'Unexpected gate lighting baseline')
    actor.modify(); actor.set_editor_property('tags',tags+['BreziLawnDetail']); c.modify()
    c.set_editor_property('affect_dynamic_indirect_lighting',True)
    report['actorTagChanges'].append(dict(actor=actor.get_path_name(),before=tags,after=sorted(tags+['BreziLawnDetail'])))
    report['renderChanges'].append(dict(actor=actor.get_path_name(),component=c.get_path_name(),
            before=dict(renderFlags=before),after=dict(renderFlags=read_flags(c))))


def spawn(u,actors,patch,mesh,material,label,which,rows):
    basal=which.startswith('Base'); a=actors.spawn_actor_from_class(patch,u.Vector(),u.Rotator()); c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
    a.set_actor_label('Garden lawn | joined '+label); tags=['BreziGenerated','BreziVisualUpgrade20261008',TAG]
    if not basal: tags.append('BreziLawnDetail')
    a.set_editor_property('tags',tags); a.set_actor_enable_collision(False); c.set_mobility(u.ComponentMobility.STATIC)
    c.set_collision_profile_name('NoCollision'); c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    for key in ('can_ever_affect_navigation','generate_overlap_events','cast_shadow','affect_distance_field_lighting','visible_in_ray_tracing'):
        c.set_editor_property(key,False)
    c.set_editor_property('affect_dynamic_indirect_lighting',not basal)
    require(a.set_detail_density_scaling(not basal) and c.set_static_mesh(mesh),'Cannot attach current 3-LOD lawn master')
    c.set_material(0,material); c.set_cull_distances(*(base.native.CULL if basal else (3200,4000)))
    indices=c.add_instances([base.ue_transform(u,r) for r in rows],True,True,False)
    require(list(indices)==list(range(len(rows))),'Missing native grass roots')
    a.synchronize_instance_bounds();return a,c


def positions(c):
    h=sha256()
    for i in range(c.get_instance_count()):
        p=base.native.instance(c,i).translation; h.update(struct.pack('<3f',p.x,p.y,p.z))
    return h.hexdigest()


def reanchor_gate(u,a,c,older,revised,perf):
    count=c.get_instance_count(); values=[perf.instance_value(c,i) for i in range(count)]; edits=[]
    for i,(p,rotation,scale) in enumerate(values):
        x,y,z=p
        if -44.01<y<762.51 and -1565.<x<-875.:
            delta=revised.elevation(x,y)-older.elevation(x,y)
            if abs(delta)>.0001:
                edits.append((i,z+delta))
    if not edits:
        return None,0
    a.modify();c.modify()
    for j,(i,z) in enumerate(edits):
        t=base.native.instance(c,i); pos=t.translation
        t.set_editor_property('translation',u.Vector(pos.x,pos.y,z))
        require(c.update_instance_transform(i,t,True,j==len(edits)-1,True),'Cannot reset a gate lawn root to the receiver')
    a.synchronize_instance_bounds(); after=[perf.instance_value(c,i) for i in range(count)]
    changed=dict(edits)
    for i,(old,new) in enumerate(zip(values,after)):
        if i not in changed:
            require(old==new,'Unaffected gate root moved')
        else:
            require(old[0][:2]==new[0][:2] and abs(new[0][2]-changed[i])<.00005 and
                    all(abs(a-b)<.000002 for a,b in zip(old[2],new[2])) and
                    abs(abs(sum(a*b for a,b in zip(old[1],new[1])))-1.)<.000002,
                    'Regrading changed gate root position or original wheel lean')
    return dict(actor=a.get_path_name(),component=c.get_path_name(),
                before=dict(orderedInstanceTransformsSha256=perf.digest(values)),
                after=dict(orderedInstanceTransformsSha256=perf.digest(after))),len(edits)


def apply(u,actors,output,namespace):
    path=Path(output)/'assets/wheel-join/placements.json';plan=base.read(path) if path.is_file() else prepare(output)
    require(all(base.digest(p)==v for p,v in plan['dependencies'].items()),'Prepared lawn inputs changed')
    report=dict(addedActors=[],bindings=[],actorTagChanges=[],renderChanges=[],groups={},selection={},
                placementsFile=str(path),placementsSha256=base.digest(path),sourceCounts=plan['sourceCounts'])
    initial,gate,sel=selectors();live={a.get_path_name():a for a in actors.get_all_level_actors()}
    require(not any(a.actor_has_tag(TAG) for a in live.values()),'Native garden join already applied')
    area=Garden(base.read(base.LAWN)); clear=base.module('garden-gate-clear'); preserved_basals=[]; meshes={}
    original_height=base.Heightfield(); new_height=layout.GroundHeight(); perf=base.module('performance-optimize')
    report['groundedGateGroups']={}
    actual=Counter(); material=u.load_asset(initial['material']); report['material']=initial['material']; meadow={}
    for actor in live.values():
        name=actor.get_actor_label()
        if name.startswith(('EX_meadow_-1_-1_LawnTuft','EX_meadow_0_-1_LawnTuft')):
            meadow[actor.get_path_name()]=name
    for p,k in {**sel,**meadow}.items():
        actor=live[p];c=actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent); mesh=c.get_editor_property('static_mesh')
        require(mesh and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Unexpected original lawn component')
        other=p in meadow; basal=k.startswith('Base'); remove=[]
        if not other:
            require(mesh.get_path_name()==initial['masters'][k]['mesh'] and mesh.get_num_lods()==3 and c.get_material(0)==material,
                    'Wrong native lawn master '+p)
            meshes[k]=mesh
        if p in gate['groups'] and not basal: restore_detail_lighting(actor,c,report)
        for i in range(c.get_instance_count()):
            v=base.native.instance(c,i).translation; x,y=v.x,v.y; zone,w=area.area(x,y)
            picked=bool(w and (w==1. or stable_pick(x,y)<w) and area.soft_ground(x,y))
            if other:
                # Replace old rural blades only on gardenwards ground at the two
                # exterior heritage borders that we turn into mown lawn.
                picked=picked and zone!='Playing' and stable_cover(x,y)<area.grass_cover(x,y)
            if picked:
                remove.append(i)
            elif basal:
                preserved_basals.append((x,y))
        if remove:
            report['renderChanges'].append(clear.filter_roots(c,actor,remove))
            report['selection'][p]=dict(key=k,count=len(remove))
            key='meadow' if other else ('basal' if basal else ('compact' if '_edge_' in k else 'regular'))
            actual[key]+=len(remove)
        if p in gate['groups']:
            grade,n=reanchor_gate(u,actor,c,original_height,new_height,perf)
            if grade:report['renderChanges'].append(grade)
            report['groundedGateGroups'][p]=dict(corrected=n,remaining=c.get_instance_count(),xyzSha256=positions(c))
    require(len(report['actorTagChanges'])==16 and actual['compact']==plan['sourceCounts']['oldCompact'] and
            actual['regular']==plan['sourceCounts']['oldRegular'],'Native playing lawn original census differs '+str(actual))
    batches=plan['groups']; basals=previous.match_table(preserved_basals+[(r[0],r[1]) for k,rs in batches.items() if '|Base' in k for r in rs])
    for r in plan['supplementalBasal']:
        x,y=r[:2]
        if previous.original_index(x,y,basals) is None:
            _,v=random_xy(x,y); batches.setdefault('PlayingUnderstory|Base'+str(v),[]).append(r)
            basals[math.floor(x),math.floor(y)].append((1,x,y))
    patch=u.load_class(None,'/Script/BreziTwin.BreziVegetationPatch');require(patch,'Missing grass class')
    for key,rs in sorted(batches.items()):
        if not rs: continue
        zone,k=key.split('|');a,c=spawn(u,actors,patch,meshes[k],material,key,k,rs);p=a.get_path_name()
        report['addedActors'].append(p); report['groups'][p]=dict(key=k,zone=zone,count=len(rs),mesh=meshes[k].get_path_name(),
            transforms=base.native.transforms_digest(c),policy=base.native.detail_policy(a,c))
    report['retired']=dict(actual)
    return report


def measurements(turf):
    n=Counter(); basal=Counter(); compact=Counter()
    for x,y,k in turf:
        if not (-1430.<x<-910. and abs(y+40.)<78.):continue
        band=math.floor((y+40.)/6.); out=basal if k.startswith('Base') else (compact if '_edge_' in k else n)
        out[band]+=1
    require(not compact and len(n)==26 and min(n.values())>125,'Weak or compact-sown line across the former lawn boundary')
    density=lambda counter,keys:sum(counter[j] for j in keys)*10000./(520.*6.*len(keys))
    negative=list(range(-12,-4));positive=list(range(4,12)); vals={}
    for name,c in (('normal',n),('basal',basal)):
        a,b=density(c,negative),density(c,positive); vals[name]=[round(a,2),round(b,2)]
        require(a>0 and .82<a/b<1.21,'Different growth density on the two sides of the seam '+str(vals))
    return dict(regularBy6cmBand=dict(n),shortBy6cmBand=dict(basal),compactAtFormerJoin=0,
                comparisonDistanceCm=[24,72],rootsPerM2CentralAndGate=vals)


def perimeter_measurements(turf):
    # These are exposed portions of the obsolete rectangles, established from
    # actual crown triangles. Keep tiny genuine gravel/pad margins out of the
    # horizontal edge comparison, and include the naturally thinning hedge toe.
    counts=defaultdict(Counter);area=Garden(base.read(base.LAWN))
    for x,y,key in turf:
        if key.startswith('Base'):continue
        if -1111.<y<-1007. and abs(x+1530.)<12.:
            name='west';d=x+1530.
        elif -400.<x<1190. and abs(y+1200.)<12.:
            name='field';d=y+1200.
        else:continue
        if not area.soft_ground(x,y) or area.grass_cover(x,y)<.38:continue
        kind='compact' if '_edge_' in key else ('exterior' if d<0 else 'interior')
        counts[name][kind]+=1
    for k in ('west','field'):
        r=counts[k]
        require(r['compact']==0 and min(r['exterior'],r['interior'])>=15,'Obsolete estate border remains '+str(counts))
    return {k:dict(r) for k,r in counts.items()}


def verify(u,actors,report):
    initial,gate,sel=selectors();live={a.get_path_name():a for a in actors.get_all_level_actors()}
    require(base.digest(report['placementsFile'])==report['placementsSha256'],'Lawn transform recipe changed')
    for p,row in report['groundedGateGroups'].items():
        c=live[p].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c.get_instance_count()==row['remaining'] and positions(c)==row['xyzSha256'],'Final gate root positions differ from graded soil')
    for row in report['actorTagChanges']:
        a=live[row['actor']];c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require('BreziLawnDetail' in map(str,a.get_editor_property('tags')) and c.get_editor_property('affect_dynamic_indirect_lighting'),
                'Runtime lighting class missing on retained gate turf')
    for p,r in report['groups'].items():
        a=live[p];c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent); m=c.get_editor_property('static_mesh')
        require(a.actor_has_tag(TAG) and not a.get_actor_enable_collision() and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION
                and not c.get_editor_property('can_ever_affect_navigation') and m.get_path_name()==r['mesh'] and m.get_num_lods()==3
                and c.get_material(0).get_path_name()==report['material'] and c.get_instance_count()==r['count'] and
                base.native.transforms_digest(c)==r['transforms'] and base.native.detail_policy(a,c)==r['policy'],
                'Native joined turf changed '+p)
    sel.update({p:r['key'] for p,r in report['groups'].items()}); turf=[]
    for p,k in sel.items():
        c=live[p].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        for i in range(c.get_instance_count()):
            v=base.native.instance(c,i).translation;turf.append((v.x,v.y,k))
    seam=measurements(turf); fences=perimeter_measurements(turf); rings=base.module('garden-gate-grass-rings').survey(turf)
    return dict(ownThreeLodGroups=len(report['groups']),nativeJoin=seam,hedgeBoundaries=fences,retiredInstances=report['retired'],
                enhancedGateActors=len(report['actorTagChanges']),oldBedAndStoneEdges=len(rings['edges']),
                compactAtOldBedAndStoneEdges=sum(r['compactRootsWithin7_5cm'] for r in rings['edges']))


if __name__=='__main__':
    import sys
    prepared=prepare(sys.argv[1]); print(prepared['sourceCounts'],len(prepared['groups']))
