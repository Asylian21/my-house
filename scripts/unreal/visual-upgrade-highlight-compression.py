"""One owned, unbound HDR local-exposure volume; existing scene stays intact.

Only highlight contrast and blurred-luminance blend override the inherited
post-process recipe. Shadow contrast, detail strength, camera exposure, lights,
geometry and materials remain the original values. R7 at 0.60 improved clipping only partly. This is one bounded 0.25 trial;
native matched images must judge night readability and daytime preservation.
"""
import math
import re

OWNER='scripts/unreal/visual-upgrade-highlight-compression.py'
TAG='BreziVisualUpgrade20261008'
LABEL='VU_HighlightCompression_R8WindowRecovery'
VALUES={'local_exposure_highlight_contrast_scale':.25,
        'local_exposure_blurred_luminance_blend':.60}
CPP_OVERRIDES={'LocalExposureHighlightContrastScale','LocalExposureBlurredLuminanceBlend'}
SOURCE_REFERENCES={
    'Scene.h':'Engine/Source/Runtime/Engine/Classes/Engine/Scene.h:2024-2090',
    'defaults':'Engine/Source/Runtime/Engine/Private/Scene.cpp:398-402,525-532',
    'HDR shader':'Engine/Shaders/Private/PostProcessLocalExposure.usf:44-64',
    'Python export':'Engine/Plugins/Experimental/PythonScriptPlugin/Source/PythonScriptPlugin/Private/PyWrapperStruct.cpp:1237,1310',
    'volume':'Engine/Source/Runtime/Engine/Classes/Engine/PostProcessVolume.h:26-66',
    'officialDocumentation':'https://dev.epicgames.com/documentation/unreal-engine/auto-exposure-in-unreal-engine?lang=en-US',
    'officialVolumeAPI':'https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/PostProcessVolume',
}

def require(ok,message):
    if not ok:raise RuntimeError(message)


def override_names(settings):
    names=sorted(name for name in dir(settings) if name.startswith('override_'))
    require(len(names)>100,'PostProcessSettings reflected override inventory is incomplete')
    require(all('override_'+name in names for name in VALUES),'Local exposure Python fields unavailable')
    return names


def active_serialized_overrides(text):
    pairs=re.findall(r'\bbOverride_([A-Za-z0-9_]+)\s*=\s*(True|False)',text)
    require(len(pairs)>100,'PostProcessSettings serialized override inventory is incomplete')
    return {name for name,value in pairs if value=='True'}


def configured_settings(u):
    settings=u.PostProcessSettings()
    overrides=override_names(settings)
    # The UE5.8 native constructor zeros all override bits. Set each reflected
    # bit false explicitly and then enable only these two authored fields.
    for name in overrides:settings.set_editor_property(name,False)
    require(not any(settings.get_editor_property(name) for name in overrides),'Fresh local exposure inherited unrelated overrides')
    for name,value in VALUES.items():
        settings.set_editor_property(name,value)
        settings.set_editor_property('override_'+name,True)
    enabled={name for name in overrides if settings.get_editor_property(name)}
    require(enabled=={'override_'+name for name in VALUES},'Local exposure override scope differs')
    serialized=settings.export_text()
    require(active_serialized_overrides(serialized)==CPP_OVERRIDES,'Serialized local exposure override scope differs')
    require(settings.get_editor_property('local_exposure_detail_strength')==1.,'Fresh UE detail-strength default changed')
    return settings


def volume_snapshot(actor):
    settings=actor.get_editor_property('settings')
    return {'class':actor.get_class().get_path_name(),'label':actor.get_actor_label(),
            'tags':[str(tag) for tag in actor.get_editor_property('tags')],
            'transform':actor.get_actor_transform().export_text(),
            'unbound':bool(actor.get_editor_property('unbound')),'enabled':bool(actor.get_editor_property('enabled')),
            'priority':float(actor.get_editor_property('priority')),'blendWeight':float(actor.get_editor_property('blend_weight')),
            'blendRadius':float(actor.get_editor_property('blend_radius')),'serializedSettings':settings.export_text()}


def require_originals(u,actors,originals):
    current={a.get_path_name():a for a in actors.get_all_level_actors() if isinstance(a,u.PostProcessVolume)}
    for path,record in originals.items():
        require(path in current and volume_snapshot(current[path])==record,'Existing post-process volume changed: '+path)


