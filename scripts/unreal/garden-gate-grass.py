"""Restore the private west lawn with the installed, three-LOD mown grass population."""
from collections import Counter, defaultdict
from hashlib import sha256
from importlib import util
import json
import math
from pathlib import Path
import random


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DATA = ROOT / 'output/unreal'
LAWN = DATA / 'exterior-lawn-photo-integration-20261001-r1/lawn-natural-plan.json'
GARDEN = DATA / 'exterior-garden-20260926-r4/garden-plan.json'
SURFACE = DATA / 'rural-context-20260923-r4/geometry/rural-context-geometry.json'
R2 = DATA / 'garden-natural-20261118-r2/visual-import-report.json'
TAG = 'BreziGateGardenTurf'
TILE = 80.
WEST_TOE = 76.
SOURCE_IDS = tuple('DOM_'+str(i).zfill(5) for i in range(1961,1966))
MEADOW = {f'EX_meadow_-1_{tile}_LawnTuft{v}' for tile in (-1,0) for v in range(4)}


def module(name):
    spec = util.spec_from_file_location(name.replace('-','_'), HERE/(name+'.py'))
    value = util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


layout = module('garden-gate-layout')
native = module('garden-natural-grass-native')
wear = module('garden-natural-wear-r2')
require = native.require


def digest(path):
    with Path(path).open('rb') as f:
        return sha256(f.read()).hexdigest()


def read(path):
    with Path(path).open() as f:
        return json.load(f)


def box(points):
    return (min(p[0] for p in points),min(p[1] for p in points),
            max(p[0] for p in points),max(p[1] for p in points))


def inside_box(b,x,y,pad=0.):
    return b[0]-pad<=x<=b[2]+pad and b[1]-pad<=y<=b[3]+pad


def edges(triangles):
    top = max(p[2] for tri in triangles for p in tri)
    counts=Counter()
    for tri in triangles:
        if all(abs(p[2]-top)<.01 for p in tri):
            xy=[tuple(p[:2]) for p in tri]
            for a,b in zip(xy,xy[1:]+xy[:1]):
                counts[tuple(sorted((a,b)))]+=1
    return [pair for pair,n in counts.items() if n==1]


def inside_or_near(x,y,ring,pad):
    inside=False
    for (ax,ay),(bx,by) in ring:
        dx,dy=bx-ax,by-ay
        if (ay>y)!=(by>y) and x<ax+(y-ay)*dx/dy:
            inside=not inside
        if min(ax,bx)-pad<=x<=max(ax,bx)+pad and min(ay,by)-pad<=y<=max(ay,by)+pad:
            t=min(1.,max(0.,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)))
            if (x-ax-t*dx)**2+(y-ay-t*dy)**2<=pad**2:
                return True
    return inside


class Domain:
    def __init__(self):
        p=read(GARDEN)
        faces={**p['sourceStepTrianglesCm'],'DOM_01965':p['sourceMulchTrianglesCm']['DOM_01965']}
        require(set(faces)==set(SOURCE_IDS),'Unexpected western bed or step polygons')
        self.footprints={}
        for key,triangles in faces.items():
            ring=edges(triangles)
            require(len(ring)==(7 if key=='DOM_01965' else 4),'Invalid top perimeter for '+key)
            self.footprints[key]=(box([p for edge in ring for p in edge]),ring)
        self.boxes=[*[(key,(b[0]-5,b[1]-5,b[2]+5,b[3]+5)) for key,(b,_) in self.footprints.items()],
                    ('gateCorridor',(layout.west_fence_x(-44.)+WEST_TOE,-44.,
                                     layout.GARAGE_WEST_WALL_X_CM,layout.GARDEN_ENTRY_Y_CM))]

    def corridor(self,x,y):
        return min(x-layout.west_fence_x(y)-WEST_TOE,layout.GARAGE_WEST_WALL_X_CM-x,
                   layout.GARDEN_ENTRY_Y_CM-y)

    def region(self,x,y):
        # Four centimetres into the original surface interlace the new roots with
        # compact old boundary tufts. The centerline packing rejects duplicates.
        if y>=layout.PRIVATE_STRIP_MIN_Y_CM-4 and self.corridor(x,y)>0.:
            return 'gateCorridor'
        for key,(b,ring) in self.footprints.items():
            if inside_box(b,x,y,5.) and inside_or_near(x,y,ring,5.):
                return key
        return None


