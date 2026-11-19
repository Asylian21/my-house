"""Three columnar arborvitae crowns with six registered Thuja occidentalis spray silhouettes."""
import importlib.util
import math
from pathlib import Path
import random


def module(name):
    source = Path(__file__).with_name(name + '.py')
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), source)
    obj = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj


def uv(tile, x, y):
    # In the photographed, top-left-origin atlas the cut twig base is at the bottom.
    return ((tile % 2 + .01 + .98*x) / 2, (tile // 2 + .99 - .98*y) / 4)


def add(a, b):
    return tuple(x+y for x,y in zip(a,b))


def scaled(v, s):
    return tuple(x*s for x in v)


def unit(v):
    n = math.sqrt(sum(x*x for x in v))
    return tuple(x/n for x in v)


def perpendicular(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


class Crown:
    def __init__(self, seed):
        self.random = random.Random(seed)
        self.vertices = []
        self.uvs = []
        self.indices = []

    def vertex(self, pos, texture):
        self.uvs.append(texture)
        self.vertices.append(pos)
        return len(self.vertices)-1

    def stem(self, a, b, ra, rb, tile=6, sides=5):
        direction = unit(tuple(y-x for x,y in zip(a,b)))
        s = unit(perpendicular(direction,(0,1,0) if abs(direction[1])<.8 else (1,0,0)))
        t = perpendicular(direction,s)
        first = len(self.vertices)
        for j in range(sides+1):
            angle = math.tau*j/sides
            radial = add(scaled(s,math.cos(angle)),scaled(t,math.sin(angle)))
            self.vertex(add(a,scaled(radial,ra)),uv(tile,j/sides,0))
            self.vertex(add(b,scaled(radial,rb)),uv(tile,j/sides,1))
            if j:
                k=first+2*j
                self.indices.extend((k-2,k-1,k, k,k-1,k+1))

    def spray(self, base, az, lift, length, tile, twist, arch):
        axis = (math.cos(az)*math.cos(lift),math.sin(az)*math.cos(lift),math.sin(lift))
        side = (-math.sin(az),math.cos(az),0)
        face = unit(perpendicular(axis,side))
        # A slightly cupped, bent spray has parallax in a grazing view.
        across = add(scaled(side,math.cos(twist)),scaled(face,math.sin(twist)))
        normal = unit(perpendicular(axis,across))
        width = length*self.random.uniform(.57,.83)
        first = len(self.vertices)
        for h in (0., .47, 1.):
            center = add(add(base,scaled(axis,length*h)),(0,0,arch*length*h*h))
            for w in (-.5,0.,.5):
                p = add(add(center,scaled(across,width*w)),scaled(normal,(abs(w)*.08-.015)*width))
                self.vertex(p,uv(tile,w+.5,h))
        for y in (0,1):
            for x in (0,1):
                k = first+3*y+x
                self.indices.extend((k,k+3,k+1, k+3,k+4,k+1))

    def grow(self):
        rng = self.random
        height = rng.uniform(182,189)
        phase = rng.uniform(0,math.tau)
        lean = rng.uniform(-3.8,3.8)
        def center(h):
            return (lean*h+1.6*math.sin(h*math.tau+phase),1.8*math.sin(h*4.8+phase),height*h)
        def radius(h):
            # Taper starts at the shoulder. A planting of these crowns closes
            # along its sides but retains separate, irregular, rounded leaders.
            return (39.+6.4*math.sin(math.pi*h)) * (max(.02,1-h**3.2))**.58
        for i in range(12):
            a,b=i/12,(i+1)/12
            self.stem(center(a-.015 if i==0 else a),center(b),2.6*(1-a)+.22,2.6*(1-b)+.22)
        # Ascending secondary leaders have individual heights and flared bases.
        for i in range(16):
            az=phase+i*2.39996+rng.uniform(-.22,.22)
            span=rng.uniform(.68,.98)
            offset=rng.uniform(.36,.69)
            def leader(t):
                h=span*t
                r=radius(h)*offset*math.sin(min(1,t*3)*math.pi*.5)
                angle=az+.15*math.sin(t*4+phase)
                return add(center(h),(r*math.cos(angle),r*math.sin(angle),0))
            for j in range(4):
                self.stem(leader(j/4),leader((j+1)/4),1.12*(1-j/4)+.17,.96*(1-(j+1)/4)+.16,7)
        # The primary leafy shoots rise around the circumference at staggered
        # heights. Their sprays overlap vertically, along a mature arborvitae hedge.
        boughs=285
        for i in range(boughs):
            h=(i+rng.uniform(.08,.92))/boughs
            az=phase+i*2.39996+rng.uniform(-.25,.25)
            radius_tip=radius(h)*rng.uniform(.82,1.045)
            zh=height*h
            rise=rng.uniform(18,39)*(.8+.25*math.sin(h*math.pi))
            curl=rng.uniform(-.24,.24)
            reach=rng.uniform(.38,.68)
            def point(t):
                r=radius_tip*(reach+(1.-reach)*math.sin(t*1.32))
                bearing=az+curl*t
                p=center(h)
                return (p[0]+r*math.cos(bearing),p[1]+r*math.sin(bearing),max(.1,zh-rise*(1-t)))
            p0,p1,p2=point(0),point(.49),point(1)
            if p0[2] < p1[2]-.2:
                self.stem(p0,p1,.48,.32,7)
            if p1[2] < p2[2]-.2:
                self.stem(p1,p2,.32,.13,7)
            for j in range(5):
                t=.11+j*.195+rng.uniform(-.026,.026)
                for side in (-1,1):
                    bearing=az+side*rng.uniform(.62,1.13)
                    elevation=rng.uniform(.66,1.31)
                    if h<.09: elevation-=.46
                    if h>.84: elevation+=.11
                    length=rng.uniform(13.,20.)*(.83+.18*math.sin(h*math.pi))
                    self.spray(point(t),bearing,elevation,length,rng.randrange(6),
                               side*rng.uniform(.11,.82),rng.uniform(-.14,.06))
            self.spray(point(.87),az+rng.uniform(-.28,.28),rng.uniform(1.13,1.53),rng.uniform(12,18),
                       rng.randrange(6),rng.uniform(-.39,.39),-.06)


def prepare(output):
    folder = Path(output)/'assets'/'evergreen-hedge'
    folder.mkdir(parents=True,exist_ok=True)
    rows, stats = [], {}
    for i,seed in enumerate((19717,38129,55819)):
        crown=Crown(seed)
        crown.grow()
        key='Evergreen'+str(i+1)
        row=dict(id=key,verticesCm=crown.vertices,indices=crown.indices,uvs=crown.uvs)
        bounds=[[fn(p[a] for p in crown.vertices) for a in range(3)] for fn in (min,max)]
        stats[key]=dict(id=key+'_LOD0',triangles=len(crown.indices)//3,bounds=bounds)
        rows.append(row)
    glb=folder/'GardenEvergreens.glb'
    module('rural-import').write_glb(glb,dict(meshes=rows))
    return glb,stats
