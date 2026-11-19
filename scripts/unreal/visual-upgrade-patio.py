"""Shape the actual visible patio cushions and soften their metal leg edges.

Hidden DOM donors and every existing collider stay intact. Current PH visuals
are selected explicitly where prior rounds already replaced the raw boxes.
New meshes/materials live under Patio; the master owns save/reload and imagery.
"""
import copy
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import re

OWNER = 'scripts/unreal/visual-upgrade-patio.py'
TAG = 'BreziVisualUpgrade20261008'
MATERIAL_TAG = 'BreziVisualUpgradePatio:'
FLAGS = ('render_in_main_pass', 'render_in_depth_pass', 'cast_shadow',
         'visible_in_ray_tracing', 'affect_distance_field_lighting', 'affect_dynamic_indirect_lighting')


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def helper(filename):
    spec = importlib.util.spec_from_file_location('patio_' + filename.replace('-', '_'), Path(__file__).with_name(filename))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


T = helper('visual-upgrade-textiles.py')
I = helper('visual-upgrade-interior.py')
bounds = T.bounds

# Angles and semantics come from buildGardenFurniture in babylon-scene.ts.
# They describe its already baked native geometry, never an actor transform.
CUSHIONS = {
    'DOM_02003': ('Záhradné kreslo 1 · ilustračný koncept', 'real-fabric', -.12, 0., 2, 'seat', 3.5, 1.4),
    'DOM_02004': ('Operadlo záhradného kresla 1', 'real-fabric', -.12, -.32, 1, 'back', 3.2, 1.2),
    'DOM_02009': ('Záhradné kreslo 2 · ilustračný koncept', 'real-fabric', .16, 0., 2, 'seat', 3.5, 1.4),
    'DOM_02010': ('Operadlo záhradného kresla 2', 'real-fabric', .16, -.32, 1, 'back', 3.2, 1.2),
    'DOM_02015': ('Lounge pohovka · sedák · ilustračný koncept', 'real-upholstery-dark', 0., 0., 2, 'seat', 6., 2.2),
    'DOM_02016': ('Lounge pohovka · podnož', 'real-fabric', 0., 0., 2, 'support', .2, 0.),
    'DOM_02017': ('Lounge pohovka · operadlo', 'real-upholstery-dark', 0., 0., 1, 'back', 5., 1.6),
    'DOM_02018': ('Lounge ležadlo · ilustračný koncept', 'real-upholstery-dark', .08, 0., 2, 'seat', 5.5, 2.0),
    'DOM_02019': ('Lounge ležadlo · opierka', 'real-upholstery-dark', .08, .62, 2, 'back', 3.4, 1.2),
}
LEGS = {f'DOM_{n:05d}': f'Noha kresla {1 if n < 2009 else 2}' for n in (2005, 2006, 2007, 2008, 2011, 2012, 2013, 2014)}
PH_IDS = set(CUSHIONS) - {'DOM_02003', 'DOM_02009'}
SOURCE_SIZE_CM = {
    'DOM_02003':[62.,70.,10.], 'DOM_02004':[62.,9.,52.],
    'DOM_02009':[62.,70.,10.], 'DOM_02010':[62.,9.,52.],
    'DOM_02015':[180.,85.,24.], 'DOM_02016':[178.,87.,5.],
    'DOM_02017':[180.,16.,40.], 'DOM_02018':[75.,165.,22.], 'DOM_02019':[75.,42.,10.],
}


def selected_scene(scene):
    by_id = {r['id']: r for r in scene['objects']}
    result = {}
    for identity, config in CUSHIONS.items():
        record = by_id.get(identity)
        require(record and record['name'] == config[0] and record['group'] == 'Interior'
                and record['materialNames'] == [config[1]] and record['enabled']
                and not any(record.get('metadata', {}).get(k) for k in
                            ('doorId', 'doorMotion', 'walkSurface', 'dynamicCameraOccluder')),
                'Patio cushion source semantic contract changed: ' + identity)
        result[identity] = record
    for identity, name in LEGS.items():
        record = by_id.get(identity)
        require(record and record['name'] == name and record['group'] == 'Windows'
                and record['materialNames'] == ['real-glass-frame'] and record['triangles'] == 12,
                'Patio metal leg semantic contract changed: ' + identity)
        result[identity] = record
    return result


