// Exercise the cooked runtime in a fresh macOS app sandbox. Never read or
// write the user's own settings and named scenes in this diagnostic.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { resolveAppLaunch } from './app-launch.mjs';
import { expectedPoseCount, verifyHomeBindings, verifyHomeFiles } from './dom-home-qa.mjs';
import { checkPackage, configuration, hashFile, requireNativeIdle } from './visual-upgrade.mjs';

const {values} = parseArgs({options:{installed:{type:'boolean'},all:{type:'boolean'},devices:{type:'boolean'}}});
const config = configuration();
const read = async file => JSON.parse(await readFile(file));
const target = await checkPackage(config,{installed:!!values.installed});
const launch = await resolveAppLaunch(target.appPath);
assert.equal(launch.executableSha256,target.bundle.launch.executableSha256);
const stamp = 'HomeQA-' + Date.now() + '-' + randomUUID();
const evidence = resolve(config.output,'qa',stamp);
const sandbox = resolve(homedir(),'Library/Containers/local.brezi.twin/Data/Library/Application Support/BreziTwin/QA',stamp);
const saved = resolve(sandbox,'Saved');
const bindings=verifyHomeBindings(await read(resolve(config.output,'dom2-reloaded-witness.json')),
  await read(resolve(config.project,'Content/Data/dom-fittings.json')));
await requireNativeIdle();
await mkdir(evidence,{recursive:true});
await mkdir(dirname(sandbox),{recursive:true});
await mkdir(sandbox);
const args=['-windowed','-ResX=1920','-ResY=1080','-nosplash','-unattended','-RenderOffScreen',
  '-BreziGameplay','-BreziRenderProfile=performance','-BreziHomeQA','-UserDir='+sandbox+'/',
  '-abslog='+sandbox+'/runtime.log',...(values.all?['-BreziAllPoses']:[]),...(values.devices?['-BreziDevicePhotos']:[])];
const record={startedAt:new Date().toISOString(),app:target.appPath,launch,bindings,args,evidence,sandbox,
  packageReceiptSha256:await hashFile(resolve(config.output,'visual-package.json')),sourceMapSha256:target.sourceMapSha256};
const save=()=>writeFile(resolve(evidence,'run.json'),JSON.stringify(record,null,2)+'\n');
const run=promisify(execFile)(launch.executable,args,{maxBuffer:64*1024*1024,timeout:660000});
record.pid=run.child.pid;
console.log({pid:record.pid, evidence, sandbox});
try {
  const {stdout,stderr}=await run;
  await writeFile(resolve(evidence,'native.log'),stdout+'\n'+stderr);
  record.exited=true;
  await cp(saved,resolve(evidence,'Saved'),{recursive:true,errorOnExist:true,force:false});
  const path=resolve(evidence,'Saved/HomeQA.json');
  record.reportSha256=await hashFile(path);
  const qa=await verifyHomeFiles(path,target);
  assert.equal(qa.poses,values.all ? expectedPoseCount(target) : 4);
  if(values.devices) assert.equal((await read(path)).deviceShots.length,21);
  record.summary=qa;
  console.log(qa);
} finally {
  record.endedAt=new Date().toISOString();
  await save();
}
