// Confirm the R21 heating layout against the saved actors and live walking geometry.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { contentChanges, hashFile, ROOT } from './visual-upgrade.mjs';
import { turnDonor, verifyHomeBindings } from './dom-home-qa.mjs';

const same = assert.deepEqual;
const read = async file => JSON.parse(await readFile(file));
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Turn/Plant/';
const meshPath = part => folder+'Geometry/HeatingBHardware/StaticMeshes/Utility'+part+'_LOD0';
const parts = ['Steel','Graphite','Enamel','Amber','Instruments','Connector','Jacket','Mounts','Rims'];
const stack = 'COLL_3bd96fa0a2e3cd88f0fa';
const buffer = [988.1,18.6,1083.9,114.4];
const footprint = {
  COLL_2218509183f0a718e00e: [1149.4,208.5,1215,257.3], // boiler
  COLL_8750659d5166d0369a36: [1106.5,221.9,1149.4,243.9], // burner
  COLL_f9a4e922db0463a5268d: [1160.6,138.5,1222,199.9], // hopper
  [stack]: [1284,214.9,1329,250.9],
};

// Bound the *avatar* against the saved tank and hopper boxes. This is a
// playback check only, independent of any installation or service clearances.
export function turnWalkClearance(samples,radiusCm) {
  const active = samples.filter(s=>(s.technicalLayout ?? 0)===0);
  assert(active.some(s=>s.regions.includes('ROOM-1-07')),'No default utility room samples');
  const result={};
  for (const [name,[x0,y0,x1,y1]] of Object.entries({buffer,hopper:footprint.COLL_f9a4e922db0463a5268d})) {
    result[name]=Math.min(...active.map(({capsuleCenterCm:[x,y]})=>
      Math.hypot(Math.max(0,x0-x,x-x1),Math.max(0,y0-y,y-y1))-radiusCm));
    assert(result[name]>=0,'Walk intersects the '+name);
  }
  return result;
}

export function verifyTurnDelta(clone,runtime,{editorImport=false}={}) {
  assert.equal(clone.packageReceiptSha256,turnDonor);
  const {delta,compiledGame} = runtime;
  assert.equal(delta.recipeRevision,clone.nativeQualityRecipeRevision);
  same(delta.expectedConfigHashes,clone.sourceHashes.Config);
  const changes = contentChanges(clone.sourceHashes.Source,delta.sourceHashes);
  same(changes.map(r=>r.file),['HomeEffects','HomeInventory','HomeQA','PlayerController'].map(k=>'BreziTwin/Brezi'+k+'.cpp'));
  assert(changes.every(row=>row.beforeSha256 && row.afterSha256));
  if (editorImport && !compiledGame) return;
  assert.equal(compiledGame?.configuration,'Shipping');
  assert(compiledGame.linkedEntry.codeSection.sha256 && clone.nativeGame.linkedEntry.codeSection.sha256);
  assert.notEqual(compiledGame.linkedEntry.codeSection.sha256,clone.nativeGame.linkedEntry.codeSection.sha256);
}

export function verifyTurnChanges(clone, changes, {complete=true}={}) {
  assert.equal(clone.packageReceiptSha256,turnDonor);
  const baseline = clone.sourceHashes.Content;
  assert.equal(baseline[map],'0f3b6c13e74cbd41679f8b7da922d4ff61016578b382111e2c1457a4957e3cc3');
  const edits = new Set([map,'Data/viewpoints.json','Data/walking.json','Data/hidden-collision.json']);
  const additions = new Set([folder+'ImportSettings',...parts.map(meshPath)].map(path=>path+'.uasset'));
  for (const {file,beforeSha256,afterSha256} of changes) {
    assert(afterSha256 && (beforeSha256 ? edits : additions).delete(file), 'Unexpected heating asset: '+file);
    assert.equal(beforeSha256,baseline[file] ?? null);
  }
  if (complete) same([...edits,...additions],[], 'Incomplete heating layout');
}

function near(values, reference, label, tolerance=.004) {
  assert.equal(values.length, reference.length);
  assert(values.every((v,i)=>Math.abs(v-reference[i])<tolerance),label+' measured '+values+' expected '+reference);
}

function checkPose(source,row,role,name) {
  const [offset,rotation,scale]=row.transform;
  let translation, yaw=0, size=[1,1,1];
  if (role==='Wall') translation=[0,0,0];
  else if (role==='Service' || role==='ServiceBox' || name===stack) {
    const [x,y,z]=source.transform[0];
    translation=[x,y+(name===stack?-37:102.9),z];
    size=source.transform[2];
  } else if (role==='Buffer') {
    if (/^DOM_008(2[5-9]|34)$/.test(name)) translation=[15,-1.2,0];
    else {
      assert(/^DOM_0083[0-35-6]$/.test(name) || name==='Heating B | Brass',name);
      translation=[1103.7,-954.5,0];
      yaw=Math.PI/2;
    }
  } else {
    translation=[2220.1,433.4,0];
    yaw=Math.PI;
  }
  near(offset,translation,name);
  near(scale,size,name);
  // A quaternion and its negative encode the same orientation.
  const q=[0,0,Math.sin(yaw/2),Math.cos(yaw/2)];
  near([Math.abs(q.reduce((sum,v,i)=>sum+v*rotation[i],0))],[1],name,1e-8);
}