def frame_axes(rotation, tilt):
    """Source Babylon angles become negative Z/X in the baked native axes.

    Verified against exported OBJ vertices: all nine oriented widths/depths/
    heights recover the source box dimensions, including both tilted backs.
    """
    rotation, tilt = -rotation, -tilt
    c, s, ct, st = math.cos(rotation), math.sin(rotation), math.cos(tilt), math.sin(tilt)
    return [[c, s, 0.], [-s*ct, c*ct, st], [s*st, -c*st, ct]]


def shaped_points(points, envelope, identity):
    """Round corners and crown/crease upholstery within its existing envelope."""
    _, _, rotation, tilt, pad_axis, kind, radius, compression = CUSHIONS[identity]
    axes = frame_axes(rotation, tilt)
    center = [(a+b)/2 for a, b in zip(*envelope)]
    projected = [[sum((x-c)*a for x, c, a in zip(p, center, axis)) for axis in axes] for p in points]
    qlo = [min(p[i] for p in projected) for i in range(3)]
    qhi = [max(p[i] for p in projected) for i in range(3)]
    qcenter = [(a+b)/2 for a, b in zip(qlo, qhi)]
    half = [(b-a)/2 for a, b in zip(qlo, qhi)]
    require(min(half) > 1.5 and max(half) < 110, 'Unexpected patio cushion oriented dimensions')
    require(max(abs(2*h-size) for h,size in zip(half,SOURCE_SIZE_CM[identity]))<1.2,
            'Patio baked oriented axes/dimensions differ from the source furniture: '+identity)
    radius = min(radius, min(half)*.82)
    tangents = [i for i in range(3) if i != pad_axis]
    phase = (int(identity[4:])*.61803398875) % 1
    changed, distances, rounded_count = [], [], 0
    for p, projected_point in zip(points, projected):
        q = [v-c for v, c in zip(projected_point, qcenter)]
        inner = [max(-h+radius, min(h-radius, v)) for v, h in zip(q, half)]
        corner = [v-c for v, c in zip(q, inner)]
        length = math.sqrt(sum(v*v for v in corner))
        if length > radius:
            q = [c+v*radius/length for c, v in zip(inner, corner)]
            rounded_count += 1
        if compression and q[pad_axis] > 0:
            u, v = [max(-1., min(1., q[i]/half[i])) for i in tangents]
            taper = max(0., (1-u*u)*(1-v*v))
            front = max(0., (q[pad_axis]/half[pad_axis]-.3)/.7)**2
            pressure = math.exp(-((u-.08)/.38)**2-((v+.06)/.48)**2)
            crease = .18 * math.sin((u*half[tangents[0]]/18 + .14*math.sin(v*4)+phase)*2*math.pi)
            secondary = .08 * math.sin((v*half[tangents[1]]/13+.27*phase)*2*math.pi)
            inward = compression * (.42*(1-taper)+.72*pressure) + taper*(crease+secondary)
            # Restrict creases to inward compression; contact/support stays put.
            q[pad_axis] -= max(0., inward)*front
        local = [q[i]+qcenter[i] for i in range(3)]
        result = [center[j]+sum(local[i]*axes[i][j] for i in range(3)) for j in range(3)]
        result = [max(a, min(b, x)) for x, a, b in zip(result, *envelope)]
        distances.append(math.sqrt(sum((a-b)**2 for a, b in zip(result, p))))
        changed.append(tuple(result))
    require(all(all(a-1e-6 <= x <= b+1e-6 for x, a, b in zip(p, *envelope)) for p in changed),
            'Patio shaping escaped source bounds')
    return changed, {'orientedAxes': axes, 'orientedSizeCm': [v*2 for v in half],
        'cornerRadiusCm': radius, 'frontCompressionCm': compression, 'roundedVertices': rounded_count,
        'changedVertices': sum(v > .005 for v in distances), 'maxDisplacementMm': max(distances)*10,
        'meanDisplacementMm': sum(distances)*10/len(distances), 'supportBackFacePreserved': True}


