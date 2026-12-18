"""Small-scale, collision-free furnishings for the C/B/B scene. All dimensions in cm.

One palette-addressed mesh per local group, not one actor per pencil, seam or leaf.
The geometry is authored in the existing Unreal frame against the actual furniture.
"""
from importlib import util
from math import cos, sin, tau, pi
from pathlib import Path
from random import Random


def sibling(name):
    spec = util.spec_from_file_location(name.replace('-', '_'), Path(__file__).with_name(name+'.py'))
    module = util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


geo = sibling('garden-greenhouse-beds')
hardware = sibling('interior-textiles-utility')
slab = sibling('garden-gate-cabinet-geometry').slab
plus, scale, unit, cross = hardware.plus, hardware.scale, hardware.unit, hardware.cross
Z = (0., 0., 1.)
# sRGB, roughness. Final row includes only metals.
PALETTE = {
    'canvas': ('ded4bf', .83), 'wool': ('b58667', .89), 'stripe': ('774e37', .82), 'cord': ('d7b697', .82),
    'sage': ('87937a', .84), 'towel': ('eee9df', .87), 'linen': ('b9b1a3', .81), 'hemp': ('9a8b6a', .87),
    'porcelain': ('e4dfd4', .23), 'smoke': ('424747', .28), 'celadon': ('879f91', .24), 'clay': ('ad6848', .63),
    'kettle': ('262b28', .31), 'speckle': ('bda992', .33), 'amber': ('693314', .17), 'glaze': ('66828a', .21),
    'ink': ('242426', .52), 'green': ('445244', .5), 'wax': ('e5d7bd', .48), 'honey': ('dba348', .51),
    'denim': ('476884', .58), 'berry': ('ad5b4c', .59), 'blush': ('d29381', .65), 'oxide': ('864730', .56),
    'lemon': ('e3b331', .41), 'orange': ('d97721', .44), 'lime': ('89913c', .45), 'pulp': ('eed78e', .55),
    'leaf': ('4e723c', .53), 'bud': ('809948', .49), 'stem': ('617535', .68), 'olive': ('60714e', .57),
    'pine': ('314f30', .57), 'fig': ('385632', .52), 'sprout': ('90a855', .52), 'reed': ('ae9154', .7),
    'soil': ('35281d', .88), 'coffee': ('361e15', .16), 'cream': ('c99050', .42), 'bark': ('71533b', .73),
    'pages': ('e6ddcc', .72), 'fold': ('c5bba9', .67), 'paper': ('efe7d9', .75), 'oat': ('b09c7f', .63),
    'linenbook': ('48443e', .74), 'bluebook': ('354653', .66), 'ochre': ('bb8241', .58), 'redbook': ('944637', .69),
    'walnut': ('715039', .42), 'endgrain': ('a88255', .49), 'oak': ('b68f61', .48), 'ash': ('cda777', .45),
    'cork': ('a97f56', .68), 'teak': ('96613f', .41), 'beech': ('c19b73', .43), 'ebony': ('44342c', .42),
    'brass': ('d6b074', .31), 'steel': ('c0bfbc', .27), 'pewter': ('9e9a92', .37), 'darksteel': ('5a5955', .39),
}
INDEX = {key: i for i, key in enumerate(PALETTE)}


