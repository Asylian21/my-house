// Validate the saved east entrance against the R19 donor, including both AC collision boxes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { contentChanges, hashFile, ROOT } from './visual-upgrade.mjs';
import { entranceDonor, verifyHomeBindings } from './dom-home-qa.mjs';

const same = assert.deepEqual;
const read = async file => JSON.parse(await readFile(file));
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Entrance/';
const surfaces = ['DOM_00001','parcel_outer_raw_soil','DOM_00007','DOM_00008','verge_DOM_00007','verge_DOM_00008',
  'DOM_00051','DOM_00052','DOM_00053','DOM_00058','DOM_00059','VU_Clipped_DOM_00051','VU_Clipped_DOM_00052',
  'VU_SurfaceRoundtripR1_DOM_00059'];
const handles = ['DOM_00385','DOM_00386','DOM_00387','DOM_00388'];
const wicket = 'Dom 2 / DomGatePedestrian / WicketHardware';
const block = ['BlockAxe','BlockBody','Handle'].map(k=>'Dom / Drevník / '+k);
const paving = 'Dom / Drevník / Paving';
const ac = 'Dom 2 / Vonkajšia klimatizačná jednotka ';
const wall = 'Dom 2 / Outdoor condensers / walking clearance';
const ground = 'Dom 2 / Office condenser / walking clearance';

export function verifyEntranceDelta(clone,runtime,{editorImport=false}={}) {
  assert.equal(clone.packageReceiptSha256,entranceDonor);
  const {delta,compiledGame} = runtime;
  assert.equal(delta.recipeRevision,clone.nativeQualityRecipeRevision);
  same(delta.expectedConfigHashes,clone.sourceHashes.Config);
  const changes = contentChanges(clone.sourceHashes.Source,delta.sourceHashes);
  same(changes.map(r=>r.file),['BreziTwin/BreziDoors.cpp','BreziTwin/BreziHomeInventory.cpp']);
  assert(changes.every(row=>row.beforeSha256 && row.afterSha256));
  if (editorImport && !compiledGame) return;
  assert.equal(compiledGame?.configuration,'Shipping');
  assert(compiledGame.linkedEntry.codeSection.sha256 && clone.nativeGame.linkedEntry.codeSection.sha256);
  assert.notEqual(compiledGame.linkedEntry.codeSection.sha256,clone.nativeGame.linkedEntry.codeSection.sha256);
}

export function verifyEntranceChanges(clone, changes, {complete=true}={}) {
  assert.equal(clone.packageReceiptSha256,entranceDonor);
  const baseline = clone.sourceHashes.Content;
  assert.equal(baseline[map],'365611c453d644709ac7da72d6be6b94df04e6cee33989377ea8f54e9161634f');
  const edits = new Set([map,'Data/viewpoints.json','Data/walking.json']);
  const additions = new Set(['SM_Paving','Cooling/ImportSettings','Cooling/Geometry/OfficeUnit/StaticMeshes/GH_Shell_OfficeUnit',
    ...surfaces.map(k=>'Side/SM_'+k)].map(k=>folder+k+'.uasset'));
  for (const {file,beforeSha256,afterSha256} of changes) {
    assert(afterSha256 && (beforeSha256 ? edits : additions).delete(file), 'Unexpected entrance asset: '+file);
    assert.equal(beforeSha256,baseline[file] ?? null);
  }
  if (complete) same([...edits,...additions],[], 'Incomplete east entrance');
}

function near(values, reference, label, tolerance=.004) {
  assert.equal(values.length, reference.length);
  assert(values.every((v,i)=>Math.abs(v-reference[i])<tolerance),label+' measured '+values+' expected '+reference);
}

