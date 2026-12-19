// Verify the R7 to R8 transition independently of the editor transform recipe.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hashFile, ROOT } from './visual-upgrade.mjs';

const read = async file => JSON.parse(await readFile(file));
const same = assert.deepEqual;
const near = (x,y,tolerance=.02) => assert(Number.isFinite(x) && Math.abs(x-y)<tolerance, x+' differs from '+y);
const finished = ['Blue','Charcoal','Cloud','Porcelain','Red','Zinc'];
const serviceBoxes = new Map([
  ['Dražice OKH 125 NTR/DV', [[1173.55,9.8,120], [1225.55,63.8,225]]],
  ['DEFRO Air DRX 300 V', [[988.1,9.8,117], [1086.8,66.7,187.6]]],
]);
const files = ['viewpoints.json','walking.json'];
const door = /^DOM_00(13[2-7]|38[4-8])$/;

async function contracts(c,clone,bounds,report) {
  const before = name => read(resolve(clone.sourceProject,'Content/Data',name));
  const file = name => resolve(c.project,'Content/Data',name);
  const views = await before('viewpoints.json');
  Object.assign(views.views.find(v=>v.id==='core-service'), {
    eyeCm:[1102,190,147],targetCm:[1106,31,135],horizontalFovDegrees:108,
  });
  same(await read(file('viewpoints.json')),views);
  for (const name of ['hidden-collision.json','dom-fittings.json']) same(await read(file(name)),await before(name));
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
        if (!fixed) row.nativeBoundsCm[side][1]-=5;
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
  same(report.passes.map(p=>p.kind),['kitchen-service']);
  same(changes.filter(r=>r.beforeSha256).map(r=>r.file),['Brezi/Maps/Brezi.umap',...files.map(name=>'Data/'+name)]);
  const added = new Set(changes.filter(r=>!r.beforeSha256).map(r=>r.file));
  assert(changes.every(r=>r.afterSha256));
  same(Object.keys(report.passes[0].geometry).sort(),finished);
  assert(report.pipelineFiles['dom_core_service.py'] && report.pipelineFiles['dom-dhw-import.py']);
  const [before,after,oldBoxes,boxes] = await Promise.all(['visual-baseline-witness.json',
    'dom2-reloaded-witness.json','door-before.json','door-after.json'].map(async name=>{
    const file = resolve(c.output,name);
    assert.equal(await hashFile(file),report.witnesses[name]);
    return read(file);
  }));
  assert.equal(Object.keys(before).length,6864);
  const changed=[], bounds={}, counts={door:0,shelf:0,meshes:0,serviceBoxes:0,cooling:0};
  for (const [path,actor] of Object.entries(before)) {
    const label=actor.label, part=actor.components[0];
    const id=label.split(' · ')[0], pose=after[path].transform;
    const [position,rotation,scale]=actor.transform;
    let dy=0,sy=1;
    const model = label.split(' / ').at(-1);
    if (actor.tags.includes('BreziTechMove=Service') && finished.includes(model)) {
      counts.meshes++;
      assert(part.mesh.startsWith('/Game/Brezi/VisualUpgrade/Dom2/DHW/') && part.collision.includes('NO_COLLISION'));
      part.mesh=part.mesh.replace('/Dom2/DHW/','/Dom2/Service/');
      assert(added.has(part.mesh.slice('/Game/'.length).split('.')[0]+'.uasset'));
      const {mesh,triangles,lods,bounds:meshBox}=report.passes[0].geometry[model];
      assert.equal(mesh,part.mesh);
      assert.equal(triangles,lods[0]);
      const box = boxes[path];
      for (let i=0;i<3;i++) {
        near(box.min[i],meshBox[0][i]);
        near(box.max[i],meshBox[1][i]);
      }
      changed.push(path);
      continue;
    } else if (actor.tags.includes('BreziTechMove=ServiceBox') && serviceBoxes.has(model)) {
      counts.serviceBoxes++;
      assert(actor.hidden && !part.visible && part.pawnResponse.includes('ECR_BLOCK'));
      const [low,high]=serviceBoxes.get(model);
      for (let i=0;i<3;i++) {
        near(boxes[path].min[i],low[i],.001);
        near(boxes[path].max[i],high[i],.001);
        near(pose[0][i],(low[i]+high[i])/2,.001);
        near(pose[2][i],(high[i]-low[i])/100,.00001);
      }
      same(pose[1],rotation);
      actor.transform=part.transform=pose;
      changed.push(path);
      continue;
    } else if (actor.tags.includes('BreziTechMove=Old') &&
        (label.includes('TECHNICAL-SHELVING-B · ') || label==='Dom2 | Interior | Utility')) {
      assert(actor.hidden);
      counts.shelf++;
      sy=55/60;
      dy=10.8*(1-sy);
    } else if (/^Dom 2 \/ (Vonkajšia klimatizačná jednotka [12]|Outdoor condensers \/ walking clearance)$/.test(label)) {
      counts.cooling++;
      dy=-5;
    } else if (/^(?:DOM_00(?:13[2-7]|38[1-9])|DOM_0161[78]|VU_Clipped_DOM_0(?:013[26]|1618)|VU_Rounded_DOM_0038[1239])$/.test(id)) {
      counts.door++;
      const number=Number(id.slice(-5));
      const fixed=({132:339.85,133:339.85,136:-100,137:-100,1617:305.9,1618:8.8})[number];
      const edge=[132,133,1617].includes(number)?165:75;
      if (fixed===undefined) dy=-5;
      else { sy=(edge-5-fixed)/(edge-fixed); dy=fixed*(1-sy); }
      if (door.test(id)) bounds[id]=boxes[path];
    } else continue;
    same(pose[1],rotation);
    for (let i=0;i<3;i++) {
      near(pose[0][i],i===1 ? position[i]*sy+dy : position[i],.001);
      near(pose[2][i],scale[i]*(i===1?sy:1),.00001);
    }
    for (const side of ['min','max']) near(boxes[path][side][1],oldBoxes[path][side][1]*sy+dy);
    actor.transform=part.transform=pose;
    changed.push(path);
  }
  same(counts,{door:24,shelf:20,meshes:6,serviceBoxes:2,cooling:3});
  same(changed.sort(),report.changedActors);
  same(after,before,'Unexpected actor, binding, visibility or collision change');
  await contracts(c,clone,bounds,report);
}
