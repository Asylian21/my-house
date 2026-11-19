"""Gathered single-layer window sheers and their wall-mounted curtain tracks.

The C/B/B openings and lintels locate all eleven rails. The material reads
unfolded metres in UV0 and a doubled-cloth mask in vertex red. Contact points
on the heading, track ends and hem remain registered across three mesh LODs.
"""
from bisect import bisect_right
from importlib import util
from math import ceil, cos, exp, hypot, pi, sin, sqrt, tau
from pathlib import Path
import json
import random

PIPELINE_FILES = ('interior-textiles-curtain-material.py', 'photoreal-interior-inputs.json',
                  'realism-materials.py', 'visual-upgrade-exterior.py','lawn-geometry.py')
SCREENS = (1., .24, .085)
TAG = 'BreziVisualUpgrade20261008'


def sibling(name):
    path = Path(__file__).with_name(name+'.py')
    spec = util.spec_from_file_location(path.stem.replace('-','_'),path)
    mod = util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def require(value, message):
    if not value:
        raise RuntimeError(message)
    return value


def bounds(record):
    a,b = record['boundsMm']['min'],record['boundsMm']['max']
    return (a[0]/10,-b[1]/10,a[2]/10),(b[0]/10,-a[1]/10,b[2]/10)


def smooth(t):
    t = max(0.,min(t,1.))
    return t*t*(3.-2.*t)


class Window:
    def __init__(self, panels, solids):
        a,b = (bounds(r) for r in panels)
        self.along = int(a[1][1]-a[0][1] > a[1][0]-a[0][0])
        self.across = 1-self.along
        axis, depth = self.along,self.across
        self.id = panels[0]['id'][4:]
        self.name = panels[0]['name'].split(' · záclona')[0]
        self.panels = sorted(panels,key=lambda r:bounds(r)[0][axis])
        self.left,self.right = sorted((a,b),key=lambda box:box[0][axis])
        self.low,self.high = self.left[0][axis],self.right[1][axis]
        self.frame_head = a[1][2]+6.5
        self.sill = a[0][2]-6.5
        center = (a[1][depth]+a[0][depth])/2
        at = (a[1][axis]+a[0][axis])/2
        walls = []
        for r in solids:
            lo,hi = bounds(r)
            if not (lo[axis]<=at<=hi[axis] and lo[2]<=self.frame_head+3.8<=hi[2]):
                continue
            face = min((lo[depth],hi[depth]),key=lambda d:abs(d-center))
            if 8.<=abs(face-center)<=16.:
                walls.append((r,face))
        require(len(walls)==1,'Expected one supporting lintel at '+self.name)
        wall,self.wall = walls[0]
        self.lintel = wall['id']
        self.inward = 1 if center>self.wall else -1
        self.handed = self.inward*(1 if axis==0 else -1)
        self.track = 10.5
        self.track_z = self.frame_head+4.9
        self.top = self.track_z-2.45
        require(0 <= self.sill+.001 and self.high-self.low>40.,'Unusable opening at '+self.name)

    def world(self,a,d,z):
        cross = self.wall + self.inward*d
        return (a,cross,z) if self.along==0 else (cross,a,z)


def windows(scene):
    require(scene['activeDesign']=={'variant':'C','heatingLayout':'B','livingLayout':'B'},'Expected current C/B/B')
    groups = {}
    solids = []
    for r in scene['objects']:
        if r['enabled'] and r['materialNames']==['real-curtain'] and ' · záclona ' in r['name']:
            groups.setdefault(r['name'].split(' · záclona ')[0],[]).append(r)
        if r['enabled'] and r['name'].endswith(' · murivo'):
            solids.append(r)
    require(len(groups)==11 and all(len(r)==2 for r in groups.values()),'Curtain opening inventory changed')
    return [Window(items,solids) for items in groups.values()]


