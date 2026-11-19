"""Living upholstery replacement for the exact visible native sofa/chair donors.

CPU authoring only: the caller owns editor, whole-map witnesses and native QA.
Existing mesh assets, hidden DOM donors, collisions and layout are preserved.
The 20 RU cushions retain their sewn welt and every UV; two sofa arm bodies
receive eased shoulders. New material normals are world-space, as in the
validated cloth donors. No untested tangent API is used.
"""
import copy
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import re

OWNER='scripts/unreal/visual-upgrade-seating.py'
TAG='BreziVisualUpgrade20261008'
MATERIAL_TAG='BreziVisualUpgradeSeating:'
FLAGS=('render_in_main_pass','render_in_depth_pass','cast_shadow',
       'visible_in_ray_tracing','affect_distance_field_lighting','affect_dynamic_indirect_lighting')

def require(ok,message):
    if not ok: raise RuntimeError(message)

def helper(filename):
    spec=importlib.util.spec_from_file_location('seating_'+filename.replace('-','_'),Path(__file__).with_name(filename))
    result=importlib.util.module_from_spec(spec);spec.loader.exec_module(result);return result

T=helper('visual-upgrade-textiles.py')
I=helper('visual-upgrade-interior.py')
bounds=T.bounds
SOFA_SEATS=(1443,1445,1447,1449)
SOFA_BACKS=(1444,1446,1448)
CHAIR_SEATS=tuple(range(1466,1512,9))
CHAIR_BACKS=tuple(range(1473,1519,9))
ARMS=(1450,1451)
NUMBERS=sorted((*SOFA_SEATS,*SOFA_BACKS,1452,*CHAIR_SEATS,*CHAIR_BACKS,*ARMS))
IDS=tuple(f'DOM_{n:05}' for n in NUMBERS)

def expected(number):
    if number in CHAIR_SEATS or number in CHAIR_BACKS:
        index=(number-(1466 if number in CHAIR_SEATS else 1473))//9
        chair=('W' if index<3 else 'E')+str(index%3+1)
        suffix='klasický čalúnený sedák' if number in CHAIR_SEATS else 'čalúnená výplň operadla'
        return f'LIVING-103-DINING · DINING-CHAIR-{chair} · {suffix}','Living warm fabric | real-interior-upholstery'
    if number in SOFA_SEATS:
        suffix=f'sedák {SOFA_SEATS.index(number)+1} · piesková tkanina' if number!=1449 else 'sedák ležadla · piesková tkanina'
    elif number in SOFA_BACKS:suffix=f'chrbtový vankúš {SOFA_BACKS.index(number)+1}'
    elif number in ARMS:suffix='rovná podrúčka pri kraji' if number==1450 else 'rovná podrúčka ležadla'
    else:suffix='ľanový vankúš · tlmená oliva'
    return 'LIVING-103-SOFA-L · TAILORED · '+suffix,('Living warm accent | real-interior-accent-fabric' if number==1452 else 'Living warm sofa | real-interior-upholstery')

def selected_scene(scene):
    by_id={r['id']:r for r in scene['objects']};result={}
    for number,identity in zip(NUMBERS,IDS):
        record=by_id.get(identity);name,material=expected(number)
        require(record and record['name']==name and record['group']=='Interior' and record['enabled']
                and record['instances']==1 and record['materialNames']==[material] and len(record['materialSlots'])==1
                and record.get('metadata',{}).get('babylonCheckCollisions') is False
                and not any(record.get('metadata',{}).get(k) for k in ('doorId','doorMotion','walkSurface','dynamicCameraOccluder')),
                'Living seating source semantic contract changed: '+identity)
        result[identity]=record
    return result

def donor_path(identity):
    if int(identity[4:]) in ARMS:
        return '/Game/Brezi/Geometry/brezi-twin/StaticMeshes/'+identity+'.'+identity
    return '/Game/Brezi/Realism/Furniture/Geometry/realism-upholstery/StaticMeshes/RU_'+identity+'.RU_'+identity

