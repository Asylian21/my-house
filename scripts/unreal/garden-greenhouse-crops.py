"""Build the four productive kitchen crops in greenhouse-local centimetres.

The geometry is original. Foliage uses the existing Green Leaf 12 CC0 registered
photographic surface maps from cgbookcase. A compound tomato leaf consists
of a curved rachis, articulated petiolules and separate lobed, toothed leaflets. Fruit
trusses and forked sweet-pepper shoots physically carry their fruit and calyces.
"""
from array import array
from collections import Counter
import importlib.util
import json
import math
from pathlib import Path
import random
import struct


TAG = 'BreziKitchenGardenCrops'
FOLIAGE = {'TomatoLeaf','PepperLeaf','CucumberLeaf','MelonLeaf','WatermelonLeaf'}
CUCURBIT_FRUITS = {'CucumberFruit':'CUCUMBER','Cantaloupe':'MELON','Watermelon':'WATERMELON'}
_skin_spec = importlib.util.spec_from_file_location('greenhouse_skins', Path(__file__).with_name('garden-greenhouse-cucurbit-skins.py'))
skins = importlib.util.module_from_spec(_skin_spec)
_skin_spec.loader.exec_module(skins)
TAU = math.tau
PI = math.pi


def add(a, b):
    return tuple(x+y for x, y in zip(a,b))


def mul(a, s):
    return tuple(x*s for x in a)


def sub(a, b):
    return tuple(x-y for x, y in zip(a,b))


def unit(v):
    return mul(v, 1 / max(math.sqrt(sum(x*x for x in v)), 1e-12))


def cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


def shift(p, angle, distance, up):
    return add(p, (math.cos(angle)*distance, math.sin(angle)*distance, up))


def mix(a, b, t):
    return add(a, mul(sub(b,a),t))


class Mesh:
    def __init__(self):
        self.points, self.normals, self.uv, self.variation, self.indices = [], [], [], [], []

    def surface(self, rows, columns, vertex, reverse=False):
        """Vertex returns position, UV and biological age/pigment. Compute smooth shared normals."""
        base = len(self.points)
        for i in range(rows):
            for j in range(columns):
                p, uv, var = vertex(i,j)
                self.points.append(p)
                self.uv.append(uv)
                self.variation.append(var)
                self.normals.append((0,0,0))
        for i in range(rows-1):
            for j in range(columns-1):
                a = base+i*columns+j
                b, c, d = a+1, a+columns, a+columns+1
                for face in ((a,c,b),(b,c,d)):
                    if reverse:
                        face = face[::-1]
                    p,q,r = (self.points[k] for k in face)
                    n = cross(sub(q,p), sub(r,p))
                    for k in face:
                        self.normals[k] = add(self.normals[k], n)
                    self.indices.extend(face)
        return base

    def smooth_seam(self, base, rows, cols):
        for i in range(rows):
            a = base+i*cols
            b = a+cols-1
            self.normals[a] = self.normals[b] = add(self.normals[a], self.normals[b])

    def tube(self, path, radii, sides=7, shade=.5, texture_phase=.5):
        def vertex(i, j):
            tangent = unit(sub(path[min(len(path)-1,i+1)],path[max(0,i-1)]))
            # A fixed basis gives continuity along curved stems.
            first = unit(cross(tangent, (0.773,0.615,0.153)))
            other = cross(tangent,first)
            phi = TAU*j/sides
            delta = add(mul(first,math.cos(phi)*radii[i]),mul(other,math.sin(phi)*radii[i]))
            return add(path[i],delta), (j/sides, i/(len(path)-1)), (shade,texture_phase)
        base = self.surface(len(path),sides+1,vertex,reverse=True)
        self.smooth_seam(base,len(path),sides+1)


