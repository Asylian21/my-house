import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { renderConfig, verifyBindings, verifyDoorChanges, verifyDoorDelta } from '../scripts/unreal/dom2-runtime.mjs';
import { verifyTurnDelta, verifyTurnChanges, turnWalkClearance } from '../scripts/unreal/dom-turn-validation.mjs';
import { verifyChimneyDelta, verifyChimneyChanges } from '../scripts/unreal/dom-chimney-validation.mjs';
import { verifyMasonryDelta, verifyMasonryChanges } from '../scripts/unreal/dom-masonry-validation.mjs';
import { verifyKylieDelta, verifyKylieChanges } from '../scripts/unreal/dom-kylie-validation.mjs';
import { entranceDonor, turnDonor, kylieDonor, chimneyDonor, masonryDonor, gableDonor, windowDonor, hasGableWindow, hasAlignedGable, hasMasonryDefault, hasChimney, hasKylie, expectedPoseCount, hasLargerBath, hasNorthHinges, hasTurnedBoiler } from '../scripts/unreal/dom-home-qa.mjs';
import { verifyReadingDelta } from '../scripts/unreal/dom-reading-validation.mjs';
import { checkTerrain, verifyAccessChanges, verifyAccessDelta, verifyAccessGrass } from '../scripts/unreal/dom-access-validation.mjs';
import { inventory, authoredFiles, contentChanges } from '../scripts/unreal/visual-upgrade.mjs';
import { nativeArguments } from '../scripts/unreal/visual-upgrade-qa.mjs';

test('weather captures bind a complete mode and intensity to a static scene',()=>{
  const capture = changes => nativeArguments({
    mode:'retina', profile:'balanced', motion:'static', views:['terrace'], warmupFrames:240,
    frames:240, seconds:30, ...changes
  }, 'terrace', '/tmp/dom-scene');
  assert.equal(capture({}).some(arg=>arg.startsWith('-BreziWeather')),false);
  for (const [weather,strength] of [[0,0],[1,0.25],[2,0.8],[3,0.6],[4,0.9],[5,1]]) {
    const args=capture({weather,strength,night:true});
    assert.ok(args.includes('-BreziNight'));
    assert.ok(args.includes('-BreziWeather='+weather));
    assert.ok(args.includes('-BreziWeatherStrength='+strength));
  }
  for (const changes of [{weather:1},{strength:1},{weather:6,strength:1},{weather:1.2,strength:0},
    {weather:2,strength:NaN},{weather:0,strength:-0.1},{weather:4,strength:1.01},
    {weather:3,strength:1,motion:'orbit'}]) assert.throws(()=>capture(changes));
});

test('Finder files are not authored assets but remain part of a complete bundle hash',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'dom-inventory-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(join(dir,'Data'));
  for (const file of ['.DS_Store','Data/.DS_Store','Data/.DS_Store.json','Data/doors.json'])
    await writeFile(join(dir,file),'sample');
  const all=await inventory(dir);
  const source=await inventory(dir,{authoring:true});
  assert.equal(Object.keys(all).length,4);
  assert.deepEqual(Object.keys(source),['Data/.DS_Store.json','Data/doors.json']);
  assert.deepEqual(authoredFiles(all),source);
  await writeFile(join(dir,'Data/doors.json'),'different');
  assert.deepEqual(contentChanges(source,await inventory(dir,{authoring:true})).map(x=>x.file),['Data/doors.json']);
});

test('both Metal targets are cooked, with the original content and graphics settings intact',()=>{
  const base='[Mac]\n+TargetedRHIs=SF_METAL_SM6\nr.ReflectionMethod=1\n';
  const updated=renderConfig('DefaultEngine.ini',base);
  assert.equal(renderConfig('DefaultEngine.ini',updated),updated);
  assert.throws(()=>renderConfig('DefaultEngine.ini',updated+'+TargetedRHIs=SF_METAL_SM5\n'));
  assert.equal(updated.replace('+TargetedRHIs=SF_METAL_SM5\n',''),base);
  assert.match(updated,/SM6\n\+TargetedRHIs=SF_METAL_SM5/);
  assert.throws(()=>renderConfig('DefaultEngine.ini',base+base));
  assert.throws(()=>renderConfig('DefaultEngine.ini',''));
  const game='+DirectoriesToAlwaysCook=(Path="/Game/Brezi/Avatar")';
  assert.equal(renderConfig('DefaultGame.ini',renderConfig('DefaultGame.ini',game)),renderConfig('DefaultGame.ini',game));
  assert.equal(renderConfig('DefaultGame.ini',game),game+'\n+DirectoriesToAlwaysCook=(Path="/Game/Brezi/VisualUpgrade/Dom2")');
  assert.equal(renderConfig('DefaultInput.ini',base),base);
});

