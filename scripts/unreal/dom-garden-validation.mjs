import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gardenDonor, verifyHomeBindings } from './dom-home-qa.mjs';
import { contentChanges, hashFile } from './visual-upgrade.mjs';

const same = assert.deepEqual;
const read = async file => JSON.parse(await readFile(file,'utf8'));
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Garden33/';
const score = 'Brezi/VisualUpgrade/Dom2/Atmosphere/S_DomGarden';
const finishes = {M_blade_e9a8fa71bc:92, M_blade_ec79480eb2:18, M_yard_b0231e6a85:1,
  M_water_7fb78b672d:1, M_tile_7cf8a04842:4, M_tile_57cc9ce388:5,
  M_FireR9_Flames:1, M_FireR9_Logs:1, M_FireR9_Embers:1};

export function verifyGardenDelta(clone, runtime, {editorImport=false}={}) {
  assert.equal(clone.packageReceiptSha256,gardenDonor);
  assert.equal(clone.sourceHashes.Content[map],'f553a51b9cee39160ca6e9c53a880c3bdf8ee990309f3e161a3895e3d5146c38');
  const {delta,compiledGame} = runtime;
  assert.equal(delta.recipeRevision,clone.nativeQualityRecipeRevision);
  same(delta.expectedConfigHashes,clone.sourceHashes.Config);
  const files = ['GameEngine.cpp','LoadingScreen.cpp','LoadingScreen.h','Home.cpp','Home.h','HomeEffects.cpp','HomeEffects.h',
    'NavigationPolicy.h','Pawn.h','PlayerController.cpp','PlayerController.h','PointerProbe.cpp','StartupEntry.cpp','Twin.Build.cs'];
  same(contentChanges(clone.sourceHashes.Source,delta.sourceHashes).map(r=>r.file),
    files.map(file=>'BreziTwin/Brezi'+file).sort());
  if (!editorImport) {
    assert.equal(compiledGame?.configuration,'Shipping');
    assert.notEqual(compiledGame.linkedEntry.codeSection.sha256,clone.nativeGame.linkedEntry.codeSection.sha256);
  }
}

export async function verifyGarden(config, clone, changes, report) {
  const local = name=>resolve(config.output,name);
  for (const name of ['visual-baseline-witness.json','dom2-reloaded-witness.json'])
    assert.equal(await hashFile(local(name)),report.witnesses[name]);
  for (const name of ['dom-garden-import.py','dom_garden.py','dom-ambient.mjs','dom_exterior_materials.py',
    'dom-joinery-import.py','dom_side_approach.py','dom_fittings.py','dom_fittings_geometry.py',
    'visual-upgrade-import.py','visual-upgrade-exterior.py','visual-upgrade-interior.py',
    'photoreal-interior.py','photoreal-exterior.py','performance-optimize.py'])
    assert.equal(await hashFile(resolve(import.meta.dirname,name)),report.pipelineFiles[name],name);
  const before = await read(local('visual-baseline-witness.json'));
  const after = await read(local('dom2-reloaded-witness.json'));
  same([Object.keys(before).length,Object.keys(after).length],[6935,6937]);
  same(report.removedActors,[]);
  same(report.passes.map(r=>r.kind),['garden']);
  const garden=report.passes[0];
  same(garden.score,{channels:2,rate:32000,seconds:160,path:'/Game/'+score+'.S_DomGarden',
    wavSha256:await hashFile(local('S_DomGarden.wav'))});
  const counts={}, bindings=[], changed=new Set();
  for (const [actor,row] of Object.entries(before)) {
    for (const c of row.components) {
      c.materials?.forEach((old,slot)=>{
        const id=old?.split('.').at(-1);
        if (!Object.hasOwn(finishes,id)) return;
        counts[id]=(counts[id]??0)+1;
        const next='/Game/'+folder+id+'.'+id;
        c.materials[slot]=next;
        bindings.push({actor,component:c.path,slot,before:old,after:next});
        changed.add(actor);
      });
    }
    if (row.label==='FXR9_RFIRE_LOGS') {
      const [c]=row.components, part=garden.geometry.SplitLogs;
      assert(c.mesh.endsWith('.KylieLogs_LOD0') && c.collision.includes('NO_COLLISION') && !c.navigation);
      assert.equal(part.actor,actor);
      assert.equal(part.mesh,'/Game/'+folder+'SM_SplitLogs.SM_SplitLogs');
      assert.equal(part.triangles,2622);
      for (const [i,[low,high]] of [[657.5,687.46],[-785.13,-759.7],[54.05,68.21]].entries())
        assert(part.bounds[0][i]>=low && part.bounds[1][i]<=high);
      c.mesh=part.mesh;
    }
    same(after[actor],row,'Protected transform, collision, geometry or unrelated material changed '+actor);
  }
  same(counts,finishes);
  same(garden.bindings,bindings);
  same([...changed].sort(),report.changedActors);
  const added=Object.keys(after).filter(key=>!before[key]).sort();
  same(added,report.addedActors.toSorted());
  same(added,Object.values(garden.geometry).map(v=>v.actor).filter(a=>!before[a]).sort());
  for (const [name,triangles,top] of [['TerraceTurf',336,-1.85],['TerraceFold',78,0]]) {
    const part=garden.geometry[name], row=after[part.actor], [c]=row.components;
    assert.equal(part.triangles,triangles);
    assert(Math.abs(part.bounds[1][2]-top)<.001 && part.bounds[0][2]<-6.5);
    assert.equal(c.mesh,'/Game/'+folder+'SM_'+name+'.SM_'+name);
    assert(row.tags.includes('GardenPart='+name) && !row.hidden && c.visible && !c.hiddenInGame &&
      !c.navigation && c.collision.includes('NO_COLLISION') && c.mobility.includes('STATIC'));
  }
  const assets=[...Object.keys(finishes),'SM_TerraceTurf','SM_TerraceFold','SM_SplitLogs'].map(name=>folder+name+'.uasset');
  same(changes.map(r=>r.file).sort(),[map,...assets,score+'.uasset'].sort());
  assert(changes.every(r=>r.file===map || !r.beforeSha256));
  for (const [name,hash] of Object.entries(clone.geometry.inputHashes))
    assert.equal(await hashFile(local('final-geometry/'+name)),hash);
  const data=await read(resolve(config.project,'Content/Data/dom-fittings.json'));
  same(verifyHomeBindings(after,data),{fittings:147,tilt:15,moving:543,switches:15});
}