def axes_for(number):
    # Source RU frame is baked mm X/Y/Z; Unreal cm conversion negates Y.
    if number in SOFA_BACKS or number==1452:
        t=.15 if number==1452 else .085
        return [[-1.,0.,0.],[0.,math.sin(t),math.cos(t)],[0.,-math.cos(t),math.sin(t)]]
    if number in CHAIR_BACKS:
        sign=1. if number<1493 else -1.
        return [[0.,-sign,0.],[0.,0.,1.],[sign,0.,0.]]
    return [[1.,0.,0.],[0.,-1.,0.],[0.,0.,1.]]

def recipe_for(number):
    # Cm. Radii retain rectangular panels with only eased shoulders. Existing
    # sewn cords follow the deformation, so the contact border is real geometry.
    if number in CHAIR_BACKS:return {'kind':'chair-back','radiusCm':1.9,'shoulderCm':.22,'pressureCm':.28,'wrinkleCm':.045}
    if number in CHAIR_SEATS:return {'kind':'chair-seat','radiusCm':2.2,'shoulderCm':.40,'pressureCm':.65,'wrinkleCm':.065}
    if number in SOFA_BACKS:return {'kind':'sofa-back','radiusCm':5.4,'shoulderCm':.65,'pressureCm':1.05,'wrinkleCm':.14}
    if number==1452:return {'kind':'accent-cushion','radiusCm':6.3,'shoulderCm':.65,'pressureCm':1.1,'wrinkleCm':.16}
    if number in ARMS:return {'kind':'sofa-arm','radiusCm':5.0,'shoulderCm':.65,'pressureCm':.65,'wrinkleCm':.07}
    return {'kind':'sofa-seat','radiusCm':4.5,'shoulderCm':.65,'pressureCm':1.1,'wrinkleCm':.13}