const r6 = {packageReceiptSha256:'02af5e9abceecedc4afd1989af2f55709b29e5ca00a12de27521e669a7a261e1'};
const r7 = {packageReceiptSha256:'9952bd351e45943c5954ccbf70eac8efa44b05bb5bfe6282ad02bbe98852bf95'};
const r8 = {packageReceiptSha256:'25f88d98506bbd8da2a81b99b0af67ce5c055820a283e88369ae424d1933406f',
  nativeGame:{configuration:'Shipping'}};
const r9 = {packageReceiptSha256:'bfd311db7e3939c1794e423fbc91d8dc8f686ca18f0e2d792901611838eb4334'};

test('EAST-03 requires the complete door and cabinet update, rebuilt Game and unchanged configuration',()=>{
  const files = ['Doors.cpp','Home.cpp','Home.h','HomeQA.cpp','HomeScenes.cpp','HomeTechnical.cpp','PlayerController.cpp']
    .map(name=>'BreziTwin/Brezi'+name);
  const sources = hash=>Object.fromEntries(files.map(name=>[name,hash]));
  const game = sha256=>({configuration:'Shipping',linkedEntry:{codeSection:{sha256}}});
  const clone = {...r6,nativeGame:game('old'),nativeQualityRecipeRevision:9,sourceHashes:{Source:sources('old'),Config:{}}};
  const delta = {sourceHashes:sources('new'),recipeRevision:9,expectedConfigHashes:{}};
  const valid = {compiledGame:game('new'),delta};
  verifyDoorDelta(clone,valid);
  assert.throws(()=>verifyDoorDelta(clone,{delta}));
  assert.throws(()=>verifyDoorDelta(clone,{...valid,compiledGame:clone.nativeGame}));
  for (const patch of [{recipeRevision:10},{expectedConfigHashes:{'DefaultEngine.ini':'new'}},
    {sourceHashes:{...delta.sourceHashes,[files[0]]:'old'}},
    {sourceHashes:{...delta.sourceHashes,'BreziTwin/BreziPlayerController.cpp':'old'}},
    {sourceHashes:{...delta.sourceHashes,'BreziTwin/BreziGameMode.cpp':'new'}}])
    assert.throws(()=>verifyDoorDelta(clone,{...valid,delta:{...delta,...patch}}));

  const service = {...clone,...r7};
  const sourceHashes = sources('old');
  for (const name of ['Doors.cpp','HomeQA.cpp','HomeTechnical.cpp','PlayerController.cpp'])
    sourceHashes['BreziTwin/Brezi'+name] = 'new';
  const updated = {...valid,delta:{...delta,sourceHashes}};
  verifyDoorDelta(service,updated);
  assert.throws(()=>verifyDoorDelta(clone,updated));
  assert.throws(()=>verifyDoorDelta(service,valid));
  assert.throws(()=>verifyDoorDelta({...service,packageReceiptSha256:'other'},updated));
  for (const [file,hash] of Object.entries(sourceHashes)) {
    if (hash==='new') assert.throws(()=>verifyDoorDelta(service,{...valid,
      delta:{...delta,sourceHashes:{...sourceHashes,[file]:'old'}}}));
  }
});

test('EAST-03 retry accepts only service meshes and data appropriate to its donor',()=>{
  const edit = file=>({file,beforeSha256:'old',afterSha256:'new'});
  const add = file=>({file,beforeSha256:null,afterSha256:'new'});
  const ns = 'Brezi/VisualUpgrade/Dom2/Service/';
  const mesh = key=>ns+'Geometry/HeatingBHardware/StaticMeshes/Utility'+key+'_LOD0.uasset';
  const shared = ['Brezi/Maps/Brezi.umap','Data/walking.json','Data/viewpoints.json'].map(edit);
  const shutter = ['Data/hidden-collision.json','Data/dom-fittings.json'].map(edit);
  const imported = [add(ns+'ImportSettings.uasset'),...['Blue','Charcoal','Cloud','Porcelain','Red','Zinc'].map(k=>add(mesh(k)))];
  verifyDoorChanges(r6,[...shared,...shutter]);
  verifyDoorChanges(r7,[...shared,...imported]);
  verifyDoorChanges(r7,imported.slice(0,2));
  assert.throws(()=>verifyDoorChanges(r6,imported));
  for (const unexpected of [...shutter,add(mesh('Linen')),edit(mesh('Blue')),add('Data/viewpoints.json'),
    {...shared[0],afterSha256:null},add(ns+'Unknown.uasset'),edit('Data/doors.json')])
    assert.throws(()=>verifyDoorChanges(r7,[...shared,unexpected]));
});

function verifyRequiredChanges(donor, changes) {
  verifyDoorChanges(donor,changes,{complete:true});
  for (const [i,row] of changes.entries()) {
    const partial=changes.filter((_,index)=>index!==i);
    verifyDoorChanges(donor,partial);
    assert.throws(()=>verifyDoorChanges(donor,partial,{complete:true}));
    assert.throws(()=>verifyDoorChanges(donor,[row,row]));
    assert.throws(()=>verifyDoorChanges(donor,[{...row,beforeSha256:row.beforeSha256?null:'old'}]));
  }
}

