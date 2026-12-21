// R24 replaces one interior mesh. Verify independently from the Unreal commandlet.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { contentChanges, hashFile, ROOT } from './visual-upgrade.mjs';
import { masonryDonor, verifyHomeBindings } from './dom-home-qa.mjs';

const same = assert.deepEqual;
const read = async file => JSON.parse(await readFile(file));
const map = 'Brezi/Maps/Brezi.umap';
const mesh = 'Brezi/VisualUpgrade/Dom2/Masonry/SM_Chase';
const donorMesh = '/Game/Brezi/VisualUpgrade/Dom2/Chimney/Geometry/Chimney/StaticMeshes/ChimneyChase_LOD0.ChimneyChase_LOD0';

export function verifyMasonryDelta(clone, runtime, {editorImport=false}={}) {
  assert.equal(clone.packageReceiptSha256, masonryDonor);
  const {delta,compiledGame} = runtime;
  assert.equal(delta.recipeRevision,clone.nativeQualityRecipeRevision);
  same(delta.expectedConfigHashes,clone.sourceHashes.Config);
  const changes = contentChanges(clone.sourceHashes.Source,delta.sourceHashes);
  same(changes.map(r=>r.file),['Home.h','HomeInventory.cpp','HomeQA.cpp','HomeScenes.cpp','PlayerController.cpp']
    .map(name=>'BreziTwin/Brezi'+name));
  assert(changes.every(row=>row.beforeSha256 && row.afterSha256));
  if (editorImport && !compiledGame) return;
  assert.equal(compiledGame?.configuration,'Shipping');
  assert(compiledGame.linkedEntry.codeSection.sha256 && clone.nativeGame.linkedEntry.codeSection.sha256);
  assert.notEqual(compiledGame.linkedEntry.codeSection.sha256,clone.nativeGame.linkedEntry.codeSection.sha256);
}

export function verifyMasonryChanges(clone, changes, {complete=true}={}) {
  assert.equal(clone.packageReceiptSha256,masonryDonor);
  const baseline = clone.sourceHashes.Content;
  assert.equal(baseline[map],'ea256e8404772f10b03004ed8fed6ba3068e2a4c04710ee7054576ce2cb73a50');
  assert(baseline['Data/viewpoints.json'] && !baseline[mesh+'.uasset']);
  const allowed = new Set([map,'Data/viewpoints.json',mesh+'.uasset']);
  for (const {file,beforeSha256,afterSha256} of changes) {
    assert(afterSha256 && beforeSha256!==afterSha256 && allowed.delete(file),'Unexpected masonry change: '+file);
    assert.equal(beforeSha256,baseline[file] ?? null);
  }
  if (complete) same([...allowed],[], 'Incomplete masonry import');
}

// UE may renumber vertices but must preserve every oriented triangle at float precision.
function triangles(points, faces) {
  const keys = points.map(p=>p.map(Math.fround).join(','));
  return faces.map(face=>{
    const [a,b,c] = face.map(i=>keys[i]);
    assert(a && b && c && new Set([a,b,c]).size===3);
    return [[a,b,c],[b,c,a],[c,a,b]].map(t=>t.join('|')).sort()[0];
  }).sort();
}

function near(measured, expected) {
  assert(measured.length===expected.length && measured.every((v,i)=>Math.abs(v-expected[i])<.004),
    'Unexpected pier extent: '+measured+' vs '+expected);
}

