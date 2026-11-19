"""Replant one continuous mown area across the former western bed and all four stepping stones."""
from collections import Counter, defaultdict
from importlib import util
from pathlib import Path
import json
import math
import random


HERE=Path(__file__).resolve().parent
spec=util.spec_from_file_location('gate_first_sowing',HERE/'garden-gate-grass.py')
base=util.module_from_spec(spec)
spec.loader.exec_module(base)
R1_PLAN=base.DATA/'garden-gate-20261118/assets/gate-lawn/placements.json'
require=base.require


def hull(points):
    def cross(a,b,c):
        return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    def half(seq):
        out=[]
        for p in seq:
            while len(out)>1 and cross(out[-2],out[-1],p)<=0:
                out.pop()
            out.append(p)
        return out[:-1]
    pts=sorted(set(points))
    return half(pts)+half(reversed(pts))


def segments(polygon):
    return list(zip(polygon,polygon[1:]+polygon[:1]))


def distance_to_edges(x,y,ring):
    best=float('inf')
    for (ax,ay),(bx,by) in ring:
        vx,vy=bx-ax,by-ay; norm=vx*vx+vy*vy
        t=min(1.,max(0.,((x-ax)*vx+(y-ay)*vy)/norm)) if norm else 0.
        best=min(best,(x-ax-t*vx)**2+(y-ay-t*vy)**2)
    return math.sqrt(best)


class PlayingLawn:
    def __init__(self,source):
        obsoletes=base.Domain().footprints
        outline=hull([p for _,ring in obsoletes.values() for seg in ring for p in seg])
        self.ring=segments(outline); l,b,r,t=base.box(outline)
        self.box=(l-100,b-100,r+100,t+100); self.hard=[]
        for f in source['exclusions']:
            if f['id'].split('/')[0] in obsoletes:
                continue
            pts=[(p[0]/10.,-p[1]/10.) for p in f['polygonSourceMm']]; a=base.box(pts)
            if l-130<=a[2] and a[0]<=r+130 and b-130<=a[3] and a[1]<=t+130:
                self.hard.append((a,segments(pts)))

    def weight(self,x,y):
        if not base.inside_box(self.box,x,y) or y>=-47.:
            return 0.
        exterior=0. if base.inside_or_near(x,y,self.ring,0.) else distance_to_edges(x,y,self.ring)
        irregular=6.*math.sin(x*.033+y*.021)+4.*math.sin(y*.046-x*.014)+2.*math.cos(x*.057+y*.071)
        w=1.-base.wear.smooth(32.+irregular,81.+irregular,exterior)
        if w:
            # Preserve root envelopes at retained hardscape and the private gate
            # transition. Densities at these physical edges are independently authored.
            w*=base.wear.smooth(0.,15.,-47.-y)
            for bb,ring in self.hard:
                if base.inside_box(bb,x,y,24.):
                    if base.inside_or_near(x,y,ring,0.):
                        return 0.
                    w*=base.wear.smooth(10.,24.,distance_to_edges(x,y,ring))
        return w


def ready():
    return base.module('garden-gate-grass-rings')