test('west wall equipment reuses the R8 Game and requires all ten meshes and the buffer walking update',()=>{
  verifyDoorDelta(r8,null);
  assert.throws(()=>verifyDoorDelta(r8,{compiledGame:r8.nativeGame}));
  assert.throws(()=>verifyDoorDelta({...r8,nativeGame:{configuration:'Development'}},null));
  assert.throws(()=>verifyDoorDelta(r7,null));
  const root='Brezi/VisualUpgrade/Dom2/West/';
  const finishes=['Blue','Charcoal','Cloud','Porcelain','Red','Zinc','Linen','Steel','Graphite','Instruments'];
  const assets=['ImportSettings.uasset',...finishes.map(k=>'Geometry/HeatingBHardware/StaticMeshes/Utility'+k+'_LOD0.uasset')];
  const changes=[
    ...['Brezi/Maps/Brezi.umap','Data/walking.json','Data/viewpoints.json'].map(file=>({file,beforeSha256:'old',afterSha256:'new'})),
    ...assets.map(path=>({file:root+path,beforeSha256:null,afterSha256:'new'})),
  ];
  verifyRequiredChanges(r8,changes);
  for (const file of ['Data/doors.json','Data/hidden-collision.json','Data/dom-fittings.json','Data/interior-lighting.json'])
    assert.throws(()=>verifyDoorChanges(r8,[{file,beforeSha256:'old',afterSha256:'new'}]));
  assert.throws(()=>verifyDoorChanges(r7,changes));
});

test('the R10 facade layout requires updated boiler controls and the matched door build',()=>{
  const files=['Doors','HomeInventory','HomeQA','HomeTechnical','PlayerController'].map(name=>'BreziTwin/Brezi'+name+'.cpp');
  const other='BreziTwin/BreziHomeScenes.cpp';
  const game=sha256=>({configuration:'Shipping',linkedEntry:{codeSection:{sha256}}});
  const hashes=value=>Object.fromEntries([[other,'old'],...files.map(file=>[file,value])]);
  const clone={...r9,nativeGame:game('old'),nativeQualityRecipeRevision:9,sourceHashes:{Source:hashes('old'),Config:{}}};
  const build=sourceHashes=>({compiledGame:game('new'),delta:{sourceHashes,recipeRevision:9,expectedConfigHashes:{}}});
  const updated=hashes('new');
  verifyDoorDelta(clone,build(updated));
  assert.throws(()=>verifyDoorDelta(clone,null));
  assert.throws(()=>verifyDoorDelta(clone,{...build(updated),compiledGame:clone.nativeGame}));
  assert.throws(()=>verifyDoorDelta(clone,build({...updated,[other]:'new'})));
  for (const file of files) assert.throws(()=>verifyDoorDelta(clone,build({...updated,[file]:'old'})));
});

test('the R10 import must replace collision data and add precisely six facade meshes',()=>{
  const root='Brezi/VisualUpgrade/Dom2/Facade/';
  const mesh=key=>root+'Geometry/HeatingBHardware/StaticMeshes/Utility'+key+'_LOD0.uasset';
  const old=['Brezi/Maps/Brezi.umap','Data/hidden-collision.json','Data/walking.json','Data/viewpoints.json'];
  const added=[root+'ImportSettings.uasset',...['Amber','Connector','Enamel','Graphite','Instruments','Steel'].map(mesh)];
  const changes=[
    ...old.map(file=>({file,beforeSha256:'old',afterSha256:'new'})),
    ...added.map(file=>({file,beforeSha256:null,afterSha256:'new'})),
  ];
  verifyRequiredChanges(r9,changes);
  assert.throws(()=>verifyDoorChanges(r9,[{file:'Data/dom-fittings.json',beforeSha256:'old',afterSha256:'new'}]));
  for (const file of [mesh('Linen'),mesh('Steel').replace('/Facade/','/West/')])
    assert.throws(()=>verifyDoorChanges(r9,[{file,beforeSha256:null,afterSha256:'new'}]));
  assert.throws(()=>verifyDoorChanges(r8,changes));
});

