"""Centimetre-space mechanical assemblies for C/B/B. No Unreal dependency."""
from math import ceil, cos, sin, tau, sqrt
from collections import Counter

# Brushed reveal, folded steel, nickel, porcelain, powder coat and textile.
# Last value encodes nonmetallic roughness in 0..0.5 or bare metal in 0.5..1.
FINISH = {
    'case': (.34, .27, .19, .31),
    'birch': (.58, .435, .287, .29),
    'back': (.18, .133, .092, .35),
    'shell': (.53, .52, .48, .24),
    'ash': (.32, .32, .315, .245),
    'steel': (.42, .46, .45, .70),
    'nickel': (.62, .60, .536, .665),
    'wire': (.23, .25, .243, .715),
    'graphite': (.035, .039, .04, .20),
    'black': (.015, .016, .017, .32),
    'ceramic': (.69, .66, .601, .15),
    'silver': (.63, .67, .69, .625),
    'gasket': (.022, .021, .02, .385),
    'linen': (.53, .47, .39, .419),
    'sage': (.159, .209, .176, .419),
    'denim': (.072, .122, .16, .426),
    'label': (.59, .599, .57, .365),
    'bottle': (.046, .148, .084, .12),
    'terra': (.41, .128, .069, .24),
    'honey': (.595, .282, .08, .145),
}
ROOMS = {1:'Zádverie', 2:'Spoločná chodba', 3:'Obývačka a kuchyňa', 4:'Pracovňa',
         5:'Kúpeľňa a práčovňa', 6:'WC', 7:'Technická miestnosť', 8:'Dievčenská izba',
         9:'Chlapčenská izba', 10:'Spálňa', 11:'Kúpeľňa', 12:'Garáž', 14:'Šatník',
         15:'Terasa', 16:'Bazén'}
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
BLIND_WIDTH = 9.0
BLIND_TILT = 68.


def require(ok, message):
    if not ok:
        raise ValueError(message)


def clean(vector):
    return [round(v, 4) for v in vector]


def midpoint(low, high):
    return tuple((a+b)*.5 for a,b in zip(low, high))


class Batch:
    """One draw per moving assembly. Smooth cylindrical walls, planar chamfers."""
    def __init__(self, material=None, collision=False):
        self.vertices, self.tris, self.uv, self.colors = [], [], [], []
        self.material = material  # donor DOM id, otherwise use per-vertex finishes
        self.collision = collision

    def face(self, role, points):
        a,b,c = points[:3]
        p,q = [[v[i]-a[i] for i in range(3)] for v in (b,c)]
        cross = [p[(i+1)%3]*q[(i+2)%3] - p[(i+2)%3]*q[(i+1)%3] for i in range(3)]
        axis = max(range(3), key=lambda k:abs(cross[k]))
        require(abs(cross[axis]) > 1e-8, 'Degenerate fitting face '+str(points))
        start = len(self.vertices)
        self.vertices.extend(points)
        self.colors.extend([FINISH[role]]*len(points))
        # Centimetre coordinates preserve grain registration between drawer fronts.
        for point in points:
            self.uv.append((point[1 if axis==0 else 0]/100., -point[1 if axis==2 else 2]/100.))
        # Supplied loops are right-handed. Unreal front faces use opposite winding.
        self.tris.extend((start,start+i+1,start+i) for i in range(1,len(points)-1))

    def box(self, role, a, b, chamfer=.0):
        lo,hi = tuple(map(min,a,b)),tuple(map(max,a,b))
        lengths = [x-y for x,y in zip(hi,lo)]
        require(min(lengths)>.004,'Degenerate panel '+str((a,b)))
        r = min(chamfer, min(lengths)*.34)
        for k in range(3):
            i,j = (k+1)%3,(k+2)%3
            for high in (0,1):
                corners = []
                for si,sj in ((0,0),(1,0),(1,1),(0,1)):
                    v=list(lo)
                    v[k]=(lo,hi)[high][k]
                    v[i]=(lo,hi)[si][i]+r*(1-2*si)
                    v[j]=(lo,hi)[sj][j]+r*(1-2*sj)
                    corners.append(tuple(v))
                self.face(role,corners if high else corners[::-1])
        if r:
            # 12 true bevel strips terminating on 8 small triangular mitres.
            for k in range(3):
                i,j = (k+1)%3,(k+2)%3
                for si in (0,1):
                    for sj in (0,1):
                        strip=[]
                        for sk,offset in ((0,i),(1,i),(1,j),(0,j)):
                            v=list(lo)
                            v[k]=(lo,hi)[sk][k]+r*(1-2*sk)
                            v[i]=(lo,hi)[si][i]+(r*(1-2*si) if offset==i else 0.)
                            v[j]=(lo,hi)[sj][j]+(r*(1-2*sj) if offset==j else 0.)
                            strip.append(tuple(v))
                        self.face(role,strip if si==sj else strip[::-1])
            for i in range(8):
                signs = [1 if (i>>k)&1 else -1 for k in range(3)]
                corner = [hi[k] if s==1 else lo[k] for k,s in enumerate(signs)]
                ring = [tuple(x if j==k else x-signs[j]*r for j,x in enumerate(corner)) for k in range(3)]
                self.face(role,ring if signs[0]*signs[1]*signs[2]>0 else ring[::-1])

    def turn(self,role,a,b,radius,n=12):
        """Straight cylindrical hardware along a single world axis."""
        axis = max(range(3),key=lambda i:abs(b[i]-a[i]))
        require(abs(b[axis]-a[axis])>.004 and radius>.005,'Empty rod')
        rings=[]
        for x in sorted((a[axis],b[axis])):
            ring=[]
            for j in range(n):
                p=list(a)
                p[axis]=x
                p[(axis+1)%3]+=radius*cos(tau*j/n)
                p[(axis+2)%3]+=radius*sin(tau*j/n)
                ring.append(tuple(p))
            rings.append(ring)
        self.face(role,rings[0][::-1])
        self.face(role,rings[1])
        for i in range(n):
            j=(i+1)%n
            self.face(role,[rings[0][i],rings[0][j],rings[1][j],rings[1][i]])


