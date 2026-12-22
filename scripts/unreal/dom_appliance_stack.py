"""Fit the agreed appliance column to R29 without changing the walking shell.

The original oven door, pull, display and both remaining drawers stay bound to
their own actors. The microwave gets a separate hinged door and a fixed fascia.
"""
import json
from math import sqrt
from pathlib import Path

import dom_exterior
import dom_fittings as fittings

geo = fittings.geo
require = geo.require
tools = fittings.sibling('dom-rooms-import')
SOURCE = Path(__file__).resolve().parents[2] / 'lib/kitchen-appliance-stack.json'
DATA = 'Data/dom-fittings.json'
OVEN = 'KITCHEN-OVEN'
MICRO = 'KITCHEN-MICROWAVE'
DRAWER = OVEN+'-DRAWER-3'
UPPER = OVEN+'-UPPER'
REPLACE = {'StackInside': 'Dom | KITCHEN-OVEN-inside', 'StackUpper': 'Dom | KITCHEN-OVEN-UPPER-0',
           'StackHinges': 'Dom | KITCHEN-OVEN-UPPER-1'}
LOWER = {'Dom | KITCHEN-OVEN-PANEL', 'Dom | KITCHEN-OVEN-0', 'Dom | KITCHEN-OVEN-3',
         'DOM_00661', 'DOM_00662', 'DOM_00663'}


def _oven(tower, spec):
    """Re-line the oven and preserve the original retracting leaf's travel.

    The linked leaf rotates down around the X axis, then travels 435 mm
    inward. At full travel it occupies Z 64.2–70.7 cm below the oven floor.
    """
    a = tower.static
    rear = spec['depthMm']/10 - 1
    block, rod = tower.block, tower.rod
    # Intake and pocket. The second drawer's folded edge reaches Z 61.5.
    block(a, 'black', 820.95,877.25, 1.12,rear, 61.8,63.78,.09)
    block(a, 'black', 820.95,877.25, 46,47, 63.78,71.1,.07)
    block(a, 'graphite', 819.32,878.88, -.72,1.13, 61.8,63.78,.11)
    for z in (62.21, 62.78, 63.35):
        for i in range(5):
            x = 821.62+11.1*i
            block(a, 'black', x,x+10.55, -.77,-.71, z-.12,z+.12,.02)
    for x, X in ((819.3,821.02), (877.18,878.9)):
        block(a, 'graphite', x,X, -.88,2.23, 63.83,112.54,.085)
    for x, X in ((820.92,822.52), (875.68,877.28)):
        block(a, 'gasket', x,X, .77,2.23, 71.11,111.68,.105)
    block(a, 'graphite', 820.95,877.25, .78,rear, 111.7,112.58,.075)
    block(a, 'graphite', 821,877.15, 2.24,rear, 71.1,72.3)
    block(a, 'graphite', 821,877.15, rear-1.4,rear, 72.3,111.7)
    for x in (821,875.65):
        block(a, 'graphite', x,x+1.5, 2.24,rear-1.4, 72.3,111.7)
    for z in (81, 90, 99):
        for x in range(824,876,4):
            rod(a, 'nickel', (x,8,z), (x,rear-3,z), .18,7)
        for d in (7.8, rear-2.8):
            rod(a, 'steel', (822.5,d,z), (875.65,d,z), .29,9)
    for i in range(-4,5):
        h = sqrt(121-i*i*5)
        rod(a, 'wire', (849.1-h,rear-1.85,92+i*2.35), (849.1+h,rear-1.85,92+i*2.35), .2,8)
    rod(a, 'wire', (849.1,rear-2.65,92), (849.1,rear-1.5,92), 2.9,16)
    block(a, 'black', 819.35,878.85, .45,rear, 122.51,123.48,.06)