test('the relocated shower requires both control and QA coordinates with a rebuilt Shipping Game',()=>{
  const game = sha256=>({configuration:'Shipping',linkedEntry:{codeSection:{sha256}}});
  const files = ['BreziTwin/BreziHomeInventory.cpp','BreziTwin/BreziHomeQA.cpp'];
  const sources = hash=>({[files[0]]:hash,[files[1]]:hash,'BreziTwin/BreziDoors.cpp':'old'});
  const clone = {
    packageReceiptSha256:'65b8fc988b33f6791ca54b023bd9b5b7e97a0347e7bfd81590ee38ae61587799',
    nativeGame:game('old'),nativeQualityRecipeRevision:9,sourceHashes:{Source:sources('old'),Config:{}},
  };
  const delta = {sourceHashes:sources('new'),recipeRevision:9,expectedConfigHashes:{}};
  const valid = {compiledGame:game('new'),delta};
  verifyReadingDelta(clone,valid);
  verifyReadingDelta(clone,{delta},{editorImport:true});
  assert.throws(()=>verifyReadingDelta(clone,{delta}));
  assert.throws(()=>verifyReadingDelta({...clone,packageReceiptSha256:'other'},valid));
  for (const compiledGame of [clone.nativeGame,game(undefined),{...game('new'),configuration:'Development'}])
    assert.throws(()=>verifyReadingDelta(clone,{delta,compiledGame}));
  for (const patch of [{recipeRevision:10},{expectedConfigHashes:{'DefaultEngine.ini':'new'}},
    ...files.map(file=>({sourceHashes:{...delta.sourceHashes,[file]:'old'}})),
    {sourceHashes:{...delta.sourceHashes,'BreziTwin/BreziDoors.cpp':'new'}},
    {sourceHashes:{...delta.sourceHashes,'BreziTwin/BreziOther.cpp':'new'}},
    {sourceHashes:{...delta.sourceHashes,[files[1]]:null}}])
    assert.throws(()=>verifyReadingDelta(clone,{...valid,delta:{...delta,...patch}}));
});

test('R15 requires the complete gate traversal and seated avatar revision on the R14 Game',()=>{
  const game = sha256=>({configuration:'Shipping',linkedEntry:{codeSection:{sha256}}});
  const files = ['HomeInventory.cpp','HomeQA.cpp','PawnAvatar.cpp','PawnPose.cpp','PoseMesh.cpp','PoseMesh.h',
    'WalkingTraversal.cpp'].map(n=>'BreziTwin/Brezi'+n);
  const sources = hash=>Object.fromEntries(files.map(n=>[n,hash]));
  const clone = {
    packageReceiptSha256:'f7fac7e5b31040a9d238c805eedded97e172c8d3eb7c582378d29b5e19c606d4',
    nativeGame:game('old'),nativeQualityRecipeRevision:9,sourceHashes:{Source:sources('old'),Config:{}},
  };
  const delta = {sourceHashes:sources('new'),recipeRevision:9,expectedConfigHashes:{}};
  const valid = {compiledGame:game('new'),delta};
  verifyAccessDelta(clone,valid);
  verifyAccessDelta(clone,{delta},{editorImport:true});
  assert.throws(()=>verifyAccessDelta(clone,{delta}));
  assert.throws(()=>verifyAccessDelta({...clone,packageReceiptSha256:'other'},valid));
  assert.throws(()=>verifyAccessDelta(clone,{...valid,compiledGame:clone.nativeGame}));
  for (const patch of [{recipeRevision:10},{expectedConfigHashes:{'DefaultEngine.ini':'new'}},
    ...files.map(file=>({sourceHashes:{...delta.sourceHashes,[file]:'old'}})),
    {sourceHashes:{...delta.sourceHashes,'BreziTwin/BreziDoors.cpp':'new'}}])
    assert.throws(()=>verifyAccessDelta(clone,{...valid,delta:{...delta,...patch}}));
});

test('the R15 approach updates only the map, walkable geometry, fence blockers, rack and views',()=>{
  const map='Brezi/Maps/Brezi.umap', dir='Brezi/VisualUpgrade/Dom2/Access/';
  const Content={[map]:'79ceadf89de540c5c5ec6a3d130b9d3c4fdd4685f8d76e8ddf9f7d06fc031c22',
    'Data/walking.json':'old','Data/hidden-collision.json':'old','Data/viewpoints.json':'old'};
  const clone={sourceHashes:{Content}};
  const add=file=>({file,beforeSha256:null,afterSha256:'new'});
  const labels=['COLL_1ae127e9f1fef0c1bf17','COLL_d35d193ddb56c700979f',
    'parcel_outer_raw_soil',...[1,7,8,51,52,53,58,59,1830,1832,1834,1845].map(i=>'DOM_'+String(i).padStart(5,'0')),
    ...[51,52,1830,1834,1845].map(i=>'VU_Clipped_DOM_'+String(i).padStart(5,'0')),
    'verge_DOM_00007','verge_DOM_00008','VU_SurfaceRoundtripR1_DOM_00059'];
  const changes=[...Object.keys(Content).map(file=>({...add(file),beforeSha256:Content[file]})),
    add(dir+'SM_ShortRack.uasset'),...labels.map(n=>add(dir+'Side/SM_'+n+'.uasset'))];
  verifyAccessChanges(clone,changes);
  for (const item of changes) assert.throws(()=>verifyAccessChanges(clone,changes.filter(row=>row!==item)));
  for (const file of ['Data/doors.json','Data/dom-fittings.json',dir+'Side/SM_DOM_00384.uasset'])
    assert.throws(()=>verifyAccessChanges(clone,[...changes,add(file)]));
});

