import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { domStartupPolicy } from '../scripts/unreal/visual-upgrade.mjs';

test('app and launch fixture keep identical arguments',async()=>{
  const source=await readFile(new URL('../unreal/BreziTwin/Source/BreziTwin/BreziStartupEntry.cpp',import.meta.url),'utf8');
  assert.deepEqual(await domStartupPolicy(resolve(import.meta.dirname,'../unreal/BreziTwin')),
    {fullscreen:true,defaultMouseSensitivity:1.32});
  assert.equal(source,await readFile(new URL('../scripts/unreal/dom-startup-entry.cpp',import.meta.url),'utf8'));
  assert.match(source,/DomDefaults\[\] = \{"-fullscreen", "-BreziOutput=retina",\s*"-BreziView=interior", "-BreziGameplay"\}/);
});
