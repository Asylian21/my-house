"""East wall of C/B/B, between the service door and the kitchen sill.

Both passive outdoor units instance one opaque mesh, including the open fan
bowl, formed grille, folded cover, rear coil, brackets and insulated line set.
All lengths in cm. Local +X is the discharge direction, with x=0 on the render.
"""
from collections import defaultdict
import math
from pathlib import Path

import dom_exterior_geometry as geo
import dom_exterior_materials as mat

shell = geo.shell
require = shell.require
X,Y,Z = geo.X,geo.Y,geo.Z
bar,tube = geo.bar,geo.tube
ORIGINS = ((1284.,-49.,55.),(1284.,-49.,139.))
CAMERA = dict(eyeCm=(1540.,43.,122.),targetCm=(1320.,-23.,91.),horizontalFovDegrees=82.)
TAG = 'DomClimateOutdoor'
FAN_Y = 10.5
# Linear reflectance and roughness. Last two are unpainted metals.
PALETTE = {
    'pearl': (.706,.689,.635,.37),
    'rim': (.556,.549,.512,.41),
    'shadow': (.061,.071,.078,.52),
    'seal': (.018,.021,.024,.72),
    'cavity': (.008,.013,.019,.78),
    'blade': (.045,.058,.068,.39),
    'guard': (.261,.277,.289,.32),
    'fin': (.073,.116,.135,.45),
    'ice': (.031,.251,.326,.39),
    'amber': (.86,.44,.038,.44),
    'zinc': (.56,.58,.60,.34),
    'copper': (.767,.339,.149,.28),
}


def _circle(p,r,phi):
    return p,FAN_Y+r*math.cos(phi),r*math.sin(phi)


def rolled_section(surface, profile, segments, outside=False):
    """Turn a folded profile around X. A closed profile describes wire."""
    for (x,r),(x2,r2) in zip(profile,profile[1:]):
        for i in range(segments):
            a=math.tau*i/segments
            b=math.tau*(i+1)/segments
            t=.5*(a+b)
            n=(r2-r,(x-x2)*math.cos(t),(x-x2)*math.sin(t))
            if outside:
                n=shell.mul(n,-1.)
            surface.face([_circle(x,r,a),_circle(x,r,b),_circle(x2,r2,b),_circle(x2,r2,a)],n)


def face_and_vent(parts):
    # Join the circular opening to the rectangular flange by four ruled panels.
    # Shared 64-station perimeter, with a folded bright lip and deep dark throat.
    face=parts['pearl']
    corners=((42.,-29.),(42.,29.),(-19.45,29.),(-19.45,-29.))
    for k,start in enumerate(corners):
        end=corners[(k+1)%4]
        def edge(i):
            return (51.,*(a+(b-a)*i/16. for a,b in zip(start,end)))
        for i in range(16):
            phi=math.tau*(16*k+i-8)/64
            face.face([edge(i),edge(i+1),_circle(51.,26.95,phi+math.tau/64),
                       _circle(51.,26.95,phi)],X)
    rolled_section(face,[(51.,26.95),(51.64,26.42),(51.86,25.89),(51.86,25.33),
                         (51.65,24.94),(51.21,24.8)],64,True)
    rolled_section(parts['shadow'],[(51.21,24.8),(47.,24.76),(41.,25.5)],64,True)
    # Back wall inside the housing. The impeller is visibly recessed, not
    # painted onto the grille. Leave room behind the blades for the dark coil.
    tube(parts['cavity'],(39.8,FAN_Y,0.),(41.04,FAN_Y,0.),26.1,64)
    for i in range(-18,19):
        h=i*1.27
        w=math.sqrt(24.2**2-h*h)
        bar(parts['shadow'],(41.09,FAN_Y-w,h),(41.09,FAN_Y+w,h),.08,.12,X)
    # The return air side has a real folded louvre bank above the dark fins.
    bar(parts['cavity'],(18.,41.52,0.),(48.9,41.52,0.),.57,56.)
    for i in range(44):
        x=19.9+i*.477
        bar(parts['fin'],(x,41.85,-25.5),(x,41.85,25.5),.09,.21)
    for i in range(22):
        z=-25.2+2.4*i
        bar(parts['rim'],(19.,42.,z),(41.,42.,z),.71,.42,(0.,1.,-.51))
    for x,w in ((18.33,2.14),(30.,.97),(41.,1.72),(46.3,9.23)):
        bar(face,(x,42.,-29.),(x,42.,29.),.94,w)
    for z in (-27.81,27.81):
        bar(face,(18.,42.,z),(41.,42.,z),.93,2.34)


