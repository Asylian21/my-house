"""Measure the distribution of retained and planted blades across retired ornamental edges."""
from importlib import util
from math import hypot
from pathlib import Path


def module(name):
    spec = util.spec_from_file_location(name.replace('-', '_'),Path(__file__).with_name(name+'.py'))
    value = util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


grass = module('garden-gate-grass')
require = grass.require
BANDS = ((-22.,-7.5),(-7.5,-5.),(-5.,-2.5),(-2.5,0.),(0.,2.5),(2.5,5.),(5.,7.5),(7.5,22.))


def blade_areas():
    masters, models = module('garden-natural-grass').build()
    # The physical azimuth does not change a ribbon's horizontal projection.
    # These areas use a common unit transform for each master to compare plants
    # of different geometry; this metric is not a union of rendered pixels.
    result = {}
    for name,levels in masters.items():
        m = models[levels[0]]
        result[name] = sum(abs((m.points[b][0]-m.points[a][0])*(m.points[c][1]-m.points[a][1])
                             -(m.points[c][0]-m.points[a][0])*(m.points[b][1]-m.points[a][1]))*.5
                           for a,b,c in m.faces)
    return result


def edges():
    result=[]
    for key,(_,ring) in grass.Domain().footprints.items():
        for i,((x,y),(ex,ey)) in enumerate(ring):
            length = hypot(ex-x,ey-y)
            dx,dy = (ex-x)/length,(ey-y)/length
            nx,ny = -dy,dx
            # The source triangle edges have no consistent winding.
            if grass.inside_or_near((x+ex)/2+nx*.02,(y+ey)/2+ny*.02,ring,0.):
                nx,ny = -nx,-ny
            margin=min(12.,length*.18)
            result.append(dict(id=f'{key}-{i+1}',x=x,y=y,dx=dx,dy=dy,nx=nx,ny=ny,length=length,
                               margin=margin,compact=0,bands=[[0,0,0,0.] for _ in BANDS],
                               bounds=[min(x,ex)-22.,min(y,ey)-22.,max(x,ex)+22.,max(y,ey)+22.]))
    return result


def counts(row,area):
    tall,compact,basal,projection = row
    sf=100./area
    return dict(regular=tall,compact=compact,basal=basal,sampledCm2=round(area,2),
                regularRootsPerDm2=round(tall*sf,4),shortRootsPerDm2=round(basal*sf,4),
                nominalProjectedBladeCm2PerDm2=round(projection*sf,4))


def survey(turf):
    """turf contains (world X cm, world Y cm, canonical master name) for all living roots."""
    tested=edges()
    areas=blade_areas()
    require(len(tested)==23,'Expected all 23 original perimeter segments')
    for x,y,name in turf:
        if not -1183.<x<-661. or not -634.<y<-90.:
            continue
        category=1 if '_edge_' in name else (2 if name in ('Base0','Base1') else 0)
        for e in tested:
            l,b,r,t=e['bounds']
            if not (l<=x<=r and b<=y<=t):
                continue
            rx,ry=x-e['x'],y-e['y']
            along=rx*e['dx']+ry*e['dy']
            signed=rx*e['nx']+ry*e['ny']
            if category==1 and hypot(max(0.,-along,along-e['length']),signed)<=7.5:
                e['compact']+=1
            # Truncate the two end caps for area-normalized measurements; every
            # diameter/endpoint is still checked above for leftover edging.
            if not e['margin']<=along<=e['length']-e['margin']:
                continue
            for i,(low,high) in enumerate(BANDS):
                if low<=signed<high:
                    e['bands'][i][category]+=1
                    e['bands'][i][3]+=areas[name]
                    break
    totals=[[0,0,0,0.]for _ in BANDS]
    edge_rows=[]
    span=0.
    for e in tested:
        width=e['length']-2*e['margin']
        span+=width
        for i,row in enumerate(e['bands']):
            totals[i]=[a+b for a,b in zip(totals[i],row)]
        edge_rows.append(dict(edge=e['id'],lengthCm=round(e['length'],2),compactRootsWithin7_5cm=e['compact'],
                              signedBands=[counts(row,(b-a)*width) for row,(a,b) in zip(e['bands'],BANDS)]))
    results=[counts(row,span*(b-a))for row,(a,b) in zip(totals,BANDS)]
    require(all(r['compactRootsWithin7_5cm']==0 for r in edge_rows),
            'Original compact edge tufts continue to trace a removed garden boundary')
    for measure in ('regularRootsPerDm2','nominalProjectedBladeCm2PerDm2'):
        reference=(results[0][measure]+results[-1][measure])*.5
        require(reference>0 and all(.72<r[measure]/reference<1.34 for r in results),
                'A linear density discontinuity remains in turf '+measure+': '+str(results))
    for e in edge_rows:
        strips=e['signedBands']
        # Every individual edge needs comparable tall growth in its adjacent
        # broad lanes; a 50 cm paver cannot support a reliable 2.5 cm-bin test.
        central=sum(r['regular'] for r in strips[1:-1])/sum(r['sampledCm2'] for r in strips[1:-1])
        inside,outside=(strips[i]['regular']/strips[i]['sampledCm2'] for i in (0,-1))
        reference=(inside+outside)*.5
        require(min(central,inside,outside)>0. and .48<central/reference<1.75,
                'A retired edge lacks normal turf on one side: '+str(e))
    return dict(distanceCmFromFormerBoundary=[list(b) for b in BANDS],edges=edge_rows,pooled=results,
                distanceSign='Negative inside the original stone or bed; local normal points outwards.',
                areaMethod='Nominal LOD0 horizontal blade triangle area per master at unit scale.')