test('a triangular gap on either side of the paving fails the saved lawn check',()=>{
  const mesh={points:[[1320,0,-6.5],[1588,0,-6.5],[1588,15,-6.5],[1320,15,-6.5],
    [1320,195,-6.5],[1588,195,-6.5],[1588,250,-6.5],[1320,250,-6.5]],
    faces:[[0,1,2],[0,2,3],[4,5,6],[4,6,7]]};
  checkTerrain(mesh,mesh);
  for (const [i,y] of [[3,5],[5,215]]) {
    const gap=structuredClone(mesh);
    gap.points[i][1]=y;
    assert.throws(()=>checkTerrain(mesh,gap),/Gap beside the path/);
  }
});

test('only roots over the approach can be removed, with stable surviving plant transforms',()=>{
  const scene = n=>({turf:{components:[{collision:'NO_COLLISION',navigation:false,instanceCount:n,
    orderedInstanceTransformsSha256:String(n).repeat(64)}]}});
  const old = {turf:[[0,1283,15,-5],[1,1500,3,-4],[2,1588,207,-6],[4,1720,208,-5]]};
  const retained = {turf:[[0,1283,15,-5],[2,1720,208,-5]]};
  assert.deepEqual(verifyAccessGrass(scene(5),scene(3),old,retained),['turf']);
  assert.throws(()=>verifyAccessGrass(scene(5),scene(2),old,retained));
  for (const turf of [old.turf,retained.turf.slice(0,1),[[0,1283,15,-5],[2,1750,208,-5]],
    [[0,1283,15,-5],[4,1720,208,-5]]])
    assert.throws(()=>verifyAccessGrass(scene(5),scene(3),old,{turf}));
});

test('the immutable front pane, slot uniqueness and actual moving actor count are enforced',()=>{
  const kinds=['window','curtain','blind','appliance','slide','hinged','switch'];
  const data=Array.from({length:105},(_,i)=>({id:'control-'+i, group:'A',label:'B',
    kind:kinds[i%7],point:[1,2,3],parts:[{tag:'BreziFitting='+i}]}));
  const report={actions:105,verifiedActors:105,verifiedSwitches:15,kinds:Object.fromEntries(kinds.map(k=>[k,15]))};
  verifyBindings(data,report);
  for(const patch of [{id:'WIN-FRONT-07-1'},{parts:data[1].parts},{id:data[2].id},{point:[0,Infinity,3]}])
    assert.throws(()=>verifyBindings([{...data[0],...patch},...data.slice(1)],report));
  assert.throws(()=>verifyBindings(data,{...report,verifiedActors:106}));
});

test('R21 preserves the north hinge, larger bath and reading chair, while changing the boiler controls',()=>{
  const receipt={baselinePackageReceiptSha256:turnDonor};
  assert(hasTurnedBoiler(receipt) && hasNorthHinges(receipt) && hasLargerBath(receipt));
  assert.equal(expectedPoseCount(receipt),27);
  assert(!hasTurnedBoiler({baselinePackageReceiptSha256:entranceDonor}));
  const game=sha256=>({configuration:'Shipping',linkedEntry:{codeSection:{sha256}}});
  const files=['HomeEffects','HomeInventory','HomeQA','PlayerController'].map(k=>'BreziTwin/Brezi'+k+'.cpp');
  const sources=hash=>Object.fromEntries(files.map(n=>[n,hash]));
  const clone={packageReceiptSha256:turnDonor,nativeGame:game('old'),nativeQualityRecipeRevision:9,
    sourceHashes:{Source:sources('old'),Config:{}}};
  const delta={sourceHashes:sources('new'),recipeRevision:9,expectedConfigHashes:{}};
  const runtime={compiledGame:game('new'),delta};
  verifyTurnDelta(clone,runtime);
  verifyTurnDelta(clone,{delta},{editorImport:true});
  assert.throws(()=>verifyTurnDelta(clone,{delta}));
  assert.throws(()=>verifyTurnDelta({...clone,packageReceiptSha256:entranceDonor},runtime));
  assert.throws(()=>verifyTurnDelta(clone,{...runtime,compiledGame:clone.nativeGame}));
  for (const patch of [{recipeRevision:10},{expectedConfigHashes:{'DefaultEngine.ini':'new'}},
    ...files.map(file=>({sourceHashes:{...delta.sourceHashes,[file]:'old'}})),
    {sourceHashes:{...delta.sourceHashes,'BreziTwin/BreziDoors.cpp':'new'}}])
    assert.throws(()=>verifyTurnDelta(clone,{...runtime,delta:{...delta,...patch}}));
});

