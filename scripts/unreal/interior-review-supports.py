"""Seat the office printer on its shelf and connect the two brass reading lights to masonry."""
from importlib import util
import json
import math
from pathlib import Path
import re


def sibling(name):
    spec = util.spec_from_file_location(name.replace('-', '_'), Path(__file__).with_name(name+'.py'))
    value = util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


native = sibling('garden-greenhouse-beds')
slab = sibling('garden-gate-cabinet-geometry').slab
require = native.require
TAG = 'BreziPrivateFixtureSupports'
IDS = {'PrinterShell':1343, 'PrinterExit':1344, 'PrinterScreen':1345, 'PrinterPaper':1346}


def bounds(record):
    a,b = record['boundsMm']['min'],record['boundsMm']['max']
    return (a[0]/10,-b[1]/10,a[2]/10),(b[0]/10,-a[1]/10,b[2]/10)


def center(box):
    return [(lo+hi)*.5 for lo,hi in zip(*box)]


def mount(part, wall, lamp):
    lb,lt = bounds(lamp)
    wall_x = bounds(wall)[1][0]
    _,y,z = center((lb,lt))
    require(abs(lb[0]-wall_x-5.5)<.01, 'Lamp/wall support gap changed')
    rings = []
    for x,r in ((wall_x,4.15),(wall_x+.12,4.25),(wall_x+.51,4.25),(wall_x+.68,4.06),
                (wall_x+.68,1.78),(wall_x+.86,1.65),(lb[0]-.25,1.65),(lb[0]+.12,1.86)):
        rings.append([(x,y+r*math.cos(i*math.tau/32),z+r*math.sin(i*math.tau/32)) for i in range(32)])
    for a,b in zip(rings,rings[1:]):
        # Unwrap each turned band circumferentially. Axial and radial
        # changes both contribute to V, including the flat flange face.
        # Duplicate the closing vertex so the texture seam has real UV area.
        width=math.dist(a[0],b[0])
        vertices=a+[a[0]]+b+[b[0]]
        uvs=[(i/32.,v) for v in (0.,width/12.) for i in range(33)]
        faces=[(i,i+1,34+i,33+i) for i in range(32)]
        part.surface(vertices,faces,uvs)
    part.face(list(reversed(rings[0])))
    part.face(rings[-1])
    return dict(wallFaceCm=wall_x,bodyStartCm=lb[0],flangeFaceCm=rings[0][0][0],stemEndCm=rings[-1][0][0])


def prepare(output, records):
    parts = {n:native.Part('Interior'+n) for n in [*IDS,'ReadingMounts']}
    mounts = [mount(parts['ReadingMounts'],records[wall],records[light]) for wall,light in ((533,1189),(534,1193))]
    lo,hi = bounds(records[1343])
    shelf = bounds(records[1338])[1][2]
    delta = shelf-lo[2]
    require(abs(delta+8.4)<.01, 'Office printer support gap changed')
    exit_lo, exit_hi = bounds(records[1344])
    x0,y0,_ = lo
    x1,y1,_ = hi
    z0 = shelf
    z1 = hi[2]+delta
    ey0,ey1 = exit_lo[1],exit_hi[1]
    ez0,ez1 = exit_lo[2]+delta,exit_hi[2]+delta
    # An inset foot contacts the shelf. Recessed joints distinguish the
    # retractable cassette, chassis and hinged scanner lid in grazing light.
    shell = parts['PrinterShell']
    slab(shell,x0+1.,x1-.8,y0+.85,y1-.85,z0,z0+.87,.56,.10)
    slab(shell,x0+.15,x1,y0,y1,z0+.87,ez0,.74,.15)
    # Leave an actual 30 cm opening between the two side cheeks.
    for left,right in ((y0,ey0),(ey1,y1)):
        slab(shell,x0,x1,left,right,ez0,ez1,.42,.12)
    slab(shell,x0,x1,y0,y1,ez1,z1-1.46,.77,.16)
    slab(shell,x0+.53,x1-.27,y0+.52,y1-.52,z1-1.46,z1-1.16,.24,.05)
    slab(shell,x0+.08,x1-.06,y0+.07,y1-.07,z1-1.16,z1,.79,.16)
    # Satin-black discharge tray continues into the dark rear of the slot.
    # The unprinted page rests directly on the tray.
    tray = parts['PrinterExit']
    tray_top = ez0+.19
    sheet_lo,sheet_hi = bounds(records[1346])
    slab(tray,sheet_lo[0]-.37,x0+6.3,ey0+.1,ey1-.1,ez0+.02,tray_top,.38,.045)
    slab(tray,x0+6.3,x0+6.7,ey0+.02,ey1-.02,ez0+.02,ez1-.02,.15,.035)
    slab(parts['PrinterPaper'],sheet_lo[0],sheet_hi[0],sheet_lo[1],sheet_hi[1],
         tray_top,tray_top+.075,.10,.016)
    panel_lo,panel_hi = bounds(records[1345])
    slab(parts['PrinterScreen'],panel_lo[0],panel_hi[0]+.17,panel_lo[1],panel_hi[1],
         panel_lo[2]+delta,panel_hi[2]+delta,.31,.065)
    rows = {}
    for name,part in parts.items():
        pts = part.row['verticesCm']
        rows[name] = dict(id=part.row['id']+'_LOD0',triangles=len(part.row['indices'])//3,
                          bounds=[[op(p[d] for p in pts) for d in range(3)] for op in (min,max)])
    folder=Path(output)/'assets'/'private-fixture-supports'
    folder.mkdir(parents=True,exist_ok=True)
    glb=folder/'PrivateFixtures.glb'
    sibling('rural-import').write_glb(glb,{'meshes':[p.row for p in parts.values()]})
    return glb,rows,dict(shelfTopCm=shelf, printerFootCm=rows['PrinterShell']['bounds'][0][2],
                         printerOffsetCm=delta,trayTopCm=tray_top,paperBaseCm=rows['PrinterPaper']['bounds'][0][2],
                         mounts=mounts)


