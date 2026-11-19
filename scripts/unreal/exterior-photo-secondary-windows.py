"""Add recessed-room glazing faces to the nearby secondary village houses.

The old village generator batches glass, drainpipes and metalwork into the same
mesh slot. Individual glazing inserts let the metalwork retain its finish. The
opaque plate, frame, mullion and sill stay in their original positions.
"""
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parents[2]
BUILDINGS = ROOT / 'output/unreal/exterior-buildings-20260926-r2/building-plan.json'
HEROES = {'BU.572063', 'BU.3800911', 'BU.3852341'}
CAMERA = (5900., 24700.)
TAG = 'BreziExteriorPhotoSecondaryGlazing'
GLASS = '/Game/Brezi/NeighborFinish20261001R18/Materials/M_neighbor_interior_shadow'
# Ray intersection inside a shallow, window-sized box. UV follows the original
# opening. The return wall and curtain move against the near jamb as the camera
# translates. The coating uses regular Unreal dielectric reflections.
ROOM = """
float3 n=normalize(N);
float2 tangent=float2(-n.y,n.x);
float incidence=max(abs(dot(EyeDirection,n)),.21);
float2 dir=float2(dot(EyeDirection.xy,tangent),EyeDirection.z)/incidence;
float2 uv=float2(UV.x,1.-UV.y);
float2 back=uv-dir*.34;
float2 clamped=saturate(back);
float3 backWall=lerp(float3(.042,.046,.044),float3(.13,.104,.075),Variant);
float3 color=backWall*(.58+.42*clamped.y);
float side=max(abs(back.x-.5),abs(back.y-.5));
color*=1.-.36*smoothstep(.49,.51,side);
if(back.y>1.) color=backWall*.96;
if(back.y<0.) color=float3(.042,.032,.025);
float reveal=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
color*=lerp(.48,1.,smoothstep(.0,.07,reveal));
float2 curtainUV=uv-dir*.09;
float sill=smoothstep(.04,.11,curtainUV.y);
float drape=(1.-smoothstep(.12,.23,curtainUV.x))*step(.27,Variant);
drape+=smoothstep(.71,.89,curtainUV.x)*step(.49,Variant);
float fold=.5+.5*cos(curtainUV.x*67.+.3*sin(curtainUV.y*7.));
float aa=1.-smoothstep(.07,.22,fwidth(curtainUV.x));
float3 cloth=lerp(float3(.23,.218,.192),float3(.115,.119,.116),Variant)*(.72+.28*lerp(.5,fold,aa));
color=lerp(color,cloth,saturate(drape*sill));
float shadeHeight=lerp(.18,.64,frac(Variant*13.));
float shade=step(.82,Variant)*smoothstep(1.-shadeHeight-.006,1.-shadeHeight+.006,curtainUV.y);
float slat=.5+.5*cos(curtainUV.y*180.);
color=lerp(color,float3(.20,.204,.194)*(.78+.22*lerp(.5,slat,1.-smoothstep(.025,.075,fwidth(curtainUV.y)))),shade);
return color;
"""


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def original_bays(buildings):
    """Replay only the documented bay sizing/draws of exterior-neighborhood.py."""
    bays = []
    for building in buildings:
        identity = building['id']
        if identity in HEROES or building['sourceDistanceMetres'] > 600:
            continue
        rng = random.Random(int(hashlib.sha256(identity.encode()).hexdigest()[:14], 16))
        floor = building['eaveElevationCm'] - building['estimatedWallHeightCm']
        bottom, top = floor + 90, min(floor + 225, building['eaveElevationCm'] - 42)
        for rings in building['polygonsCm']:
            ring = list(rings[0])
            if ring[0] == ring[-1]:
                ring.pop()
            if sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(ring, ring[1:]+ring[:1])) < 0:
                ring.reverse()
            for a, b in zip(ring, ring[1:] + ring[:1]):
                length = math.dist(a,b)
                if length < 240:
                    continue
                tx, ty = (b[0]-a[0])/length, (b[1]-a[1])/length
                quantity = max(1, math.floor((length-70)/260))
                spacing = (length-120)/quantity
                for i in range(quantity):
                    center = 60 + spacing*(i+.5)
                    width = min(rng.uniform(102,133), spacing-55)
                    rng.random()  # The source chooses the frame material here.
                    x, y = a[0]+tx*center, a[1]+ty*center
                    if math.dist(CAMERA, (x,y)) > 10000:
                        continue
                    bays.append((identity, x, y, tx, ty, width, bottom, top))
    return bays