test('R26 O11 inherits the R25 alignment, stove modes and prior controls only from the R25 donor',()=>{
  const current={baselinePackageReceiptSha256:windowDonor};
  assert(hasGableWindow(current) && hasAlignedGable(current) && hasMasonryDefault(current));
  assert(hasChimney(current) && hasKylie(current) && hasTurnedBoiler(current));
  assert(hasNorthHinges(current) && hasLargerBath(current));
  assert.equal(expectedPoseCount(current),27);
  assert(!hasGableWindow({baselinePackageReceiptSha256:gableDonor}));
  assert(!hasGableWindow({}));
});

test('R25 uses the new gable only on the R24 donor and preserves both chimney and other room controls',()=>{
  const current={baselinePackageReceiptSha256:gableDonor};
  assert(hasAlignedGable(current) && hasMasonryDefault(current) && hasChimney(current));
  assert(hasKylie(current) && hasTurnedBoiler(current) && hasNorthHinges(current));
  assert.equal(expectedPoseCount(current),27);
  assert(!hasAlignedGable({baselinePackageReceiptSha256:masonryDonor}));
  assert(!hasAlignedGable({}));
});

test('R24 selects masonry on the R23 donor while retaining the two K1 modes and prior controls',()=>{
  const receipt={baselinePackageReceiptSha256:masonryDonor};
  assert(hasMasonryDefault(receipt) && hasChimney(receipt) && hasKylie(receipt) && hasTurnedBoiler(receipt));
  assert(hasNorthHinges(receipt) && hasLargerBath(receipt));
  assert.equal(expectedPoseCount(receipt),27);
  assert(!hasMasonryDefault({baselinePackageReceiptSha256:chimneyDonor}));
  const game=sha256=>({configuration:'Shipping',linkedEntry:{codeSection:{sha256}}});
  const files=['Home.h','HomeInventory.cpp','HomeQA.cpp','HomeScenes.cpp','PlayerController.cpp']
    .map(name=>'BreziTwin/Brezi'+name);
  const sources=hash=>Object.fromEntries(files.map(n=>[n,hash]));
  const clone={packageReceiptSha256:masonryDonor,nativeGame:game('old'),nativeQualityRecipeRevision:9,
    sourceHashes:{Source:sources('old'),Config:{}}};
  const delta={sourceHashes:sources('new'),recipeRevision:9,expectedConfigHashes:{}};
  const runtime={compiledGame:game('new'),delta};
  verifyMasonryDelta(clone,runtime);
  verifyMasonryDelta(clone,{delta},{editorImport:true});
  assert.throws(()=>verifyMasonryDelta(clone,{delta}));
  assert.throws(()=>verifyMasonryDelta({...clone,packageReceiptSha256:chimneyDonor},runtime));
  assert.throws(()=>verifyMasonryDelta(clone,{...runtime,compiledGame:game('old')}));
  for(const patch of [{recipeRevision:0},{expectedConfigHashes:{'DefaultEngine.ini':'new'}},
    ...files.map(file=>({sourceHashes:{...delta.sourceHashes,[file]:'old'}})),
    {sourceHashes:{...delta.sourceHashes,'BreziTwin/BreziDoors.cpp':'new'}}])
    assert.throws(()=>verifyMasonryDelta(clone,{...runtime,delta:{...delta,...patch}}));
});

test('R24 permits only the interior Chase replacement and close-up framing, including retries',()=>{
  const map='Brezi/Maps/Brezi.umap', asset='Brezi/VisualUpgrade/Dom2/Masonry/SM_Chase.uasset';
  const Content={[map]:'ea256e8404772f10b03004ed8fed6ba3068e2a4c04710ee7054576ce2cb73a50',
    'Data/viewpoints.json':'views','Data/walking.json':'walk'};
  const clone={packageReceiptSha256:masonryDonor,sourceHashes:{Content}};
  const all=contentChanges(Content,{...Content,[map]:'saved',[asset]:'pier','Data/viewpoints.json':'newViews'});
  verifyMasonryChanges(clone,all);
  assert.throws(()=>verifyMasonryChanges({...clone,packageReceiptSha256:chimneyDonor},all));
  for(const change of all){
    const partial=all.filter(row=>row!==change);
    verifyMasonryChanges(clone,partial,{complete:false});
    assert.throws(()=>verifyMasonryChanges(clone,partial));
    for (const extra of [change,{...change,file:'Data/walking.json',beforeSha256:'walk'},
      {...change,file:asset.replace('Chase','Stack')},{...change,afterSha256:null},{...change,beforeSha256:'drift'}]) {
      const altered=extra===change?[...all,extra]:[...partial,extra];
      assert.throws(()=>verifyMasonryChanges(clone,altered,{complete:false}));
      assert.throws(()=>verifyMasonryChanges(clone,altered));
    }
  }
});