class Garden:
    def __init__(self):
        self.rng = random.Random(812704)
        self.groups = {name: Mesh() for name in (
            'TomatoLeaf', 'PepperLeaf', 'HerbaceousStem', 'TomatoFruit', 'PepperFruit',
            'TrainingCord', 'Bamboo', 'Blossom', 'CucumberLeaf', 'MelonLeaf', 'WatermelonLeaf',
            'CucumberFruit', 'Cantaloupe', 'Watermelon')}
        self.counts = Counter()
        self.fruit_sites = []
        self.roots = []

    def stem(self, path, start, end, tone=.5, material='HerbaceousStem', sides=7):
        radii = [start+(end-start)*i/(len(path)-1) for i in range(len(path))]
        self.groups[material].tube(path,radii,sides,tone,self.rng.random())

    def leaf(self, root, angle, length, width, rise, tomato, age, sepal=False):
        """Curled blade with a keel and an actual serrated/tapered silhouette, fully opaque."""
        r = self.rng
        roll, bend, asym = r.uniform(-.58,.58), r.uniform(-.18,.18), r.uniform(-.18,.18)
        phase = r.uniform(.1,6.)
        lean, curl = r.uniform(.06,.22), r.uniform(.14,.43)
        twist = r.uniform(-.46,.46)
        side = (-math.sin(angle),math.cos(angle),0)
        count = 25 if tomato else 16
        if sepal:
            count = 7
        cols = 7 if not sepal else 3
        def vertex(i,j):
            t, u = i/(count-1), 2*j/(cols-1)-1
            centre = shift(root,angle,length*(t-.07*t*t*t),rise*t + length*(lean*math.sin(PI*t)-curl*t*t))
            centre = add(centre, mul(side,bend*length*math.sin(PI*t)))
            # Offsetting each margin's lobe and tooth progression gives a natural asymmetric outline.
            # Keep the longitudinal camber continuous through the midrib and raised side veins.
            silhouette = max(.003, math.sin(PI*(t**.82))**(.84 if tomato else .95))
            if tomato:
                lobe = max(0,math.cos(TAU*t*3.15+phase*.36+(0 if u>0 else .72)))**2.1
                serration = .5+.5*math.sin(TAU*9.65*t+phase*.81+(.4 if u>0 else -.8))
                silhouette *= (1-.31*lobe)*(1-.13*serration)
            w = width*.5*silhouette
            lateral = u*w*(1+asym*(1 if u>0 else -1))
            twist_at_t = roll+twist*(2*t-1)+.09*math.sin(2*PI*t+phase)
            disp = add(mul(side,lateral*math.cos(twist_at_t)), (0,0,lateral*math.sin(twist_at_t)))
            edge_wave = math.sin(TAU*t*2.5+phase+.9*u)
            lift = (.17*u*u-.29*abs(u)+.145*edge_wave*u*u)*w
            p = add(centre, add(disp,(0,0,lift)))
            return p, ((u+1)/2,t), (age,phase/TAU)
        name = 'HerbaceousStem' if sepal else ('TomatoLeaf' if tomato else 'PepperLeaf')
        self.groups[name].surface(count,cols,vertex)
        if not sepal:
            self.counts[name] += 1

    def compound(self, root, angle, length, age):
        r = self.rng
        # Petiole attitude changes with load and each leaf catches light on a different plane.
        curve, elevation = r.uniform(-.28,.28), r.uniform(.12,.33)
        sag = r.uniform(.16,.48)*(.59+min(1,length/29)*.42)
        if root[2]<26:
            sag *= .54
        def rachis(t):
            return shift(root,angle+curve*t,length*t, length*(elevation*math.sin(PI*t)-sag*t*t))
        self.stem([rachis(t/8) for t in range(9)], .19,.045)
        for pair,t in enumerate((.21,.45,.69)):
            for hand in (-1,1):
                pos = t+r.uniform(-.042,.042)
                slant = angle+curve*pos+hand*r.uniform(.67,1.49)
                blade = length*[.37,.47,.37][pair]*r.uniform(.87,1.17)
                a = rachis(pos)
                b = shift(a,slant,blade*.12,blade*r.uniform(.035,.09))
                self.stem([a,b],.078,.043)
                self.leaf(b,slant,blade,r.uniform(.55,.70)*blade,blade*r.uniform(-.18,.26),True,age)
                if pair==1:
                    self.leaf(rachis(pos-.11),slant+.2*hand,blade*.36,blade*.21,.35,True,age)
        self.leaf(rachis(.86),angle+curve+r.uniform(-.28,.28),length*.40,length*.265,
                  length*r.uniform(-.06,.08),True,age)

    def fruit(self, crown, size, tomato, color):
        r = self.rng
        sides, rings = (40,23) if tomato else (56,29)
        lobes = r.choice((5,6,7)) if tomato else r.choice((3,4,4,5))
        phase, lean, seed = r.uniform(0,TAU), r.uniform(.10,.29), r.random()
        axis_height = r.uniform(1.46,1.83) if tomato else r.uniform(2.10,2.80)
        height = size*axis_height
        squat = r.uniform(.73,.89) if tomato else r.uniform(.43,.58)
        ribs = r.uniform(.075,.15) if tomato else r.uniform(.13,.21)
        turn = r.uniform(-.32,.32)
        def vertex(i,j):
            # The hanging axis leans from its fixed pedicel. Unequal lobes and an inset blossom end
            # break the radial symmetry of each fruit, particularly at the fleshy pepper shoulders.
            t = max(.0001,min(.9999,i/(rings-1)))
            phi = TAU*j/sides
            co, si = math.cos(PI*t), math.sin(PI*t)
            meridian=phi*lobes+phase+turn*si+.24*math.sin(2*phi+phase)
            wave=math.cos(meridian)
            shape=.5+.5*wave
            shoulder=math.exp(-((t-.27)/.19)**2)
            foot=math.exp(-((t-.81)/.19)**2)
            irregular=math.sin(3*phi+phase+.82*co)
            if tomato:
                rib_profile=.22+.78*abs(co)**1.42
                radius=size*si**squat*(1+ribs*wave*rib_profile)*(1.06-.12*t)
                radius*=1+.029*irregular*shoulder+.016*math.cos(2*phi-phase+.8*t)*si
                depth=height*(.5-.5*co)+size*(.235*math.exp(-9*t)-.12*math.exp(-12*(1-t)))
                depth+=.040*size*shoulder*irregular
            else:
                # Rounded asymmetric shoulders, a gently twisted waist and a skirt of
                # unequal fleshy lobes at the blossom end break up the boxy bell silhouette.
                rotated=meridian+.32*math.sin(phi+phase)*co+.21*foot
                crease=(.5-.5*math.cos(rotated))**2.7
                weight=.70+.21*math.sin(2*phi-phase)+.09*math.cos(3*phi+phase)
                body=(1.13-.29*t+.06*shoulder-.065*math.exp(-((t-.60)/.19)**2))
                radius=size*si**(squat+.075)*body*(1+ribs*(.50*math.cos(rotated)-1.04*crease)*weight)
                radius*=1+.048*irregular*shoulder+.040*math.cos(3*phi+phase-.6)*foot
                depth=height*(.5-.5*co)+size*((.46+.23*shape)*math.exp(-9*t)
                                               -(.43+.37*(1-shape))*math.exp(-8*(1-t)))
                depth+=size*(.083*irregular*shoulder+.078*math.sin(2*phi+phase)*foot)
            eccentricity=1+.043*math.sin(3*phi+phase)+.025*math.cos(phi+phase)
            off_axis=size*lean*(.72*t+.28*si)
            p=add(crown,(radius*eccentricity*math.cos(phi)+off_axis*math.cos(phase),
                         radius*math.sin(phi)*(1+.06*math.cos(phase))+off_axis*math.sin(phase),-depth))
            return p, (j/sides,t), (color,seed)
        group = self.groups['TomatoFruit' if tomato else 'PepperFruit']
        base = group.surface(rings,sides+1,vertex)
        group.smooth_seam(base,rings,sides+1)
        # Central stem reaches the recessed crown; sepals clasp the shoulders then tip outward.
        attachment = add(crown,(0,0,-size*(.145 if tomato else .48)))
        top = add(crown,(0,0,.3))
        self.stem([top,attachment],size*(.06 if tomato else .13),size*(.085 if tomato else .20),.31)
        self.counts['Tomatoes' if tomato else 'SweetPeppers'] += 1
        count = 5 if tomato else 6
        for j in range(count):
            a = TAU*j/count+phase
            self.leaf(top,a,size*r.uniform(.62,.94),size*(.23 if tomato else .44),
                      -size*r.uniform(.16,.40),False,.3,sepal=True)

    def blossom(self, top, tomato):
        # Small open stars at the youngest truss. Petals are folded, tapered and slightly unequal.
        r = self.rng
        phase = r.random()*TAU
        for j in range(5):
            ang = j*TAU/5+phase
            length = r.uniform(.66,.92) if tomato else r.uniform(.85,1.09)
            side = (-math.sin(ang),math.cos(ang),0)
            def vertex(i,k):
                t, s = i/5, k-1
                p = shift(top,ang,length*t, length*(.13*math.sin(t*PI)-.33*t))
                w = .004+length*.28*math.sin(t*PI)**.75
                p = add(p,add(mul(side,s*w),(0,0,abs(s)*w*.25)))
                return p, (k/2,t), (.08 if tomato else .96, .5)
            self.groups['Blossom'].surface(6,3,vertex)
        self.stem([top,add(top,(.04,.07,-.44))],.16,.075,.02,'Blossom')
        self.counts['Blossoms'] += 1

    def tomatoes(self, x,y,height):
        r = self.rng
        phase = r.random()*TAU
        wander, bow = r.uniform(2.3,4.1), r.uniform(2.5,4.9)
        def axis(t):
            return (x+wander*(math.sin(8.6*t+phase)-math.sin(phase))+.9*t,
                    y+bow*(math.cos(9.4*t+phase)-math.cos(phase)), -.4+height*t)
        self.stem([axis(i/38) for i in range(39)],.67,.14,r.uniform(.28,.65),sides=10)
        # Phyllotaxis remains alternate while irregular internode distances and stem load
        # vary the occluding layers. Mature drooping lower leaves frame fruit trusses.
        n = r.randint(16,21)
        intervals = [r.uniform(.62,1.38) for _ in range(n)]
        total = sum(intervals)
        t = r.uniform(.085,.118)
        a = phase
        for step in intervals:
            layer = math.sin(PI*(min(1,t)**.74))
            size = (17.1+15.6*layer)*r.uniform(.84,1.16)
            self.compound(axis(t),a,size,r.uniform(.18,.55)+t*.21)
            t += step*.848/total
            a += r.uniform(1.91,2.79)
        # Three axillary shoots arise at different heights on every vine. Lower shoots
        # carry wide, heavier leaves while high tips have short, light expanding foliage.
        for t in (r.uniform(.16,.27),r.uniform(.38,.55),r.uniform(.64,.74)):
            bearing = r.uniform(-1.6,1.6)
            a = axis(t)
            length = r.uniform(16.5,23.5)
            def shoot(f):
                return shift(a,bearing+.27*f,length*f, length*(.27*f+.77*f*f))
            self.stem([shoot(f/6) for f in range(7)],.27,.07,.48)
            for j in range(4):
                f=(j+1)/4
                young_size=(1-.48*f)*r.uniform(18,23)*(1-.23*t)
                self.compound(shoot(f),bearing+(-1)**j*r.uniform(.54,1.47),young_size,.44+.28*f)
        # The first harvests hang farther down and carry plumper, riper fruit.
        # Later trusses are still growing while the tip is setting flowers.
        for index,level in enumerate((.26,.40,.54,.68,.80,.91)):
            t = level+r.uniform(-.025,.023)
            a = (PI if index%2 else 0)+r.uniform(-.54,.54)
            origin = axis(t)
            peduncle = shift(origin,a,r.uniform(3.4,6.0),r.uniform(1.6,3.6))
            self.stem([shift(mix(origin,peduncle,f/5),a,0,1.58*math.sin(PI*f/5)) for f in range(6)],.33,.21)
            for side in (-1,1):
                heading = a+side*r.uniform(1.18,1.59)
                count = 3 if index < 4 else 2
                length = r.uniform(15,19) if count==3 else r.uniform(9.5,13.5)
                end = shift(peduncle,heading,length,-r.uniform(6.2,13.3))
                def rachis(f):
                    return shift(mix(peduncle,end,f),heading,0,1.55*math.sin(PI*f))
                self.stem([rachis(f/7) for f in range(8)],.195,.096)
                for j in range(count):
                    anchor = rachis((j+.76)/(count-.22))
                    turn = heading+(-1)**j*1.16
                    knee = shift(anchor,turn,1.38,.66)
                    crown = shift(knee,turn,r.uniform(1.24,2.75),-r.uniform(2.8,5.8))
                    if index==5 and j==count-1:
                        self.stem([anchor,knee,crown],.105,.072)
                        self.blossom(crown,True)
                        continue
                    size = r.uniform(2.8,3.6) if index<3 else r.uniform(1.9,3.0)
                    color = max(0,min(1,1.13-index*.17+side*.07-j*.035+r.uniform(-.13,.11)))
                    # Set hanging ovaries in the available volume rather than interlocking
                    # adjacent fruit where two trusses of the same cordon approach one another.
                    for dz in (0.,-1.6,-3.5,-5.7):
                        trial = (crown[0],crown[1],crown[2]+dz-size*.78)
                        if all(math.dist(trial,old)>.82*(size+old_radius) for old,old_radius in self.fruit_sites):
                            crown=(crown[0],crown[1],crown[2]+dz)
                            self.stem([anchor,knee,mix(knee,crown,.45),crown],.135,.090)
                            self.fruit(crown,size,True,color)
                            self.fruit_sites.append((trial,size))
                            self.counts['RipeTomatoes']+=color>.70
                            break
        # Wrapped loosely up the vine, then tied into the shared overhead support.
        contour = []
        for i in range(80):
            t = i/79
            p = axis(t)
            contour.append(shift(p,phase+TAU*3.2*t,1.20+.45*math.sin(PI*t),0))
        self.stem(contour+[ (-60.65,y,156.3) ],.105,.105,.64,'TrainingCord',6)
        self.counts['TomatoPlants'] += 1
        self.roots.append(('tomato',x,y))

    def peppers(self,x,y,height):
        r = self.rng
        phi = r.uniform(0,TAU)
        root = (x,y,-.3)
        fork = shift(root,phi,r.uniform(1,3),height*r.uniform(.32,.42))
        self.stem([root, mix(root,fork,.5),fork],.55,.33,.38,sides=9)
        def leaf_at(p,a,length):
            socket = shift(p,a,r.uniform(1.2,2.3),1.0)
            self.stem([p,socket],.10,.06)
            self.leaf(socket,a,length,length*r.uniform(.42,.61),length*r.uniform(-.12,.27),False,r.uniform(.21,.84))
        for i in range(5):
            leaf_at(mix(root,fork,.30+.14*i),phi+2.4*i+r.uniform(-.35,.35),r.uniform(10.2,14.8))
        # A low, leaf-bearing axil softens the open space below the first pepper fork.
        base = mix(root,fork,.70)
        lower = shift(base,phi+1.3,8.6,8.9)
        self.stem([base,mix(base,lower,.45),lower],.19,.065,.49)
        for j in range(4):
            leaf_at(mix(base,lower,.23+.23*j),phi+1.3+(-1)**j*.88,r.uniform(7.6,11.8))
        for branch in range(3):
            a = phi+TAU*branch/3+r.uniform(-.27,.26)
            crotch = shift(fork,a,r.uniform(7.4,11.0),height*r.uniform(.20,.30))
            def primary(f):
                return shift(mix(fork,crotch,f),a,.88*math.sin(PI*f),1.66*math.sin(PI*f))
            self.stem([primary(f/7) for f in range(8)],.30,.205,.4,sides=8)
            for idx in range(3):
                leaf_at(primary(.22+.30*idx),a+(-1)**idx*.98,r.uniform(10.5,15.6))
            for side in (-1,1):
                bearing = a+side*r.uniform(.4,1.13)
                tip = shift(crotch,bearing,r.uniform(3.8,7.8),height*r.uniform(.20,.33))
                def lateral(f):
                    return shift(mix(crotch,tip,f),bearing,.96*math.sin(PI*f),-.73*math.sin(PI*f))
                self.stem([lateral(f/6) for f in range(7)],.19,.085,.48)
                for idx in range(5):
                    pos = lateral(.15+.20*idx)
                    leaf_at(pos,bearing+(-1)**idx*r.uniform(.36,1.32),r.uniform(9.6,13.1)*(1-.096*idx))
                harvest = [(primary(r.uniform(.57,.76)),1.32,1.)] if side==-1 else []
                harvest.append((lateral(r.uniform(.33,.64)),1.,.12))
                if side==1 and (branch+self.counts['PepperPlants'])%2==0:
                    harvest.append((lateral(.87),-1.,.52))
                for k,(pos,offset,stage) in enumerate(harvest):
                    reach = bearing+offset*r.uniform(.66,1.35)
                    crown = shift(pos,reach,r.uniform(3.0,5.2),-r.uniform(3.2,6.3))
                    size = r.uniform(2.95,4.10) if k==0 else r.uniform(2.45,3.45)
                    # Spread pendants in the pepper's crutches. Branches under the
                    # heaviest fruit arch gradually from the node to the calyx.
                    for dz in (0.,-2.4,-4.6,-7.0):
                        trial=(crown[0],crown[1],crown[2]+dz-size*1.08)
                        if all(math.dist(trial,old)>.89*(size+old_radius) for old,old_radius in self.fruit_sites):
                            crown=(crown[0],crown[1],crown[2]+dz)
                            curved=[shift(mix(pos,crown,f/7),reach,1.15*math.sin(PI*f/7),2.6*math.sin(PI*f/7)) for f in range(8)]
                            self.stem(curved,.27,.20,.33)
                            hue=min(1,max(0,stage+r.uniform(-.10,.12)))
                            self.fruit(crown,size,False,hue)
                            self.fruit_sites.append((trial,size))
                            self.counts['RipePeppers']+=hue>.71
                            break
                if side==-1:
                    socket=shift(tip,bearing,1.0,-1.4)
                    self.stem([tip,socket],.08,.055)
                    self.blossom(socket,False)
        self.counts['PepperPlants'] += 1
        self.roots.append(('pepper',x,y))

    def palmate_leaf(self, socket, bearing, span, tilt, kind):
        """Model lobed cucurbit blades radiating from a recessed petiole attachment.

        The edge follows distinct heart-shaped cucumber, round cantaloupe and
        deeply cut watermelon outlines. Each primary vein arches toward its lobe.
        """
        r=self.rng
        count=72 if kind=='WatermelonLeaf' else 56
        rings=10
        phase,asym,roll,age=r.uniform(0,TAU),r.uniform(-.11,.11),r.uniform(-.46,.46),r.uniform(.16,.88)
        forward=(math.cos(bearing),math.sin(bearing),0)
        side=(-math.sin(bearing),math.cos(bearing),0)
        def vertex(i,j):
            f=max(.0005,i/(rings-1)); angle=TAU*j/count
            theta=(angle+PI)%TAU-PI
            c,s=math.cos(theta),math.sin(theta)
            # Angular distances to strong veins. Between the tips the margin is
            # gently scalloped on cantaloupe and deeply divided on watermelon.
            vein_angle=abs(theta)+asym*math.sin(2*theta)
            peaks=[math.exp(-((vein_angle-a)/w)**2) for a,w in ((0.,.44),(1.00,.37),(2.04,.42),(2.62,.23))]
            primary=max(peaks)
            if kind=='WatermelonLeaf':
                length=(.25+.74*primary)*(.63+.44*c)
                length*=1-.13*math.sin(9*theta+.5*phase)**2
            elif kind=='MelonLeaf':
                length=(.76+.23*primary)*(.69+.32*c)
            else:
                length=(.64+.34*primary)*(.65+.41*c)
            notch=.46+.54*min(1.,(abs(abs(theta)-PI)/.51)**.76)
            tooth=.03 if kind=='MelonLeaf' else .065
            length*=notch*(1.-tooth*(.5+.5*math.cos(31*theta+phase)))
            longitudinal=f*length*c*span
            lateral=f*length*s*span*(1.07+asym*s)
            vein=max(math.exp(-((vein_angle-a)/.088)**2) for a in (0.,1.,2.04))
            fold=(.10*vein+.047*math.cos(7*theta+phase)-.057)*f*(1-f)*span
            offset_z=tilt*longitudinal+roll*lateral+fold + span*(.13*f-.23*f**2.8)
            p=add(socket,add(mul(forward,longitudinal),add(mul(side,lateral),(0.,0.,offset_z))))
            u=max(0.,min(1.,.5+lateral/(1.43*span)))
            v=max(0.,min(1.,.2+longitudinal/(1.34*span)))
            return p,(u,v),(age,phase/TAU)
        layer=self.groups[kind]
        base=layer.surface(rings,count+1,vertex)
        layer.smooth_seam(base,rings,count+1)
        self.counts[kind]+=1

    def tendril(self, root, a, length, height):
        """A tapered search segment followed by a coiled apex."""
        r=self.rng
        bend,side=r.uniform(.42,.76),(-math.sin(a),math.cos(a),0)
        coil_radius=r.uniform(.46,.76)
        path=[]
        for i in range(38):
            t=i/37; turn=max(0,(t-.29)/.71)
            mid=shift(root,a,length*t,height*t)
            disp=coil_radius*min(1,turn*6)*(1-.52*turn)
            p=add(mid,add(mul(side,disp*math.sin(15.2*turn)),
                          (0,0,disp*(math.cos(15.2*turn)-1)+bend*math.sin(PI*t))))
            path.append(p)
        self.stem(path,.089,.029,.62,sides=5)
        self.counts['CoiledTendrils']+=1

    def squash_flower(self, socket, a, size):
        """Five united, crinkled petals with a recessed orange throat."""
        r=self.rng
        phi,seed=r.uniform(0,TAU),r.random()
        axis=unit((math.cos(a)*.82,math.sin(a)*.82,.55))
        side=(-math.sin(a),math.cos(a),0); up=cross(axis,side)
        def vertex(i,j):
            f=i/6; t=TAU*j/45
            outline=(.67+.33*math.cos(5*t+phi))*(1+.047*math.sin(15*t+phi))
            rad=size*(.055+f*outline)
            rise=size*(.12+.70*math.sin(f*PI*.75)-.21*f)
            p=add(socket,add(mul(axis,rise),add(mul(side,rad*math.cos(t)),mul(up,rad*math.sin(t)))))
            return p,(f,j/45),(.09+.22*(1-f),seed)
        m=self.groups['Blossom'];base=m.surface(7,46,vertex)
        m.smooth_seam(base,7,46)
        self.stem([socket,add(socket,mul(axis,.76*size))],.16*size,.10*size,.08,'Blossom')
        self.counts['Blossoms']+=1

    def cucumber_fruit(self,crown,length,radius,a,young):
        r=self.rng
        amplitude=r.uniform(.044,.13)*length
        phase=r.uniform(0,TAU)
        seed=r.random()
        ribs=r.choice((7,8,9))
        taper=r.uniform(.73,.9)
        def vertex(i,j):
            f=max(.0001,min(.9999,i/24))
            phi=TAU*j/32
            # Thick usable central cylinder narrows into the pedicel, with a
            # rounded blossom end. Bend is more marked toward the lower third.
            section=math.sin(PI*f)**.31*(.76+.31*math.sin(.84*PI*f))*(taper+(1-taper)*f)
            section*=1+.052*math.cos(ribs*phi+phase+.55*math.sin(PI*f))+.021*math.cos(3*phi+phase)
            mid=shift(crown,a,amplitude*f**1.65,-length*f)
            p=add(mid,(radius*section*math.cos(phi),radius*section*.95*math.sin(phi),0))
            return p,(j/32,f),(young,seed)
        m=self.groups['CucumberFruit'];base=m.surface(25,33,vertex)
        m.smooth_seam(base,25,33)
        self.counts['Cucumbers']+=1

    def cucumber(self,x,y,height,heading):
        r=self.rng
        self.roots.append(('cucumber',x,y))
        self.counts['CucumberPlants']+=1
        seed=r.uniform(0,TAU)
        def axis(f):
            # A hand-trained leader winds about its support then turns along the head wire.
            z=-.42+height*min(1,f/.84)
            if f>.84: z-=3.*math.sin(PI*(f-.84)/.16)
            return (x+1.56*(math.sin(20*f+seed)-math.sin(seed))-.8*f,
                    y+1.48*(math.cos(20*f+seed)-math.cos(seed))+heading*22.*max(0.,(f-.84)/.16),z)
        self.stem([axis(i/55) for i in range(56)],.51,.109,.43,sides=8)
        self.stem([(x,y,1.),(x-.45,y+.54,height*.53),(x-.18,y,146.)],.088,.088,.58,'TrainingCord',6)
        sites=[]
        for j in range(14):
            f=.094+j*.066
            a=seed+j*2.39+r.uniform(-.18,.18)
            origin=axis(f)
            stem_length=r.uniform(5.1,9.4)
            # Leaves and fruit hang on alternate sides of the climbing stem;
            # lower blades catch light toward the aisle and upper ones towards the glass.
            socket=shift(origin,a,stem_length,r.uniform(1.5,4.8))
            self.stem([origin,shift(mix(origin,socket,.5),a,.4,1.6),socket],.21,.13,.47)
            span=(12.2+5.6*math.sin(PI*f))*r.uniform(.84,1.10)
            self.palmate_leaf(socket,a+r.uniform(-.28,.28),span,r.uniform(-.30,.13),'CucumberLeaf')
            if j%2==0:
                self.tendril(origin,a+1.4,r.uniform(4,7),r.uniform(2,6))
            if j<2:
                continue
            if j>10 and j%2:
                self.squash_flower(shift(origin,a,2.,-.7),a,1.95)
                continue
            # Pendulous fruit on separate axils beyond the sunward leaf.
            hang=PI/2*(1 if j%2 else -1)+r.uniform(-.55,.55)
            pedicel=shift(origin,hang,r.uniform(4,7),-1.3)
            crown=shift(pedicel,hang,1.1,-1.4)
            length=r.uniform(13.2,21.5) if j<10 else r.uniform(6.1,12.5)
            radius=length*r.uniform(.115,.146)
            if any(math.dist(crown,old)<.47*max(length,other) for old,other in sites):
                continue
            self.stem([origin,shift(mix(origin,pedicel,.5),hang,0,.82),pedicel,crown],.25,.16,.39)
            self.cucumber_fruit(crown,length,radius,hang,r.uniform(.23,.87))
            sites.append((crown,length))

    def melon_fruit(self,center,radius,kind,phi):
        r=self.rng
        watermelon=kind=='Watermelon'
        elongation=r.uniform(1.20,1.37) if watermelon else r.uniform(.99,1.10)
        phase=r.uniform(0,TAU); seed=r.random(); age=r.uniform(.53,.97)
        axis=(math.cos(phi),math.sin(phi),0.)
        side=(-math.sin(phi),math.cos(phi),0.)
        grooves=r.choice((8,9,10))
        width=radius*r.uniform(.93,1.0)
        def vertex(i,j):
            t=max(.0001,min(.9999,i/30)); p=TAU*(j/48-.47)
            sin_lat=math.sin(PI*t); cos_lat=math.cos(PI*t)
            # Subtle suture depressions on cantaloupe and asymmetric body on the field side.
            rib=.009 if watermelon else .030
            rad=sin_lat**(.92 if watermelon else .87)*(1-rib*math.cos(grooves*p+phase)**6)
            dep=rad*math.sin(p)
            h=radius*(.90*dep+.033*math.cos(2*p+phase)*sin_lat)
            if h < -.73*radius:
                h=-.73*radius+(h+.73*radius)*.55
            depth=radius*elongation*(cos_lat-.057*math.copysign(abs(cos_lat)**19,cos_lat))
            pos=add(center,add(mul(axis,depth),add(mul(side,width*rad*math.cos(p)),(0,0,h))))
            return pos,(j/48,t),(age,seed)
        m=self.groups[kind];base=m.surface(31,49,vertex)
        m.smooth_seam(base,31,49)
        self.counts['Watermelons' if watermelon else 'Cantaloupes']+=1
        return add(center,mul(axis,radius*elongation*.945))

    def melon_vine(self,kind,root,stations,fruits):
        r=self.rng
        self.roots.append((kind.lower(),root[0],root[1]))
        self.counts['MelonVines']+=1
        leaf_kind='WatermelonLeaf' if kind=='Watermelon' else 'MelonLeaf'
        ordered=[(root[0],root[1],-.32)]+[(x,y,1.6+r.uniform(0,.7)) for x,y in stations]
        main=[ordered[0]]
        for a,b in zip(ordered,ordered[1:]):
            for k in range(1,8):
                f=k/7
                p=mix(a,b,f)
                main.append((p[0]+1.02*math.sin(PI*f),p[1],p[2]+.33*math.sin(PI*f)))
        self.stem(main,.39,.13,.42,sides=8)
        for k in range(4,len(main)-1,3):
            p=main[k]
            a=(PI if root[0]>0 else 0)+(-1)**k*r.uniform(.80,2.25)
            # Low runners lift the leaf lamina off the soil on a fleshy petiole.
            elevation=r.uniform(8.3,13.0)
            socket=shift(p,a,r.uniform(4.8,9.4),elevation)
            self.stem([p,shift(mix(p,socket,.5),a,.77,1.55),socket],.22,.126,.46)
            self.palmate_leaf(socket,a,r.uniform(9.1,14.8),r.uniform(-.23,.13),leaf_kind)
            if k%2:
                self.tendril(p,a+1.2,r.uniform(3,5),r.uniform(3,4.3))
        for index,(x,y,radius) in enumerate(fruits):
            phi=(-1)**index*r.uniform(.70,1.40)+(PI if root[0]>0 else 0)
            center=(x,y,.821*radius)
            stem_end=self.melon_fruit(center,radius,kind,phi)
            nearest=min(main,key=lambda p:math.dist(p,stem_end))
            midway=shift(mix(nearest,stem_end,.57),phi+.5,1.7,1.9)
            self.stem([nearest,mix(nearest,midway,.48),midway,mix(midway,stem_end,.44),stem_end],.27,.29,.48,sides=8)
            self.tendril(midway,phi-.68,r.uniform(2.3,4.),1.5)
        for tip in main[-7::4]:
            self.squash_flower(add(tip,(0,0,3)),r.uniform(0,TAU),2.2)

    def grow(self):
        for i,(y,height) in enumerate(((-76,145),(-23,152),(33,141),(89,151))):
            self.tomatoes(-60.8+(i%2)*1.7,y,height)
        for i,(y,height) in enumerate(((-74,91),(-22,99),(34,86),(89,98))):
            self.peppers(64.1-(i%2)*1.4,y,height)
        for y,height,heading in ((-50,143,-1),(16,145,-1),(78,142,1)):
            self.cucumber(82,y,height,heading)
        self.melon_vine('Cantaloupe',(-79,-113),[(-83,-98),(-71,-72),(-78,-46),(-84,-18),(-71,9),(-82,34),(-76,60),(-79,86)],
                        [(-67,-101,8.0),(-56,-49,7.65),(-76,4,8.55),(-69,61,7.35)])
        self.melon_vine('Watermelon',(76,-112),[(84,-96),(77,-68),(86,-46),(79,-17),(85,9),(72,33),(82,61),(79,82)],
                        [(68,-98,9.45),(62,-46,8.60),(68,8,10.15),(61,59,8.7)])
        # Independent bamboo supports on opposite beds; cucumber ropes wind up the
        # outer row, leaving the central sunken walking aisle free from any crossbar.
        for x,front,rear,bar in ((-60.65,-94.,109.,156.3),(81.82,-81.,110.,146.)):
            for y in (front,rear):
                self.stem([(x+.6,y,-.7),(x+.4,y,bar*.56),(x,y,bar+1.30)],1.00,.77,.48,'Bamboo',12)
                spiral=[(x+1.0*math.sin(TAU*t/16),y+.93*math.cos(TAU*t/16),bar-1.5+t*.044) for t in range(62)]
                self.stem(spiral,.128,.128,.62,'TrainingCord',6)
            self.stem([(x,front-2.,bar),(x+.22,(front+rear)/2,bar-.24),(x,rear+2.,bar)],.89,.73,.54,'Bamboo',12)
        # Shoots turning away from the glass flatten gently across their last
        # few centimetres. Transform normals with the same local deformation.
        for group in self.groups.values():
            for i,((x,y,z),(nx,ny,nz)) in enumerate(zip(group.points,group.normals)):
                if x < -84:
                    slope = math.exp((x+84)/9)
                    x, nx = -84-9*(1-slope), nx/slope
                if y < -111:
                    slope = math.exp((y+111)/10)
                    y, ny = -111-10*(1-slope), ny/slope
                if x > 83:
                    slope = math.exp((83-x)/10)
                    x, nx = 83+10*(1-slope), nx/slope
                if abs(x)<52.:
                    sign=math.copysign(1.,x)
                    slope=math.exp((abs(x)-52.)/9.3)
                    x,nx=sign*(52.-9.3*(1-slope)),nx/slope
                if y > 113:
                    slope = math.exp((113-y)/10)
                    y, ny = 113+10*(1-slope), ny/slope
                group.points[i] = (x,y,z)
                group.normals[i] = (nx,ny,nz)
        return self


