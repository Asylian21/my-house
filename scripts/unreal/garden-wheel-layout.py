"""Common world-centimetre grading and vegetation pressures on the west gate lawn."""
from collections import defaultdict
from importlib import util
import math
from pathlib import Path


def sibling(name):
    spec=util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    obj=util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj


gate=sibling('garden-gate-layout')
grass=sibling('garden-gate-grass')
corner=sibling('garden-corner-layout')
GROUND_Z=gate.GROUND_Z_CM
START=gate.GARDEN_ENTRY_Y_CM
CENTER=gate.GATE_CENTER_CM[0]
GAUGE=2.*gate.TRACK_HALF_SPACING_CM
JOIN_Y=-40.
GRADE_END_Y=36.875


def smooth(a,b,x):
    v=max(0.,min(1.,(x-a)/(b-a)))
    return v*v*(3.-2.*v)


def track_weight(x,y):
    d=START-y
    if d<=0. or d>=672.:
        return 0.
    axis=CENTER+3.5*math.sin(d*.0093)+1.4*math.sin(d*.017)+3.2*smooth(210.,620.,d)
    side=1. if x>=axis else -1.
    e=abs(abs(x-axis)-GAUGE*.5)
    core=10.7+.53*math.sin(d*.062+side)+.26*math.cos(d*.089-side)
    shoulder=8.5+1.4*math.sin(d*.037+side*.78)
    release=smooth(0.,9.,d)*(1.-smooth(355.+side*13.,629.+side*23.,d+7.*math.sin(d*.042+side*.7)))
    patch=.94+.042*math.sin(d*.049+side*.71)+.018*math.cos(d*.105-side*.83)
    return (1.-smooth(core-.8,core+shoulder,e))*release*patch


def track_code():
    """Material custom input P = absolute world position in centimetres."""
    return f"""
float d={START:.8f}-P.y;
if(d<=0. || d>=672.) return 0.;
float axis={CENTER:.8f}+3.5*sin(d*.0093)+1.4*sin(d*.017)+3.2*smoothstep(210.,620.,d);
float side=P.x>=axis?1.:-1.;
float e=abs(abs(P.x-axis)-{GAUGE*.5:.8f});
float core=10.7+.53*sin(d*.062+side)+.26*cos(d*.089-side);
float shoulder=8.5+1.4*sin(d*.037+side*.78);
float release=smoothstep(0.,9.,d)*(1.-smoothstep(355.+side*13.,629.+side*23.,d+7.*sin(d*.042+side*.7)));
float patch=.94+.042*sin(d*.049+side*.71)+.018*cos(d*.105-side*.83);
return (1.-smoothstep(core-.8,core+shoulder,e))*release*patch;"""


def apron_weight(x,y):
    """Extend mown sward through the rail, fading to the rough private frontage only."""
    wave=10.*math.sin(x*.020+y*.008)+7.*math.cos(x*.041-y*.012)
    start=smooth(748.,773.,y)
    end=1.-smooth(849.+wave,1057.+wave,y)
    side=6.2*math.sin(y*.032)+3.8*math.sin(y*.061)
    return start*end*smooth(-1464.+side,-1315.+side,x)*(1.-smooth(-888.,-871.,x))


APRON_CODE="""
float apronWaves=10.*sin(P.x*.020+P.y*.008)+7.*cos(P.x*.041-P.y*.012);
float apronSide=6.2*sin(P.y*.032)+3.8*sin(P.y*.061);
float apron=smoothstep(748.,773.,P.y)*(1.-smoothstep(849.+apronWaves,1057.+apronWaves,P.y))
    *smoothstep(-1464.+apronSide,-1315.+apronSide,P.x)*(1.-smoothstep(-888.,-871.,P.x));
region=max(region,apron);
"""


FIELD_X,FIELD_Y=corner.FIELD_FENCE_CM[0]
FIELD_DY_DX=(corner.FIELD_FENCE_CM[1][1]-FIELD_Y)/(corner.FIELD_FENCE_CM[1][0]-FIELD_X)
WEST_X,WEST_Y=corner.WEST_FENCE_CM[0]
WEST_DX_DY=(corner.WEST_FENCE_CM[1][0]-WEST_X)/(corner.WEST_FENCE_CM[1][1]-WEST_Y)


def receiver_weight(x,y):
    """Clear the redundant upper terrain beneath the private mown grass, blending at the rough toes."""
    west=x-(WEST_X+(y-WEST_Y)*WEST_DX_DY)
    field=y-(FIELD_Y+(x-FIELD_X)*FIELD_DY_DX)
    inside=smooth(1.,22.,west)*smooth(3.,31.,field)
    east=-873.+527.*smooth(105.,235.,-y)
    own=(1.-smooth(771.,780.,y))*(1.-smooth(east,east+28.,x))
    rear=(1.-smooth(45.,106.,y+1200.))*(1.-smooth(1286.,1320.,x))
    return max(apron_weight(x,y),inside*max(own,rear))


RECEIVER_CODE=f"""
float west=P.x-({WEST_X:.10f}+(P.y-({WEST_Y:.10f}))*{WEST_DX_DY:.12f});
float field=P.y-({FIELD_Y:.10f}+(P.x-({FIELD_X:.10f}))*({FIELD_DY_DX:.12f}));
float inside=smoothstep(1.,22.,west)*smoothstep(3.,31.,field);
float east=-873.+527.*smoothstep(105.,235.,-P.y);
float own=(1.-smoothstep(771.,780.,P.y))*(1.-smoothstep(east,east+28.,P.x));
float rear=(1.-smoothstep(45.,106.,P.y+1200.))*(1.-smoothstep(1286.,1320.,P.x));
float region=0.;
""" + APRON_CODE + """
return max(region,inside*max(own,rear));
"""


def vertex_z(x,y,z):
    """Keep covered raw-soil triangles below the actual opaque lawn, retaining its rough outer slopes."""
    return z+(-7.85-z)*receiver_weight(x,y)


class GroundHeight(grass.Heightfield):
    """Barycentric elevation on the immutable source triangle XYs with the shallow join applied."""
    def __init__(self):
        mesh=next(m for m in grass.read(grass.SURFACE)['meshes'] if m['id']=='parcel_outer_raw_soil')
        self.grid=defaultdict(list)
        indices=mesh['indices']
        vertices=[(x,y,vertex_z(x,y,z)) for x,y,z in mesh['verticesCm']]
        for i in range(0,len(indices),3):
            tri=[vertices[j] for j in indices[i:i+3]]
            a,b,c,d=grass.box(tri)
            if c< -1625 or a>1340 or d< -1360 or b>1080.:
                continue
            for gx in range(math.floor(a/60),math.floor(c/60)+1):
                for gy in range(math.floor(b/60),math.floor(d/60)+1):
                    self.grid[gx,gy].append(tri)

    def elevation(self,x,y):
        return max(GROUND_Z,super().elevation(x,y))
