// Check the selected core against the untouched R4 donor, including non-rendered walking data.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hashFile, ROOT } from './visual-upgrade.mjs';
import { verifyBindings } from './dom2-runtime.mjs';

const read = async file => JSON.parse(await readFile(file));
const same = assert.deepEqual;
const ns = 'Brezi/VisualUpgrade/Dom2/Core/';
const dataFiles = ['walking.json','hidden-collision.json','dom-fittings.json','viewpoints.json'];
const data = (project,name) => resolve(project,'Content/Data',name);
const near = (x,y,limit=.02) => assert(Number.isFinite(x) && Math.abs(x-y)<limit, x+' differs from '+y);
const deltaX = (id,x) => {
  if ([485,486,489,490].includes(id)) return 758.3+(x-758.3)*174.9/189.9;
  if ([487,488,521].includes(id)) return 1234.1+(x-1234.1)*300.9/285.9;
  if ([491,492].includes(id)) return 1231+(x-1231)*283.9/268.9;
  if (id===522) return 758.3+(x-758.3)*188.8/203.8;
  if (id===934) return 758.3+(x-758.3)*106.3/121.3;
  return x-15;
};
const hidden = new Map([
  ['COLL_2218509183f0a718e00e',-70], ['COLL_8750659d5166d0369a36',-70],
  ['COLL_f9a4e922db0463a5268d',57.4], ['COLL_e3d24f4bebfb35444c0a',-15], ['COLL_ab233af6391bb40f9aa3',0],
]);
const ids = [485,486,487,488,489,490,491,492,520,521,522,523,826,934,935,941,942,947,948];

export async function verifyCoreWalking(c,clone) {
  const count = new Set();
  for (const name of dataFiles.slice(0,2)) {
    const source = await read(data(clone.sourceProject,name));
    const actual = await read(data(c.project,name));
    const keys = name==='walking.json' ? ['walkSurfaces','staticBlockers','capturedClosedBlockers'] : ['objects'];
    for (const key of keys) {
      for (const [i,row] of source[key].entries()) {
        const id = Number(row.objectId?.replace(/^DOM_/, ''));
        if (!ids.includes(id) && !hidden.has(row.id)) continue;
        count.add(row.objectId ?? row.id);
        const box = actual[key][i].nativeBoundsCm;
        for (const side of ['min','max']) {
          const [x,y,z] = row.nativeBoundsCm[side];
          const delta = hidden.get(row.id);
          near(box[side][0], delta===undefined ? deltaX(id,x) : delta===0 ? deltaX(485,x) : x+delta,.00001);
          near(box[side][1], y+(id===826 ? 179.3 : 0),.00001);
          assert.equal(box[side][2],z);
        }
        row.nativeBoundsCm = box;
      }
    }
    same(actual,source,'Unexpected walking data in '+name);
    assert.equal(await hashFile(resolve(c.output,'final-geometry',name)),await hashFile(data(c.project,name)));
  }
  assert.equal(count.size,ids.length+hidden.size);
  assert.equal(await hashFile(resolve(c.output,'final-geometry/scene.json')),clone.geometry.inputHashes['scene.json']);
}

async function verifyFittings(c,clone,report) {
  const name = 'dom-fittings.json';
  const original = await read(data(clone.sourceProject,name));
  const controls = await read(data(c.project,name));
  let moved = 0;
  for (const entry of original) {
    if (!/^(PULL-924-|LAUNDRY-TOP-|LAUNDRY-VENT-)/.test(entry.id)) continue;
    ++moved;
    for (const p of [entry.point,...entry.parts.map(p=>p.pivot).filter(Boolean)])
      p[0] = Number(deltaX(entry.id.startsWith('LAUNDRY-VENT-') ? 935 : 934,p[0]).toFixed(6));
  }
  assert.equal(moved,7);
  same(controls,original,'Unexpected control changes');
  assert.equal(report.bindings.dataSha256,await hashFile(data(c.project,name)));
  const kinds={};
  for (const {kind} of controls) kinds[kind]=(kinds[kind]??0)+1;
  verifyBindings(controls,{...report.bindings,actions:controls.length,kinds});
  const old = await read(data(clone.sourceProject,'viewpoints.json'));
  for (const v of await read(resolve(import.meta.dirname,'dom-core-views.json'))) {
    const prev = old.views.find(item=>item.id===v.id);
    if (prev) Object.assign(prev,v);
    else {
      assert(!v.walking && v.id.startsWith('core-'));
      old.views.push(v);
    }
  }
  same(await read(data(c.project,'viewpoints.json')),old);
}