WEAVE_CODE = '''float3 n=normalize(GeometricNormal),a=abs(n),T,V;
if(a.x>=a.y&&a.x>=a.z){T=float3(0,-sign(n.x),0);V=float3(0,0,-1);}
else if(a.y>=a.z){T=float3(sign(n.y),0,0);V=float3(0,0,-1);}
else{T=float3(0,sign(n.z),0);V=float3(-1,0,0);}
float3 local=Position-BoundsCenter;
float2 q=float2(dot(local,T)/.085,dot(local,V)/.105);
float2 filter=exp(-19.7392088*fwidth(q)*fwidth(q));
float2 thread=sin(q*6.28318530718)*filter;
float macro=sin(dot(local,float3(.09,.13,.05)))*sin(dot(local,float3(-.07,.04,.11)));
return float4(thread,macro,0);'''
WEAVE_COLOR = 'return Source*(1.+Signal.z*.017+Signal.x*Signal.y*.006);'
WEAVE_ROUGH = 'return clamp(Source+.020+Signal.z*.012+Signal.x*Signal.y*.018,.76,.96);'
WEAVE_NORMAL = '''float3 n=normalize(GeometricNormal),a=abs(n),T,V;
if(a.x>=a.y&&a.x>=a.z){T=float3(0,-sign(n.x),0);V=float3(0,0,-1);}
else if(a.y>=a.z){T=float3(sign(n.y),0,0);V=float3(0,0,-1);}
else{T=float3(0,sign(n.z),0);V=float3(-1,0,0);}
return normalize(lerp(n,normalize(Source),.58)+T*Signal.x*.013+V*Signal.y*.009);'''


