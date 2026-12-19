// Verify the R6 to R7 transition independently of the editor transform recipe.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hashFile, ROOT } from './visual-upgrade.mjs';

const read = async file => JSON.parse(await readFile(file));
const same = assert.deepEqual;
const near = (x,y,tolerance=.02) => assert(Number.isFinite(x) && Math.abs(x-y)<tolerance, x+' differs from '+y);
const cabinet = 'COLL_f1510c924aa5d9c5b6e5';
const files = ['dom-fittings.json','hidden-collision.json','viewpoints.json','walking.json'];
const door = /^DOM_00(13[2-7]|38[4-8])$/;

async function contracts(c,clone,bounds,report) {
  const before = name => read(resolve(clone.sourceProject,'Content/Data',name));
  const file = name => resolve(c.project,'Content/Data',name);
  const views = await before('viewpoints.json');
  views.views.find(v=>v.id==='boiler-cabinet').label='Priestor pri bočných dverách';
  same(await read(file('viewpoints.json')),views);
  const hidden = await before('hidden-collision.json');
  const index = hidden.objects.findIndex(r=>r.id===cabinet);
  assert.notEqual(index,-1);
  hidden.objects.splice(index,1);
  same(await read(file('hidden-collision.json')),hidden);
  const fittings = await before('dom-fittings.json');
  const store = fittings.find(r=>r.id==='TECH-STORE');
  same(store.point,[1203,48,87]);
  store.point[1]=269;
  assert.equal(store.parts.length,18);
  for (const [i,part] of store.parts.entries()) {
    assert.equal(part.tag,'BreziFitting=TECH-STORE-'+i);
    same(part.pivot,[1204,48,175]);
    part.pivot[1]=269;
  }
  same(await read(file('dom-fittings.json')),fittings);
  assert.equal(await hashFile(file('dom-fittings.json')),report.bindings.dataSha256);
  const walking = await before('walking.json');
  const actual = await read(file('walking.json'));
  let count=0;
  for (const key of ['staticBlockers','capturedClosedBlockers']) {
    for (const [i,row] of walking[key].entries()) {
      if (!door.test(row.objectId)) continue;
      const box = actual[key][i].nativeBoundsCm;
      const id = Number(row.objectId.slice(4));
      for (const side of ['min','max']) {
        const fixed = (id<134 && side==='max') || ([136,137].includes(id) && side==='min');
        if (!fixed) row.nativeBoundsCm[side][1]-=15;
        const expected = row.nativeBoundsCm[side];
        for (let j=0;j<3;j++) {
          near(box[side][j],expected[j],.001);
          near(bounds[row.objectId][side][j],expected[j]);
        }
        row.nativeBoundsCm[side][1]=box[side][1];
      }
      count++;
    }
  }
  assert.equal(count,11);
  same(actual,walking);
  for (const name of ['walking.json','hidden-collision.json','scene.json']) {
    const source = name==='scene.json' ? resolve(c.output,'geometry/scene.json') : file(name);
    assert.equal(await hashFile(resolve(c.output,'final-geometry',name)),await hashFile(source));
  }
}

export async function verifyDoorContent(c,clone,changes,report) {
  assert.equal(report.productSha256,await hashFile(resolve(ROOT,'lib/technical-equipment.json')));
  assert(report.pipelineFiles['dom_door.py'] && report.pipelineFiles['dom-door-import.py']);
  same(report.passes.map(p=>p.kind),['east-03']);
  same(changes.map(r=>r.file),['Brezi/Maps/Brezi.umap',...files.map(name=>'Data/'+name)]);
  assert(changes.every(r=>r.beforeSha256 && r.afterSha256));
  const [before,after,oldBoxes,boxes] = await Promise.all(['visual-baseline-witness.json',
    'dom2-reloaded-witness.json','door-before.json','door-after.json'].map(async name=>{
    const file = resolve(c.output,name);
    assert.equal(await hashFile(file),report.witnesses[name]);
    return read(file);
  }));
  assert.equal(Object.keys(before).length,6864);
  const changed=[], bounds={}, counts={door:0,shelf:0,cabinet:0,blocker:0,cooling:0};
  for (const [path,actor] of Object.entries(before)) {
    const label=actor.label, part=actor.components[0];
    const id=label.split(' · ')[0], pose=after[path].transform;
    const [position,rotation,scale]=actor.transform;
    let dy=0,sy=1;
    if (actor.tags.includes('BreziTechMove=Cabinet')) {
      counts.cabinet++;
      assert(!actor.hidden && part.collision.includes('NO_COLLISION'));
      actor.hidden=true;
      dy=221;
    } else if (id===cabinet) {
      counts.blocker++;
      assert(actor.hidden && !part.visible && part.pawnResponse.includes('ECR_BLOCK'));
      actor.tags=['BreziGenerated','BreziTechMove=CabinetBox'];
      Object.assign(part,{tags:[],collisionProfile:'Custom',navigation:false,collision:'<CollisionEnabled.NO_COLLISION: 0>'});
      dy=221;
    } else if (actor.tags.includes('BreziTechMove=Old') &&
        (label.includes('TECHNICAL-SHELVING-B · ') || label==='Dom2 | Interior | Utility')) {
      assert(actor.hidden);
      counts.shelf++;
      sy=.8;
      dy=2.16;
    } else if (/^Dom 2 \/ (Vonkajšia klimatizačná jednotka [12]|Outdoor condensers \/ walking clearance)$/.test(label)) {
      counts.cooling++;
      dy=-15;
    } else if (/^(?:DOM_00(?:13[2-7]|38[1-9])|DOM_0161[78]|VU_Clipped_DOM_0(?:013[26]|1618)|VU_Rounded_DOM_0038[1239])$/.test(id)) {
      counts.door++;
      const number=Number(id.slice(-5));
      const fixed=({132:339.85,133:339.85,136:-100,137:-100,1617:305.9,1618:8.8})[number];
      const edge=[132,133,1617].includes(number)?180:90;
      if (fixed===undefined) dy=-15;
      else { sy=(edge-15-fixed)/(edge-fixed); dy=fixed*(1-sy); }
      if (door.test(id)) bounds[id]=boxes[path];
    } else continue;
    same(pose[1],rotation);
    for (let i=0;i<3;i++) {
      near(pose[0][i],position[i]+(i===1?dy:0),.001);
      near(pose[2][i],scale[i]*(i===1?sy:1),.00001);
    }
    for (const side of ['min','max']) near(boxes[path][side][1],oldBoxes[path][side][1]*sy+dy);
    actor.transform=part.transform=pose;
    changed.push(path);
  }
  same(counts,{door:24,shelf:20,cabinet:42,blocker:1,cooling:3});
  same(changed.sort(),report.changedActors);
  same(after,before,'Unexpected actor, binding, visibility or collision change');
  await contracts(c,clone,bounds,report);
}