def _controls(tower, x, z):
    """A recessed dial, +/- touch keys, stop and a small amber 0:00 readout."""
    a = tower.static
    light = tower.scene.fixed('StackDisplay')
    block, rod = tower.block, tower.rod
    block(a, 'black', x-3.85,x+3.85, -1.14,-.96, z-1.98,z+1.98,.08)
    for middle in (x-2.25, x+.38, x+2.25):
        for h in (z-1.12,z+1.12):
            block(light, 'label', middle-.55,middle+.55, -1.19,-1.13, h-.075,h+.075,.025)
        for side in (middle-.62,middle+.62):
            block(light, 'label', side-.075,side+.075, -1.19,-1.13, z-1,z+1,.025)
    for h in (z-.53,z+.53):
        rod(light, 'label', (x-.94,-1.19,h), (x-.94,-1.13,h), .108)
    rod(a, 'nickel', (x,-1.3,z-9), (x,-.94,z-9), 2.82,48)
    rod(a, 'graphite', (x,-1.85,z-9), (x,-1.28,z-9), 2.66,48)
    block(a, 'label', x-.065,x+.065, -1.89,-1.83, z-7.5,z-6.65,.018)
    for dx in (-2.03,2.03):
        block(a, 'label', x+dx-.6,x+dx+.6, -1.06,-.98, z-15.06,z-14.94,.015)
    block(a, 'label', x+1.97,x+2.09, -1.07,-.98, z-15.6,z-14.4,.015)
    block(a, 'steel', x-2.52,x-1.54, -1.05,-.98, z-20.5,z-19.5,.04)
    rod(a, 'steel', (x+2.03,-1.05,z-20), (x+2.03,-.98,z-20), .68,3)


def _microwave(tower, spec):
    scene = tower.scene
    a = tower.static
    block, rod = tower.block, tower.rod
    lo = spec['bottomMm']/10
    hi = lo + spec['heightMm']/10
    rear = spec['depthMm']/10 - 1
    west = (tower.u0 + tower.u1 - spec['widthMm']/10)/2
    edge = west + spec['doorWidthMm']/10
    east = west + spec['widthMm']/10
    split = east - spec['controlWidthMm']/10
    require(abs(split-edge-.4)<.001 and rear>29, 'Invalid microwave case')
    block(scene.fixed('StackPanel'), 'graphite', split,east, -1,1.4, lo,hi,.126)
    _controls(tower, (east+split)/2, hi-7)
    # Side liner, upper and lower seals, stainless cavity and recessed turntable.
    block(a, 'graphite', 820.95,877.25, 2.14,rear, lo,lo+6,.09)
    block(a, 'graphite', 820.95,877.25, 2.14,rear, hi-6,hi,.09)
    for x,X in ((820.95,824.8), (863.2,877.25)):
        block(a, 'graphite', x,X, 2.14,rear, lo+6,hi-6,.085)
    block(a, 'ash', 824.8,863.2, rear-.62,rear, lo+6,hi-6,.1)
    block(a, 'steel', 824.8,863.2, 2.35,rear-.62, lo+6,lo+6.32,.08)
    for i in range(8):
        h = lo+13+i*1.52
        block(a, 'wire', 839.4,848.6, rear-.73,rear-.58, h,h+.39,.05)
    for r,h,H,role in ((6,.32,.72,'black'), (12.75,.72,1.08,'silver'), (12.1,1.08,1.19,'ash')):
        rod(a, role, (844,16.3,lo+6+h), (844,16.3,lo+6+H), r,48)
    block(a, 'gasket', 819.38,878.82, .48,58, hi+.08,162.92,.08)
    item = scene.action(MICRO, 3, 'Dvierka mikrovlnky', 'appliance', tower.point(edge-2,-1.25,lo+19.1))
    motion = dict(pivot=tower.point(west+.18,-.9,lo), axis=geo.Z, angle=-90)
    door = scene.moving(item, collision=True, **motion)
    glass = scene.moving(item, **motion)
    detail = scene.moving(item, **motion)
    # Step the right edge back for a finger pull instead of a projecting bar.
    block(door, 'graphite', west,edge-1.82, -1,1.38, lo,hi,.135)
    block(door, 'graphite', edge-1.84,edge, .8,1.38, lo,hi,.085)
    block(detail, 'black', edge-1.76,edge-.09, .66,.81, lo+.13,hi-.13,.06)
    block(detail, 'wire', edge-1.87,edge-1.48, -1.04,-.76, lo+.1,hi-.1,.07)
    half_w, half_h = spec['glassWidthMm']/20, spec['glassHeightMm']/20
    mid, level = (west+edge)/2, (lo+hi)/2
    block(glass, 'black', mid-half_w,mid+half_w, -1.23,-.94, level-half_h,level+half_h,.09)
    block(detail, 'gasket', mid-half_w-.4,mid+half_w+.4, 1.36,1.72, level-half_h-.4,level+half_h+.4,.1)
    block(glass, 'black', mid-half_w,mid+half_w, 1.7,1.88, level-half_h,level+half_h,.06)
    for h in (lo+3.7,hi-3.7):
        rod(detail, 'steel', (west+1.25,1.52,h-1.1), (west+1.25,1.52,h+1.1), .51,14)
        block(detail, 'nickel', west+.81,west+3.6, 1.28,1.7, h-.77,h+.77,.085)
    return item