def impeller(parts):
    rotor=parts['blade']
    # Offset blades are twisted across the chord and swept back at their tips.
    def point(index,j,k,offset):
        t=j/12.
        u=k/6.
        r=4.2+19.2*t-1.42*(u-.5)**2*t
        a=index*math.tau/3-.87*t*t+(u-.5)*(.61+1.23*t-.75*t*t)
        x=45.35+(u-.5)*(1.77+3.4*t)+.85*math.sin(math.pi*u)+offset
        return _circle(x,r,a)
    for n in range(3):
        for j in range(12):
            for k in range(6):
                for sign in (-1,1):
                    face=[point(n,j+dj,k+dk,sign*.096) for dj,dk in ((0,0),(1,0),(1,1),(0,1))]
                    rotor.face(face,(sign,0.,0.))
            for k in (0,6):
                p=point(n,j,k,0.)
                tangent=(0.,-p[2],p[1]-FAN_Y)
                rotor.face([point(n,j+dj,k,v) for dj,v in ((0,-.096),(1,-.096),(1,.096),(0,.096))],
                           shell.mul(tangent,1 if k else -1))
        for k in range(6):
            p=point(n,12,k,0.)
            rotor.face([point(n,12,k+dk,v) for dk,v in ((0,-.096),(1,-.096),(1,.096),(0,.096))],
                       (0.,p[1]-FAN_Y,p[2]))
    tube(rotor,(41.,FAN_Y,0.),(48.43,FAN_Y,0.),5.7,32)
    tube(parts['shadow'],(48.4,FAN_Y,0.),(48.85,FAN_Y,0.),5.,32)


def guard(parts):
    # Dished wire basket, raised centre disc and radial stays. Real openings
    # between wires keep the fan legible without masked or translucent pixels.
    wire=parts['guard']
    def depth(r): return 54.45-.075*r
    for i in range(13):
        r=5.1+1.665*i
        thickness=.225 if i in (0,12) else .142
        profile=[(depth(r)+math.cos(k*math.tau/6.)*thickness,
                  r+math.sin(k*math.tau/6.)*thickness) for k in range(7)]
        rolled_section(wire,profile,32 if i<5 else 56)
    for i in range(16):
        phi=math.tau*i/16.
        tube(wire,_circle(depth(4.6)-.21,4.6,phi),_circle(depth(25.)-.21,25.,phi),.175,7)
        if i%4==0:
            tube(wire,_circle(52.4,25.,phi),_circle(51.5,26.3,phi),.25,8)
            tube(parts['zinc'],_circle(51.7,26.1,phi),_circle(52.16,26.1,phi),.46,10)
    tube(parts['shadow'],(53.45,FAN_Y,0.),(54.32,FAN_Y,0.),5.32,40)
    tube(parts['rim'],(54.3,FAN_Y,0.),(54.67,FAN_Y,0.),4.88,40)
    tube(parts['pearl'],(54.66,FAN_Y,0.),(54.74,FAN_Y,0.),4.24,40)


