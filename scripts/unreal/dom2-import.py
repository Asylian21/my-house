"""Apply the native Dom 2 stages to an isolated workshop release and verify the reloaded map."""
from datetime import datetime, timezone
from importlib import util
import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_visual', HERE / 'visual-upgrade-import.py')
visual = util.module_from_spec(spec)
spec.loader.exec_module(visual)
require = visual.require
NAMESPACE = visual.NAMESPACE + '/Dom2'
STAGES = ('interior', 'fittings', 'exterior', 'atmosphere')
PREFIX = 'Brezi/VisualUpgrade/Dom2/'


def nanite_materials(u, actors):
    """Keep the original tool assets immutable and compile the Nanite permutations
    used on the fence, light emitters, shovel and hose in an actual game world."""
    assets = u.EditorAssetLibrary
    edit = u.MaterialEditingLibrary
    managed = [assets.load_asset(NAMESPACE + suffix) for suffix in
               ('/Exterior/Details/M_Graphite', '/Atmosphere/M_DomLed')]
    service = '/Game/Brezi/VisualUpgrade/InteriorRooms/Service/'
    tools = {}
    for name in ('M_SpadeSteel', 'M_HoseRubber'):
        mat = assets.duplicate_asset(service + name, NAMESPACE + '/Garage/' + name)
        require(mat, 'Could not clone ' + name)
        managed.append(mat)
        tools[service + name + '.' + name] = mat
    usage = u.MaterialUsage.MATUSAGE_NANITE
    for mat in managed:
        require(mat, 'Missing Dom 2 Nanite source material')
        edit.set_base_material_usage(mat, usage, True)
        require(not list(edit.recompile_material(mat)) and edit.has_material_usage(mat, usage), mat.get_name())
        require(assets.save_loaded_asset(mat, only_if_is_dirty=False), 'Failed to save ' + mat.get_name())
    bound = set()
    for actor in actors.get_all_level_actors():
        if not actor.get_actor_label().startswith(('DOM_01095 ', 'DOM_01091 ')):
            continue
        for component in actor.get_components_by_class(u.StaticMeshComponent):
            for slot, mat in enumerate(component.get_materials()):
                path = mat.get_path_name() if mat else ''
                if path in tools:
                    component.modify()
                    component.set_material(slot, tools[path])
                    bound.add(path)
    require(bound == set(tools), 'Garage material slots changed')
    return [mat.get_path_name() for mat in managed]


def protected(before, after):
    require(set(before) <= set(after), 'Original scene actor removed')
    for key, old in before.items():
        new = after[key]
        for field in ('class', 'transform', 'label'):
            require(old[field] == new[field], f'Unexpected {field} change on {key}')
        require(set(old['tags']) <= set(new['tags']), 'Lost identity ' + key)
        components = {item['path']: item for item in new['components']}
        protected_tags = ('BreziWalkSurface', 'BreziDoorId=', 'BreziHiddenCollision', 'BreziWalkSupportProxy')
        for component in old['components']:
            item = components.get(component['path'])
            require(item and component['class'] == item['class'], 'Original component removed from ' + key)
            require(component['transform'] == item['transform'], 'Original component moved ' + key)
            if any(tag.startswith(protected_tags) for tag in old['tags'] + component['tags']):
                for attr in ('collision', 'pawnResponse', 'mobility', 'mesh', 'visible', 'hiddenInGame'):
                    require(component.get(attr) == item.get(attr), f'{key}: changed protected {attr}')
            if component.get('collision') != item.get('collision'):
                require(key.endswith('.StaticMeshActor_1414') and 'NO_COLLISION' in item['collision'],
                        'Unexpected collision override on ' + key)
    return sorted(k for k in before if before[k] != after[k])


