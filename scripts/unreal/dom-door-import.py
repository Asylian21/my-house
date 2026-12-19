"""Move EAST-03 on the R6 donor. Keep the shutter only in the original equipment layout."""
from copy import deepcopy
from datetime import datetime, timezone
from importlib import util
import json
from math import dist
import os
from pathlib import Path
import shutil

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_core', HERE / 'dom-core-import.py')
base = util.module_from_spec(spec)
spec.loader.exec_module(base)
core, visual, walking = base.core, base.visual, base.boiler.walking
import dom_fittings
require = visual.require
DY = -core.SPEC['exteriorDoorShiftMm']/10
SHELF_ANCHOR = 10.8
SHELF_SCALE = (75+DY)/75


def original_only(u, actor, row, blocker):
    part, = row['components']
    c = actor.get_component_by_class(u.StaticMeshComponent)
    c.modify()
    if blocker:
        # A registered source proxy would keep blocking the main layout even while hidden.
        require(walking.CABINET in row['label'] and 'BreziHiddenCollision' in row['tags']
                and row['hidden'] and not part['visible'], 'Missing original shutter blocker')
        row['tags'] = ['BreziGenerated', core.TAG+'CabinetBox']
        actor.set_editor_property('tags', row['tags'])
        c.set_editor_property('component_tags', [])
        c.set_editor_property('can_ever_affect_navigation', False)
        c.set_editor_property('generate_overlap_events', False)
        c.set_collision_profile_name('Custom')
        c.set_collision_response_to_all_channels(u.CollisionResponseType.ECR_IGNORE)
        c.set_collision_response_to_channel(u.CollisionChannel.ECC_PAWN, u.CollisionResponseType.ECR_BLOCK)
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        part.update(tags=[], collisionProfile='Custom', navigation=False, collision=str(u.CollisionEnabled.NO_COLLISION))
    else:
        require(not row['hidden'] and 'NO_COLLISION' in part['collision'], 'Unexpected shutter geometry')
        c.set_editor_property('cast_hidden_shadow', False)
        c.set_affect_indirect_lighting_while_hidden(False)
        actor.set_actor_hidden_in_game(True)
        row['hidden'] = True


def equipment(u, actors, expected):
    transform = visual.module('performance-optimize.py').transform
    edits = {'cabinet': [], 'blocker': [], 'shelf': [], 'cooling': []}
    for actor in actors.get_all_level_actors():
        path = actor.get_path_name()
        row = expected[path]
        label = row['label']
        pos, rot, scale = row['transform']
        if core.TAG+'Cabinet' in row['tags'] or label.startswith(walking.CABINET+' · '):
            require(pos == [0, walking.CABINET_DY, 0], 'Unexpected original shutter offset')
            key = 'blocker' if label.startswith(walking.CABINET) else 'cabinet'
            pos = (0.,0.,0.)
        elif core.TAG+'Old' in row['tags'] and ('TECHNICAL-SHELVING-B · ' in label
                                                or label == 'Dom2 | Interior | Utility'):
            require(pos == [0,0,0] and scale == [1,1,1], 'Unexpected original shelf pose')
            key = 'shelf'
            pos = (0., SHELF_ANCHOR*(1-SHELF_SCALE), 0.)
            scale = (1., SHELF_SCALE, 1.)
        elif label.startswith(core.AC) or label == core.AC_BOX:
            key = 'cooling'
            pos = (pos[0], pos[1]+DY, pos[2])
        else:
            continue
        part, = row['components']
        require(part['transform'] == row['transform'], 'Non-root geometry '+label)
        actor.modify()
        if key in ('cabinet','blocker'):
            original_only(u, actor, row, key == 'blocker')
        require(actor.set_actor_location(u.Vector(*pos), False, True), 'Cannot move '+label)
        actor.set_actor_scale3d(u.Vector(*scale))
        pose = transform(actor.get_actor_transform())
        require(dist(pose[0], pos) < .001 and pose[1] == rot and dist(pose[2], scale) < .00001,
                'Unexpected equipment transform '+label)
        part['transform'] = row['transform'] = pose
        edits[key].append(path)
    require({k:len(v) for k,v in edits.items()} == dict(cabinet=42, blocker=1, shelf=20, cooling=3),
            'Incomplete technical-room equipment')
    return edits


