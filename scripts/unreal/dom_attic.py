"""C/B/B V1 and V2 in the roof space. Coordinates in Unreal centimetres."""
import json
from pathlib import Path

import dom_extract as extract
import dom_fittings as fittings
import dom_kitchen_air as air

h = extract.h
SOURCE = Path(__file__).resolve().parents[2]/'lib/kitchen-air.json'


def valve(white, recess, point, spec):
    """Flush white poppet with a continuous recessed annular shadow gap."""
    rim = spec['valveDiameterMm']/20
    depth = spec['valveDepthMm']/10
    bore = spec['diameterMm']/20
    h.require(point[2] == 260 and .6 <= depth <= 1 and rim >= bore+1.5, 'Unexpected ceiling valve')
    # A thin rolled edge seats against the underside of the ceiling. Turning
    # the return up inside the throat keeps the reveal visible at low angles.
    h.turned(white,point,h.Z,[(2.15,bore-.18),(.24,bore),(-.28,rim-1.42),(-.41,rim-1.29),
             (-.45,rim-1.14),(-.45,rim-.22),(-.4,rim-.09),(-.26,rim),(.09,rim)],64,cap=False)
    h.turned(recess,point,h.Z,[(-.18,rim-1.18),(.05,rim-1.18)],64)
    h.turned(white,point,h.Z,[(-depth,rim-2.37),(-depth+.045,rim-2.21),
             (-depth+.15,rim-2.08),(-.37,rim-2.04),(-.31,rim-2.13),
             (-.27,rim-2.5),(-.24,1.34),(.4,1.34)],64)


def saddle(trim, a, b, y, radius):
    """Low split band on a stand over the partition head."""
    x,y,z = extract.at(a,b,1,y)
    h.require(z-radius > 313.6, 'Duct does not clear partition')
    h.turned(trim,(x,y,z),h.minus(b,a),[(-1.21,radius-.07),(-1.08,radius+.31),
             (1.08,radius+.31),(1.21,radius-.07)],40,cap=False)
    h.box(trim,(x-3.6,y-2.3,312.5),(x+3.6,y+2.3,313.02),.3,.09)
    h.rod(trim,(x,y,313),(x,y,z-radius),.58,16)
    for sign in (-1,1):
        h.bolt(trim,(x+sign*2.35,y,312.99),h.Z,.46)


def hood(parts, spec):
    metal, trim = parts['V1Zinc'], parts['V1Cloud']
    route = extract.axes(spec)
    r = spec['diameterMm']/20
    x,y,z = route[0]
    h.box(trim,(x-18,y-11,160),(x+18,y+11,z-7),1.2,.26)
    h.turned(metal,(x,y,z),h.Z,[(-7.3,10.5),(-6.3,10.5),(-3,r),(.2,r)],40,cap=False)
    # The inclined riser passes from the closed hood cupboard through the
    # kitchen partition and emerges above the utility ceiling.
    air.duct_run(h,metal,trim,route,spec['bendRadiusMm']/10,r)
    saddle(trim,route[2],route[3],286.9,r)
    extract.sleeve(trim,*route[-2:],0,1231,-1,r)
    extract.terminal(parts,'V1',spec)