class Design:
    def __init__(self, bounds):
        self.bounds = bounds
        self.entries = {}
        self.parts = {}
        self.hide_ids = set()
        self.originals = {}
        self.switches = {}
        self.instances = []
        self.in_use = set()

    def hide(self,*numbers):
        for number in numbers:
            require(number in self.bounds and number not in self.in_use, 'Bad replacement '+str(number))
            self.hide_ids.add(number)

    def action(self,key,room,label,kind,point,remote=False):
        require(key not in self.entries,'Duplicate action '+key)
        row = dict(id=key,group=ROOMS[room],label=label,kind=kind,point=clean(point),remote=remote,parts=[])
        self.entries[key]=row
        return row

    def bind(self,item,**motion):
        tag = 'BreziFitting='+item['id']+'-'+str(len(item['parts']))
        item['parts'].append(dict(tag=tag,**{k:clean(v) if isinstance(v,(list,tuple)) else round(v,4)
                                             for k,v in motion.items()}))
        return tag

    def original(self,item,number,**motion):
        require(number in self.bounds and number not in self.in_use | self.hide_ids,'Missing active fitting '+str(number))
        self.in_use.add(number)
        self.originals[self.bind(item,**motion)]=number

    def moving(self,item,material=None,collision=False,**motion):
        key=self.bind(item,**motion)
        self.parts[key]=Batch(material,collision)
        return self.parts[key]

    def fixed(self,key,material=None):
        if key not in self.parts:
            self.parts[key]=Batch(material)
        require(self.parts[key].material==material, 'Ambiguous surface '+key)
        return self.parts[key]

    def report(self):
        tags = [p['tag'] for v in self.entries.values() for p in v['parts']]
        require(len(tags)==len(set(tags)) and all(e['parts'] or e['kind']=='switch' for e in self.entries.values()),
                'Incomplete moving assembly')
        require(all(p.tris for p in self.parts.values()), 'Empty assembly')
        return dict(actions=len(self.entries),kinds=dict(Counter(e['kind'] for e in self.entries.values())),
                    byRoom=dict(Counter(e['group'] for e in self.entries.values())),
                    movingActors=len(tags),existingMovable=len(self.originals),hiddenSourceIds=sorted(self.hide_ids),
                    authoredMeshes=len(self.parts),authoredTriangles=sum(len(p.tris) for p in self.parts.values()),
                    blindStrips=len(self.instances))


class Cabinet:
    """Local U runs along a front. D is positive toward the cabinet back."""
    def __init__(self,scene,key,room,normal,front,u0,u1,z0,z1,depth,finish,
                 split=(),liner='case',top_opening=()):
        self.scene,self.key,self.room = scene,key,room
        self.across = 0 if normal[0] else 1
        self.along = 1-self.across
        self.outward = normal[self.across]
        self.sign = normal[1]-normal[0]
        self.front,self.depth,self.finish = front,depth,finish
        self.u0,self.u1,self.z0,self.z1 = u0,u1,z0,z1
        self.static = scene.fixed(key+'-inside')
        outside=scene.fixed(key+'-outside',finish)
        # 18 mm case sides. Back, carcass and shelves sit behind front doors.
        h = 1.8
        self.block(outside, 'case',u0,u0+h,2.24,depth,z0,z1,.12)
        self.block(outside, 'case',u1-h,u1,2.24,depth,z0,z1,.12)
        self.block(outside, 'case',u0+h,u1-h,2.25,depth,z0,z0+h,.09)
        tops=[(u0+h,u1-h)] if not top_opening else [(u0+h,top_opening[0]),(top_opening[1],u1-h)]
        for a,b in tops:
            self.block(outside,'case',a,b,2.25,depth,z1-h,z1,.09)
        self.block(self.static,liner,u0+h,u1-h,depth-1.,depth-.15,z0+h,z1-h)
        for x in split:
            self.block(self.static,liner,x-.9,x+.9,2.5,depth-1.08,z0+h,z1-h,.07)

    def point(self,u,d,z):
        v=self.front-d*self.outward
        return (u,v,z) if self.along==0 else (v,u,z)

    def move(self,length):
        return [self.outward*length if i==self.across else 0. for i in range(3)]

    def block(self,p,role,u0,u1,d0,d1,z0,z1,r=0.):
        p.box(role,self.point(u0,d0,z0),self.point(u1,d1,z1),r)

    def rod(self,p,role,a,b,r=.25,n=12):
        p.turn(role,self.point(*a),self.point(*b),r,n)

    def shelf(self,a,b,z,role='case',depth=None):
        self.block(self.static,role,a+1.9,b-1.9,5,self.depth-1.1 if depth is None else depth,z,z+1.8,.075)

    def hinged(self,suffix,name,a,b,z0,z1,hinge='left',extras=(),kind='hinged',
               degrees=89,top_pull=False,front_mat=None,key=None):
        mid = (a+b)/2
        is_flap=hinge in ('top','bottom')
        left=hinge=='left'
        end=a if left else b
        if is_flap:
            z=z1 if hinge=='top' else z0
            grip_z=(z0+3 if hinge=='top' else z1-3)
            motion=dict(pivot=self.point(mid,.15,z),axis=(X,Y)[self.along],
                        angle=self.sign*degrees*(1 if hinge=='top' else -1))
            point=self.point(mid,-.85,grip_z)
        else:
            pull_z=(z1-4 if top_pull else max(z0+4,min(z1-4,115)))
            motion=dict(pivot=self.point(end,.15,z0),axis=Z,angle=self.sign*degrees*(1 if left else -1))
            point=self.point((b-6 if left else a+6),-.85,pull_z)
        item=self.scene.action(key or (self.key+'-'+suffix if suffix else self.key),self.room,name,kind,point)
        face=self.scene.moving(item,material=front_mat or self.finish,collision=True,**motion)
        self.block(face,'case',a,b,0,1.96,z0,z1,.14)
        # Hinge plates and barrel move with the leaf. The mating plate stays in the carcase.
        details=self.scene.moving(item,**motion)
        if is_flap:
            for x in (a+4,b-4):
                zc=z+(3 if z==z0 else -3)
                self.block(details,'nickel',x-1.7,x+1.7,1.97,2.4,zc-1.2,zc+1.2,.09)
                self.rod(details,'wire',(x-1.7,2.5,zc),(x+1.7,2.5,zc),.34)
        else:
            side=1 if left else -1
            inset=end+side*2.7
            for z in [z0+8,z1-8]+([(z0+z1)/2] if z1-z0>155 else []):
                self.rod(details,'nickel',(inset,1.95,z),(inset,2.38,z),1.85,16)
                self.block(details,'steel',inset-1.05,inset+1.05,2.31,4.0,z-.9,z+.9,.11)
                self.block(self.static,'wire',inset-.7,inset+.7,4.01,8.0,z-.93,z+.93,.095)
        for dom in extras:
            self.scene.original(item,dom,**motion)
        return item,details

    def drawer(self,suffix,name,a,b,z0,z1,handle=None,extension=None,basket=False):
        depth=self.depth-4.5
        extension=min(depth-3.,extension or 44)
        item=self.scene.action(self.key+'-'+suffix,self.room,name,'slide',self.point((a+b)/2,-.8,z1-2.6))
        move=self.move(extension)
        face=self.scene.moving(item,material=self.finish,collision=True,move=move)
        self.block(face,'case',a,b,0,1.96,z0,z1,.16)
        if handle:
            self.scene.original(item,handle,move=move)
        box=self.scene.moving(item,collision=True,move=move)
        width=b-a
        u,v=a+3,b-3
        low=z0+2.55
        top=z1-2.95 if not basket else z0+11.
        require(width>16 and top-low>3 and extension>4, 'Invalid drawer '+suffix)
        if handle:
            # Folded cap behind the source pull. The narrow shadow and return
            # remain attached when the drawer is viewed from above or the side.
            self.block(box,'nickel',a+.19,b-.19,.06,2.13,z1-.035,z1+.075,.026)
            self.block(box,'graphite',a+.19,b-.19,1.96,2.12,z1-1.6,z1-.035,.045)
        self.block(box,'birch',u,v,2,depth,low,low+.95,.05)
        for x in (u,v-1.12):
            self.block(box,'case',x,x+1.12,2,depth,low+.95,top,.09)
            self.block(box,'nickel',x,x+1.12,2.8,depth,low-.46,low,.055)
        self.block(box,'case',u+1.12,v-1.12,depth-1,depth,low+.95,top,.045)
        if basket:
            for x in (u+3.,(u+v)/2+1.5):
                w=(v-u)/2.-4.5
                for left in (x,x+w-.6):
                    self.block(box,'graphite',left,left+.6,5,depth-9,low+1,z0+39,.06)
                for d in (5,depth-9.6):
                    self.block(box,'ash',x+.6,x+w-.6,d,d+.6,low+1,z0+39,.07)
                self.block(box,'black',x,x+w,5,depth-9,low+1,low+1.6)
        elif width>35 and self.room==3 and top-low>10:
            # Divider tray and a nested set of serving utensils.
            for i in range(3):
                x=u+5+i*7
                self.block(box,'birch',x+3.1,x+3.7,4,depth-3,low+.95,low+5,.06)
                self.rod(box,'silver',(x,7,low+1.5),(x,24,low+1.5),.45)
                self.rod(box,'silver',(x,24,low+1.5),(x,30,low+1.5),1.32)
        return item


