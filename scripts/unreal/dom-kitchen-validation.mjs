// R11 to R12. Check the saved and reopened scene independently of the importer.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hashFile, ROOT } from './visual-upgrade.mjs';

const read = async file => JSON.parse(await readFile(file));
const same = assert.deepEqual;
const map = 'Brezi/Maps/Brezi.umap';
const viewpoints = 'Data/viewpoints.json';
const folder = 'Brezi/VisualUpgrade/Dom2/Kitchen/';
const level = '/Game/Brezi/Maps/Brezi.Brezi:PersistentLevel.';
const grille = Array.from({length:10}, (_,i)=>level+'brezi-twin_node_'+(710+i));
// Material, triangle count, and expected lower/upper world bounds in UE centimetres.
const batches = {
  SplitPorcelain:['Porcelain',3944,[1088.2,-40.01,262],[1168,-21.92,291.5]],
  SplitCloud:    ['Cloud',3856,[1088.47,-40.1,262.232217],[1167.73,-21.2,291]],
  SplitCharcoal: ['Charcoal',468,[1090.55,-40.06,262.39424],[1165.65,-23.5,291.19]],
  DuctZinc:      ['Zinc',5840,[969.1,-63.7,187.7],[1288.47,46.31,259.6]],
  DuctCloud:     ['Cloud',5944,[961.6,-64.2,160],[1285.030506,46.7,260]],
  DuctCharcoal:  ['Charcoal',1872,[1284,23,225.7],[1298,47,249.7]],
};
const meshPath = key => folder+'Geometry/HeatingBHardware/StaticMeshes/Utility'+key+'_LOD0';

function checkChanges(clone, changes) {
  const baseline = clone.sourceHashes.Content;
  assert.equal(baseline[map], '425802d653d7d3dc81411626736de0512466ab180acd79d0c2b46dd60a51dc7d');
  assert.equal(baseline[viewpoints], 'd3cb41e0ee87965bec8778396ff200a1dd8745e2676f7c4908aa66f409edc343');
  const edits = new Set([map, viewpoints]);
  const additions = new Set([folder+'ImportSettings.uasset', ...Object.keys(batches).map(key=>meshPath(key)+'.uasset')]);
  for (const {file, beforeSha256, afterSha256} of changes) {
    assert(afterSha256 && (beforeSha256 ? edits : additions).delete(file), 'Unexpected kitchen change: '+file);
    assert.equal(beforeSha256, baseline[file] ?? null);
  }
  same([...edits, ...additions], [], 'Incomplete kitchen import');
}

function checkExistingActors(before, after) {
  assert.equal(Object.keys(before).length,6864);
  for (const path of grille) {
    const actor = before[path];
    assert.equal(actor.components.length,1);
    const [part] = actor.components;
    assert(part.collision.includes('NO_COLLISION') && !actor.hidden && part.visible && !part.hiddenInGame);
    actor.hidden = part.hiddenInGame = true;
    part.visible = false;
  }
  for (const [path,actor] of Object.entries(before)) {
    same(after[path], actor, 'Protected R11 actor changed: '+path);
  }
}

function checkAddition(key, meta, actor, box) {
  const {mesh,actor:path,lods,triangles,bounds} = meta;
  assert(path.startsWith(level+'StaticMeshActor_'));
  assert.equal(actor.class,'/Script/Engine.StaticMeshActor');
  assert.equal(actor.label,'Dom / Kuchyňa / '+key);
  same(actor.tags.toSorted(),['BreziVisualUpgrade20261008','DomKitchenAir='+key]);
  same(actor.transform,[[0,0,0],[0,0,0,1],[1,1,1]]);
  assert.equal(actor.components.length,1);
  const [part] = actor.components;
  assert.equal(part.class,'/Script/Engine.StaticMeshComponent');
  assert.equal(part.path,path+'.StaticMeshComponent0');
  same(part.transform,actor.transform);
  assert(!actor.hidden && part.visible && !part.hiddenInGame && part.renderFlags.render_in_main_pass);
  assert(part.collision.includes('NO_COLLISION') && part.collisionProfile==='NoCollision' && part.navigation===false);
  assert.equal(mesh,'/Game/'+meshPath(key)+'.Utility'+key+'_LOD0');
  assert.equal(part.mesh,mesh);
  const [finish,count,low,high] = batches[key];
  const material = 'M_Core'+finish;
  same(part.materials,['/Game/Brezi/VisualUpgrade/Dom2/Core/'+material+'.'+material]);
  assert.equal(triangles,count);
  assert.equal(lods.length,3);
  assert(lods.every(Number.isSafeInteger) && lods[0]===triangles && triangles>lods[1] && lods[1]>lods[2] && lods[2]>0);
  assert.equal(box.label,actor.label);
  for (const [i,side] of ['min','max'].entries()) {
    const expected = i===0 ? low : high;
    for (let j=0;j<3;j++) {
      for (const value of [bounds[i][j],box[side][j]])
        assert(Number.isFinite(value) && Math.abs(value-expected[j])<.002, key+' '+side+' bounds differ');
    }
  }
}

