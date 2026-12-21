// Independent saved-scene and build checks for R25, relative to the R24 donor.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { contentChanges, hashFile } from './visual-upgrade.mjs';
import { gableDonor, verifyHomeBindings } from './dom-home-qa.mjs';
import { exportGable, replacementMeshes } from './dom-gable-export.mjs';

const same=assert.deepEqual;
const read=async file=>JSON.parse(await readFile(file));
const map='Brezi/Maps/Brezi.umap';
const mesh=key=>'Brezi/VisualUpgrade/Dom2/Gable/SM_'+key;

export function verifyGableDelta(clone,runtime,{editorImport=false}={}){
  assert.equal(clone.packageReceiptSha256,gableDonor);
  const {delta,compiledGame}=runtime;
  assert.equal(delta.recipeRevision,clone.nativeQualityRecipeRevision);
  same(delta.expectedConfigHashes,clone.sourceHashes.Config);
  const changes=contentChanges(clone.sourceHashes.Source,delta.sourceHashes);
  same(changes.map(r=>r.file),['Home.h','HomeQA.cpp','HomeTechnical.cpp','PawnAvatar.cpp','PawnPose.cpp',
    'PlayerController.cpp','PosePolicy.h'].map(name=>'BreziTwin/Brezi'+name));
  assert(changes.every(row=>row.beforeSha256 && row.afterSha256));
  if(editorImport && !compiledGame)return;
  assert.equal(compiledGame?.configuration,'Shipping');
  assert(compiledGame.linkedEntry.codeSection.sha256 && clone.nativeGame.linkedEntry.codeSection.sha256);
  assert.notEqual(compiledGame.linkedEntry.codeSection.sha256,clone.nativeGame.linkedEntry.codeSection.sha256);
}

export function verifyGableChanges(clone,changes,{complete=true}={}){
  assert.equal(clone.packageReceiptSha256,gableDonor);
  const baseline=clone.sourceHashes.Content;
  assert.equal(baseline[map],'54e65ce22aea7775b41bf77dc2c8ace1a6bb2b836aa5c4323f947a5230b792a2');
  const originals=[map,'Data/viewpoints.json','Data/walking.json','Data/hidden-collision.json','Data/dom-fittings.json'];
  const assets=replacementMeshes.map(k=>mesh(k)+'.uasset');
  assert(originals.every(k=>baseline[k]) && assets.every(k=>!baseline[k]));
  const allowed=new Set([...originals,...assets]);
  for(const {file,beforeSha256,afterSha256} of changes){
    assert(afterSha256 && beforeSha256!==afterSha256 && allowed.delete(file),'Unexpected gable change: '+file);
    assert.equal(beforeSha256,baseline[file]??null);
  }
  if(complete)same([...allowed],[], 'Incomplete gable import');
}

function near(actual,expected,label,tolerance=.004){
  assert(actual.length===expected.length && actual.every((v,i)=>Math.abs(v-expected[i])<tolerance),
    label+' '+actual+' vs '+expected);
}

// Allow only cyclic vertex renumbering. A reversed face is a different triangle.
function triangles(points,faces){
  const keys=points.map(p=>p.map(Math.fround).join(','));
  return faces.map(face=>{
    const [a,b,c]=face.map(i=>keys[i]);
    assert(a && b && c && new Set([a,b,c]).size===3);
    return [[a,b,c],[b,c,a],[c,a,b]].map(t=>t.join('|')).sort()[0];
  }).sort();
}

function checkTransform(original,actual,change,name){
  const [[x,y,z],rotation,scale]=original.transform;
  const xyz=change.mesh?[0,0,0]:[x+(change.dx??0),y+(change.dy??0),z];
  near(actual.transform[0],xyz,name,.0001);
  near(actual.transform[1],rotation,name,.00001);
  const size=change.mesh?[1,1,1]:[scale[0]*(change.sx??1),...scale.slice(1)];
  near(actual.transform[2],size,name,.000001);
  original.transform=actual.transform;
}