class Panel:
    def __init__(self,w,side):
        self.window = w
        self.side = side
        box = (w.left,w.right)[side]
        span = box[1][w.along]-box[0][w.along]
        self.width = span
        self.height = w.top-w.sill-1.6
        self.id = w.panels[side]['id']
        rng = random.Random(int(self.id[4:])*9337)
        self.seed = rng.uniform(0.,tau)
        self.count = max(2,round(span/11.7))
        weights = [rng.uniform(.85,1.17) for _ in range(self.count)]
        total = sum(weights)
        self.knots = [0.]
        for weight in weights:
            self.knots.append(self.knots[-1]+weight/total)
        self.knots[-1] = 1.
        self.depths = [rng.uniform(.81,1.16) for _ in weights]
        self.leans = [rng.uniform(-.15,.15) for _ in weights]
        self.flare = rng.uniform(.06,.14)
        # On the long terrace sheers the free cloth below adjacent gliders
        # settles into differently sized bays. Fix both side hems, keeping
        # the original clearance at the glass and the clear opening.
        sense = rng.choice((-1,1))
        self.spread = [0.]+[sense*(-1)**i*rng.uniform(.14,.195)*span/self.count
                             for i in range(self.count-1)]+[0.]
        self.depth_corrections = ()
        if self.height>200.:
            self.depth_corrections = self.preserve_cut_width()

    def preserve_cut_width(self):
        # Redistribute cloth depth so the horizontal length of the gathered
        # fabric stays equal to the cut used on the first fitting. Both selvages
        # remain fixed. Once baked, this has no runtime cost.
        values=[]
        for row in range(25):
            v=row/24.
            xs=[i/128. for i in range(129)]
            rest=[self.point(x,v,False) for x in xs]
            raw=[self.point(x,v) for x in xs]
            aim=sum(hypot(b[0]-a[0],b[1]-a[1]) for a,b in zip(rest,rest[1:]))
            offsets=[4*x*(1.-x)*(p[1]-self.window.track) for x,p in zip(xs,raw)]
            spans=[(b[0]-a[0],b[1]-a[1],dy1-dy0) for a,b,dy0,dy1 in zip(raw,raw[1:],offsets,offsets[1:])]
            factor=0.
            for _ in range(3):
                lengths=[hypot(dx,dy+factor*dd) for dx,dy,dd in spans]
                slope=sum((dy+factor*dd)*dd/n for (_,dy,dd),n in zip(spans,lengths))
                factor += (aim-sum(lengths))/slope
            values.append(factor)
        return values

    def point(self,x,v,settled=True):
        w = self.window
        j = min(self.count-1,bisect_right(self.knots,x)-1)
        q = (x-self.knots[j])/(self.knots[j+1]-self.knots[j])
        d = self.depths[j]
        vcm = v*self.height
        header = exp(-vcm/8.5)
        # Pinches gather on each glider. A small second fold unfolds below
        # the header; the longer wave falls under its own weight.
        q += sin(pi*q)*(self.leans[j]*smooth(v/.52)+.035*sin(v*4.+self.seed))
        ang = tau*q
        phase = self.seed+j*1.67
        top_fold = (1.05*(1.-cos(ang))+.90*sin(ang)-.72*sin(2.*ang))*d
        bottom = smooth((v-.66)/.34)
        fullness = (2.92+.78*sin(pi*v))*(1.-.12*bottom)*d
        body = fullness*(.84*sin(ang)+.34*(1.-cos(ang))+.13*sin(2.*ang+.45)*sin(pi*q))
        depth = w.track + header*top_fold+(1.-header)*body
        # Shared drift at adjacent folds keeps the sheet continuous.
        depth += (1.-header)*(.85*sin(pi*v)*sin(x*3.7+self.seed)+.58*v*sin(x*5.1+.7*self.seed))
        # Rolled lower hem pulls the face forward. Side returns turn back
        # toward the wall and avoid ruler-straight free edges.
        depth += .45*exp(-((1.-v)*self.height/1.8)**2)
        free = x if self.side==1 else 1.-x
        depth -= .95*(1.-header)*exp(-(free*self.width/1.55)**2)
        edge = w.low-6.5 if self.side==0 else w.high+6.5
        expansion = .89 + self.flare*smooth(v/.7) + .028*v
        wander = (.026*sin(3.2*v+self.seed)*sin(pi*x) +
                  .016*sin(2.*pi*x+self.seed)*v)*v
        lateral = self.width*(expansion*(x if self.side==0 else x-1.)+wander)
        lateral += (1 if self.side==0 else -1)*1.35*sin(pi*v)*sin(self.seed+v)
        if settled and self.height>200.:
            # A wider bay runs shallower, while slack in its neighbour
            # forms a deeper return. Ease the change down the drop from
            # fixed carriers. The sewn hem damps secondary creasing.
            release = smooth((v-.08)/.79)
            amount = self.spread[j+1]-self.spread[j]
            bay = self.width*(self.knots[j+1]-self.knots[j])
            s = (x-self.knots[j])/(self.knots[j+1]-self.knots[j])
            lateral += release*(self.spread[j]+amount*smooth(s))
            depth -= release*.61*amount/bay*body
            # Bias-cut tension follows the inner edge of the return and
            # fades out above the hem; keep the rest of the bay vertical.
            edge_weight = smooth(1.-free)
            crease = exp(-((v-(.62+.16*s))/.18)**2)*sin(pi*s)**2*smooth(v/.2)*smooth((1.-v)/.12)
            depth += .76*edge_weight*crease*sin(ang-.35)
            if self.depth_corrections:
                i=min(23,int(v*24))
                alpha=v*24-i
                factor=self.depth_corrections[i]*(1.-alpha)+self.depth_corrections[i+1]*alpha
                depth += factor*4*x*(1.-x)*(depth-w.track)
        # Soft scallop at the lower edge; no section can penetrate a sill or floor.
        lift = (1.12+.28*sin(phase))*sin(pi*q)**2 + .46*(1.+sin(x*4.1+self.seed))
        z = w.top - vcm - .48*sin(pi*q)**2*header + smooth((v-.65)/.35)*lift
        return (edge+lateral,depth,z)

    def carriers(self):
        return [self.point(u,0.) for u in self.knots]

    def mesh(self,lod):
        # Sample each non-uniform bay equally and add independent metric rows
        # at the sewn borders so the shader's doubled band is not interpolated
        # over centimetres of unrelated fabric.
        sub = (13,8,5)[lod]
        us = [a+(b-a)*j/sub for a,b in zip(self.knots,self.knots[1:]) for j in range(sub)]+[1.]
        edge_u = 1.3/(self.width*.95)
        us = sorted(set([*us,edge_u*.85,edge_u,1.-edge_u,1.-edge_u*.85]))
        vertical = max(4,ceil(self.height/(12.,25.,52.)[lod]))
        vs = sorted(set([j/vertical for j in range(vertical+1)]+
                        [3.6/self.height,4.3/self.height,1.-3.6/self.height,1.-3.0/self.height]))
        # A single, stable fabric coordinate per pleat survives LOD transitions.
        # Integrate in the hanging body, not in camera or world-projected space.
        measure = [self.point(i/256,.65,settled=False) for i in range(257)]
        metric = [0.]
        for a,b in zip(measure,measure[1:]):
            metric.append(metric[-1]+hypot(b[0]-a[0],b[1]-a[1]))
        def at(s):
            n = min(255,int(s*256))
            return (metric[n]+(metric[n+1]-metric[n])*(s*256-n))/100.
        points,uv,mask,faces = [],[],[],[]
        min_reveal = float('inf')
        for v in vs:
            for s in us:
                a,d,z = self.point(s,v)
                min_reveal = min(min_reveal,d)
                points.append(self.window.world(a,d,z))
                uv.append((at(s),v*self.height/100.))
                side_dist = min(s,1.-s)*self.width*.95
                hem_dist = (1.-v)*self.height
                mask.append(max(1.-smooth((side_dist-1.10)/.25),1.-smooth((hem_dist-3.0)/.6),
                                1.-smooth((v*self.height-3.6)/.7)))
        require(min_reveal>4.3,'Fabric crosses the reveal at '+self.id)
        for y in range(len(vs)-1):
            for x in range(len(us)-1):
                a=y*len(us)+x
                b,c,d=a+1,a+len(us)+1,a+len(us)
                faces.extend(((a,b,c),(a,c,d)) if (x+y)%2 else ((b,c,d),(b,d,a)))
        # (+along, down) cross points into the room in this local frame.
        if self.window.handed>0:
            faces = [(a,c,b) for a,b,c in faces]
        return points,faces,uv,mask