def write_glb(mesh, path):
    """UE +X,+Y,+Z centimetres to glTF +X,+Z,+Y metres, preserving the authored UV sets."""
    blob = bytearray()
    accessors, views = [], []
    def accessor(values, kind, width, indices=False, bounds=None):
        buffer = array('I' if indices else 'f', values).tobytes()
        blob.extend(b'\0'*(-len(blob)%4))
        views.append(dict(buffer=0,byteOffset=len(blob),byteLength=len(buffer),target=34963 if indices else 34962))
        blob.extend(buffer)
        entry = dict(bufferView=len(views)-1,componentType=5125 if indices else 5126,
                     count=len(buffer)//(4*width),type=kind)
        if bounds is not None:
            entry['min'],entry['max']=bounds
        accessors.append(entry)
        return len(accessors)-1
    def convert(p,scale):
        return (p[0]*scale,p[2]*scale,p[1]*scale)
    pos = [convert(p,.01) for p in mesh.points]
    bounds = [list(map(f,zip(*pos))) for f in (min,max)]
    attr = {'POSITION':accessor((x for p in pos for x in p),'VEC3',3,bounds=bounds),
            'NORMAL':accessor((x for n in mesh.normals for x in convert(unit(n),1)),'VEC3',3),
            'TEXCOORD_0':accessor((x for uv in mesh.uv for x in uv),'VEC2',2),
            'TEXCOORD_1':accessor((x for uv in mesh.variation for x in uv),'VEC2',2)}
    def winding():
        for i in range(0,len(mesh.indices),3):
            a,b,c=mesh.indices[i:i+3]
            yield from (a,c,b)
    idx = accessor(winding(),'SCALAR',1,True)
    doc = dict(asset={'version':'2.0','generator':'Dom kitchen garden'},scene=0,scenes=[{'nodes':[0]}],
               nodes=[{'mesh':0,'name':path.stem}],meshes=[{'name':path.stem,'primitives':[{'attributes':attr,'indices':idx}]}],
               buffers=[{'byteLength':len(blob)}],bufferViews=views,accessors=accessors)
    js = json.dumps(doc,separators=(',',':'),allow_nan=False).encode()
    js += b' ' * (-len(js)%4)
    blob.extend(b'\0'*(-len(blob)%4))
    path.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(js)+len(blob))+struct.pack('<I4s',len(js),b'JSON')+js
                     +struct.pack('<I4s',len(blob),b'BIN\0')+blob)