// Verify the mesh/pose allowlist directly against the two Unreal actor dumps.
// The whole witness equality below also covers hidden actors, material slots,
// navigation, collision response, lighting, switch IDs and unrelated spaces.
export function verifyGableScene(before,after,oldBoxes,boxes,model,geometry,metadata){
  const actors=new Map();
  for(const [path,row] of Object.entries(before)){
    const name=row.tags.find(t=>t.startsWith('K1Part='))??row.label.split(' · ')[0];
    if(!Object.hasOwn(model.targets,name))continue;
    assert(!actors.has(name),'Duplicate target '+name);
    actors.set(name,path);
  }
  assert.equal(actors.size,212);
  const changed=[];
  const bindings=Object.fromEntries(replacementMeshes.map(k=>[k,[]]));
  for(const [name,change] of Object.entries(model.targets)){
    const path=actors.get(name), old=before[path], current=after[path];
    assert(old && current,'Missing target '+name);
    changed.push(path);
    checkTransform(old,current,change,name);
    for(const [i,c] of old.components.entries())checkTransform(c,current.components[i],change,name);
    if(/^DOM_001(8[6-9]|90)$/.test(name))old.label=old.label.replace('2 000 · revízia 22. 8. 2026','1 850');
    if(change.mesh){
      bindings[change.mesh].push(path);
      old.components[0].mesh='/Game/'+mesh(change.mesh)+'.SM_'+change.mesh;
    }
    if(!oldBoxes[path]){
      assert(name.startsWith('AV-ROOM-1-03-emitter-'));
      continue;
    }
    for(const [i,side] of ['min','max'].entries()){
      const [x,y,z]=oldBoxes[path][side];
      const expected=change.mesh?geometry[change.mesh].bounds[i]:[x*(change.sx??1)+(change.dx??0),y+(change.dy??0),z];
      near(boxes[path][side],expected,name);
      if(metadata.bounds[name])near(boxes[path][side],metadata.bounds[name][side],'Blocker '+name);
    }
    oldBoxes[path]=boxes[path];
  }
  same(after,before,'Unexpected actor or component change');
  same(boxes,oldBoxes,'Protected component moved');
  for(const name of replacementMeshes)same(geometry[name].actors,bindings[name]);
  const box=id=>boxes[actors.get(id)];
  near([box('DOM_00191').max[0],box('DOM_00192').max[0],box('DOM_00186').min[0],box('K1Part=Chase').max[0]],
    [699,699,699,699],'West reveal');
  near([box('DOM_00187').max[0],box('Dom | MEDIA-1422-outside').min[0]],[884,884],'East reveal');
  near([box('K1Part=Chase').max[1],...[1,2,3].map(n=>box('Dom | MEDIA-1422-1-'+n+'-0').max[1])],
    [-779.8,-779.8,-779.8,-779.8],'Cabinet and plaster fronts');
  near(box('DOM_01457').min,[730,-656.3,70.8],'Dining table');
  return changed;
}

export async function verifyGableContent(config,clone,changes,report){
  verifyGableChanges(clone,changes);
  const {verifyMetadata}=await import('./dom-gable-metadata.mjs');
  const local=file=>read(resolve(config.output,file+'.json'));
  const loadData=file=>read(resolve(config.project,'Content/Data',file+'.json'));
  same(new Set(Object.keys(report.witnesses)),new Set(['visual-baseline-witness.json','dom2-reloaded-witness.json',
    'chimney-before.json','chimney-after.json','chimney-reloaded.json','chimney.json']));
  for(const [name,sha] of Object.entries(report.witnesses))assert.equal(await hashFile(resolve(config.output,name)),sha,name);
  const model=exportGable();
  assert((await readFile(resolve(config.output,'chimney.json'),'utf8'))===JSON.stringify(model)+'\n','Stale R25 export');
  same(model.sourceHashes,report.productHashes);
  const {product,meshes}=model;
  same(product.shaft,{x:6543,y:-8035,width:400,liner:160,top:6160});
  same(product.finish,{width:647,depth:437,extension:247});
  same(product.stove,{x:6653,y:-7498,z:1409,bore:130});
  assert.equal(product.stoveTravel,322);
  same(product.hatch.pivot,[6423,-8823,670]);
  assert.equal(product.hatch.swing,-98);
  same(report.passes.map(p=>p.kind),['gable']);
  same([report.verifiedOriginalActors,report.verifiedReloadedActors],[6843,6843]);
  same(report.removedActors,[]);
  same(report.addedActors,[]);
  const [{geometry,metadata}]=report.passes;
  const reloaded=await local('chimney-reloaded');
  same(Object.keys(geometry).sort(),[...replacementMeshes].sort());
  same(Object.keys(reloaded).sort(),[...replacementMeshes].sort());
  for(const name of replacementMeshes){
    const {verticesCm,indices}=meshes[name];
    const {points,faces}=reloaded[name];
    const sourceFaces=Array.from({length:indices.length/3},(_,i)=>indices.slice(i*3,i*3+3));
    const bounds=[Math.min,Math.max].map(op=>[0,1,2].map(i=>op(...verticesCm.map(p=>p[i]))));
    same(geometry[name].bounds,bounds);
    assert.equal(geometry[name].mesh,'/Game/'+mesh(name)+'.SM_'+name);
    assert.equal(geometry[name].triangles,sourceFaces.length);
    same(triangles(points,faces),triangles(verticesCm,sourceFaces),'Reloaded mesh differs from '+name);
  }
  const before=await local('visual-baseline-witness'),after=await local('dom2-reloaded-witness');
  assert.equal(Object.keys(before).length,6843);
  const changed=verifyGableScene(before,after,await local('chimney-before'),await local('chimney-after'),model,geometry,metadata);
  same(report.changedActors,changed);
  same(verifyHomeBindings(after,await loadData('dom-fittings')),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:report.finalContentHashes['Data/dom-fittings.json']});
  await verifyMetadata(config,clone,metadata,model);
  return {changed:changed.length,added:0,views:68,axis:[654.3,-803.5]};
}
