"""R30, room 1.06. Shared plan dimensions in mm, Unreal world coordinates in cm."""
import json
from math import cos, dist, pi, sin
from pathlib import Path

import dom_core as core
import dom_exterior
import dom_fittings as fittings

tools = fittings.sibling('dom-rooms-import')
require = tools.require
SPEC = json.loads((Path(__file__).resolve().parents[2]/'lib/guest-wc.json').read_bytes())
VANITY = SPEC['vanity']
TOILET = 'COLL_cefafd7c3c2e3ccab057'
BASIN = core.WC_BOX
TAG = 'BreziVisualUpgrade20261008'
STONE = 'M_Dom2_honed_stone_c284f3b74bb8'
PORCELAIN = 'M_Dom2_ceramic_5ea45072371307ca'
OAK = 'M_MAT_0088'
BLACK = 'M_metal_ac0e02fd2a'
MIRROR = 'M_WCMirror'
LED = 'M_NookLight'
PIGMENT = 'M_Fittings'


def _x(mm):
    return (mm-15200)/10


def _y(mm):
    return (10800-mm)/10


def _box(key):
    r = VANITY[key]
    return _x(r['x0']), _x(r['x1']), _y(r['y1']), _y(r['y0']), r['z0']/10, r['z1']/10


def _ring(x, X, y, Y, r, z):
    """Four equal-length arc runs keep the cutout and bowl topology aligned."""
    require(0 < 2*r < min(X-x, Y-y), 'Invalid corner radius')
    return [(cx+r*cos(t), cy+r*sin(t), z)
            for i, (cx, cy) in enumerate(((X-r,Y-r), (x+r,Y-r), (x+r,y+r), (X-r,y+r)))
            for t in ((i+j/12)*pi/2 for j in range(13))]


def _skin(batch, *rings, role='ceramic'):
    for a, b in zip(rings, rings[1:]):
        require(len(a) == len(b), 'Mismatched surface rings')
        for i in range(len(a)):
            batch.face(role, [a[i-1], a[i], b[i], b[i-1]])


def _counter(scene):
    stone = scene.fixed('WCCounter', STONE)
    ceramic = scene.fixed('WCBasin', PORCELAIN)
    x, X, y, Y, z, Z = _box('counter')
    a, A, b, B, bottom, rim = _box('basin')
    radius = VANITY['basin']['radiusMm']/10
    drain = VANITY['drain']
    dx, dy, dr = _x(drain['x']), _y(drain['y']), drain['diameterMm']/20
    require(Z == rim and bottom == drain['z']/10, 'Basin is not flush with counter')

    def opening(inset, h):
        return _ring(a+inset, A-inset, b+inset, B-inset, radius-inset, h)

    # A true opening, including the underside of the overhanging stone edge.
    _skin(stone, opening(1.05, z), _ring(x+.2,X-.2,y+.2,Y-.2,.48,z),
          _ring(x,X,y,Y,.68,z+.2), _ring(x,X,y,Y,.68,Z-.25),
          _ring(x+.12,X-.12,y+.12,Y-.12,.56,Z-.05),
          _ring(x+.28,X-.28,y+.28,Y-.28,.4,Z), opening(-.24, Z), opening(0., Z-.18))
    # Double skin. The floor falls towards the off-centre pop-up waste.
    under = opening(3.2, bottom-1.25)
    waste = _ring(dx-dr,dx+dr,dy-dr,dy+dr,dr-.04,bottom)
    ceramic.face('ceramic', under[::-1])
    _skin(ceramic, under, opening(1.72, bottom+2), opening(1.45, z-.12),
          opening(1.05, z), opening(0., Z-.18), opening(.37, Z-.48),
          opening(1.8, z-.1), opening(2.75, bottom+3), opening(3.25, bottom+1.9),
          opening(4.05, bottom+1.15), opening(4.95, bottom+.78),
          _ring(dx-4.1,dx+4.1,dy-8,dy+8,4,bottom+.4), waste)
    ceramic.face('ceramic', waste)
    hardware = scene.fixed('WCDetails', PIGMENT)
    hardware.turn('gasket', (dx,dy,bottom-.1), (dx,dy,bottom+.08), dr, 48)
    hardware.turn('nickel', (dx,dy,bottom+.07), (dx,dy,bottom+.23), dr-.22, 48)
    # Keep the waste pipe above the shortened upper trays. Drop into the
    # service void only after passing the back edge of the runners.
    hardware.turn('ash', (dx,dy,66.5), (dx,dy,bottom), 1.58, 24)
    hardware.turn('ash', (dx-1.5,dy,66.5), (949,dy,66.5), 1.58, 24)
    hardware.turn('ash', (948,dy,50), (948,dy,66.5), 1.58, 24)
    hardware.turn('ash', (946.5,dy,50), (X,dy,50), 1.58, 24)

    tap = VANITY['tap']
    tx, ty, outlet, spout = _x(tap['x']), _y(tap['y']), _x(tap['outletX']), tap['spoutZ']/10
    dark = scene.fixed('WCFaucet', BLACK)
    dark.turn('black', (tx,ty,Z-.04), (tx,ty,Z+.53), 2.12, 40)
    dark.turn('black', (tx,ty,spout+1.93), (tx,ty,spout+2.9), 1.31, 32)
    dark.box('black', (tx-5.8,ty-.64,spout+2.85), (tx+.74,ty+.64,spout+3.46), .15)
    dark.turn('black', (outlet,ty,spout), (outlet,ty,spout+.78), .91, 28)
    hardware.turn('wire', (outlet,ty,spout-.04), (outlet,ty,spout+.02), .72, 28)


