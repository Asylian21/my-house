// Verify the R13 to R14 transition against the saved and reopened scene.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { contentChanges, hashFile, ROOT } from './visual-upgrade.mjs';
import { verifyHomeBindings } from './dom-home-qa.mjs';

const same = assert.deepEqual;
export const readingDonor = '65b8fc988b33f6791ca54b023bd9b5b7e97a0347e7bfd81590ee38ae61587799';

export function verifyReadingDelta(clone, runtime, {editorImport=false} = {}) {
  assert.equal(clone.packageReceiptSha256,readingDonor,'Expected the R13 office donor');
  assert(runtime?.delta,'The relocated shower requires updated native control points');
  const {delta,compiledGame} = runtime;
  assert.equal(delta.recipeRevision,clone.nativeQualityRecipeRevision);
  same(delta.expectedConfigHashes,clone.sourceHashes.Config);
  const changes = contentChanges(clone.sourceHashes.Source,delta.sourceHashes);
  assert(changes.every(row=>row.beforeSha256 && row.afterSha256),'Unexpected source addition or deletion');
  same(changes.map(row=>row.file),['BreziTwin/BreziHomeInventory.cpp','BreziTwin/BreziHomeQA.cpp'],
    'Only the shower control, water outlet and QA view may change');
  // The Editor can work alongside the Shipping build. Final validation always
  // requires the newly compiled game, including its independent code readback.
  if (editorImport && !compiledGame) return;
  assert.equal(compiledGame?.configuration,'Shipping','Complete the shower Shipping build');
  assert(compiledGame.linkedEntry.codeSection.sha256 && clone.nativeGame.linkedEntry.codeSection.sha256);
  assert.notEqual(compiledGame.linkedEntry.codeSection.sha256,clone.nativeGame.linkedEntry.codeSection.sha256,
    'The shower must use the new Game');
}

const read = async file => JSON.parse(await readFile(file));
const map = 'Brezi/Maps/Brezi.umap';
const views = 'Data/viewpoints.json';
const folder = 'Brezi/VisualUpgrade/Dom2/Reading/';
const level = '/Game/Brezi/Maps/Brezi.Brezi:PersistentLevel.';
const meshPath = key => folder+'Geometry/HeatingBHardware/StaticMeshes/Utility'+key+'_LOD0';
const finishes = new Map([
  ['OFFICE-CHAIR · látka','WingCloth'], ['OFFICE-CHAIR · lem','WingTrim'],
  ['OFFICE-CHAIR · drevo','WingOak'], ['OFFICE-CHAIR · prešitie','WingStitch'],
]);
const materials = {
  WingCloth:'/Game/Brezi/VisualUpgrade/Dom2/Interior/M_Dom2_OffWhiteCottonPoplin',
  WingTrim:'/Game/Brezi/ModelRefresh/Materials/M_MAT_0078',
  WingOak:'/Game/Brezi/VisualUpgrade/Dom2/Interior/M_Dom2_oak_8d23772668f6959e',
  WingStitch:'/Game/Brezi/VisualUpgrade/Dom2/Core/M_CoreLinen',
  ShowerMounts:'/Game/Brezi/Realism/Materials/M_coated_metal_b9bc2649a3cfd2bc',
};

function near(actual, expected, tolerance=.002) {
  assert.equal(actual.length,expected.length);
  for (const [i,value] of actual.entries())
    assert(Number.isFinite(value) && Math.abs(value-expected[i])<tolerance, actual+' differs from '+expected);
}

function checkChanges(clone, changes) {
  const baseline = clone.sourceHashes.Content;
  assert.equal(baseline[map],'11136611f60f9ff2efa5a14a559fb5948a8e0ae9b72341688597ce30c1a76176');
  const edits = new Set([map,views]);
  const additions = new Set([folder+'ImportSettings.uasset', ...Object.keys(materials).map(key=>meshPath(key)+'.uasset')]);
  for (const {file,beforeSha256,afterSha256} of changes) {
    assert(afterSha256 && (beforeSha256 ? edits : additions).delete(file), 'Unexpected reading corner change: '+file);
    assert.equal(beforeSha256,baseline[file] ?? null);
  }
  same([...edits,...additions], [], 'Incomplete reading corner import');
}

