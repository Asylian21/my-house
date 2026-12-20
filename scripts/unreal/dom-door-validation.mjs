// Verify the R9 to R10 transition against the reopened Unreal scene, in cm.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hashFile, ROOT } from './visual-upgrade.mjs';

const read = async file => JSON.parse(await readFile(file));
const same = assert.deepEqual;
const near = (x,y,tolerance=.002) => assert(Number.isFinite(x) && Math.abs(x-y)<tolerance, x+' differs from '+y);
const doorCollider = /^DOM_00(13[2-7]|38[4-8])$/;
const doorActor = /^(?:DOM_00(?:13[2-7]|38[1-9])|DOM_0161[78]|VU_Clipped_DOM_0(?:013[26]|1618)|VU_Rounded_DOM_0038[1239])$/;
const models = {
  // Source namespace, triangles, native bounds after the equipment swap.
  Steel:       ['West',11076,[957.9857,152.35,18.74],[1228.09,301.4143,151.49]],
  Graphite:    ['West',6163,[1004.88,151.46,19.15],[1229.3,281.84,222.48]],
  Instruments: ['West',48,[1058.27,196.3237,133.78],[1213.62,258.82,150.42]],
  Enamel:      ['Core',1018,[1111.1,204.9,19.2],[1181.145,273.9,142.6]],
  Amber:       ['Core',5432,[1187.04,155.547,52.5285],[1209.0389,197.29,120.96]],
  Connector:   ['Core',8032,[1197.33,276.9,93.23],[1285,303.15,199.35]],
};
const proxyX = {
  COLL_2218509183f0a718e00e: [1181.1,1229.9],  // body
  COLL_8750659d5166d0369a36: [1194.5,1216.5],  // burner
  COLL_f9a4e922db0463a5268d: [1111.1,1172.5],  // hopper
};

async function contracts(c,clone,bounds,report) {
  const before = name => read(resolve(clone.sourceProject,'Content/Data',name));
  const file = name => resolve(c.project,'Content/Data',name);
  const [pass] = report.passes;
  const views = await before('viewpoints.json');
  Object.assign(views.views.find(v=>v.id==='room-1-07'), {eyeCm:[1108,62,165],targetCm:[1100,235,114]});
  same(await read(file('viewpoints.json')),views);
  for (const name of ['dom-fittings.json','doors.json'])
    assert.equal(await hashFile(file(name)),clone.sourceHashes.Content['Data/'+name]);
  assert.equal(await hashFile(file('dom-fittings.json')),report.bindings.dataSha256);

  const hidden = await before('hidden-collision.json'), moved = {};
  for (const {id,nativeBoundsCm:box} of hidden.objects) {
    if (!Object.hasOwn(proxyX,id)) continue;
    for (const [i,side] of ['min','max'].entries()) {
      const expected = proxyX[id][i];
      near(pass.heat.hidden[id][side][0],expected);
      box[side][0]=pass.heat.hidden[id][side][0];
      for (let j=0;j<3;j++) near(bounds[id][side][j],box[side][j]);
    }
    moved[id]=box;
  }
  same(moved,pass.heat.hidden);
  same(await read(file('hidden-collision.json')),hidden);

  const walking = await before('walking.json'), blockers = {};
  for (const key of ['staticBlockers','capturedClosedBlockers']) {
    for (const {objectId:id,nativeBoundsCm:box} of walking[key]) {
      if (!doorCollider.test(id)) continue;
      const n = Number(id.slice(4));
      for (const side of ['min','max']) {
        const fixed = (n<134 && side==='max') || ([136,137].includes(n) && side==='min');
        const y = pass.nativeBoundsCm[id][side][1];
        near(y,box[side][1]-(fixed?0:10),.001);
        box[side][1]=y;
        for (let j=0;j<3;j++) near(bounds[id][side][j],box[side][j]);
      }
      blockers[id]=box;
    }
  }
  assert.equal(Object.keys(blockers).length,11);
  same(blockers,pass.nativeBoundsCm);
  same(await read(file('walking.json')),walking);
  for (const name of ['walking.json','hidden-collision.json','scene.json']) {
    const source = name==='scene.json' ? resolve(c.output,'geometry/scene.json') : file(name);
    assert.equal(await hashFile(resolve(c.output,'final-geometry',name)),await hashFile(source));
  }
}

function checkMesh(key,path,part,box,meta,added) {
  const [source,count,low,high]=models[key];
  const name='Utility'+key+'_LOD0';
  const mesh = folder => '/Game/Brezi/VisualUpgrade/Dom2/'+folder+'/Geometry/HeatingBHardware/StaticMeshes/'+name+'.'+name;
  assert(part.collision.includes('NO_COLLISION'));
  assert.equal(part.mesh,mesh(source));
  part.mesh=mesh('Facade');
  assert(added.delete(part.mesh.slice('/Game/'.length).split('.')[0]+'.uasset'));
  assert.equal(meta.actor,path);
  assert.equal(meta.mesh,part.mesh);
  assert.equal(meta.triangles,count);
  assert.equal(meta.lods[0],count);
  for (let i=0;i<3;i++) {
    near(meta.bounds[0][i],low[i]);
    near(meta.bounds[1][i],high[i]);
    near(box.min[i],low[i],.02);
    near(box.max[i],high[i],.02);
  }
}