export async function verifyMasonryContent(config,clone,changes,report) {
  verifyMasonryChanges(clone,changes);
  const local = file=>read(resolve(config.output,file+'.json'));
  const loadData = file=>read(resolve(config.project,'Content/Data',file+'.json'));
  same(new Set(Object.keys(report.productHashes)),new Set(['lib/kylie-xtra.ts','lib/kylie-geometry.ts','lib/kylie-masonry.ts',
    'lib/twin-render-frame.ts','scripts/unreal/dom-chimney-export.mjs']));
  same(new Set(Object.keys(report.witnesses)),new Set(['visual-baseline-witness.json','dom2-reloaded-witness.json',
    'chimney-before.json','chimney-after.json','chimney-reloaded.json','chimney.json']));
  for(const [name,sha] of Object.entries(report.productHashes)) assert.equal(await hashFile(resolve(ROOT,name)),sha,name);
  for(const [name,sha] of Object.entries(report.witnesses)) assert.equal(await hashFile(resolve(config.output,name)),sha,name);
  same(report.passes.map(p=>p.kind),['masonry']);
  same([report.verifiedOriginalActors,report.verifiedReloadedActors],[6843,6843]);
  same(report.removedActors,[]);
  same(report.addedActors,[]);
  const before=await local('visual-baseline-witness'),after=await local('dom2-reloaded-witness');
  assert.equal(Object.keys(before).length,6843);
  const [path]=Object.keys(before).filter(key=>before[key].tags.includes('K1Part=Chase'));
  same(report.changedActors,[path]);
  const [{geometry,metadata}]=report.passes;
  same(Object.keys(geometry),['Chase']);
  const chase=geometry.Chase;
  same(chase.actors,[path]);
  const old=before[path], [component]=old.components;
  same(old.tags,['BreziK1=Stack','BreziVisualUpgrade20261008','K1Part=Chase']);
  assert(old.hidden && component.collision.includes('NO_COLLISION') && !component.navigation);
  assert.equal(component.mesh,donorMesh);
  same(component.materials,[chase.material]);
  assert(chase.material.endsWith('.M_plaster_7b4d86c8d8'));
  assert.equal(chase.mesh,'/Game/'+mesh+'.SM_Chase');
  component.mesh=chase.mesh;
  same(after,before,'Only K1Part=Chase may receive a new mesh');
  same(verifyHomeBindings(after,await loadData('dom-fittings')),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:report.finalContentHashes['Data/dom-fittings.json']});
  const boxes=await local('chimney-after'),oldBoxes=await local('chimney-before');
  const {sourceHashes,meshes,product}=await local('chimney');
  same(sourceHashes,report.productHashes);
  same(product.shaft,{x:6543,y:-8035,width:400,liner:160,top:6160});
  same(product.finish,{width:497,depth:400,extension:97});
  same(product.stove,{x:6653,y:-7535,z:1409,bore:130});
  assert.equal(product.stoveTravel,285);
  same(product.hatch.pivot,[6423,-8823,670]);
  assert.equal(product.hatch.swing,-98);
  same(chase.bounds,[[634.3,-823.5,0],[684,-782.9,376.2]]);
  near(oldBoxes[path].max,[674.9,-782.9,369.4391]);
  near(boxes[path].min,chase.bounds[0]);
  near(boxes[path].max,chase.bounds[1]);
  near([boxes[path].max[0]],[product.terrace.window/10]);
  oldBoxes[path]=boxes[path];
  same(boxes,oldBoxes,'A protected component moved');
  const {points,faces}=await local('chimney-reloaded');
  const {verticesCm,indices}=meshes.Chase;
  const sourceFaces=Array.from({length:indices.length/3},(_,i)=>indices.slice(i*3,i*3+3));
  assert.equal(chase.triangles,sourceFaces.length);
  same(triangles(points,faces),triangles(verticesCm,sourceFaces),'Saved mesh differs from the K1 export');
  same(await loadData('walking'),await local('geometry/walking'));
  for(const file of ['scene.json','walking.json','hidden-collision.json']){
    assert.equal(await hashFile(resolve(config.output,'final-geometry',file)),clone.geometry.inputHashes[file]);
  }
  const views=await read(resolve(clone.sourceProject,'Content/Data/viewpoints.json'));
  const view=name=>views.views.find(v=>v.id===name);
  for(const key of ['eyeCm','targetCm']){
    view('living-kylie')[key]=view('living-plewa')[key];
    for(const name of ['living-fire','living-plinth'])view(name)[key][1]+=28.5;
  }
  same(await loadData('viewpoints'),views);
  same(metadata,{views:['living-kylie','living-fire','living-plinth']});
  assert.equal(views.views.length,68);
  return {changed:1,added:0,views:views.views.length,axis:[654.3,-803.5]};
}