test('R23 retains all R22 controls and limits runtime changes to the K1 switch and cleanout',()=>{
  const receipt={baselinePackageReceiptSha256:chimneyDonor};
  assert(hasChimney(receipt) && hasKylie(receipt) && hasTurnedBoiler(receipt) && hasNorthHinges(receipt) && hasLargerBath(receipt));
  assert.equal(expectedPoseCount(receipt),27);
  assert(!hasChimney({baselinePackageReceiptSha256:kylieDonor}));
  const game=sha256=>({configuration:'Shipping',linkedEntry:{codeSection:{sha256}}});
  const files=['Home.h','HomeEffects.cpp','HomeInventory.cpp','HomeQA.cpp','HomeScenes.cpp',
    'HomeTechnical.cpp','PlayerController.cpp','PlayerController.h'].map(k=>'BreziTwin/Brezi'+k);
  const sources=hash=>Object.fromEntries(files.map(n=>[n,hash]));
  const clone={packageReceiptSha256:chimneyDonor,nativeGame:game('old'),nativeQualityRecipeRevision:9,
    sourceHashes:{Source:sources('old'),Config:{}}};
  const delta={sourceHashes:sources('new'),recipeRevision:9,expectedConfigHashes:{}};
  const runtime={compiledGame:game('new'),delta};
  verifyChimneyDelta(clone,runtime);
  verifyChimneyDelta(clone,{delta},{editorImport:true});
  assert.throws(()=>verifyChimneyDelta(clone,{delta}));
  assert.throws(()=>verifyChimneyDelta(clone,{...runtime,compiledGame:game('old')}));
  for(const patch of [{recipeRevision:0},{expectedConfigHashes:{'DefaultEngine.ini':'new'}},
    ...files.map(file=>({sourceHashes:{...delta.sourceHashes,[file]:'old'}})),
    {sourceHashes:{...delta.sourceHashes,'BreziTwin/BreziDoors.cpp':'new'}}])
    assert.throws(()=>verifyChimneyDelta(clone,{...runtime,delta:{...delta,...patch}}));
});

test('R23 protects the previous chimney, walk data and house from unrelated edits',()=>{
  const map='Brezi/Maps/Brezi.umap', dir='Brezi/VisualUpgrade/Dom2/Chimney/';
  const Content={[map]:'1fb3c51d9a612b99e02c32baef4fc3f63fef633032e78e1b27545314dc6982fb',
    'Data/viewpoints.json':'views'};
  const clone={packageReceiptSha256:chimneyDonor,sourceHashes:{Content}};
  const parts='Chase Elbow Trim Stack Apron Crown Vent Frame Seat Leaf Latch'.split(' ');
  const edits=Object.entries(Content).map(([file,beforeSha256])=>({file,beforeSha256,afterSha256:'r23'}));
  const additions=['ImportSettings','M_K1_ClearHearth',...parts.map(k=>'Geometry/Chimney/StaticMeshes/Chimney'+k+'_LOD0')]
    .map(asset=>({file:dir+asset+'.uasset',beforeSha256:null,afterSha256:'r23'}));
  const all=[...edits,...additions];
  verifyChimneyChanges(clone,all);
  verifyChimneyChanges(clone,all.slice(0,5),{complete:false});
  assert.equal(all.length,15);
  assert.throws(()=>verifyChimneyChanges({...clone,packageReceiptSha256:kylieDonor},all));
  for (const invalid of [all.slice(0,-1),all.slice(1),[...all,all[0]],
    [...all,{...additions[0],file:'Brezi/VisualUpgrade/Dom2/Turn/Plant/Stack.uasset'}],
    [...all,{...edits[0],file:'Data/walking.json'}]])
    assert.throws(()=>verifyChimneyChanges(clone,invalid));
});

test('R22 retains the R21 room controls and binds only the stove interactions to its new game',()=>{
  const receipt={baselinePackageReceiptSha256:kylieDonor};
  assert(hasKylie(receipt) && hasTurnedBoiler(receipt) && hasNorthHinges(receipt) && hasLargerBath(receipt));
  assert.equal(expectedPoseCount(receipt),27);
  assert(!hasKylie({baselinePackageReceiptSha256:turnDonor}));
  const game=sha256=>({configuration:'Shipping',linkedEntry:{codeSection:{sha256}}});
  const files=['HomeEffects','HomeInventory','HomeQA'].map(k=>'BreziTwin/Brezi'+k+'.cpp');
  const sources=hash=>Object.fromEntries(files.map(n=>[n,hash]));
  const clone={packageReceiptSha256:kylieDonor,nativeGame:game('old'),nativeQualityRecipeRevision:9,
    sourceHashes:{Source:sources('old'),Config:{}}};
  const delta={sourceHashes:sources('new'),recipeRevision:9,expectedConfigHashes:{}};
  const runtime={compiledGame:game('new'),delta};
  verifyKylieDelta(clone,runtime);
  verifyKylieDelta(clone,{delta},{editorImport:true});
  assert.throws(()=>verifyKylieDelta(clone,{delta}));
  assert.throws(()=>verifyKylieDelta(clone,{...runtime,compiledGame:game('old')}));
  for(const patch of [{recipeRevision:0},{expectedConfigHashes:{'DefaultEngine.ini':'new'}},
    ...files.map(file=>({sourceHashes:{...delta.sourceHashes,[file]:'old'}})),
    {sourceHashes:{...delta.sourceHashes,'BreziTwin/BreziDoors.cpp':'new'}}])
    assert.throws(()=>verifyKylieDelta(clone,{...runtime,delta:{...delta,...patch}}));
});

