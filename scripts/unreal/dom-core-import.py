"""Install the selected straight +150 mm service core on the pinned R4 donor."""
from copy import deepcopy
from datetime import datetime, timezone
from importlib import util
import json
from math import dist
import os
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_boiler', HERE / 'dom-boiler-import.py')
boiler = util.module_from_spec(spec)
spec.loader.exec_module(boiler)
import dom_core as core
import dom_core_service as service
visual = boiler.visual
hardware = boiler.hardware
require = visual.require
NAMESPACE = visual.NAMESPACE + '/Dom2/Core'


def measure(u, actors):
    boxes = {}
    for actor in actors.get_all_level_actors():
        component = actor.get_component_by_class(u.StaticMeshComponent)
        if not component:
            continue
        origin, extent, _ = u.SystemLibrary.get_component_bounds(component)
        box = {side: [round(getattr(origin, k) + sign*getattr(extent, k), 5) for k in 'xyz']
               for side, sign in (('min', -1), ('max', 1))}
        if all(a <= b for a,b in zip(box['min'], [1390, 340, 365])) and all(
                a >= b for a,b in zip(box['max'], [675, -125, -10])):
            boxes[actor.get_path_name()] = dict(label=actor.get_actor_label(), **box)
    return boxes


def main():
    import unreal as u
    out = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = out / 'Project/BreziTwin'
    content = project / 'Content'
    clone = json.loads((out / 'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project
            and clone['project'] == str(project) and Path(clone['sourceProject']) != project
            and clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000,
            'Expected an isolated C/B/B project')
    baseline = clone['sourceHashes']['Content']
    prefix = NAMESPACE.removeprefix('/Game/') + '/'
    require(visual.inventory(content) == baseline and not (out / 'visual-package.json').exists()
            and not any(p.startswith(prefix) for p in baseline), 'Expected original donor content')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) > 6000, 'Incomplete scene')
    visual.audit(u, actors, out, original)
    boxes = measure(u, actors)
    visual.save(out / 'core-before.json', boxes)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    install(u, out, content, baseline, prefix, actors, levels, original, boxes)


def relocate(u, actors, expected):
    transforms = {}
    fixtures = {}
    transform = visual.module('performance-optimize.py').transform
    for actor in actors.get_all_level_actors():
        path = actor.get_path_name()
        label = actor.get_actor_label()
        if path not in expected:
            continue
        row = expected[path]
        if label.startswith('Heating B | ') and label.split(' | ')[1] in boiler.KEYS:
            fixtures[label.split(' | ')[1]] = actor
        if 'BoilerPart=Connector' in row['tags']:
            fixtures['Connector'] = actor
        pose = core.pose_for(label, row['tags'])
        if label.startswith(core.AC) or label == core.AC_BOX:
            delta,_,scale = row['transform']
            translation = (delta[0],delta[1]+core.AC_DY,delta[2])
            angle = 0.
        elif pose:
            dx,dy,angle,sx = pose
            translation, scale = (dx,dy,0.), (sx,1.,1.)
        else:
            continue
        part, = row['components']
        require(part['transform']==row['transform'], 'Non-root geometry '+label)
        actor.modify()
        ok = actor.set_actor_location_and_rotation(u.Vector(*translation),u.Rotator(yaw=angle),False,True)
        actor.set_actor_scale3d(u.Vector(*scale))
        actual = transform(actor.get_actor_transform())
        require(ok and dist(actual[0],translation)<.001 and dist(actual[2],scale)<.00001
                and abs(actor.get_actor_rotation().yaw-angle)<.001, 'Unexpected transform '+label)
        row['transform'] = part['transform'] = actual
        transforms[path] = actual
        role = core.role_for(label)
        if role:
            tags = [t for t in row['tags'] if t != core.TAG+'Unit']
            if role == 'Old':
                actor.set_editor_property('tags',tags)
                boiler.tag_layout(u,actor,'Old',row)
            else:
                row['tags'] = sorted([*tags,core.TAG+role])
                actor.set_editor_property('tags',row['tags'])
    require(len(transforms)==190 and set(fixtures)=={*boiler.KEYS,'Connector'}, 'Incomplete service core')
    return transforms, fixtures


