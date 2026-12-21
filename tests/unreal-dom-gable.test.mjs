import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { exportGable, replacementMeshes, windowMeshes } from '../scripts/unreal/dom-gable-export.mjs';
import { verifyGableDelta, verifyGableChanges, verifyWindowPitch } from '../scripts/unreal/dom-gable-validation.mjs';
import { gableDonor, masonryDonor, windowDonor } from '../scripts/unreal/dom-home-qa.mjs';
import { contentChanges } from '../scripts/unreal/visual-upgrade.mjs';

const {targets,meshes,product}=exportGable();
const approx=(a,b)=>assert(Math.abs(a-b)<.0001,a+' != '+b);
const x=(key,value)=>value*(targets[key].sx??1)+(targets[key].dx??0);
const points=(name,axis)=>meshes[name].verticesCm.map(p=>p[axis]);

test('R26 O11 has an even plaster reveal and a pane inset perpendicular to the diagonal',()=>{
  const model=exportGable({windowOnly:true});
  assert.equal(model.schemaVersion,2);
  assert.deepEqual(model.product,product);
  assert.deepEqual(Object.keys(model.meshes),['Plaster','LarchWedge','Pane','Bottom','Upright','Diagonal']);
  for(const name of windowMeshes)assert.notDeepEqual(model.meshes[name],meshes[name]);
  assert.equal(Object.keys(model.targets).length,17);
  for(const [name,change] of Object.entries(model.targets)){
    assert.deepEqual(change,{mesh:targets[name].mesh});
    assert(windowMeshes.includes(change.mesh));
  }
  const reference=[[634.3,275],[934,485],[633,279],[933,489]];
  const frame=model.meshes.Diagonal.verticesCm;
  const glass=model.meshes.Pane.verticesCm;
  verifyWindowPitch(reference,frame,glass);
  assert.throws(()=>verifyWindowPitch(reference,meshes.Diagonal.verticesCm,glass));
  assert.throws(()=>verifyWindowPitch(reference,frame,meshes.Pane.verticesCm));
  assert.throws(()=>verifyWindowPitch([[634.3,275],[934,486]],frame,glass));
  assert.throws(()=>verifyWindowPitch([[700,275],[820,359]],frame,glass));
});

test('R26 reuses the R25 executable and isolates the six O11 meshes from previous revisions',()=>{
  const map='Brezi/Maps/Brezi.umap';
  const Content={[map]:'823f387ef3f42f70f518f48a43884d19ca67aee2eae998444d7c9cbf64fa845b',
    'Data/viewpoints.json':'views','Data/walking.json':'walk','Data/hidden-collision.json':'hidden',
    'Data/dom-fittings.json':'doors','Brezi/VisualUpgrade/Dom2/Gable/SM_Diagonal.uasset':'prior'};
  const clone={packageReceiptSha256:windowDonor,sourceHashes:{Content},nativeGame:{configuration:'Shipping'}};
  verifyGableDelta(clone,null);
  assert.throws(()=>verifyGableDelta(clone,{compiledGame:{configuration:'Shipping'}}));
  assert.throws(()=>verifyGableDelta({...clone,nativeGame:{configuration:'Editor'}},null));
  const files=[map,'Data/viewpoints.json','Data/walking.json',
    ...windowMeshes.map(k=>'Brezi/VisualUpgrade/Dom2/GableO11/SM_'+k+'.uasset')];
  const all=contentChanges(Content,{...Content,...Object.fromEntries(files.map(k=>[k,'new']))});
  assert.equal(all.length,9);
  verifyGableChanges(clone,all);
  for(const change of all){
    const partial=all.filter(row=>row!==change);
    verifyGableChanges(clone,partial,{complete:false});
    assert.throws(()=>verifyGableChanges(clone,partial));
  }
  for(const file of ['Data/hidden-collision.json','Data/dom-fittings.json',
    'Brezi/VisualUpgrade/Dom2/Gable/SM_Diagonal.uasset','Brezi/VisualUpgrade/Dom2/GableO11/SM_Chase.uasset']){
    const altered=[...all,{file,beforeSha256:Content[file]??null,afterSha256:'different'}];
    assert.throws(()=>verifyGableChanges(clone,altered,{complete:false}));
  }
});

test('R25 meets the fixed opening and flush cabinet without moving the flue shaft',()=>{
  assert.deepEqual(product.finish,{width:647,depth:437,extension:247});
  assert.equal(product.stoveTravel,322);
  assert.deepEqual(product.shaft,{x:6543,y:-8035,width:400,liner:160,top:6160});
  assert.deepEqual(Object.keys(meshes),replacementMeshes);
  for(const name of ['DOM_00191','DOM_00192','DOM_00193','DOM_01557','DOM_00186','VU_Rounded_DOM_00186'])
    approx(x(name,684),699);
  approx(Math.max(...points('Chase',0)),699);
  approx(Math.max(...points('Chase',1)),-779.8);
  approx(Math.min(...points('Bottom',0)),699);
  approx(Math.max(...points('Bottom',0)),884);
  approx(Math.max(...points('Diagonal',2)),446.964965);
  approx(Math.max(...points('Pane',0)),876.8);
  approx(Math.min(...points('Pane',2)),312.2);
  approx(x('Dom | MEDIA-1422-outside',894),884);
  approx(x('Dom | MEDIA-1422-outside',954.1),954.1);
  approx(x('COLL_8952a8da9687ac20618c',894),884);
  for(const n of [1,2,3]){
    approx(x('Dom | MEDIA-1422-1-'+n+'-0',894.22),884.22);
    assert.deepEqual(targets['Dom | MEDIA-1422-1-'+n+'-1'],{dx:-10});
  }
});