def cabinet(parts):
    paint,trim,seal=parts['pearl'],parts['rim'],parts['seal']
    # Bevelled pressed lid, dark gasket lines, rolled base and welded sides.
    for sign in (-1.,1.):
        z=sign*29.84
        bar(paint,(16.65,0.,z),(51.42,0.,z),85.6,1.32,bevel=.39)
        bar(seal,(17.1,0.,sign*29.06),(51.,0.,sign*29.06),84.45,.21)
    for y in (-31.,-13.,5.,23.):
        bar(trim,(20.7,y,30.52),(47.4,y,30.52),2.51,.18)
    bar(seal,(17.1,0.,0.),(17.94,0.,0.),84.,58.)
    for y in (-41.51,-20.3,41.35):
        bar(trim,(17.8,y,0.),(50.9,y,0.),.99,58.)
    bar(paint,(17.27,-42.,0.),(50.59,-42.,0.),1.,58.)
    bar(seal,(50.2,-19.49,0.),(50.73,-19.49,0.),.89,57.95)
    bar(paint,(50.15,-30.94,0.),(51.06,-30.94,0.),22.1,58.,bevel=.31)
    # Recessed service pull, stamped stiffening channels and return screws.
    for y in (-39.5,-22.38):
        bar(trim,(51.12,y,-17.5),(51.12,y,12.),.22,.84,X)
    bar(parts['shadow'],(51.18,-30.96,-11.),(51.18,-30.96,-7.),.3,8.35,X)
    bar(trim,(51.42,-30.96,-8.05),(51.42,-30.96,-6.9),.77,8.69,X)
    for z in (-26.5,26.5):
        for y in (-39.8,-22.14,38.9,-16.96):
            tube(parts['zinc'],(50.91,y,z),(51.31,y,z),.45,10)
            tube(parts['shadow'],(51.28,y,z),(51.36,y,z),.197,6)
    for z in (-23.,23.):
        tube(parts['zinc'],(46.43,42.38,z),(46.43,42.75,z),.38,8)
    # Brand-free enamel plaque. A small snow crystal and three blue strokes
    # are inlaid. The service decal below uses registration bars, not text.
    bar(parts['shadow'],(51.14,-31.,18.75),(51.14,-31.,23.25),.21,14.61,X)
    for i in range(3):
        a=i*math.pi/3
        dy,dz=1.61*math.cos(a),1.61*math.sin(a)
        tube(paint,(51.3,-26.4-dy,21.-dz),(51.3,-26.4+dy,21.+dz),.115,6)
    for i in range(3):
        z=21.93-i*.91
        bar(parts['ice'] if i else paint,(51.29,-29.15,z),(51.29,-36.79+i*1.12,z),.17,.39,X)
    bar(trim,(51.17,-31.,-26.),(51.17,-31.,-20.),.23,11.,X)
    for z in (-24.96,-24.39,-23.81):
        bar(parts['shadow'],(51.3,-35.,z),(51.3,-27.,z),.08,.165,X)
    bar(parts['amber'],(51.3,-35.,-22.11),(51.3,-27.,-22.11),.08,1.12,X)
    for i in range(6):
        z=3.+i*1.64
        bar(parts['shadow'],(24.,-42.56,z),(42.,-42.56,z),.19,.76)
        bar(trim,(23.9,-42.78,z+.35),(42.1,-42.78,z+.35),.63,.37)


def hardware(parts, ground_mm=None):
    steel,rubber,trim=parts['zinc'],parts['seal'],parts['rim']
    for y in (-26.,26.):
        if ground_mm is not None:
            # Individual plinths with replaceable rubber strips and galvanised channels.
            base = ground_mm / 10.
            require(base < -35.4, 'Unit is too low for the pads')
            bar(trim,(13.5,y,(base-35.4)/2),(54.5,y,(base-35.4)/2),10.6,-35.4-base)
            bar(rubber,(14.5,y,-34.4),(53.5,y,-34.4),8.8,2.)
            bar(steel,(14.5,y,-32.25),(53.5,y,-32.25),5.8,2.3)
            for x in (21.5,46.6):
                bar(steel,(x-3.,y,-30.83),(x+3.,y,-30.83),4.98,.67)
                tube(steel,(x,y,-30.6),(x,y,-29.9),.84,6)
        else:
            # Wall rails, channel arms, two bolts per bracket and diagonal brace.
            bar(trim,(.86,y,-50.),(.86,y,-17.),1.69,5.45,X)
            bar(trim,(1.6,y,-34.54),(51.,y,-34.54),5.43,2.84)
            bar(trim,(1.48,y,-48.39),(41.,y,-35.55),2.48,2.44)
            for z in (-46.,-20.):
                tube(steel,(1.5,y,z),(1.99,y,z),1.38,12)
                tube(steel,(1.94,y,z),(2.76,y,z),.83,6)
            for x in (21.5,46.6):
                bar(steel,(x-3.,y,-30.83),(x+3.,y,-30.83),4.98,.67)
                tube(rubber,(x,y,-33.16),(x,y,-31.06),1.99,12)
                tube(steel,(x,y,-36.49),(x,y,-35.91),.81,6)
            bar(rubber,(50.88,y,-34.54),(51.45,y,-34.54),5.38,2.79)
    # Pair of insulated refrigerant lines at the service end. Elbow joints
    # terminate at the pipe boots on the wall. Keep inside the sill reveal.
    for j in range(2):
        z=-19.+j*7.7
        r=1.41-j*.35
        tube(rubber,(.02,-43.27,z),(1.48,-43.27,z),2.72,18)
        tube(trim,(1.1,-43.27,z),(18.65,-43.27,z),r,16)
        for x in (4.2,12.7):
            tube(steel,(x-.3,-43.27,z),(x+.3,-43.27,z),r+.15,14)
        tube(parts['copper'],(18.64,-43.27,z),(23.8,-43.27,z),r*.64,12)
        tube(parts['copper'],(23.61,-44.37,z),(23.61,-41.8,z),r*.71,12)
        tube(steel,(23.61,-45.,z),(23.61,-43.65,z),r+.18,6)
    bar(parts['pearl'],(28.3,-43.37,-14.),(36.57,-43.37,-14.),2.06,22.58)
    for z in (-23.5,-4.5):
        tube(steel,(32.46,-44.1,z),(32.46,-44.69,z),.43,8)


