"""Fit recessed eaves in an isolated R26 project. Never edit the installed donor."""
from collections import defaultdict
from copy import deepcopy
from datetime import datetime, timezone
import json
from math import dist, isfinite
import os
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import dom_fittings as fittings
import dom_exterior_geometry as exterior
import dom_side_approach as side

tools = fittings.sibling('dom-rooms-import')
visual, require = tools.visual, tools.require
FOLDER = visual.NAMESPACE + '/Dom2/Rainwater'
MAP = '8faa5ca1d02a275967b7618479f2c95022c00fec0faa14e693db8608db5b3a69'
DONOR = 'f9826ba092a40e6971b012f2c211320832c31501ce1ca952420f949ef7864110'
VIEWS = 'Data/viewpoints.json'
# Keep the original invisible walk/collision shell and the two ridge caps.
COVER = {*range(1628,1632), *range(1636,1740), *range(1743,1747), *range(1825,1829)}
PV = set(range(1747,1813))
MATERIALS = dict(roof='M_roof_e45cefc1f2', fold='M_trim_3a5bc6929d',
                 shadow='M_Graphite', metal='M_metal_0d7305a000', steel='M_Steel', deck='M_deck_f224359786',
                 grass='M_Grass', plume='M_garden_plume_silk', stone='M_CompactedGardenGravel',
                 sage='M_Graphite')


def solar_hardware(delta):
    # The donor has downpipe bands AND PV clamps baked into the same pair of
    # actors. Reuse its native solar fittings only. No hanging screws on render.
    parts = defaultdict(exterior.shell.Surface)
    exterior.build_flashing(parts)
    result = {}
    for key, part in parts.items():
        ids = [i for i, (x, y, z) in enumerate(part.vertices) if z > 315]
        remap = {i:j for j,i in enumerate(ids)}
        indices = []
        for i in range(0,len(part.indices),3):
            tri = part.indices[i:i+3]
            if any(j in remap for j in tri):
                require(all(j in remap for j in tri), 'Solar selection cut a fixing')
                indices.extend(remap[j] for j in tri)
        require(0 < len(ids) < len(part.vertices) and all(part.vertices[i][0]>580 for i in ids),
                'Unexpected solar hardware')
        result[key] = dict(verticesCm=[[a+b for a,b in zip(part.vertices[i],delta)] for i in ids],
                           indices=indices,uvs=[part.uv[i] for i in ids],
                           label='Fotovoltika · '+key,finish='steel' if key=='Fixings' else 'metal')
    return result


def retire_and_shift(u, actors, expected, delta):
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    seen, moved, hidden = set(), [], []
    for path, row in expected.items():
        match = re.search(r'DOM_(\d{5})\b', row['label'])
        index = int(match.group(1)) if match else None
        fittings_set = row['label'] in ('Dom 2 / Flashings','Dom 2 / Fixings')
        if not fittings_set and index not in COVER | PV:
            continue
        part, = row['components']
        if not part['visible'] or part['hiddenInGame'] or not part['renderFlags']['render_in_main_pass']:
            continue
        identity = row['label'] if fittings_set else index
        require(identity not in seen,'Unexpected duplicate '+row['label'])
        seen.add(identity)
        actor = scene[path]
        if index in PV:
            require('NO_COLLISION' in part['collision'] and row['transform'][0] == [0,0,0],
                    'Unexpected solar transform')
            tools.pose(u, actor, row, delta, row['transform'][2])
            moved.append(path)
            continue
        require(index in range(1628,1632) or 'NO_COLLISION' in part['collision'],
                'Unexpected collision: '+row['label'])
        c = actor.get_component_by_class(u.StaticMeshComponent)
        actor.modify()
        c.modify()
        # Do not destroy or resize the original walking envelope.
        c.set_visibility(False)
        c.set_hidden_in_game(True)
        c.set_editor_property('cast_hidden_shadow',False)
        c.set_affect_indirect_lighting_while_hidden(False)
        part['visible'] = False
        part['hiddenInGame'] = True
        hidden.append(path)
    require(seen == COVER | PV | {'Dom 2 / Flashings','Dom 2 / Fixings'}, 'Incomplete roof selection')
    return hidden, moved


