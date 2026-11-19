"""Individual Thuja growth habits using the installed, photographed spray atlas."""
from importlib import util
from math import atan2, cos, exp, hypot, pi, sin, tau
from pathlib import Path


def module(name):
    path = Path(__file__).with_name(name + '.py')
    spec = util.spec_from_file_location(name.replace('-', '_'), path)
    value = util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


# Height, horizontal fullness at root/waist/shoulder/tip, leader drift,
# prevailing bough direction, and the height of a second upright leader.
# Profiles vary by planting stock. Neighboring repeats also have separate
# rotations and nursery ages on their instances.
HABITS = (
    ('WestSpire', 40331, 194., (.97,.95,.84,.65), (8.,-3.), .63, 0.),
    ('WestTwin', 61169, 183., (1.01,1.00,1.08,.81), (-6.,4.), 1.87, .94),
    ('WestColumn', 19763, 187., (1.00,1.05,.99,.82), (-3.,-4.), 4.36, .84),
    ('FieldFeather', 33967, 192., (.96,.94,.92,.65), (-10.,4.), 3.11, .80),
    ('FieldBroad', 49393, 178., (1.01,1.06,1.09,.92), (4.,5.), 5.27, .96),
    ('FieldSpear', 71837, 188., (1.00,1.01,.92,.68), (9.,5.), 1.21, 0.),
)


def smooth(x):
    f = max(0., min(1., x))
    return f*f*(3.-2.*f)


def width_at(h, radii):
    stations = (0., .38, .74, 1.)
    for i in range(1,len(stations)):
        if h <= stations[i]:
            t = smooth((h-stations[i-1])/(stations[i]-stations[i-1]))
            return radii[i-1] + (radii[i]-radii[i-1])*t
    return radii[-1]


def grow(habit):
    """Retain the scanned leaf UV and add local covariation within each bough."""
    old = module('garden-greenhouse-hedge-geometry')
    name, seed, height, radii, drift, az, fork = habit
    crown = old.Crown(seed)
    crown.grow()
    rng = crown.random
    old_top = max(p[2] for p in crown.vertices)
    lobes = [(rng.uniform(0,tau),rng.uniform(.13,.89),rng.uniform(.24,.52),
              rng.uniform(.10,.24),rng.uniform(-.24,.27)) for _ in range(12)]
    deformed = []
    for x,y,z in crown.vertices:
        h = z/old_top
        angle = atan2(y,x)
        r = hypot(x,y)
        # Shoots sharing the same outward-facing bough lean/swell together.
        # The base and low shading cover remain a continuous planted screen.
        weight = smooth((r-4.)/29.)
        undulation = sum(
            strength*exp(-(1.-cos(angle-bearing))/(spread*spread)-
                         ((h-elevation)/band)**2)
            for bearing,elevation,spread,band,strength in lobes)
        directional = cos(angle-az+.6*sin(5.8*h))*sin(pi*max(0.,min(1.,h)))**1.3
        radius = width_at(h,radii) * (1. + weight*(undulation+.082*directional))
        drift_weight = smooth((h-.12)/.88)
        bow = sin(pi*drift_weight)
        px = x*radius + drift[0]*drift_weight - 1.9*bow*sin(az)
        py = y*radius + drift[1]*drift_weight + 1.9*bow*cos(az)
        pz = z/old_top*height + weight*(4.3*directional+6.1*undulation)*smooth(h/.19)
        deformed.append((px,py,pz))
    crown.vertices = deformed
    if fork:
        # An independently surfaced dominant shoot grows out of the canopy.
        # It bends back towards vertical and breaks up the upper silhouette.
        begin = .53
        leader_angle = az + .78
        def center(t):
            h = begin+(fork-begin)*t
            offset = 15.+8.*smooth(t)
            direction = leader_angle+.13*sin(pi*t)
            return (offset*cos(direction)+drift[0]*h,
                    offset*sin(direction)+drift[1]*h, height*h)
        for j in range(7):
            a,b = j/7.,(j+1)/7.
            crown.stem(center(a),center(b),1.05*(1.-a)+.12,1.05*(1.-b)+.12,7)
        for j in range(31):
            t = (j+.45)/31.
            base = center(t)
            direction = rng.uniform(-.23,.23)+j*2.39996
            length = (17.9-9.5*t)*rng.uniform(.8,1.14)
            bend = rng.uniform(.49,.92) + .43*t
            tip = (base[0]+length*cos(bend)*cos(direction),
                   base[1]+length*cos(bend)*sin(direction),base[2]+length*sin(bend))
            crown.stem(base,tip,.34*(1.-t)+.08,.08,7)
            for k in range(3):
                f = .19+.29*k
                attach = tuple(a+f*(b-a) for a,b in zip(base,tip))
                for side in (-1,1):
                    crown.spray(attach,direction+side*rng.uniform(.58,.98),bend+rng.uniform(.08,.36),
                                rng.uniform(7.,12.)*(1.-.49*t),rng.randrange(6),side*.45,-.035)
    return dict(id=name, verticesCm=crown.vertices, indices=crown.indices, uvs=crown.uvs)


def prepare(output):
    base = Path(output)/'assets'/'natural-thuja'
    base.mkdir(parents=True,exist_ok=True)
    rows = [grow(habit) for habit in HABITS]
    info = {}
    for row in rows:
        points = row['verticesCm']
        name = row['id']
        # Radial support at privacy height includes every azimuth. Greenhouse
        # clearance uses the full crown radius, including its longest spray.
        sectors = [0. for _ in range(24)]
        for x,y,z in points:
            if 60. <= z <= 105.:
                index = int((atan2(y,x) % tau)/tau*len(sectors))
                sectors[index] = max(sectors[index],hypot(x,y))
        info[name] = {
            'id':name+'_LOD0',
            'triangles':len(row['indices'])//3,
            'bounds':[[func(p[i] for p in points) for i in range(3)] for func in (min,max)],
            'privacyRadiusCm':min(sectors),
            'maxRadiusCm':max(hypot(p[0],p[1]) for p in points),
        }
    glb = base/'LivingArborvitae.glb'
    module('rural-import').write_glb(glb, {'meshes':rows})
    return glb,info
