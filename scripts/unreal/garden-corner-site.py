"""Restore the pasture beneath the previous greenhouse and move its real walk-in excavation."""
from contextlib import contextmanager
from importlib import util
from pathlib import Path
import hashlib
import json
import sys


HERE = Path(__file__).resolve().parent
SOURCE_PARCEL = '/Game/Brezi/Geometry/brezi-twin/StaticMeshes/DOM_00001.DOM_00001'
PREVIOUS_SITE = '/Game/Brezi/VisualUpgrade/GardenHarvest/Site/'


def module(name):
    spec = util.spec_from_file_location(name.replace('-', '_'), HERE / (name + '.py'))
    value = util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def installed_site(output):
    clone = json.loads((Path(output)/'source-clone.json').read_text())
    def pinned(path, digest):
        raw=Path(path).read_bytes()
        require(hashlib.sha256(raw).hexdigest()==digest,'Installed garden receipt changed')
        return json.loads(raw)
    receipt = pinned(clone['packageReceiptPath'],clone['packageReceiptSha256'])
    old = pinned(receipt['importReportPath'],receipt['importReportSha256'])
    require(old['status']=='visual-upgrade-import-validated' and old['sourceMapSha256']==receipt['sourceMapSha256']
            and old['sourceMapSha256']==clone['sourceHashes']['Content']['Brezi/Maps/Brezi.umap'], 'Wrong installed site')
    return old['passes'][0]


@contextmanager
def at_layout(layout):
    # The maintained native walk validation imports this shared layout by name.
    # Keep its predecessor module usable by other authoring stages in this process.
    previous=sys.modules.get('greenhouse_layout')
    sys.modules['greenhouse_layout']=layout
    try:
        yield
    finally:
        if previous is None:
            del sys.modules['greenhouse_layout']
        else:
            sys.modules['greenhouse_layout']=previous


def restore_ground(u, actors, old, site):
    live={a.get_path_name():a for a in actors.get_all_level_actors()}
    restores=old['renderChanges']
    require(len(restores)==1 and restores[0]['before']=={'mesh':SOURCE_PARCEL}
            and restores[0]['after']['mesh'].startswith(PREVIOUS_SITE+'SM_DOM_00001_Excavated.'),'Unrecognized original excavation')
    change=restores[0];actor=live[change['actor']];c=actor.get_component_by_class(u.StaticMeshComponent)
    require(c.get_path_name()==change['component'] and c.get_editor_property('static_mesh').get_path_name()==change['after']['mesh'],
            'Original parcel actor differs from installed map')
    actor.modify();c.modify()
    original=u.EditorAssetLibrary.load_asset(SOURCE_PARCEL)
    require(original and c.set_static_mesh(original),'Cannot restore original uncut parcel')
    for b in old['bindings']:
        a=live[b['actor']];component=a.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(component.get_path_name()==b['component'] and b['slot']==0
                and component.get_material(0).get_path_name()==b['after'] and b['after'].startswith(PREVIOUS_SITE)
                and b['before'].split('.')[0]==site.SOURCE_TURF and b['instances']==component.get_instance_count(),
                'Installed turf override no longer matches receipt')
        original_material=u.EditorAssetLibrary.load_asset(b['before']);require(original_material,'Cannot restore original turf')
        a.modify();component.modify();component.set_material(0,original_material)
    return change


def net_turf(old,new):
    before={b['component']:b for b in old};after={b['component']:b for b in new};result=[]
    for path in sorted(before.keys()|after.keys()):
        old_b=before.get(path);new_b=after.get(path);b=old_b or new_b
        if old_b and new_b:
            require(old_b['before']==new_b['before'] and old_b['actor']==new_b['actor'], 'Parcel turf cluster changed identity')
        result.append(dict(actor=b['actor'],component=path,slot=0,before=old_b['after'] if old_b else new_b['before'],
                           after=new_b['after'] if new_b else old_b['before']))
    return result


def v3(v):
    return [float(getattr(v,k))for k in 'xyz']


def transform(t):
    return [v3(t.translation),[float(getattr(t.rotation,k))for k in 'xyzw'],v3(t.scale3d)]