export async function verifyEntranceContent(config,clone,changes,report) {
  verifyEntranceChanges(clone,changes);
  for (const [file,sha] of Object.entries(report.productHashes)) assert.equal(await hashFile(resolve(ROOT,file)),sha,file);
  for (const [file,sha] of Object.entries(report.witnesses)) assert.equal(await hashFile(resolve(config.output,file)),sha,file);
  same(report.passes.map(p=>p.kind),['entrance']);
  same([report.verifiedOriginalActors,report.verifiedReloadedActors],[6831,6832]);
  const loadData = name => read(resolve(config.project,'Content/Data',name+'.json'));
  const local = file => read(resolve(config.output,file+'.json'));
  const before = await local('visual-baseline-witness');
  const after = await local('dom2-reloaded-witness');
  same(verifyHomeBindings(after,await loadData('dom-fittings')),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:report.finalContentHashes['Data/dom-fittings.json']});
  same(report.removedActors,[]);
  const boxes = await local('entrance-after'), original = await local('entrance-before');
  const labels = new Map(Object.entries(after).map(([k,r])=>[r.label.split(' · ')[0],k]));
  const modified = new Set([...surfaces,paving,...block,...handles,wicket,ac+1,ac+2,wall]);
  same(report.addedActors,[labels.get(ground)]);
  same(Object.keys(after).filter(k=>!before[k]),report.addedActors);
  same(Object.keys(before).filter(k=>!after[k]),[]);
  const changed=[];
  for(const [k,source] of Object.entries(before)) {
    const row=after[k];
    if (JSON.stringify(row)===JSON.stringify(source)) continue;
    const label=row.label.split(' · ')[0];
    assert(modified.delete(label),'Unexpected changed actor: '+label);
    changed.push(k);
    const copy=structuredClone(source), [c]=copy.components;
    if ([...surfaces,paving,ac+2].includes(label)) {
      const mesh=row.components[0].mesh;
      assert(mesh.startsWith('/Game/'+folder));
      c.mesh=mesh;
    }
    if (!surfaces.includes(label) && label!==paving) {
      same(row.transform[1],source.transform[1]);
      if (label!==wall && label!==wicket) same(row.transform[2],source.transform[2]);
      copy.transform=c.transform=row.transform;
    }
    same(row,copy,label);
  }
  same([...modified],[]);
  same(changed.sort(),report.changedActors);
  const proxy=structuredClone(after[labels.get(wall)]), extra=after[labels.get(ground)];
  proxy.label=ground;
  proxy.transform=proxy.components[0].transform=extra.transform;
  proxy.components[0].path=labels.get(ground)+'.StaticMeshComponent0';
  same(extra,proxy,'Ground unit must have an independent, invisible blocking collider');
  const bounds = name => {
    const box=boxes[labels.get(name)];
    assert(box,'No bounds for '+name);
    return [...box.min,...box.max];
  };
  for (const name of [ac+1,wall]) near(bounds(name),[1284.015,-89.395,5,1338.74,-.605,85.61],name);
  for (const name of [ac+2,ground]) near(bounds(name),[1284.02,464.405,-4.5,1338.74,553.195,72.61],name);
  near(bounds('DOM_00384').filter((_,i)=>i%3===1),[48.1,121.9],'Outside door');
  for(const name of handles) {
    const box=bounds(name);
    near([(box[1]+box[4])/2],[114.2],name);
  }
  same(after[labels.get(wicket)].transform[2],[1,-1,1]);
  for(const name of block) {
    const prior=original[labels.get(name)];
    near(bounds(name),[...prior.min,...prior.max].map((v,i)=>v+[25,60,0][i%3]),name);
  }
  near(bounds(paving).filter((_,i)=>i%3===1),[165,776],'Paving');
  near([bounds('Dom / Drevník / Roof')[1]],[165],'Roof');
  // Both the joint bed and the visible slabs must meet the ramp. Inspect the
  // imported coordinates after reload, independently of the Babylon normals.
  const edge=await local('paving-edge');
  for(const [y,offset,columns] of [[165,.2,[1329,1411.33333,1493.66667,1576]],
    [165.2,0,[1329.2,1411.13333,1411.53333,1493.46667,1493.86667,1575.8]]]){
    for(const x of columns){
      const samples=edge.filter(p=>Math.abs(p[0]-x)<.01 && Math.abs(p[1]-y)<.01);
      const surface=Math.max(-4.5,-1.5-9.5*(x-1283.8)/(1899.07719-1283.8));
      near([Math.max(...samples.map(p=>p[2]))],[surface-offset],'Paving at '+x);
    }
  }
  same(await local('side-grass-before'),await local('side-grass-after'));
  const oldSite=await local('side-before'),site=await local('side-after');
  same(Object.keys(site).sort(),Object.keys(oldSite).sort());
  for(const [key,record] of Object.entries(site)) {
    if(!surfaces.includes(key)) same(record,oldSite[key],key);
    else assert.notEqual(record.asset,oldSite[key].asset);
  }
  const path=site.DOM_00058.points;
  near(path.map(p=>p[1]).sort((a,b)=>a-b),[5,5,5,165,165,165],'Ramp');
  for(const y of [5,165]) {
    const line=path.filter(p=>Math.abs(p[1]-y)<.003).sort((a,b)=>a[0]-b[0]);
    near(line.map(p=>p[0]),[1283.8, y===5?1588.09664:1588.67719,y===5?1898.49664:1899.07719],'Boundary');
  }
  for(const file of ['scene','walking','hidden-collision']){
    const target=file+'.json';
    const sha=file==='scene'?clone.geometry.inputHashes[target]:report.finalContentHashes['Data/'+target];
    assert.equal(await hashFile(resolve(config.output,'final-geometry',target)),sha);
  }
  const walking=await local('geometry/walking');
  for (const key of ['walkSurfaces','staticBlockers','capturedClosedBlockers']){
    const ids = new Set(key==='capturedClosedBlockers'?handles:['DOM_00001','DOM_00007','DOM_00008','DOM_00058']);
    same(new Set(report.passes[0].metadata[key]),ids);
    for(const entry of walking[key]) if(ids.delete(entry.objectId))entry.nativeBoundsCm=boxes[labels.get(entry.objectId)];
    assert.equal(ids.size,0);
  }
  same(await loadData('walking'),walking,'Walking geometry and saved meshes differ');
  const old=await read(resolve(clone.sourceProject,'Content/Data/viewpoints.json')),views=await loadData('viewpoints');
  same(views.views.map(v=>v.id),old.views.map(v=>v.id));
  for (const [i,v] of views.views.entries()) {
    if (!['office-east','chopping-block','climate','hood-outlet'].includes(v.id)) same(v,old.views[i]);
  }
  return {passed:true,map:report.sourceMapSha256,changed:changed.length,added:1,pathWidthMm:1600};
}
