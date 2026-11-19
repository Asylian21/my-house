"""Retire the two single-instance private-garden trees from the C/B/B scene.

The orchard and specimen share geometry assets with the wider landscape. All
their native render sections, LODs, shadows and collision state belong to two
dedicated patch actors. Retire those owners and compare the retained plant
instances, including other placements of the same meshes, before and after.
"""
import hashlib
import math
import struct


PLANTING_TAG = 'BreziExteriorPhotoGarden'
LEVEL = '/Game/Brezi/Maps/Brezi.Brezi:PersistentLevel.'
TREES = {
    'Photo garden | specimen': {
        'actor': LEVEL + 'BreziVegetationPatch_2329',
        'mesh': '/Game/Brezi/OriginalTree20261002R24/Geometry/source-import-untransformed/StaticMeshes/BezierCurve_002',
        'rootXY': (-645., -1025.), 'height': 408., 'yaw': 169.,
        'materials': ('M_ph_original_tree_small_02_branches_r24','M_burkea_leaf_transmission_r44',
                      'M_ph_original_tree_small_02_trunk_r24'),
    },
    'Photo garden | orchard': {
        'actor': LEVEL + 'BreziVegetationPatch_2330',
        'mesh': '/Game/Brezi/Exterior20260926/Geometry/Plants_39/canopy_fullness_orchard_r1_c/StaticMeshes/canopy_fullness_orchard_r1_c_LOD0',
        'rootXY': (-1255.,210.), 'height': 354., 'yaw': 28.,
        'materials': ('M_ph_tree_small_02_branches','M_canopy_transmission_green_r1'),
    },
}
REMOVED = {row['actor'] for row in TREES.values()}
SHARED_MESHES = {row['mesh'] for row in TREES.values()}


def require(condition,message):
    if not condition:
        raise RuntimeError(message)


def pose(component,index):
    value=component.get_instance_transform(index,True)
    if isinstance(value,tuple):
        valid,value=value
        require(valid,'Cannot measure existing vegetation instance')
    return value


def upstream_witness(u, actors):
    """Hash ordered world transforms of low garden plants and all shared tree patches."""
    result={}
    for actor in actors.get_all_level_actors():
        path=actor.get_path_name()
        if path in REMOVED:
            continue
        for c in actor.get_components_by_class(u.InstancedStaticMeshComponent):
            mesh=c.get_editor_property('static_mesh')
            if not mesh:
                continue
            asset=mesh.get_path_name().split('.',1)[0]
            if not actor.actor_has_tag(PLANTING_TAG) and asset not in SHARED_MESHES:
                continue
            count=c.get_instance_count()
            h=hashlib.sha256()
            for i in range(count):
                t=pose(c,i)
                p,q,s=t.translation,t.rotation,t.scale3d
                h.update(struct.pack('<10f',p.x,p.y,p.z,q.x,q.y,q.z,q.w,s.x,s.y,s.z))
            result[c.get_path_name()]={'mesh':asset,'label':actor.get_actor_label(),'count':count,
                                       'orderedWorldTransformsSha256':h.hexdigest()}
    return result


def measure(u,actor,spec):
    label=actor.get_actor_label()
    require(actor.get_path_name()==spec['actor'] and actor.actor_has_tag(PLANTING_TAG)
            and actor.get_class().get_name()=='BreziVegetationPatch','Unexpected private tree owner '+label)
    primitives=actor.get_components_by_class(u.PrimitiveComponent)
    require(len(primitives)==1 and isinstance(primitives[0],u.HierarchicalInstancedStaticMeshComponent),
            'Unexpected private tree geometry owner '+label)
    c=primitives[0]
    mesh=c.get_editor_property('static_mesh')
    require(mesh and mesh.get_path_name().split('.',1)[0]==spec['mesh'] and c.get_instance_count()==1,
            'Unexpected private tree mesh or instance count '+label)
    materials=[c.get_material(i) for i in range(c.get_num_materials())]
    require(all(materials) and tuple(m.get_name() for m in materials)==spec['materials'],
            'Private tree bark, trunk or leaf binding differs '+label)
    require(c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and not c.get_editor_property('can_ever_affect_navigation'),
            'Unexpected private tree collision '+label)
    t=pose(c,0); p,q,s=t.translation,t.rotation,t.scale3d
    box=mesh.get_bounding_box()
    measured_height=(box.max.z-box.min.z)*s.z
    root=(p.x,p.y,p.z+box.min.z*s.z)
    yaw=math.degrees(2*math.atan2(q.z,q.w))%360.
    yaw_difference=(yaw-spec['yaw']+180.)%360.-180.
    require(math.dist(root[:2],spec['rootXY'])<.10 and abs(root[2]+6.8)<.16 and abs(yaw_difference)<.05
            and abs(measured_height-spec['height'])<.15,'Private tree position, rotation or dimensions differ '+label)
    return {'actor':actor.get_path_name(),'label':label,'mesh':mesh.get_path_name(),
            'materials':[m.get_path_name() for m in materials], 'renderedRootCm':list(root),'heightCm':measured_height,
            'yawDegrees':yaw,'meshLods':mesh.get_num_lods(),'primitiveOwners':1,'instances':1,
            'castShadow':bool(c.get_editor_property('cast_shadow')),'collision':'NoCollision','affectsNavigation':False}


def apply(u,actors,output,namespace):
    original={}
    for actor in actors.get_all_level_actors():
        label=actor.get_actor_label()
        if label in TREES:
            require(label not in original,'Duplicate private tree '+label)
            original[label]=actor
    require(set(original)==set(TREES),'The two private-garden trees are missing or ambiguous')
    removed=[measure(u,original[label],spec) for label,spec in TREES.items()]
    retained=upstream_witness(u,actors)
    require(any(s['mesh'] in SHARED_MESHES for s in retained.values())
            and any(s['label']=='Photo garden | fern' for s in retained.values()),
            'Could not witness off-parcel tree placements and private garden understory')
    for item in removed:
        require(actors.destroy_actor(original[item['label']]),'Could not remove tree '+item['label'])
    require(upstream_witness(u,actors)==retained,'Unexpected changes to retained plants during removal')
    return {'addedActors':[],'removedActors':[item['actor'] for item in removed],'renderChanges':[],'bindings':[],
            'trees':removed,'retainedVegetation':retained}


def verify(u,actors,report):
    require(set(report['removedActors'])==REMOVED and len(report['trees'])==2,'Tree removal report differs')
    for actor in actors.get_all_level_actors():
        require(actor.get_actor_label() not in TREES and actor.get_path_name() not in REMOVED,
                'A private garden tree remains in the saved level')
    retained=upstream_witness(u,actors)
    require(retained==report['retainedVegetation'],'Saved shared tree or low garden plant instances differ')
    return {'removedPrivateTreeActors':len(report['removedActors']),'verifiedRetainedComponents':len(retained),
            'verifiedRetainedInstances':sum(s['count'] for s in retained.values())}