def prepare(output):
    original=base.read(R1_PLAN); donor=base.read(base.LAWN); rows=donor['lawnPlacements']
    require(all(base.digest(k)==v for k,v in original['sources'].items()),'Frozen gate or turf source changed')
    ground=base.Domain(); area=PlayingLawn(donor); bounds=area.box
    rng=random.Random(3837451); sources=defaultdict(list); source_edges=set(); occupied=defaultdict(list)
    dropped=[]; fringe=[]; groups=defaultdict(list); counts=Counter(); examples={}; cells={}
    # Reuse every single R1 gate position and pressure transform byte for byte.
    for master,values in original['groups'].items():
        groups[master]=[r for r in values if not base.inside_box(bounds,r[0],r[1]) or ground.region(*r[:2])=='gateCorridor']
    gate_count=sum(len(v) for k,v in groups.items() if not k.startswith('Base'))
    require(gate_count==original['regionCounts']['gateCorridor'],'Unexpected gate or earlier foot planting overlap')
    counts['gateCorridor']=gate_count; examples['gateCorridor']=original['sourceAndDestinationExamples']['gateCorridor']
    for idx,r in enumerate(rows):
        x,y,_=r['positionCm']; cell=math.floor(x/base.TILE),math.floor(y/base.TILE)
        if r['edge']:
            source_edges.add(cell)
        else:
            sources[cell].append(idx)
        if not base.inside_box(bounds,x,y,3.):
            continue
        w=area.weight(x,y)
        if not w or (w<1. and rng.random()>=w):
            occupied[base.root_cell(x,y)].append((x,y)); continue
        dropped.append(idx)
        if w<1.:
            # Keep existing blue-noise centers in the feather, changing only a
            # stochastic subset of leaf shapes. This preserves local grass density.
            fringe.append(idx); occupied[base.root_cell(x,y)].append((x,y))
    pools=[k for k,v in sorted(sources.items()) if k not in source_edges and 310<len(v)<405]
    beds=base.module('garden-greenhouse-beds'); oldnative=base.module('garden-natural-grass-native-r2')
    radius=base.read(base.R2)['passes'][-1]['basalRadiusCm']; height=base.Heightfield()
    prior_base=Counter(); newinfo=[]
    def add(x,y,src,angle,region):
        row=rows[src]; m='SM_'+row['meshId']+'_LOD0'; s=row['scale'][0]; z=height.elevation(x,y)
        v=[round(x,5),round(y,5),round(z,5),round(angle,5),s,s,0.,src]; groups[m].append(v)
        base_id=oldnative.basal_choice(x,y,s,None,beds.PAD,beds.APPROACH,radius)
        if base_id is not None:
            name='Base'+str(base_id); groups[name].append(v); prior_base[name]+=1
        counts[region]+=1; examples.setdefault(region,dict(sourceIndex=src,sourceCm=row['positionCm'],destinationCm=v[:3]));newinfo.append((x,y,m))
    for idx in fringe:
        x,y,_=rows[idx]['positionCm']; source=rng.choice(sources[rng.choice(pools)])
        add(x,y,source,rows[source]['yawDeg']+rng.randrange(4)*90.,'playingLawnFeather')
    tile_order=[(i,j) for i in range(math.floor(bounds[0]/base.TILE),math.floor(bounds[2]/base.TILE)+1)
                for j in range(math.floor(bounds[1]/base.TILE),math.floor(bounds[3]/base.TILE)+1)]
    rng.shuffle(tile_order)
    for i,j in tile_order:
        key=rng.choice(pools); turns=rng.randrange(4); used=False
        for idx in sources[key]:
            r=rows[idx]; x=r['positionCm'][0]-(key[0]+.5)*base.TILE; y=r['positionCm'][1]-(key[1]+.5)*base.TILE
            for _ in range(turns):
                x,y=-y,x
            x+=(i+.5)*base.TILE; y+=(j+.5)*base.TILE
            if area.weight(x,y)<1. or base.near_roots(occupied,x,y):
                continue
            occupied[base.root_cell(x,y)].append((x,y)); used=True
            add(x,y,idx,r['yawDeg']+turns*90,'playingLawnCore')
        if used:
            cells[f'{i},{j}']=[*key,turns]
    require(5000<counts['playingLawnCore']<20000 and len(fringe)>500 and len(dropped)>5000,
            'Unexpected replanting coverage '+str(counts))
    removed=set(dropped); survey=ready()
    turf=((r['positionCm'][0],r['positionCm'][1],'SM_'+r['meshId']+'_LOD0') for i,r in enumerate(rows) if i not in removed)
    # The independent source audit also includes basal leaf centers at the same
    # original R2 hash/position as the regular tufts; compact roots carry no basal.
    all_turf=list(turf)
    for i,r in enumerate(rows):
        x,y,_=r['positionCm']
        if i in removed or r['edge'] or not base.inside_box(bounds,x,y):
            continue
        which=oldnative.basal_choice(x,y,r['scale'][0],None,beds.PAD,beds.APPROACH,radius)
        if which is not None:
            all_turf.append((x,y,'Base'+str(which)))
    all_turf.extend((r[0],r[1],k) for k,vs in groups.items() for r in vs)
    proof=survey.survey(all_turf)
    sources_json={**original['sources'],str(R1_PLAN):base.digest(R1_PLAN)}
    for path in (Path(__file__),Path(survey.__file__),HERE/'garden-natural-grass-native-r2.py',HERE/'garden-gate-clear.py'):
        sources_json[str(path)]=base.digest(path)
    old_xy=[[rows[i]['positionCm'][0],rows[i]['positionCm'][1]] for i in dropped]
    plan={'schema':2,'sources':sources_json,'sourceRootCount':len(rows),'pressedRoots':original['pressedRoots'],
          'sourceAndDestinationExamples':examples,'regionCounts':dict(counts),'groups':dict(sorted(groups.items())),
          'sampledSourceTiles':cells,'oldRootIndices':dropped,'oldRootXYCm':old_xy,'sourceRingSurvey':proof,
          'compactRemoved':sum(rows[i]['edge'] for i in dropped),'basalDistribution':dict(prior_base)}
    p=Path(output)/'assets/gate-lawn/placements.json'; p.parent.mkdir(parents=True,exist_ok=True)
    with p.open('w') as f:
        json.dump(plan,f,separators=(',',':'),allow_nan=False)
    return plan