class Heightfield:
    def __init__(self):
        mesh=next(m for m in read(SURFACE)['meshes'] if m['id']=='parcel_outer_raw_soil')
        self.grid=defaultdict(list)
        indices=mesh['indices']; vertices=mesh['verticesCm']
        for i in range(0,len(indices),3):
            tri=[vertices[j] for j in indices[i:i+3]]
            a,b,c,d=box(tri)
            if c< -1570 or a> -875 or d< -50 or b>763:
                continue
            for gx in range(math.floor(a/60),math.floor(c/60)+1):
                for gy in range(math.floor(b/60),math.floor(d/60)+1):
                    self.grid[gx,gy].append(tri)

    def elevation(self,x,y):
        for a,b,c in self.grid.get((math.floor(x/60),math.floor(y/60)),()):
            dx,dy=x-a[0],y-a[1]; bx,by=b[0]-a[0],b[1]-a[1]; cx,cy=c[0]-a[0],c[1]-a[1]
            determinant=bx*cy-by*cx
            if abs(determinant)<1e-7:
                continue
            u=(dx*cy-dy*cx)/determinant; v=(bx*dy-by*dx)/determinant
            if min(u,v,1.-u-v)>-1e-7:
                return a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])
        return layout.GROUND_Z_CM


def root_cell(x,y):
    return math.floor(x/2.),math.floor(y/2.)


def near_roots(index,x,y):
    i,j=root_cell(x,y)
    return any((x-a)**2+(y-b)**2<2.**2 for di in (-1,0,1) for dj in (-1,0,1)
               for a,b in index.get((i+di,j+dj),()))


def prepare(output):
    """Compile native placements using the photographed R2 source roots, in world cm."""
    domain=Domain(); ground=Heightfield(); lawn=read(LAWN); rng=random.Random(17471983)
    source_rows=lawn['lawnPlacements']; tiles=defaultdict(list); boundary=set(); occupied=defaultdict(list)
    for idx,row in enumerate(source_rows):
        x,y,_=row['positionCm']; cell=math.floor(x/TILE),math.floor(y/TILE)
        if row['edge']:
            boundary.add(cell)
        else:
            tiles[cell].append(idx)
        if any(inside_box(b,x,y,3.) for _,b in domain.boxes):
            occupied[root_cell(x,y)].append((x,y))
    # Whole 0.64-m² windows from the installed population retain actual blue-
    # noise spacing, plant age, scale, height and yaw composition, down to 2 cm.
    pools=[k for k,ids in sorted(tiles.items()) if k not in boundary and 310<len(ids)<405]
    require(len(pools)>100 and len(source_rows)==102011,'Unexpected R2 lawn source population')
    dest_cells=set()
    for _,(l,b,r,t) in domain.boxes:
        dest_cells.update((i,j) for i in range(math.floor(l/TILE),math.floor(r/TILE)+1)
                          for j in range(math.floor(b/TILE),math.floor(t/TILE)+1))
    groups=defaultdict(list); totals=Counter(); src_for_tile={}; example={}; track=Counter()
    tile_order=sorted(dest_cells); rng.shuffle(tile_order)
    for i,j in tile_order:
        source=rng.choice(pools); turns=rng.randrange(4)
        used=False
        for idx in tiles[source]:
            row=source_rows[idx]; ox,oy,_=row['positionCm']
            x=ox-(source[0]+.5)*TILE; y=oy-(source[1]+.5)*TILE
            for _ in range(turns):
                x,y=-y,x
            x+=(i+.5)*TILE; y+=(j+.5)*TILE
            key=domain.region(x,y)
            if not key or near_roots(occupied,x,y):
                continue
            wheel=layout.track_weight(x,y) if key=='gateCorridor' else 0.
            # Original prototypes conservatively enclose each R2 ribbon at all
            # LODs. Include the forward shift of tilted tips at the physical edges.
            if key=='gateCorridor' and domain.corridor(x,y)<=row['radiusCm']+1.0:
                continue
            occupied[root_cell(x,y)].append((x,y)); used=True
            z=ground.elevation(x,y); s=row['scale'][0]; yaw=row['yawDeg']+turns*90
            # A coherent world X tilt carries the leaves in the -Y direction of
            # entry. Sink the low side into the turf so every root stays planted.
            radians=math.radians((4.5+2.0*rng.random())*wheel)
            sink=(row['radiusCm']*math.sin(radians)+.06*wheel)
            zscale=1.-wheel*(.13+.055*rng.random())
            transform=[round(x,5),round(y,5),round(z-sink,5),round(yaw,5),s,round(s*zscale,6),round(radians,7),idx]
            master='SM_'+row['meshId']+'_LOD0'; groups[master].append(transform)
            totals[key]+=1; example.setdefault(key,dict(sourceIndex=idx,sourceCm=row['positionCm'],destinationCm=transform[:3]))
            if wheel>.45:
                track['left' if x<layout.GATE_CENTER_CM[0] else 'right']+=1
            if key=='gateCorridor':
                # Retain a short basal cover on Performance, rising gradually
                # from the inherited turf at the southern end of the new strip.
                probability=.52*wear.smooth(-43.,95.,y)
            else:
                d=math.hypot(x-wear.FRAME.CENTER_CM[0],y-wear.FRAME.CENTER_CM[1])
                probability=.65*(1.-wear.smooth(670.,800.,d))*(1.-.34*wear.measure(x,y))
            if rng.random()<probability:
                groups['Base'+str(rng.randrange(2))].append(transform)
        if used:
            src_for_tile[f'{i},{j}']=[*source,turns]
    require(set(totals)==set(SOURCE_IDS)|{'gateCorridor'} and min(totals.values())>100 and
            23500<totals['gateCorridor']<32500 and min(track.values())>200 and len(track)==2,
            'Gate infill bounds/density differ: '+str(totals))
    p=Path(output)/'assets'/'gate-lawn'; p.mkdir(exist_ok=True,parents=True)
    plan={'schema':1,'sources':{str(src):digest(src) for src in (LAWN,GARDEN,SURFACE,R2,HERE/'garden-gate-layout.py',Path(__file__))},
          'sourceRootCount':len(source_rows),'sampledSourceTiles':src_for_tile,'sourceAndDestinationExamples':example,
          'regionCounts':dict(totals),'pressedRoots':dict(track),'groups':dict(sorted(groups.items()))}
    with (p/'placements.json').open('w') as f:
        json.dump(plan,f,separators=(',',':'),allow_nan=False)
    return plan