async function checkSources(config, clone, report) {
  // Match the exact two native edits, including the interaction and emission points.
  for (const [name,oldPoint,newPoint] of [
    ['BreziHomeInventory.cpp','{1182,412,107}, {1182,382,202.3}','{1182,327.3,106.75}, {1182,357.6,202.3}'],
    ['BreziHomeQA.cpp','{1181,381,116}','{1182,357.6,116}'],
  ]) {
    const source = dir=>readFile(resolve(dir,'Source/BreziTwin',name),'utf8');
    const donor = await source(clone.sourceProject);
    assert(donor.includes(oldPoint));
    assert.equal(await source(config.project),donor.replace(oldPoint,newPoint),'Unexpected native edit: '+name);
  }
  for (const name of ['dom-reading-import.py','dom_reading_corner.py','dom_shower_fixture.py',
    'dom-reading-export.mjs','visual-upgrade-import.py','interior-textiles-utility.py'])
    assert.equal(report.pipelineFiles[name], await hashFile(resolve(import.meta.dirname,name)), 'Unpinned input: '+name);
  const product = 'lib/reading-corner.json', source = 'lib/babylon-office-comfort.ts';
  const file = resolve(config.output,'reading-corner.json');
  assert.equal(report.exportSha256,await hashFile(file));
  assert.equal(report.equipmentSha256,await hashFile(resolve(ROOT,'lib/archive/technical-equipment-r18.json')));
  assert.equal(report.equipmentSha256,'dc48de10c8c58831ed0390019bbdc29f3fbb869bc1ee7722aca53f801beda8db');
  assert.equal(report.kitchenSha256,await hashFile(resolve(ROOT,'lib/kitchen-air.json')));
  assert.equal(report.kitchenSha256,'0098a6f7fd4759ca574396b339161f9f0595eba67321cdb94195cc1fa767d80b');
  assert.equal(await hashFile(resolve(ROOT,'lib/office-comfort.json')),'098d6f883dd051c8d4ae32951ff58362950c627f8c03b08c5e4078cec1668086');
  assert.equal(report.showerSha256,await hashFile(resolve(ROOT,'lib/shower-column.json')));
  assert.equal(report.showerSha256,'9fd71ef82f09a7b6a6e55494f3290571e3445f4afd4129b77093af7addeaa7d5');
  const data = await read(file);
  assert.equal(data.schemaVersion,1);
  const pins = {};
  for (const name of [product,source,'lib/twin-render-frame.ts','scripts/unreal/dom-reading-export.mjs'])
    pins[name] = await hashFile(resolve(ROOT,name));
  same(data.sourceHashes,pins,'The web geometry export is stale');
  assert.equal(report.officeSourceSha256,pins[source]);
  assert.equal(report.productSha256,pins[product]);
  assert.equal(report.productSha256,'679821b56667ea897995c856a68b1a335d8988553641b15081ea32e46d111924');
  return data.meshes;
}

// Independently regroup the web vertices. Both pieces share a material batch.
function meshMeasurements(meshes) {
  const owners = new Set(), batches = {};
  for (const {name,material,indices,verticesCm} of meshes) {
    owners.add(name.split(' · ')[0]);
    const key = finishes.get(material);
    assert(key && indices.length>0 && indices.length%3===0 && verticesCm.length>0);
    assert(indices.every(i=>Number.isSafeInteger(i) && i>=0 && i<verticesCm.length));
    const batch = batches[key] ??= {triangles:0, min:[Infinity,Infinity,Infinity], max:[-Infinity,-Infinity,-Infinity]};
    batch.triangles += indices.length/3;
    for (const point of verticesCm) {
      assert(point.length===3 && point.every(Number.isFinite));
      for (let i=0;i<3;i++) {
        batch.min[i] = Math.min(batch.min[i],point[i]);
        batch.max[i] = Math.max(batch.max[i],point[i]);
      }
    }
  }
  same(owners,new Set(['OFFICE-CHAIR','OFFICE-FOOTSTOOL']));
  same(Object.keys(batches).sort(),[...finishes.values()].sort());
  batches.ShowerMounts = {triangles:1232,min:[1171.9,320.9,104.15],max:[1192.1,358.6,209.5]};
  return batches;
}