def shaped_points(points,envelope,identity):
    number=int(identity[4:]);spec=recipe_for(number);axes=axes_for(number)
    center=[(a+b)/2 for a,b in zip(*envelope)]
    projected=[[sum((x-c)*a for x,c,a in zip(p,center,axis)) for axis in axes] for p in points]
    lo=[min(p[i] for p in projected) for i in range(3)];hi=[max(p[i] for p in projected) for i in range(3)]
    middle=[(a+b)/2 for a,b in zip(lo,hi)];half=[(b-a)/2 for a,b in zip(lo,hi)]
    require(min(half)>1.8 and max(half)<145,'Unexpected seating physical dimensions: '+identity)
    radius=min(spec['radiusCm'],min(half)*.85)
    phase=(number*.61803398875)%1
    result=[];distances=[];top_changes=[]
    for p,local in zip(points,projected):
        q=[v-c for v,c in zip(local,middle)]
        inner=[max(-h+radius,min(h-radius,v)) for v,h in zip(q,half)]
        edge=[v-c for v,c in zip(q,inner)];length=math.sqrt(sum(v*v for v in edge))
        if length>radius:q=[c+v*radius/length for c,v in zip(inner,edge)]
        # Positive pad face is upward on seats/arms, occupant-facing on backs.
        # Existing underside and the rear support face receive no compression.
        u,v=[max(-1.,min(1.,q[i]/half[i])) for i in (0,1)]
        broad=max(0.,(1-u*u)*(1-v*v))
        upper=max(0.,(q[2]/half[2]-.30)/.70)**2
        pressure=math.exp(-((u-.10)/.34)**2-((v+.06)/.44)**2)
        # Retain the broad flat upholstered panel. A shoulder drop, one slight
        # seating impression and short tension creases read as stitched padding.
        wrinkle=spec['wrinkleCm']*(.65*math.sin((q[0]/17.+.13*math.sin(v*5)+phase)*math.tau)
                    +.35*math.sin((q[1]/12.+.31*phase)*math.tau))
        inward=(spec['shoulderCm']*(1-broad)+spec['pressureCm']*pressure+broad*wrinkle)
        q[2]-=max(0.,inward)*upper
        transformed=[center[j]+sum((q[i]+middle[i])*axes[i][j] for i in range(3)) for j in range(3)]
        transformed=[max(a,min(b,x)) for x,a,b in zip(transformed,*envelope)]
        # Explicit displacement cap avoids combined shoulder + corner movement
        # exceeding 25 mm. Convex envelope interpolation stays within bounds.
        delta=[a-b for a,b in zip(transformed,p)];distance=math.sqrt(sum(d*d for d in delta))
        if distance>2.5:
            transformed=[b+d*2.5/distance for b,d in zip(p,delta)];distance=2.5
        result.append(tuple(transformed));distances.append(distance)
        if local[2]-middle[2]>.5*half[2]:top_changes.append(distance)
    require(all(all(a-.0001<=x<=b+.0001 for x,a,b in zip(p,*envelope)) for p in result),'Seating shape escaped retained envelope')
    return result,{'kind':spec['kind'],'recipe':spec,'orientedAxes':axes,'orientedSizeCm':[2*h for h in half],
        'changedVertices':sum(d>.005 for d in distances),'maxDisplacementMm':10*max(distances),
        'meanDisplacementMm':10*sum(distances)/len(distances),'sourceSewnWeltRetained':number not in ARMS,
        'sourceUVsRetained':True,'worldNormalMaterial':True,'lowerSupportCompression':0,
        'boundedAuthoredShape':True}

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
            'Seating source must be the retained scanned world-normal Cloth material')
    old_attr = I.role_node(u, source, 'BreziPhotorealInterior:cloth-attributes', 'MaterialExpressionMakeMaterialAttributes')
    require(before['roots']['MATERIAL_ATTRIBUTES'][0] == old_attr.get_name(), 'Seating source Cloth attributes are inactive')
    digest = hashlib.sha256(json.dumps({'source': source.get_path_name(), 'graph': before}, sort_keys=True).encode()).hexdigest()[:16]
    path = namespace + '/Seating/Materials/M_Woven_' + digest
    require(not assets.does_asset_exist(path), 'Use fresh seating material namespace')
    material = assets.duplicate_asset(source.get_path_name(), path)
    require(material and I.graph_snapshot(u, material) == before, 'Seating material clone differs')
    attr = I.role_node(u, material, 'BreziPhotorealInterior:cloth-attributes')
    pins = list(lib.get_material_expression_input_names(attr))
    origins = list(lib.get_inputs_for_material_expression(material, attr))
    require(len(pins) == len(origins), 'Seating Cloth attribute readback differs')
    inputs = {str(pin): (origin, str(lib.get_input_node_output_name_for_material_expression(attr, origin)))
              for pin, origin in zip(pins, origins) if origin}
    def find(name):
        found = [key for key in inputs if I.normalize(key) == I.normalize(name)]
        require(len(found) == 1, 'Seating Cloth attribute missing: ' + name)
        return found[0]
    for name in ('BaseColor', 'Normal', 'Roughness'):
        find(name)
    serial = 0
    def node(role, cls, **props):
        nonlocal serial
        serial += 1
        value = lib.create_material_expression(material, cls, -950, serial*110)
        require(value is not None, 'Cannot create seating expression')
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
            require(lib.connect_material_expressions(origin, channel(output), value, name), 'Seating input connection failed')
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
        require(lib.connect_material_expressions(origin, channel(output), new_attr, pin), 'Seating Cloth pin transfer failed: '+pin)
    require(lib.connect_material_property(new_attr, '', u.MaterialProperty.MP_MATERIAL_ATTRIBUTES), 'Seating Cloth root failed')
    errors = list(lib.recompile_material(material))
    require(not errors, 'Seating woven shader failed: '+str(errors))
    after = I.graph_snapshot(u, material)
    old_nodes = {n['name']:n for n in before['nodes']}
    added = [n for n in after['nodes'] if n['name'] not in old_nodes]
    require(len(added) == 8 and all(n['role'].startswith(MATERIAL_TAG) for n in added)
            and len({n['role'] for n in added}) == len(added), 'Seating material node ownership differs')
    expected = copy.deepcopy(before)
    expected['nodes'] = sorted(before['nodes']+added,key=lambda n:n['name'])
    expected['roots']['MATERIAL_ATTRIBUTES'] = after['roots']['MATERIAL_ATTRIBUTES']
    require(after == expected, 'Seating changed a retained scan node, UV, root or material flag')
    recipe = {'kind':'retained-scan-living-woven-cloth','yarnPeriodMm':[.85,1.05],
              'filter':'Gaussian fwidth integration','retainedScanNormalBlend':.58,
              'roughnessLimits':[.76,.96],'existingPaletteAndTextureUvsRetained':True,
              'originalClothMaskAndFuzzRetained':True,'measuredProduct':False}
    assets.set_metadata_tag(material,'BreziGeneratedBy',OWNER)
    assets.set_metadata_tag(material,'BreziVisualUpgradeSeatingRecipe',json.dumps(recipe,sort_keys=True))
    require(assets.save_loaded_asset(material,only_if_is_dirty=False),'Seating material save failed')
    require(I.graph_snapshot(u,source)==before,'Seating altered source material')
    return material, {'asset':material.get_path_name(),'before':source.get_path_name(),'recipe':recipe,
        'sourceGraph':before,'graph':after,'nodeDelta':{'preservedNodes':len(before['nodes']),
        'addedNodes':[n['name'] for n in added],'addedDescriptions':[n['role'] for n in added],
        'changedRoots':['MATERIAL_ATTRIBUTES'],'sourceNodesUnchanged':True}}


