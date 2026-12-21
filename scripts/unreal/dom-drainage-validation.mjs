import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hashFile } from './package-verify.mjs';
import { exportDrainage } from './dom-drainage-export.mjs';

const read=async file=>JSON.parse(await readFile(file,'utf8'));
export async function verifyDrainage(config,clone,changes,report){
  const file=name=>resolve(config.output,name);
  for(const [name,sha] of Object.entries(report.witnesses))assert.equal(await hashFile(file(name)),sha);
  const model=await read(file('drainage.json'));
  assert.deepEqual(model,JSON.parse(JSON.stringify(exportDrainage())));
  const [pass]=report.passes;
  assert.equal(pass.kind,'drainage');
  const expected=await read(file('visual-baseline-witness.json'));
  const actual=await read(file('dom2-reloaded-witness.json'));
  assert.equal(Object.keys(expected).length,6843);
  assert.equal(pass.retired.length,118);
  assert.equal(pass.solar.length,66);
  const ids=new Set();
  for(const [path,row] of Object.entries(expected)){
    const c=row.components[0];
    const id=Number(row.label.match(/DOM_(\d{5})\b/)?.[1]);
    if(pass.retired.includes(path)){
      assert((id>=1628&&id<=1631)||(id>=1636&&id<=1739)||(id>=1743&&id<=1746)||(id>=1825&&id<=1828)||
        ['Dom 2 / Flashings','Dom 2 / Fixings'].includes(row.label));
      assert(c.visible&&!c.hiddenInGame&&c.renderFlags.render_in_main_pass);
      c.visible=false;
      c.hiddenInGame=true;
      ids.add(id||row.label);
    }
    if(pass.solar.includes(path)){
      assert(id>=1747&&id<=1812&&c.collision.includes('NO_COLLISION'));
      const location=actual[path].transform[0];
      assert(location.every((x,j)=>Math.abs(x-model.solarMoveCm[j])<.001));
      row.transform[0]=c.transform[0]=location;
      ids.add(id);
    }
    assert.deepEqual(actual[path],row,path);
  }
  assert.equal(ids.size,184);
  const keys=[...Object.keys(model.meshes),'Flashings','Fixings'];
  assert.deepEqual(Object.keys(pass.geometry).sort(),keys.slice().sort());
  assert.equal(Object.keys(actual).length,6843+keys.length);
  const allowed=['Data/viewpoints.json','Brezi/Maps/Brezi.umap'];
  for(const key of keys){
    const detail=pass.geometry[key],row=actual[detail.actor],c=row.components[0];
    assert(row.tags.includes('RainwaterPart='+key)&&!row.hidden&&c.visible&&!c.hiddenInGame);
    assert(c.renderFlags.render_in_main_pass&&!c.navigation&&c.collision.includes('NO_COLLISION'));
    assert.equal(c.mesh,detail.mesh);
    assert.deepEqual(c.materials,[detail.material]);
    if(model.meshes[key])assert.equal(detail.triangles,model.meshes[key].indices.length/3);
    const stem='Brezi/VisualUpgrade/Dom2/Rainwater/SM_'+key;
    assert.equal(c.mesh,'/Game/'+stem+'.SM_'+key);
    allowed.push(stem+'.uasset');
  }
  assert.deepEqual(changes.map(r=>r.file).sort(),allowed.sort());
  const views=project=>read(resolve(project,'Content/Data/viewpoints.json'));
  const original=await views(clone.sourceProject);
  const extra=await read(resolve(import.meta.dirname,'dom-drainage-views.json'));
  assert(extra.every(v=>v.walking===false)&&extra.length===8);
  original.views.push(...extra);
  assert.equal(new Set(original.views.map(v=>v.id)).size,78);
  assert.deepEqual(await views(config.project),original);
}