def main():
    import unreal as u
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    content = project / 'Content'
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() == project, 'Wrong project')
    clone = json.loads((output / 'source-clone.json').read_bytes())
    require(clone['activeDesign'] == 'C/B/B' and clone['streetAndRightSetbackMm'] == 3000
            and Path(clone['sourceProject']) != project and clone['project'] == str(project), 'Expected C/B/B clone')
    baseline = clone['sourceHashes']['Content']
    require(visual.inventory(content) == baseline and not (output / 'visual-package.json').exists(),
            'Fresh, unsealed scene required')
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP), 'Could not load the current house')
    original = visual.witness(u, actors)
    visual.audit(u, actors, output, original)
    require(len(original) > 6000, 'Incomplete actor inventory')
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    helpers = ('visual-upgrade-import performance-optimize performance_scene_policy '
               'garden-greenhouse-shell garden-corner-layout garden-gate-layout '
               'visual-upgrade-exterior visual-upgrade-interior photoreal-exterior photoreal-interior '
               'garden-greenhouse-beds interior-textiles-utility garden-gate-cabinet-geometry '
               'rural-import interior-review-upholstery interior-textiles-curtains lawn-geometry').split()
    files = [Path(__file__), *(HERE / (name + '.py') for name in helpers), *sorted(HERE.glob('dom_*.py'))]
    pins = {f.name: visual.sha(f) for f in files}
    passes = []
    for stage in STAGES:
        u.log('DOM 2.0 start ' + stage)
        module_name = 'dom_' + stage
        module = __import__(module_name)
        result = module.run(u, NAMESPACE)
        require(isinstance(result, dict) and result, 'Expected stage report from ' + stage)
        passes.append(dict(result, stage=stage))
        visual.save(output / (module_name + '-pass.json'), passes[-1])
        u.log('DOM 2.0 done ' + stage)
    nanite = nanite_materials(u, actors)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
            'Could not save Dom 2 assets')
    before_save = visual.witness(u, actors)
    changes = protected(original, before_save)
    added = sorted(set(before_save) - set(original))
    require(changes and added, 'No changes in source scene')
    require(levels.save_current_level(), 'Could not save Dom 2 map')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
            'Could not reopen Dom 2')
    reloaded = visual.witness(u, actors)
    verified = __import__('dom_fittings').verify(u)
    require(all(passes[1].get(k) == v for k, v in verified.items()), 'Reloaded fitting bindings differ')
    diff = {p: [before_save.get(p), reloaded.get(p)] for p in before_save.keys() | reloaded.keys()
            if before_save.get(p) != reloaded.get(p)}
    if diff:
        visual.save(output / 'dom2-reload-diff.json', diff)
        raise RuntimeError('Unstable save/reload: ' + str(sorted(diff)[:6]))
    visual.save(output / 'dom2-reloaded-witness.json', reloaded)
    final = visual.inventory(content)
    require(all(final.get(p) == value for p, value in baseline.items() if p != visual.MAP_FILE),
            'Original content files changed')
    require(final[visual.MAP_FILE] != baseline[visual.MAP_FILE], 'Empty map revision')
    added_assets = sorted(final.keys() - baseline.keys())
    require(all(p.startswith(PREFIX) or p in ('Data/dom-fittings.json', 'Data/dom-atmosphere.json')
                for p in added_assets), 'Unowned asset in output')
    require(all(pins[f.name] == visual.sha(f) for f in files), 'Importer changed during execution')
    visual.save(output / 'visual-import-report.json', dict(
        schemaVersion=1, activeDesign='C/B/B', streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated', nativeProcessId=os.getpid(),
        savedReloaded=True, protectedGeometryCollisionAndPlacementPreserved=True,
        pipelineFiles=pins, baselineContentHashes=baseline, finalContentHashes=final,
        changedAssets=[visual.MAP_FILE] + added_assets, sourceMapSha256=final[visual.MAP_FILE],
        verifiedOriginalActors=len(original), verifiedReloadedActors=len(reloaded),
        addedActors=added, changedActors=changes, passes=passes, naniteMaterials=nanite,
        generatedAt=datetime.now(timezone.utc).isoformat()))
    u.log(f'DOM 2.0 verified {len(changes)} updated and {len(added)} new actors in reopened map')


if __name__ == '__main__':
    main()
