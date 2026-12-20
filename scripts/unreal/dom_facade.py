"""West hopper for the R9 technical room. All coordinates in Unreal centimetres."""
import json
from math import dist

import dom_core as core
import dom_boiler_walking as walking

BODY_DX = walking.REAR[0]-core.AXIS
HOPPER_DX = BODY_DX-2*(264.2-200.5)
BUFFER_DY = (10800-core.SPEC['buffer']['centerYmm'])/10-core.TANK[1]
JACKET_KEYS = ('Steel','Graphite','Instruments')


def hardware_parts(base, records, unit=(0.,0.), buffer=(0.,0.), trim=12.35):
    """Bake tank and boiler at separate offsets in shared material batches."""
    h,boiler = base.hardware,base.boiler
    parts = {k:h.geometry.Part(k) for k in (*boiler.KEYS,'Brass')}
    atlas = base.visual.module('interior-textiles-utility-instruments.py').uv_rect
    h.boiler(parts,records,atlas)
    before = {k:(len(p.row['verticesCm']),len(p.row['indices'])) for k,p in parts.items()}
    start,end = h.feed_path(0.),h.feed_path(1.)
    h.hopper_and_drive(parts,records,lambda t:h.plus(start,h.scale(h.minus(end,start),t)))
    for k,p in parts.items():
        row = p.row
        first,offset = before[k]
        verts = row['verticesCm']
        # The display and front doors are never reflected. Only the feed assembly
        # changes handedness. Restore its outward winding on the baked surface.
        verts[:first] = [boiler.placed(boiler.BODY,v) for v in verts[:first]]
        verts[first:] = [boiler.placed(boiler.FEED,v) for v in verts[first:]]
        indices = row['indices']
        for j in range(offset,len(indices),3):
            indices[j+1],indices[j+2] = indices[j+2],indices[j+1]
    # Tank straps, dial and nozzle seals share the boiler material batches.
    stops = {k:len(p.row['verticesCm']) for k,p in parts.items()}
    h.tank(parts,records,atlas)
    del parts['Brass']  # R9 actor already has the correct pose.
    dx,dy,_,_ = core.PORT_ROTATION
    for k,p in parts.items():
        vertices = p.row['verticesCm']
        n = stops[k]
        if (len(vertices)>n) != (k in JACKET_KEYS):
            raise ValueError('Unexpected tank material '+k)
        vertices[:n] = [(x+unit[0],y+unit[1],z) for x,y,z in vertices[:n]]
        vertices[n:] = [(dx+.75**.5*x+.5*y+buffer[0],dy-.5*x+.75**.5*y+BUFFER_DY+buffer[1],z)
                        for x,y,z in vertices[n:]]
    parts['Connector'] = h.geometry.Part('Connector')
    boiler.flue.connector(h,parts['Connector'],walking.REAR[0]+unit[0],trim)
    tube = parts['Connector'].row['verticesCm']
    tube[:] = [(x,y+unit[1],z) for x,y,z in tube]
    return parts


def shift_proxies(document):
    """The proxy meshes switch to identity in the original layout."""
    result = {}
    for item in document['objects']:
        key = item['id']
        if key not in walking.OFFSETS_CM:
            continue
        box = item['nativeBoundsCm']
        expected,delta = {
            'COLL_2218509183f0a718e00e': (1111.1,BODY_DX),
            'COLL_8750659d5166d0369a36': (1124.5,BODY_DX),
            'COLL_f9a4e922db0463a5268d': (1168.5,HOPPER_DX),
        }[key]
        if key in result or abs(box['min'][0]-expected)>.001:
            raise ValueError('Unexpected R9 collision '+key)
        for corner in box.values():
            corner[0] += delta
        result[key] = box
    if result.keys()!=walking.OFFSETS_CM.keys():
        raise ValueError('Missing R9 technical room collision')
    return result


def relocate(u, expected, base, scene):
    transform = base.visual.module('performance-optimize.py').transform
    moved = {'units':[], 'proxies':[]}
    for path,row in expected.items():
        label = row['label']
        if core.TAG+'Unit' in row['tags']:
            group = 'units'
        elif core.TAG+'Proxy' in row['tags'] and label.split(' · ')[0] in walking.OFFSETS_CM:
            group = 'proxies'
        else:
            continue
        part, = row['components']
        pos,rot,scale = row['transform']
        pose = base.boiler.pose_for(label)
        base.require(pose and row['transform']==part['transform'] and pos==[935.,1272.,0.]
                     and abs(rot[2]+.5**.5)<.00001 and abs(rot[3]-.5**.5)<.00001
                     and scale==[1,1,1], 'Unexpected R9 placement '+label)
        dx,dy,sign = pose
        actor = scene[path]
        actor.modify()
        ok = actor.set_actor_location(u.Vector(dx,dy,0.), False, True)
        if sign < 0:
            actor.set_actor_scale3d(u.Vector(1.,sign,1.))
        actual = transform(actor.get_actor_transform())
        # UE normalizes the quaternion when mirroring the auger and its motor.
        rotation_ok = dist(actual[1],rot)<1e-8 if sign<0 else actual[1]==rot
        base.require(ok and dist(actual[0],(dx,dy,0.))<.001 and rotation_ok
                     and actual[2]==[1,sign,1], 'Unexpected facade equipment placement '+label)
        row['transform'] = part['transform'] = actual
        moved[group].append(path)
    base.require(len(moved['units'])==49 and len(moved['proxies'])==3, 'Incomplete facade equipment')
    return {key:sorted(value) for key,value in moved.items()}


def replace(u, expected, base, scene, out):
    h = base.hardware
    ns = base.visual.NAMESPACE+'/Dom2/Facade'
    records = h.service.source_records(json.loads((out/'geometry/scene.json').read_bytes()))
    parts = hardware_parts(base,records)
    glb, meta = h.export_hardware(out,parts)
    meshes = h.geometry.import_geometry(u,ns,glb,meta)
    components = {}
    for key in parts:
        path, = [p for p,r in expected.items() if core.TAG+'Wall' in r['tags'] and
                 ('BoilerPart=Connector' in r['tags'] if key=='Connector' else r['label']=='Heating B | '+key)]
        components[key] = scene[path].get_component_by_class(u.StaticMeshComponent)
        meta[key]['actor'] = path
    materials = {key:c.get_material(0) for key,c in components.items()}
    lods = h.finish_meshes(u,meshes,materials,meta)
    for key,c in components.items():
        path = meta[key]['actor']
        part, = expected[path]['components']
        mesh = meshes[key].get_path_name()
        source = base.visual.NAMESPACE+('/Dom2/West/' if key in JACKET_KEYS else '/Dom2/Core/')
        base.require(part['mesh'].startswith(source) and part['mesh'].replace(source,ns+'/')==mesh
                     and c.get_editor_property('static_mesh').get_num_triangles(0)==meta[key]['triangles'],
                     'Unexpected R9 hardware '+key)
        c.modify()
        base.require(c.set_static_mesh(meshes[key]), 'Cannot replace '+key)
        part['mesh'] = mesh
        meta[key].update(mesh=mesh,lods=lods[key])
    return meta


def apply(u, actors, expected, base, out, content):
    scene = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    path = content/core.HIDDEN
    hidden = json.loads(path.read_bytes())
    bounds = shift_proxies(hidden)
    moved = relocate(u,expected,base,scene)
    geometry = replace(u,expected,base,scene,out)
    base.visual.save(path,hidden)
    return dict(**moved,geometry=geometry,hidden=bounds)
