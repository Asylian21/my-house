// Verify R13 against the R12 scene, including the interactive window bindings.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { verifyHomeBindings } from './dom-home-qa.mjs';
import { hashFile, ROOT } from './visual-upgrade.mjs';

const read = async file => JSON.parse(await readFile(file));
const same = assert.deepEqual;
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Office/';
const level = '/Game/Brezi/Maps/Brezi.Brezi:PersistentLevel.';
const meshPath = key => folder+'Geometry/HeatingBHardware/StaticMeshes/Utility'+key+'_LOD0';
const retired = ['BLIND-EAST-01','CURTAIN-EAST-01','WIN-EAST-01-1'];
const walls = ['brezi-twin_node_122','brezi-twin_node_123','StaticMeshActor_1037','StaticMeshActor_1038'].map(k=>level+k);
const core = '/Game/Brezi/VisualUpgrade/Dom2/Core/M_Core';
const interior = '/Game/Brezi/VisualUpgrade/Dom2/Interior/M_Dom2_';
const woven = '/Game/Brezi/VisualUpgrade/Seating/Materials/M_Woven_';
// Material, source triangle count and the two world-space corners in UE centimetres.
const batches = {
  SplitPorcelain:[core+'Porcelain',3944,[1212.19,468.9,220],[1230.28,548.7,249.5]],
  SplitCloud:    [core+'Cloud',3856,[1212.1,469.17,220.232217],[1231,548.43,249]],
  SplitCharcoal: [core+'Charcoal',468,[1212.14,471.25,220.39424],[1228.7,546.35,249.19]],
  ChairSand:   [interior+'cloth_eeaff2c9824a2a15',13124,[1107.79519,467.834823,16.001185],[1205.253988,564.295836,88]],
  ChairOak:    [interior+'oak_8d23772668f6959e',932,[1113.270933,470.90286,0],[1198.53585,559.138209,17.293206]],
  ChairPiping: [woven+'8554e893c605254c',5388,[1107.681143,468.540103,28.12311],[1205.333366,563.498004,87.458992]],
  ChairOlive:  [woven+'2e76371783dc1f00',2432,[1153.113653,493.730423,40.820249],[1173.580093,536.970768,62.76766]],
};

function near(actual, expected, tolerance=.002) {
  assert.equal(actual.length,expected.length);
  for (const [i,value] of actual.entries())
    assert(Number.isFinite(value) && Math.abs(value-expected[i])<tolerance, actual+' differs from '+expected);
}

function checkChanges(clone, changes) {
  const baseline = clone.sourceHashes.Content;
  assert.equal(baseline[map],'6d86132063af131d844e21b3fbbff61f7d85b24da24f9d3eab6647698913b5a1');
  const edits = new Set([map,'Data/viewpoints.json','Data/dom-fittings.json','Data/walking.json']);
  const additions = new Set([folder+'ImportSettings.uasset', ...Object.keys(batches).map(key=>meshPath(key)+'.uasset')]);
  for (const {file,beforeSha256,afterSha256} of changes) {
    assert(afterSha256 && (beforeSha256 ? edits : additions).delete(file), 'Unexpected office change: '+file);
    assert.equal(beforeSha256, baseline[file] ?? null);
  }
  same([...edits, ...additions], [], 'Incomplete office import');
}