class Hardware:
    def __init__(self,w):
        self.w,self.points,self.faces = w,[],[]

    def quad(self, a,b,c,d):
        self.faces.extend(((a,b,c),(a,c,d)))

    def channel(self,x0,x1,y0,y1,z0,z1,r):
        # Bevelled solid extrusion used for the rail spine, walls and stops.
        ring = [(y0+r,z0),(y1-r,z0),(y1,z0+r),(y1,z1-r),
                (y1-r,z1),(y0+r,z1),(y0,z1-r),(y0,z0+r)]
        start = len(self.points)
        self.points.extend((x,y,z) for x in (x0,x1) for y,z in ring)
        for i in range(8):
            j=(i+1)%8
            self.quad(start+i,start+j,start+8+j,start+8+i)
        for i in range(1,7):
            self.faces.extend(((start,start+i+1,start+i),(start+8,start+8+i,start+8+i+1)))

    def tube(self,x,path):
        # A short glider neck seated in the rail and a J-hook inside the
        # pleating tape. The last tip is concealed behind the heading.
        first = len(self.points)
        for i,(y,z) in enumerate(path):
            p,q=path[max(i-1,0)],path[min(i+1,len(path)-1)]
            dy,dz=q[0]-p[0],q[1]-p[1]
            length=hypot(dy,dz)
            for j in range(6):
                t=tau*j/6
                self.points.append((x+.115*cos(t),y+dz/length*.115*sin(t),z-dy/length*.115*sin(t)))
        for i in range(len(path)-1):
            for j in range(6):
                a=first+6*i+j
                b=first+6*i+(j+1)%6
                self.quad(a,b,b+6,a+6)
        for j in range(1,5):
            self.faces.extend(((first,first+j+1,first+j),
                               (first+6*(len(path)-1),first+6*(len(path)-1)+j,first+6*(len(path)-1)+j+1)))

    def build(self, panels, lod=0):
        w=self.w
        x0,x1=w.low-12.,w.high+12.
        d,z=w.track,w.track_z
        self.channel(x0,x1,d-1.27,d+1.27,z+(.28 if lod==0 else -.65),z+.79,.15)
        # A narrow channel underneath reads dark naturally. The flange tops
        # are enclosed by the spine; use stepped shoulders to avoid coplanars.
        for sign in ((-1,1) if lod==0 else ()):
            a,b=sorted((d+sign*1.27,d+sign*.54))
            self.channel(x0+.05,x1-.05,a,b,z-.65,z+.41,.14)
        for x in ((x0-.15,x1+.15) if lod==0 else ()):
            self.channel(x-.19,x+.19,d-1.32,d+1.32,z-.72,z+.85,.22)
        bracket_count=max(2,ceil((x1-x0)/110.)+1)
        for i in range(bracket_count):
            x=x0+8.+(x1-x0-16.)*i/(bracket_count-1)
            if lod<2:
                self.channel(x-1.05,x+1.05,-.22,.35,z-.85,z+2.4,.16)
            self.channel(x-.54,x+.54,.24,d+.52,z+.78,z+1.32,.16)
        for panel in (panels if lod<2 else ()):
            for x,dy,top in panel.carriers():
                if lod==0:
                    self.channel(x-.46,x+.46,d-.55,d+.55,z-.22,z+.12,.11)
                    self.tube(x,[(d,z-.14),(d-.12,z-1.09),(dy-.45,top-.32),(dy-.12,top-.75),(dy+.11,top-.14)])
                else:
                    self.channel(x-.135,x+.135,d-.14,d+.14,top-.15,z-.60,.07)
        faces=self.faces if w.handed<0 else [(a,c,b) for a,b,c in self.faces]
        return [w.world(*p) for p in self.points],faces,[],[]