def apply(u, actors, output, namespace):
    assets = u.EditorAssetLibrary
    require(not any(a.actor_has_tag(TAG) for a in actors.get_all_level_actors()), 'Secondary glazing already present.')
    plan = original_bays(json.loads(BUILDINGS.read_text())['buildings'])
    require(plan, 'No secondary houses in the neighborhood camera range.')
    path = namespace + '/Neighborhood/M_SecondaryGlazing'
    require(not assets.does_asset_exist(path), 'Existing secondary glazing graph.')
    mat = assets.duplicate_asset(GLASS,path)
    require(mat, 'Missing original room backing material.')
    spec = importlib.util.spec_from_file_location('secondary_glazing_writer', Path(__file__).with_name('visual-upgrade-exterior.py'))
    w = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(w)
    writer = w.Writer(u,namespace)
    inputs = {}
    for pin,cls in [('UV',u.MaterialExpressionTextureCoordinate),('N',u.MaterialExpressionVertexNormalWS),
                    ('EyeDirection',u.MaterialExpressionCameraVectorWS),('Variant',u.MaterialExpressionPerInstanceRandom)]:
        inputs[pin] = (writer.node(mat,'window-'+pin,cls),'')
    writer.out(writer.custom(mat,'room-behind-glass',ROOM,inputs,3),'BASE_COLOR')
    writer.out(writer.scalar(mat,'glass-roughness',.145),'ROUGHNESS')
    writer.out(writer.scalar(mat,'glass-specular',.70),'SPECULAR')
    usage = next(getattr(u.MaterialUsage, n) for n in dir(u.MaterialUsage)
                 if n.replace('_', '').upper() == 'MATUSAGEINSTANCEDSTATICMESHES')
    u.MaterialEditingLibrary.set_base_material_usage(mat, usage, True)
    require(u.MaterialEditingLibrary.has_material_usage(mat, usage), 'Missing instanced glass shader')
    require(not u.MaterialEditingLibrary.recompile_material(mat), 'Secondary glass shader failed.')
    require(assets.save_loaded_asset(mat,False), 'Cannot save secondary glazing.')
    patch = u.load_class(None,'/Script/BreziTwin.BreziVegetationPatch')
    actor = actors.spawn_actor_from_class(patch,u.Vector(),u.Rotator())
    actor.set_actor_label('Neighborhood | secondary window glazing')
    actor.set_editor_property('tags',['BreziGenerated','BreziVisualUpgrade20261008',TAG])
    c = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
    c.set_mobility(u.ComponentMobility.STATIC)
    c.set_collision_profile_name('NoCollision')
    c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    for pname in ('can_ever_affect_navigation','generate_overlap_events','affect_distance_field_lighting','cast_shadow'):
        c.set_editor_property(pname,False)
    c.set_component_tick_enabled(False)
    require(c.set_static_mesh(assets.load_asset('/Engine/BasicShapes/Cube')), 'Cannot bind secondary glazing carrier.')
    c.set_material(0,mat)
    c.set_cull_distances(14500,19000)
    instances=[]
    for _, x,y,tx,ty,width,bottom,top in plan:
        t=u.Transform()
        # Original glass face is 5 cm in front of the wall; frames are 7 cm
        # out. This thin face sits between them and underlaps each frame edge.
        t.set_editor_property('translation',u.Vector(x+6.0*ty,y-6.0*tx,(bottom+top)/2))
        t.set_editor_property('rotation',u.Rotator(yaw=math.degrees(math.atan2(ty,tx))).quaternion())
        t.set_editor_property('scale3d',u.Vector((width-1.)/100,.002,(top-bottom-1.)/100))
        instances.append(t)
    require(len(c.add_instances(instances,True,False,False)) == len(plan), 'Secondary window count differs.')
    actor.synchronize_instance_bounds()
    return {'addedActors':[actor.get_path_name()],'windowPanes':len(plan),
            'buildings':len({row[0] for row in plan}),'material':mat.get_path_name()}


def verify(u, actors, report):
    found=[a for a in actors.get_all_level_actors() if a.actor_has_tag(TAG)]
    require(len(found)==1 and found[0].get_path_name()==report['addedActors'][0], 'Secondary glazing is missing.')
    c=found[0].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
    require(c.get_instance_count()==report['windowPanes'] and c.get_material(0).get_path_name()==report['material'],
            'Saved secondary windows differ.')
    return {'verifiedPanes':report['windowPanes'],'buildings':report['buildings']}
