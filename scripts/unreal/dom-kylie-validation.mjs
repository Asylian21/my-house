// Bound R22 to the existing C/B/B map, measured pipe and original interactions.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { contentChanges, hashFile, ROOT } from './visual-upgrade.mjs';
import { kylieDonor, verifyHomeBindings } from './dom-home-qa.mjs';

const same = assert.deepEqual;
const read = async file => JSON.parse(await readFile(file));
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Kylie/';
const meshPath = part => folder+'Geometry/Kylie/StaticMeshes/Kylie'+part+'_LOD0';
const slots = ['Guard','Plinth','Lid','Rim','Glass','Upper','Lower','Reveal','Stiles','Hearth',
  'Dial','Handle','Hinges','Grate','Latch','Slots','Lever','Throat','Collar'];
const effects = ['Shell','Chamber','Logs','Flames','Embers'];
const parts = [...slots,...effects];
const assignments = new Map([
  ...slots.map((part,i)=>['DOM_00'+(553+i),part]),
  ...effects.map(part=>['FXR9_RFIRE_'+part.toUpperCase(),part]),
  ['VU_Clipped_NATIVE_02529','Shell'],
]);

export function verifyKylieDelta(clone,runtime,{editorImport=false}={}) {
  assert.equal(clone.packageReceiptSha256,kylieDonor);
  const {delta,compiledGame} = runtime;
  assert.equal(delta.recipeRevision,clone.nativeQualityRecipeRevision);
  same(delta.expectedConfigHashes,clone.sourceHashes.Config);
  const changes = contentChanges(clone.sourceHashes.Source,delta.sourceHashes);
  same(changes.map(r=>r.file),['HomeEffects','HomeInventory','HomeQA'].map(k=>'BreziTwin/Brezi'+k+'.cpp'));
  assert(changes.every(row=>row.beforeSha256 && row.afterSha256));
  if (editorImport && !compiledGame) return;
  assert.equal(compiledGame?.configuration,'Shipping');
  assert(compiledGame.linkedEntry.codeSection.sha256 && clone.nativeGame.linkedEntry.codeSection.sha256);
  assert.notEqual(compiledGame.linkedEntry.codeSection.sha256,clone.nativeGame.linkedEntry.codeSection.sha256);
}

export function verifyKylieChanges(clone, changes, {complete=true}={}) {
  assert.equal(clone.packageReceiptSha256,kylieDonor);
  const baseline = clone.sourceHashes.Content;
  assert.equal(baseline[map],'9585aa0e2a751ef1ac89cd4e41d37fe90e663ec900de94d2ef75b26cb47f82c2');
  const edits = new Set([map,'Data/viewpoints.json','Data/walking.json']);
  const additions = new Set([folder+'ImportSettings',...parts.map(meshPath)].map(path=>path+'.uasset'));
  for (const {file,beforeSha256,afterSha256} of changes) {
    assert(afterSha256 && (beforeSha256 ? edits : additions).delete(file), 'Unexpected stove asset: '+file);
    assert.equal(beforeSha256,baseline[file] ?? null);
  }
  if (complete) same([...edits,...additions],[], 'Incomplete stove layout');
}

function near(values, reference, label, tolerance=.004) {
  assert.equal(values.length, reference.length);
  assert(values.every((v,i)=>Math.abs(v-reference[i])<tolerance),label+' measured '+values+' expected '+reference);
}