def hardware_parts(records):
    atlas = visual.module('interior-textiles-utility-instruments.py').uv_rect
    parts = {k:hardware.geometry.Part(k) for k in (*boiler.KEYS,'Brass')}
    hardware.boiler(parts,records,atlas)
    start, end = hardware.feed_path(0.),hardware.feed_path(1.)
    hardware.hopper_and_drive(parts,records,
        lambda t: hardware.plus(start,hardware.scale(hardware.minus(end,start),t)))
    first = {k:len(p.row['verticesCm']) for k,p in parts.items()}
    hardware.tank(parts,records,atlas)
    del parts['Brass']  # the existing brass actor moves with the four ports
    dx,dy,_,_ = core.PORT_ROTATION
    def rotate(x,y,z):
        return (dx+.75**.5*x+.5*y, dy-.5*x+.75**.5*y, z)
    for k,p in parts.items():
        vertices = p.row['verticesCm']
        p.row['verticesCm'] = [(core.BODY[0]+y,core.BODY[1]-x,z) for x,y,z in vertices[:first[k]]]
        p.row['verticesCm'].extend(rotate(*v) for v in vertices[first[k]:])
    parts['Connector'] = hardware.geometry.Part('Connector')
    boiler.flue.connector(hardware,parts['Connector'],core.AXIS)
    parts.update(service.build(hardware))
    return parts


def install_meshes(u,actors,out,fixtures,expected):
    records = hardware.service.source_records(json.loads((out/'geometry/scene.json').read_bytes()))
    glb, meta = hardware.export_hardware(out,hardware_parts(records))
    meshes = hardware.geometry.import_geometry(u,NAMESPACE,glb,meta)
    components = {k:a.get_component_by_class(u.StaticMeshComponent) for k,a in fixtures.items()}
    materials = {k:c.get_material(0) for k,c in components.items()}
    for key,finish in service.FINISHES.items():
        materials[key] = hardware.service.authored_material(u,NAMESPACE,'M_Core'+key,*finish)
    lods = hardware.finish_meshes(u,meshes,materials,meta)
    for k,v in meta.items():
        v.update(mesh=meshes[k].get_path_name(),lods=lods[k])
    for key,component in components.items():
        path = fixtures[key].get_path_name()
        old = component.get_editor_property('static_mesh')
        require(old.get_num_triangles(0)==meta[key]['triangles'], 'Lost hardware: '+key)
        component.modify()
        require(component.set_static_mesh(meshes[key]), 'Cannot replace hardware: '+key)
        row, = expected[path]['components']
        row['mesh'] = meshes[key].get_path_name()
    details = []
    for key in service.FINISHES:
        actor = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator())
        actor.set_actor_label('Dom / Technická miestnosť / Vybavenie / '+key)
        actor.set_folder_path('Brezi/Interior/Technical/Service')
        actor.set_editor_property('tags',['BreziVisualUpgrade20261008',core.TAG+'Service'])
        c = actor.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        c.set_editor_property('cast_hidden_shadow',False)
        c.set_affect_indirect_lighting_while_hidden(False)
        require(c.set_static_mesh(meshes[key]),'Cannot bind '+key)
        c.set_material(0,materials[key])
        details.append(actor.get_path_name())
    return meta, details


def blockers(u,actors):
    from dom_exterior import CUBE, _invisible
    cube = u.EditorAssetLibrary.load_asset(CUBE)
    paths = {}
    for key,(a,b) in service.BOXES.items():
        mid = [(low+high)*.5 for low,high in zip(a,b)]
        actor = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(*mid),u.Rotator())
        actor.set_actor_label('Dom / Technická miestnosť / Priechod / '+key)
        actor.set_folder_path('Brezi/Interior/Technical/Service')
        actor.set_editor_property('tags',['BreziVisualUpgrade20261008',core.TAG+'ServiceBox'])
        c = actor.get_component_by_class(u.StaticMeshComponent)
        require(c.set_static_mesh(cube),'Cannot create clearance for '+key)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        _invisible(actor,c)
        actor.set_actor_scale3d(u.Vector(*[(high-low)/100. for low,high in zip(a,b)]))
        c.set_collision_profile_name('Custom')
        c.set_collision_enabled(u.CollisionEnabled.QUERY_AND_PHYSICS)
        c.set_collision_object_type(u.CollisionChannel.ECC_WORLD_STATIC)
        c.set_collision_response_to_all_channels(u.CollisionResponseType.ECR_IGNORE)
        c.set_collision_response_to_channel(u.CollisionChannel.ECC_PAWN,u.CollisionResponseType.ECR_BLOCK)
        c.set_editor_property('can_character_step_up_on',u.CanBeCharacterBase.ECB_NO)
        paths[actor.get_path_name()] = dict(name=key,min=a,max=b)
    return paths