def apply(u,actors,output,namespace='/Game/Brezi/VisualUpgrade'):
    require(namespace.startswith('/Game/Brezi/VisualUpgrade') and '..' not in namespace,'Seating namespace escaped')
    scene,scene_path,scene_sha=T.scene_input(output);selected=selected_scene(scene)
    assets=u.EditorAssetLibrary;targets={}
    for actor in actors.get_all_level_actors():
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if (isinstance(c,u.InstancedStaticMeshComponent) or not c.is_visible() or c.get_editor_property('hidden_in_game')
                or not c.get_editor_property('render_in_main_pass') or c.get_editor_property('mobility')!=u.ComponentMobility.STATIC):continue
            mesh=c.get_editor_property('static_mesh')
            if not mesh:continue
            identities=set(re.findall(r'DOM_\d{5}',actor.get_actor_label()+' '+mesh.get_name()+' '+str(actor.tags)))
            if len(identities)!=1 or next(iter(identities)) not in selected:continue
            identity=next(iter(identities));record=selected[identity]
            require(identity not in targets and c.get_num_materials()==1,'Duplicate or compound live seating visual: '+identity)
            require(mesh.get_path_name()==donor_path(identity),'Unreviewed seating native donor: '+identity)
            before=bounds(mesh);lo,hi=record['boundsMm']['min'],record['boundsMm']['max']
            reference=[[lo[0]/10,-hi[1]/10,lo[2]/10],[hi[0]/10,-lo[1]/10,hi[2]/10]]
            require(max(abs(a-b) for aa,bb in zip(reference,before) for a,b in zip(aa,bb))<1.2,
                    'Actual seating donor left the source frame: '+identity)
            scale=c.get_world_transform().scale3d
            require(max(abs(getattr(scale,k)-1) for k in 'xyz')<.0001,'Seating requires existing physical cm scale')
            envelope=[[max(a,b) for a,b in zip(reference[0],before[0])],[min(a,b) for a,b in zip(reference[1],before[1])]]
            require(c.get_material(0),'Seating source material missing')
            targets[identity]=(actor,c,mesh,before,envelope)
    require(set(targets)==set(selected),'Actual living seating coverage incomplete: '+str(sorted(set(selected)-set(targets))))
    report={'schemaVersion':1,'owner':OWNER,'kind':'bounded-living-upholstery','status':'authored-reload-pending',
            'scenePath':str(scene_path),'sceneSha256':scene_sha,'bindings':[],'materials':[],
            'renderChanges':[],'addedActors':[],'meshes':[],'collisionModified':False,'placementModified':False,
            'reviewedDonorCohort':{'existingRuCushions':20,'originalArmBodies':2,'solidSofaFramesExcluded':True,'separateLivingArmchairExists':False},
            'limits':['Exact visible RU cushions and DOM arm bodies only; existing sewn welts and UVs retained.',
                      'World-normal Cloth avoids relying on a UV-derived tangent basis; recompute uses the validated import API.',
                      'Maximum 25 mm inward vertex movement; native matched imagery/performance remain caller acceptance gates.']}
    clones={}
    for identity in sorted(targets):
        source=targets[identity][1].get_material(0)
        if source.get_path_name() not in clones:
            material,entry=woven_material(u,source,namespace)
            clones[source.get_path_name()]=material;report['materials'].append(entry)
    require(len(clones)==3,'Expected exactly sofa, olive accent and dining Cloth sources')
    for identity in sorted(targets):
        actor,c,original,before,envelope=targets[identity];source_material=c.get_material(0);material=clones[source_material.get_path_name()]
        dynamic=u.DynamicMesh()
        _,outcome=u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh_v2(original,dynamic,u.GeometryScriptCopyMeshFromAssetOptions(),u.GeometryScriptMeshReadLOD(),False)
        require(outcome==u.GeometryScriptOutcomePins.SUCCESS,'Cannot read seating visual mesh')
        u.GeometryScript_MeshRepair.weld_mesh_edges(dynamic,u.GeometryScriptWeldEdgesOptions(tolerance=.0001,only_unique_pairs=True))
        # Increase original arm grid density; retain the existing denser RU
        # cushion/welt topology. No remesh/UV projection/collision rebuild.
        if int(identity[4:]) in ARMS:u.GeometryScript_MeshSubdivide.apply_uniform_tessellation(dynamic,4)
        u.GeometryScript_MeshRepair.compact_mesh(dynamic)
        _,vector_list,gaps=u.GeometryScript_MeshQueries.get_all_vertex_positions(dynamic,False)
        require(not gaps,'Seating vertex ID gaps')
        vectors=list(u.GeometryScript_List.convert_vector_list_to_array(vector_list));points=[(v.x,v.y,v.z) for v in vectors]
        require(500<len(points)<100000,'Seating vertex budget exceeded')
        shaped,delta=shaped_points(points,envelope,identity)
        require(delta['changedVertices']>100 and delta['maxDisplacementMm']>1.,'Seating shape change missing: '+identity)
        require(delta['maxDisplacementMm']<=25.0001,'Seating displacement exceeded 25 mm')
        positions=u.GeometryScript_List.convert_array_to_vector_list([u.Vector(*p) for p in shaped])
        u.GeometryScript_MeshEdits.set_all_mesh_vertex_positions(dynamic,positions)
        u.GeometryScript_Normals.compute_split_normals(dynamic,u.GeometryScriptSplitNormalsOptions(opening_angle_deg=60.),u.GeometryScriptCalculateNormalsOptions())
        path=namespace+'/Seating/Geometry/SM_Shaped_'+identity
        require(not assets.does_asset_exist(path),'Fresh seating mesh namespace required')
        mesh=assets.duplicate_asset(original.get_path_name().split('.')[0],path);require(mesh,'Cannot clone seating mesh')
        _,outcome=u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(dynamic,mesh,u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True),u.GeometryScriptMeshWriteLOD(),False)
        require(outcome==u.GeometryScriptOutcomePins.SUCCESS,'Cannot write seating mesh')
        after=bounds(mesh)
        require(all(a>=lo-.005 and b<=hi+.005 for a,b,lo,hi in zip(after[0],after[1],envelope[0],envelope[1])),
                'Seating mesh escaped its retained envelope')
        require(max(abs(a-b) for aa,bb in zip(before,after) for a,b in zip(aa,bb))<=2.505,'Seating bounds drift exceeds 25 mm')
        require(0<mesh.get_num_triangles(0)<60000,'Seating triangle budget exceeded')
        assets.set_metadata_tag(mesh,'BreziGeneratedBy',OWNER);assets.set_metadata_tag(mesh,'BreziVisualUpgradeSeatingSource',original.get_path_name())
        assets.set_metadata_tag(mesh,'BreziVisualUpgradeSeatingRecipe',json.dumps(delta,sort_keys=True))
        require(assets.save_loaded_asset(mesh,only_if_is_dirty=False),'Seating mesh save failed')
        c.set_material(0,material)
        report['bindings'].append({'actor':actor.get_path_name(),'component':c.get_path_name(),'componentName':c.get_name(),
                                  'slot':0,'before':source_material.get_path_name(),'after':material.get_path_name(),'sourceId':identity})
        visual=actors.spawn_actor_from_class(u.StaticMeshActor,actor.get_actor_location(),actor.get_actor_rotation());require(visual,'Cannot spawn seating visual')
        visual.set_actor_label('VU_Seating_'+identity);visual.set_editor_property('tags',[u.Name(TAG)]);visual.set_folder_path('Brezi/VisualUpgrade/Seating')
        vc=visual.get_component_by_class(u.StaticMeshComponent);vc.set_mobility(u.ComponentMobility.STATIC);vc.set_static_mesh(mesh)
        vc.set_world_transform(c.get_world_transform(),False,False);vc.set_material(0,material)
        vc.set_collision_profile_name('NoCollision');vc.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        vc.set_editor_property('can_ever_affect_navigation',False);vc.set_editor_property('generate_overlap_events',False)
        previous={name:bool(c.get_editor_property(name)) for name in FLAGS}
        for name,value in previous.items():vc.set_editor_property(name,value);c.set_editor_property(name,False)
        report['renderChanges'].append({'actor':actor.get_path_name(),'component':c.get_path_name(),
            'before':{'renderFlags':previous},'after':{'renderFlags':{name:False for name in FLAGS}}})
        report['addedActors'].append(visual.get_path_name())
        report['meshes'].append({'id':identity,'sourceName':selected[identity]['name'],'source':original.get_path_name(),
            'visual':mesh.get_path_name(),'actor':visual.get_path_name(),'material':material.get_path_name(),
            'beforeBoundsCm':before,'retainedEnvelopeCm':envelope,'afterBoundsCm':after,
            'beforeTriangles':original.get_num_triangles(0),'afterTriangles':mesh.get_num_triangles(0),'renderFlags':previous,**delta})
    require(len(report['meshes'])==len(report['bindings'])==len(report['addedActors'])==22,'Seating final coverage differs')
    return report