def trim_meadow(u,actors,domain):
    """Retire only meadow instances superseded by the newly managed private lawn."""
    perf=module('performance-optimize'); changes=[]; proof={}
    for actor in actors.get_all_level_actors():
        if actor.get_actor_label() not in MEADOW:
            continue
        c=actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(c and c.get_editor_property('static_mesh').get_name().startswith('LawnTuft'),
                'Unexpected native meadow master '+actor.get_actor_label())
        count=c.get_instance_count(); removed={}
        for i in range(count):
            p=native.instance(c,i).translation
            if domain.region(p.x,p.y)=='gateCorridor':
                removed[i]=[p.x,p.y,p.z]
        if not removed:
            continue
        before=[perf.instance_value(c,i) for i in range(count)]
        # HISM removal can change the ordering of survivors via swap removal.
        # Their entire original transforms, including scale and yaw, must persist.
        survivors=Counter(perf.digest(v) for i,v in enumerate(before) if i not in removed)
        actor.modify(); c.modify(); require(c.remove_instances(sorted(removed,reverse=True)),'Native meadow cut failed')
        actor.synchronize_instance_bounds()
        after=[perf.instance_value(c,i) for i in range(c.get_instance_count())]
        require(Counter(perf.digest(v) for v in after)==survivors,'An unrelated meadow instance moved')
        path=actor.get_path_name()
        changes.append(dict(actor=path,component=c.get_path_name(),before=dict(instanceCount=count,
                            orderedInstanceTransformsSha256=perf.digest(before)),after=dict(instanceCount=len(after),
                            orderedInstanceTransformsSha256=perf.digest(after))))
        proof[path]=dict(label=actor.get_actor_label(),removedWorldCm=removed,remaining=len(after))
    require(4<=len(proof)<=8 and sum(len(v['removedWorldCm']) for v in proof.values())>500,'Missing original gate meadow')
    return changes,proof


def ue_transform(u,row):
    x,y,z,yaw,s,sz,tilt,_=row
    h=math.radians(yaw)*.5; sy,cy=math.sin(h),math.cos(h)
    st,ct=math.sin(tilt*.5),math.cos(tilt*.5)
    # World tilt after original per-tuft yaw: qx(tilt) * qz(yaw).
    t=u.Transform(); t.set_editor_property('translation',u.Vector(x,y,z))
    t.set_editor_property('rotation',u.Quat(st*cy,-st*sy,ct*sy,ct*cy))
    t.set_editor_property('scale3d',u.Vector(s,s,sz))
    return t