async function checkData(config, clone, report, actors, boxes) {
  const prior = name => read(resolve(clone.sourceProject,'Content/Data',name));
  const file = name => resolve(config.project,'Content/Data',name);
  const fittings = (await prior('dom-fittings.json')).filter(row=>!retired.includes(row.id));
  same(await read(file('dom-fittings.json')),fittings,'Only EAST-01 controls may be removed');
  same(verifyHomeBindings(actors,fittings),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:await hashFile(file('dom-fittings.json'))});

  const views = await prior('viewpoints.json');
  const appended = report.passes[0].views;
  same(appended.map(v=>v.id),['office-comfort','office-east']);
  for (const v of appended) {
    assert(!views.views.some(row=>row.id===v.id) && v.walking===false && v.label);
    assert(v.horizontalFovDegrees>0 && v.horizontalFovDegrees<180);
    assert([v.eyeCm,v.targetCm].every(point=>point.length===3 && point.every(Number.isFinite)));
    assert.notDeepEqual(v.eyeCm,v.targetCm);
  }
  views.views.push(...appended);
  same(await read(file('viewpoints.json')),views,'Existing viewpoints must stay unchanged');

  const walking = await prior('walking.json');
  walking.staticBlockers = walking.staticBlockers.filter(row=>row.objectId!=='DOM_00353');
  walking.summary.staticBlockers = walking.staticBlockers.length;
  assert.equal(walking.summary.staticBlockers,345);
  for (const i of [122,123]) {
    const row = walking.staticBlockers.find(r=>r.objectId==='DOM_00'+i);
    row.nativeBoundsCm.max[2]=250;
    const box = boxes[level+'brezi-twin_node_'+i];
    near(box.min,row.nativeBoundsCm.min);
    near(box.max,row.nativeBoundsCm.max);
  }
  same(await read(file('walking.json')),walking,'Unexpected walk contract change');
  for (const name of ['doors.json','hidden-collision.json'])
    assert.equal(await hashFile(file(name)),clone.sourceHashes.Content['Data/'+name]);
  for (const name of ['scene.json','walking.json','hidden-collision.json']) {
    const source = name==='scene.json' ? resolve(config.output,'geometry',name) : file(name);
    assert.equal(await hashFile(resolve(config.output,'final-geometry',name)),await hashFile(source));
  }
}

function checkExisting(report, before, after, priorBoxes, boxes) {
  assert.equal(Object.keys(before).length,6870);
  const removed = {};
  for (const [path,actor] of Object.entries(before)) {
    const {label} = actor;
    if (label.includes('EAST-01') || /^VU_Rounded_DOM_003(4[5-9]|5[0-2])$/.test(label)
        || label==='CurtainTrack_00361' || label==='Brezi rear reflection DOM_00353') {
      removed[path]=label;
      delete before[path];
      delete priorBoxes[path];
    }
  }
  assert.equal(Object.keys(removed).length,52);
  same(report.removedActors,removed,'Only the EAST-01 window assembly may be removed');
  same(report.changedActors,walls.toSorted());
  for (const path of walls) {
    const pose = after[path].transform;
    same(pose.slice(0,2),[[0,0,0],[0,0,0,1]]);
    near(pose[2],[1,1,250/90],.000001);
    before[path].transform = before[path].components[0].transform = pose;
    for (const side of ['min','max']) {
      const [x,y,z] = priorBoxes[path][side];
      near(boxes[path][side],[x,y,z*250/90]);
    }
    priorBoxes[path]=boxes[path];
  }
  for (const [path,actor] of Object.entries(before))
    same(after[path],actor,'Unrelated actor changed: '+path);
  const added = Object.keys(after).filter(path=>!Object.hasOwn(before,path)).sort();
  assert.equal(added.length,8);
  same(report.addedActors,added);
  const [{geometry,chairBox}] = report.passes;
  same(added,[chairBox,...Object.values(geometry).map(row=>row.actor)].sort());
  const unchanged = Object.fromEntries(Object.entries(boxes).filter(([path])=>!added.includes(path)));
  same(unchanged,priorBoxes,'Unexpected change to existing actor bounds');
}

function component(key,path,actor,box) {
  assert(path.startsWith(level+'StaticMeshActor_'));
  assert.equal(actor.class,'/Script/Engine.StaticMeshActor');
  assert.equal(actor.label,'Dom / Pracovňa / '+key);
  assert.equal(box.label,actor.label);
  same(actor.tags.toSorted(),['BreziVisualUpgrade20261008','DomOfficeComfort='+key]);
  assert.equal(actor.components.length,1);
  const [part] = actor.components;
  assert.equal(part.class,'/Script/Engine.StaticMeshComponent');
  assert.equal(part.path,path+'.StaticMeshComponent0');
  same(part.transform,actor.transform);
  assert.equal(part.navigation,false);
  return part;
}

