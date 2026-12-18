"""Install articulated interiors into an isolated copy of the workshop release.

The caller saves the map. Source meshes, collision proxies and raw architectural
data are preserved. Added mesh assets live in a single edition-owned namespace.
"""
from importlib import util
import hashlib
import json
from pathlib import Path
import re


def sibling(name):
    spec = util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    module=util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


geo=sibling('dom_fittings_geometry')
require=geo.require
TAG='BreziDom2Fitting'
BINDING='BreziFitting='
FLAGS=('render_in_main_pass','render_in_depth_pass','cast_shadow','visible_in_ray_tracing',
       'affect_distance_field_lighting','affect_dynamic_indirect_lighting')


def shaders(u,folder):
    w=sibling('visual-upgrade-exterior').Writer(u,folder)
    def create(name):
        mat=u.AssetToolsHelpers.get_asset_tools().create_asset(name,folder,u.Material,u.MaterialFactoryNew())
        require(mat,'Cannot create '+name)
        return mat
    def save(mat):
        errors=list(u.MaterialEditingLibrary.recompile_material(mat) or [])
        require(not errors,'Fittings material error '+str(errors))
        require(u.EditorAssetLibrary.save_loaded_asset(mat,False),'Cannot save '+mat.get_name())

    finish=create('M_Fittings')
    color=w.node(finish,'brushed-hardware-and-lined-shelves',u.MaterialExpressionVertexColor)
    uv=w.node(finish,'centimetre-uv',u.MaterialExpressionTextureCoordinate)
    base=w.custom(finish,'edge-banding-and-textiles',"""
float2 p=Coords*100.;
float fade=1.-smoothstep(.07,.55,max(fwidth(p.x),fwidth(p.y)));
float grain=sin(5.*p.x+.54*sin(p.y*.38))+.41*sin(13.*p.x-.29*sin(p.y*.5));
float weave=sin(23.*p.x)*sin(20.*p.y);
float wood=step(.277,Finish)*step(Finish,.36);
float cloth=step(.408,Finish)*step(Finish,.437);
return Pigment.rgb*(1.+fade*(.031*wood*grain+.047*cloth*weave));""",
                  {'Pigment':(color,''),'Finish':(color,'A'),'Coords':(uv,'')},3)
    w.out(base,'BASE_COLOR')
    w.out(w.custom(finish,'roughness','return clamp(frac(2.*Finish),.12,.96);',{'Finish':(color,'A')},1),'ROUGHNESS')
    w.out(w.custom(finish,'bare-metal','return .92*step(.5,Finish);',{'Finish':(color,'A')},1),'METALLIC')
    save(finish)

    # All blades use the same material and one mesh per orientation. Their
    # painted faces and metal lips need no grain, cloth or UV derivatives.
    slat=create('M_FoldedBlind')
    pigment=w.node(slat,'rolled-aluminium',u.MaterialExpressionVertexColor)
    w.out(pigment,'BASE_COLOR')
    w.out(w.custom(slat,'powdercoat-roughness','return frac(2.*Finish);',{'Finish':(pigment,'A')},1),'ROUGHNESS')
    w.out(w.custom(slat,'rolled-edge','return .92*step(.5,Finish);',{'Finish':(pigment,'A')},1),'METALLIC')
    save(slat)

    # The input actor remains the existing 98-inch pane. Use its physical
    # dimensions, as the imported side-face UVs vary between source revisions.
    tv=create('M_DomTV')
    tv.set_editor_property('shading_model',u.MaterialShadingModel.MSM_UNLIT)
    channel=w.node(tv,'station',u.MaterialExpressionScalarParameter,parameter_name='Channel',default_value=1.)
    clock=w.node(tv,'water-and-gouache',u.MaterialExpressionTime)
    position=w.node(tv,'cabinet-fixed-projector',u.MaterialExpressionWorldPosition)
    picture=w.custom(tv,'reservoir-and-gouache',"""
float2 p=float2((Position.x-960.6)/217.,(Position.z-57.)/122.);
float2 q=(p-float2(.694,.738))*float2(1.77778,1.);
float t=Seconds*.53;
if(Station>1.5) {
    float2 s=(p-.5)*float2(1.77778,1.);
    float3 c=float3(.64,.55,.429);
    c=lerp(c,float3(.13,.25,.24),1.-smoothstep(.445,.45,length(s-float2(-.37,.17))));
    c=lerp(c,float3(.72,.231,.107),1.-smoothstep(.173,.179,length(s-float2(.23,.18))));
    float d=s.y+.185+.094*sin(4.4*s.x-.36*sin(t*.4));
    c=lerp(c,float3(.055,.067,.071),1.-smoothstep(.0,.006,d));
    c=lerp(c,float3(.648,.485,.231),1.-smoothstep(.008,.013,abs(d+.081)));
    return 28.5*c;
}
float x=p.x;
float y=p.y;
float horizon=.325;
float water=step(y,horizon);
float wave=sin(y*175.+.53*sin(x*12.+t)+t*1.72)+.47*sin(y*391.+x*14.-t);
y=horizon+abs(y-horizon)+water*.018*wave;
float3 sky=lerp(float3(1.48,.834,.426),float3(.225,.593,1.095),smoothstep(.465,.99,y));
float3 c=sky+float3(1.,.752,.328)*(1.65*(1.-smoothstep(.039,.042,length(q)))+.37*exp(-length(q)*7.));
for(int i=0;i<4;i++) {
    float ridge=.595-float(i)*.073+.038*sin(x*13.+i*9.)+.019*sin(x*37.-i*4.3)+.008*sin(x*84.+i*23.);
    ridge+=.073*cos(x*7.-i*.12)+.0035*sin(x*341.+i*11.);
    float3 pine=lerp(float3(.51,.42,.465),float3(.038,.094,.115),float(i)*.32);
    c=lerp(c,pine,1.-smoothstep(ridge-.002,ridge+.002,y));
}
float shine=pow(saturate(1.-abs(x-.694+.041*wave)*5.),3.);
c=lerp(c,c*.54+float3(.01,.05,.058)+float3(.77,.44,.195)*shine*saturate(wave*.58+.25),water);
return c*46.;""",{'Seconds':(clock,''),'Station':(channel,''),'Position':(position,'')},3)
    w.out(picture,'EMISSIVE_COLOR')
    save(tv)
    return finish,tv,slat