class Group(geo.Part):
    def __init__(self, key):
        super().__init__(key)
        self.row['id'] = 'DomLiving'+key
        self.key = key
        self.material = None

    def colour(self, key):
        self.material = key
        return self

    def surface(self, vertices, faces, uvs=None):
        # UV0 addresses one 32px paint swatch. Retain a small valid tangent chart
        # inside each swatch. World-metric relief is sampled separately.
        n = INDEX[self.material]
        u, v = (n % 8+.5)/8, (n//8+.5)/8
        if uvs is None:
            uvs = [(x*.01, y*.01) for x, y, _ in vertices]
        a, b = uvs[0]
        super().surface(vertices, faces, [(u+(x-a)*.009, v+(y-b)*.009) for x, y in uvs])

    def turn(self, pigment, origin, profile, segments=22, direction=Z):
        hardware.turned(self.colour(pigment), origin, direction, profile, segments)

    def bar(self, pigment, a, b, radius, sides=8):
        hardware.rod(self.colour(pigment), a, b, radius, sides)

    def pad(self, pigment, center, width, depth, height, radius=.3, bevel=.07, angle=0):
        x, y, z = center
        points = self.row['verticesCm']
        start = len(points)
        slab(self.colour(pigment), -width/2, width/2, -depth/2, depth/2, z, z+height, radius, bevel)
        for i in range(start, len(points)):
            u, v, w = points[i]
            points[i] = (x+u*cos(angle)-v*sin(angle), y+u*sin(angle)+v*cos(angle), w)


def tube(g, pigment, curve, radius, sides=7):
    """Sweep without a discontinuity when the tangent crosses a principal axis."""
    sections = []
    for i, p in enumerate(curve):
        axis = unit(hardware.minus(curve[min(i+1, len(curve)-1)], curve[max(0, i-1)]))
        if not i:
            u, v = hardware.basis(axis)
        else:
            v = unit(cross(axis, u))
            u = cross(v, axis)
        sections.append([plus(p, plus(scale(u, radius*cos(tau*j/sides)), scale(v, radius*sin(tau*j/sides))))
                         for j in range(sides)])
    hardware.rings(g.colour(pigment), sections)
    g.face(sections[0][::-1])
    g.face(sections[-1])


def plant(g, origin, size=1., pot='porcelain', seed=12, vase=False):
    """Curved stems with paired, folded double-skin leaves. No masked cards."""
    rng = Random(seed)
    point = lambda x, y, z: plus(origin, (x*size, y*size, z*size))
    profile = ([(0, 5), (.4, 5.2), (3, 7.3), (6.6, 8), (9, 7.6), (12, 6), (15, 3.4),
                (17, 2.4), (19, 2.4), (19.1, 2.15), (16, 2.1), (12, 3.5)]
               if vase else [(0, 5.4), (.3, 5.9), (11.5, 7.55), (12.2, 7.48), (12.34, 7.12),
                             (12.22, 6.85), (11., 6.7), (9.9, 6.5)])
    g.turn(pot, origin, [(h*size, r*size) for h, r in profile], 28)
    if not vase:
        g.turn('soil', origin, [(9.96*size, 6.6*size), (10.72*size, 6.66*size)])
    for stem in range(7 if vase else 9):
        az = stem*2.399 + seed
        height = rng.uniform(22, 38) if vase else rng.uniform(11, 22)
        reach = rng.uniform(5, 21 if vase else 13)
        line = []
        for k in range(8):
            f = k/7
            t = reach*(f**1.4) + (0 if vase else 2)
            line.append(point(t*cos(az), t*sin(az), (16 if vase else 10)+height*f-4*f**3))
        tube(g, 'bark' if vase else 'stem', line, .14*size, 5)
        for k in range(2, 8):
            mid = line[k]
            angle = az+(-1 if k % 2 else 1)*rng.uniform(.57, 1.65)
            direction = (cos(angle), sin(angle), 0.)
            across = cross(Z, direction)
            length = rng.uniform(4.5, 8.5)*size*(.79 if vase else 1.)
            colour = rng.choice(('leaf', 'stem', 'olive', 'pine') if k < 6 else ('bud', 'sprout', 'leaf'))
            points, faces = [], []
            for j in range(6):
                f = j/5
                d = length*f
                base = plus(mid, plus(scale(direction, d), scale(Z, d*(.75-f*(.47 if vase else .92)))))
                half = (.018 + .24*sin(pi*f)**.77)*length
                for s in (-1, 0, 1):
                    points.append(plus(base, plus(scale(across, s*half), scale(Z, (.31*abs(s)+.09*s)*half))))
                if j:
                    i = (j-1)*3
                    faces.extend([(i, i+3, i+4, i+1), (i+1, i+4, i+5, i+2)])
            uv = [(j/5, k*.5) for j in range(6) for k in range(3)]
            g.colour(colour).surface(points, faces, uv)
            g.surface(points, [f[::-1] for f in faces], uv)


def coffee(g, p, paint='porcelain'):
    x, y, z = p
    g.turn(paint, p, [(0, 2.66), (.3, 2.9), (.55, 3.3), (1.45, 3.82), (6.7, 4.12), (7.2, 4.14),
                      (7.32, 4.03), (7.29, 3.86), (7.15, 3.8), (5.6, 3.71)], 28)
    tube(g, paint, [(x+3.89+2.94*sin(pi*i/16), y, z+3.96-2.15*cos(pi*i/16))
                    for i in range(17)], .52, 9)
    g.turn('cream', p, [(5.66, 3.75), (5.83, 3.76), (5.77, 3.48)], 26)
    g.turn('coffee', p, [(5.78, 3.47), (5.81, 3.49)], 26)


def book(g, p, w, d, h, pigment, angle=0):
    x, y, z = p
    g.pad('pages', (x, y, z+.19), w-.42, d-.46, h-.38, .2, .06, angle)
    for k in (0., h-.19):
        g.pad(pigment, (x, y, z+k), w, d, .19, .23, .052, angle)
    g.pad(pigment, (x-(w/2-.16)*cos(angle), y-(w/2-.16)*sin(angle), z+.04),
          .35, d-.08, h-.08, .13, .065, angle)
    g.pad('brass', (x-d*.21*sin(angle), y+d*.21*cos(angle), z+h-.01), w*.51, .26, .029, .085, .01, angle)


def textiles(g, p, pigment):
    x, y, z = p
    for layer in range(3):
        dye = 'towel' if layer == 1 else pigment
        y1 = y+layer*.42
        g.pad(dye, (x, y1, z+layer*3), 15.8, 24.5, 3., 1.46, 1.16, .01*layer)
        # Three exposed pressed selvedges trace the fold rather than floating off its front.
        for dz in (.88, 1.63):
            g.bar('cord', (x-7.9, y1-10, z+layer*3+dz), (x-7.9, y1+10, z+layer*3+dz), .075, 5)
    for dy in (-9.7, -9.1, 8.9, 9.5):
        g.bar('linen', (x-6.63, y+.88+dy, z+8.99), (x+6.63, y+.88+dy, z+8.99), .082, 6)


def dispenser(g, p, pigment):
    g.turn(pigment, p, [(0, 2.91), (.35, 3.21), (11, 3.2), (11.6, 3.12), (12.4, 2.75),
                        (13, 1.6), (13.55, 1.56)])
    g.turn('darksteel', p, [(13.4, 1.64), (14.91, 1.64), (15., 1.48), (15., .59), (16.6, .59)])
    g.pad('darksteel', plus(p, (1.55, 0, 16.4)), 6.2, 1.64, .75, .52, .19)
    g.bar('darksteel', plus(p, (4.3, 0, 16.55)), plus(p, (4.55, 0, 15.87)), .25)


def still_life(g):
    # The hob at X 939.6 to 1019.6 and the oven to the west stay clear.
    g.pad('oak', (1048, -54, 90), 40., 29., 2.45, 2.4, .45, .05)
    for x, y, dye in ((1042, -52, 'lemon'), (1047.9, -57.7, 'orange'), (1055, -53.1, 'lime')):
        g.turn(dye, (x,y,92.45), [(0,1.1),(.42,2.1),(1.6,3.2),(3.3,3.62),(4.5,3.45),(6.,2.45),(6.93,1.)], 16)
        g.bar('bark', (x, y, 99.29), (x+.26, y, 99.76), .22)
    for x, h, dye in ((902.,22.3,'walnut'), (913.,18.5,'ash')):
        origin = (x,-46,90)
        g.turn(dye, origin, [(0,3.1), (.55,3.33), (1.27,3.1), (2.,3.1), (h*.57,2.03),
                             (h*.66,2.13), (h*.76,3.12), (h*.81,3.13), (h*.82,2.77), (h*.83,3.),
                             (h*.91,3.45), (h*.98,2.6), (h,1.64)])
        g.turn('steel', origin, [(h,.68), (h+.32,.79), (h+.68,.7)])
    g.turn('amber', (891.,-51.,90), [(0,3.8), (.23,4), (15.8,4), (17.,3.57), (18.,1.62), (23.,1.54)])
    g.turn('brass', (891.,-51.,90), [(22.,1.6), (23.3,1.6), (23.6,.64), (25.1,.64)])


def art_supplies(g, p, dye):
    x,y,z = p
    book(g, p, 19, 25, 1.9, dye, -.08)
    p = (x+21, y, z)
    g.turn('porcelain', p, [(0,3.8), (.35,4.1), (10,4.15), (10.2,4.08), (10.2,3.78), (9.94,3.72), (.58,3.7)])
    for j,dye in enumerate(('denim', 'pine', 'honey', 'berry', 'olive', 'ochre', 'blush')):
        angle = j*tau/7
        axis = unit((cos(angle)*.18, sin(angle)*.18, 1))
        base = plus(p, (1.11*cos(angle), 1.11*sin(angle), .59))
        h = 16+1.23*(j%3)
        g.turn(dye, base, [(0,.36), (h,.36)], 6, axis)
        g.turn('ash', base, [(h,.35), (h+1.42,.09)], 6, axis)
        g.turn(dye, base, [(h+1.42,.09), (h+1.76,.03)], 6, axis)


def hanging(g, scarf):
    """Gather the scarf over the brass peg. Fold terry cloth over a 22 mm rail."""
    def sample(i, longitudinal):
        u = 2*i/20 - 1
        radius = (1.55 if scarf else 1.48)
        a = min(pi,max(0.,longitudinal*pi))
        c = min(1.,abs(longitudinal-min(1.,max(0.,longitudinal))))
        left = longitudinal < .5
        wave = sin(10*u+1.6*c)+.45*sin(20*u-.6*c)
        dist = (radius+c*(1.9+.68*wave))*cos(a)
        drop = (84. if left else 71.) if scarf else (54. if left else 41.)
        height = radius*sin(a)-c*(drop+1.28*sin(3.42*u+1.7*c))
        if scarf:
            return (570.2+5.25*c+u*(2.75+2.55*c)+1.3*wave*c,682.1+dist,155+height)
        return (955.+19.3*u,414.8-dist,164.5+height)

    length = [j/14 for j in range(-14,29)]
    for i in range(20):
        dye = 'cord' if i in (0,2,17,19) else 'wool' if scarf else 'sage'
        points = [sample(j,t) for t in length for j in (i,i+1)]
        uv = [(j%2/20,(j//2)/42) for j in range(len(points))]
        faces = [(j,j+2,j+3,j+1) for j in range(0,len(points)-2,2)]
        g.colour(dye).surface(points,faces,uv)
        g.surface(points,[f[::-1] for f in faces],uv)
        if scarf:
            for t in (-1,2):
                x,y,z = sample(i,t)
                tube(g,'cord',[(x+.18*sin(i+j),y+.12*j,z-1.6*j) for j in range(4)],.14,5)
    for i in (0,20):
        tube(g,'cord',[sample(i,t) for t in length],.18)
    for t in (-1.,2.):
        tube(g,'hemp' if scarf else 'linen',[sample(i,t) for i in range(21)],.25)


def at_home():
    groups = {}
    def place(key):
        groups[key] = Group(key)
        return groups[key]

    still_life(place('KitchenHob'))
    g = place('Island')
    plant(g, (1040,-273,90), 1.05, 'speckle')
    g.pad('walnut', (1016,-245,90), 33., 21., 1.42, 2.8, .36, -.12)
    for i in range(3):
        g.turn(('porcelain','speckle','porcelain')[i], (1010,-244,91.42+i*1.53),
               [(0,4.7),(.41,5.),(1.6,6.83),(4.3,8.35),(4.6,8.29),(4.64,8.04),(4.48,7.97),
                (1.8,6.43),(.63,4.4)], 30)
    coffee(g, (1025,-246,91.42), 'celadon')
    dispenser(g, (893,-269,90), 'smoke')
    g = place('Counter')
    plant(g, (1203.,-257.,90.), 1.05, 'clay', 5)
    g.turn('speckle', (1214,-221,90), [(0,6.8),(.28,7.02),(15.3,7.02),(15.7,6.7)])
    g.turn('oak', (1214,-221,105.7), [(0,6.97),(1.55,6.97),(1.72,6.57),(1.72,1.32),(2.37,1.32)])
    g = place('Dining')
    plant(g, (772,-514,76), 1.18, 'speckle', 17, True)
    for j in range(2):
        center = (779., -615.+j*18, 76.)
        g.turn('cork',center, [(0,5.73),(.32,5.8),(.41,5.7)])
        coffee(g, plus(center,(0,0,.41)), ('porcelain','smoke')[j])
    g = place('Living')
    book(g, (999,-678,36.25), 27, 35, 3.12,'bluebook',.14)
    book(g, (999,-678,39.37), 23, 31, 2.51,'oat',-.025)
    coffee(g, (1047,-606,44.25), 'glaze')
    g = place('Office')
    plant(g, (850,584,75), .79, 'celadon', 25)
    coffee(g, (886,691,75), 'smoke')
    g = place('Bedroom')
    book(g, (-383.,268.,57.), 17.,22.,2.2,'redbook',.03)
    book(g, (-383.,268.,59.2), 15.,21.,1.74,'oat',-.15)
    plant(place('Bedside'),(-385,41,57),.65,'porcelain',46,True)
    art_supplies(place('StudioNorth'), (488,34,54), 'denim')
    art_supplies(place('StudioSouth'), (484,709,54), 'berry')
    g = place('Washstand')
    dispenser(g,(769.,226.,90.),'amber')
    textiles(g,(869.,240.,90.),'sage')
    g = place('Bathroom')
    dispenser(g,(-207.,534.,82.),'celadon')
    plant(g,(-206.,597.,82.),.6, 'porcelain',29)
    g = place('Powder')
    plant(g,(853,181.1,117.5), .36, 'clay',32)
    g = place('Utility')
    for j in range(4):
        origin = (1215., 23.+15.7*j, 97.8)
        g.turn(('glaze','speckle','porcelain','clay')[j], origin, [(0,6.),(.43,6.3),(16.,6.3),(16.47,6.24)])
        g.turn('oak', origin, [(16.47,6.32),(17.65,6.32),(17.85,6.1)])
    textiles(g,(1215.,39.,55.8),'linen')
    g = place('Workshop')
    for j in range(3):
        origin = (-254.,658.+21*j,203.)
        g.turn('steel', origin, [(0,6.65),(.7,6.64),(1,6.45),(13.7,6.45),(14.,6.62),(14.56,6.62)])
        g.turn(('oxide','denim','honey')[j], origin, [(.91,6.5),(13.71,6.5)])
        g.turn('darksteel', origin, [(14.56,6.37),(14.62,6.3),(14.61,5.99)])
    # A scarf over the brass hook and a bath towel over the top of the ladder rail.
    hanging(place('Entry'),True)
    hanging(place('BathLinen'),False)
    return groups


def landscape(g, x, phase):
    """Layered paper landscapes framed on the hall-facing side of IW 542."""
    y = 424.8
    for side in (-1, 1):
        g.pad('ebony', (x+side*30, y-1.42, 109), 1.32, 2.85, 80., .24, .085)
        g.pad('ebony', (x, y-1.42, 149+side*39.34-.66), 58.68, 2.85, 1.32, .24, .085)
    g.pad('paper', (x, y-1.19, 110.04), 59., 1.58, 77.95, .17, .05)
    # Front is -Y. All relief layers sit in front of the backing, inside the frame.
    g.pad('canvas', (x, y-2.02, 118.), 47., .08, 62., .03, .012)
    g.turn('ochre' if phase else 'oxide', (x+(-1 if phase else 1)*8, y-2.07, 165.),
           [(0, 7.65), (.05,7.65)], 40, (0,-1.,0.))
    for k,pigment in enumerate(('oat', 'olive', 'green', 'linenbook')):
        top = []
        depth = y-2.15-.055*k
        for j in range(25):
            t = j/24
            h = 153-6.7*k+4*sin(5*t+1.6*k+phase)+1.4*cos(11*t+.3*k+phase*2)
            top.append((x+(t-.5)*47,depth,h))
        for a,b in zip(top,top[1:]):
            g.colour(pigment).face([(a[0],depth,118.),(b[0],depth,118.),b,a])


def throw(g, top):
    """Soft folded cotton throw over the first sofa pad, split warp stripes and actual fringe."""
    count = 32
    strips = []
    for row in range(55):
        strip = []
        for i in range(count+1):
            t = i/count
            x = 954+44*t+.91*sin(row*.15+1.23)
            ridge = .5+.5*sin(t*16.5+row*.07)
            if row <= 36:
                y = -436.-60.*row/36+1.08*sin(t*9.3)*(1.-row/36)
                seat = top(x, y)
                if seat is None:
                    raise RuntimeError('No seat supporting throw at '+str((x, y)))
                z = seat+.61+1.4*ridge**3+.44*(1+sin(t*33-row*.22))
            else:
                h = strips[36][i][2]
                f = (row-36)/18.
                # Follow the rounded lip before hanging down the front edge.
                y = -496-(7.8+1.74*ridge)*sin(min(1.,f*3.1)*pi/2)
                z = h-(h-15.+1.68*sin(11*t))*f**1.74
            strip.append((x,y,z))
        strips.append(strip)
    for i in range(count):
        dye = 'cord' if i in (0, 2, 29, 31) else 'stripe' if i in (3, 28) else 'wool'
        g.colour(dye)
        points = [p for line in strips for p in (line[i],line[i+1])]
        uv = [(j%2/32, (j//2)/54) for j in range(len(points))]
        faces = [(j,j+2,j+3,j+1) for j in range(0,len(points)-2,2)]
        g.surface(points,faces,uv)
        # Backside returns under the vertically hanging edge.
        g.surface(points,[f[::-1] for f in faces],uv)
        x,y,z = strips[-1][i]
        tube(g, 'cord', [(x+.18*sin(i+j),y-.07*j,z-1.77*j) for j in range(4)], .18, 5)
    for i in (0, count):
        tube(g,'cord',[row[i] for row in strips], .21)
    tube(g,'wool',strips[-1],.32)


def create_glb(output, top):
    groups = at_home()
    hall = groups['Hall'] = Group('Hall')
    for i,x in enumerate((430.,514.)):
        landscape(hall, x, i)
    sofa = groups['Throw'] = Group('Throw')
    throw(sofa, top)
    stats = {}
    for key,group in groups.items():
        mesh = group.row
        lo,hi = [[op(dim) for dim in zip(*mesh['verticesCm'])] for op in (min,max)]
        stats[key] = dict(id=mesh['id']+'_LOD0', triangles=len(mesh['indices'])//3, bounds=[lo,hi])
    path = output / 'LivingObjects.glb'
    sibling('rural-import').write_glb(path, {'meshes':[g.row for g in groups.values()]})
    return path, stats