def build(ground_mm=None):
    """Pack every finish into UV1, retaining UV0 metric tangent derivatives."""
    parts=defaultdict(shell.Surface)
    for section in (cabinet,face_and_vent,impeller,guard):
        section(parts)
    hardware(parts,ground_mm)
    require(set(parts)==set(PALETTE),'Incomplete condenser material assignment')
    mesh=shell.Surface()
    ranges={}
    for i,role in enumerate(PALETTE):
        part=parts[role]
        count=len(part.vertices)
        offset=len(mesh.vertices)
        mesh.vertices.extend(part.vertices)
        mesh.normals.extend(part.normals)
        mesh.uv.extend(part.uv)
        mesh.pane_data.extend([((i+.5)/len(PALETTE),PALETTE[role][3])]*count)
        mesh.indices.extend(offset+j for j in part.indices)
        ranges[role]=dict(start=offset,count=count,triangles=len(part.indices)//3)
    return mesh,ranges


def paint(u,namespace):
    g=mat.graph.Writer(u,namespace)
    m=u.AssetToolsHelpers.get_asset_tools().create_asset('M_OutdoorUnit',namespace+'/Weather',
                                                         u.Material,u.MaterialFactoryNew())
    require(m,'Cannot create outdoor powder-coat material')
    swatch=g.node(m,'factory-finishes',u.MaterialExpressionTextureCoordinate,coordinate_index=1)
    point=g.node(m,'part-centimetres',u.MaterialExpressionLocalPosition)
    # No extra texture samplers or transparent layers on Metal. UV1.x selects
    # a linear pigment. UV1.y carries the finish roughness.
    lines=[]
    for i,(red,green,blue,_) in enumerate(PALETTE.values()):
        assign='float3 tint' if i==0 else f'if (Coat.x>{i/len(PALETTE):.9f}) tint'
        lines.append(f'{assign}=float3({red},{green},{blue});')
    code='\n'.join(lines)+"""
float f=dot(P,float3(31.3,25.9,17.7));
float micro=(1.-smoothstep(.62,2.4,fwidth(f)))*sin(f);
float value=.993+.013*saturate(P.z*.016+.5)+.011*micro;
return float4(tint*value,clamp(Coat.y+.025*micro,.1,.93));"""
    color=g.custom(m,'rolled-steel-finish',code,dict(Coat=(swatch,''),P=(point,'')),4)
    for prop,suffix,width in [('BASE_COLOR','rgb',3),('ROUGHNESS','a',1)]:
        g.out(g.custom(m,'case-'+prop.lower(),'return Surface.'+suffix+';',dict(Surface=(color,'')),width),prop)
    threshold=(len(PALETTE)-2)/len(PALETTE)
    g.out(g.custom(m,'exposed-hardware',f'return .94*step({threshold:.9f},Coat.x);',
                   dict(Coat=(swatch,'')),1),'METALLIC')
    require(not list(u.MaterialEditingLibrary.recompile_material(m)),'Outdoor unit shader error')
    u.EditorAssetLibrary.set_metadata_tag(m,'BreziGeneratedBy','scripts/unreal/dom_climate.py')
    require(u.EditorAssetLibrary.save_loaded_asset(m,False),'Cannot save outdoor finish')
    return m


def placement(mesh):
    lower,upper=shell.bounds(mesh.vertices)
    low=shell.add(ORIGINS[0],lower)
    high=shell.add(ORIGINS[1],upper)
    # Nearest EAST-04 drip end Y -96.85, technical door opening Y 90..180.
    # The inward pedestrian leaf sweeps towards X 1456, leaving clearance.
    require(low[0]>=1284. and high[0]<=1344. and low[1]>-96.7 and high[1]<0.
            and low[2]>0. and upper[2]-lower[2]<ORIGINS[1][2]-ORIGINS[0][2],
            'Outdoor equipment intersects the door, sill or second tier')
    return dict(centerCm=shell.mul(shell.add(low,high),.5),sizeCm=shell.sub(high,low),
                worldBoundsCm=[low,high])


def spawn(u,actors,mesh,location,label):
    actor=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(*location),u.Rotator())
    actor.set_actor_label('Dom 2 / '+label)
    actor.set_folder_path('Brezi/Dom2/Weather')
    actor.set_editor_property('tags',['BreziVisualUpgrade20261008',TAG])
    c=actor.get_component_by_class(u.StaticMeshComponent)
    c.set_mobility(u.ComponentMobility.STATIC)
    c.set_editor_property('can_ever_affect_navigation',False)
    c.set_editor_property('generate_overlap_events',False)
    require(c.set_static_mesh(mesh),'Cannot bind condenser geometry')
    c.set_collision_profile_name('NoCollision')
    c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    c.set_affect_distance_field_lighting(False)
    return actor,c