def author(u, actors, expected, model):
    objects = {a.get_path_name():a for a in actors.get_all_level_actors()}
    shell, = [objects[k].get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
              for k,v in expected.items() if v['label'].startswith('DOM_00199 · ')]
    materials = {p.split('.')[-1]:p for row in expected.values() for part in row['components']
                 for p in part.get('materials',[]) if p and p.split('.')[-1] in MATERIALS.values()}
    meta = {}
    all_meshes = {**model['meshes'], **solar_hardware(model['solarMoveCm'])}
    for key, data in all_meshes.items():
        vertices, uv, indices = data['verticesCm'], data['uvs'], data['indices']
        require(len(vertices) == len(uv) > 0 and len(indices)%3 == 0 and len(indices)>0
                and all(len(p)==3 and all(map(isfinite,p)) for p in vertices)
                and all(0<=i<len(vertices) for i in indices), 'Invalid geometry '+key)
        batch = fittings.geo.Batch(collision=False)
        batch.vertices, batch.uv = vertices, uv
        batch.tris = [tuple(indices[i:i+3]) for i in range(0,len(indices),3)]
        batch.colors = [(1.,1.,1.,1.)]*len(vertices)
        finish = {'GardenGrass':'grass','GardenHeads':'plume','GardenStone':'stone',
                  'Covers':'sage','DeckCovers':'deck'}.get(key,data['finish'])
        mat = u.EditorAssetLibrary.load_asset(materials[MATERIALS[finish]])
        require(mat,'Missing surface '+key)
        mesh = fittings.create_mesh(u,FOLDER,shell,key,batch,mat)
        actor = actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator())
        actor.set_actor_label('Dom / Strecha / '+data['label'])
        actor.set_folder_path('Brezi/Exterior/Rainwater')
        actor.set_editor_property('tags',['BreziVisualUpgrade20261008','RainwaterPart='+key])
        c = actor.get_component_by_class(u.StaticMeshComponent)
        c.set_mobility(u.ComponentMobility.STATIC)
        c.set_collision_profile_name('NoCollision')
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False)
        c.set_editor_property('generate_overlap_events',False)
        require(c.set_static_mesh(mesh),'Binding failed '+key)
        c.set_material(0,mat)
        if key not in ('Skin','Fascia','Rake'):
            c.set_editor_property('affect_distance_field_lighting',False)
        meta[key]=dict(actor=actor.get_path_name(),mesh=mesh.get_path_name(),material=mat.get_path_name(),
                       triangles=len(batch.tris),bounds=[[op(v[i] for v in vertices) for i in range(3)] for op in (min,max)])
    return meta