def dynamic_mesh(u,data):
    points,triangles,uv,mask = data
    buf=u.GeometryScriptSimpleMeshBuffers()
    buf.set_editor_property('vertices',[u.Vector(*p) for p in points])
    buf.set_editor_property('triangles',[u.IntVector(*t) for t in triangles])
    if uv:
        buf.set_editor_property('uv0',[u.Vector2D(*p) for p in uv])
        buf.set_editor_property('vertex_colors',[u.LinearColor(r,0.,0.,1.) for r in mask])
    mesh=u.DynamicMesh()
    _,ids=u.GeometryScript_MeshEdits.append_buffers_to_mesh(mesh,buf)
    require(mesh.get_triangle_count()==len(triangles),'Incomplete curtain mesh')
    if not uv:
        u.GeometryScript_UVs.set_num_uv_sets(mesh,1)
        u.GeometryScript_UVs.set_mesh_u_vs_from_box_projection(mesh,0,u.Transform(),u.GeometryScriptMeshSelection(),1)
    u.GeometryScript_Normals.compute_split_normals(mesh,u.GeometryScriptSplitNormalsOptions(opening_angle_deg=100. if uv else 55.),
                                                   u.GeometryScriptCalculateNormalsOptions())
    return mesh


def save_interpretation(u,editor,source,folder,name,levels):
    assets = u.EditorAssetLibrary
    path=folder+'/'+name
    require(not assets.does_asset_exist(path),'Expected fresh curtain package '+name)
    asset=require(assets.duplicate_asset(source.get_path_name().split('.')[0],path),'Could not clone native mesh')
    counts=[]
    for i,data in enumerate(levels):
        geom=dynamic_mesh(u,data)
        _,result=u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(geom,asset,
            u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True),u.GeometryScriptMeshWriteLOD(lod_index=i),False)
        require(result==u.GeometryScriptOutcomePins.SUCCESS,'Cannot build curtain LOD '+name)
        counts.append(len(data[1]))
    if len(counts)>1:
        asset.get_num_triangles(len(counts)-1)  # Synchronize the final render LOD.
        asset.modify(True)
        require(editor.set_lod_screen_sizes(asset,list(SCREENS)),'Cannot set curtain LOD screen sizes')
    require(assets.save_loaded_asset(asset,False),'Cannot save '+name)
    require([asset.get_num_triangles(i) for i in range(len(counts))]==counts,'Unexpected saved curtain topology '+name)
    return asset,counts