def prepare(output):
    folder = Path(output)/'assets'/'greenhouse-crops'
    folder.mkdir(parents=True,exist_ok=True)
    garden = Garden().grow()
    triangle_counts = {}
    for key,mesh in garden.groups.items():
        if not mesh.points or not all(math.isfinite(n) for p in mesh.points for n in p):
            raise ValueError('Invalid crop geometry '+key)
        if any(abs(x)>=94.5 or abs(x)<=42 or abs(y)>=124.5 or z>190.-42./95.*abs(x) or z< -1.8 for x,y,z in mesh.points):
            raise ValueError('Crop exceeds the greenhouse envelope '+str((key,tuple((min(v),max(v)) for v in zip(*mesh.points)))))
        write_glb(mesh,folder/(key+'.glb'))
        triangle_counts[key]=len(mesh.indices)//3
    data = dict(triangles=triangle_counts,counts=dict(garden.counts),roots=garden.roots)
    (folder/'geometry.json').write_text(json.dumps(data,indent=2)+'\n')
    return data


# Pigment and cuticle are evaluated in each blade's own UV space. Secondary
# veins join the midrib and bend towards the tips; their width filters at distance.
NOISE = """
float2 q=UV*float2(79,97)+23.14*Var.y;
float2 cell=floor(q), fr=frac(q); fr=fr*fr*(3.-2.*fr);
float4 h=frac(sin(dot(cell,float2(13.157,79.521))+float4(0,13.157,79.521,92.678))*16371.57);
float grain=lerp(lerp(h.x,h.y,fr.x),lerp(h.z,h.w,fr.x),fr.y)-.5;
float cloud=.5+.24*sin(11*UV.x+8.4*UV.y+Var.y*29.)+.16*sin(22.5*UV.y-UV.x*23.6+8.*Var.y)
              +.09*sin(51.*UV.x+18.*UV.y);
"""
LEAF_SCAN = {
    'Scan': ('albedo_ea1df142c2a8ae66_pot','COLOR'),
    'ScanNormal': ('normal_9f4d76e05eddcbe9_pot','NORMAL'),
    'ScanRoughness': ('roughness_42f3e8749cb83df3_pot','MASKS'),
}
SCAN_UV = """
float t=saturate(UV.y);
float width=.395*pow(max(.028,sin(3.14159265*t)),.75);
float center=.483+.042*t+.008*sin(4.*t);
return float2(center+(2.*UV.x-1.)*width,.830-.758*t);
"""
LEAF = NOISE+"""
float lightness=dot(Scan,float3(.2126,.7152,.0722));
float detail=clamp(sqrt(max(lightness,.002)/.052),.57,1.51);
float3 pigment=lerp(DARK,LIGHT,.18+.56*Var.x+.10*cloud);
float3 base=pigment*detail*(.93+.075*cloud+.034*grain);
base=lerp(base,clamp(Scan*float3(.78,1.04,.81),.003,.25),.18);
return float4(base,ROUGH+.20*saturate(ScanRoughness)+.023*grain);
"""
# Smooth periodic value fields yield actual shallow tangent slopes as well as
# pigment patterns. Analytic gradients of the interpolation stay bounded and
# fade as each scale becomes sub-pixel in wider garden views.
def fruit_noise(name, columns, rows):
    return """
float NAME; float2 NAMEgrad;
{
    float2 dims=float2(COLS.,ROWS.);
    float2 q=UV*dims+float2(seed*4.,seed*17.);
    float2 c=floor(q),f=frac(q),k=f*f*(3.-2.*f),dk=6.*f*(1.-f);
    float2 ix=float2(c.x,c.x+1.); ix-=dims.x*floor(ix/dims.x);
    float2 iy=float2(c.y,c.y+1.);
    float4 h=frac(sin(float4(ix.x,ix.y,ix.x,ix.y)*17.132+iy.xxyy*91.112+seed*39.)*12873.427);
    float a=lerp(h.x,h.y,k.x),b=lerp(h.z,h.w,k.x);
    float2 footprint=fwidth(q);
    float resolve=1.-smoothstep(.42,1.18,max(footprint.x,footprint.y));
    NAME=lerp(.5,lerp(a,b,k.y),resolve);
    NAMEgrad=float2(lerp(h.y-h.x,h.w-h.z,k.y)*dk.x,(b-a)*dk.y)*resolve;
}
""".replace('NAME',name).replace('COLS',str(columns)).replace('ROWS',str(rows))


