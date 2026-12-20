// Validate the R18 → R19 service core against the saved level, not just authoring positions.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { contentChanges, hashFile, ROOT } from './visual-upgrade.mjs';
import { verifyHomeBindings } from './dom-home-qa.mjs';

export const roomsDonor = 'e05072a294dcde585d24f4fedfc0231a317a044a856978f696d3e7edca64f45c';
const same = assert.deepEqual;
const read = async file => JSON.parse(await readFile(file));
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Rooms/';
const finishes = ['Steel','Graphite','Enamel','Amber','Instruments'];
const materials = [...finishes, ...finishes.map(k=>'Old'+k), 'Connector', 'Blue', 'Red', 'Porcelain', 'Zinc',
  'Charcoal', 'Cloud', 'DuctCloud','DuctZinc','DuctCharcoal'];
const side = ['COLL_1ae127e9f1fef0c1bf17','COLL_d35d193ddb56c700979f','DOM_00001','parcel_outer_raw_soil',
  'DOM_00007','DOM_00008','verge_DOM_00007','verge_DOM_00008','DOM_00051','DOM_00052','DOM_00053','DOM_00058',
  'DOM_00059','DOM_01830','DOM_01832','DOM_01834','DOM_01845','VU_Clipped_DOM_00051','VU_Clipped_DOM_00052',
  'VU_SurfaceRoundtripR1_DOM_00059','VU_Clipped_DOM_01830','VU_Clipped_DOM_01834','VU_Clipped_DOM_01845'];

export function verifyRoomsDelta(clone,runtime,{editorImport=false}={}) {
  assert.equal(clone.packageReceiptSha256,roomsDonor);
  const {delta,compiledGame} = runtime;
  assert.equal(delta.recipeRevision,clone.nativeQualityRecipeRevision);
  same(delta.expectedConfigHashes,clone.sourceHashes.Config);
  const changes = contentChanges(clone.sourceHashes.Source,delta.sourceHashes);
  assert(changes.every(row=>row.beforeSha256 && row.afterSha256),'Unexpected source addition or deletion');
  same(changes.map(r=>r.file),['Doors','HomeInventory','HomeQA','HomeTechnical','PlayerController']
    .map(k=>'BreziTwin/Brezi'+k+'.cpp'));
  if (editorImport && !compiledGame) return;
  assert.equal(compiledGame?.configuration,'Shipping','Complete the room controller build');
  assert(compiledGame.linkedEntry.codeSection.sha256 && clone.nativeGame.linkedEntry.codeSection.sha256);
  assert.notEqual(compiledGame.linkedEntry.codeSection.sha256,clone.nativeGame.linkedEntry.codeSection.sha256);
}

export function verifyRoomsChanges(clone,changes,{complete=true}={}) {
  assert.equal(clone.packageReceiptSha256,roomsDonor);
  const baseline = clone.sourceHashes.Content;
  assert.equal(baseline[map],'25a39059fa914136947f2b4349ec7a6d66f9243fb1e2674d6156edc218091ce7');
  const edits = new Set([map,'Data/viewpoints.json','Data/walking.json','Data/hidden-collision.json','Data/dom-fittings.json']);
  const additions = new Set(['SM_Frame','SM_Roof','SM_Paving','Plant/ImportSettings', ...side.map(k=>'Side/SM_'+k),
    ...materials.map(k=>'Plant/Geometry/HeatingBHardware/StaticMeshes/Utility'+k+'_LOD0')].map(k=>folder+k+'.uasset'));
  for (const {file,beforeSha256,afterSha256} of changes) {
    assert(afterSha256 && (beforeSha256 ? edits : additions).delete(file), 'Unexpected room content: '+file);
    assert.equal(beforeSha256,baseline[file] ?? null);
  }
  if (complete) same([...edits,...additions],[], 'Incomplete rooms and access');
}