def _drawers(scene):
    x, X, y, Y, z, Z = _box('cabinet')
    bays = [y, *sorted(_y(v) for v in VANITY['drawerBreaksYmm']), Y]
    rows = (z, VANITY['drawerBreakZmm']/10, Z)
    oak = scene.fixed('WCCase', OAK)
    inside = scene.fixed('WCDetails', PIGMENT)
    oak.box('case', (x+2.1,y,z), (X-2,Y,z+1.6), .11)
    inside.box('back', (X-2.1,y,z+1.6), (X-1.2,Y,Z), .08)
    for index, edge in enumerate(bays):
        # A continuous opening for both the basin shell and the horizontal
        # waste branch at the first interior partition.
        end = 62 if index == 1 else Z
        low = min(max(edge-.8, y), Y-1.6)
        oak.box('case', (x+2.1,low,z+1.6), (X-2.1,low+1.6,end), .1)
    for col, (a, b) in enumerate(zip(bays, bays[1:]), 1):
        for row, (lo, hi) in enumerate(zip(rows, rows[1:]), 1):
            name = ('Dolná' if row == 1 else 'Horná')+' zásuvka pri umývadle '+str(col)
            item = scene.action(f'WC-VANITY-{col}-{row}', 6, name, 'slide', (x-.6,(a+b)/2,hi-3.1))
            move = (-29, 0, 0)
            front = scene.moving(item, material=OAK, collision=True, move=move)
            tray = scene.moving(item, material=PIGMENT, move=move)
            front.box('case', (x,a+.18,lo+.18), (x+1.9,b-.18,hi-.22), .12)
            mid = (a+b)/2
            # A folded dark finger pull, with a returned lip on the underside.
            tray.box('graphite', (x-1.78,mid-10,hi-1.85), (x+.04,mid+10,hi-1.5), .075)
            tray.box('graphite', (x-1.8,mid-10,hi-2.52), (x-1.52,mid+10,hi-1.75), .065)
            u, v, base = a+3.2, b-3.2, lo+3
            top = 64.15 if row == 2 and col < 3 else hi-4
            tray.box('birch', (x+1.9,u,base), (x+34,v,base+1.1), .06)
            for s in (u,v-1.1):
                tray.box('case', (x+1.9,s,base+1.1), (x+34,s+1.1,top), .07)
                tray.box('nickel', (x+2.2,s,base-.38), (x+34,s+1.1,base), .04)
            tray.box('case', (x+33,u+1.1,base+1.1), (x+34,v-1.1,top), .08)


def _mirror(scene):
    x, X, y, Y, z, Z = _box('mirror')
    radius = VANITY['mirror']['radiusMm']/10

    def outline(d, inset):
        return [(a,b,c) for b,c,a in _ring(y+inset,Y-inset,z+inset,Z-inset,radius-inset,x+d)]

    # The tile relief projects 10 mm from the structural wall at this height.
    rim = scene.fixed('WCFrame', BLACK)
    _skin(rim, outline(.1,.55), outline(0,.35), outline(0,.11),
          outline(.11,0), outline(.74,0), outline(.84,.16), outline(.84,.8))
    face = scene.fixed('WCMirror', MIRROR)
    front, back = outline(.1,.55), outline(.5,.55)
    face.face('silver', front[::-1])
    _skin(face, front, back)
    face.face('silver', back)
    halo = scene.fixed('WCGlow', LED)
    _skin(halo, outline(.84,.8), outline(1.22,.8), outline(1.22,2.1))
    rim.face('graphite', outline(1.22,2.1))