def tailored_panel(panel, lod):
    """Keep the original carriers, pleat depths, weave UVs and doubled hems.

    The installed sheers flare at the foot, so stretching their AABB left
    a triangular gap by the rail. Project the inside edge vertically from its
    native carrier and distribute the excess over the hanging pleats. Offset
    the two meeting hems in depth, as on separate runners of a bypass track.
    """
    points,triangles,uv,mask=panel.mesh(lod)
    window=panel.window
    along,depth=window.along,window.across
    side=panel.side
    # UV.y is the original panel drop. Each mesh row has its own sewing line.
    starts=[0]+[i for i in range(1,len(uv)) if uv[i][1]!=uv[i-1][1]]+[len(uv)]
    inner=points[0 if side else starts[1]-1][along]
    sign=window.inward*(1-2*side)
    for i,j in zip(starts,starts[1:]):
        outer=points[j-1 if side else i][along]
        end=points[i if side else j-1][along]
        require(abs(end-outer)>2.,'Invalid fabric row '+panel.id)
        drop=min(1.,uv[i][1]*8.)
        for k in range(i,j):
            point=list(points[k])
            fraction=(point[along]-outer)/(end-outer)
            point[along]=outer+fraction*(inner-outer)
            point[depth]+=sign*(.39+1.12*drop)*fraction**6
            points[k]=tuple(point)
    return points,triangles,uv,mask


def tailored_sheers(source,bounds):
    cloth=sibling('interior-textiles-curtains')
    panels={}
    for aperture in cloth.windows(source):
        for side in (0,1):
            panel=cloth.Panel(aperture,side)
            n=int(panel.id[4:])
            require(n in bounds,'Missing sheer panel '+panel.id)
            levels=[tailored_panel(panel,lod) for lod in range(3)]
            points=levels[0][0]
            bounds[n]=[[round(op(p[i] for p in points),3) for i in range(3)] for op in (min,max)]
            panels[n]=levels
    require(len(panels)==22,'Expected both panels on each opening')
    return panels


