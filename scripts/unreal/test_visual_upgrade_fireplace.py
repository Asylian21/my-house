"""CPU source/scope/animation checks; optional offline HLSL -> Metal compile.

No Unreal process or renderer is launched. The offline fixture uses the shipped
ShaderConductor/DXC library and the installed Metal compiler, with real varying
position and uniform bounds/time inputs, rather than a constant folded shader.
"""
import copy
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import subprocess
import sys
import unittest

SPEC = importlib.util.spec_from_file_location('fireplace', Path(__file__).with_name('visual-upgrade-fireplace.py'))
F = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(F)
SCENE_PATH = F.ROOT / 'output/unreal/visual-upgrade-20261008-r4/geometry/scene.json'


def graph_fixture():
    plan = F.recipe(hashlib.sha256(SCENE_PATH.read_bytes()).hexdigest())
    old = {'nodes': [{'name': 'Source', 'class': 'MaterialExpressionConstant3Vector', 'role': '',
                     'values': {'constant': [1., .5, .16, 1.]}, 'inputs': []}],
           'roots': {k: ['Source', ''] for k in ('BASE_COLOR', 'NORMAL', 'EMISSIVE_COLOR', 'OPACITY', 'WORLD_POSITION_OFFSET')},
           'flags': {'blend_mode': 'OPAQUE', 'shading_model': 'DEFAULT_LIT', 'two_sided': False}, 'naniteUsage': False}
    classes = [('Position', 'WorldPosition'), ('BoundsCenter', 'ObjectPositionWS'), ('BoundsExtent', 'ObjectBounds'),
               ('Camera', 'CameraPositionWS'), ('Time', 'Time'), ('Emission', 'Custom'), ('Opacity', 'Constant')]
    after = copy.deepcopy(old)
    for index, (name, cls) in enumerate(classes):
        values, inputs = {}, []
        if cls == 'Time': values = {'ignore_pause': False, 'override_period': False, 'period': 0.}
        if cls == 'Constant': values = {'r': 1.}
        if cls == 'Custom':
            values = {'code': F.flame_code(plan)}
            inputs = [[name, name, ''] for name, _ in classes[:5]]
        after['nodes'].append({'name': name, 'class': 'MaterialExpression' + cls,
                              'role': F.TAG + str(index), 'values': values, 'inputs': inputs})
    after['roots']['EMISSIVE_COLOR'] = ['Emission', '']
    after['roots']['OPACITY'] = ['Opacity', '']
    after['flags'].update(blend_mode='ADDITIVE', shading_model='UNLIT')
    entry = {'source': F.SOURCE, 'before': F.SOURCE,
             'asset': '/Game/Brezi/VisualUpgrade/Fireplace/Materials/M_AnimatedFlame_fixture.M_AnimatedFlame_fixture',
             'recipe': plan, 'sourceGraph': old, 'graph': after,
             'nodeDelta': {'addedNodes': sorted(name for name, _ in classes)}}
    return entry


def report_fixture():
    entry = graph_fixture()
    report = {'owner': F.OWNER, 'materials': [entry], 'bindings': [], 'sourceComponents': [],
              'renderChanges': [], 'addedActors': [], 'geometryModified': False, 'collisionModified': False,
              'lightsModified': False, 'componentFlagsModified': False, 'originalMeshMaterialSlotsModified': False}
    for identity in F.IDS:
        before = {'actor': identity, 'component': identity + '.Component', 'sourceId': identity,
                  'materials': [F.SOURCE], 'mesh': identity, 'triangles': 96, 'collision': 'NO_COLLISION',
                  'flags': {'cast_shadow': True, 'can_ever_affect_navigation': True}, 'worldTransform': [0, 0, 0]}
        after = copy.deepcopy(before); after['materials'] = [entry['asset']]
        report['sourceComponents'].append({'before': before, 'after': after})
        report['bindings'].append({'actor': identity, 'component': before['component'], 'sourceId': identity,
                                  'slot': 0, 'before': F.SOURCE, 'after': entry['asset']})
    return report


class FlameTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scene = json.loads(SCENE_PATH.read_text())
        cls.records = F.selected_scene(cls.scene)

    def test_three_original_semantic_cones_and_metric_bounds(self):
        self.assertEqual(set(self.records), set(F.IDS))
        self.assertEqual(sum(row['triangles'] for row in self.records.values()), 288)
        for identity in F.IDS:
            row = self.records[identity]
            self.assertFalse(row['metadata']['babylonCheckCollisions'])
            self.assertEqual(row['materialNames'], ['real-interior-fireplace-ember'])

    def test_source_identity_geometry_collision_and_coverage_changes_rejected(self):
        for key, value in [('name', 'Log'), ('sourceId', 'Other'), ('group', 'Roof'), ('triangles', 12),
                           ('instances', 2), ('enabled', False), ('materialNames', ['glass']),
                           ('metadata', {'entityId': 'HOUSE-DESIGN', 'babylonCheckCollisions': True})]:
            scene = copy.deepcopy(self.scene)
            row = next(row for row in scene['objects'] if row['id'] == F.IDS[0]); row[key] = value
            with self.subTest(key=key), self.assertRaises(RuntimeError): F.selected_scene(scene)
        scene = copy.deepcopy(self.scene)
        scene['objects'] = [row for row in scene['objects'] if row['id'] != F.IDS[1]]
        with self.assertRaises(RuntimeError): F.selected_scene(scene)
        scene = copy.deepcopy(self.scene)
        scene['activeDesign']['livingLayout'] = 'A'
        with self.assertRaises(RuntimeError): F.selected_scene(scene)
        scene = copy.deepcopy(self.scene)
        row = next(row for row in scene['objects'] if row['id'] == F.IDS[0]); row['boundsMm']['max'][2] += 1
        with self.assertRaises(RuntimeError): F.selected_scene(scene)

    def sample(self, identity, lateral, height, time=0.):
        row = self.records[identity]
        lo, hi = row['boundsMm']['min'], row['boundsMm']['max']
        minimum, maximum = [lo[0]/10, -hi[1]/10, lo[2]/10], [hi[0]/10, -lo[1]/10, hi[2]/10]
        center = [(a+b)/2 for a, b in zip(minimum, maximum)]
        extent = [(b-a)/2 for a, b in zip(minimum, maximum)]
        position = [center[0]+lateral*extent[0], center[1], minimum[2]+height*(maximum[2]-minimum[2])]
        camera = [center[0], center[1]-100, center[2]]
        return F.sample_emission(position, center, extent, camera, time)

    def test_actual_half_bounds_center_is_not_full_size_or_uv(self):
        for identity in F.IDS:
            self.assertGreater(self.sample(identity, 0, .30)[0], 15)
            self.assertEqual(self.sample(identity, 1, .30), [0., 0., 0.])
            self.assertEqual(self.sample(identity, 0, 0), [0., 0., 0.])
            self.assertEqual(self.sample(identity, 0, 1), [0., 0., 0.])
        code = F.flame_code(F.recipe('a'*64))
        self.assertIn('(Position-BoundsCenter)/max(BoundsExtent', code)
        self.assertNotIn('Texture', code)

    def test_coverage_is_finite_bounded_warm_and_soft_at_cone_edges(self):
        partial_edges = 0
        for identity in F.IDS:
            for time in (0., .4, 1.2, 19., 3600.):
                for h in (0., .05, .1, .25, .5, .75, .9, 1.):
                    for lateral in (0., .15, .25, .4, .55, .7, 1.):
                        rgb = self.sample(identity, lateral, h, time)
                        self.assertTrue(all(math.isfinite(v) and 0 <= v <= 48 for v in rgb))
                        self.assertGreaterEqual(rgb[0], rgb[1]); self.assertGreaterEqual(rgb[1], rgb[2])
                        if 0 < rgb[0] < 5: partial_edges += 1
        self.assertGreater(partial_edges, 15)

    def test_world_time_animates_each_real_cone_with_distinct_source_phase(self):
        for identity in F.IDS:
            samples = [self.sample(identity, .15, .60, t)[0] for t in (0., .3, .7, 1.1)]
            self.assertGreater(max(samples)-min(samples), .3)
        samples = [self.sample(identity, .15, .60)[0] for identity in F.IDS]
        self.assertGreater(max(samples)-min(samples), .3)

    def test_all_three_bindings_and_source_components_exactly_preserved(self):
        report = report_fixture()
        baseline = copy.deepcopy(report)
        F.validate_report(report)
        self.assertEqual(report, baseline)
        mutations = [lambda r: r['bindings'].pop(), lambda r: r['materials'].append(copy.deepcopy(r['materials'][0])),
            lambda r: r['bindings'][0].update(slot=1), lambda r: r['bindings'][0].update(before='Other'),
            lambda r: r['bindings'][0].update(after='/Game/Other/M'), lambda r: r['bindings'][0].update(sourceId=F.IDS[1]),
            lambda r: r['sourceComponents'][0]['after']['flags'].update(cast_shadow=False),
            lambda r: r['sourceComponents'][0]['after']['flags'].update(can_ever_affect_navigation=False),
            lambda r: r['sourceComponents'][0]['after'].update(collision='QUERY_ONLY'),
            lambda r: r['sourceComponents'][0]['after'].update(worldTransform=[1, 0, 0]),
            lambda r: r['sourceComponents'][0]['after'].update(mesh='Other'),
            lambda r: r.update(lightsModified=True), lambda r: r.update(addedActors=['Other'])]
        for index, mutation in enumerate(mutations):
            bad = copy.deepcopy(report); mutation(bad)
            with self.subTest(index=index), self.assertRaises(RuntimeError): F.validate_report(bad)

    def test_original_nodes_roots_flags_and_all_new_coordinate_time_inputs_are_guarded(self):
        entry = graph_fixture()
        F.assert_graph_delta(entry['sourceGraph'], entry['graph'], entry)
        mutations = [lambda g: g['nodes'][0]['values'].update(constant=[0., 0., 0., 1.]),
            lambda g: g['roots'].update(NORMAL=['Emission', '']), lambda g: g['flags'].update(two_sided=True),
            lambda g: g.update(naniteUsage=True), lambda g: g['nodes'].pop(),
            lambda g: g['nodes'][1].update(role='Other'),
            lambda g: g['nodes'][3].update(**{'class': 'MaterialExpressionTextureCoordinate'}),
            lambda g: g['nodes'][5]['values'].update(ignore_pause=True),
            lambda g: g['nodes'][6]['values'].update(code='return float3(1,0,0);'),
            lambda g: g['nodes'][6]['inputs'][4].__setitem__(1, 'BoundsExtent'),
            lambda g: g['roots'].update(OPACITY=['Source', ''])]
        for index, mutation in enumerate(mutations):
            bad = copy.deepcopy(entry); mutation(bad['graph'])
            with self.subTest(index=index), self.assertRaises(RuntimeError):
                F.assert_graph_delta(bad['sourceGraph'], bad['graph'], bad)

    def test_authored_limits_and_complete_recipe_mutation_rejected(self):
        plan = F.recipe('a'*64)
        self.assertFalse(plan['volumetricSimulation']); self.assertFalse(plan['historicalFlameAtlasRestored'])
        self.assertEqual(plan['emissiveMaximumLinear'], 48)
        plan['emissiveScale'] = 512
        with self.assertRaises(RuntimeError): F.flame_code(plan)
        with self.assertRaises(RuntimeError): F.sample_emission([0]*3, [0]*3, [0]*3, [0]*3, 0)