def collision(u,actors,box,label='Outdoor condensers / walking clearance'):
    from dom_exterior import CUBE, _invisible
    cube=u.EditorAssetLibrary.load_asset(CUBE)
    actor,c=spawn(u,actors,cube,box['centerCm'],label)
    _invisible(actor,c)
    actor.set_actor_scale3d(u.Vector(*(v/100. for v in box['sizeCm'])))
    c.set_collision_profile_name('Custom')
    require(not c.get_editor_property('use_default_collision'),'Collider inherited engine default')
    c.set_collision_enabled(u.CollisionEnabled.QUERY_ONLY)
    c.set_collision_object_type(u.CollisionChannel.ECC_WORLD_STATIC)
    c.set_collision_response_to_all_channels(u.CollisionResponseType.ECR_IGNORE)
    c.set_collision_response_to_channel(u.CollisionChannel.ECC_PAWN,u.CollisionResponseType.ECR_BLOCK)
    c.set_editor_property('can_character_step_up_on',u.CanBeCharacterBase.ECB_NO)
    return dict(actor=actor.get_path_name(),pawn='block',mode='query-only',mobility='static',**box)


def run(u,namespace):
    actors=u.get_editor_subsystem(u.EditorActorSubsystem)
    directory=Path(u.Paths.convert_relative_path_to_full(u.Paths.project_saved_dir())).resolve()/'Dom2'
    directory.mkdir(exist_ok=True,parents=True)
    file=directory/'Condenser.glb'
    surface,ranges=build()
    box=placement(surface)
    writer,digest=geo.export(file,dict(Condenser=surface))
    mesh=writer.import_geometry(u,str(file),namespace+'/Weather/Cooling')['Condenser']
    bounds=mesh.get_bounding_box()
    for actual,expected in zip((bounds.min,bounds.max),shell.bounds(surface.vertices)):
        require(all(abs(getattr(actual,axis)-v)<.035 for axis,v in zip('xyz',expected)),
                'Condenser native dimensions differ')
    require(mesh.get_num_triangles(0)==len(surface.indices)//3,'Condenser topology changed on import')
    finish=paint(u,namespace)
    mesh.set_material(0,finish)
    mesh.set_editor_property('has_navigation_data',False)
    require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save condenser')
    added=[]
    for idx,origin in enumerate(ORIGINS,1):
        actor,c=spawn(u,actors,mesh,origin,'Vonkajšia klimatizačná jednotka '+str(idx))
        require(c.get_material(0)==finish,'Outdoor finish lost')
        added.append(actor.get_path_name())
    proxy=collision(u,actors,box)
    return dict(changedActors=[],addedActors=[*added,proxy['actor']],units=added,
                originsCm=ORIGINS,yawDegrees=0.,geometrySha256=digest,swatches=ranges,
                mesh=mesh.get_path_name(),material=finish.get_path_name(),
                trianglesPerUnit=len(surface.indices)//3,collision=proxy,camera=CAMERA)