def install_sheers(u,folder,originals,panels):
    cloth=sibling('interior-textiles-curtains')
    editor=sibling('lawn-geometry').static_mesh_subsystem(u)
    result=[]
    for n,levels in panels.items():
        _,c=originals[n]
        source=c.get_editor_property('static_mesh')
        fabric=c.get_material(0)
        require(source and fabric and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,
                'Unexpected source fabric '+str(n))
        mesh,_=cloth.save_interpretation(u,editor,source,folder,'SM_Sheer_%05d'%n,levels)
        c.modify()
        require(c.set_static_mesh(mesh),'Could not fit new sheer '+str(n))
        c.set_material(0,fabric)
        result.append(mesh.get_path_name())
    return result


def resolve_actors(u,actors):
    ids={}
    bounds={}
    for actor in actors.get_all_level_actors():
        if actor.actor_has_tag(TAG):
            raise RuntimeError('Fittings already present in this map')
        identity=set(int(i) for i in re.findall(r'DOM_(\d{5})',actor.get_actor_label()))
        if len(identity)!=1:
            continue
        n=next(iter(identity))
        if not (210<=n<=445 or 511<=n<=547 or 644<=n<=1433 or n in (161,164,1602,1610,1614,1627)):
            continue
        for c in actor.get_components_by_class(u.StaticMeshComponent):
            if not (c.is_visible() and c.get_editor_property('render_in_main_pass')
                    and not c.get_editor_property('hidden_in_game')):
                continue
            mesh=c.get_editor_property('static_mesh')
            if not mesh:
                continue
            require(n not in ids,'Several visible components for DOM_'+str(n))
            ids[n]=(actor,c)
            box=mesh.get_bounding_box()
            t=c.get_world_transform()
            # All geometric operands of the fittings pass are baked in world axes.
            # Ignore unrelated rotated clutter. A missing operand fails in assemble().
            if max(abs(getattr(t.rotation,k)) for k in 'xyz')>.00005:
                continue
            bounds[n]=[[round(float(getattr(t.translation,k)+getattr(v,k)*getattr(t.scale3d,k)),3)
                        for k in 'xyz'] for v in (box.min,box.max)]
    return ids,bounds