def woven_material(u, source, namespace):
    lib, assets = u.MaterialEditingLibrary, u.EditorAssetLibrary
    before = I.graph_snapshot(u, source)
    require(before['flags']['use_material_attributes'] and not before['flags']['tangent_space_normal']
            and source.get_editor_property('shading_model') == u.MaterialShadingModel.MSM_CLOTH,
            'Patio source must be the retained scanned world-normal Cloth material')
    old_attr = I.role_node(u, source, 'BreziPhotorealInterior:cloth-attributes', 'MaterialExpressionMakeMaterialAttributes')
    require(before['roots']['MATERIAL_ATTRIBUTES'][0] == old_attr.get_name(), 'Patio source Cloth attributes are inactive')
    digest = hashlib.sha256(json.dumps({'source': source.get_path_name(), 'graph': before}, sort_keys=True).encode()).hexdigest()[:16]
    path = namespace + '/Patio/Materials/M_Woven_' + digest
    require(not assets.does_asset_exist(path), 'Use fresh patio material namespace')
    material = assets.duplicate_asset(source.get_path_name(), path)
    require(material and I.graph_snapshot(u, material) == before, 'Patio material clone differs')
    attr = I.role_node(u, material, 'BreziPhotorealInterior:cloth-attributes')
    pins = list(lib.get_material_expression_input_names(attr))
    origins = list(lib.get_inputs_for_material_expression(material, attr))
    require(len(pins) == len(origins), 'Patio Cloth attribute readback differs')
    inputs = {str(pin): (origin, str(lib.get_input_node_output_name_for_material_expression(attr, origin)))
              for pin, origin in zip(pins, origins) if origin}
    def find(name):
        found = [key for key in inputs if I.normalize(key) == I.normalize(name)]
        require(len(found) == 1, 'Patio Cloth attribute missing: ' + name)
        return found[0]
    for name in ('BaseColor', 'Normal', 'Roughness'):
        find(name)
    serial = 0
    def node(role, cls, **props):
        nonlocal serial
        serial += 1
        value = lib.create_material_expression(material, cls, -950, serial*110)
        require(value is not None, 'Cannot create patio expression')
        value.set_editor_property('desc', MATERIAL_TAG+f'{serial:03d}:'+role)
        for key, item in props.items():
            value.set_editor_property(key, item)
        return value
    def channel(name):
        return '' if name == 'None' else name
    def custom(role, code, values, width):
        custom_inputs = []
        for name in values:
            pin = u.CustomInput(); pin.set_editor_property('input_name', name); custom_inputs.append(pin)
        value = node(role, u.MaterialExpressionCustom, code=code, description=MATERIAL_TAG+role,
                     inputs=custom_inputs, output_type=getattr(u.CustomMaterialOutputType, 'CMOT_FLOAT'+str(width)))
        for name, (origin, output) in values.items():
            require(lib.connect_material_expressions(origin, channel(output), value, name), 'Patio input connection failed')
        return value
    pos = node('metric-position', u.MaterialExpressionWorldPosition)
    center = node('per-cushion-bounds-center', u.MaterialExpressionObjectPositionWS)
    geo = node('shaped-surface-normal', u.MaterialExpressionVertexNormalWS)
    signal = custom('filtered-metric-woven-yarn', WEAVE_CODE,
                    {'Position': (pos,''), 'BoundsCenter': (center,''), 'GeometricNormal': (geo,'')}, 4)
    for name, code, width in (('BaseColor', WEAVE_COLOR, 3), ('Roughness', WEAVE_ROUGH, 1), ('Normal', WEAVE_NORMAL, 3)):
        key = find(name)
        values = {'Source': inputs[key], 'Signal': (signal,'')}
        if name == 'Normal': values['GeometricNormal'] = (geo,'')
        inputs[key] = (custom('retained-scan-'+name, code, values, width),'')
    new_attr = node('retained-cloth-attributes-with-woven-finish', u.MaterialExpressionMakeMaterialAttributes)
    for pin, (origin, output) in inputs.items():
        require(lib.connect_material_expressions(origin, channel(output), new_attr, pin), 'Patio Cloth pin transfer failed: '+pin)
    require(lib.connect_material_property(new_attr, '', u.MaterialProperty.MP_MATERIAL_ATTRIBUTES), 'Patio Cloth root failed')
    errors = list(lib.recompile_material(material))
    require(not errors, 'Patio woven shader failed: '+str(errors))
    after = I.graph_snapshot(u, material)
    old_nodes = {n['name']:n for n in before['nodes']}
    added = [n for n in after['nodes'] if n['name'] not in old_nodes]
    require(len(added) == 8 and all(n['role'].startswith(MATERIAL_TAG) for n in added)
            and len({n['role'] for n in added}) == len(added), 'Patio material node ownership differs')
    expected = copy.deepcopy(before)
    expected['nodes'] = sorted(before['nodes']+added,key=lambda n:n['name'])
    expected['roots']['MATERIAL_ATTRIBUTES'] = after['roots']['MATERIAL_ATTRIBUTES']
    require(after == expected, 'Patio changed a retained scan node, UV, root or material flag')
    recipe = {'kind':'retained-scan-outdoor-woven-cloth','yarnPeriodMm':[.85,1.05],
              'filter':'Gaussian fwidth integration','retainedScanNormalBlend':.58,
              'roughnessLimits':[.76,.96],'existingPaletteAndTextureUvsRetained':True,
              'originalClothMaskAndFuzzRetained':True,'measuredProduct':False}
    assets.set_metadata_tag(material,'BreziGeneratedBy',OWNER)
    assets.set_metadata_tag(material,'BreziVisualUpgradePatioRecipe',json.dumps(recipe,sort_keys=True))
    require(assets.save_loaded_asset(material,only_if_is_dirty=False),'Patio material save failed')
    require(I.graph_snapshot(u,source)==before,'Patio altered source material')
    return material, {'asset':material.get_path_name(),'before':source.get_path_name(),'recipe':recipe,
        'sourceGraph':before,'graph':after,'nodeDelta':{'preservedNodes':len(before['nodes']),
        'addedNodes':[n['name'] for n in added],'addedDescriptions':[n['role'] for n in added],
        'changedRoots':['MATERIAL_ATTRIBUTES'],'sourceNodesUnchanged':True}}