def apply(u,actors,output,namespace='/Game/Brezi/VisualUpgrade'):
    require(namespace.startswith('/Game/Brezi/VisualUpgrade') and '..' not in namespace,'Local exposure namespace escaped')
    before=list(actors.get_all_level_actors())
    require(not any(a.get_actor_label()==LABEL for a in before),'Fresh map required for local exposure overlay')
    originals={a.get_path_name():volume_snapshot(a) for a in before if isinstance(a,u.PostProcessVolume)}
    require(originals,'Original post-process recipe missing')
    require(all(math.isfinite(row['priority']) for row in originals.values()),'Non-finite source post-process priority')
    maximum=max(row['priority'] for row in originals.values())
    require(maximum<1000000.,'Unreviewed large source post-process priority')
    priority=max(200.,maximum+1.)
    settings=configured_settings(u)  # Complete reflected settings preflight before spawning.
    volume=actors.spawn_actor_from_class(u.PostProcessVolume,u.Vector(0.,0.,0.))
    require(volume,'Cannot spawn owned local-exposure volume')
    volume.set_actor_label(LABEL);volume.set_editor_property('tags',[u.Name(TAG)])
    volume.set_folder_path('Brezi/VisualUpgrade/LocalExposure')
    for name,value in {'unbound':True,'enabled':True,'priority':priority,'blend_weight':1.,'blend_radius':0.,'settings':settings}.items():
        volume.set_editor_property(name,value)
    primitives=list(volume.get_components_by_class(u.PrimitiveComponent))
    require(primitives and all(isinstance(c,u.BrushComponent) for c in primitives),'Owned post-process volume has unexpected render/collision geometry')
    for c in primitives:
        c.set_collision_profile_name('NoCollision');c.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        c.set_editor_property('can_ever_affect_navigation',False);c.set_editor_property('generate_overlap_events',False)
    require_originals(u,actors,originals)
    require({a.get_path_name() for a in actors.get_all_level_actors()}=={a.get_path_name() for a in before}|{volume.get_path_name()},
            'Local exposure changed unexpected actors')
    actual=volume_snapshot(volume)
    require(actual['serializedSettings']==settings.export_text() and actual['priority']>maximum,
            'Owned volume settings/priority readback differs')
    report={'schemaVersion':1,'owner':OWNER,'kind':'bounded-R8-two-field-HDR-highlight-compression',
        'status':'authored-reload-pending','bindings':[],'materials':[],'renderChanges':[],'meshes':[],
        'addedActors':[volume.get_path_name()],'postProcess':actual,'originalPostProcessVolumes':originals,
        'recipe':{'overrideValues':VALUES,'activeOverrides':sorted(CPP_OVERRIDES),'allOtherOverrides':False,
                  'priority':priority,'sourcePriorityMaximum':maximum,'priorityRule':'max(200, source maximum + 1)',
                  'shadowContrastInherited':True,'detailStrengthInherited':True,'originalExposureInherited':True,
                  'highlightChoice':'0.25 is a bounded empirical trial after R7 0.60 left selected night panes 62–96 percent near-white; not a documented recommended value.',
                  'blurChoice':'0.60 retains luminance appearance/speculars and reduces ringing per UE5.8 remarks.'},
        'sourceReferences':SOURCE_REFERENCES,'collisionModified':False,'placementModified':False,'lightsModified':False,
        'assetsAdded':0,'originalPixelsEdited':False,'nativeVisualAccepted':False,
        'limits':['HDR scene processing precedes tone mapping; does not edit captured PNGs.',
                  'Window detail recovery, halo control and daytime appearance require matched native images.',
                  'No claim that inherited shadow output pixels remain identical after highlight base-layer processing.']}
    verify(u,actors,report)
    return report


def verify(u,actors,report):
    require_originals(u,actors,report['originalPostProcessVolumes'])
    by_path={a.get_path_name():a for a in actors.get_all_level_actors()}
    require(len(report['addedActors'])==1,'Local exposure actor coverage differs')
    actor=by_path.get(report['addedActors'][0]);require(actor and isinstance(actor,u.PostProcessVolume),'Owned local exposure volume missing')
    require(volume_snapshot(actor)==report['postProcess'] and u.Name(TAG) in actor.tags,
            'Reloaded local exposure exact settings/metadata differ')
    settings=actor.get_editor_property('settings');names=override_names(settings)
    require({name for name in names if settings.get_editor_property(name)}=={'override_'+name for name in VALUES}
            and active_serialized_overrides(settings.export_text())==CPP_OVERRIDES,'Reloaded volume override scope differs')
    for name,value in VALUES.items():
        require(abs(float(settings.get_editor_property(name))-value)<1e-6,'Reloaded local exposure value differs: '+name)
    require(actor.get_editor_property('unbound') and actor.get_editor_property('enabled')
            and actor.get_editor_property('blend_weight')==1.,'Reloaded local exposure volume inactive')
    for c in actor.get_components_by_class(u.PrimitiveComponent):
        require(isinstance(c,u.BrushComponent) and c.get_collision_enabled()==u.CollisionEnabled.NO_COLLISION
                and not c.get_editor_property('can_ever_affect_navigation') and not c.get_editor_property('generate_overlap_events'),
                'Owned local exposure brush changed collision/navigation')
    require(not any(report[name] for name in ('bindings','materials','renderChanges','meshes')),'Local exposure stage changed render assets')
    return {'status':'local-exposure-exact-serialized-settings-and-original-PP-preservation-passed',
            'addedVolumes':1,'activeOverrides':2,'originalVolumesUnchanged':len(report['originalPostProcessVolumes']),
            'geometryCollisionLightChanges':0,'nativeVisualAccepted':False}
