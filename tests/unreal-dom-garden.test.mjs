import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { domStartupPolicy } from '../scripts/unreal/visual-upgrade.mjs';
import { verifyPointerProbe } from '../scripts/unreal/dom-pointer-qa.mjs';
import { render } from '../scripts/unreal/dom-ambient.mjs';

test('ambient master is stereo with a continuous seam and headroom for interactions',()=>{
  const {wav,stats}=render();
  assert.equal(wav.toString('ascii',0,4),'RIFF');
  assert.equal(wav.readUInt16LE(22),2);
  assert.equal(wav.readUInt32LE(24),32000);
  assert.equal(wav.length,44+32000*4*160);
  assert.equal(wav.readUInt32LE(40),wav.length-44);
  assert(stats.peak<.72 && stats.rms>.10 && stats.rms<.13 && stats.seam<.003);
  for (const channel of [0,2]) {
    const first=wav.readInt16LE(44+channel), last=wav.readInt16LE(wav.length-4+channel);
    assert(Math.abs(first-last)<100);
    for(let i=0;i<160;i++) {
      let energy=0;
      for(let n=0;n<32000;n+=16) energy+=(wav.readInt16LE(44+4*(i*32000+n)+channel)/32768)**2;
      assert(energy>0.1,'silent bar at '+i);
    }
  }
});

test('app and launch fixture keep identical arguments',async()=>{
  const source=await readFile(new URL('../unreal/BreziTwin/Source/BreziTwin/BreziStartupEntry.cpp',import.meta.url),'utf8');
  assert.deepEqual(await domStartupPolicy(resolve(import.meta.dirname,'../unreal/BreziTwin')),
    {fullscreen:true,defaultMouseSensitivity:1.32});
  assert.equal(source,await readFile(new URL('../scripts/unreal/dom-startup-entry.cpp',import.meta.url),'utf8'));
  assert.match(source,/DomDefaults\[\] = \{"-fullscreen", "-BreziOutput=retina",\s*"-BreziView=interior", "-BreziGameplay"\}/);
});

test('live probe rejects a stuck pointer, ignored preferences, missing loading screen and inaudible interaction',()=>{
  const audio={musicPlaying:true,musicVolume:.5,musicGain:.15,poolBound:true,fireBindings:2};
  const look={fullscreen:true,walking:true,capture:true,focus:true,precision:true,sensitivity:1.32,audio};
  const ui={cursor:true,menu:true,hud:false,precision:false,capture:false,audio};
  const hud={...ui,menu:false,hud:true};
  const probe={
    status:'complete',mapPainted:true,entryPainted:true,presentation:{targetMatchesOutputContract:true,outputMode:'retina'},
    entry:look,restored:look,resumed:look,final:look,lost:{...look,capture:false,precision:false},
    stale:{...hud,capture:true,precision:true},hud,released:hud,paused:ui,
    door:{...look,audio:{...audio,musicGain:.033,duckSeconds:.8}},
    muted:{...ui,audio:{...audio,musicPlaying:false,musicGain:0}},
  };
  verifyPointerProbe(probe);
  assert.throws(()=>verifyPointerProbe(probe,true));
  for (const change of [{entryPainted:false},{mapPainted:false},{entry:{...look,fullscreen:false}},
    {restored:probe.lost},{released:probe.stale},{door:look},{muted:ui},{resumed:{...look,focus:false}}]) {
    assert.throws(()=>verifyPointerProbe({...probe,...change}));
  }
});