def apply(u,actors,output,namespace):
    folder=namespace+'/Supports'
    scene=json.loads((Path(output)/'geometry/scene.json').read_text())
    require(scene['activeDesign']==dict(variant='C',heatingLayout='B',livingLayout='B'),'Expected C/B/B')
    records={int(o['id'][4:]):o for o in scene['objects'] if o['enabled']}
    glb,rows,contacts=prepare(output,records)
    meshes=native.import_geometry(u,folder,glb,rows)
    sources={}
    for a in actors.get_all_level_actors():
        match=re.match(r'DOM_(\d{5}) · ',a.get_actor_label())
        if match and int(match[1]) in {*IDS.values(),1189}:
            c=a.get_component_by_class(u.StaticMeshComponent)
            require(c and c.get_editor_property('render_in_main_pass') and c.get_num_materials()==1,
                    'Missing original private fixture: '+match[0])
            sources[int(match[1])]=(a,c)
    report=dict(bindings=[],renderChanges=[],addedActors=[],fixtures={},contacts=contacts)
    for name,ident in {**IDS,'ReadingMounts':1189}.items():
        owner,c=sources[ident]
        material=c.get_material(0)
        mesh=meshes[name]
        mesh.set_material(0,material)
        mesh.set_editor_property('has_navigation_data',False)
        require(u.EditorAssetLibrary.save_loaded_asset(mesh,False),'Cannot save fixture '+name)
        if name=='ReadingMounts':
            owner=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator())
            owner.set_actor_label('Interior finish | Brass reading light wall mounts')
            owner.set_editor_property('tags',['BreziVisualUpgrade20261008',TAG])
            owner.set_folder_path('Brezi/Interior/Private')
            c=owner.get_component_by_class(u.StaticMeshComponent)
            c.set_mobility(u.ComponentMobility.STATIC)
            c.set_collision_profile_name('NoCollision')
            c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
            c.set_editor_property('can_ever_affect_navigation',False)
            c.set_editor_property('generate_overlap_events',False)
            report['addedActors'].append(owner.get_path_name())
        else:
            require(c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Printer unexpectedly collidable')
            old=c.get_editor_property('static_mesh')
            report['renderChanges'].append(dict(actor=owner.get_path_name(),component=c.get_path_name(),
                before={'mesh':old.get_path_name()},after={'mesh':mesh.get_path_name()}))
        require(c.set_static_mesh(mesh),'Unable to bind '+name)
        c.set_material(0,material)
        report['fixtures'][name]=dict(actor=owner.get_path_name(),component=c.get_path_name(),material=material.get_path_name(),
                                      mesh=mesh.get_path_name(),**rows[name])
    return report


def verify(u,actors,report):
    by_path={a.get_path_name():a for a in actors.get_all_level_actors()}
    for name,r in report['fixtures'].items():
        c=by_path[r['actor']].get_component_by_class(u.StaticMeshComponent)
        mesh=c.get_editor_property('static_mesh')
        require(mesh.get_path_name()==r['mesh'] and c.get_material(0).get_path_name()==r['material']
                and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Incorrect saved '+name)
        box=mesh.get_bounding_box()
        require(all(abs(x-y)<.08 for f,ref in zip((box.min,box.max),r['bounds'])
                    for x,y in zip((f.x,f.y,f.z),ref)),'Saved fixture bounds mismatch: '+name)
        if name=='ReadingMounts':
            require(not c.get_editor_property('can_ever_affect_navigation'),'Reading mounts affect navigation')
    contacts=report['contacts']
    require(abs(contacts['shelfTopCm']-contacts['printerFootCm'])<.01
            and abs(contacts['paperBaseCm']-contacts['trayTopCm'])<.01,'Printer support mismatch')
    require(all(abs(m['wallFaceCm']-m['flangeFaceCm'])<.01 and .1<=m['stemEndCm']-m['bodyStartCm']<=.13
                for m in contacts['mounts']), 'Reading lamp mounting gap')
    return dict(fixtures=len(report['fixtures']),renderersAdded=1,**contacts)