FRUIT_FIELDS = """
float seed=Var.y, phi=6.2831853*UV.x, phase=6.2831853*seed, t=saturate(UV.y);
float strip=.5+.5*cos(4.*phi+phase+.84*sin(2.*phi-8.*t));
float shoulder=(1.-smoothstep(.04,.32+.14*strip,t))*(.46+.54*strip);
float scar=smoothstep(.94+.017*strip,.987,t)*(.75+.23*strip);
""" + fruit_noise('blush',8,6)+fruit_noise('peel',28,17)+fruit_noise('pores',88,55)
FRUIT = FRUIT_FIELDS+"""
float stage=saturate(Var.x+.22*(blush-.5)+.066*(peel-.5)-.27*shoulder+.046*(t-.5));
float3 col=lerp(GREEN,BREAKER,smoothstep(.18,.58,stage));
col=lerp(col,RIPE,smoothstep(.40,.80,stage));
float warm=.46*blush+.31*peel+.23*seed;
col*=lerp(float3(.77,.83,.88),float3(1.17,1.075,1.02),warm);
col*=1.-.135*shoulder;
float bloom=smoothstep(.40,.80,.61*blush+.39*peel);
float lenticel=smoothstep(.76,.95,pores)*(.16+.84*peel);
col=lerp(col,float3(.18,.117,.062),.097*lenticel);
col=lerp(col,float3(.113,.064,.038),scar);
float rough=ROUGH+.062*(peel-.5)+.032*(pores-.5)+.041*bloom+.036*shoulder+.19*scar;
return float4(col,clamp(rough,.22,.57));
"""
FRUIT_NORMAL = FRUIT_FIELDS+"""
float pole=smoothstep(.012,.10,t)*(1.-smoothstep(.90,.99,t));
float2 textureSlope=blushgrad*BROAD+peelgrad*SKIN+poresgrad*.020;
float wrinkles=.019*sin(7.*phi+.40*sin(3.*phi+phase)-4.8*t)*shoulder;
return normalize(float3(-textureSlope.x*pole+wrinkles,-textureSlope.y*pole,1.));
"""