def apply(u, actors, output, namespace='/Game/Brezi/VisualUpgrade'):
    require(namespace.startswith('/Game/Brezi/VisualUpgrade') and '..' not in namespace,'Patio namespace escaped')
    scene, scene_path, scene_sha = T.scene_input(output)
    selected = selected_scene(scene)
    assets = u.EditorAssetLibrary
    targets = {}
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if (isinstance(c,u.InstancedStaticMeshComponent) or not c.is_visible() or c.get_editor_property('hidden_in_game')
                    or not c.get_editor_property('render_in_main_pass') or c.get_editor_property('mobility') != u.ComponentMobility.STATIC):
                continue
            mesh = c.get_editor_property('static_mesh')
            if not mesh: continue
            identities = set(re.findall(r'DOM_\d{5}',actor.get_actor_label()+' '+mesh.get_name()+' '+str(actor.tags)))
            if len(identities)!=1 or next(iter(identities)) not in selected: continue
            identity = next(iter(identities))
            require(identity not in targets and c.get_num_materials()==1,'Duplicate/compound patio visual')
            expected_prefix = '/Game/Brezi/Photoreal/Geometry/photoreal-details/StaticMeshes/PH_' if identity in PH_IDS else '/Game/Brezi/Geometry/brezi-twin/StaticMeshes/'
            require(mesh.get_path_name()==expected_prefix+identity+'.'+('PH_' if identity in PH_IDS else '')+identity,
                    'Patio active visual has an unreviewed geometry donor: '+identity)
            record = selected[identity]
            original_bounds = bounds(mesh)
            lo,hi=record['boundsMm']['min'],record['boundsMm']['max']
            reference=[[lo[0]/10,-hi[1]/10,lo[2]/10],[hi[0]/10,-lo[1]/10,hi[2]/10]]
            require(max(abs(a-b) for aa,bb in zip(reference,original_bounds) for a,b in zip(aa,bb))<.5,
                    'Patio visual moved beyond the source envelope: '+identity)
            scale=c.get_world_transform().scale3d
            require(max(abs(getattr(scale,k)-1) for k in 'xyz')<.0001,'Patio visuals must retain physical cm scale')
            require(c.get_material(0),'Patio material missing')
            envelope=[[max(a,b) for a,b in zip(reference[0],original_bounds[0])],
                      [min(a,b) for a,b in zip(reference[1],original_bounds[1])]]
            targets[identity]=(actor,c,mesh,original_bounds,envelope)
    require(set(targets)==set(selected),'Patio live coverage incomplete: '+str(sorted(set(selected)-set(targets))))
    report={'schemaVersion':1,'owner':OWNER,'kind':'shaped-patio-upholstery-and-metal-legs','status':'authored-reload-pending',
            'sceneSha256':scene_sha,'scenePath':str(scene_path),'bindings':[],'materials':[],
            'renderChanges':[],'addedActors':[],'meshes':[],'preservedVisuals':[],
            'collisionModified':False,'placementModified':False,
            'limits':['Soft upholstery is authored inside retained source/native envelopes, not a purchased product.',
                      'Support cloth remains cloth; existing chair legs remain anthracite metal.',
                      'Native save/reload, matched imagery and performance are caller acceptance gates.']}
    clones={}
    for identity in sorted(CUSHIONS):
        source=targets[identity][1].get_material(0)
        if source.get_path_name() not in clones:
            material,entry=woven_material(u,source,namespace)
            clones[source.get_path_name()]=material;report['materials'].append(entry)
    require(len(clones)==2,'Expected the retained light and graphite patio Cloth sources')
    for identity in sorted(targets):
        actor,c,original,before,envelope=targets[identity]
        source_material=c.get_material(0)
        material=clones[source_material.get_path_name()] if identity in CUSHIONS else source_material
        if identity == 'DOM_02016':
            # Existing PH support already has a 12 mm soft bevel. Replacing it
            # with a 2 mm edge would sharpen the source rather than improve it.
            c.set_material(0,material)
            report['bindings'].append({'actor':actor.get_path_name(),'component':c.get_path_name(),'componentName':c.get_name(),
                'slot':0,'before':source_material.get_path_name(),'after':material.get_path_name(),'sourceId':identity})
            report['preservedVisuals'].append({'id':identity,'actor':actor.get_path_name(),'component':c.get_path_name(),
                'mesh':original.get_path_name(),'material':material.get_path_name(),'boundsCm':before,
                'reason':'Existing PH upholstered support soft-bevel geometry retained; only woven finish upgraded'})
            continue
        dynamic=u.DynamicMesh()
        _,outcome=u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(original,dynamic,u.GeometryScriptCopyMeshFromAssetOptions(),u.GeometryScriptMeshReadLOD(),False)
        require(outcome==u.GeometryScriptOutcomePins.SUCCESS,'Cannot read patio mesh')
        u.GeometryScript_MeshRepair.weld_mesh_edges(dynamic,u.GeometryScriptWeldEdgesOptions(tolerance=.0001,only_unique_pairs=True))
        delta={}
        if identity in CUSHIONS:
            if original.get_num_triangles(0)<1500:
                u.GeometryScript_MeshSubdivide.apply_uniform_tessellation(dynamic,4)
            u.GeometryScript_MeshRepair.compact_mesh(dynamic)
            _,vector_list,gaps=u.GeometryScript_MeshQueries.get_all_vertex_positions(dynamic,False)
            require(not gaps,'Patio vertex ID gaps')
            vectors=list(u.GeometryScript_List.convert_vector_list_to_array(vector_list))
            points=[(v.x,v.y,v.z) for v in vectors]
            require(500<len(points)<100000,'Patio cushion density exceeds budget')
            shaped,delta=shaped_points(points,envelope,identity)
            require(delta['changedVertices']>100 and delta['maxDisplacementMm']>(.2 if CUSHIONS[identity][5]=='support' else 4),
                    'Patio geometry change is not substantial: '+identity)
            require(delta['maxDisplacementMm']<70,'Patio deformation radius exceeded')
            positions=u.GeometryScript_List.convert_array_to_vector_list([u.Vector(*p) for p in shaped])
            u.GeometryScript_MeshEdits.set_all_mesh_vertex_positions(dynamic,positions)
        else:
            _,selection=u.GeometryScript_MeshSelection.select_mesh_sharp_edges(dynamic,80.)
            _,edge_count=u.GeometryScript_MeshSelection.get_mesh_unique_selection_info(dynamic,selection)
            require(edge_count>0,'Patio metal leg has no reviewed hard edges')
            u.GeometryScript_MeshModeling.apply_mesh_bevel_edge_selection(dynamic,selection,
                u.GeometryScriptMeshBevelSelectionOptions(bevel_distance=.2,infer_material_id=True,subdivisions=3,round_weight=1.))
            delta={'cornerRadiusCm':.2,'sharpEdges':edge_count}
        u.GeometryScript_Normals.compute_split_normals(dynamic,u.GeometryScriptSplitNormalsOptions(opening_angle_deg=60.),u.GeometryScriptCalculateNormalsOptions())
        path=namespace+'/Patio/Geometry/SM_Shaped_'+identity
        require(not assets.does_asset_exist(path),'Fresh patio mesh package required')
        mesh=assets.duplicate_asset(original.get_path_name().split('.')[0],path)
        require(mesh,'Cannot clone patio mesh')
        _,outcome=u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(dynamic,mesh,u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True),u.GeometryScriptMeshWriteLOD(),False)
        require(outcome==u.GeometryScriptOutcomePins.SUCCESS,'Cannot write patio mesh')
        after=bounds(mesh)
        require(all(a>=lo-.005 and b<=hi+.005 for a,b,lo,hi in zip(after[0],after[1],envelope[0],envelope[1])),
                'Patio visual escaped its retained envelope')
        require(0<mesh.get_num_triangles(0)<150000,'Patio final triangle budget exceeded')
        assets.set_metadata_tag(mesh,'BreziGeneratedBy',OWNER)
        assets.set_metadata_tag(mesh,'BreziVisualUpgradePatioSource',original.get_path_name())
        require(assets.save_loaded_asset(mesh,only_if_is_dirty=False),'Patio mesh save failed')
        if material!=source_material:
            c.set_material(0,material)
            report['bindings'].append({'actor':actor.get_path_name(),'component':c.get_path_name(),'componentName':c.get_name(),
                'slot':0,'before':source_material.get_path_name(),'after':material.get_path_name(),'sourceId':identity})
        visual=actors.spawn_actor_from_class(u.StaticMeshActor,actor.get_actor_location(),actor.get_actor_rotation())
        require(visual,'Cannot spawn patio visual')
        visual.set_actor_label('VU_Patio_'+identity)
        visual.set_editor_property('tags',[u.Name(TAG)])
        visual.set_folder_path('Brezi/VisualUpgrade/Patio')
        vc=visual.get_component_by_class(u.StaticMeshComponent)
        vc.set_mobility(u.ComponentMobility.STATIC);vc.set_static_mesh(mesh)
        vc.set_world_transform(c.get_world_transform(),False,False);vc.set_material(0,material)
        vc.set_collision_profile_name('NoCollision');vc.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        vc.set_editor_property('can_ever_affect_navigation',False);vc.set_editor_property('generate_overlap_events',False)
        previous={name:bool(c.get_editor_property(name)) for name in FLAGS}
        for name,value in previous.items():
            vc.set_editor_property(name,value)
            c.set_editor_property(name,False)
        report['renderChanges'].append({'actor':actor.get_path_name(),'component':c.get_path_name(),
            'before':{'renderFlags':previous},'after':{'renderFlags':{name:False for name in FLAGS}}})
        report['addedActors'].append(visual.get_path_name())
        report['meshes'].append({'id':identity,'sourceName':selected[identity]['name'],'kind':CUSHIONS[identity][5] if identity in CUSHIONS else 'anthracite-metal-leg',
            'source':original.get_path_name(),'visual':mesh.get_path_name(),'actor':visual.get_path_name(),'material':material.get_path_name(),
            'beforeBoundsCm':before,'retainedEnvelopeCm':envelope,'afterBoundsCm':after,
            'beforeTriangles':original.get_num_triangles(0),'afterTriangles':mesh.get_num_triangles(0),
            'renderFlags':previous,**delta})
    require(len(report['meshes'])==16 and len(report['bindings'])==9 and len(report['preservedVisuals'])==1,
            'Patio final coverage differs')
    return report


