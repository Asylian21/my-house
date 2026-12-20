// R23 must keep the original chimney, vertical run, roof, collisions and all other rooms.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { contentChanges, hashFile, ROOT } from './visual-upgrade.mjs';
import { chimneyDonor, verifyHomeBindings } from './dom-home-qa.mjs';

const same = assert.deepEqual;
const read = async file => JSON.parse(await readFile(file));
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Chimney/';
const meshPath = part => folder+'Geometry/Chimney/StaticMeshes/Chimney'+part+'_LOD0';
const vertical = new Set(['DOM_00570','DOM_00571','PH_DOM_01821','DOM_01822','DOM_01823','DOM_01824']);
const stove = new Set([...Array.from({length:17},(_,i)=>'DOM_00'+(553+i)), 'VU_Clipped_NATIVE_02529',
  ...['SHELL','CHAMBER','LOGS','FLAMES','EMBERS'].map(k=>'FXR9_RFIRE_'+k)]);
const parts = ['Chase','Elbow','Trim','Stack','Apron','Crown','Vent','Frame','Seat','Leaf','Latch'];
const hearth = 'M_K1_ClearHearth';

export function verifyChimneyDelta(clone,runtime,{editorImport=false}={}) {
  assert.equal(clone.packageReceiptSha256,chimneyDonor);
  const {delta,compiledGame} = runtime;
  assert.equal(delta.recipeRevision,clone.nativeQualityRecipeRevision);
  same(delta.expectedConfigHashes,clone.sourceHashes.Config);
  const changes = contentChanges(clone.sourceHashes.Source,delta.sourceHashes);
  same(changes.map(r=>r.file),['Home.h','HomeEffects.cpp','HomeInventory.cpp','HomeQA.cpp','HomeScenes.cpp',
    'HomeTechnical.cpp','PlayerController.cpp','PlayerController.h'].map(k=>'BreziTwin/Brezi'+k));
  assert(changes.every(row=>row.beforeSha256 && row.afterSha256));
  if (editorImport && !compiledGame) return;
  assert.equal(compiledGame?.configuration,'Shipping');
  assert(compiledGame.linkedEntry.codeSection.sha256 && clone.nativeGame.linkedEntry.codeSection.sha256);
  assert.notEqual(compiledGame.linkedEntry.codeSection.sha256,clone.nativeGame.linkedEntry.codeSection.sha256);
}

export function verifyChimneyChanges(clone, changes, {complete=true}={}) {
  assert.equal(clone.packageReceiptSha256,chimneyDonor);
  const baseline = clone.sourceHashes.Content;
  assert.equal(baseline[map],'1fb3c51d9a612b99e02c32baef4fc3f63fef633032e78e1b27545314dc6982fb');
  const edits = new Set([map,'Data/viewpoints.json']);
  const additions = new Set([folder+'ImportSettings',folder+hearth,...parts.map(meshPath)].map(path=>path+'.uasset'));
  for (const {file,beforeSha256,afterSha256} of changes) {
    assert(afterSha256 && (beforeSha256 ? edits : additions).delete(file), 'Unexpected chimney asset: '+file);
    assert.equal(beforeSha256,baseline[file] ?? null);
  }
  if (complete) same([...edits,...additions],[], 'Incomplete chimney layout');
}

function near(values, reference, label, tolerance=.004) {
  assert.equal(values.length, reference.length);
  assert(values.every((v,i)=>Math.abs(v-reference[i])<tolerance),label+' measured '+values+' expected '+reference);
}