def fruit_normal(key):
    return (FRUIT_NORMAL.replace('BROAD','.060' if key=='PepperFruit' else '.038')
            .replace('SKIN','.043' if key=='PepperFruit' else '.036'))


def shader(key):
    if key in FOLIAGE:
        palette={
            'TomatoLeaf':('float3(.020,.040,.011)','float3(.078,.132,.035)','.49'),
            'PepperLeaf':('float3(.016,.036,.012)','float3(.054,.105,.026)','.38'),
            'CucumberLeaf':('float3(.021,.045,.012)','float3(.096,.148,.038)','.53'),
            'MelonLeaf':('float3(.025,.043,.016)','float3(.101,.136,.049)','.56'),
            'WatermelonLeaf':('float3(.022,.040,.025)','float3(.076,.118,.063)','.52'),
        }
        dark,light,rough=palette[key]
        return LEAF.replace('DARK',dark).replace('LIGHT',light).replace('ROUGH',rough)
    if key in CUCURBIT_FRUITS:
        return getattr(skins,CUCURBIT_FRUITS[key])
    if key in ('TomatoFruit','PepperFruit'):
        tomato=key=='TomatoFruit'
        return (FRUIT.replace('GREEN','float3(.076,.113,.033)' if tomato else 'float3(.022,.059,.015)')
                .replace('BREAKER','float3(.252,.103,.033)' if tomato else 'float3(.208,.101,.029)')
                .replace('RIPE','float3(.273,.031,.020)' if tomato else 'float3(.215,.032,.022)')
                .replace('ROUGH','.285' if tomato else '.258'))
    if key=='HerbaceousStem':
        return NOISE+"""
float3 c=lerp(float3(.025,.070,.013),float3(.117,.192,.049),Var.x);
return float4(c*(.86+.19*cloud+.09*grain+.045*cos(6.283185*UV.x*8.)),.63+.09*grain);
"""
    if key=='Blossom':
        return NOISE+"""
float3 c=lerp(float3(.77,.49,.012),float3(.80,.76,.60),smoothstep(.24,.82,Var.x));
return float4(c*(.91+.11*UV.y+.04*grain),.52+.055*grain);
"""
    if key=='TrainingCord':
        return NOISE+"""
float twist=.5+.5*cos(6.283*(3.*UV.x-79.*UV.y));
return float4(float3(.281,.209,.110)*(.71+.25*twist+.075*grain),.79+.07*grain);
"""
    return NOISE+"""
float streak=sin(6.283*UV.x*19.+.45*sin(9.*UV.y));
float joint=1.-smoothstep(.008,.026,abs(frac(8.5*UV.y+.17)-.5));
return float4(float3(.32,.225,.102)*(.89+.09*streak+.10*grain-.24*joint),.53+.07*grain);
"""