def create_mesh(u,folder,donor,key,part,material):
    name='SM_'+re.sub('[^0-9A-Za-z_]','_',key.removeprefix(BINDING))
    path=folder+'/'+name
    assets=u.EditorAssetLibrary
    require(not assets.does_asset_exist(path),'Expected clean fittings namespace '+path)
    # Copy a single-section non-Nanite mesh to obtain the release's build settings.
    # This is an asset-level copy. No new actors carry its source identity.
    asset=assets.duplicate_asset(donor.get_path_name().split('.')[0],path)
    require(asset,'Cannot clone mesh shell '+name)
    buf=u.GeometryScriptSimpleMeshBuffers()
    buf.set_editor_property('vertices',[u.Vector(*v) for v in part.vertices])
    buf.set_editor_property('triangles',[u.IntVector(*t) for t in part.tris])
    buf.set_editor_property('uv0',[u.Vector2D(*p) for p in part.uv])
    buf.set_editor_property('vertex_colors',[u.LinearColor(*v) for v in part.colors])
    dyn=u.DynamicMesh()
    u.GeometryScript_MeshEdits.append_buffers_to_mesh(dyn,buf)
    require(dyn.get_triangle_count()==len(part.tris),'Invalid triangle stream '+name)
    u.GeometryScript_Normals.compute_split_normals(dyn,u.GeometryScriptSplitNormalsOptions(opening_angle_deg=33.),
                                                   u.GeometryScriptCalculateNormalsOptions())
    _,status=u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(dyn,asset,
                    u.GeometryScriptCopyMeshToAssetOptions(enable_recompute_tangents=True),
                    u.GeometryScriptMeshWriteLOD(lod_index=0),False)
    require(status==u.GeometryScriptOutcomePins.SUCCESS,'Cannot author mesh '+name)
    asset.set_material(0,material)
    asset.set_editor_property('has_navigation_data',False)
    if part.collision:
        body=asset.get_editor_property('body_setup')
        require(body,'Missing movable body '+name)
        body.set_editor_property('never_needs_cooked_collision_data',False)
        body.set_editor_property('collision_trace_flag',u.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
        body.set_editor_property('double_sided_geometry',True)
    assets.set_metadata_tag(asset,'BreziGeneratedBy','scripts/unreal/dom_fittings.py')
    for key in ('source_object_id','source_id','source_name','INTERCHANGE.DOM_00652.source_object_id',
                'INTERCHANGE.DOM_00652.source_id','INTERCHANGE.DOM_00652.source_name'):
        assets.remove_metadata_tag(asset,key)
    require(assets.save_loaded_asset(asset,False),'Cannot save '+name)
    require(asset.get_num_triangles(0)==len(part.tris),'Saved LOD mismatch '+name)
    return asset


def detail_policy(scene):
    """Map nonessential shadow casters to a local draw radius, or 0 for no limit.

    Fronts, glazing, curtains, slats, carcasses and appliance interiors keep
    full shadows. Occluded liners and back plates share a silhouette with an
    opaque front. Small moving fittings do not need a second shadow pass.
    """
    result={}
    for key in scene.parts:
        if key.startswith('JOINTS-'):
            result[key]=750.
        elif key.startswith('SWITCH-'):
            result[key]=1450.
    for entry in scene.entries.values():
        kind=entry['kind']
        for i,p in enumerate(entry['parts']):
            tag=p['tag']
            if tag in scene.originals:
                # Thin drawer pulls, turn handles and ventilation slots only.
                a,b=scene.bounds[scene.originals[tag]]
                if kind!='curtain' and sorted(y-x for x,y in zip(a,b))[1]<=3.65:
                    result[tag]=0.
                continue
            obj=scene.parts.get(tag)
            if obj is None:  # Instanced slats are primary light occluders.
                continue
            if kind in ('window','hinged') and not obj.collision:
                result[tag]=750.
            elif kind=='blind':  # Ladder tapes and narrow bottom rail.
                result[tag]=0.
            elif kind=='slide' and i>0 and obj.material is None:
                # Keep the query body and draw the full drawer at any distance.
                result[tag]=0.
    return result


def detail_flags(component,distance):
    component.set_editor_property('cast_shadow',False)
    component.set_editor_property('use_as_occluder',False)
    if distance:
        component.set_cull_distance(distance)


def spawn(u,actors,key,obj,mesh,material,position=(0.,0.,0.),scale=(1.,1.,1.),switch=None,details=None):
    a=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(*position),u.Rotator())
    require(a,'Could not spawn '+key)
    a.set_actor_label('Dom | '+key.removeprefix(BINDING))
    moving=key.startswith(BINDING)
    tags=[TAG]
    if moving: tags.append(key)
    if switch: tags.append('BreziSwitch='+switch)
    a.set_editor_property('tags',tags)
    a.set_folder_path('Brezi/Dom2/Fittings')
    c=a.get_component_by_class(u.StaticMeshComponent)
    c.set_mobility(u.ComponentMobility.MOVABLE if moving else u.ComponentMobility.STATIC)
    c.set_collision_profile_name('BlockAllDynamic' if obj.collision else 'NoCollision')
    c.set_collision_enabled(u.CollisionEnabled.QUERY_ONLY if obj.collision else u.CollisionEnabled.NO_COLLISION)
    c.set_editor_property('can_ever_affect_navigation',False)
    c.set_editor_property('generate_overlap_events',False)
    c.set_editor_property('affect_distance_field_lighting',False)
    # Exclude tiny moving slats and concealed hardware from acceleration structure
    # rebuilds. Main front panels, frames and carcasses retain their reflections.
    if moving and obj.material is None and not obj.collision:
        c.set_editor_property('visible_in_ray_tracing',False)
        c.set_editor_property('affect_dynamic_indirect_lighting',False)
    require(c.set_static_mesh(mesh),'Cannot bind '+key)
    c.set_material(0,material)
    if details is not None and key in details:
        detail_flags(c,details[key])
    if scale!=(1.,1.,1.):
        a.set_actor_scale3d(u.Vector(*scale))
    return a