export async function verifyChimneyContent(config,clone,changes,report) {
  verifyChimneyChanges(clone,changes);
  const local = file=>read(resolve(config.output,file+'.json'));
  const loadData = file=>read(resolve(config.project,'Content/Data',file+'.json'));
  same(new Set(Object.keys(report.productHashes)),new Set(['lib/kylie-xtra.ts','lib/kylie-geometry.ts','lib/kylie-masonry.ts',
    'lib/twin-render-frame.ts','scripts/unreal/dom-chimney-export.mjs']));
  same(new Set(Object.keys(report.witnesses)),new Set(['visual-baseline-witness.json','dom2-reloaded-witness.json',
    'chimney-before.json','chimney-after.json','assets/chimney/Chimney.glb','chimney.json']));
  for(const [name,sha] of Object.entries(report.productHashes))assert.equal(await hashFile(resolve(ROOT,name)),sha,name);
  for(const [name,sha] of Object.entries(report.witnesses))assert.equal(await hashFile(resolve(config.output,name)),sha,name);
  same(report.passes.map(p=>p.kind),['chimney']);
  same([report.verifiedOriginalActors,report.verifiedReloadedActors],[6832,6843]);
  same(report.removedActors,[]);
  const before=await local('visual-baseline-witness'),after=await local('dom2-reloaded-witness');
  const added=Object.keys(after).filter(k=>!(k in before)).sort();
  same(report.addedActors,added);
  assert.equal(added.length,parts.length);
  same(verifyHomeBindings(after,await loadData('dom-fittings')),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:report.finalContentHashes['Data/dom-fittings.json']});
  const boxes=await local('chimney-after'),oldBoxes=await local('chimney-before');
  const [{geometry,metadata}]=report.passes;
  const {sourceHashes,meshes,product}=await local('chimney');
  same(sourceHashes,report.productHashes);
  same(product.stove,{x:6653,y:-7535,z:1409,bore:130});
  same(product.shaft,{x:6543,y:-8035,width:400,liner:160,top:6160});
  same(product.hatch.pivot,[6423,-8823,670]);
  assert.equal(product.hatch.swing,-98);
  same(Object.keys(geometry).sort(),[...parts].sort());
  same(Object.keys(meshes).sort(),[...parts].sort());
  const changed=[];
  for(const [path,source] of Object.entries(before)) {
    const id=source.label.split(' · ')[0];
    const expected=structuredClone(source);
    if(vertical.has(id) || stove.has(id)) {
      expected.tags.push(vertical.has(id)?'BreziK1=Vertical':'BreziK1=Stove');
      expected.tags.sort();
      assert(!source.hidden && source.components[0].visible && !source.components[0].hiddenInGame,id);
      changed.push(path);
    }
    if(id==='DOM_00562'){
      const [c]=expected.components;
      assert(c.materials[0].endsWith('.M_Glasshouse_FloatGlass'));
      c.materials=['/Game/'+folder+hearth+'.'+hearth];
    }
    same(after[path],expected,id);
    same(boxes[path],oldBoxes[path],id+' moved');
  }
  same(changed.sort(),report.changedActors);
  assert.equal(changed.length,vertical.size+stove.size);
  same(parts.flatMap(k=>geometry[k].actors).sort(),added);
  for(const key of parts) {
    const model=meshes[key],saved=geometry[key],path=saved.actors[0];
    const row=after[path],[c]=row.components,door=key==='Leaf'||key==='Latch';
    assert(row.hidden && c.visible && !c.hiddenInGame && !c.navigation && c.collision.includes('NO_COLLISION'),key);
    assert(c.mobility.includes(door?'MOVABLE':'STATIC'),key);
    same(row.tags,['BreziVisualUpgrade20261008','BreziK1='+(door?'Leaf':'Stack'),'K1Part='+key].sort());
    assert.equal(row.label,'Dom / Krb / '+model.label);
    assert.equal(c.mesh,'/Game/'+meshPath(key)+'.Chimney'+key+'_LOD0');
    assert.equal(saved.mesh,c.mesh);
    same(c.materials,[saved.material]);
    assert.equal(model.indices.length,3*saved.triangles);
    for(const [i,op] of [Math.min,Math.max].entries()){
      const bounds=[0,1,2].map(n=>op(...model.verticesCm.map(v=>v[n])));
      near(boxes[path][i?'max':'min'],bounds,key);
      near(saved.bounds[i],bounds,key);
    }
  }
  const [chase,extents]=geometry.Chase.bounds;
  near(chase,[634.3,-823.5,0],'Corner return');
  assert.equal(product.stoveTravel,285);
  near([geometry.Stack.bounds[0][1],geometry.Stack.bounds[1][1]],[-823.5,-783.5],'Full visible 40 cm pier');
  assert(extents[0]<product.terrace.window/10,'Wall overlaps fixed glazing');
  assert(geometry.Leaf.bounds[1][1]<product.terrace.face/10,'Door behind cladding');
  const input=await local('geometry/walking');
  same(await loadData('walking'),input,'Stove footprint and passage must stay unchanged');
  for(const file of ['scene.json','walking.json','hidden-collision.json']){
    assert.equal(await hashFile(resolve(config.output,'final-geometry',file)),clone.geometry.inputHashes[file]);
  }
  const views=await read(resolve(clone.sourceProject,'Content/Data/viewpoints.json'));
  const additions=await read(resolve(import.meta.dirname,'dom-chimney-views.json'));
  views.views.push(...additions);
  same(await loadData('viewpoints'),views);
  same(metadata,{views:additions.map(v=>v.id)});
  assert.equal(views.views.length,68);
  return {changed:changed.length,added:added.length,views:views.views.length,axis:[654.3,-803.5]};
}