def require(ok,message):
    if not ok:
        raise RuntimeError(message)


def create_material(u, folder, key):
    lib = u.MaterialEditingLibrary
    tools = u.AssetToolsHelpers.get_asset_tools()
    m = tools.create_asset('M_'+key,folder,u.Material,u.MaterialFactoryNew())
    require(m,'Unable to create crop material '+key)
    foliage = key in FOLIAGE or key=='Blossom'
    if foliage:
        enum = next(getattr(u.MaterialShadingModel,s) for s in dir(u.MaterialShadingModel)
                    if s.replace('_','').replace('MSM','').upper()=='TWOSIDEDFOLIAGE')
        m.set_editor_property('shading_model',enum)
    m.set_editor_property('two_sided',foliage or key=='HerbaceousStem')
    def node(cls,x,y,**props):
        n=lib.create_material_expression(m,cls,x,y)
        for p,v in props.items():
            n.set_editor_property(p,v)
        return n
    def connect(source,target,pin):
        require(lib.connect_material_expressions(source,'',target,pin),'Missing crop shader pin '+pin)
    def bind(expr,prop):
        require(lib.connect_material_property(expr,'',getattr(u.MaterialProperty,'MP_'+prop)),'Missing crop shader output '+prop)
    def custom(label,code,inputs,width,x,y):
        pins=[]
        for name in inputs:
            pin=u.CustomInput()
            pin.set_editor_property('input_name',name)
            pins.append(pin)
        expr=node(u.MaterialExpressionCustom,x,y,code=code,description=label,inputs=pins,
                  output_type=getattr(u.CustomMaterialOutputType,'CMOT_FLOAT'+str(width)))
        for name,(source,channel) in inputs.items():
            require(lib.connect_material_expressions(source,channel,expr,name),'Missing crop material link '+name)
        return expr
    uv=node(u.MaterialExpressionTextureCoordinate,-1120,0,coordinate_index=0)
    var=node(u.MaterialExpressionTextureCoordinate,-920,270,coordinate_index=1)
    pbr_inputs={'UV':(uv,''),'Var':(var,'')}
    if key in FOLIAGE:
        scan_uv=custom('Interior of registered leaf scan',SCAN_UV,{'UV':(uv,'')},2,-900,0)
        for index,(name,(asset,sampler)) in enumerate(LEAF_SCAN.items()):
            path='/Game/Brezi/Exterior20260926/Textures/T_Exterior_'+asset
            tex=u.EditorAssetLibrary.load_asset(path)
            require(isinstance(tex,u.Texture2D),'Missing registered CC0 plant scan '+path)
            sample=node(u.MaterialExpressionTextureSample,-675,index*155,texture=tex,
                        sampler_type=getattr(u.MaterialSamplerType,'SAMPLERTYPE_'+sampler))
            connect(scan_uv,sample,'UVs')
            if name=='ScanNormal':
                # Source V runs tip to petiole, while the blade V runs from petiole to tip.
                strength='.63' if key=='PepperLeaf' else '.74'
                relief=custom('Registered vein relief','return normalize(float3(N.x,-N.y,max(N.z,.2)/'+strength+'));',
                              {'N':(sample,'RGB')},3,-370,330)
                bind(relief,'NORMAL')
            else:
                pbr_inputs[name]=(sample,'R' if name=='ScanRoughness' else 'RGB')
    if key in ('TomatoFruit','PepperFruit') or key in CUCURBIT_FRUITS:
        skin_normal=fruit_normal(key) if key in ('TomatoFruit','PepperFruit') else getattr(skins,CUCURBIT_FRUITS[key]+'_NORMAL')
        relief=custom(key+' physical skin relief',skin_normal,
                      {'UV':(uv,''),'Var':(var,'')},3,-370,330)
        bind(relief,'NORMAL')
    pbr=custom(key+' pigment and roughness',shader(key),pbr_inputs,4,-370,0)
    rgb = node(u.MaterialExpressionComponentMask,-200,0,r=True,g=True,b=True,a=False)
    rough = node(u.MaterialExpressionComponentMask,-200,130,r=False,g=False,b=False,a=True)
    connect(pbr,rgb,'')
    connect(pbr,rough,'')
    bind(rgb,'BASE_COLOR')
    bind(rough,'ROUGHNESS')
    if key in ('TomatoFruit','PepperFruit') or key in CUCURBIT_FRUITS:
        spec=node(u.MaterialExpressionConstant,0,250,r=.48 if key=='PepperFruit' else .45 if key=='TomatoFruit' else .34)
        bind(spec,'SPECULAR')
    if foliage:
        transmitted = node(u.MaterialExpressionMultiply,0,240,const_b=.48)
        connect(rgb,transmitted,'A')
        bind(transmitted,'SUBSURFACE_COLOR')
    require(not list(lib.recompile_material(m) or []),'Crop shader failed '+key)
    require(u.EditorAssetLibrary.save_loaded_asset(m,False),'Unable to save crop shader '+key)
    return m