function checkDetail(key,meta,actor,box) {
  const part = component(key,meta.actor,actor,box);
  same(actor.transform,[[0,0,0],[0,0,0,1],[1,1,1]]);
  assert(!actor.hidden && part.visible && !part.hiddenInGame && part.renderFlags.render_in_main_pass);
  assert(part.collision.includes('NO_COLLISION') && part.collisionProfile==='NoCollision');
  assert.equal(meta.mesh,'/Game/'+meshPath(key)+'.Utility'+key+'_LOD0');
  assert.equal(part.mesh,meta.mesh);
  const [material,count,low,high] = batches[key];
  same(part.materials,[material+'.'+material.split('/').at(-1)]);
  assert.equal(meta.triangles,count);
  const {lods} = meta;
  assert(lods.length===3 && lods.every(Number.isSafeInteger) && lods[0]===count && count>lods[1] && lods[1]>lods[2] && lods[2]>0);
  near(meta.bounds[0],low);
  near(meta.bounds[1],high);
  near(box.min,low);
  near(box.max,high);
}

function checkChair(path,actor,box) {
  const part = component('ChairBox',path,actor,box);
  assert(actor.hidden && !part.visible && part.hiddenInGame && Object.values(part.renderFlags).every(flag=>!flag));
  assert.equal(part.mesh,'/Engine/BasicShapes/Cube.Cube');
  assert(part.collision.includes('QUERY_AND_PHYSICS') && part.pawnResponse.includes('ECR_BLOCK'));
  const [center,rotation,scale]=actor.transform;
  const angle = 12*Math.PI/180;
  near(center,[1156,515,44]);
  near(rotation,[0,0,-Math.sin(angle/2),Math.cos(angle/2)],.00001);
  near(scale,[.90,.86,.88],.00001);
  const dx = 45*Math.cos(angle)+43*Math.sin(angle);
  const dy = 45*Math.sin(angle)+43*Math.cos(angle);
  near(box.min,[1156-dx,515-dy,0]);
  near(box.max,[1156+dx,515+dy,88]);
}

export async function verifyOfficeContent(config, clone, changes, report) {
  checkChanges(clone,changes);
  for (const [field,name] of [['productSha256','office-comfort'],['kitchenSha256','kitchen-air'],['equipmentSha256','technical-equipment']])
    assert.equal(report[field],await hashFile(resolve(ROOT,'lib',name+'.json')));
  assert.equal(report.productSha256,'098d6f883dd051c8d4ae32951ff58362950c627f8c03b08c5e4078cec1668086');
  assert.equal(report.kitchenSha256,'0098a6f7fd4759ca574396b339161f9f0595eba67321cdb94195cc1fa767d80b');
  assert.equal(report.equipmentSha256,'dc48de10c8c58831ed0390019bbdc29f3fbb869bc1ee7722aca53f801beda8db');
  for (const name of ['dom-office-import.py','dom_office_comfort.py','dom_kitchen_air.py','dom_fittings.py','visual-upgrade-import.py','interior-textiles-utility.py'])
    assert.equal(report.pipelineFiles[name],await hashFile(resolve(import.meta.dirname,name)),'Unpinned input: '+name);
  same(report.passes.map(pass=>pass.kind),['office-comfort']);
  const [{geometry,chairBox}] = report.passes;
  same(Object.keys(geometry).sort(),Object.keys(batches).sort());
  assert.equal(report.verifiedOriginalActors,6870);
  assert.equal(report.verifiedReloadedActors,6826);
  const [before,after,priorBoxes,boxes] = await Promise.all(['visual-baseline-witness.json',
    'dom2-reloaded-witness.json','door-before.json','door-after.json'].map(async name=>{
    const file = resolve(config.output,name);
    assert.equal(await hashFile(file),report.witnesses[name]);
    return read(file);
  }));
  assert.equal(report.witnesses['visual-baseline-witness.json'],'85b9dffd59b76ed8ea8cdc383ab0ba720e6055132d3ad7f6343155ecd34eff6a');
  checkExisting(report,before,after,priorBoxes,boxes);
  for (const [key,meta] of Object.entries(geometry))
    checkDetail(key,meta,after[meta.actor],boxes[meta.actor]);
  checkChair(chairBox,after[chairBox],boxes[chairBox]);
  await checkData(config,clone,report,after,boxes);
}
