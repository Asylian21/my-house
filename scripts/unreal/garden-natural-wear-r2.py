"""Two broken traces of foot traffic between the lawn and greenhouse steps."""
from importlib import util
from math import cos, sin
from pathlib import Path


spec=util.spec_from_file_location('garden_lawn_entrance',Path(__file__).with_name('garden-natural-wear.py'))
entrance=util.module_from_spec(spec)
spec.loader.exec_module(entrance)
FRAME=entrance.FRAME
local_code=entrance.local_code
smooth=entrance.smooth

# Along-route centre, lateral displacement from the walking direction, width,
# length and strength. Occasional trampling forms shallow clusters, never a
# continuous bare ribbon. The stagger is deliberately not periodic.
PATCHES=((-2.,-9.2,10.8,23.5,.48),(15.,12.2,9.1,22.1,.55),(45.,-11.7,9.4,23.4,.43),
         (77.,10.2,10.3,22.1,.40),(103.,-12.0,9.5,19.8,.36),(125.,12.0,8.6,21.3,.31),
         (153.,-9.3,9.3,21.4,.29),(181.,10.7,9.,18.5,.20))


def code():
    body=local_code()+"""
float d=-local.y-231.;
float t=saturate(d/198.);
float centre=-11.*t-96.*t*t+2.8*sin(t*8.1)*sin(t*3.14159);
float x=local.x-centre;
float wiggle=1.4*sin(.114*x+.079*d)+.65*cos(.099*d-.145*x);
float wear=0.;
"""
    for along,offset,width,length,amount in PATCHES:
        body+=f"""wear=max(wear,{amount}*(1.-smoothstep(.22,1.18,length(float2((x-({offset})+wiggle)/{width},(d-({along}))/{length})))));\n"""
    return body+"""float scuff=.065*(1.-smoothstep(10.,24.,abs(x)+wiggle))*(1.-smoothstep(43.,176.,d));
return max(wear,scuff)*smoothstep(-15.,0.,d)*(1.-smoothstep(163.,202.,d));"""


def measure(x_cm,y_cm):
    local_x,local_y,_=FRAME.local_point(x_cm,y_cm)
    d=-local_y-231.
    t=max(0.,min(1.,d/198.))
    x=local_x+11.*t+96.*t*t-2.8*sin(t*8.1)*sin(t*3.14159)
    wiggle=1.4*sin(.114*x+.079*d)+.65*cos(.099*d-.145*x)
    wear=max(amount*(1.-smooth(.22,1.18,(((x-offset+wiggle)/width)**2+((d-along)/length)**2)**.5))
             for along,offset,width,length,amount in PATCHES)
    scuff=.065*(1.-smooth(10.,24.,abs(x)+wiggle))*(1.-smooth(43.,176.,d))
    return max(wear,scuff)*smooth(-15.,0.,d)*(1.-smooth(163.,202.,d))