def offline_metal_proof(output):
    output = Path(output).resolve(); output.mkdir(parents=True, exist_ok=True)
    engine = Path('/Users/Shared/Epic Games/UE_5.8/Engine')
    include = engine / 'Source/ThirdParty/ShaderConductor/ShaderConductor/Include'
    libraries = engine / 'Binaries/ThirdParty/ShaderConductor/Mac'
    code = F.flame_code(F.recipe(hashlib.sha256(SCENE_PATH.read_bytes()).hexdigest()))
    hlsl = 'float3 Flame(float3 Position,float3 BoundsCenter,float3 BoundsExtent,float3 Camera,float Time){\n' + code + '\n}\n'
    hlsl += ('cbuffer Fixture {float3 Center;float3 Extent;float3 CameraPosition;float WorldTime;};\n'
             'struct Input {float4 Position:SV_Position;float3 World:TEXCOORD0;};\n'
             'float4 main(Input i):SV_Target0{return float4(Flame(i.World,Center,Extent,CameraPosition,WorldTime),1);}\n')
    (output / 'flame.hlsl').write_text(hlsl)
    cpp = r'''#include <cstdint>
#include <fstream>
#include <iostream>
#include <iterator>
#include <string>
#include "ShaderConductor/ShaderConductor.hpp"
int main(int argc,char**argv){
 if(argc!=3)return 64;
 std::ifstream input(argv[1]);std::string hlsl((std::istreambuf_iterator<char>(input)),{});
 ShaderConductor::Compiler::SourceDesc source{};source.source=hlsl.c_str();source.fileName=argv[1];
 source.entryPoint="main";source.stage=ShaderConductor::ShaderStage::PixelShader;
 ShaderConductor::Compiler::Options options{};ShaderConductor::Compiler::TargetDesc target{};
 target.language=ShaderConductor::ShadingLanguage::Msl_macOS;target.version="230";
 auto result=ShaderConductor::Compiler::Compile(source,options,target);
 if(result.errorWarningMsg.Size())std::cerr.write((const char*)result.errorWarningMsg.Data(),result.errorWarningMsg.Size());
 if(result.hasError||!result.isText||!result.target.Size())return 1;
 std::ofstream output(argv[2]);output.write((const char*)result.target.Data(),result.target.Size());
 return output?0:2;
}'''
    (output / 'compile.cpp').write_text(cpp)
    commands = [
        ['/usr/bin/xcrun', 'clang++', '-std=c++17', str(output/'compile.cpp'), '-I'+str(include),
         str(libraries/'libShaderConductor.dylib'), '-Wl,-rpath,'+str(libraries), '-o', str(output/'compile')],
        [str(output/'compile'), str(output/'flame.hlsl'), str(output/'flame.metal')],
        ['/usr/bin/xcrun', '-sdk', 'macosx', 'metal', '-c', str(output/'flame.metal'), '-o', str(output/'flame.air')]]
    stages = []
    for index, command in enumerate(commands):
        process = subprocess.run(command, text=True, capture_output=True, timeout=60)
        (output/f'compile-{index}.log').write_text(process.stdout+process.stderr)
        stages.append({'command': command, 'exitCode': process.returncode})
        if process.returncode: raise RuntimeError(f'Offline shader compile stage {index} failed: {process.stderr}')
    hashes = {str(path): hashlib.sha256(path.read_bytes()).hexdigest() for path in
              [Path(F.__file__), SCENE_PATH, output/'flame.hlsl', output/'flame.metal', output/'flame.air']}
    report = {'status': 'offline-hlsl-to-metal-compiled', 'nativeUnrealCompile': False,
              'nativeVisualAccepted': False, 'gpuRendererStarted': False, 'stages': stages, 'sha256': hashes}
    (output/'shader-cpu-proof.json').write_text(json.dumps(report, indent=2)+'\n')
    print(json.dumps({'status': report['status'], 'proof': str(output/'shader-cpu-proof.json')}))


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--metal-proof': offline_metal_proof(sys.argv[2])
    else: unittest.main()