def import_meshes(u,folder, source, expected):
    assets = u.EditorAssetLibrary
    pipeline=assets.duplicate_asset('/Game/Brezi/Pipeline/GLTFSceneAssets',folder+'/CropImportSettings')
    require(pipeline,'Missing greenhouse crop geometry import settings')
    pipeline.set_editor_property('use_source_name_for_asset',False)
    mesh_pipeline=pipeline.get_editor_property('mesh_pipeline')
    for k,v in dict(combine_static_meshes_behavior=u.InterchangeCombineStaticMeshesBehavior.DO_NOT_COMBINE,
                    collision=False,build_nanite=False,generate_lightmap_u_vs=False).items():
        mesh_pipeline.set_editor_property(k,v)
    common=pipeline.get_editor_property('common_meshes_properties')
    for k,v in dict(remove_degenerates=False,recompute_normals=False,recompute_tangents=True,use_full_precision_u_vs=True).items():
        common.set_editor_property(k,v)
    mat_pipeline=pipeline.get_editor_property('material_pipeline')
    mat_pipeline.set_editor_property('import_materials',False)
    mat_pipeline.get_editor_property('texture_pipeline').set_editor_property('import_textures',False)
    params=u.ImportAssetParameters()
    for k,v in dict(is_automated=True,force_show_dialog=False,replace_existing=False,
                    override_pipelines=[u.SoftObjectPath(pipeline.get_path_name())]).items():
        params.set_editor_property(k,v)
    manager=u.InterchangeManager.get_interchange_manager_scripted()
    registry=u.AssetRegistryHelpers.get_asset_registry()
    result={}
    for key,n in expected.items():
        target=folder+'/Geometry/'+key
        src=manager.create_source_data(str(source/(key+'.glb')))
        require(manager.import_asset(target,src,params),'Unable to import greenhouse geometry '+key)
        registry.scan_paths_synchronous([target],force_rescan=True)
        meshes=[m for p in assets.list_assets(target,recursive=True,include_folder=False)
                if isinstance(m:=assets.load_asset(p),u.StaticMesh)]
        require(len(meshes)==1,'Expected one crop mesh in '+target)
        result[key]=meshes[0]
        require(meshes[0].get_num_triangles(0)>=int(n*.985),'Unexpected crop mesh reduction '+key)
    return result


def apply(u,actors,output,namespace):
    import greenhouse_layout as layout
    folder=namespace+'/KitchenGardenCrops'
    source=Path(output)/'assets'/'greenhouse-crops'
    data=prepare(output)
    meshes=import_meshes(u,folder,source,data['triangles'])
    pos=u.Vector(*layout.world_point(0,0,0))
    rotation=u.Rotator(roll=0.,pitch=0.,yaw=layout.YAW_DEG)
    report=dict(addedActors=[],parts=[],counts=data['counts'],triangles=data['triangles'],roots=data['roots'],
                foliageSurface={'source':'https://www.cgbookcase.com/textures/green-leaf-12','license':'CC0-1.0',
                                'registeredTextures':{k:v[0] for k,v in LEAF_SCAN.items()}})
    for key,mesh in meshes.items():
        m=create_material(u,folder,key)
        mesh.set_material(0,m)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Saving crop mesh failed '+key)
        actor=actors.spawn_actor_from_class(u.StaticMeshActor,pos,rotation)
        actor.set_actor_label('Kitchen garden '+key)
        actor.set_editor_property('tags',['BreziVisualUpgrade20261008',TAG])
        c=actor.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_static_mesh(mesh)
        c.set_material(0,m)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        report['addedActors'].append(actor.get_path_name())
        report['parts'].append(dict(key=key,actor=actor.get_path_name(),mesh=mesh.get_path_name(),material=m.get_path_name(),
                                    triangles=mesh.get_num_triangles(0)))
    return report


def verify(u,actors,report):
    lookup={actor.get_path_name():actor for actor in actors.get_all_level_actors()}
    for item in report['parts']:
        a=lookup[item['actor']]
        c=a.get_component_by_class(u.StaticMeshComponent)
        m=c.get_editor_property('static_mesh')
        require(m.get_path_name()==item['mesh'] and m.get_num_triangles(0)==item['triangles']
                and c.get_material(0).get_path_name()==item['material']
                and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION
                and not c.get_editor_property('can_ever_affect_navigation')
                and TAG in [str(t) for t in a.get_editor_property('tags')], 'Greenhouse crop binding differs '+item['key'])
    return dict(verifiedGroups=len(report['parts']),**report['counts'])


if __name__=='__main__':
    import sys
    print(json.dumps(prepare(sys.argv[1]),indent=2))