async function checkViews(config, clone, views) {
  const prior = await read(resolve(clone.sourceProject, 'Content', viewpoints));
  assert.equal(prior.coordinateSystem,'unreal-centimeters');
  same(views.map(view=>view.id),['kitchen-air','hood-duct','hood-outlet']);
  for (const view of views) {
    assert(!prior.views.some(row=>row.id===view.id));
    assert(view.label && view.walking===false);
    assert(view.horizontalFovDegrees>0 && view.horizontalFovDegrees<180);
    assert([view.eyeCm, view.targetCm].every(point=>point.length===3 && point.every(Number.isFinite)));
    assert.notDeepEqual(view.eyeCm,view.targetCm);
  }
  prior.views.push(...views);
  same(await read(resolve(config.project, 'Content', viewpoints)), prior, 'Only the three kitchen views may be appended');
}

export async function verifyKitchenContent(config, clone, changes, report) {
  checkChanges(clone, changes);
  const product = resolve(ROOT,'lib/kitchen-air.json');
  assert.equal(report.productSha256, await hashFile(product));
  assert.equal(report.productSha256, '0098a6f7fd4759ca574396b339161f9f0595eba67321cdb94195cc1fa767d80b');
  assert.equal(report.equipmentSha256, await hashFile(resolve(ROOT,'lib/archive/technical-equipment-r18.json')));
  assert.equal(report.equipmentSha256, 'dc48de10c8c58831ed0390019bbdc29f3fbb869bc1ee7722aca53f801beda8db');
  for (const name of ['dom-kitchen-import.py','dom_kitchen_air.py','visual-upgrade-import.py','interior-textiles-utility.py']) {
    assert.equal(report.pipelineFiles[name], await hashFile(resolve(import.meta.dirname,name)), 'Unpinned input: '+name);
  }
  same(report.passes.map(pass=>pass.kind), ['kitchen-air']);
  const [pass] = report.passes;
  same(Object.keys(pass.geometry).sort(), Object.keys(batches).sort());
  same(pass.hiddenGrille, grille);
  same(report.changedActors, grille);
  same(report.removedActors, {});
  assert.equal(report.verifiedOriginalActors,6864);
  assert.equal(report.verifiedReloadedActors,6870);
  await checkViews(config, clone, pass.views);
  const [before, after, priorBoxes, boxes] = await Promise.all(['visual-baseline-witness.json',
    'dom2-reloaded-witness.json','door-before.json','door-after.json'].map(async name=>{
    const file = resolve(config.output,name);
    assert.equal(await hashFile(file),report.witnesses[name]);
    return read(file);
  }));
  assert.equal(report.witnesses['visual-baseline-witness.json'], '830d6b6f4ac6b0971014cea2f222ffb526f660247826feaa6d4a00e0482ceee4');
  checkExistingActors(before, after);
  const added = Object.keys(after).filter(path=>!Object.hasOwn(before,path)).sort();
  assert.equal(added.length,6);
  same(added, report.addedActors);
  same(added, Object.values(pass.geometry).map(meta=>meta.actor).sort());
  const outlet = boxes[pass.geometry.DuctCharcoal.actor];
  const condenser = Object.values(priorBoxes).find(box=>box.label==='Dom 2 / Vonkajšia klimatizačná jednotka 2');
  const wall = priorBoxes[level+'brezi-twin_node_137'];
  assert(Math.abs(outlet.min[0]-wall.max[0])<.002 && outlet.max[1]<wall.max[1], 'Outlet must sit on the east wall clear of the doorway');
  assert(outlet.min[1]>=condenser.min[1] && outlet.max[1]<=condenser.max[1] && outlet.min[2]>condenser.max[2],
    'Outlet must sit above the condenser');
  for (const [key,meta] of Object.entries(pass.geometry)) {
    checkAddition(key,meta,after[meta.actor],boxes[meta.actor]);
    delete boxes[meta.actor];
  }
  same(boxes, priorBoxes, 'Existing actor bounds changed');
  for (const name of ['walking.json','hidden-collision.json','doors.json','dom-fittings.json']) {
    assert.equal(await hashFile(resolve(config.project,'Content/Data',name)), clone.sourceHashes.Content['Data/'+name]);
  }
  assert.equal(report.bindings.dataSha256,clone.sourceHashes.Content['Data/dom-fittings.json']);
}