def contracts(out, content):
    path = content / core.HIDDEN
    document = json.loads(path.read_bytes())
    blocker, = [v for v in document['objects'] if v['id'] == walking.CABINET]
    document['objects'].remove(blocker)
    visual.save(path, document)
    shutil.copyfile(path, out/'final-geometry'/path.name)
    path = content / core.FITTINGS
    fittings = json.loads(path.read_bytes())
    shutter, = [v for v in fittings if v['id'] == 'TECH-STORE']
    require(shutter['point'] == [1203,48,87] and len(shutter['parts']) == 18, 'Unexpected shutter binding')
    shutter['point'][1] -= walking.CABINET_DY
    for i, part in enumerate(shutter['parts']):
        require(part['tag'] == f'BreziFitting=TECH-STORE-{i}' and part['pivot'] == [1204,48,175],
                'Unexpected shutter pivot')
        part['pivot'][1] -= walking.CABINET_DY
    visual.save(path, fittings)
    path = content / core.VIEWS
    cameras = json.loads(path.read_bytes())
    view, = [v for v in cameras['views'] if v['id'] == 'boiler-cabinet']
    require(view['label'] == 'Skriňa pri vstupe do technickej miestnosti', 'Unexpected side door view')
    view['label'] = 'Priestor pri bočných dverách'
    visual.save(path, cameras)


def main():
    import unreal as u
    out = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = out/'Project/BreziTwin'
    content = project/'Content'
    clone = json.loads((out/'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project
            and clone['project'] == str(project) and Path(clone['sourceProject']) != project
            and clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000,
            'Expected an isolated C/B/B project')
    baseline = clone['sourceHashes']['Content']
    require(visual.inventory(content) == baseline and not (out/'visual-package.json').exists()
            and not (out/'final-geometry').exists(), 'Expected an untouched R6 donor')
    require(DY == -15 and core.SPEC['condensers']['centerYmm'] == 10540, 'Unexpected door or condenser offset')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load Dom')
    original = visual.witness(u, actors)
    require(len(original) == 6864, 'Incomplete R6 scene')
    core.verify_roles(original, 7)
    visual.audit(u, actors, out, original)
    visual.save(out/'door-before.json', base.measure(u, actors))
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    import dom_door
    files = {Path(__file__).name, 'dom_door.py', 'dom-core-import.py', 'dom_core.py', 'dom_core_service.py',
             'dom-boiler-import.py', 'dom_boiler_walking.py', 'dom_boiler_flue.py', 'dom_fittings.py',
             'visual-upgrade-import.py', 'performance-optimize.py', 'interior-textiles-utility.py',
             *base.hardware.PIPELINE_FILES}
    pins = {f:visual.sha(HERE/f) for f in files}
    product = visual.sha(core.EQUIPMENT)
    previous = dom_fittings.verify(u)
    expected = deepcopy(original)
    door = dom_door.apply(u, actors, expected, visual)
    edits = equipment(u, actors, expected)
    visual.verify_witness(expected, visual.witness(u, actors), [])
    require(levels.save_current_level(), 'Could not save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
            'Could not reopen Dom')
    after = visual.witness(u, actors)
    visual.verify_witness(expected, after, [])
    visual.save(out/'dom2-reloaded-witness.json', after)
    visual.save(out/'door-after.json', base.measure(u, actors))
    bounds = dom_door.update(out, content, visual.save)
    contracts(out, content)
    bindings = dom_fittings.verify(u)
    require({**previous, 'dataSha256':bindings['dataSha256']} == bindings, 'Fitting inventory changed')
    final = visual.inventory(content)
    changed = sorted([visual.MAP_FILE, core.FITTINGS, core.FILE, core.HIDDEN, core.VIEWS])
    require(set(final) == set(baseline) and sorted(f for f,h in final.items() if baseline[f] != h) == changed,
            'Unexpected authoring change')
    require(all(visual.sha(HERE/f) == h for f,h in pins.items()) and product == visual.sha(core.EQUIPMENT),
            'Authoring changed during execution')
    visual.save(out/'visual-import-report.json',dict(
        schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),
        verifiedReloadedActors=len(after),addedActors=[],removedActors={},bindings=bindings,
        changedActors=sorted(p for p,r in original.items() if after[p] != r),productSha256=product,
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json',
                   'dom2-reloaded-witness.json','door-before.json','door-after.json')},
        passes=[dict(kind='east-03',door=door,edits=edits,nativeBoundsCm=bounds)],
        generatedAt=datetime.now(timezone.utc).isoformat()))


if __name__ == '__main__':
    main()