def build(rows):
    """Return fitting data and mesh batches. No Unreal dependency here."""
    spec = json.loads(SOURCE.read_bytes())
    rect, oven, micro = spec['towerRectMm'], spec['oven'], spec['microwave']
    left, right = [(rect[k]-15200)/10 for k in ('x0','x1')]
    front = (10800-spec['frontYmm'])/10
    require((left,right,front,spec['towerHeightMm']) == (819.1,879.1,-81.5,2250)
            and spec['drawerFrontsMm']==[[120,360.3],[365.5,610.3]]
            and (oven['bottomMm'],oven['heightMm'],oven['widthMm'])==(630,595,596)
            and (micro['bottomMm'],micro['heightMm'],micro['widthMm'])==(1235,382,596),
            'Appliances do not fit the R29 tower and door pockets')
    shift = oven['bottomMm']/10-85
    scene = geo.Design({})
    tower = geo.Cabinet(scene, OVEN, 3, (0,-1), front, left,right, 10,225,60.3,648)
    bottom, top = [v/10 for v in spec['upperDoorMm']]
    upper, _ = tower.hinged('UPPER','Skrinka nad mikrovlnkou',left+.3,right-.3,bottom,top,'left',front_mat=655)
    tower.shelf(left,right,spec['shelfMm']/10)
    _oven(tower, oven)
    microwave = _microwave(tower, micro)
    original = {r['id']:r for r in rows}
    require(MICRO not in original and len(original[DRAWER]['parts'])==3
            and original[OVEN]['point']==[851,-85.5,133] and len(original[OVEN]['parts'])==4
            and all(p['pivot']==[849,-82.5,88.8] for p in original[OVEN]['parts']),
            'Incorrect R29 appliance bindings')
    original[OVEN]['point'][2] += shift
    for part in original[OVEN]['parts']:
        part['pivot'][2] = round(part['pivot'][2]+shift,4)
    rows[rows.index(original[UPPER])] = upper
    rows[rows.index(original[DRAWER])] = microwave
    batches = {'StackInside': tower.static, 'StackPanel': scene.parts['StackPanel'],
               'StackDisplay': scene.parts['StackDisplay']}
    binding = {}
    for item, keys in [(upper, ('StackUpper','StackHinges')), (microwave, ('StackDoor','StackGlass','StackGrip'))]:
        for key, part in zip(keys, item['parts']):
            binding[key] = part['tag']
            batches[key] = scene.parts[part['tag']]
    return batches, binding, shift