def verify(u,actors,report):
    by_path={a.get_path_name():a for a in actors.get_all_level_actors()}
    for entry in report['materials']:
        source=u.EditorAssetLibrary.load_asset(entry['before']);material=u.EditorAssetLibrary.load_asset(entry['asset'])
        require(source and material and I.graph_snapshot(u,source)==entry['sourceGraph'] and I.graph_snapshot(u,material)==entry['graph'],
                'Reloaded seating material graph differs')
        require(not material.get_editor_property('tangent_space_normal'),'Seating cloth changed to a tangent-dependent normal')
    for entry in report['meshes']:
        actor=by_path.get(entry['actor']);require(actor and u.Name(TAG) in actor.tags,'Reloaded seating visual missing')
        c=actor.get_component_by_class(u.StaticMeshComponent);mesh=c.get_editor_property('static_mesh')
        require(mesh and mesh.get_path_name()==entry['visual'] and bounds(mesh)==entry['afterBoundsCm']
                and mesh.get_num_triangles(0)==entry['afterTriangles'] and c.get_material(0).get_path_name()==entry['material'],
                'Reloaded seating mesh/material differs')
        require(c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION and not c.get_editor_property('can_ever_affect_navigation')
                and not c.get_editor_property('generate_overlap_events')
                and {n:bool(c.get_editor_property(n)) for n in FLAGS}==entry['renderFlags'],
                'Reloaded seating collision/navigation/render flags differ')
    require(len(report['meshes'])==22 and len(report['materials'])==3,'Reloaded seating coverage differs')
    return {'status':'seating-save-reload-readback-passed','newVisuals':22,'existingRuCushions':20,'roundedArms':2,
            'sharedWovenMaterials':3,'sourceUVsRetained':True,'originalCollidersModified':False}