test('R25 preserves the right bay, roof and straight-flue stove rest pose',()=>{
  assert.equal(Object.keys(targets).length,212);
  assert.equal(Object.values(targets).filter(v=>v.dy===3.7).length,163);
  for(const id of ['DOM_01457','VU_Seating_DOM_01475','RU_DOM_01518','Dom2 | Interior | Dining',
    'COLL_c7cf003b41c7ac1c1886','AV-ROOM-1-03-emitter-1','AV-ROOM-1-03-emitter-2'])
    assert.deepEqual(targets[id],{dy:3.7});
  for(const id of ['DOM_01425','DOM_01432','DOM_00553','DOM_00562','K1Part=Stack','K1Part=Leaf','DOM_00062'])
    assert(!Object.hasOwn(targets,id));
});

test('the 2 mm glazing inset is applied once, clearing the R24 pane scale and pivot',()=>{
  assert.deepEqual(targets.VU_Clipped_DOM_00200,{mesh:'Pane'});
  execFileSync('python3',['-B','-c',`
import runpy
from unittest.mock import patch
module = runpy.run_path('scripts/unreal/dom-gable-import.py')
row = dict(label='VU_Clipped_DOM_00200', components=[{}], **{'class': '/Script/Engine.StaticMeshActor'},
           transform=[[1.69,0,1.18], [0,0,0,1], [.9978494623655914,1,.9968741444391765]])
with patch.object(module['tools'], 'pose') as pose:
    module['move'](None, None, row, {'mesh':'Pane'})
    pose.assert_called_once_with(None, None, row, [0,0,0], [1,1,1])
`],{cwd:new URL('../',import.meta.url)});
});

test('R25 allows only staged Shipping controller and pose source changes from R24',()=>{
  const game=sha256=>({configuration:'Shipping',linkedEntry:{codeSection:{sha256}}});
  const files=['Home.h','HomeQA.cpp','HomeTechnical.cpp','PawnAvatar.cpp','PawnPose.cpp','PlayerController.cpp','PosePolicy.h']
    .map(name=>'BreziTwin/Brezi'+name);
  const sources=hash=>Object.fromEntries(files.map(n=>[n,hash]));
  const clone={packageReceiptSha256:gableDonor,nativeGame:game('old'),nativeQualityRecipeRevision:9,
    sourceHashes:{Source:sources('old'),Config:{}}};
  const delta={sourceHashes:sources('new'),recipeRevision:9,expectedConfigHashes:{}};
  const runtime={compiledGame:game('new'),delta};
  verifyGableDelta(clone,runtime);
  verifyGableDelta(clone,{delta},{editorImport:true});
  assert.throws(()=>verifyGableDelta(clone,{delta}));
  assert.throws(()=>verifyGableDelta({...clone,packageReceiptSha256:masonryDonor},runtime));
  assert.throws(()=>verifyGableDelta(clone,{...runtime,compiledGame:game('old')}));
  for(const patch of [{recipeRevision:0},{expectedConfigHashes:{'DefaultEngine.ini':'new'}},
    ...files.map(file=>({sourceHashes:{...delta.sourceHashes,[file]:'old'}})),
    {sourceHashes:{...delta.sourceHashes,'BreziTwin/BreziDoors.cpp':'new'}}])
    assert.throws(()=>verifyGableDelta(clone,{...runtime,delta:{...delta,...patch}}));
});

test('R25 import and retries allow only ten new meshes, four metadata files and map',()=>{
  const Content={'Brezi/Maps/Brezi.umap':'54e65ce22aea7775b41bf77dc2c8ace1a6bb2b836aa5c4323f947a5230b792a2',
    'Data/viewpoints.json':'views','Data/walking.json':'walk','Data/hidden-collision.json':'hidden','Data/dom-fittings.json':'doors'};
  const clone={packageReceiptSha256:gableDonor,sourceHashes:{Content}};
  const assets=replacementMeshes.map(k=>'Brezi/VisualUpgrade/Dom2/Gable/SM_'+k+'.uasset');
  const all=contentChanges(Content,Object.fromEntries([...Object.keys(Content),...assets].map(k=>[k,'new'])));
  assert.equal(all.length,15);
  verifyGableChanges(clone,all);
  assert.throws(()=>verifyGableChanges({...clone,packageReceiptSha256:masonryDonor},all));
  for(const change of all){
    const partial=all.filter(row=>row!==change);
    verifyGableChanges(clone,partial,{complete:false});
    assert.throws(()=>verifyGableChanges(clone,partial));
    for(const extra of [change,{...change,file:'Brezi/VisualUpgrade/Dom2/Masonry/SM_Chase.uasset'},
      {...change,afterSha256:null},{...change,beforeSha256:'drift'}]){
      const altered=extra===change?[...all,extra]:[...partial,extra];
      assert.throws(()=>verifyGableChanges(clone,altered,{complete:false}));
      assert.throws(()=>verifyGableChanges(clone,altered));
    }
  }
});