export async function verifyTurnContent(config,clone,changes,report) {
  verifyTurnChanges(clone,changes);
  same(new Set(Object.keys(report.productHashes)),new Set(['lib/technical-equipment.json','lib/archive/technical-equipment-r20.json']));
  same(new Set(Object.keys(report.witnesses)),new Set(['visual-baseline-witness.json','dom2-reloaded-witness.json',
    'turn-before.json','turn-after.json','assets/utility-hardware/HeatingBHardware.glb','assets/utility-hardware/geometry.json']));
  for (const [file,sha] of Object.entries(report.productHashes)) assert.equal(await hashFile(resolve(ROOT,file)),sha,file);
  for (const [file,sha] of Object.entries(report.witnesses)) assert.equal(await hashFile(resolve(config.output,file)),sha,file);
  same(report.passes.map(p=>p.kind),['turn']);
  same([report.verifiedOriginalActors,report.verifiedReloadedActors],[6832,6832]);
  same(report.addedActors,[]);
  same(report.removedActors,[]);
  const loadData = name => read(resolve(config.project,'Content/Data',name+'.json'));
  const local = file => read(resolve(config.output,file+'.json'));
  const before = await local('visual-baseline-witness');
  const after = await local('dom2-reloaded-witness');
  same(Object.keys(after).sort(),Object.keys(before).sort());
  same(verifyHomeBindings(after,await loadData('dom-fittings')),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:report.finalContentHashes['Data/dom-fittings.json']});
  const boxes = await local('turn-after');
  const [{geometry,metadata}]=report.passes;
  const labels = new Map(Object.entries(after).map(([k,r])=>[r.label.split(' · ')[0],k]));
  const changed=[],counts={};
  same(Object.keys(geometry).sort(),[...parts].sort());
  for(const [k,source] of Object.entries(before)) {
    const row=after[k];
    if (JSON.stringify(row)===JSON.stringify(source)) continue;
    const name=source.label.split(' · ')[0];
    const role=source.tags.find(t=>t.startsWith('BreziTechMove='))?.split('=')[1];
    assert(['Unit','Proxy','Buffer','Service','ServiceBox','Wall'].includes(role),'Unexpected changed actor: '+name);
    changed.push(k);
    counts[role]=(counts[role]??0)+1;
    const copy=structuredClone(source), [c]=copy.components;
    checkPose(source,row,role,name);
    copy.transform=c.transform=row.transform;
    if (role==='Wall') {
      const part=source.tags.find(t=>t.startsWith('BoilerPart='))?.split('=')[1] ?? name.split(' | ')[1];
      const saved=geometry[part];
      assert.equal(saved.actor,k);
      c.mesh='/Game/'+meshPath(part)+'.Utility'+part+'_LOD0';
      assert.equal(saved.mesh,c.mesh);
      near(boxes[k].min,saved.bounds[0],name);
      near(boxes[k].max,saved.bounds[1],name);
      assert.equal(saved.triangles,saved.lods[0]);
      if (part==='Connector') copy.label='Dom / Technická miestnosť / Priamy dymovod cez fasádu';
    }
    if (role==='ServiceBox') near([...boxes[k].min,...boxes[k].max],[970.1,206.9,120,1024.1,258.9,225],name);
    same(row,copy,name);
  }
  same(counts,{Unit:49,Proxy:4,Buffer:13,Service:6,ServiceBox:1,Wall:9});
  same(changed.sort(),report.changedActors);
  for (const [name,expected] of Object.entries({...footprint,DOM_00826:buffer,
    DOM_00782:footprint.COLL_2218509183f0a718e00e,DOM_00810:footprint.COLL_f9a4e922db0463a5268d})) {
    const {min,max}=boxes[labels.get(name)];
    near([min[0],min[1],max[0],max[1]],expected,name);
  }
  near(geometry.Connector.bounds.flat(),[1228.9,220.65,89.15,1285,245.15,113.65],'Straight connector');
  for (const f of ['scene','walking','hidden-collision']) {
    const file=f+'.json';
    const expected=f==='scene'?clone.geometry.inputHashes[file]:report.finalContentHashes['Data/'+file];
    assert.equal(await hashFile(resolve(config.output,'final-geometry',file)),expected);
    if (f==='scene') continue;
    const original=await local('geometry/'+f);
    for (const key of f==='walking'?['walkSurfaces','staticBlockers','capturedClosedBlockers']:['objects']) {
      const ids=new Set(key==='objects'?Object.keys(footprint):key==='staticBlockers'?['DOM_00826']:[]);
      same([...metadata[key]].sort(),[...ids].sort());
      for (const record of original[key]) {
        const name=record.objectId??record.id;
        if (ids.delete(name)) record.nativeBoundsCm=boxes[labels.get(name)];
      }
      assert.equal(ids.size,0);
    }
    same(await loadData(f),original,'Collision records and saved meshes differ: '+file);
  }
  const views=await loadData('viewpoints');
  const old=await read(resolve(clone.sourceProject,'Content/Data/viewpoints.json'));
  same(views.views.map(v=>v.id),old.views.map(v=>v.id));
  const cameras=['room-1-07','boiler','boiler-cabinet','boiler-facade','boiler-stack','core-service','core-air','hood-duct'];
  same(metadata.views,cameras);
  for (const [i,v] of views.views.entries()) {
    if (!cameras.includes(v.id)) same(v,old.views[i]);
    else assert.notDeepEqual(v,old.views[i],v.id);
  }
  return {passed:true,map:report.sourceMapSha256,counts,axisCm:232.9};
}
