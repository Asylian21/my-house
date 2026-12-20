// The R10 donor keeps both entrances, the pellet system and the buffer fixed.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { hashFile, ROOT } from './visual-upgrade.mjs';

const read = async file => JSON.parse(await readFile(file));
const same = assert.deepEqual;
const near = (a,b) => assert(Number.isFinite(a) && Math.abs(a-b)<.002, a+' differs from '+b);
const batches = {Blue:676, Charcoal:4356, Cloud:3260, Porcelain:3088, Red:504, Zinc:9540};
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Centered/';

export async function verifyCenteredContent(config,clone,changes,report) {
  const product = resolve(ROOT,'lib/archive/technical-equipment-r18.json');
  assert.equal(report.productSha256,await hashFile(product));
  const spec = await read(product);
  assert.equal(spec.dhw.centerYmm,9215);
  assert.equal(spec.dhw.wallXmm,24681);
  assert.equal(spec.buffer.centerYmm,8266);
  assert.equal(spec.ventilation.startYmm,9685);
  for (const name of ['dom-centered-import.py','dom-dhw-import.py','dom_core_service.py'])
    assert(report.pipelineFiles[name], 'Missing pin for '+name);
  for (const [name,digest] of Object.entries(report.pipelineFiles)) {
    const file = resolve(import.meta.dirname,name);
    assert(file.startsWith(import.meta.dirname+sep));
    assert.equal(await hashFile(file),digest,'Authoring changed: '+name);
  }

  assert.equal(clone.sourceHashes.Content[map],'0fd7b96af197b16150587d15e3cb63315a6f05becccc10d27f9a7fe701f36fc8');
  same(changes.filter(r=>r.beforeSha256).map(r=>r.file),[map]);
  assert(changes.every(r=>r.afterSha256));
  const added = new Set(changes.filter(r=>!r.beforeSha256).map(r=>r.file));
  same(report.passes.map(p=>p.kind),['centered-dhw']);
  const [pass] = report.passes;
  same(Object.keys(pass.geometry).sort(),Object.keys(batches).sort());
  const [before,after,oldBoxes,boxes] = await Promise.all(['visual-baseline-witness.json',
    'dom2-reloaded-witness.json','door-before.json','door-after.json'].map(async name=>{
    const file = resolve(config.output,name);
    assert.equal(await hashFile(file),report.witnesses[name]);
    return read(file);
  }));
  assert.equal(Object.keys(before).length,6864);
  const moved = [];
  let dhw, hrv, tank;
  for (const [path,actor] of Object.entries(before)) {
    const part=actor.components[0], model=actor.label.split(' / ').at(-1);
    const box=boxes[path], old=oldBoxes[path];
    if (actor.label.startsWith('DOM_00826 · ')) tank=box;
    if (actor.tags.includes('BreziTechMove=ServiceBox') && model===spec.ventilation.model) hrv=box;
    if (actor.tags.includes('BreziTechMove=Service') && Object.hasOwn(batches,model)) {
      const file='Geometry/HeatingBHardware/StaticMeshes/Utility'+model+'_LOD0';
      const asset=file+'.Utility'+model+'_LOD0';
      assert.equal(part.mesh,'/Game/Brezi/VisualUpgrade/Dom2/West/'+asset);
      part.mesh='/Game/'+folder+asset;
      assert(added.delete(folder+file+'.uasset'));
      const {mesh,triangles,lods,bounds}=pass.geometry[model];
      assert.equal(mesh,part.mesh);
      assert.equal(triangles,batches[model]);
      assert.equal(lods[0],triangles);
      // The heater supplies the maximum Y of every shared batch. The HRV and rack stay put.
      for (let i=0;i<3;i++) {
        near(box.min[i],bounds[0][i]);
        near(box.max[i],bounds[1][i]);
        near(box.min[i],old.min[i]);
        near(box.max[i],old.max[i]-(i===1?19:0));
      }
      moved.push(path);
    } else if (actor.tags.includes('BreziTechMove=ServiceBox') && model===spec.dhw.model) {
      assert(actor.hidden && !part.visible && part.pawnResponse.includes('ECR_BLOCK'));
      same(actor.transform,[[975.1,177.5,172.5],[0,0,0,1],[.54,.52,1.05]]);
      const pose=after[path].transform;
      same(pose.slice(1),actor.transform.slice(1));
      for (let i=0;i<3;i++) {
        near(pose[0][i],[975.1,158.5,172.5][i]);
        near(box.min[i],[948.1,132.5,120][i]);
        near(box.max[i],[1002.1,184.5,225][i]);
      }
      actor.transform=part.transform=pose;
      same(pass.serviceBoxes,[path]);
      moved.push(path);
      dhw=box;
    }
  }
  near(dhw.min[1]-hrv.max[1],21);
  near(tank.min[1]-dhw.max[1],21);
  same([...added],[folder+'ImportSettings.uasset']);
  assert.equal(moved.length,7);
  same(moved.sort(),report.changedActors);
  same(after,before,'Unexpected actor, binding, visibility or collision change');
  for (const name of ['walking.json','hidden-collision.json','doors.json','dom-fittings.json','viewpoints.json']) {
    assert.equal(await hashFile(resolve(config.project,'Content/Data',name)),clone.sourceHashes.Content['Data/'+name]);
  }
}