def kitchen(scene):
    north=(0,-1)
    # Tall appliance housings keep the exact face planes and plinth heights.
    scene.hide(644,648,652,655,656,664,666,670,674,681,682,683,684,685,*range(686,691),
               737,738,741,745,747,751,753,755,757,767,772,774,776)
    cold = Cabinet(scene,'KITCHEN',3,north,-81.5,759.1,819.1,10,225,60.3,644,liner='shell')
    for section,name,low,high,extra in [('FRIDGE','Chladnička',72.45,224.7,(653,)),('FREEZER','Mraznička',10.3,72,())]:
        item,door=cold.hinged(section,name,759.4,818.8,low,high,'left',extra,'appliance',94)
        item['point']=clean(cold.point(817,-.4,139 if section=='FRIDGE' else 68))
        cold.block(door,'shell',764.5,813.7,1.97,4.0,low+4,high-4,.44)
        for z in (low+3,high-4):
            cold.block(door,'gasket',763,815,1.97,2.4,z,z+1,.1)
        for x in (762,815):
            cold.block(door,'gasket',x,x+1,1.97,2.4,low+3,high-3,.12)
        if section=='FRIDGE':
            # Cover the original flush pull with its rounded channel edge.
            # The stock metal and the new oak would otherwise share a plane.
            cold.block(door,'graphite',816.64,817.96,-.105,.05,97.95,181.05,.05)
            cold.block(door,'nickel',817.78,817.95,-.16,-.1,98.,181.,.018)
            for z in (81,116,151,186):
                cold.block(door,'shell',766,812,4,13,z,z+.8,.14)
                cold.block(door,'ash',766,812,12.4,13,z+.8,z+5.4,.15)
                for x in (766,811.4):
                    cold.block(door,'shell',x,x+.6,4,12.4,z+.8,z+6.6,.15)
            for x in (781,789,797,805):
                cold.rod(door,'bottle',(x,8,81.9),(x,8,97.6),3.35,18)
                cold.rod(door,'ceramic',(x,8,86),(x,8,93),3.41,18)
                cold.rod(door,'bottle',(x,8,97.6),(x,8,103),1.52,16)
                cold.rod(door,'nickel',(x,8,103),(x,8,104.1),1.63,16)
    for x in (761.,815.9):
        cold.block(cold.static,'shell',x,x+1.25,3,59,12,223,.2)
    cold.shelf(759.2,819,70,'shell')
    for z in (18,44,78,109,138,167,196):
        cold.block(cold.static,'ash',762.3,815.85,15,59,z,z+.9,.15)
        cold.block(cold.static,'nickel',762.3,815.85,14.4,15,z,z+1.1,.09)
        if z in (18,44,78):
            cold.block(cold.static,'shell',763,815.4,17,58,z+1,z+17,.7)
            cold.block(cold.static,'silver',766,812,16,17,z+12,z+12.9,.15)
        elif z in (109,138):
            for x in (773,789,805):
                cold.rod(cold.static,'terra' if z==109 else 'honey',(x,24,z+1),(x,24,z+13),5.8,16)
                cold.rod(cold.static,'nickel',(x,24,z+13),(x,24,z+14.2),5.95,16)

    # The oven fascia stays fixed. Its lower leaf first lowers then slides into
    # a recess just below the floor of the lined chamber.
    tower=Cabinet(scene,'KITCHEN-OVEN',3,north,-81.5,819.1,879.1,10,225,60.3,648)
    tower.hinged('UPPER','Skrinka nad rúrou',819.4,878.8,146,224.7,'left',front_mat=655)
    tower.shelf(819.1,879.1,182.)
    for no,(z0,z1) in enumerate(((12,36.03),(36.55,61.03),(61.55,82.73))):
        tower.drawer('DRAWER-'+str(no+1),'Zásuvka pod rúrou '+str(no+1),819.4,878.8,z0,z1,657+no)
    scene.hide(660)
    # Keep display DOM_00661 at the same world location and separated from door swing.
    tower.block(scene.fixed('KITCHEN-OVEN-PANEL',660),'graphite',819.3,878.9,-1.,1.,134.6,144.5,.165)
    # The retractable leaf runs in a closed steel pocket. Grip and glass at
    # full travel occupy Z 86.20..92.70. Leave room both below and above it.
    tower.block(tower.static,'graphite',819.32,878.88,-.64,2.12,144.54,145.79,.09)
    tower.block(tower.static,'gasket',820.95,877.25,2.11,59,144.55,145.9)
    tower.block(tower.static,'graphite',820.95,877.25,.78,58.8,133.7,134.58,.075)
    tower.block(tower.static,'black',820.95,877.25,1.12,58.9,83.5,85.78,.09)
    tower.block(tower.static,'black',820.95,877.25,46.,47.,85.78,93.1,.07)
    tower.block(tower.static,'graphite',819.32,878.88,-.72,1.13,83.36,85.78,.115)
    # Intake slots sit proud of the satin lower fascia, behind its leading lip.
    for z in (83.96,84.64,85.32):
        for i in range(5):
            x=821.62+11.1*i
            tower.block(tower.static,'black',x,x+10.55,-.77,-.71,z-.135,z+.135,.02)
    for a,b in ((819.3,821.02),(877.18,878.9)):
        tower.block(tower.static,'graphite',a,b,-.88,2.23,85.83,134.54,.085)
    for a,b in ((820.92,822.52),(875.68,877.28)):
        tower.block(tower.static,'gasket',a,b,.77,2.23,93.11,133.68,.105)
    tower.block(tower.static,'graphite',821.,877.15,2.24,59,93.1,94.3)
    tower.block(tower.static,'graphite',821.,877.15,57.6,59,94.3,134.58)
    for x in (821.,875.65):
        tower.block(tower.static,'graphite',x,x+1.5,2.24,57.6,94.3,134.58)
    for z in (103.,112.,121.):
        for x in range(824,876,4):
            tower.rod(tower.static,'nickel',(x,8,z),(x,54,z),.18,7)
        for d in (7.8,54.2):
            tower.rod(tower.static,'steel',(822.5,d,z),(875.65,d,z),.29,9)
    # Fan guard with concentric rings on the enamel rear.
    for i in range(-4,5):
        h=sqrt(121-i*i*5)
        tower.rod(tower.static,'wire',(849.1-h,57.15,114+i*2.35),(849.1+h,57.15,114+i*2.35),.2,8)
    tower.rod(tower.static,'wire',(849.1,56.35,114.),(849.1,57.5,114.),2.9,16)
    oven=scene.action('KITCHEN-OVEN',3,'Dvierka rúry','appliance',tower.point(851,-4,133))
    motion=dict(axis=X,angle=90,pivot=tower.point(849,-1,88.8),slideAfter=(0,43.5,0))
    panel=scene.moving(oven,material=660,collision=True,**motion)
    # The lower return of the glass fascia covers the pocket in the upright
    # pose and rolls in behind the pivot when the user lowers the door.
    tower.block(panel,'black',821.16,877.04,-1,.49,86.,134.47,.15)
    for dom in (662,663):
        scene.original(oven,dom,**motion)
    # The glass and grip stay attached to their own support standoffs.
    rim=scene.moving(oven,**motion)
    for x in (826.,872.2):
        tower.block(rim,'nickel',x,x+1.1,-2,-1,132,133.7,.095)
    tower.block(rim,'graphite',823.,875.,.52,2.54,92,130.3,.24)
    tower.block(rim,'black',825.,873.,2.55,2.9,93,129,.25)

    bank=Cabinet(scene,'KITCHEN-COOK',3,north,-82,879.1,1080.1,10,86,60.8,664,split=(930.1,1029.1))
    upper=Cabinet(scene,'KITCHEN-HOOD',3,north,-71.2,879.1,1080.1,160,225,50.,681,split=(930.1,1029.1))
    for no,(a,b,base) in enumerate(((879.3,929.9,666),(930.3,1028.9,670),(1029.3,1079.9,674))):
        for j,(z,z1) in enumerate(((12,37.42),(37.94,62.42),(62.94,85.94))):
            bank.drawer(str(no+1)+'-'+str(j+1),'Zásuvka pri varení '+str(no+1)+' · '+str(j+1),
                        a,b,z,z1,base+j+1)
        upper.hinged(str(no+1),'Horná skrinka '+str(no+1),a,b,160.2,224.7,('left','top','right')[no],degrees=85)
        if no!=1:
            upper.shelf(a,b,191.)
            for x in (a+13,a+30):
                for i in range(5):
                    upper.rod(upper.static,'ceramic',(x,16,193+i*1.35),(x,16,194+i*1.35),7.8,20)
        else:
            upper.block(upper.static,'steel',941,1018,8,43,162,183,.8)
            upper.block(upper.static,'ash',952,1008,12,35,183,223,.45)
    bridge=Cabinet(scene,'KITCHEN-LOFT',3,north,-81.3,759.1,1080.1,225.8,270.,60.1,684,
                   split=(819.1,879.1,930.1,1029.1))
    for no,(a,b) in enumerate(((759.3,818.9),(819.3,878.9),(879.3,929.9),(930.3,1028.9),(1029.3,1079.9))):
        bridge.hinged(str(no+1),'Nadstavba '+str(no+1),a,b,225.95,269.8,'top',degrees=84,front_mat=686+no)
    bridge.block(bridge.static,'ash',952,1008,22,45,227.6,268,.35)

    island=Cabinet(scene,'KITCHEN-ISLAND',3,(0,1),-208.3,819.1,1081.1,10,86,60.,737,
                   split=(879.1,959.1,1019.1),top_opening=(878.1,960.1))
    for a,b,base in ((819.3,878.9,741),(959.3,1018.9,747)):
        for j,(z,z1) in enumerate(((12,37.42),(37.94,62.42),(62.94,85.94))):
            island.drawer(str(base)+'-'+str(j+1),'Zásuvka ostrovčeka '+str(j+1),a,b,z,z1,base+j+1)
    island.drawer('BINS','Triedený odpad',879.3,958.9,12,85.95,746,38,True)
    island.rod(island.static,'steel',(919,28,66),(919,28,58),2.85,16)
    island.rod(island.static,'steel',(919,28,58),(919,59,58),2.4,16)
    # Dishwasher has a stainless tub, control strip, two wire racks and wash rotor.
    dish,inner=island.hinged('WASH','Dvierka umývačky',1019.3,1078.9,12,85.95,'bottom',(752,),'appliance',88,key='KITCHEN-DISHWASHER')
    island.block(inner,'steel',1022.7,1075.5,2.05,4,16.,83.7,.75)
    island.block(inner,'black',1022.7,1075.5,2.1,3.8,83.8,85.8,.14)
    for i in range(5):
        island.block(inner,'nickel',1026+i*3.,1027.7+i*3.,2.5,3.42,85.8,85.96,.06)
    island.block(island.static,'steel',1020.25,1079.2,57.1,58.8,12,84,.18)
    island.block(island.static,'steel',1020.25,1079.2,2.75,57.1,11.86,12.77,.16)
    island.block(island.static,'steel',1020.25,1079.2,4.1,57.1,83.55,84.12,.13)
    for x in (1020.25,1077.9):
        island.block(island.static,'steel',x,x+1.3,4.1,57.1,12.77,83.55,.07)
        island.block(island.static,'gasket',x,x+1.3,2.5,4.1,12.77,83.55,.19)
    for z in (25.,56.):
        for x in (1021.55,1076.52):
            island.block(island.static,'nickel',x,x+1.38,8,56.9,z-1.12,z-.41,.13)
            for d in (14,48):
                island.rod(island.static,'graphite',(x,d,z+.57),(x+1.34,d,z+.57),.96,14)
        for x in range(1024,1078,4):
            island.rod(island.static,'wire',(x,9,z),(x,55,z),.22,7)
            island.rod(island.static,'wire',(x,9,z),(x,9,z+9),.22,7)
            island.rod(island.static,'wire',(x,55,z),(x,55,z+9),.22,7)
        for d in range(14,55,7):
            island.rod(island.static,'wire',(1022.2,d,z+.35),(1076.6,d,z+.35),.18,7)
        for h in (z,z+8.8):
            island.rod(island.static,'wire',(1022.2,9,h),(1076.6,9,h),.36,8)
            island.rod(island.static,'wire',(1022.2,55,h),(1076.6,55,h),.36,8)
            for x in (1022.2,1076.6):
                island.rod(island.static,'wire',(x,9,h),(x,55,h),.36,8)
    island.block(island.static,'ash',1027,1071,30,34,16,18,.5)
    island.rod(island.static,'graphite',(1049,32,12.77),(1049,32,19),3.5,16)
    shallow=Cabinet(scene,'ISLAND-SHALLOW',3,north,-297.7,819.1,1081.1,10,86,29.3,737,
                    split=(906.43,993.77))
    for i,(a,b) in enumerate(((819.3,906.23),(906.63,993.57),(993.97,1080.9))):
        # Opposite the sofa: paired half-width leaves preserve the 80 cm aisle.
        mid=(a+b)/2
        for side in range(2):
            shallow.hinged(str(i+1)+'-'+str(side+1),'Plytké úložisko '+str(i+1),
                           mid+.14 if side else a,b if side else mid-.14,12,85.94,
                           'right' if side else 'left',degrees=85,top_pull=True)
        shallow.shelf(a,b,47.)
    scene.hide(754,756,758)
    side=Cabinet(scene,'KITCHEN-RETURN',3,(-1,0),1173.9,-298.,-21.2,10,86,60.2,767,
                 split=(-205.73,-113.47))
    for i,(a,b) in enumerate(((-297.8,-205.93),(-205.53,-113.67),(-113.27,-21.4))):
        mid=(a+b)/2
        for s in range(2):
            side.hinged(str(i+1)+'-'+str(s+1),'Skrinka pri okne '+str(i+1),
                        mid+.14 if s else a,b if s else mid-.14,12,85.94,'right' if s else 'left',
                        degrees=84,top_pull=True)
        side.shelf(a,b,46.)
    scene.hide(773,775,777)