async function verifyActors(c,report) {
  const file = name=>resolve(c.output,name);
  for (const name of ['visual-baseline-witness.json','dom2-reloaded-witness.json','core-before.json','core-after.json'])
    assert.equal(await hashFile(file(name)),report.witnesses[name]);
  const original = await read(file('visual-baseline-witness.json'));
  const actual = await read(file('dom2-reloaded-witness.json'));
  assert(Object.keys(original).length>6000 && Object.keys(original).length===report.verifiedOriginalActors);
  same(Object.keys(actual).sort(),[...Object.keys(original),...report.addedActors].sort());
  assert.equal(Object.keys(actual).length,report.verifiedReloadedActors);
  const changes = new Set(report.changedActors);
  assert.equal(changes.size,196);
  const {movedActors,geometry} = report.passes[0];
  assert.equal(Object.keys(movedActors).length,190);
  for (const [path,actor] of Object.entries(original)) {
    if (!changes.has(path)) {
      same(actual[path],actor);
      continue;
    }
    const label = actor.label;
    const modified = actual[path];
    assert.equal(modified.label,label);
    assert(/^(?:DOM_|VU_|RD_WASHER_|RD_DRYER_|COLL_|Interior finish \| (?:LaundryBasin|PowderBasin|BoilerEnamel)|Dom2 \| Interior \| Washstand|Dom \| (?:PULL-924-|LAUNDRY-)|Dom 2 \/ (?:Vonkajšia klimatizačná jednotka|Outdoor condensers)|Heating B \| |Dom \/ Technická miestnosť \/ Dymovod)/.test(label),label);
    if (movedActors[path]) {
      actor.transform=actor.components[0].transform=movedActors[path];
      if (label.startsWith('DOM_00819 · ')) {
        actor.tags=actor.tags.map(t=>t==='BreziTechMove=Unit'?'BreziTechMove=Old':t).sort();
        actor.hidden=true;
      }
      if (/^DOM_008(?:2[5-9]|3[0-6]) · |^Heating B \| Brass$/.test(label))
        actor.tags=[...actor.tags,'BreziTechMove=Buffer'].sort();
    } else {
      const key = actor.tags.includes('BoilerPart=Connector') ? 'Connector' : label.split(' | ')[1];
      assert(['Steel','Graphite','Enamel','Amber','Instruments','Connector'].includes(key));
      assert(geometry[key].mesh.startsWith('/Game/'+ns));
      actor.components[0].mesh=geometry[key].mesh;
    }
    same(modified,actor,'Unexpected unrelated scene change '+label);
  }
  const counts={};
  for (const actor of Object.values(actual)) for (const tag of actor.tags) if (tag.startsWith('BreziTechMove=')) {
    const role=tag.split('=')[1];
    counts[role]=(counts[role]??0)+1;
    assert.equal(actor.hidden,['Old','ServiceBox','Proxy'].includes(role));
  }
  same(counts,{Unit:49,Buffer:13,Proxy:5,Cabinet:42,Old:27,Wall:9,Service:7,ServiceBox:3});
  same(report.technicalLayouts,{default:'Wall',counts});
  const boxes = await read(file('core-after.json'));
  const byId = Object.fromEntries(Object.values(boxes).map(b=>[b.label.split(' · ')[0],b]));
  for (const [id,b] of Object.entries(report.nativeBoundsCm)) same(b,byId[id]);
  assert.equal(Object.keys(report.nativeBoundsCm).length,27);
  const check = (name,a,b) => {
    const bounds=byId[name];
    assert(bounds,'Missing '+name);
    for (let i=0;i<3;i++) {
      near(bounds.min[i],a[i]);
      near(bounds.max[i],b[i]);
    }
  };
  check('DOM_00826',[958.1,199.1,8],[1053.9,294.9,204.6]);
  check('DOM_00810',[1168.5,212.5,74],[1229.9,273.9,138.6]);
  check('DOM_00821',[1127.55,266.9,93.45],[1143.45,280.8,109.35]);
  check('DOM_00793',[1127.3,195.6,133.7],[1143.7,196.6,140.4]);
  for (let i=830;i<=833;i++) {
    const id='DOM_00'+i, b=byId[id], r=Object.values(actual).find(a=>a.label.startsWith(id+' · '));
    near(r.transform[1][2],Math.sin(-Math.PI/12),.00001);
    near((b.min[1]+b.max[1])/2,247+(i%2?-24.5:24.5));
    assert(b.max[0]>1053.9 && b.max[0]<1111.1);
  }
  for (const [i,z] of [[1,5],[2,89]])
    check('Dom 2 / Vonkajšia klimatizačná jednotka '+i,[1284.015,-4.99,z],[1338.74,83.8,z+80.61]);
  const service='Dom / Technická miestnosť / Priechod / ';
  check(service+'Dražice OKC 125 NTR/HV',[958.1,126.8,0],[1010.5,179.2,106.7]);
  check(service+'DEFRO Air DRX 300 V',[974,9.8,117],[1072.7,66.7,187.6]);
  check(service+'Otvorený regál',[1008,16.3,0],[1068,44.3,75]);
  for (const path of report.addedActors) {
    const {tags,components:[part]}=actual[path];
    if (tags.includes('BreziTechMove=ServiceBox')) {
      assert(report.serviceProxies[path] && part.collision.includes('QUERY_AND_PHYSICS') && !part.visible);
    } else {
      assert(tags.includes('BreziTechMove=Service') && part.collision.includes('NO_COLLISION'));
      assert(part.mesh.startsWith('/Game/'+ns) && part.visible);
    }
    assert(!part.navigation);
  }
}