def _retire(u, actor, row):
    part, = row['components']
    require(not row['hidden'] and part['visible'] and not part['hiddenInGame'], 'Missing top drawer')
    c = actor.get_component_by_class(u.StaticMeshComponent)
    actor.modify()
    c.modify()
    dom_exterior._invisible(actor, c)
    row['tags'] = [t for t in row['tags'] if not t.startswith(fittings.BINDING)]
    actor.set_editor_property('tags', row['tags'])
    if 'QUERY_ONLY' in part['collision']:
        c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        part['collision'] = str(u.CollisionEnabled.NO_COLLISION)
    row['hidden'] = part['hiddenInGame'] = True
    part['visible'] = False
    part['renderFlags'] = dict.fromkeys(part['renderFlags'], False)


def adjust(u, actors, expected, content, folder):
    """Revise only the oven stack and its bindings. The caller saves the level."""
    rows = json.loads((content/DATA).read_bytes())
    batches, binding, shift = build(rows)
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    targets = LOWER | set(REPLACE.values()) | {'DOM_00199'}
    selected = [(r['label'].split(' · ')[0],p) for p,r in expected.items()]
    paths = {name:p for name,p in selected if name in targets}
    require(set(paths)==targets and sum(name in targets for name,_ in selected)==len(targets),
            'Missing or duplicate R29 oven actor')
    hidden, moved, replaced, added, moving = [], [], [], [], []
    for i in range(3):
        tag = fittings.BINDING+DRAWER+'-'+str(i)
        path, = [p for p,r in expected.items() if tag in r['tags']]
        _retire(u, scene[path], expected[path])
        hidden.append(path)
    for name in sorted(LOWER):
        path = paths[name]
        row = expected[path]
        (x,y,z), _, scale = row['transform']
        require(z==0 and row['transform']==row['components'][0]['transform'], 'Unexpected oven pose '+name)
        tools.pose(u, scene[path], row, [x,y,z+shift], scale)
        moved.append(path)

    shell = scene[paths['DOM_00199']].get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
    # Keep the original woodgrain, black glass and soft reflective finishes.
    materials = {p.split('.')[-1]:p for r in expected.values() for c in r['components']
                 for p in c.get('materials',[]) if p}
    finishes = {'StackDoor':'M_MAT_0041', 'StackPanel':'M_MAT_0041', 'StackDisplay':'M_NookLight',
                'StackGrip':'M_Fittings', 'StackGlass':'M_black_glass_e7849644605c17c2'}
    geometry, assets = {}, []
    for key, batch in batches.items():
        if key in REPLACE:
            path = paths[REPLACE[key]]
            actor = scene[path]
            mat = actor.get_component_by_class(u.StaticMeshComponent).get_material(0)
            require(key not in binding or binding[key] in expected[path]['tags'], 'Wrong upper leaf')
            mesh = fittings.create_mesh(u, folder, shell, key, batch, mat)
            tools.install(u, actor, expected[path], mesh)
            replaced.append(path)
        else:
            mat = u.EditorAssetLibrary.load_asset(materials[finishes[key]])
            require(mat, 'Missing appliance finish '+key)
            mesh = fittings.create_mesh(u, folder, shell, key, batch, mat)
            actor = fittings.spawn(u, actors, binding.get(key,key), batch, mesh, mat)
            actor.set_folder_path('Brezi/Interior/Joinery')
            tags = [fittings.TAG] + ([binding[key]] if key in binding else [])
            actor.set_editor_property('tags', tags+['BreziVisualUpgrade20261008','JoineryPart='+key])
            path = actor.get_path_name()
            added.append(path)
        if key in binding:
            moving.append(path)
        assets.append(folder.removeprefix('/Game/')+'/SM_'+key+'.uasset')
        geometry[key] = dict(actor=path, mesh=mesh.get_path_name(), material=mat.get_path_name(),
                             triangles=len(batch.tris),
                             bounds=[[fn(p[i] for p in batch.vertices) for i in range(3)] for fn in (min,max)])
    tools.visual.save(content/DATA, rows)
    return dict(hidden=hidden, moved=moved, replaced=replaced, addedActors=added, moving=moving,
                changedData=[DATA], geometry=geometry, assets=assets)
