"""Scope, reflected override preflight and exact serialized readback contracts."""
import copy
import importlib.util
import json
from pathlib import Path
import re
import unittest

HERE=Path(__file__).resolve().parent
s=importlib.util.spec_from_file_location('highlight_compression',HERE/'visual-upgrade-highlight-compression.py');M=importlib.util.module_from_spec(s);s.loader.exec_module(M)

class Settings:
    def __init__(self):
        names=[*M.VALUES,'local_exposure_shadow_contrast_scale','local_exposure_detail_strength','auto_exposure_bias']
        self.data={name:1. for name in names};self.data.update({'override_'+name:False for name in names})
        self.data.update({f'override_test_{i}':False for i in range(140)})
    def __dir__(self):return list(self.data)
    def set_editor_property(self,key,value):self.data[key]=value
    def get_editor_property(self,key):return self.data[key]
    def export_text(self):
        cpp={'override_local_exposure_highlight_contrast_scale':'LocalExposureHighlightContrastScale',
             'override_local_exposure_blurred_luminance_blend':'LocalExposureBlurredLuminanceBlend'}
        parts=[]
        for key,value in sorted(self.data.items()):
            name='bOverride_'+cpp.get(key,key[9:]) if key.startswith('override_') else key
            parts.append(name+'='+str(value))
        return '('+','.join(parts)+')'

class Transform:
    def export_text(self):return '(Rotation=(X=0,Y=0,Z=0,W=1),Translation=(X=0,Y=0,Z=0),Scale3D=(X=1,Y=1,Z=1))'
class Class:
    def get_path_name(self):return '/Script/Engine.PostProcessVolume'
class Primitive:pass
class Brush(Primitive):
    def __init__(self):self.data={'can_ever_affect_navigation':True,'generate_overlap_events':True};self.collision=None
    def set_collision_profile_name(self,name):self.profile=name
    def set_collision_enabled(self,value):self.collision=value
    def get_collision_enabled(self):return self.collision
    def set_editor_property(self,key,value):self.data[key]=value
    def get_editor_property(self,key):return self.data[key]
class Volume:
    count=0
    def __init__(self,priority=0):
        Volume.count+=1;self.path='/Game/Brezi/Maps/Brezi.Brezi:PersistentLevel.PP'+str(Volume.count)
        self.data={'settings':Settings(),'priority':float(priority),'blend_weight':1.,'blend_radius':100.,'unbound':True,'enabled':True,'tags':['original']}
        self.label='original';self.brush=Brush()
    @property
    def tags(self):return self.data['tags']
    def get_editor_property(self,key):return self.data[key]
    def set_editor_property(self,key,value):self.data[key]=value
    def get_path_name(self):return self.path
    def get_actor_label(self):return self.label
    def set_actor_label(self,label):self.label=label
    def set_folder_path(self,path):self.folder=path
    def get_class(self):return Class()
    def get_actor_transform(self):return Transform()
    def get_components_by_class(self,cls):return [self.brush] if cls is Primitive else []
class Actors:
    def __init__(self,priority=0):self.items=[Volume(priority)]
    def get_all_level_actors(self):return self.items
    def spawn_actor_from_class(self,cls,where):self.items.append(cls());return self.items[-1]
class Collision: NO_COLLISION='NO_COLLISION'
class FakeUnreal:
    PostProcessSettings=Settings;PostProcessVolume=Volume;PrimitiveComponent=Primitive;BrushComponent=Brush
    CollisionEnabled=Collision;Name=str
    @staticmethod
    def Vector(*values):return values