def wardrobes(scene):
    # Closed pose widths/lips follow the installed veneer, including its routed grooves.
    # Sliding rather than swinging through the 1.0 m clear aisle between opposing banks.
    for room,case,panels,normal in [
            (1,1107,(1109,1108),(1,0)),(2,1120,(1136,1129,1122,1121),(1,0)),
            (2,1142,(1144,1143),(1,0)),(14,1150,(1152,1151),(1,0)),
            (14,1157,(1159,1158),(-1,0)),(9,1211,(1212,1213,1215),(0,-1)),
            (8,1278,(1279,1280,1282),(0,1))]:
        axis=0 if normal[0] else 1
        along=1-axis
        sign=normal[axis]
        lo,hi=scene.bounds[case]
        panels_ab=[(scene.bounds[p][0][along],scene.bounds[p][1][along]) for p in panels]
        front=(scene.bounds[panels[0]][int(sign>0)][axis])-sign*1.52
        depth=abs(front-(lo,hi)[int(sign<0)][axis])
        label={1:'Vstupná skriňa',2:'Skriňa na chodbe',14:'Šatník'}.get(room,'Šatníková skriňa')
        key='WARD-'+str(case)
        split=[(ab[1]+cd[0])/2 for ab,cd in zip(panels_ab,panels_ab[1:])]
        scene.hide(case)
        frame=Cabinet(scene,key,room,normal,front,lo[along],hi[along],lo[2],hi[2],depth,case,split=split)
        for k,(panel,(a,b)) in enumerate(zip(panels,panels_ab)):
            mid=(a+b)/2
            leaf=scene.action(key+'-'+str(k+1),room,label+' '+str(k+1),'slide',frame.point(mid,-2.5,118))
            direction=1 if k==0 or k==2 and len(panels)==4 else -1
            translation=[0.,0.,0.]
            translation[along]=direction*(b-a-6)
            # Pull the leaf off its recessed track before moving it past its neighbour.
            motion=dict(move=frame.move(5.85),slideAfter=translation)
            scene.original(leaf,panel,**motion)
            if panel in (1109,1122,1129):
                for i in range(panel+1,panel+6):
                    scene.original(leaf,i,**motion)
            rails=scene.moving(leaf,collision=True,**motion)
            frame.block(rails,'back',a+.7,b-.7,1.53,1.95,8.5,hi[2]-6.2,.09)
            for x in (a+3,b-3):
                frame.block(rails,'nickel',x-.76,x+.76,1.94,2.2,hi[2]-11,hi[2]-5.5,.1)
            for z in (8,46,203):
                frame.shelf(a,b,z)
            if (k+case)%2==0 and depth>48:
                frame.rod(frame.static,'nickel',(a+1.8,depth*.5,190),(b-1.8,depth*.5,190),1.25,14)
                for index in range(5):
                    x=mid+(index-2)*(b-a)*.128
                    frame.rod(frame.static,'nickel',(x,depth*.5,190),(x,depth*.5,181),.26,7)
                    frame.block(frame.static,'birch',x-.63,x+.63,depth*.5-18,depth*.5+18,179.6,181.1,.42)
                    cloth=('linen','denim','sage','ash','linen')[index]
                    frame.block(frame.static,cloth,x-1.3,x+1.3,depth*.5-17,depth*.5+17,99+index*4,179.74,.79)
                    frame.block(frame.static,cloth,x-2.6,x+2.6,depth*.5-20.5,depth*.5+20.5,157+index,179.45,1.7)
            else:
                for idx,z in enumerate((78,110,142,174)):
                    frame.shelf(a,b,z)
                    for n in range(2+idx%2):
                        x=mid+sin(case+z+n)
                        frame.block(frame.static,('sage','linen','denim','ash')[(idx+k)%4],
                                    x-15.,x+15.,8+n*.45,depth-6,z+1.82+n*4.08,z+5.88+n*4.08,1.27)
            frame.block(frame.static,'ash',a+6,b-6,9,depth-5.,204.85,227.5,.9)
            frame.block(frame.static,'label',mid-5,mid+5,8.92,9,215,220,.012)