def _accessories(scene):
    batch = scene.fixed('WCDetails', PIGMENT)
    top = VANITY['counter']['z1']/10
    batch.box('case', (924,111,top), (943,136,top+.95), .3)
    h = top+.95
    # Amber soap pump, flared porcelain tumbler and a folded hand towel.
    batch.turn('bottle',(933,117,h),(933,117,h+10.2),3.35,40)
    batch.turn('bottle',(933,117,h+10.2),(933,117,h+11.4),1.54,28)
    batch.turn('black',(933,117,h+11.4),(933,117,h+13.8),1.1,24)
    batch.box('black',(928.8,116.5,h+13.7),(933.7,117.5,h+14.5),.14)
    rings = [[(934+r*cos(i*pi/20),128+r*sin(i*pi/20),h+e) for i in range(40)]
             for r,e in ((3.05,0),(3.25,.25),(3.9,9.3),(3.8,9.46),(3.48,9.46),(3.37,9.3),(2.8,.85))]
    _skin(batch,*rings)
    batch.face('ceramic', rings[-1])
    for i, role in enumerate(('linen','sage')):
        low = top+i*3.1
        batch.box(role, (917+i,146+i,low), (943-i,169-i,low+3.1), .95)
        batch.box(role, (916.92+i,147+i,low+1.38), (917.4+i,168-i,low+1.64), .075)


def design():
    scene = fittings.geo.Design({})
    _counter(scene)
    _drawers(scene)
    _mirror(scene)
    _accessories(scene)
    return scene


def _edit_donor(u, objects, expected, content, metal):
    toilet = SPEC['toilet']['footprintMm']
    delta = _x((toilet['x0']+toilet['x1'])/2)-853.3
    require(abs(delta+20) < .001, 'Unexpected WC centre line')
    shift = {TOILET, 'Dom2 | Interior | Powder',
             *(f'DOM_{i:05}' for i in range(889,897)),
             *('Interior finish | PowderWC'+key for key in ('','Seat','Hinges','Water'))}
    # 897-900 were already retired in the hollow sanitary shell pass.
    retire = {'Interior finish | PowderBasin', 'Interior finish | PowderBasinWaste',
              'DOM_00903', 'DOM_00904', 'DOM_00905'}
    controls = {'DOM_00901', 'DOM_00902'}
    names = shift | retire | controls | {BASIN}
    rows = [(p, r['label'].split(' · ')[0]) for p, r in expected.items()]
    targets = [(p,n) for p,n in rows if n in names]
    require(len(targets) == len(names) and {n for _,n in targets} == names, 'Unexpected R29 WC inventory')
    data = json.loads((content/core.HIDDEN).read_bytes())
    boxes = {r['id']:r['nativeBoundsCm'] for r in data['objects']}
    vanity = boxes[BASIN]
    require(dist(vanity['min'], (920.2,28,-200)) < .001
            and dist(vanity['max'], (955.2,83,400)) < .001, 'Unexpected basin guard')
    x, X, y, Y, _, _ = _box('counter')
    sx, sy = (X-x)/35, (Y-y)/55
    for key, a, b in (('min',x,y), ('max',X,Y)):
        vanity[key][:2] = [a,b]
        boxes[TOILET][key][0] += delta
    tap = VANITY['tap']
    tx, ty, outlet, spout = _x(tap['x']), _y(tap['y']), _x(tap['outletX']), tap['spoutZ']/10
    hidden, moved = [], []
    for path, name in targets:
        actor, row = objects[path], expected[path]
        component = actor.get_component_by_class(u.StaticMeshComponent)
        part, = row['components']
        if name in retire:
            require('NO_COLLISION' in part['collision'] and part['visible'], 'Unexpected fixture '+name)
            actor.modify()
            component.modify()
            dom_exterior._invisible(actor,component)
            row['hidden'] = part['hiddenInGame'] = True
            part['visible'] = False
            part['renderFlags'] = dict.fromkeys(part['renderFlags'],False)
            hidden.append(path)
            continue
        pos, rot, scale = row['transform']
        require(rot == [0,0,0,1] and scale == [1,1,1] and row['transform'] == part['transform'],
                'Unexpected WC pivot '+name)
        if name in shift:
            pos = [pos[0]+delta, *pos[1:]]
        elif name == BASIN:
            # Source vertices predate the 7 cm east wall adjustment.
            pos = [x+(pos[0]-920.2)*sx, y+(pos[1]-28)*sy, pos[2]]
            scale = [sx,sy,1]
        else:
            # Keep both original DOM bindings. The trigger and water emitter
            # in BreziHomeInventory follow this spout rather than a proxy.
            component.modify()
            component.set_material(0,metal)
            part['materials'] = [metal.get_path_name()]
            if name == 'DOM_00901':
                pos = [pos[0]+tx-948.4, ty-55.5, spout-102]
            else:
                stretch = (tx+.8-(outlet-1))/14
                pos = [outlet-1+(pos[0]-935.2)*stretch, ty-55.5, spout+1.2-103]
                scale = [stretch,1,1]
        tools.pose(u,actor,row,pos,scale)
        if name in (BASIN,TOILET):
            mid, half, _ = u.SystemLibrary.get_component_bounds(component)
            for key, sign in (('min',-1),('max',1)):
                measured = [getattr(mid,k)+sign*getattr(half,k) for k in 'xyz']
                require(dist(measured,boxes[name][key]) < .02, 'Displaced WC walking envelope '+name)
        moved.append(path)
    tools.visual.save(content/core.HIDDEN,data)
    return hidden, moved