function checkDetail(key,meta,actor,box,batch) {
  const room = key==='ShowerMounts' ? 'Kúpeľňa' : 'Pracovňa';
  assert.equal(actor.label,'Dom / '+room+' / '+key);
  assert.equal(actor.class,'/Script/Engine.StaticMeshActor');
  same(actor.tags.toSorted(),['BreziVisualUpgrade20261008','DomOfficeComfort='+key]);
  same(actor.transform,[[0,0,0],[0,0,0,1],[1,1,1]]);
  assert.equal(actor.components.length,1);
  const [part] = actor.components;
  assert.equal(part.class,'/Script/Engine.StaticMeshComponent');
  assert.equal(part.path,meta.actor+'.StaticMeshComponent0');
  same(part.transform,actor.transform);
  assert(!actor.hidden && part.visible && !part.hiddenInGame && part.renderFlags.render_in_main_pass);
  assert(part.collision.includes('NO_COLLISION') && part.collisionProfile==='NoCollision' && part.navigation===false);
  assert.equal(meta.mesh,'/Game/'+meshPath(key)+'.Utility'+key+'_LOD0');
  assert.equal(part.mesh,meta.mesh);
  const material = materials[key];
  same(part.materials,[material+'.'+material.split('/').at(-1)]);
  assert.equal(meta.triangles,batch.triangles);
  const {lods} = meta;
  assert(lods.length===3 && lods.every(Number.isSafeInteger) && lods[0]===batch.triangles && lods[0]>lods[1] && lods[1]>lods[2] && lods[2]>0);
  assert.equal(box.label,actor.label);
  near(meta.bounds[0],batch.min);
  near(meta.bounds[1],batch.max);
  near(box.min,batch.min);
  near(box.max,batch.max);
}

function checkBlocker(key,actor,box) {
  const [x,y,z,depth,width] = key==='ChairBox' ? [1156,515,54,90,88] : [1071,533.1,20.5,44,54];
  const angle = 12*Math.PI/180;
  const [center,rotation,scale]=actor.transform;
  near(center,[x,y,z]);
  near(rotation,[0,0,-Math.sin(angle/2),Math.cos(angle/2)],.00001);
  near(scale,[depth/100,width/100,z/50],.00001);
  const dx = (depth*Math.cos(angle)+width*Math.sin(angle))/2;
  const dy = (depth*Math.sin(angle)+width*Math.cos(angle))/2;
  near(box.min,[x-dx,y-dy,0]);
  near(box.max,[x+dx,y+dy,z*2]);
  assert.equal(actor.label,'Dom / Pracovňa / '+key);
  assert.equal(box.label,actor.label);
  same(actor.tags.toSorted(),['BreziVisualUpgrade20261008','DomOfficeComfort='+key]);
  assert.equal(actor.components.length,1);
  const [part] = actor.components;
  same(part.transform,actor.transform);
  assert(actor.hidden && !part.visible && part.hiddenInGame && Object.values(part.renderFlags).every(flag=>!flag));
  assert.equal(part.mesh,'/Engine/BasicShapes/Cube.Cube');
  assert(!part.navigation && part.collision.includes('QUERY_AND_PHYSICS') && part.pawnResponse.includes('ECR_BLOCK'));
}

// R13 uses world-space vertices. Rotate each component 180 degrees about Z.
// The riser now meets the top of the valve at 110.5 and the elbow at 209.5.
const riser = (209.5-110.5)/155;
const shower = [
  [920,110.5-35.5*riser,riser,[1180.7,326.3,110.5],[1183.3,328.9,209.5]],
  [921,5.5,1,[1180.8,326.6,208.3],[1183.2,358.6,210.7]],
  [922,0,1,[1170,345.6,202.25],[1194,369.6,204.75]],
  [923,0,1,[1169,325.55,103],[1195,329.05,110.5]],
];