def verify(u):
    """Call after a saved-level reload. Reject missing or duplicate runtime tags."""
    actors=u.get_editor_subsystem(u.EditorActorSubsystem)
    path=Path(u.Paths.convert_relative_path_to_full(u.Paths.project_content_dir()))/'Data/dom-fittings.json'
    data=json.loads(path.read_text(encoding='utf-8'))
    needed={p['tag'] for entry in data for p in entry['parts']}
    bound=set()
    switches=set()
    for actor in actors.get_all_level_actors():
        for key in map(str,actor.tags):
            if key.startswith('BreziSwitch='):
                switches.add(key.split('=',1)[1])
            if not key.startswith(BINDING):
                continue
            require(key in needed and key not in bound,'Unregistered or duplicate fitting: '+key)
            c,=actor.get_components_by_class(u.StaticMeshComponent)
            require(c.is_visible() and c.get_editor_property('static_mesh') and c.get_material(0),
                    'Incomplete fitting geometry: '+key)
            bound.add(key)
    require(bound==needed,'Missing fittings: '+str(sorted(needed-bound)[:12]))
    require({e['id'] for e in data if e['kind']=='switch'}==switches,'Switch IDs differ')
    return {'verifiedActors':len(bound),'verifiedSwitches':len(switches),
            'dataSha256':hashlib.sha256(path.read_bytes()).hexdigest()}


def run(unreal,namespace):
    u=unreal
    folder=namespace.rstrip('/')+'/Fittings'
    require(folder=='/Game/Brezi/VisualUpgrade/Dom2/Fittings','Expected Dom2 namespace')
    content=Path(u.Paths.convert_relative_path_to_full(u.Paths.project_content_dir())).resolve()
    target=content/'Data/dom-fittings.json'
    require(not target.exists(),'A fresh Dom 2 project is required')
    actors=u.get_editor_subsystem(u.EditorActorSubsystem)
    world=u.get_editor_subsystem(u.LevelEditorSubsystem).get_current_level().get_outer()
    u.SystemLibrary.execute_console_command(world,'Editor.AsyncStaticMeshCompilation 0')
    u.SystemLibrary.execute_console_command(world,'Editor.AsyncStaticMeshCompilationFinishAll')
    originals,bounds=resolve_actors(u,actors)
    source=json.loads((content.parents[2]/'geometry/scene.json').read_bytes())
    panels=tailored_sheers(source,bounds)
    scene=geo.assemble(bounds)
    details=detail_policy(scene)
    report=scene.report()
    u.log('DOM2 fittings validated '+str(report['actions'])+' actions')
    u.EditorAssetLibrary.make_directory(folder)
    finish,tv,slat=shaders(u,folder)
    sheers=install_sheers(u,folder,originals,panels)
    donor=originals[652][1].get_editor_property('static_mesh')
    require(donor.get_num_sections(0)==1,'Expected single-section donor')
    meshes={}
    for i,(key,obj) in enumerate(scene.parts.items()):
        material=originals[obj.material][1].get_material(0) if obj.material is not None else finish
        if key.startswith('BLADES-'):
            material=slat
        require(material,'Unresolved material on '+key)
        mesh=create_mesh(u,folder,donor,key,obj,material)
        meshes[key]=mesh
        if not key.startswith('BLADES-'):
            spawn(u,actors,key,obj,mesh,material,switch=scene.switches.get(key),details=details)
        if i%40==0:
            u.log('DOM2 fittings saved %s of %s'%(i+1,len(scene.parts)))
    for tag,key,position,scale in scene.instances:
        spawn(u,actors,tag,scene.parts[key],meshes[key],slat,position,scale)
    for tag,n in scene.originals.items():
        a,c=originals[n]
        a.modify()
        a.set_editor_property('tags',[*map(str,a.tags),tag])
        c.modify()
        if tag in details:
            require(c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION,'Unexpected blocking hardware '+tag)
            detail_flags(c,details[tag])
        # Glass is already a source collider. The runtime binds its immutable
        # closed pose and enables mobility without changing its identity.
        if c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION:
            c.set_mobility(u.ComponentMobility.MOVABLE)
    for n in scene.hide_ids:
        a,c=originals[n]
        a.modify()
        c.modify()
        c.set_visibility(False)
        c.set_hidden_in_game(True)
        for flag in FLAGS:
            c.set_editor_property(flag,False)
    data=list(scene.entries.values())
    target.write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,indent=2)+'\n',encoding='utf-8')
    report.update(verify(u))
    report['television']=tv.get_path_name()
    report['tailoredSheers']=len(sheers)
    report['generatedAssets']=[mesh.get_path_name() for mesh in meshes.values()]+[finish.get_path_name(),tv.get_path_name(),slat.get_path_name()]+sheers
    report['nonCastingDetails']=len(details)
    report['distanceCulledDetails']=sum(bool(radius) for radius in details.values())
    report['switches']=list(scene.switches.values())
    report['sourceBindings']=scene.originals
    return report