export async function verifyCoreContent(c,clone,changes,report) {
  same(changes.filter(x=>x.beforeSha256).map(x=>x.file).sort(),
    ['Brezi/Maps/Brezi.umap',...dataFiles.map(f=>'Data/'+f)].sort());
  assert(changes.every(x=>x.afterSha256 && (x.beforeSha256 ||
    (x.file.startsWith(ns) && /\.(uasset|ubulk|uexp)$/.test(x.file)))));
  assert.equal(report.productSha256,await hashFile(resolve(ROOT,'lib/archive/technical-equipment-r18.json')));
  assert.equal(report.activeDesign,'C/B/B');
  assert.equal(report.streetAndRightSetbackMm,3000);
  same(report.passes.map(p=>p.kind),['service-core']);
  await verifyCoreWalking(c,clone);
  await verifyFittings(c,clone,report);
  await verifyActors(c,report);
}

// R6 changes just the six shared material meshes that include water-heater parts and the one pawn blocker.
export async function verifyDhwContent(c,changes,report) {
  const file = name=>resolve(c.output,name);
  const equipment = resolve(ROOT,'lib/archive/technical-equipment-r18.json');
  assert.equal(report.productSha256,await hashFile(equipment));
  assert(report.pipelineFiles['dom_core_service.py'] && report.pipelineFiles['dom-dhw-import.py']);
  same(report.passes.map(p=>p.kind),['wall-dhw']);
  same(changes.filter(x=>x.beforeSha256).map(x=>x.file),['Brezi/Maps/Brezi.umap']);
  const prefix = 'Brezi/VisualUpgrade/Dom2/DHW/';
  const added = new Set(changes.filter(x=>!x.beforeSha256).map(x=>x.file));
  assert([...added].every(name=>name.startsWith(prefix) && /\.(uasset|ubulk|uexp)$/.test(name)));
  const [before,after] = await Promise.all(['visual-baseline-witness.json','dom2-reloaded-witness.json'].map(async name=>{
    assert.equal(await hashFile(file(name)),report.witnesses[name]);
    return read(file(name));
  }));
  assert(Object.keys(before).length>6000);
  const finishes = ['Porcelain','Cloud','Zinc','Charcoal','Blue','Red'];
  const changed = [];
  for (const [path,actor] of Object.entries(before)) {
    const part = actor.components[0];
    if (actor.label==='Dom / Technická miestnosť / Priechod / Dražice OKC 125 NTR/HV') {
      assert(actor.tags.includes('BreziTechMove=ServiceBox') && actor.hidden && part.pawnResponse.includes('ECR_BLOCK'));
      actor.label='Dom / Technická miestnosť / Priechod / '+(await read(equipment)).dhw.model;
      const bounds=report.serviceProxies[path], pose=after[path].transform;
      const low=[948.1,127,120], high=[1002.1,179,225];
      for (let i=0;i<3;i++) {
        near(bounds.min[i],low[i]); near(bounds.max[i],high[i]);
        near(pose[0][i],(low[i]+high[i])/2); near(pose[2][i],(high[i]-low[i])/100,.00001);
      }
      same(pose[1],actor.transform[1]);
      actor.transform=part.transform=pose;
    } else if (actor.tags.includes('BreziTechMove=Service') && finishes.includes(actor.label.split(' / ').at(-1))) {
      assert(part.mesh.startsWith('/Game/'+ns) && part.collision.includes('NO_COLLISION'));
      part.mesh=part.mesh.replace('/Game/'+ns,'/Game/'+prefix);
      assert(added.has(part.mesh.slice('/Game/'.length).split('.')[0]+'.uasset'));
    } else continue;
    changed.push(path);
  }
  assert.equal(changed.length,7);
  same(changed.sort(),report.changedActors);
  same(after,before,'Unexpected actor, transform, visibility, collision or binding change');
}