function checkExisting(report, before, after, priorBoxes, boxes) {
  assert.equal(Object.keys(before).length,6826);
  const [{geometry,chairBox,stoolBox}] = report.passes;
  const removed = {};
  for (const [path,actor] of Object.entries(before)) {
    if (!actor.tags.some(t=>/^DomOfficeComfort=Chair(Sand|Piping|Oak|Olive)$/.test(t))) continue;
    removed[path]=actor.label;
    delete before[path];
    delete priorBoxes[path];
  }
  assert.equal(Object.keys(removed).length,4);
  same(report.removedActors,removed,'Only the R13 armchair may be removed');
  assert.equal(chairBox,level+'StaticMeshActor_2106');
  const changed = [chairBox];
  for (const [id,z,heightScale,low,high] of shower) {
    const path = level+'brezi-twin_node_'+id;
    const [position,rotation,scale] = after[path].transform;
    near(position,[2364,739.6,z]);
    near(rotation.slice(0,2),[0,0],.00001);
    near([Math.abs(rotation[2]),rotation[3]],[1,0],.00001);
    near(scale,[1,1,heightScale],.00001);
    near(boxes[path].min,low);
    near(boxes[path].max,high);
    changed.push(path);
  }
  same(report.changedActors,changed.toSorted());
  for (const path of changed) {
    before[path].transform = before[path].components[0].transform = after[path].transform;
    priorBoxes[path] = boxes[path];
  }
  for (const [path,actor] of Object.entries(before))
    same(after[path],actor,'Unrelated actor changed: '+path);
  const added = Object.keys(after).filter(path=>!Object.hasOwn(before,path)).sort();
  assert.equal(added.length,6);
  same(report.addedActors,added);
  same(added,[stoolBox,...Object.values(geometry).map(row=>row.actor)].sort());
  same(Object.fromEntries(Object.entries(boxes).filter(([path])=>!added.includes(path))),priorBoxes,
    'Unexpected change to existing actor bounds');
  checkBlocker('ChairBox',after[chairBox],boxes[chairBox]);
  checkBlocker('StoolBox',after[stoolBox],boxes[stoolBox]);
}

async function checkData(config,clone,report,actors) {
  const prior = await read(resolve(clone.sourceProject,'Content',views));
  const cameras = report.passes[0].views;
  same(cameras.map(row=>row.id),['office-comfort','shower-fixture']);
  const index = prior.views.findIndex(row=>row.id===cameras[0].id);
  assert(index>=0 && !prior.views.some(row=>row.id===cameras[1].id));
  for (const view of cameras) {
    assert(view.walking===false && view.label && view.horizontalFovDegrees>0 && view.horizontalFovDegrees<180);
    assert([view.eyeCm,view.targetCm].every(point=>point.length===3 && point.every(Number.isFinite)));
    assert.notDeepEqual(view.eyeCm,view.targetCm);
  }
  prior.views[index]=cameras[0];
  prior.views.push(cameras[1]);
  same(await read(resolve(config.project,'Content',views)),prior,'Unexpected camera change');
  const fittings=await read(resolve(config.project,'Content/Data/dom-fittings.json'));
  same(verifyHomeBindings(actors,fittings),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:clone.sourceHashes.Content['Data/dom-fittings.json']});
}

export async function verifyReadingContent(config,clone,changes,report) {
  checkChanges(clone,changes);
  const batches = meshMeasurements(await checkSources(config,clone,report));
  same(report.passes.map(pass=>pass.kind),['reading-corner']);
  const [{geometry}] = report.passes;
  same(Object.keys(geometry).sort(),Object.keys(materials).sort());
  assert.equal(report.verifiedOriginalActors,6826);
  assert.equal(report.verifiedReloadedActors,6828);
  const [before,after,priorBoxes,boxes] = await Promise.all(['visual-baseline-witness.json',
    'dom2-reloaded-witness.json','door-before.json','door-after.json'].map(async name=>{
    const file = resolve(config.output,name);
    assert.equal(await hashFile(file),report.witnesses[name]);
    return read(file);
  }));
  assert.equal(report.witnesses['visual-baseline-witness.json'],'4667ee2137c414d8519e981e70840436a3442d5ad3eb85d4880e399bf481af42');
  checkExisting(report,before,after,priorBoxes,boxes);
  for (const [key,meta] of Object.entries(geometry))
    checkDetail(key,meta,after[meta.actor],boxes[meta.actor],batches[key]);
  await checkData(config,clone,report,after);
}
