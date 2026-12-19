// Verify the R8 to R9 transition against the reopened Unreal scene.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hashFile, ROOT } from './visual-upgrade.mjs';

const read = async file => JSON.parse(await readFile(file));
const same = assert.deepEqual;
const near = (x,y,tolerance=.02) => assert(Number.isFinite(x) && Math.abs(x-y)<tolerance, x+' differs from '+y);
const counts = {Blue:676, Charcoal:4356, Cloud:3260, Graphite:6163, Instruments:48, Linen:3300,
  Porcelain:3088, Red:504, Steel:11076, Zinc:9540};
const trim = new Set(['Steel','Graphite','Instruments']);
const serviceBoxes = new Map([
  ['Dražice OKH 125 NTR/DV', [[948.1,151.5,120], [1002.1,203.5,225]]],
  ['DEFRO Air DRX 300 V', [[948.1,12.8,117], [1005,111.5,187.6]]],
  ['Otvorený regál', [[954.6,28.6,0], [982.6,88.6,75]]],
]);
const files = ['viewpoints.json','walking.json'];

async function contracts(c,clone,bounds,report) {
  const before = name => read(resolve(clone.sourceProject,'Content/Data',name));
  const file = name => resolve(c.project,'Content/Data',name);
  const views = await before('viewpoints.json');
  Object.assign(views.views.find(v=>v.id==='core-service'), {
    label:'Technológie pri priečke s WC',eyeCm:[1192,137,147],targetCm:[990,157,133],horizontalFovDegrees:106,
  });
  Object.assign(views.views.find(v=>v.id==='core-air'), {
    label:'Bojler a rekuperácia pri WC',eyeCm:[1159,105,143],targetCm:[971,111,135],horizontalFovDegrees:92,
  });
  same(await read(file('viewpoints.json')),views);
  for (const name of ['hidden-collision.json','dom-fittings.json','doors.json'])
    assert.equal(await hashFile(file(name)),clone.sourceHashes.Content['Data/'+name]);
  assert.equal(await hashFile(file('dom-fittings.json')),report.bindings.dataSha256);
  const walking = await before('walking.json');
  const actual = await read(file('walking.json'));
  const index = walking.staticBlockers.findIndex(r=>r.objectId==='DOM_00826');
  assert(index>=0);
  for (const side of ['min','max']) {
    const expected = walking.staticBlockers[index].nativeBoundsCm[side];
    const current = actual.staticBlockers[index].nativeBoundsCm[side];
    near(current[1],expected[1]+6.4,.001);
    near(current[1],side==='min'?205.5:301.3,.001);
    expected[1]=current[1];
    for (let i=0;i<3;i++) near(bounds[side][i],current[i],.002);
  }
  same(actual,walking);
  for (const name of ['walking.json','hidden-collision.json','scene.json']) {
    const source = name==='scene.json' ? resolve(c.output,'geometry/scene.json') : file(name);
    assert.equal(await hashFile(resolve(c.output,'final-geometry',name)),await hashFile(source));
  }
}

export async function verifyDoorContent(c,clone,changes,report) {
  assert.equal(report.productSha256,await hashFile(resolve(ROOT,'lib/technical-equipment.json')));
  for (const file of ['dom-door-import.py','dom-dhw-import.py','dom-core-import.py','dom_core_service.py'])
    assert(report.pipelineFiles[file]);
  same(report.passes.map(p=>p.kind),['west-service']);
  const [pass] = report.passes;
  same(changes.filter(r=>r.beforeSha256).map(r=>r.file),['Brezi/Maps/Brezi.umap',...files.map(name=>'Data/'+name)]);
  const added = new Set(changes.filter(r=>!r.beforeSha256).map(r=>r.file));
  assert(changes.every(r=>r.afterSha256));
  same(Object.keys(pass.geometry).sort(),Object.keys(counts).sort());
  const [before,after,oldBoxes,boxes] = await Promise.all(['visual-baseline-witness.json',
    'dom2-reloaded-witness.json','door-before.json','door-after.json'].map(async name=>{
    const file = resolve(c.output,name);
    assert.equal(await hashFile(file),report.witnesses[name]);
    return read(file);
  }));
  assert.equal(Object.keys(before).length,6864);
  const buffer=[], proxies=[], meshes=[];
  let jacket;
  for (const [path,actor] of Object.entries(before)) {
    const label=actor.label, part=actor.components[0], pose=after[path].transform;
    const [position,rotation,scale]=actor.transform;
    const model = label.split(' / ').at(-1);
    const key = actor.tags.includes('BreziTechMove=Service') ? model : label.replace(/^Heating B \| /,'');
    if (Object.hasOwn(counts,key)) {
      const isTrim = trim.has(key);
      assert(actor.tags.includes('BreziTechMove='+(isTrim?'Wall':'Service')));
      const source = isTrim || key==='Linen' ? 'Core' : 'Service';
      assert(part.mesh.startsWith('/Game/Brezi/VisualUpgrade/Dom2/'+source+'/') && part.collision.includes('NO_COLLISION'));
      part.mesh=part.mesh.replace('/Dom2/'+source+'/','/Dom2/West/');
      assert(added.delete(part.mesh.slice('/Game/'.length).split('.')[0]+'.uasset'));
      const {mesh,triangles,lods,bounds}=pass.geometry[key];
      assert.equal(mesh,part.mesh);
      assert.equal(triangles,counts[key]);
      assert.equal(triangles,lods[0]);
      for (let i=0;i<3;i++) {
        near(boxes[path].min[i],bounds[0][i]);
        near(boxes[path].max[i],bounds[1][i]);
      }
      meshes.push(path);
    } else if (actor.tags.includes('BreziTechMove=ServiceBox')) {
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
      proxies.push(path);
    } else if (actor.tags.includes('BreziTechMove=Buffer')) {
      assert(/^DOM_008(?:2[5-9]|3[0-6]) · /.test(label) || label==='Heating B | Brass');
      same(pose[1],rotation);
      same(pose[2],scale);
      for (let i=0;i<3;i++) {
        const shift=i===1 ? 6.4 : 0;
        near(pose[0][i],position[i]+shift,.001);
        for (const side of ['min','max']) near(boxes[path][side][i],oldBoxes[path][side][i]+shift,.002);
      }
      if (label.startsWith('DOM_00826 · ')) jacket=boxes[path];
      actor.transform=part.transform=pose;
      buffer.push(path);
    }
  }
  same([...added],['Brezi/VisualUpgrade/Dom2/West/ImportSettings.uasset']);
  same([meshes.length,proxies.length,buffer.length],[10,3,13]);
  same(proxies.sort(),pass.serviceBoxes);
  same(buffer.sort(),pass.buffer);
  same([...buffer,...meshes,...proxies].sort(),report.changedActors);
  same(after,before,'Unexpected actor, binding, visibility or collision change');
  await contracts(c,clone,jacket,report);
}
