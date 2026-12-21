// Verify the complete gable metadata against its unmodified donor.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hashFile } from './visual-upgrade.mjs';

const read = async path => JSON.parse(await readFile(path));
const meshes = {
  DOM_00061:'LarchWedge', DOM_00063:'LarchWest', DOM_00199:'Plaster',
  DOM_00200:'Pane', DOM_00201:'Bottom', DOM_00202:'Upright', DOM_00203:'Diagonal',
};
const dining = 'COLL_c7cf003b41c7ac1c1886', tv = 'COLL_8952a8da9687ac20618c';

function verifyBox(id, original, box, model) {
  const expected = structuredClone(original);
  if (Object.hasOwn(meshes,id)) {
    const points = model.meshes[meshes[id]].verticesCm;
    for (const [side,limit] of [['min',Math.min],['max',Math.max]])
      expected[side] = [0,1,2].map(axis=>limit(...points.map(p=>p[axis])));
  } else if (id === 'DOM_00190') expected.min[0] += 15;
  else if (id === 'DOM_00191' || id === 'DOM_00192') expected.max[0] += 15;
  else if (id === tv) expected.min[0] -= 10;
  else if (id === dining) {
    expected.min[1] += 3.7;
    expected.max[1] += 3.7;
  } else assert.fail('Unexpected R25 collider '+id);
  // The R24 baked vertices carry float precision noise at fixed edges.
  assert.deepEqual(Object.keys(box).sort(),['max','min']);
  for (const side of ['min','max']) {
    assert.equal(box[side].length,3);
    for (let i=0;i<3;i++)
      assert(Math.abs(box[side][i]-expected[side][i]) < .0001, 'Wrong R25 bounds for '+id);
  }
}

export async function verifyMetadata(config, clone, metadata, model) {
  const data = (project,name)=>resolve(project,'Content/Data',name);
  const donor = name=>read(data(clone.sourceProject,name));
  const current = name=>read(data(config.project,name));
  const final = name=>resolve(config.output,'final-geometry',name);
  assert.equal(await hashFile(final('scene.json')),clone.geometry.inputHashes['scene.json']);
  const bounds = {}, windowOnly = model.schemaVersion===2;
  const colliders = windowOnly
    ? Object.keys(meshes).filter(k=>Object.hasOwn(model.targets,k))
    : [...Object.keys(meshes),'DOM_00190','DOM_00191','DOM_00192'];
  assert.equal(colliders.length,windowOnly?6:10);
  for (const [file,group,key,ids] of [
    ['walking.json','staticBlockers','objectId',colliders],
    ['hidden-collision.json','objects','id',windowOnly?[]:[dining,tv]],
  ]) {
    const original = await donor(file);
    for (const id of ids) {
      const row = original[group].find(r=>r[key]===id);
      assert(row && metadata.bounds[id], 'Missing gable collider '+id);
      verifyBox(id,row.nativeBoundsCm,metadata.bounds[id],model);
      bounds[id] = row.nativeBoundsCm = metadata.bounds[id];
    }
    assert.deepEqual(await current(file),original);
    assert.equal(await hashFile(final(file)),await hashFile(data(config.project,file)));
  }

  const doors = await donor('dom-fittings.json');
  const fittings = windowOnly?[]:[1,2,3].map(n=>'MEDIA-1422-1-'+n);
  for (const id of fittings) {
    const door = doors.find(row=>row.id===id);
    assert.equal(door.parts.length,2);
    for (const part of door.parts) part.pivot[0] = 884.22;
  }
  assert.deepEqual(await current('dom-fittings.json'),doors);

  const cameras = await donor('viewpoints.json');
  assert.equal(cameras.views.length,68);
  const views = windowOnly ? ['living-gable','living-gable-wide'] : ['living-fire','living-plinth'];
  if(windowOnly){
    const added=await read(resolve(import.meta.dirname,'dom-gable-views.json'));
    assert.deepEqual(added.map(v=>v.id),views);
    assert(added.every(v=>v.walking===false && v.targetCm[2]>v.eyeCm[2]));
    cameras.views.push(...added);
    assert.equal(new Set(cameras.views.map(v=>v.id)).size,70);
  } else for (const name of views) {
    const view = cameras.views.find(row=>row.id===name);
    view.eyeCm[1] += 3.7;
    view.targetCm[1] += 3.7;
  }
  assert.deepEqual(await current('viewpoints.json'),cameras);
  assert.deepEqual(metadata,{bounds,fittings,views});
  return metadata;
}