def fan(body, trim, dark, a, b, spec, radius):
    """Removable inline fan with vibration pads above the study."""
    length = spec['fanLengthMm']/10
    shell = spec['fanDiameterMm']/20
    centre = extract.at(a,b,0,(spec['fanCenterXmm']-15200)/10)
    n = h.unit(h.minus(b,a))
    origin = h.minus(centre,h.scale(n,length/2))
    front = [(0,radius-.08),(.24,radius+.37),(3.14,radius+.37),(3.39,radius+.26),
             (5.76,shell-.24),(6.06,shell)]
    h.turned(body,origin,n,front+[(length-x,y) for x,y in reversed(front)],48,cap=False)
    # Rest two short cantilever brackets on the wall between bath and study.
    for t in (7.2,length-7.2):
        p = h.plus(origin,h.scale(n,t))
        x,y,z = p
        h.turned(dark,p,n,[(-.98,shell-.1),(-.91,shell+.06),(.91,shell+.06),
                           (.98,shell-.1)],48,cap=False)
        h.turned(trim,p,n,[(-.75,shell),(-.67,shell+.28),(.67,shell+.28),(.75,shell)],48,cap=False)
        h.box(trim,(x-1.58,426.8,312.5),(x+1.58,y+4.4,315.2),.34,.1)
        for mount in (429.,440.):
            h.bolt(trim,(x,mount,315.15),h.Z,.55)
        h.box(trim,(x-1.22,y-2,315.17),(x+1.22,y+2,z-shell-1),.23,.09)
        h.box(dark,(x-1.44,y-2.65,z-shell-1.02),(x+1.44,y+2.65,z-shell+.18),.4,.15)


def sanitary(parts, spec):
    wc, bath, common = (spec[k] for k in ('wc','bath','common'))
    trim, dark = parts['V2Cloud'], parts['V2Charcoal']
    body = parts['V2Common']
    route = extract.axes(common)
    start = route[0]
    r = common['diameterMm']/20
    for data,key,overlap in ((wc,'V2WC',16.), (bath,'V2Bath',13.)):
        branch = extract.axes(data)
        h.require(branch[-1] == start, 'Detached sanitary branch')
        radius = data['diameterMm']/20
        valve(parts[key],dark,branch[0],data)
        # Keep the first seam and rolled coupler entirely inside the ceiling.
        branch[0] = h.plus(branch[0],h.scale(h.Z,1.35))
        branch[-1] = h.plus(start,h.scale(h.unit(h.minus(branch[-2],start)),overlap))
        air.duct_run(h,parts[key],trim,branch,data['bendRadiusMm']/10,radius)
        saddle(trim,branch[1],branch[2],433.6,radius)
        if key == 'V2WC':
            saddle(trim,branch[1],branch[2],195.8,radius)

    direction = h.minus(route[1],start)
    small = wc['diameterMm']/20
    side = bath['diameterMm']/20
    # Three-way socket above the study. Only the two sanitary arms join.
    h.turned(body,start,direction,[(-16.4,small-.05),(-14.6,small+.15),
             (-9.8,r-.08),(-9.45,r+.16),(9.38,r+.16),(9.7,r-.03)],48,cap=False)
    h.turned(body,start,h.minus(extract.axes(bath)[1],start),[(3,side+.85),(7.65,side+.85),
             (8.31,side+.52),(9.12,side+.21),(12.47,side+.21),(13.35,side-.08)],40,cap=False)
    h.turned(trim,start,direction,[(-10.12,r-.34),(-10,r+.32),(-9,r+.32),(-8.88,r-.34)],48,cap=False)
    route[0] = h.plus(start,h.scale(h.unit(direction),9.5))
    air.duct_run(h,body,trim,route,common['bendRadiusMm']/10,r)
    fan(body,trim,dark,*route[:2],common,r)
    extract.sleeve(trim,*route[-2:],0,1231,-1,r)
    extract.terminal(parts,'V2',common)


def build():
    spec = json.loads(SOURCE.read_bytes())
    parts = {k: h.geometry.Part(k) for k in extract.FINISHES}
    hood(parts,spec['exhaust'])
    sanitary(parts,spec['sanitary'])
    batches = {}
    for key, part in parts.items():
        row = part.row
        batch = fittings.geo.Batch(extract.FINISHES[key])
        batch.vertices, batch.uv = row['verticesCm'], row['uvs']
        batch.colors = [(1.,1.,1.,1.)] * len(batch.vertices)
        idx = row['indices']
        batch.tris = [tuple(idx[i:i+3]) for i in range(0,len(idx),3)]
        h.require(batch.tris and len(batch.vertices) == len(batch.uv), 'Incomplete vent mesh ' + key)
        batches[key] = batch
    return batches