export async function verifyRoomsContent(config,clone,changes,report) {
  verifyRoomsChanges(clone,changes);
  for (const [file,sha] of Object.entries(report.productHashes)) assert.equal(await hashFile(resolve(ROOT,file)),sha,file);
  for (const [file,sha] of Object.entries(report.witnesses)) assert.equal(await hashFile(resolve(config.output,file)),sha,file);
  same(report.passes.map(p=>p.kind),['rooms']);
  same([report.verifiedOriginalActors,report.verifiedReloadedActors],[6834,6831]);
  const after = await read(resolve(config.output,'dom2-reloaded-witness.json'));
  const loadData = name => read(resolve(config.project,'Content/Data',name+'.json'));
  same(verifyHomeBindings(after,await loadData('dom-fittings')),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:report.finalContentHashes['Data/dom-fittings.json']});
  return inspectReloadedRooms(config,clone,report,after,loadData);
}

function near(values, reference, description) {
  assert.equal(values.length, reference.length);
  assert(values.every((v,i)=>Math.abs(v-reference[i])<.003),
    description+' measured '+values+' expected '+reference);
}

export async function inspectReloadedRooms(config,clone,report,after,loadData) {
  const local = file => read(resolve(config.output,file+'.json'));
  const before = await local('visual-baseline-witness');
  const boxes = await local('rooms-after');
  const labels = new Map(Object.entries(after).map(([k,r])=>[r.label.split(' · ')[0],k]));
  assert.equal(report.witnesses['visual-baseline-witness.json'],'e9aec4f83d3d9400a20668c3ce139aa26de714c7be346a51c138c130342ccde1');
  same(Object.values(report.removedActors).sort(),[
    'Priechod / DEFRO Air DRX 300 V','Priechod / Otvorený regál','Vybavenie / Linen'
  ].map(k=>'Dom / Technická miestnosť / '+k).sort());
  same(Object.keys(before).filter(k=>!after[k]).sort(),Object.keys(report.removedActors).sort());
  same(report.addedActors,[]);
  const changed=[],counts={poses:0,meshes:0,logs:0};
  for (const [k,r] of Object.entries(after)) {
    const source=before[k];
    if (JSON.stringify(r)===JSON.stringify(source)) continue;
    changed.push(k);
    const copy=structuredClone(source), [c]=copy.components, [saved]=r.components;
    if (saved.mesh!==c.mesh) {
      assert(saved.mesh.startsWith('/Game/'+folder));
      c.mesh=saved.mesh;
      counts.meshes++;
    } else if (saved.instanceCount!==c.instanceCount) {
      assert(r.label.startsWith('Dom / Drevník / Štiepané drevo ') && saved.instanceCount>0);
      c.instanceCount=saved.instanceCount;
      c.orderedInstanceTransformsSha256=saved.orderedInstanceTransformsSha256;
      counts.logs++;
    } else {
      same(r.transform[1],source.transform[1]);
      near([r.transform[0][2],r.transform[2][2]],[source.transform[0][2],source.transform[2][2]],r.label);
      copy.transform=c.transform=r.transform;
      counts.poses++;
    }
    same(copy,r,'Unexpected actor, material, tag or collision change '+r.label);
  }
  same(counts,{poses:310,meshes:46,logs:6});
  same(changed.sort(),report.changedActors);
  const check=(name,expected)=>{
    const box=boxes[labels.get(name)];
    assert(box,'Missing '+name);
    near([box.min[0],box.min[1],box.max[0],box.max[1]],expected,name);
  };
  check('DOM_00491',[969.1,8.8,1231,279.9]); // room 1.07
  check('DOM_00487',[955.2,293.9,1234.1,424.8]);
  check('DOM_00520',[955.2,202.8,969.1,279.9]);
  check('DOM_00521',[955.2,279.9,1234.1,293.9]);
  check('DOM_00523',[955.2,8.8,969.1,188.8]);
  check('DOM_00916',[1109.1,364.8,1110.6,414.8]);
  check('DOM_00922',[1170,319.6,1194,343.6]);
  check('DOM_00934',[758.3,202.8,886.6,267.8]);
  check('DOM_00935',[886.6,202.8,955.2,267.8]);
  check('DOM_00826',[975.1,178.1,1070.9,273.9]);
  check('COLL_2218509183f0a718e00e',[1170,180.4,1218.8,246]);
  check('COLL_f9a4e922db0463a5268d',[1100,191.6,1161.4,253]);
  check('COLL_3bd96fa0a2e3cd88f0fa',[1284,251.9,1329,287.9]);
  const [dhw]=Object.entries(after).filter(([,r])=>r.tags.includes('BreziTechMove=ServiceBox'));
  assert.equal(Object.values(after).filter(r=>r.tags.includes('BreziTechMove=ServiceBox')).length,1);
  assert(dhw[1].label.includes('Dražice OKH 125'));
  near([...boxes[dhw[0]].min,...boxes[dhw[0]].max],[970.1,104,120,1024.1,156,225],'DHW');
  const [{geometry,metadata}]=report.passes;
  same(Object.keys(geometry).sort(),materials.sort());
  for (const [key,part] of Object.entries(geometry)) {
    same(after[part.actor].components[0].mesh,part.mesh);
    near(boxes[part.actor].min,part.bounds[0],key);
    near(boxes[part.actor].max,part.bounds[1],key);
    assert.equal(part.triangles,part.lods[0]);
  }
  assert(geometry.Connector.bounds[1][1]<278.9,'Inner flue trim penetrates the shower wall');
  assert(geometry.DuctCharcoal.bounds[1][1]<40,'Hood terminal reaches the door reveal');
  check('DOM_00384',[1266.6,48.1,1271.4,121.9]);
  check('Firewood store | walking collision',[1474,165,1571,772]);
  check('Dom / Drevník / Roof',[1329,165,1571,772]);
  check('Dom / Drevník / Paving',[1329,165,1576,776]);
  const gate=boxes[labels.get('Dom 2 / DomGatePedestrian / Collision')];
  near([(gate.min[1]+gate.max[1])/2],[85],'Wicket');
  const approach = await local('side-after');
  for (const name of side) assert(approach[name].asset.includes('/Rooms/Side/SM_'+name));
  const path=approach.DOM_00058.points;
  near(path.map(p=>p[1]).sort((a,b)=>a-b),[-5,-5,-5,175,175,175],'Path');
  same(await local('side-grass-before'),await local('side-grass-after'));
  for (const f of ['scene','walking','hidden-collision']) {
    const file=f+'.json';
    const expected=f==='scene'?clone.geometry.inputHashes[file]:report.finalContentHashes['Data/'+file];
    assert.equal(await hashFile(resolve(config.output,'final-geometry',file)),expected);
    if (f==='scene') continue;
    const original=await local('geometry/'+f);
    const doc=await loadData(f);
    for (const key of f==='walking'?['walkSurfaces','staticBlockers','capturedClosedBlockers']:['objects']) {
      const ids=new Set(metadata[key]);
      same(ids.size,({walkSurfaces:8,staticBlockers:25,capturedClosedBlockers:9,objects:9})[key]);
      for (const record of original[key]) {
        const name=record.objectId??record.id;
        if (ids.delete(name)) record.nativeBoundsCm=boxes[labels.get(name)];
      }
      assert.equal(ids.size,0);
    }
    same(doc,original,'Collision records and saved meshes differ: '+file);
  }
  const views=await loadData('viewpoints');
  const old=await read(resolve(clone.sourceProject,'Content/Data/viewpoints.json'));
  same(views.views.map(v=>v.id),old.views.map(v=>v.id));
  assert(!/rekuper|DRX 300/.test(JSON.stringify(views)));
  for (const [i,v] of views.views.entries()) if (!metadata.views.includes(v.id)) same(v,old.views[i]);
  return {passed:true,map:report.sourceMapSha256,counts,removed:Object.values(report.removedActors),
    openingY:[40,130],pathY:[-5,175],gateCenterY:85,units:'UE cm'};
}