def verify_scene(out, expected, actual, additions, proxy_boxes):
    # Every old component, including hidden render passes, must match its declared changes.
    differences = {p:dict(expected=r,actual=actual.get(p)) for p,r in expected.items() if actual.get(p)!=r}
    if differences:
        visual.save(out/'core-mismatch.json',differences)
        raise ValueError('Unexpected witness differences '+str(len(differences))+' '+next(iter(differences)))
    visual.verify_witness(expected,{p:r for p,r in actual.items() if p not in proxy_boxes},
                          [dict(addedActors=additions)])
    for path in proxy_boxes:
        row = actual[path]
        c, = row['components']
        require(core.TAG+'ServiceBox' in row['tags'] and row['hidden'] and not c['visible']
                and not c['navigation'] and 'QUERY_AND_PHYSICS' in c['collision']
                and c['mesh']=='/Engine/BasicShapes/Cube.Cube', 'Incorrect service blocker '+path)


def check_bounds(boxes, contract, proxy_boxes):
    checked = {}
    for path,b in boxes.items():
        key = b['label'].split(' · ')[0]
        if path in proxy_boxes:
            target = proxy_boxes[path]
        elif key in contract:
            target = contract[key]
        else:
            continue
        require(all(dist(b[s],target[s])<.02 for s in ('min','max')), 'Displaced collider '+key+' '+str(b))
        checked[key] = b
    require(len(checked)==len(contract)+3, 'Incomplete service collision measurement')
    return checked


def install(u, out, content, baseline, prefix, actors, levels, original, boxes):
    import dom_fittings
    cameras = 'dom-core-views.json'
    files = {Path(__file__).name,'dom-boiler-import.py','dom_boiler_flue.py','dom_boiler_walking.py',
             'dom_core.py','dom_core_service.py','dom_exterior.py','dom_fittings.py',cameras,
             'visual-upgrade-import.py','performance-optimize.py','interior-textiles-utility.py',
             *hardware.PIPELINE_FILES}
    pins = {f:visual.sha(HERE/f) for f in files}
    product_hash = visual.sha(core.EQUIPMENT)
    previous = dom_fittings.verify(u)
    expected = deepcopy(original)
    moved, fixtures = relocate(u,actors,expected)
    require(set(moved)<=set(boxes), 'Source actors outside the service core')
    geometry, details = install_meshes(u,actors,out,fixtures,expected)
    del fixtures
    proxies = blockers(u,actors)
    fittings = json.loads((content/core.FITTINGS).read_bytes())
    core.move_fittings(fittings)
    visual.save(content/core.FITTINGS,fittings)
    bindings = dom_fittings.verify(u)
    require({**previous,'dataSha256':bindings['dataSha256']}==bindings, 'Fitting inventory changed')
    viewpoints = json.loads((content/core.VIEWS).read_bytes())
    for item in json.loads((HERE/cameras).read_bytes()):
        old = [v for v in viewpoints['views'] if v['id']==item['id']]
        if old:
            old[0].update(item)
        else:
            require(item['id'].startswith('core-') and not item['walking'], 'Unexpected camera '+item['id'])
            viewpoints['views'].append(item)
    visual.save(content/core.VIEWS,viewpoints)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE,only_if_is_dirty=True,recursive=True),
            'Could not save core assets')
    before = visual.witness(u,actors)
    verify_scene(out,expected,before,details,proxies)
    require(levels.save_current_level(), 'Could not save the selected layout')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
            'Could not reopen the saved level')
    after = visual.witness(u,actors)
    verify_scene(out,expected,after,details,proxies)
    require(after==before and dom_fittings.verify(u)==bindings, 'Saved layout changed during reload')
    layouts = core.verify_roles(after,len(details))
    visual.save(out/'dom2-reloaded-witness.json',after)
    measured = measure(u,actors)
    visual.save(out/'core-after.json',measured)
    bounds = core.update(out,content,visual.save)
    checked = check_bounds(measured,bounds,proxies)
    final = visual.inventory(content)
    changed = [visual.MAP_FILE,core.HIDDEN,core.FILE,core.FITTINGS,core.VIEWS]
    require(all(final.get(p)==h for p,h in baseline.items() if p not in changed),
            'Unexpected changes to existing assets')
    assets = sorted(final.keys()-baseline.keys())
    require(assets and all(p.startswith(prefix) for p in assets), 'Unexpected new assets')
    require(all(visual.sha(HERE/f)==h for f,h in pins.items()) and product_hash==visual.sha(core.EQUIPMENT),
            'Service design changed during execution')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed+assets,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),
        verifiedReloadedActors=len(after),addedActors=[*details,*proxies],removedActors={},technicalLayouts=layouts,
        changedActors=sorted(p for p in expected if original[p]!=after[p]),bindings=bindings,
        productSha256=product_hash,nativeBoundsCm=checked,serviceProxies=proxies,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json','dom2-reloaded-witness.json',
                   'core-before.json','core-after.json')},
        passes=[dict(kind='service-core',movedActors=moved,geometry=geometry)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


if __name__ == '__main__':
    main()
