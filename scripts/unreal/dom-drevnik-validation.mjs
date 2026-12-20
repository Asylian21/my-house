// Verify the saved and reloaded R17 map against the exact R16 donor.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ROOT, hashFile } from './visual-upgrade.mjs';
import { verifyHomeBindings } from './dom-home-qa.mjs';
import { verifyWoodcourtVegetation } from './dom-woodcourt-vegetation.mjs';

const read=async f=>JSON.parse(await readFile(f));
const folder='Brezi/VisualUpgrade/Dom2/Drevnik/';
const same=assert.deepEqual;
const near=(a,b)=>assert(a.length===b.length && a.every((v,i)=>Math.abs(v-b[i])<.003),a+' differs from '+b);
const identity=[[0,0,0],[0,0,0,1],[1,1,1]];

export async function verifyDrevnikContent(config,clone,changes,report) {
  const map='Brezi/Maps/Brezi.umap',views='Data/viewpoints.json';
  assert.equal(clone.sourceHashes.Content[map],'32887157801588b55892a87921dce29f1246808db4e586d040c619e1767150b6');
  const keys=['Frame','Paving','ReturnFrame','ReturnLogs','Roof'];
  same(changes.map(r=>r.file).sort(),[map,views,...keys.map(k=>folder+'SM_'+k+'.uasset')].sort());
  assert(changes.every(c=>c.afterSha256 && Boolean(c.beforeSha256)===!c.file.startsWith(folder)));
  async function evidence(name) {
    const f=resolve(config.output,name);
    assert.equal(report.witnesses[name],await hashFile(f));
    return read(f);
  }
  assert.equal(report.witnesses['visual-baseline-witness.json'],'be18ceec8664c18390e064273aebf8ba839ad943483e80111dc603f1f47e6268');
  const old=await evidence('visual-baseline-witness.json'),actual=await evidence('dom2-reloaded-witness.json');
  const data=await evidence('assets/drevnik/model.json'),boxes=await evidence('drevnik-bounds.json');
  for(const name of ['lib/side-access.json','lib/twin-active-site.ts','lib/twin-render-frame.ts',
    'lib/babylon-firewood-rack.ts','lib/twin-roof.ts','lib/babylon-woodcourt-paving.ts','scripts/unreal/dom-drevnik-export.mjs'])
    assert.equal(data.sources[name],await hashFile(resolve(ROOT,name)),'Stale mesh export: '+name);
  assert.equal(Object.keys(old).length,6832);
  assert.equal(Object.keys(actual).length,6834);
  const changed=verifyWoodcourtVegetation(old,actual,await evidence('woodcourt-grass-before.json'),
    await evidence('woodcourt-grass-after.json'));
  same(report.passes.map(p=>p.kind),['drevnik']);
  const [{geometry,bodies,block,logs,view}]=report.passes;
  const stem='Dom / Drevník / ';
  const move=(id,pose)=>{old[id].transform=old[id].components[0].transform=pose;};
  same(Object.keys(geometry).sort(),keys);
  same(Object.keys(data.parts).sort(),keys);
  const added=[];
  for(const key of keys) {
    const {actor:id,mesh,triangles}=geometry[key],actor=actual[id],[c]=actor.components;
    const parts=data.parts[key],points=parts.flatMap(p=>p.points);
    assert.equal(mesh,'/Game/'+folder+'SM_'+key+'.SM_'+key);
    assert.equal(actor.label,stem+(key==='Frame'?'Stojan a strecha':key));
    if(['Roof','Paving'].includes(key)){
      assert(!old[id] && actor.tags.includes('DomDrevnik'));
      added.push(id);
    }else{
      old[id].components[0].mesh=mesh;
      if(key==='Frame')move(id,identity);
      changed.push(id);
    }
    assert(c.mesh===mesh && c.visible && !actor.hidden && !c.navigation && c.collision.includes('NO_COLLISION'));
    assert.equal(actor.components.length,1);
    same(actor.transform,identity);
    assert(c.materials[0].endsWith(['ReturnLogs','Paving'].includes(key)?'.M_Fittings':'.M_WoodStoreAnthracite'));
    assert.equal(triangles,parts.reduce((sum,p)=>sum+p.faces.length,0));
    for(const [which,op] of [['min',Math.min],['max',Math.max]])
      near(boxes[id][which],[0,1,2].map(d=>op(...points.map(p=>p[d]))));
  }
  for(const [id,lo,hi] of [[geometry.Roof.actor,[1329,185,144.5],[1571,772,155.5]],
      [bodies.Long,[1474,185,-4.5],[1571,772,155.5]],[bodies.Short,[1329,723.5,-4.5],[1474,772,155.5]]]){
    near(boxes[id].min,lo);near(boxes[id].max,hi);
    if(id===geometry.Roof.actor)continue;
    const c=old[id].components[0];
    assert(c.pawnResponse.includes('ECR_BLOCK') && c.collision.includes('QUERY_ONLY') && old[id].hidden);
    const [center,rotation,scale]=actual[id].transform;
    near(center,lo.map((a,i)=>(hi[i]+a)/2));same(rotation,identity[1]);near(scale,lo.map((a,i)=>(hi[i]-a)/100));
    move(id,actual[id].transform);
    changed.push(id);
  }
  same(block.map(id=>old[id].label),['BlockAxe','BlockBody','Handle'].map(k=>stem+k));
  for (const id of block) {
    const [[x,y,z],rotation,scale]=old[id].transform;
    const pose=actual[id].transform;
    near(pose[0],[x,y,z+2]);near(pose[1],rotation);same(pose[2],scale);
    move(id,pose);changed.push(id);
  }
  near(boxes[block[1]].min,[1349,548,-4.5]);
  assert.equal(logs.length,6);
  for(const [i,{actor:id,count,sha256}] of logs.entries()){
    const c=old[id].components[0];
    assert.equal(old[id].label,stem+'Štiepané drevo 0'+(i+1));
    assert(count>c.instanceCount && /^[0-9a-f]{64}$/.test(sha256));
    Object.assign(c,{instanceCount:count,orderedInstanceTransformsSha256:sha256});
    changed.push(id);
  }
  same(added.sort(),report.addedActors);
  same(changed.sort(),report.changedActors);same(report.removedActors,[]);
  for(const [id,row] of Object.entries(old))same(actual[id],row,'Protected actor changed: '+row.label);
  const cameras=await read(resolve(clone.sourceProject,'Content',views));
  assert(view.id==='woodcourt-roof' && !view.walking && view.eyeCm[2]>500);
  cameras.views.push(view);
  same(await read(resolve(config.project,'Content',views)),cameras);
  const fittings=resolve(config.project,'Content/Data/dom-fittings.json');
  same(verifyHomeBindings(actual,await read(fittings)),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:await hashFile(fittings)});
}