def cupboard(scene,number,key,room,label,normal,columns,rows=1):
    scene.hide(number)
    lo,hi=scene.bounds[number]
    axis=0 if normal[0] else 1
    along=1-axis
    a,b=lo[along],hi[along]
    front=(lo,hi)[int(normal[axis]>0)][axis]
    depth=hi[axis]-lo[axis]
    width=(b-a)/columns
    height=(hi[2]-lo[2])/rows
    obj=Cabinet(scene,key,room,normal,front,a,b,lo[2],hi[2],depth,number,
                split=[a+width*j for j in range(1,columns)])
    for col in range(columns):
        ua,ub=a+width*col+.22,a+width*(col+1)-.22
        for row in range(rows):
            z=lo[2]+height*row
            hinge='top' if height<52 else ('left' if col%2==0 else 'right')
            obj.hinged(str(col+1)+'-'+str(row+1),label+' '+str(1+row+col*rows),ua,ub,
                       z+.24,z+height-.24,hinge,extras=(951,952,953,954,955) if number==935 else (),
                       degrees=82,top_pull=z<10)
            if row:
                obj.shelf(ua,ub,z-.9)
            if height>73:
                for i in range(1,int(height//37)):
                    h=z+i*height/int(height//37)
                    obj.shelf(ua,ub,h)
                    if room==4:
                        for k in range(5):
                            x=ua+5+k*5.25
                            obj.block(obj.static,['sage','denim','ash'][k%3],x,x+5,7,33,h+1.82,h+31,.16)
                            obj.block(obj.static,'label',x+.6,x+4.4,6.9,7,h+12,h+27,.01)


def drawer_unit(scene,number,room,name,normal,nx,nz,additional=()):
    scene.hide(number,*additional)
    lo,hi=scene.bounds[number]
    axis=0 if normal[0] else 1
    along=1-axis
    a,b=lo[along],hi[along]
    front=(lo,hi)[int(normal[axis]>0)][axis]
    depth=hi[axis]-lo[axis]
    width=(b-a)/nx
    height=(hi[2]-lo[2])/nz
    key='PULL-'+str(number)
    unit=Cabinet(scene,key,room,normal,front,a,b,lo[2],hi[2],depth,number,
                 split=[a+width*j for j in range(1,nx)])
    for x in range(nx):
        for z in range(nz):
            h=lo[2]+height*z
            unit.drawer(str(x+1)+'-'+str(z+1),name+' '+str(1+z+x*nz),a+x*width+.19,a+(x+1)*width-.19,
                        h+.24,h+height-.24)


def living_service(scene):
    scene.hide(1423,1424,1426,1427)
    for i in (1422,1425):
        cupboard(scene,i,'MEDIA-'+str(i),3,'Skriňa pri televízore',(0,1),1,3)
    drawer_unit(scene,1430,3,'Mediálna skrinka',(0,1),3,1)
    drawer_unit(scene,1164,1,'Botník',(1,0),2,1,(1166,))
    cupboard(scene,1172,'HALL-OVERHEAD',1,'Skrinka nad lavicou',(1,0),2)
    for i in (1187,1191):
        drawer_unit(scene,i,10,'Nočný stolík',(1,0),1,1,(i+1,))
    for i,room,normal in ((1224,9,(0,1)),(1291,8,(0,-1))):
        drawer_unit(scene,i,room,'Písací stôl',normal,1,1)
    cupboard(scene,1331,'STUDY-STORE',4,'Skrinka na dokumenty',(-1,0),2)
    cupboard(scene,1333,'STUDY-TOP',4,'Skrinka nad tlačiarňou',(-1,0),1,2)
    drawer_unit(scene,1332,4,'Tlačiarenské potreby',(-1,0),1,2)
    drawer_unit(scene,924,5,'Skrinka pod umývadlom',(0,1),2,2)
    drawer_unit(scene,994,11,'Skrinka pod umývadlom',(1,0),2,2)
    cupboard(scene,934,'LAUNDRY-TOP',5,'Horná skrinka práčovne',(0,1),2)
    cupboard(scene,935,'LAUNDRY-VENT',5,'Skrinka nad sušičkou',(0,1),1)
    # The steel tambour retracts into the header while retaining its tooling pitch.
    roll=scene.action('TECH-STORE',7,'Roleta servisnej skrine','slide',(1203,269,87))
    for k in range(18):
        n=846+k
        scene.original(roll,n,scale=(1,1,.092),pivot=(1204,269,175))
    # The free lower bay of the existing workshop rack contains a steel tool chest.
    chest=Cabinet(scene,'GARAGE-STORAGE',12,(0,1),565.,-310,-246,19.5,66.,41.,None,liner='ash')
    for i in range(3):
        z=20+i*15
        drawer=chest.drawer(str(i+1),'Dielenská zásuvka '+str(i+1),-309.7,-246.3,z,z+14.7,extension=29)
        panel=scene.parts[drawer['parts'][0]['tag']]
        panel.colors[:]=[FINISH['denim']]*len(panel.colors)
        chest.block(panel,'nickel',-302,-254,-1.2,0,z+12,z+13.5,.15)
        chest.block(panel,'graphite',-300,-256,-1.37,-1.2,z+12.1,z+12.8,.025)


def switches(scene):
    # Source wall face incl. reveal/lining thickness, switch centre and outward
    # axis. Use the finished tile face in rooms 1.05, 1.06, 1.07 and 1.11.
    anchors=[(547,785,(0,1)),(542,603,(0,-1)),(514,-49,(-1,0)),(547,796,(0,-1)),
             (1602,307,(1,0)),(1610,116,(1,0)),(1614,1072,(0,1)),(524,198,(0,1)),
             (525,198,(0,-1)),(537,-147,(0,-1)),(1627,477,(-1,0)),(164,-649,(0,1)),
             (528,-295,(0,-1)),(161,-333,(-1,0)),(211,-348,(0,-1))]
    for room,(source,cross,normal) in zip(ROOMS,anchors):
        axis=0 if normal[0] else 1
        sign=normal[axis]
        lo,hi=scene.bounds[source]
        require(lo[1-axis]+4.3<cross<hi[1-axis]-4.3 and lo[2]<106 and hi[2]>116, 'Lost switch wall')
        face=(lo,hi)[int(sign>0)][axis]
        def pos(u,d,z):
            v=face+sign*d
            return (v,cross+u,z) if axis==0 else (cross+u,v,z)
        key={14:'ROOM-DRESSING',15:'EXT-TERRACE',16:'EXT-POOL'}.get(room,'ROOM-1-%02d'%room)
        obj=scene.fixed('SWITCH-'+key)
        scene.switches['SWITCH-'+key]=key
        scene.action(key,room,'Svetlo','switch',pos(0,1.66,111),True)
        obj.box('gasket',pos(-4.05,-.05,106.95),pos(4.05,.42,115.05),.11)
        obj.box('graphite' if room>=15 else 'shell',pos(-4.2,.36,106.8),pos(4.2,1.04,115.2),.15)
        obj.box('black',pos(-3.06,1.03,107.94),pos(3.06,1.125,114.06),.042)
        obj.box('graphite' if room>=15 else 'ceramic',pos(-2.87,1.103,108.13),pos(2.87,1.38,113.87),.098)
        obj.box('nickel',pos(-.65,1.37,108.75),pos(.65,1.43,108.92),.017)


# Eleven finished openings, indexed by source frame and unmodified curtain IDs.
# Frames of HS portals and fixed FRONT-07 never become window leaves.
OPENINGS = [
    ('FRONT-02',12,(0,-1),213,(217,),229),
    ('FRONT-03',11,(0,-1),231,(235,),247),
    ('FRONT-05',8,(0,-1),249,(254,261),273),
    ('FRONT-07',4,(0,-1),287,(),297),
    ('GARDEN-02',10,(0,1),299,(),317),
    ('GARDEN-03',9,(0,1),319,(324,331),343),
    ('EAST-01',4,(-1,0),345,(349,),361),
    ('EAST-02',5,(-1,0),363,(367,),379),
    ('EAST-04',3,(-1,0),390,(394,),406),
    ('WEST-GARAGE-01',12,(1,0),408,(412,),424),
    ('WING-WEST-01',3,(1,0),426,(),444),
]


def extent(scene,ids):
    boxes=[scene.bounds[n] for n in ids]
    return [[func(b[side][i] for b in boxes) for i in range(3)] for side,func in enumerate((min,max))]


def windows(scene):
    for name,room,normal,frame,leaves,curtain in OPENINGS:
        across=0 if normal[0] else 1
        along=1-across
        inward=normal[across]
        sign=normal[1]-normal[0]
        lo,hi=extent(scene,range(frame,frame+4))
        a,b=lo[along],hi[along]
        center=(a+b)*.5
        width=b-a
        require(58<width<228 and 74<hi[2]-lo[2]<241,'Opening changed '+name)
        def local(u,d,z):
            return (u,d,z) if along==0 else (d,u,z)
        for k,number in enumerate(leaves):
            s,t=extent(scene,range(number,number+5))
            hinge=midpoint(*scene.bounds[number+6])
            handle=midpoint(*scene.bounds[number+5])
            low_hinge=hinge[along]>(s[along]+t[along])*.5
            edge=s[along] if low_hinge else t[along]
            height=t[2]-s[2]
            face=(s,t)[int(inward>0)][across]
            transom=height<90
            # A modest tilt clears the supplied sill and head. Double casements
            # have two independently operable sashes; the meeting post stays put.
            tilt=dict(axis=(X,Y)[along],pivot=local(edge,face,s[2]),angle=-sign*(14. if transom else 8.))
            if transom:
                motion=tilt
            else:
                motion=dict(axis=Z,pivot=local(edge,face,s[2]),angle=sign*(59. if low_hinge else -59.),
                            tiltAxis=tilt['axis'],tiltPivot=tilt['pivot'],tiltAngle=tilt['angle'])
            item=scene.action('WIN-'+name+'-'+str(k+1),room,
                              'Vyklápacie okno' if transom else ('Okno' if len(leaves)==1 else
                              'Okno · '+('ľavé krídlo' if k==0 else 'pravé krídlo')),
                              'window',local(handle[along],handle[across]+inward,handle[2]))
            for i in range(7):
                turn=dict(handleAxis=(normal[0],normal[1],0),handlePivot=hinge,
                          handleAngle=(180 if transom else 90)*(sign if low_hinge else -sign)) if i==5 else {}
                scene.original(item,number+i,**motion,**turn)
            joint=scene.moving(item,**motion)
            jamb=scene.fixed('JOINTS-'+name)
            for z in (s[2]+6,t[2]-6):
                joint.turn('graphite',local(edge,face+inward*.4,z-2.85),
                           local(edge,face+inward*.4,z+2.85),.7,12)
                for offset in (-3.15,3.15):
                    jamb.turn('nickel',local(edge,face+inward*.4,z+offset-.31),
                              local(edge,face+inward*.4,z+offset+.31),.69,12)
        # Exterior venetian blinds in the reveal. Separate rails, ladder tapes,
        # tiltable strips and ballast share three cheap meshes per orientation.
        face=(lo,hi)[int(inward<0)][across]-inward*5.
        top=hi[2]-4.
        bottom=lo[2]+3.7
        # A standard 90 mm exterior blade fits the existing 50 mm reveal on
        # either side of the centreline. Round the count up so the closed
        # blades still overlap in projection at the steepest pitch.
        pitch_limit=BLIND_WIDTH*sin(tau*BLIND_TILT/360.)-.04
        blade_count=max(8,ceil((top-bottom)/pitch_limit))
        pitch=(top-bottom)/blade_count
        pitch_stacked=.315
        bands=scene.fixed('TRACK-'+name)
        bands.box('graphite',local(a+.28,face-4.8,top),local(b-.28,face+4.8,hi[2]-.15),.145)
        for x in (a+.84,b-.84):
            bands.box('graphite',local(x-.62,face-1.6,lo[2]+.45),local(x+.62,face+1.6,top),.095)
        cloth_center=midpoint(*scene.bounds[curtain])
        ctrl=local(b-4.9,cloth_center[across]-inward*4.8, max(lo[2]+18.,124.))
        blinds=scene.action('BLIND-'+name,room,'Žalúzie · '+name,'blind',ctrl,True)
        # Concealed top cassette, anchors for each narrow slat. A common
        # shared static mesh avoids creating one UE asset per slat.
        key='BLADES-'+str(along)
        if key not in scene.parts:
            strip=scene.fixed(key)
            half=BLIND_WIDTH/2
            # One folded profile, including both darker rolled lips. No stacked
            # boxes or overlapping interior faces in repeatedly drawn slats.
            profile=[(-half,-.05),(-half+.055,-.075),(half-.055,-.075),(half,-.05),
                     (half,.14),(half-.11,.14),(half-.16,.075),
                     (-half+.16,.075),(-half+.11,.14),(-half,.14)]
            for j,(d,z) in enumerate(profile):
                e,h=profile[(j+1)%len(profile)]
                loop=[local(-50,d,z),local(-50,e,h),local(50,e,h),local(50,d,z)]
                strip.face('ash' if j in (0,1,2,6) else 'wire',loop if along==0 else loop[::-1])
            # Non-convex cross section, split the cap into two lips and the web.
            for end in (-50,50):
                for indices in ((0,1,2,3,6,7),(3,4,5,6),(7,8,9,0)):
                    ring=[local(end,*profile[i]) for i in indices]
                    strip.face('wire',ring if (end>0)==(along==0) else ring[::-1])
        for index in range(blade_count):
            z=top-(index+.5)*pitch_stacked
            centerline=local(center,face,z)
            offset=-(index+.5)*(pitch-pitch_stacked)
            tag=scene.bind(blinds,move=(0,0,offset),tiltAxis=(X,Y)[along],tiltAngle=sign*BLIND_TILT,tiltPivot=centerline)
            scene.instances.append((tag,key,centerline,local((width-3.1)/100,1.,1.)))
        ballast=scene.moving(blinds,move=(0,0,-blade_count*(pitch-pitch_stacked)))
        z=top-blade_count*pitch_stacked
        ballast.box('graphite',local(a+1.53,face-2.35,z-1.65),local(b-1.53,face+2.35,z-.13),.125)
        tapes=scene.moving(blinds,pivot=local(center,face,top),scale=(1,1,pitch/pitch_stacked))
        for x in (a+min(width*.21,24.),b-min(width*.21,24.)):
            for y in (face+BLIND_WIDTH/2+.1,face-BLIND_WIDTH/2-.1):
                tapes.box('wire',local(x-.34,y-.051,z),local(x+.34,y+.051,top))
        # The old folded sheers stay fully open at startup. The outer vertical
        # selvage remains pinned while the fabric covers half the opening.
        ids=sorted((curtain,curtain+1),key=lambda n:scene.bounds[n][0][along])
        cloth=scene.action('CURTAIN-'+name,room,'Závesy · '+name,'curtain',
                           local(midpoint(*scene.bounds[ids[0]])[along],cloth_center[across]+inward*3.,
                                 max(lo[2]+20.,133.)),True)
        for side,number in enumerate(ids):
            l,r=scene.bounds[number]
            outside=(l,r)[side][along]
            # The two offset, stitched leading edges overlap 2.4 cm.
            target=abs(center-outside)+1.2
            factor=target/(r[along]-l[along])
            require(1.05<factor<5.5,'Cloth width differs for '+name)
            scene.original(cloth,number,pivot=local(outside,cloth_center[across],lo[2]),scale=local(factor,1.,1.))


def assemble(bounds):
    result=Design(bounds)
    kitchen(result)
    wardrobes(result)
    living_service(result)
    switches(result)
    windows(result)
    return result