def move_colliders(u,actors,old,site,layout,prior):
    live={a.get_path_name():a for a in actors.get_all_level_actors()};moved={}
    for group,boxes in [('walls',site.WALLS),('fixtures',site.FIXTURES),('supports',site.SUPPORTS)]:
        require(set(old[group])==set(boxes),'Installed physical components differ from authored fixtures')
        for name,path in old[group].items():
            a=live[path];c=a.get_component_by_class(u.StaticMeshComponent);b=boxes[name];z=(b.bottom+b.top)*.5
            old_transform=transform(a.get_actor_transform());old_center=prior.world_point(b.x,b.y,z)
            require(max(abs(x-y)for x,y in zip(old_transform[0],old_center))<.02
                    and abs((a.get_actor_rotation().yaw-prior.YAW_DEG-b.yaw+180.)%360.-180.)<.002
                    and transform(c.get_world_transform())==old_transform,'Original physical greenhouse placement differs on '+name)
            a.modify();c.modify()
            pos=layout.world_point(b.x,b.y,z);angle=layout.YAW_DEG+b.yaw
            a.set_actor_location_and_rotation(u.Vector(*pos),u.Rotator(roll=0.,pitch=0.,yaw=angle),False,True)
            new_transform=transform(a.get_actor_transform())
            require(max(abs(x-y)for x,y in zip(new_transform[0],pos))<.02 and old_transform[2]==new_transform[2]
                    and abs((a.get_actor_rotation().yaw-angle+180.)%360.-180.)<.002
                    and transform(c.get_world_transform())==new_transform,'Greenhouse collision shape failed to relocate: '+name)
            moved[path]=dict(before=old_transform,after=new_transform)
    require(len(moved)==14 and set(moved)==set(old['collisionActors']), 'Incomplete greenhouse collision relocation')
    return moved


def apply(u,actors,output,namespace,donor_site=None):
    layout=module('garden-corner-layout');prior=module('garden-greenhouse-layout');site=module('garden-greenhouse-site')
    terrain=module('garden-greenhouse-terrain');old=donor_site or installed_site(output)
    old_excavation=restore_ground(u,actors,old,site)
    changed,ground=terrain.bindings(u,actors,namespace,layout)
    require(len(changed)==1 and changed[0]['actor']==old_excavation['actor'] and changed[0]['before']=={'mesh':SOURCE_PARCEL},
            'New greenhouse must excavate only the parcel')
    net_mesh=[dict(changed[0],before=old_excavation['after'])]
    new_turf=site.turf_bindings(u,actors,namespace,layout)
    moved=move_colliders(u,actors,old,site,layout,prior)
    return {**{k:old[k] for k in ('walls','fixtures','supports','supportActors','collisionActors','clearDoorWidthCm',
                                   'padLocalBoundsCm','approachLocalBoundsCm')}, 'addedActors':[], 'movedActors':moved,
            'bindings':net_turf(old['bindings'],new_turf),'renderChanges':net_mesh,'terrain':ground,'turfBindings':new_turf,
            'oldCenterCm':prior.CENTER_CM,'oldYaw':prior.YAW_DEG,'newCenterCm':layout.CENTER_CM,'newYaw':layout.YAW_DEG}


def verify(u,actors,report):
    layout=module('garden-corner-layout');prior=module('garden-greenhouse-layout');site=module('garden-greenhouse-site')
    terrain=module('garden-greenhouse-terrain')
    with at_layout(layout):
        result=site.verify(u,actors,dict(report,bindings=report['turfBindings']))
    live={a.get_path_name():a for a in actors.get_all_level_actors()}
    source=u.EditorAssetLibrary.load_asset(SOURCE_PARCEL);row=report['renderChanges'][0];a=live[row['actor']]
    c=a.get_component_by_class(u.StaticMeshComponent);mesh=c.get_editor_property('static_mesh');native_transform=c.get_world_transform()
    require(mesh.get_path_name()==row['after']['mesh'],'Relocated native parcel mesh not serialized')
    old_area=lambda m:sum(terrain.clip_triangle(pts)[1]for _,pts in terrain.triangles(u,terrain.read_mesh(u,m),native_transform,prior))
    native_old=old_area(source); restored=old_area(mesh)
    # The two excavations are separate. Every square centimetre of the old one
    # must once again be covered by the actual native parcel mesh.
    require(abs(native_old-54187.)<.02 and abs(restored-native_old)<2., f'Old excavation still missing area {native_old-restored}')
    for b in report['bindings']:
        cluster=live[b['actor']].get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        require(cluster.get_material(0).get_path_name()==b['after'], 'Saved turf material differs')
    raw=[];radius,hh=result['walkerRadiusCm'],result['walkerHalfHeightCm']
    for x,y in [(0.,-193.),(0.,-157.),(-62.,-84.),(62.,-84.),(0.,0.),(-62.,92.),(62.,92.)]:
        hit=site.capsule_trace(u,a,prior,(x,y,hh+45.),(x,y,hh-56.),radius,hh)
        require(hit and hit['hit_actor']==a and abs(hit['impact_point'].z-prior.GROUND_Z_CM)<.3
                and hit['impact_normal'].z>.98, 'Former greenhouse site has lost native ground or hidden barriers: '+str((x,y)))
        raw.append(dict(x=x,y=y,z=round(hit['impact_point'].z,3)))
    return dict(result,restoredNativeParcelAreaCm2=restored,sourceNativeParcelAreaCm2=native_old,
                previousFootprintGroundProbes=raw, movedColliderCount=len(report['movedActors']))