export async function verifyDoorContent(c,clone,changes,report) {
  assert.equal(report.productSha256,await hashFile(resolve(ROOT,'lib/archive/technical-equipment-r18.json')));
  for (const file of ['dom-door-import.py','dom_door.py','dom_facade.py','dom-boiler-import.py','dom_boiler_walking.py'])
    assert(report.pipelineFiles[file]);
  same(report.passes.map(p=>p.kind),['facade-boiler']);
  const [pass]=report.passes;
  same(changes.filter(r=>r.beforeSha256).map(r=>r.file),
    ['Brezi/Maps/Brezi.umap','Data/hidden-collision.json','Data/viewpoints.json','Data/walking.json']);
  const added = new Set(changes.filter(r=>!r.beforeSha256).map(r=>r.file));
  assert(changes.every(r=>r.afterSha256));
  same(Object.keys(pass.heat.geometry).sort(),Object.keys(models).sort());
  same(Object.keys(pass.heat.hidden).sort(),Object.keys(proxyX).sort());
  const [before,after,oldBoxes,boxes] = await Promise.all(['visual-baseline-witness.json',
    'dom2-reloaded-witness.json','door-before.json','door-after.json'].map(async name=>{
    const file = resolve(c.output,name);
    assert.equal(await hashFile(file),report.witnesses[name]);
    return read(file);
  }));
  assert.equal(Object.keys(before).length,6864);
  const bounds={}, door=[], shelf=[], cooling=[], meshes=[], units=[], proxies=[];
  for (const [path,actor] of Object.entries(before)) {
    const {label,tags}=actor, id=label.split(' · ')[0], part=actor.components[0];
    const [position,rotation,scale]=actor.transform, pose=after[path].transform;
    const key=tags.includes('BoilerPart=Connector')?'Connector':label.replace(/^Heating B \| /,'');
    let dy=0,sy=1,dx=0,sign=1;
    if (tags.includes('BreziTechMove=Wall') && Object.hasOwn(models,key)) {
      checkMesh(key,path,part,boxes[path],pass.heat.geometry[key],added);
      meshes.push(path);
      continue;
    } else if (tags.includes('BreziTechMove=Unit') || Object.hasOwn(proxyX,id)) {
      // These actors were baked at yaw -90°. Only the auger and motor change handedness.
      same(position,[935,1272,0]);
      same(scale,[1,1,1]);
      near(rotation[2],-Math.SQRT1_2);
      near(rotation[3],Math.SQRT1_2);
      if (Object.hasOwn(proxyX,id)) {
        assert(tags.includes('BreziTechMove=Proxy') && actor.hidden && !part.visible && part.pawnResponse.includes('ECR_BLOCK'));
        bounds[id]=boxes[path];
        proxies.push(path);
      } else {
        assert(part.collision.includes('NO_COLLISION'));
        units.push(path);
      }
      if (/^DOM_0081[34]$/.test(id)) { sign=-1; dx=2341; }
      else if (/^(?:VU_Clipped_)?DOM_008(?:0[5-9]|1[0-2]|24)$/.test(id) || id==='COLL_f9a4e922db0463a5268d') dx=-57.4;
      else dx=70;
    } else if (tags.includes('BreziTechMove=Old') &&
        (label.includes('TECHNICAL-SHELVING-B · ') || label==='Dom2 | Interior | Utility')) {
      assert(actor.hidden);
      shelf.push(path);
      sy=45/55;
      dy=10.8*(1-sy);
    } else if (/^Dom 2 \/ (Vonkajšia klimatizačná jednotka [12]|Outdoor condensers \/ walking clearance)$/.test(label)) {
      cooling.push(path);
      dy=-10;
    } else if (doorActor.test(id)) {
      door.push(path);
      const n=Number(id.slice(-5));
      const fixed=({132:339.85,133:339.85,136:-100,137:-100,1617:305.9,1618:8.8})[n];
      const edge=[132,133,1617].includes(n)?160:70;
      if (fixed===undefined) dy=-10;
      else { sy=(edge-10-fixed)/(edge-fixed); dy=fixed*(1-sy); }
      if (doorCollider.test(id)) bounds[id]=boxes[path];
    } else continue;
    if (sign<0) {
      // UE recomputes the yaw quaternion when mirroring the auger and motor.
      assert.equal(pose[1].length,4);
      for (let i=0;i<4;i++) near(pose[1][i],rotation[i],1e-8);
    } else same(pose[1],rotation);
    near(pose[0][0],position[0]*sign+dx);
    near(pose[0][1],position[1]*sy+dy);
    near(pose[0][2],position[2]);
    for (let i=0;i<3;i++) near(pose[2][i],scale[i]*(i===1?sy*sign:1),.00001);
    for (const [side,opposite] of [['min','max'],['max','min']]) {
      near(boxes[path][side][0],oldBoxes[path][sign<0?opposite:side][0]*sign+dx);
      near(boxes[path][side][1],oldBoxes[path][side][1]*sy+dy);
      near(boxes[path][side][2],oldBoxes[path][side][2]);
    }
    actor.transform=part.transform=pose;
  }
  same([...added],['Brezi/VisualUpgrade/Dom2/Facade/ImportSettings.uasset']);
  const groups=[door,shelf,cooling,units,proxies,meshes];
  same(groups.map(group=>group.length),[24,20,3,49,3,6]);
  same(door.sort(),pass.door);
  same({shelf:shelf.sort(),cooling:cooling.sort()},pass.edits);
  same(units.sort(),pass.heat.units);
  same(proxies.sort(),pass.heat.proxies);
  same(groups.flat().sort(),report.changedActors);
  same(after,before,'Unexpected actor, binding, visibility or collision change');
  await contracts(c,clone,bounds,report);
}