def apply(u,actors,output,namespace):
    output=Path(output); target=output/'assets'/'gate-lawn'/'placements.json'
    plan=read(target) if target.is_file() else prepare(output)
    require(all(digest(p)==h for p,h in plan['sources'].items()),'Grass source changed since preparation')
    donor=read(R2)['passes'][-1]; live={a.get_path_name():a for a in actors.get_all_level_actors()}
    require(not any(a.actor_has_tag(TAG) for a in live.values()),'Gate lawn already applied')
    require(len(donor['groups'])==40 and sum(r['count'] for r in donor['groups'].values())==plan['sourceRootCount'],
            'Unexpected donor turf census')
    material=u.load_asset(donor['material'])
    meshes={}; source_actor={}
    for path,r in {**donor['groups'],**donor['basal']}.items():
        c=live[path].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        key=r['master']; mesh=c.get_editor_property('static_mesh')
        require(mesh and mesh.get_path_name()==donor['masters'][key]['mesh'] and mesh.get_num_lods()==3 and
                c.get_material(0)==material and c.get_instance_count()==r['count'], 'Incompatible installed R2 source '+path)
        meshes[key]=mesh; source_actor[key]=path
    changes,trimmed=trim_meadow(u,actors,Domain())
    patch=u.load_class(None,'/Script/BreziTwin.BreziVegetationPatch'); require(patch,'Missing native lawn HISM class')
    report={k:plan[k] for k in ('sources','sourceRootCount','sourceAndDestinationExamples','regionCounts','pressedRoots')}
    report.update({'bindings':[],'renderChanges':changes,'addedActors':[],'trimmedMeadow':trimmed,'groups':{},
                   'planFile':str(target),'planSha256':digest(target),'material':material.get_path_name()})
    for key,rows in plan['groups'].items():
        basal=key.startswith('Base'); a=actors.spawn_actor_from_class(patch,u.Vector(),u.Rotator())
        a.set_actor_label('West garden | '+key.replace('SM_lawn_photo_','mown ').replace('_LOD0',''))
        a.set_editor_property('tags',['BreziGenerated','BreziVisualUpgrade20261008',TAG]); a.set_actor_enable_collision(False)
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC); c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        for prop in ('can_ever_affect_navigation','generate_overlap_events','cast_shadow','visible_in_ray_tracing',
                     'affect_distance_field_lighting','affect_dynamic_indirect_lighting'):
            c.set_editor_property(prop,False)
        require(a.set_detail_density_scaling(not basal),'Cannot establish native lawn density class')
        require(c.set_static_mesh(meshes[key]),'Could not bind installed lawn master')
        c.set_material(0,material); c.set_cull_distances(*(native.CULL if basal else (3200,4000)))
        added=c.add_instances([ue_transform(u,row) for row in rows],True,True,False)
        require(list(added)==list(range(len(rows))),'Incomplete native lawn infill '+key)
        a.synchronize_instance_bounds(); path=a.get_path_name(); report['addedActors'].append(path)
        report['groups'][path]=dict(key=key,count=len(rows),sourceActor=source_actor[key],mesh=meshes[key].get_path_name(),
                                    boundsCm=[list(map(min,zip(*(r[:3] for r in rows)))),list(map(max,zip(*(r[:3] for r in rows))))],
                                    orderedWorldTransformsSha256=native.transforms_digest(c),policy=native.detail_policy(a,c))
    return report


def verify(u,actors,report):
    live={a.get_path_name():a for a in actors.get_all_level_actors()}; perf=module('performance-optimize')
    require(digest(report['planFile'])==report['planSha256'],'Native infill source transforms changed')
    for path,r in report['groups'].items():
        a=live[path]; c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent); m=c.get_editor_property('static_mesh')
        require(a.actor_has_tag(TAG) and not a.get_actor_enable_collision() and m.get_path_name()==r['mesh'] and
                m.get_num_lods()==3 and c.get_material(0).get_path_name()==report['material'] and
                c.get_instance_count()==r['count'] and native.transforms_digest(c)==r['orderedWorldTransformsSha256'] and
                native.detail_policy(a,c)==r['policy'] and not c.get_editor_property('can_ever_affect_navigation') and
                c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Reloaded native grass differs '+path)
    for row in report['renderChanges']:
        c=live[row['actor']].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        count=c.get_instance_count(); values=[perf.instance_value(c,i) for i in range(count)]
        require(c.get_path_name()==row['component'] and count==row['after']['instanceCount'] and
                perf.digest(values)==row['after']['orderedInstanceTransformsSha256'],'A saved meadow subset changed')
    return dict(verifiedGroups=len(report['groups']), verifiedRoots=sum(report['regionCounts'].values()),
                verifiedBasal=sum(r['count'] for r in report['groups'].values() if r['key'].startswith('Base')),
                verifiedMeadowRemovals=sum(len(r['removedWorldCm']) for r in report['trimmedMeadow'].values()),
                pressedLeftAndRight=report['pressedRoots'])


if __name__=='__main__':
    import sys
    plan=prepare(sys.argv[1]); print(plan['regionCounts'],plan['pressedRoots'],{k:len(v) for k,v in plan['groups'].items()})