def verify(u, actors, report):
    by_path={a.get_path_name():a for a in actors.get_all_level_actors()}
    for entry in report['materials']:
        source=u.EditorAssetLibrary.load_asset(entry['before']);material=u.EditorAssetLibrary.load_asset(entry['asset'])
        require(source and material and I.graph_snapshot(u,source)==entry['sourceGraph'] and I.graph_snapshot(u,material)==entry['graph'],
                'Reloaded patio material graph differs')
    for entry in report['meshes']:
        actor=by_path.get(entry['actor'])
        require(actor and u.Name(TAG) in actor.tags,'Reloaded patio visual missing')
        c=actor.get_component_by_class(u.StaticMeshComponent);mesh=c.get_editor_property('static_mesh')
        require(mesh and mesh.get_path_name()==entry['visual'] and bounds(mesh)==entry['afterBoundsCm']
                and mesh.get_num_triangles(0)==entry['afterTriangles'] and c.get_material(0).get_path_name()==entry['material'],
                'Reloaded patio mesh/binding differs')
        require(c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION
                and not c.get_editor_property('can_ever_affect_navigation')
                and {n:bool(c.get_editor_property(n)) for n in FLAGS}==entry['renderFlags'],
                'Reloaded patio collision or rendering flags differ')
    for entry in report['preservedVisuals']:
        actor=by_path.get(entry['actor']);require(actor,'Reloaded retained patio support is missing')
        component=next((c for c in actor.get_components_by_class(u.StaticMeshComponent) if c.get_path_name()==entry['component']),None)
        require(component and component.get_editor_property('static_mesh').get_path_name()==entry['mesh']
                and bounds(component.get_editor_property('static_mesh'))==entry['boundsCm']
                and component.get_material(0).get_path_name()==entry['material'],'Retained patio support changed')
    return {'status':'patio-save-reload-readback-passed','newVisuals':16,'retainedSupport':1,
            'sharedWovenMaterials':len(report['materials'])}
