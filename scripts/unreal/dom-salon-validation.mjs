import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { salonDonor,verifyHomeBindings } from './dom-home-qa.mjs';
import { salonModel } from './dom-salon-export.mjs';
import { hashFile } from './visual-upgrade.mjs';

const read = async file => JSON.parse(await readFile(file,'utf8'));
const same = assert.deepEqual;
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Salon/';
const collision = 'Data/hidden-collision.json';
const views = 'Data/viewpoints.json';
const guardId = 'COLL_25d4c91ce80e70e34fd8';
const covers = ['Covers','DeckCovers','Keyholes','ManholeRims'].map(name=>'RainwaterPart='+name);
const oldPieces = new Set(['DOM_01438','DOM_01439','DOM_01440','DOM_01441','PH_DOM_01442',
  ...Array.from({length:10},(_,i)=>'VU_Seating_DOM_0'+(1443+i)), 'Interior_Chaise_Square','Interior_Chaise_Lumbar',
  'PH_DOM_01453','PH_DOM_01454','PH_DOM_01455','PH_DOM_01456','Dom2 | Interior | Living','Dom2 | Interior | Throw']);

function verifyGuard(row, moved, old, target) {
  const part = row.components[0];
  assert(row.hidden && !part.visible && part.collisionProfile==='BlockAll' && part.navigation);
  same(row.transform,[[0,0,0],[0,0,0,1],[1,1,1]]);
  const [offset,rotation,scale]=moved.transform;
  same(rotation,[0,0,0,1]);
  for(const key of ['min','max']) for(let i=0;i<3;i++)
    assert(Math.abs(scale[i]*old[key][i]+offset[i]-target[key][i]) < .001, 'Walking guard differs from plan');
  row.transform=part.transform=moved.transform;
}

function verifyScene(before,after,report,model,box) {
  const {geometry,hidden,moved}=report.passes[0];
  const retired=[];
  for(const [path,row] of Object.entries(before)) {
    if(row.tags.includes('BreziSourceObjectId='+guardId)){
      assert.equal(path,moved);
      verifyGuard(row,after[path],box,model.guard);
    } else if(oldPieces.has(row.label.split(' · ')[0]) || row.tags.some(t=>covers.includes(t))){
      const [c]=row.components;
      assert(!row.hidden && c.visible && c.renderFlags.render_in_main_pass && c.collision.includes('NO_COLLISION'));
      retired.push(path);
      row.hidden=c.hiddenInGame=true;
      c.visible=false;
    }
    same(after[path],row,'Unexpected actor change '+path);
  }
  assert.equal(retired.length,27);
  same(hidden.toSorted(),retired.sort());
  same(report.changedActors.toSorted(),[...retired,moved].sort());
  same(report.removedActors,[]);
  const added=Object.keys(after).filter(p=>!Object.hasOwn(before,p)).sort();
  same(added,report.addedActors.toSorted());
  same(added,Object.values(geometry).map(m=>m.actor).sort());
  same(Object.keys(geometry).sort(),Object.keys(model.pieces).sort());
  for(const [name,part] of Object.entries(model.pieces)) {
    const spec=geometry[name];
    const row=after[spec.actor];
    same(row.tags,['BreziVisualUpgrade20261008','SalonPart='+name]);
    same(row.transform,[[0,0,0],[0,0,0,1],[1,1,1]]);
    assert.equal(row.components.length,1);
    const [c]=row.components;
    same(c.transform,row.transform);
    assert(!row.hidden && c.visible && !c.hiddenInGame && c.renderFlags.render_in_main_pass);
    assert(!c.navigation && c.collision.includes('NO_COLLISION') && c.mobility.includes('STATIC'));
    assert.equal(c.mesh,'/Game/'+folder+'SM_'+name+'.SM_'+name);
    same(c.materials,[spec.material]);
    const drive={DriveGrate:'M_trim_3a5bc6929d',DriveSlot:'M_Graphite'};
    assert.equal(spec.material.split('.').at(-1),drive[name] ?? 'M_Salon'+part.finish);
    assert(spec.triangles===part.indices.length/3 && spec.mesh===c.mesh);
    const bounds=[Math.min,Math.max].map(fn=>[0,1,2].map(i=>fn(...part.vertices.map(p=>p[i]))));
    same(spec.bounds,bounds,'Different geometry for '+name);
  }
}

export async function verifySalon(config,clone,changes,report) {
  assert.equal(clone.packageReceiptSha256,salonDonor);
  assert.equal(clone.sourceHashes.Content[map],'ae9a31889e4fb0e041c89f05c65a3dd232debaf64c171c74fac8dcb9776216c7');
  const file = name=>resolve(config.output,name);
  const old = name=>read(resolve(clone.sourceProject,'Content',name));
  const data = name=>read(resolve(config.project,'Content',name));
  for (const name of ['visual-baseline-witness.json','dom2-reloaded-witness.json'])
    assert.equal(await hashFile(file(name)),report.witnesses[name]);
  const model=await salonModel();
  same(report.productHashes,model.sources);
  const before=await read(file('visual-baseline-witness.json'));
  const after=await read(file('dom2-reloaded-witness.json'));
  assert.equal(Object.keys(before).length,6937);
  same(report.passes.map(p=>p.kind),['salon']);
  const guards=await old(collision);
  const guard=guards.objects.find(r=>r.id===guardId);
  verifyScene(before,after,report,model,guard.nativeBoundsCm);
  guard.nativeBoundsCm=model.guard;
  same(await data(collision),guards);
  const allowed=[map,views,collision,...Object.keys(model.pieces).map(key=>folder+'SM_'+key+'.uasset'),
    ...Object.keys(model.finishes).map(key=>folder+'M_Salon'+key+'.uasset')];
  same(changes.map(r=>r.file).sort(),allowed.sort());
  for(const [name,hash] of Object.entries(clone.geometry.inputHashes))
    assert.equal(await hashFile(file('final-geometry/'+name)),name==='hidden-collision.json' ?
      report.finalContentHashes[collision] : hash,'Unexpected walking input '+name);
  const fittings='Data/dom-fittings.json';
  same(verifyHomeBindings(after,await data(fittings)),{fittings:147,tilt:15,moving:543,switches:15});
  same(report.bindings,{verifiedActors:543,verifiedSwitches:15,dataSha256:clone.sourceHashes.Content[fittings]});
  const cameras=await old(views);
  cameras.views.find(v=>v.id==='rain-tank').label='Záhrada · trávnik pri terase';
  const extra=await read(resolve(import.meta.dirname,'dom-salon-views.json'));
  assert(extra.every(v=>v.walking===false));
  cameras.views.push(...extra);
  assert.equal(new Set(cameras.views.map(v=>v.id)).size,95);
  same(await data(views),cameras);
}