export async function verifyKylieContent(config,clone,changes,report) {
  verifyKylieChanges(clone,changes);
  const local = file=>read(resolve(config.output,file+'.json'));
  const loadData = file=>read(resolve(config.project,'Content/Data',file+'.json'));
  same(new Set(Object.keys(report.productHashes)),new Set(['lib/kylie-xtra.ts','lib/kylie-geometry.ts',
    'lib/twin-render-frame.ts','scripts/unreal/dom-kylie-export.mjs']));
  same(new Set(Object.keys(report.witnesses)),new Set(['visual-baseline-witness.json','dom2-reloaded-witness.json',
    'kylie-before.json','kylie-after.json','assets/kylie/Kylie.glb','kylie.json']));
  for(const [name,sha] of Object.entries(report.productHashes))assert.equal(await hashFile(resolve(ROOT,name)),sha,name);
  for(const [name,sha] of Object.entries(report.witnesses))assert.equal(await hashFile(resolve(config.output,name)),sha,name);
  same(report.passes.map(p=>p.kind),['kylie']);
  same([report.verifiedOriginalActors,report.verifiedReloadedActors],[6832,6832]);
  same(report.addedActors,[]);
  same(report.removedActors,[]);
  const before=await local('visual-baseline-witness'),after=await local('dom2-reloaded-witness');
  same(Object.keys(after).sort(),Object.keys(before).sort());
  same(verifyHomeBindings(after,await loadData('dom-fittings')),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:report.finalContentHashes['Data/dom-fittings.json']});
  const boxes=await local('kylie-after'),oldBoxes=await local('kylie-before');
  const [{geometry,metadata}]=report.passes;
  const {sourceHashes,meshes,product}=await local('kylie');
  same(sourceHashes,report.productHashes);
  same([product.article,product.width,product.depth,product.height],['077101',604,406,1401]);
  same(Object.keys(geometry).sort(),[...parts].sort());
  const ids=new Map(Object.entries(before).map(([path,r])=>[r.label.split(' · ')[0],path]));
  const changed=[];
  for(const [path,source] of Object.entries(before)) {
    const id=source.label.split(' · ')[0],key=assignments.get(id);
    const row=after[path];
    if(!key) {
      same(row,source,id);
      continue;
    }
    const model=meshes[key],saved=geometry[key];
    assert(saved.actors.includes(path),id);
    const copy=structuredClone(source),[c]=copy.components;
    c.mesh='/Game/'+meshPath(key)+'.Kylie'+key+'_LOD0';
    c.materials=[saved.material];
    if(id.startsWith('DOM_'))copy.label=id+' · Kylie Xtra · '+model.label;
    if(['Rim','Hearth','Dial','Handle','Hinges','Grate'].includes(key)){
      for(const f of Object.keys(c.renderFlags)) c.renderFlags[f]=key!=='Hearth'||f==='render_in_main_pass';
    }
    same(row,copy,id);
    assert.equal(saved.mesh,c.mesh);
    assert.equal(model.indices.length,3*saved.triangles);
    for(const [i,op] of [Math.min,Math.max].entries()){
      const bounds=[0,1,2].map(n=>op(...model.verticesCm.map(v=>v[n])));
      near(boxes[path][i?'max':'min'],bounds,id);
      near(saved.bounds[i],bounds,key);
    }
    changed.push(path);
  }
  same(changed.sort(),report.changedActors);
  assert.equal(changed.length,assignments.size);
  const pipe=ids.get('DOM_01822');
  same(boxes[pipe],oldBoxes[pipe]);
  near([...boxes[pipe].min,...boxes[pipe].max],[657.8,-789.5,155,672.8,-774.5,616],'Original roof pipe');
  near(geometry.Throat.bounds.flat(),[657.8,-789.5,142.4,672.8,-774.5,155],'Vertical transition');
  const [low,high]=geometry.Guard.bounds;
  near([low[2],high[2]],[.8,140.9],'Stove above hearth');
  assert(low[0]>644.3 && low[1]>-813.5,'Insufficient wall gap in model');
  const input=await local('geometry/walking');
  const blocker=input.staticBlockers.find(r=>r.objectId==='DOM_00553');
  const body=ids.get(blocker.objectId);
  blocker.nativeBoundsCm=boxes[body];
  blocker.name=product.label;
  same(await loadData('walking'),input,'Only the stove collision envelope may change');
  for(const file of ['scene.json','walking.json','hidden-collision.json']){
    const expected=file==='walking.json'?report.finalContentHashes['Data/'+file]:clone.geometry.inputHashes[file];
    assert.equal(await hashFile(resolve(config.output,'final-geometry',file)),expected);
  }
  const views=await read(resolve(clone.sourceProject,'Content/Data/viewpoints.json'));
  const additions=await read(resolve(import.meta.dirname,'dom-kylie-views.json'));
  views.views.push(...additions);
  same(await loadData('viewpoints'),views);
  same(metadata,{blocker:'DOM_00553',views:['living-kylie','living-fire']});
  return {actors:changed.length,views:views.views.length,axis:[665.3,-782]};
}