def rail_material(u,folder):
    writer=sibling('visual-upgrade-exterior').Writer(u,folder)
    m=u.AssetToolsHelpers.get_asset_tools().create_asset('M_RailEnamel',folder,u.Material,u.MaterialFactoryNew())
    require(m,'Could not create enamelled track finish')
    writer.out(writer.vector(m,'soft-white-enamel',(.65,.615,.552)),'BASE_COLOR')
    writer.out(writer.scalar(m,'satin-coat',.46),'ROUGHNESS')
    require(not list(u.MaterialEditingLibrary.recompile_material(m) or ()) and u.EditorAssetLibrary.save_loaded_asset(m,False),
            'Rail finish did not compile/save')
    return m


def apply(u, actors, output, namespace):
    output=Path(output)
    tools=sibling('lawn-geometry')
    editor=tools.static_mesh_subsystem(u)
    tools.finish_static_mesh_compilation(u,synchronous=True)
    scene=json.loads((output/'geometry/scene.json').read_text())
    specs=windows(scene)
    expected={r['id'] for w in specs for r in w.panels}
    current={}
    for a in actors.get_all_level_actors():
        label=a.get_actor_label().split(' · ',1)[0]
        if label in expected:
            c=a.get_component_by_class(u.StaticMeshComponent)
            mesh=c.get_editor_property('static_mesh')
            require(label not in current and mesh and mesh.get_name()==label and c.get_num_materials()==1 and
                    c.is_visible() and c.get_editor_property('render_in_main_pass') and
                    c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Unexpected donor '+label)
            current[label]=(a,c,mesh)
    require(set(current)==expected,'Missing current window sheers')
    folder=namespace+'/Curtains'
    fn=sibling('interior-textiles-curtain-material')
    cloth=fn.make(u,namespace,output)
    rail=rail_material(u,folder)
    report={'bindings':[],'renderChanges':[],'addedActors':[],'panels':[],'tracks':[],'material':cloth.get_path_name()}
    for w in specs:
        pair=[Panel(w,side) for side in range(2)]
        for panel in pair:
            a,c,original=current[panel.id]
            material=c.get_material(0)
            asset,counts=save_interpretation(u,editor,original,folder,'SM_Sheer_'+panel.id,[panel.mesh(i) for i in range(3)])
            c.set_static_mesh(asset)
            c.set_material(0,cloth)
            paths={'actor':a.get_path_name(),'component':c.get_path_name()}
            report['bindings'].append(dict(**paths,slot=0,before=material.get_path_name(),after=cloth.get_path_name()))
            report['renderChanges'].append(dict(**paths,before={'mesh':original.get_path_name()},after={'mesh':asset.get_path_name()}))
            report['panels'].append(dict(**paths,id=panel.id,opening=w.name,mesh=asset.get_path_name(),triangles=counts,
                                         sourceTriangles=original.get_num_triangles(0),supports=len(panel.knots),
                                         headerCm=w.top,sillCm=w.sill))
        levels=[Hardware(w).build(pair,i) for i in range(3)]
        mesh,counts=save_interpretation(u,editor,current[pair[0].id][2],folder,'SM_Track_'+w.id,levels)
        a=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator(0,0,0))
        a.set_actor_label('CurtainTrack_'+w.id)
        a.set_editor_property('tags',[u.Name(TAG)])
        a.set_folder_path('Brezi/VisualUpgrade/Curtains')
        c=a.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_static_mesh(mesh)
        c.set_material(0,rail)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('generate_overlap_events',False)
        c.set_editor_property('can_ever_affect_navigation',False)
        # Millimetre-scale hardware does not warrant a distance field.
        c.set_editor_property('affect_distance_field_lighting',False)
        report['addedActors'].append(a.get_path_name())
        report['tracks'].append(dict(actor=a.get_path_name(),mesh=mesh.get_path_name(),opening=w.name,
                                     lintel=w.lintel,triangles=counts,material=rail.get_path_name()))
    return report


