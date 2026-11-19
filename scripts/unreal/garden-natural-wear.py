"""Shared world-space wear mask for the sunken greenhouse entrance and grass roots."""
from importlib import util
from math import cos, radians, sin
from pathlib import Path


def layout():
    spec = util.spec_from_file_location('corner_lawn_layout', Path(__file__).with_name('garden-corner-layout.py'))
    value = util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


FRAME = layout()
C,S = cos(radians(FRAME.YAW_DEG)),sin(radians(FRAME.YAW_DEG))


def local_code():
    x,y = FRAME.CENTER_CM[:2]
    return f"""float2 delta = P.xy-float2({x:.10f},{y:.10f});
float2 local = float2(dot(delta,float2({C:.12f},{S:.12f})),dot(delta,float2({-S:.12f},{C:.12f})));"""


def code():
    return local_code()+"""
float d = -local.y-231.;
float t = saturate(d/198.);
float centre = -11.*t-96.*t*t+2.8*sin(t*8.1)*sin(t*3.14159);
float width = (24.5-6.5*t)+1.9*sin(d*.041)+1.6*sin(d*.063+.71);
float edge = abs(local.x-centre) + 1.45*sin(local.x*.088-d*.047)
                          + 1.1*cos(local.x*.123+d*.061);
float crossway = 1.-smoothstep(width-6.,width+12.,edge);
return crossway*smoothstep(-17.,1.,d)*(1.-smoothstep(112.,204.,d));"""


def smooth(a,b,x):
    t=max(0.,min(1.,(x-a)/(b-a)))
    return t*t*(3.-2.*t)


def measure(x_cm,y_cm):
    x,y,_=FRAME.local_point(x_cm,y_cm)
    d=-y-231.
    t=max(0.,min(1.,d/198.))
    centre=-11.*t-96.*t*t+2.8*sin(t*8.1)*sin(t*3.14159)
    width=24.5-6.5*t+1.9*sin(d*.041)+1.6*sin(d*.063+.71)
    edge=abs(x-centre)+1.45*sin(x*.088-d*.047)+1.1*cos(x*.123+d*.061)
    return (1.-smooth(width-6.,width+12.,edge))*smooth(-17.,1.,d)*(1.-smooth(112.,204.,d))