class HighlightCompressionPolicy(unittest.TestCase):
    def test_two_overrides_only_and_source_shadow_and_detail_inherited(self):
        settings=M.configured_settings(FakeUnreal)
        self.assertEqual(M.active_serialized_overrides(settings.export_text()),M.CPP_OVERRIDES)
        self.assertEqual({k for k,v in settings.data.items() if k.startswith('override_') and v}, {'override_'+name for name in M.VALUES})
        self.assertEqual(settings.get_editor_property('local_exposure_highlight_contrast_scale'),.25)
        self.assertEqual(settings.get_editor_property('local_exposure_blurred_luminance_blend'),.60)
        self.assertEqual(settings.get_editor_property('local_exposure_detail_strength'),1.)
        self.assertFalse(settings.get_editor_property('override_local_exposure_shadow_contrast_scale'))
        self.assertFalse(settings.get_editor_property('override_auto_exposure_bias'))

    def test_apply_and_exact_verify_preserve_all_original_volume_settings(self):
        actors=Actors();before=M.volume_snapshot(actors.items[0]);report=M.apply(FakeUnreal,actors,'.')
        self.assertEqual(before,M.volume_snapshot(actors.items[0]))
        self.assertEqual(len(report['addedActors']),1)
        self.assertEqual(report['recipe']['priority'],200.)
        self.assertEqual(M.verify(FakeUnreal,actors,report)['activeOverrides'],2)
        for key in ('bindings','materials','renderChanges','meshes'):self.assertEqual(report[key],[])
        self.assertFalse(report['nativeVisualAccepted'])
        self.assertFalse(report['originalPixelsEdited'])

    def test_source_priority_above_200_is_outranked_without_mutating_source(self):
        actors=Actors(250);report=M.apply(FakeUnreal,actors,'.')
        self.assertEqual(actors.items[0].get_editor_property('priority'),250.)
        self.assertEqual(report['recipe']['priority'],251.)
        self.assertEqual(report['recipe']['sourcePriorityMaximum'],250.)

    def test_exact_readback_rejects_original_or_owned_setting_drift(self):
        for original in (True,False):
            actors=Actors();report=M.apply(FakeUnreal,actors,'.');actor=actors.items[0 if original else -1]
            actor.get_editor_property('settings').set_editor_property('auto_exposure_bias',2.)
            with self.assertRaisesRegex(RuntimeError,'changed|differ'):M.verify(FakeUnreal,actors,report)

    def test_override_and_collision_regressions_rejected(self):
        actors=Actors();report=M.apply(FakeUnreal,actors,'.');actors.items[-1].brush.set_collision_enabled('QUERY_ONLY')
        with self.assertRaisesRegex(RuntimeError,'collision'):M.verify(FakeUnreal,actors,report)
        with self.assertRaisesRegex(RuntimeError,'serialized override inventory'):M.active_serialized_overrides('(bOverride_A=True)')

    def test_actual_ue58_source_confirms_parameters_export_and_hdr_order(self):
        engine=Path('/Users/Shared/Epic Games/UE_5.8/Engine')
        if not engine.is_dir():self.skipTest('Installed UE5.8 source is optional')
        header=(engine/'Source/Runtime/Engine/Classes/Engine/Scene.h').read_text()
        defaults=(engine/'Source/Runtime/Engine/Private/Scene.cpp').read_text()
        shader=(engine/'Shaders/Private/PostProcessLocalExposure.usf').read_text()
        wrapper=(engine/'Plugins/Experimental/PythonScriptPlugin/Source/PythonScriptPlugin/Private/PyWrapperStruct.cpp').read_text()
        self.assertGreater(len(set(re.findall(r'uint8\s+bOverride_\w+\s*:\s*1',header))),100)
        self.assertIn('Good values are usually in the range 0.6 .. 1.0.',header)
        self.assertIn('reduce ringing',header)
        self.assertIn('FMemory::Memzero(this, sizeof(FPostProcessSettings))',defaults)
        self.assertIn('LocalExposureDetailStrength = 1.0f',defaults)
        self.assertIn('SceneColor.rgb *= LocalExposure',shader)
        self.assertIn('View.OneOverPreExposure',shader)
        self.assertIn('"export_text"',wrapper)

if __name__=='__main__':unittest.main()
