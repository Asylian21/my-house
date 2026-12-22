import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

test('Lighting, interpolation and complete geographic sun trajectory match C/B/B', () => {
  const temp = mkdtempSync(resolve(tmpdir(), 'dom-sun-'));
  try {
    const binary = resolve(temp, 'probe');
    execFileSync('c++', ['-std=c++17', '-O2', '-Wall', '-Wextra', '-Werror',
      resolve(import.meta.dirname, 'unreal-dom-atmosphere.cpp'), '-o', binary]);
    const probe = execFileSync(binary, [], { encoding: 'utf8' }).trim().split('\n').map(l => l.split(' ').map(Number));
    const expected = JSON.parse(execFileSync('python3', ['-B', '-c', `
from scripts.archviz.solar import solar_position, site_sun_direction
import json, math
out=[]
for minutes in range(1440):
    stamp=f'2026-09-04T{minutes//60:02}:{minutes%60:02}:00+02:00'
    e,a=solar_position(stamp,48.817586536136474,16.55278484849011)
    x,y,z=site_sun_direction(e,a,.9540149367281967)
    out.append([math.degrees(e),math.degrees(math.atan2(y,-x))])
print(json.dumps(out))
`], { encoding: 'utf8', cwd: root }));
    assert.equal(probe.length, 1440);
    for (const [minute, [elevation,yaw]] of expected.entries()) {
      assert(Math.abs(elevation - probe[minute][0]) < .001, 'sun elevation at minute ' + minute);
      if (elevation > 0) assert(Math.abs(yaw - probe[minute][1]) < .001, 'sun yaw at minute ' + minute);
    }
  } finally { rmSync(temp, {recursive:true, force:true}); }
});

test('Room lamps are skipped only where no opening or open door can show them', () => {
  const temp = mkdtempSync(resolve(tmpdir(), 'dom-rooms-'));
  try {
    const binary = resolve(temp, 'probe');
    execFileSync('c++', ['-std=c++17', '-O2', '-Wall', '-Wextra', '-Werror',
      resolve(import.meta.dirname, 'unreal-dom-room-lights.cpp'), '-o', binary]);
    assert.match(execFileSync(binary, [], { encoding: 'utf8' }), /room light checks passed/);
  } finally { rmSync(temp, {recursive:true, force:true}); }
});

test('All local sound effects produce deterministic, bounded and audible mono samples', () => {
  execFileSync('python3', ['-B', '-c', `
from scripts.unreal.dom_atmosphere import LOOPS, CUES, RATE, foley
from array import array
assert len(LOOPS) + len(CUES) == 18
for name,seconds in {**CUES, **LOOPS}.items():
    raw=foley(name)
    assert raw==foley(name), name
    pcm=array('h',raw)
    assert abs(len(pcm)-seconds*RATE)<=1 and 23499 <= max(map(abs,pcm)) <= 23500, name
    assert sum(v*v for v in pcm) /len(pcm) > 4000000, name
    if name in CUES:
        assert pcm[0] == pcm[-1] == 0, name
    else:
        # The wrap must be no sharper than naturally adjacent samples.
        assert abs(pcm[0]-pcm[-1]) <= max(abs(a-b) for a,b in zip(pcm,pcm[1:])), name
`], { cwd: root });
});

test('Runtime light validator rejects a stale fixture, failed shader binding, and missing audio bank', async () => {
  const { verifyAtmosphere } = await import('../scripts/unreal/dom-atmosphere-qa.mjs');
  const rooms = [...Array.from({length:12},(_,k)=>'ROOM-1-'+String(k+1).padStart(2,'0')), 'ROOM-DRESSING'];
  const witness = Array.from({length:40}, (_,i)=>({
    tags: ['BreziArchvizInteriorLighting', rooms[i%13]],
    components: [{class:'/Script/Engine.RectLightComponent',light:{intensity:400}}]
  }));
  const circuits = Object.fromEntries([...rooms,'EXT-POOL','EXT-TERRACE'].map(id=>[id,{
    effective:id.startsWith('EXT-')?.55:1, manual:-1, diffusers:2, lumens:witness.filter(w=>w.tags.includes(id)).map(()=>400)
  }]));
  const fixtures = Array.from({length:5}, (_,i)=>({
    id: 'EXT-' + (i<2?'TERRACE':'POOL') + '-WALL-' + i, nominalConeLumens:100
  }));
  const runtime = {
    gameplayUI:{homeReady:true, home:{items:[],effects:{active:{},poolBound:true, assetsLoaded:true, fireBindings:2, soundCount:18}},
      atmosphere:{circuits, hour:23,requestedHour:23,nightAlpha:1, inTransition:false}},
    exteriorLighting:{ready:true,fixtures:fixtures.map(({id})=>({
      id, sourceMatches:true, registered:true, componentPresent:true, visible:true, intensity:55
    }))}
  };
  const verify = () => verifyAtmosphere(runtime,witness,{fixtures});
  assert.equal(verify().circuits,15);
  circuits[rooms[0]].lumens[2]=0;
  assert.throws(verify, /Wrong emitted/);
  circuits[rooms[0]].lumens[2]=400;
  runtime.exteriorLighting.fixtures[4].intensity=0;
  assert.throws(verify, /Wrong exterior/);
  runtime.exteriorLighting.fixtures[4].intensity=55;
  runtime.gameplayUI.home.effects.poolBound=false;
  assert.throws(verify, /Unbound/);
  runtime.gameplayUI.home.effects.poolBound=true;
  runtime.gameplayUI.home.effects.soundCount=17;
  assert.throws(verify);
});

test('Device telemetry rejects a lingering flush, a missing droplet and an unlit stove', async () => {
  const { verifyDevices } = await import('../scripts/unreal/dom-atmosphere-qa.mjs');
  const items = [{id:'WC',kind:'flush',level:0},{id:'TAP',kind:'faucet',level:.5},{id:'STOVE',kind:'stove',level:1}];
  const active = {TAP:{meshes:9,lit:false,level:.5},STOVE:{meshes:0,lit:true,level:1}};
  const verify = () => verifyDevices({items,effects:{active}});
  assert.deepEqual(verify(),['STOVE','TAP']);
  active.WC={meshes:1,lit:false,level:1};
  assert.throws(verify, /Stale effect WC/);
  delete active.WC;
  active.TAP.meshes=8;
  assert.throws(verify, /Missing geometry TAP/);
  active.TAP.meshes=9;
  active.STOVE.lit=false;
  assert.throws(verify, /Wrong light state STOVE/);
});
