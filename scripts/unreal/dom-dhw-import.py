"""Replace the floor DHW cylinder on the R5 service core without replaying the partition move."""
from copy import deepcopy
from datetime import datetime, timezone
from importlib import util
import json
from math import dist
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = util.spec_from_file_location('brezi_core', HERE / 'dom-core-import.py')
base = util.module_from_spec(spec)
spec.loader.exec_module(base)
core, service, visual, hardware = base.core, base.service, base.visual, base.hardware
require = visual.require
NAMESPACE = visual.NAMESPACE + '/Dom2/DHW'
BLOCK = 'Dom / Technická miestnosť / Priechod / '
OLD = BLOCK + 'Dražice OKC 125 NTR/HV'
MODEL = service.TANK['model']


def replace_service_meshes(u, scene, out, expected, source_namespace, target_namespace, *, buffer_parts=None):
    """Rebuild service batches. The west layout also moves the boards and tank trim."""
    parts = service.build(hardware)
    if buffer_parts is None:
        del parts['Linen']
    else:
        parts.update(buffer_parts)
    glb, meta = hardware.export_hardware(out, parts)
    meshes = hardware.geometry.import_geometry(u, target_namespace, glb, meta)
    fixtures = {r['label'].split(' / ')[-1]: path for path, r in expected.items()
                if core.TAG+'Service' in r['tags']}
    require(set(fixtures) == set(service.FINISHES), 'Unexpected service equipment')
    for key in buffer_parts or {}:
        fixtures[key], = [path for path,r in expected.items() if r['label'] == 'Heating B | '+key
                          and core.TAG+'Wall' in r['tags']]
    components = {k: scene[fixtures[k]].get_component_by_class(u.StaticMeshComponent) for k in parts}
    materials = {k: c.get_material(0) for k, c in components.items()}
    lods = hardware.finish_meshes(u, meshes, materials, meta)
    for key, component in components.items():
        row, = expected[fixtures[key]]['components']
        mesh = meshes[key].get_path_name()
        source = base.NAMESPACE if key == 'Linen' or key in (buffer_parts or {}) else source_namespace
        require(row['mesh'].startswith(source+'/') and
                row['mesh'].replace(source+'/', target_namespace+'/') == mesh,
                'Unexpected mesh replacement '+key)
        if buffer_parts:
            require(component.get_editor_property('static_mesh').get_num_triangles(0) == meta[key]['triangles'],
                    'Topology changed for '+key)
        component.modify()
        require(component.set_static_mesh(meshes[key]), 'Cannot replace '+key)
        row['mesh'] = mesh
        meta[key].update(mesh=mesh, lods=lods[key])

    return meta


def replace(u, actors, out, expected):
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    meta = replace_service_meshes(u, scene, out, expected, base.NAMESPACE, NAMESPACE)
    path, = [p for p, r in expected.items() if r['label'] == OLD]
    actor = scene[path]
    row = expected[path]
    component, = row['components']
    require(core.TAG+'ServiceBox' in row['tags'] and row['hidden'] and not component['visible']
            and 'ECR_BLOCK' in component['pawnResponse'] and component['mesh'] == '/Engine/BasicShapes/Cube.Cube',
            'Expected the original DHW walking proxy')
    low, high = service.BOXES[MODEL]
    mid = [(a+b)/2 for a,b in zip(low, high)]
    scale = [(b-a)/100 for a,b in zip(low, high)]
    actor.modify()
    actor.set_actor_label(BLOCK+MODEL)
    require(actor.set_actor_location(u.Vector(*mid), False, True), 'Cannot move the DHW walking proxy')
    actor.set_actor_scale3d(u.Vector(*scale))
    transform = visual.module('performance-optimize.py').transform(actor.get_actor_transform())
    require(dist(transform[0], mid) < .001 and dist(transform[2], scale) < .00001
            and transform[1] == row['transform'][1], 'Unexpected DHW proxy transform')
    row['label'] = BLOCK+MODEL
    row['transform'] = component['transform'] = transform
    return meta, path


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
    require(len(original) > 6000 and sum(r['label'] == OLD for r in original.values()) == 1,
            'Expected the R5 floor-mounted DHW')
    layouts = core.verify_roles(original, len(service.FINISHES))
    visual.audit(u, actors, out, original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    files = {Path(__file__).name, 'dom-core-import.py', 'dom-boiler-import.py', 'dom_boiler_flue.py',
             'dom_boiler_walking.py', 'dom_core.py', 'dom_core_service.py', 'visual-upgrade-import.py',
             'performance-optimize.py', 'interior-textiles-utility.py', *hardware.PIPELINE_FILES}
    pins = {f: visual.sha(HERE/f) for f in files}
    product_hash = visual.sha(core.EQUIPMENT)
    expected = deepcopy(original)
    geometry, proxy = replace(u, actors, out, expected)
    require(u.EditorAssetLibrary.save_directory(NAMESPACE, only_if_is_dirty=True, recursive=True),
            'Could not save DHW assets')
    visual.verify_witness(expected, visual.witness(u, actors), [])
    require(levels.save_current_level(), 'Could not save Dom')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),
            'Could not reopen Dom')
    after = visual.witness(u, actors)
    visual.verify_witness(expected, after, [])
    require(core.verify_roles(after, len(service.FINISHES)) == layouts, 'Technical variants changed')
    visual.save(out/'dom2-reloaded-witness.json', after)
    measured = base.measure(u, actors)[proxy]
    require(all(dist(measured[s], target) < .002 for s, target in zip(('min', 'max'), service.BOXES[MODEL])),
            'Incorrect clearance below the water heater')
    final = visual.inventory(content)
    assets = sorted(final.keys()-baseline.keys())
    require(all(final.get(p) == h for p,h in baseline.items() if p != visual.MAP_FILE)
            and assets and all(p.startswith(prefix) for p in assets), 'Unexpected asset change')
    require(all(visual.sha(HERE/f) == h for f,h in pins.items()) and product_hash == visual.sha(core.EQUIPMENT),
            'Authoring changed during execution')
    visual.save(out/'visual-import-report.json', dict(
        schemaVersion=1, activeDesign='C/B/B', streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated', nativeProcessId=os.getpid(), savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True, pipelineFiles=pins,
        baselineContentHashes=baseline, finalContentHashes=final, changedAssets=[visual.MAP_FILE, *assets],
        sourceMapSha256=final[visual.MAP_FILE], verifiedOriginalActors=len(original),
        verifiedReloadedActors=len(after), addedActors=[], removedActors={}, technicalLayouts=layouts,
        changedActors=sorted(p for p,r in original.items() if after[p] != r),
        productSha256=product_hash, serviceProxies={proxy: measured},
        witnesses={name: visual.sha(out/name) for name in ('visual-baseline-witness.json','dom2-reloaded-witness.json')},
        passes=[dict(kind='wall-dhw', geometry=geometry)], generatedAt=datetime.now(timezone.utc).isoformat()))


if __name__ == '__main__':
    main()