test('R22 only adds the stove kit and cannot edit the retained R21 stack or boiler assets',()=>{
  const map='Brezi/Maps/Brezi.umap', dir='Brezi/VisualUpgrade/Dom2/Kylie/';
  const Content={[map]:'9585aa0e2a751ef1ac89cd4e41d37fe90e663ec900de94d2ef75b26cb47f82c2',
    'Data/walking.json':'walk','Data/viewpoints.json':'views'};
  const clone={packageReceiptSha256:kylieDonor,sourceHashes:{Content}};
  const parts='Guard Plinth Lid Rim Glass Upper Lower Reveal Stiles Hearth Dial Handle Hinges Grate Latch Slots Lever Throat Collar Shell Chamber Logs Flames Embers'.split(' ');
  const edits=Object.entries(Content).map(([file,beforeSha256])=>({file,beforeSha256,afterSha256:'r22'}));
  const additions=['ImportSettings',...parts.map(k=>'Geometry/Kylie/StaticMeshes/Kylie'+k+'_LOD0')]
    .map(asset=>({file:dir+asset+'.uasset',beforeSha256:null,afterSha256:'r22'}));
  const all=[...edits,...additions];
  verifyKylieChanges(clone,all);
  verifyKylieChanges(clone,all.slice(0,5),{complete:false});
  assert.equal(all.length,28);
  assert.throws(()=>verifyKylieChanges({...clone,packageReceiptSha256:turnDonor},all));
  for (const invalid of [all.slice(0,-1),all.slice(1),[...all,all[0]],
    [...all,{...additions[0],file:'Brezi/VisualUpgrade/Dom2/Turn/Plant/Stack.uasset'}],
    [...all,{...edits[0],file:'Data/dom-fittings.json'}]])
    assert.throws(()=>verifyKylieChanges(clone,invalid));
});

test('the R21 donor permits only the new plant meshes, viewpoints and matching collision records',()=>{
  const map='Brezi/Maps/Brezi.umap', dir='Brezi/VisualUpgrade/Dom2/Turn/Plant/';
  const Content={[map]:'0f3b6c13e74cbd41679f8b7da922d4ff61016578b382111e2c1457a4957e3cc3',
    'Data/walking.json':'old','Data/hidden-collision.json':'old','Data/viewpoints.json':'old'};
  const clone={packageReceiptSha256:turnDonor,sourceHashes:{Content}};
  const add=file=>({file,beforeSha256:null,afterSha256:'new'});
  const parts=['Steel','Graphite','Enamel','Amber','Instruments','Connector','Jacket','Mounts','Rims'];
  const changes=[...Object.keys(Content).map(file=>({...add(file),beforeSha256:Content[file]})),
    add(dir+'ImportSettings.uasset'),...parts.map(n=>add(dir+'Geometry/HeatingBHardware/StaticMeshes/Utility'+n+'_LOD0.uasset'))];
  verifyTurnChanges(clone,changes);
  verifyTurnChanges(clone,changes.slice(0,4),{complete:false});
  assert.throws(()=>verifyTurnChanges({...clone,packageReceiptSha256:entranceDonor},changes));
  for (const item of changes) assert.throws(()=>verifyTurnChanges(clone,changes.filter(row=>row!==item)));
  for (const file of ['Data/doors.json','Data/dom-fittings.json',dir+'Geometry/HeatingBHardware/StaticMeshes/UtilityOldSteel_LOD0.uasset'])
    assert.throws(()=>verifyTurnChanges(clone,[...changes,add(file)],{complete:false}));
});

test('default utility-room walk checks both relocated obstacles, excluding the original layout',()=>{
  const sample=(x,y,technicalLayout)=>({capsuleCenterCm:[x,y,87],regions:['ROOM-1-07'],technicalLayout});
  const trial=[sample(1127.1,60.4),sample(1151,75,0),sample(1184,85),sample(1184,150,1)];
  const margins=turnWalkClearance(trial,22);
  assert(Math.abs(margins.buffer-21.2)<.01);
  assert(Math.abs(margins.hopper-31.5)<.01);
  assert.throws(()=>turnWalkClearance([...trial,sample(1103,65,0)],22),/buffer/);
  assert.throws(()=>turnWalkClearance([...trial,sample(1184,120)],22),/hopper/);
  assert.throws(()=>turnWalkClearance([sample(1184,150,1)],22),/No default/);
});