def _light(u, actors):
    x, _, y, Y, z, Z = _box('mirror')
    # The light faces into the wall. Limit the throw to the mirror perimeter.
    actor = actors.spawn_actor_from_class(u.RectLight,u.Vector(x+1.3,(y+Y)/2,(z+Z)/2),u.Rotator())
    actor.set_actor_label('Dom / WC / Podsvietenie zrkadla')
    actor.set_folder_path('Brezi/Interior/GuestWC')
    actor.set_editor_property('tags',[TAG, 'GuestWCLight=Mirror'])
    light = actor.get_component_by_class(u.RectLightComponent)
    light.set_mobility(u.ComponentMobility.MOVABLE)
    light.set_editor_property('intensity_units',u.LightUnits.LUMENS)
    light.set_source_width(Y-y-4)
    light.set_source_height(Z-z-4)
    light.set_intensity(260.)
    light.set_attenuation_radius(96.)
    for key,value in dict(use_temperature=True,temperature=3100.,cast_shadows=True,
                          volumetric_scattering_intensity=0.).items():
        light.set_editor_property(key,value)
    return actor.get_path_name()


def author(u, actors, expected, content, folder):
    plan = design()
    objects = {a.get_path_name():a for a in actors.get_all_level_actors()}
    shell, = [objects[p].get_component_by_class(u.StaticMeshComponent).get_editor_property('static_mesh')
              for p,r in expected.items() if r['label'].startswith('DOM_00199 · ')]
    paths = {m.split('.')[-1]:m for r in expected.values() for c in r['components']
             for m in c.get('materials',[]) if m}
    materials = {name:u.EditorAssetLibrary.load_asset(paths[name])
                 for name in {b.material for b in plan.parts.values()} - {MIRROR}}
    require(all(materials.values()), 'Missing WC surface')
    materials[MIRROR] = fittings.sibling('interior-review-service').authored_material(
        u, folder, MIRROR, (.88,.9,.89), .034, 1.)
    hidden, moved = _edit_donor(u,objects,expected,content,materials[BLACK])
    geometry, moving = {}, []
    for label, batch in plan.parts.items():
        key = label.removeprefix(fittings.BINDING).replace('-','_')
        material = materials[batch.material]
        mesh = fittings.create_mesh(u,folder,shell,key,batch,material)
        actor = fittings.spawn(u,actors,label,batch,mesh,material)
        actor.set_folder_path('Brezi/Interior/GuestWC')
        actor.set_editor_property('tags',[*map(str,actor.tags), TAG, 'GuestWCPart='+key])
        path = actor.get_path_name()
        if label.startswith(fittings.BINDING):
            moving.append(path)
        geometry[key] = dict(actor=path,mesh=mesh.get_path_name(),material=material.get_path_name(),
                             triangles=len(batch.tris),collision=batch.collision,
                             bounds=[[op(column) for column in zip(*batch.vertices)] for op in (min,max)])
    rows = json.loads((content/core.FITTINGS).read_bytes())
    require(not set(plan.entries).intersection(r['id'] for r in rows), 'Duplicate vanity drawer')
    tools.visual.save(content/core.FITTINGS, [*rows,*plan.entries.values()])
    return dict(hidden=hidden,moved=moved,geometry=geometry,moving=moving,lights=[_light(u,actors)],
                assets=[folder.removeprefix('/Game/')+'/'+MIRROR+'.uasset'],
                changedData=[core.HIDDEN,core.FITTINGS])