def match_table(points):
    by_cell=defaultdict(list)
    for i,(x,y) in enumerate(points):
        by_cell[math.floor(x),math.floor(y)].append((i,x,y))
    return by_cell


def original_index(x,y,by_cell):
    # HISM stores float32 centroids; the authoring plan kept five decimals. Check
    # neighbouring one-cm bins only at their edges to retain exact source identity.
    ix,iy=math.floor(x),math.floor(y)
    xs=(ix-1,ix) if x-ix<.002 else ((ix,ix+1) if x-ix>.998 else (ix,))
    ys=(iy-1,iy) if y-iy<.002 else ((iy,iy+1) if y-iy>.998 else (iy,))
    for gx in xs:
        for gy in ys:
            for o,ox,oy in by_cell.get((gx,gy),()):
                if abs(ox-x)<.002 and abs(oy-y)<.002:
                    return o
    return None


def apply(u,actors,output,namespace):
    p=Path(output)/'assets/gate-lawn/placements.json'; plan=base.read(p) if p.is_file() else prepare(output)
    require(plan['schema']==2,'Expected continuous western lawn source')
    # Validate all original master identities before any of their centers change.
    report=base.apply(u,actors,output,namespace); original=base.read(base.R2)['passes'][-1]
    census={a.get_path_name():a for a in actors.get_all_level_actors()}; chosen=match_table(plan['oldRootXYCm'])
    clear=base.module('garden-gate-clear'); seen=set(); trimmed={}; basal_count=0; compact_count=0
    for path,row in {**original['groups'],**original['basal']}.items():
        a=census[path]; c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent); remove=[]
        for i in range(c.get_instance_count()):
            position=base.native.instance(c,i).translation; old=original_index(position.x,position.y,chosen)
            if old is not None:
                remove.append(i)
                if path in original['groups']:
                    require(old not in seen,'Original lawn root matched twice'); seen.add(old)
        if not remove:
            continue
        key=row['master']; n=len(remove)
        if key.startswith('Base'):
            basal_count+=n
        elif '_edge_' in key:
            compact_count+=n
        change=clear.filter_roots(c,a,remove)
        report['renderChanges'].append(change)
        trimmed[path]=dict(sourceMaster=key,count=n,originalIndices=remove)
    require(len(seen)==len(plan['oldRootXYCm']) and compact_count==plan['compactRemoved'],
            f'Native source root matching differed: {len(seen)} / {len(plan["oldRootXYCm"])}')
    report.update(replantedSources=trimmed, originalRegularAndCompactRemoved=len(seen),originalCompactRemoved=compact_count,
                  originalBasalRemoved=basal_count,sourceRingSurvey=plan['sourceRingSurvey'])
    return report


def verify(u,actors,report):
    result=base.verify(u,actors,report); donor=base.read(base.R2)['passes'][-1]
    paths={p:r['master'] for p,r in {**donor['groups'],**donor['basal']}.items()}
    paths.update({p:r['key'] for p,r in report['groups'].items()}); turf=[]
    for a in actors.get_all_level_actors():
        key=paths.get(a.get_path_name())
        if key is None:
            continue
        c=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        for i in range(c.get_instance_count()):
            v=base.native.instance(c,i).translation
            turf.append((v.x,v.y,key))
    result['reloadedRingSurvey']=ready().survey(turf)
    result.update(originalCompactRootsRemoved=report['originalCompactRemoved'],
                  originalBasalRootsRemoved=report['originalBasalRemoved'])
    return result


if __name__=='__main__':
    import sys
    p=prepare(sys.argv[1]); print(p['regionCounts'],p['compactRemoved'],len(p['oldRootIndices']),p['pressedRoots'])
