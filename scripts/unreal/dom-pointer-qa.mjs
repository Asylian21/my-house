// Live macOS window with the actual shipping defaults and a unique UserDir.
// Faults are injected inside the controller. No global pointer or key events.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkPackage, configuration, hashFile, requireNativeIdle } from './visual-upgrade.mjs';
import { resolveAppLaunch } from './app-launch.mjs';
import { executeGuiLaunch, prepareProcessObserver, validateGuiProcessEvidence } from './visual-upgrade-gui-launch.mjs';

export function verifyPointerProbe(r,savedControls=false) {
  const sensitivity=savedControls ? 1.6 : 1.32;
  const volume=savedControls ? .4 : .5;
  const steady=.3*volume;
  assert.equal(r.status,'complete');
  assert(r.mapPainted && r.entryPainted,'Loading screen did not paint during map load and entry');
  assert(r.presentation?.targetMatchesOutputContract && r.presentation.outputMode==='retina');
  for (const stage of ['entry','restored','door','resumed','final']) {
    const s=r[stage];
    assert(s.fullscreen && s.walking && s.capture && s.focus && s.precision &&
      !s.menu && !s.hud && !s.cursor,'Missing gameplay capture at '+stage);
    assert(Math.abs(s.sensitivity-sensitivity)<.001);
    assert(s.audio.musicPlaying && Math.abs(s.audio.musicVolume-volume)<.001 && s.audio.poolBound && s.audio.fireBindings===2);
  }
  assert(!r.lost.capture && !r.lost.precision && r.lost.walking,'Missing simulated loss');
  assert(r.stale.hud && r.stale.capture && r.stale.precision,'Missing simulated stale capture');
  for (const stage of ['hud','released','paused','muted']) {
    const s=r[stage];
    assert(!s.capture && !s.precision && s.cursor && s.hud===['hud','released'].includes(stage)
      && s.menu!==s.hud, 'Unreleased pointer at '+stage);
  }
  assert(Math.abs(r.entry.audio.musicGain-steady)<.01 && r.door.audio.duckSeconds>0 &&
    r.door.audio.musicGain<r.entry.audio.musicGain*.32, 'No interaction ducking');
  assert(Math.abs(r.resumed.audio.musicGain-steady)<.02 && r.paused.audio.musicPlaying &&
    !r.muted.audio.musicPlaying && r.muted.audio.musicGain===0 && Math.abs(r.final.audio.musicGain-steady)<.02);
}

async function probe(installed,savedControls) {
  const config=configuration();
  await requireNativeIdle();
  const receipt=await checkPackage(config,{installed});
  assert.equal(receipt.defaultMouseSensitivity,1.32);
  assert.deepEqual(receipt.launchArgs,['-fullscreen','-BreziOutput=retina','-BreziView=interior','-BreziGameplay']);
  const launch=await resolveAppLaunch(receipt.appPath);
  const id='PointerProbe-'+Date.now()+'-'+randomUUID();
  const evidence=resolve(config.output,'qa',id);
  const sandbox=resolve(homedir(),'Library/Containers/local.brezi.twin/Data/Library/Application Support/BreziTwin/QA',id);
  for (const dir of [sandbox,evidence]) {
    await mkdir(resolve(dir,'..'),{recursive:true});
    await mkdir(dir);
  }
  if (savedControls) {
    // Reproduce an existing windowed install without reading any personal preferences.
    const dir=resolve(sandbox,'Saved/Config/Mac');
    await mkdir(dir,{recursive:true});
    await writeFile(resolve(dir,'GameUserSettings.ini'),[
      '[/Script/Engine.GameUserSettings]','Version=5','FullscreenMode=2','LastConfirmedFullscreenMode=2',
      'ResolutionSizeX=2560','ResolutionSizeY=1440','',
      '[Brezi.Controls]','SensitivityV1=1.6','MusicVolume=0.4',''
    ].join('\n'),{flag:'wx'});
  }
  const observer=await prepareProcessObserver(resolve(evidence,'process-observer'));
  const args=[...receipt.launchArgs,'-BreziPointerProbe','-UserDir='+sandbox+'/', '-abslog='+sandbox+'/runtime.log'];
  const row={view:'interior',app:receipt.appPath,receipt:await hashFile(resolve(config.output,'visual-package.json')),
    evidence,sandbox,args,options:{guiLaunch:true,offscreen:false,savedControls}};
  console.log({app:row.app,sandbox,evidence});
  const save=()=>writeFile(resolve(evidence,'probe.json'),JSON.stringify(row,null,2)+'\n');
  await save();
  const {outcome}=await executeGuiLaunch(launch,args,evidence,row,observer);
  row.outcome=outcome;
  row.process=await validateGuiProcessEvidence(row,observer,launch);
  await save();
  assert(outcome.code===0 && !outcome.signal);
  row.readback=JSON.parse(await readFile(resolve(sandbox,'Saved/PointerProbe.json'),'utf8'));
  await save();
  verifyPointerProbe(row.readback,savedControls);
  console.log({status:'passed',installed,pixels:row.readback.presentation.sceneViewportPixels,
    gains:['entry','door','resumed','muted','final'].map(k=>row.readback[k].audio.musicGain)});
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const args=process.argv.slice(2);
  assert(args.every(arg=>['--installed','--saved-controls'].includes(arg)));
  await probe(args.includes('--installed'),args.includes('--saved-controls'));
}