def revise(u, actors, levels, out, baseline, original):
    content=out/'Project/BreziTwin/Content'
    pins = {k:visual.sha(HERE/k) for k in [Path(__file__).name,'dom-drainage-views.json',
            'dom-rooms-import.py','dom_side_approach.py','dom_fittings.py','dom_fittings_geometry.py',
            'dom_exterior_geometry.py','garden-greenhouse-shell.py','visual-upgrade-import.py','performance-optimize.py']}
    model=json.loads((out/'drainage.json').read_bytes())
    require(model['schemaVersion']==2 and len(model['stations'])==10 and model['gutterLength']==66070
            and all(visual.sha(visual.ROOT/k)==h for k,h in model['sources'].items()),'Outdated drainage')
    expected=deepcopy(original)
    hidden,moved=retire_and_shift(u,actors,expected,model['solarMoveCm'])
    geometry=author(u,actors,expected,model)
    added=[part['actor'] for part in geometry.values()]
    revision=dict(kind='drainage',geometry=geometry,addedActors=added,solar=moved,retired=hidden)
    require(u.EditorAssetLibrary.save_directory(FOLDER,only_if_is_dirty=True,recursive=True),'Cannot save drainage')
    live=visual.witness(u,actors)
    visual.verify_witness(expected,live,[revision])
    require(levels.save_current_level(),'Cannot save map')
    require(u.EditorLoadingAndSavingUtils.new_blank_map(False) and levels.load_level(visual.MAP),'Cannot reload')
    after=visual.witness(u,actors)
    visual.verify_witness(live,after,[])
    visual.save(out/'dom2-reloaded-witness.json',after)
    scene={a.get_path_name():a for a in actors.get_all_level_actors()}
    for key, spec in geometry.items():
        c=scene[spec['actor']].get_component_by_class(u.StaticMeshComponent)
        mesh=c.get_editor_property('static_mesh')
        dynamic,points=side._mesh(u,mesh)
        require(mesh.get_path_name()==spec['mesh'] and c.get_material(0).get_path_name()==spec['material']
                and dynamic.get_triangle_count()==spec['triangles'] and mesh.get_num_triangles(0)==spec['triangles']
                and all(dist([op(p[i] for p in points) for i in range(3)],limit)<.01
                        for op,limit in zip((min,max),spec['bounds'])), 'Saved mesh differs '+key)
    cameras=json.loads((content/VIEWS).read_bytes())
    extra=json.loads((HERE/'dom-drainage-views.json').read_bytes())
    require(len(cameras['views'])==70 and not {v['id'] for v in extra}&{v['id'] for v in cameras['views']},
            'Unexpected viewpoints')
    cameras['views'].extend(extra)
    visual.save(content/VIEWS,cameras)
    bindings=fittings.verify(u)
    require(bindings['verifiedActors']==537, 'Changed home interaction')
    final=visual.inventory(content)
    changed=sorted([visual.MAP_FILE,VIEWS]+[FOLDER.removeprefix('/Game/')+'/SM_'+k+'.uasset' for k in geometry])
    require(not baseline.keys()-final.keys() and sorted(k for k,v in final.items() if baseline.get(k)!=v)==changed,
            'Unexpected authoring change')
    visual.save(out/'visual-import-report.json',dict(schemaVersion=1,activeDesign='C/B/B',streetAndRightSetbackMm=3000,
        status='visual-upgrade-import-validated',nativeProcessId=os.getpid(),savedReloaded=True,
        protectedGeometryCollisionAndPlacementPreserved=True,pipelineFiles=pins,
        baselineContentHashes=baseline,finalContentHashes=final,changedAssets=changed,
        sourceMapSha256=final[visual.MAP_FILE],verifiedOriginalActors=len(original),verifiedReloadedActors=len(after),
        addedActors=added,removedActors=[],changedActors=hidden+moved,bindings=bindings,productHashes=model['sources'],
        witnesses={name:visual.sha(out/name) for name in ('visual-baseline-witness.json','dom2-reloaded-witness.json','drainage.json')},
        passes=[revision],generatedAt=datetime.now(timezone.utc).isoformat()))


def main():
    import unreal as u
    out=Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project=out/'Project/BreziTwin'
    clone=json.loads((out/'source-clone.json').read_bytes())
    require(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve()==project
            and clone['project']==str(project) and Path(clone['sourceProject'])!=project
            and clone['activeDesign']=='C/B/B' and clone['streetAndRightSetbackMm']==3000
            and clone['packageReceiptSha256']==DONOR,'Expected isolated R26')
    baseline=clone['sourceHashes']['Content']
    require(visual.inventory(project/'Content')==baseline and baseline[visual.MAP_FILE]==MAP
            and not (out/'visual-package.json').exists(),'Expected clean R26 content')
    actors=u.get_editor_subsystem(u.EditorActorSubsystem)
    levels=u.get_editor_subsystem(u.LevelEditorSubsystem)
    require(levels.load_level(visual.MAP),'Cannot load Dom')
    original=visual.witness(u,actors)
    require(len(original)==6843,'Incomplete donor')
    visual.audit(u,actors,out,original)
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY')!='1':
        revise(u,actors,levels,out,baseline,original)


if __name__=='__main__':
    main()
