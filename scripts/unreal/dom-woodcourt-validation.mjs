// Independently check the reloaded map, including the unmodified half of the
// shared front fence mesh and the new pawn blockers. All UE positions are cm.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ROOT, hashFile } from './visual-upgrade.mjs';
import { verifyHomeBindings } from './dom-home-qa.mjs';

const same=assert.deepEqual;
const read=async f=>JSON.parse(await readFile(f));
const folder='Brezi/VisualUpgrade/Dom2/Woodcourt/';
const mesh=name=>'/Game/'+folder+'SM_'+name+'.SM_'+name;
const near=(a,b)=>assert(a.length===b.length && a.every((v,i)=>Math.abs(v-b[i])<.003),a+' differs from '+b);
const bounds=points=>[Math.min,Math.max].map(op=>[0,1,2].map(d=>op(...points.map(p=>p[d]))));

function checkFence(before,after,source) {
  const name='DOM_01829';
  const left=part=>part.faces.map(face=>face.map(i=>part.points[i])).filter(t=>t.every(p=>p[0]<0));
  const old=before[name],front=after[name];
  assert.equal(old.actor,front.actor);
  assert.equal(front.asset,mesh('FrontFence'));
  assert.equal(left(old).length,252);
  same(left(old),left(front),'Left slats must remain unchanged');
  const end=(source.points[1].x-15200)/10;
  const right=front.points.filter(p=>p[0]>0);
  assert.equal(source.treatment,'SOLID_ALUMINIUM');
  assert.equal(right.length,288);
  const [lo,hi]=bounds(right);
  near(lo,[1284,776.2,6.5]);near(hi,[end,783.8,157.9]);
  // The posts occupy 8 cm. Check both skins of the fixed panels, including
  // the first 11 mm at the wall where an unsupported reveal would show sky.
  for(const [a,b] of [[1284,(1284+end)/2-1.1],[(1284+end)/2+1.1,end-1.1]]) {
    for(const x of [a+.09,b-.09])for(const y of [777.4,782.6])for(const z of [6.59,156.41])
      assert(right.some(p=>Math.hypot(p[0]-x,p[1]-y,p[2]-z)<.004),'Missing solid aluminium skin');
  }
  same(after,{...before,[name]:front},'Fence rails, posts and curb must stay fixed');
  return front.actor;
}

export async function verifyWoodcourtContent(config,clone,changes,report) {
  const map='Brezi/Maps/Brezi.umap',views='Data/viewpoints.json';
  assert.equal(clone.sourceHashes.Content[map],'7ed5ac45d5b0dcc1a7c808c96a560e8374b4561a08462887e4199aac121a4938');
  const keys=['BlockAxe','ReturnFrame','ReturnLogs'];
  same(changes.map(r=>r.file).sort(),[map,views,...[...keys,'FrontFence'].map(k=>folder+'SM_'+k+'.uasset')].sort());
  assert(changes.every(c=>c.afterSha256 && Boolean(c.beforeSha256)===!c.file.startsWith(folder)));
  const evidence=async name=>{
    const f=resolve(config.output,name);
    assert.equal(report.witnesses[name],await hashFile(f));
    return read(f);
  };
  const old=await evidence('visual-baseline-witness.json'),actual=await evidence('dom2-reloaded-witness.json');
  assert.equal(report.witnesses['visual-baseline-witness.json'],'15b6d2b30d967672e37373fd8f9e4362c6b9dad730ebb22d44f83efa0a595e0e');
  const data=await evidence('assets/woodcourt/model.json'),boxes=await evidence('woodcourt-bounds.json');
  for(const name of ['lib/side-access.json','lib/twin-active-site.ts','lib/twin-render-frame.ts',
    'lib/babylon-firewood-rack.ts','lib/babylon-chopping-block.ts','scripts/unreal/dom-woodcourt-export.mjs'])
    assert.equal(data.sources[name],await hashFile(resolve(ROOT,name)),'Stale mesh export: '+name);
  const front=checkFence(await evidence('fence-before.json'),await evidence('fence-after.json'),data.fence);
  same(report.changedActors,[front]);same(report.removedActors,[]);
  old[front].components[0].mesh=mesh('FrontFence');
  assert.equal(Object.keys(old).length,6826);
  assert.equal(Object.keys(actual).length,6832);
  for(const [id,row] of Object.entries(old))same(actual[id],row,'Protected actor changed: '+row.label);

  same(report.passes.map(p=>p.kind),['woodcourt']);
  const [{geometry,hulls,views:added}]=report.passes;
  same(Object.keys(geometry).sort(),keys);
  same(Object.keys(hulls).sort(),['BlockBody','Handle','ReturnBody']);
  const extra=[...Object.values(hulls),...Object.values(geometry).map(p=>p.actor)].sort();
  same(extra,report.addedActors);
  same(extra,Object.keys(actual).filter(id=>!old[id]).sort());
  for(const id of extra) {
    const actor=actual[id], [c]=actor.components;
    assert(actor.tags.includes('DomWoodcourt') && !c.navigation && actor.components.length===1);
    const key=actor.label.split(' / ').at(-1);
    if(keys.includes(key)){
      const parts=data.parts[key];
      assert(geometry[key].actor===id && c.mesh===mesh(key) && c.visible && !actor.hidden);
      assert(c.collision.includes('NO_COLLISION') && c.renderFlags.render_in_main_pass);
      assert.equal(geometry[key].triangles,parts.reduce((sum,p)=>sum+p.faces.length,0));
      const [lo,hi]=bounds(parts.flatMap(p=>p.points));
      near(boxes[id].min,lo);near(boxes[id].max,hi);
      assert(c.materials[0].endsWith(key==='ReturnFrame'?'.M_WoodStoreAnthracite':'.M_Fittings'));
    }else{
      assert(hulls[key]===id && actor.hidden && c.hiddenInGame && !c.visible);
      assert(c.collision.includes('QUERY_ONLY') && c.pawnResponse.includes('ECR_BLOCK'));
      assert(c.mesh.endsWith(key==='BlockBody'?'.Cylinder':'.Cube'));
    }
  }
  near(boxes[hulls.ReturnBody].min,[1298,723.5,-6.5]);near(boxes[hulls.ReturnBody].max,[1474,772,153.5]);
  near(boxes[hulls.BlockBody].min,[1349,548,-6.5]);near(boxes[hulls.BlockBody].max,[1401,600,45.5]);
  assert(boxes[hulls.Handle].max[0]<1375 && boxes[hulls.Handle].max[1]<620);
  assert(boxes[geometry.BlockAxe.actor].max[0]<1403 && boxes[geometry.BlockAxe.actor].max[2]>85);
  const cameras=await read(resolve(clone.sourceProject,'Content',views));
  same(added.map(p=>p.id),['woodcourt','chopping-block','front-privacy']);
  assert(added.every(p=>p.walking===false && p.label && p.horizontalFovDegrees>0 && p.horizontalFovDegrees<100));
  cameras.views.push(...added);
  same(await read(resolve(config.project,'Content',views)),cameras);
  const fittings=resolve(config.project,'Content/Data/dom-fittings.json');
  same(verifyHomeBindings(actual,await read(fittings)),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:await hashFile(fittings)});
}