def verify(u, actors, report):
    current={a.get_path_name():a for a in actors.get_all_level_actors()}
    tools=sibling('lawn-geometry')
    editor=tools.static_mesh_subsystem(u)
    tools.finish_static_mesh_compilation(u)
    render_data=[]
    for p in report['panels']+report['tracks']:
        c=current[p['actor']].get_component_by_class(u.StaticMeshComponent)
        mesh=c.get_editor_property('static_mesh')
        counts=p['triangles']
        require(mesh.get_path_name()==p['mesh'] and mesh.get_num_lods()==len(counts)
                and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Curtain readback changed')
        require(all(mesh.get_num_triangles(i)==n and mesh.get_num_sections(i)==1 for i,n in enumerate(counts)),
                'Curtain readback geometry changed')
        require(c.get_material(0).get_path_name()==p.get('material',report['material']),'Curtain readback material changed')
        require(all(abs(a-b)<1e-4 for a,b in zip(SCREENS,editor.get_lod_screen_sizes(mesh))),
                'Curtain screen sizes changed')
        box=mesh.get_bounding_box()
        flags={k:c.get_editor_property(k) for k in
               ('min_draw_distance','ld_max_draw_distance','bounds_scale','allow_cull_distance_volume','never_distance_cull')}
        render_data.append(dict(mesh=p['mesh'],sections=[mesh.get_num_sections(i) for i in range(3)],
                                boundsCm=[[v.x,v.y,v.z] for v in (box.min,box.max)],drawFlags=flags))
        if 'supports' in p:
            for i in range(len(counts)):
                dyn=u.DynamicMesh()
                lod=u.GeometryScriptMeshReadLOD(lod_type=u.GeometryScriptLODType.RENDER_DATA,lod_index=i)
                _,result=u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(mesh,dyn,u.GeometryScriptCopyMeshFromAssetOptions(),lod,False)
                require(result==u.GeometryScriptOutcomePins.SUCCESS,'Missing built cloth LOD')
                _,colors,valid,_=u.GeometryScript_VertexColors.get_mesh_per_vertex_colors(dyn)
                require(valid,'Missing built cloth vertex colors')
                red=[p.r for p in u.GeometryScript_List.convert_color_list_to_array(colors)]
                require(min(red)<.01 and max(red)>.99,'Lost doubled-cloth vertex mask')
    result=sibling('interior-textiles-curtain-material').verify_material(u,report['material'])
    return dict(panels=len(report['panels']),windows=len(report['tracks']),lodTriangles=
                [sum(p['triangles'][i] for p in report['panels']) for i in range(3)],
                opaqueHardwareTriangles=[sum(p['triangles'][i] for p in report['tracks']) for i in range(3)],
                nativeDrawData=render_data,material=result)
