// Derive the permitted R30 delta independently of the editor's actor list.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { joineryDonor, verifyHomeBindings } from './dom-home-qa.mjs';
import { contentChanges, hashFile, ROOT } from './visual-upgrade.mjs';

const read = async file => JSON.parse(await readFile(file, 'utf8'));
const same = assert.deepEqual;
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Joinery/';
const near = (a, b, label) => assert(Math.abs(a-b) < .02, label+' '+a+' vs '+b);

export function verifyJoineryDelta(clone, runtime, {editorImport = false} = {}) {
  assert.equal(clone.packageReceiptSha256, joineryDonor);
  assert.equal(clone.sourceHashes.Content[map], '8f407ef94f9395d5796255a447df876ba6426284f54b416c2254be5b5a395343');
  const {delta, compiledGame} = runtime;
  assert.equal(delta.recipeRevision, clone.nativeQualityRecipeRevision);
  same(delta.expectedConfigHashes, clone.sourceHashes.Config);
  same(contentChanges(clone.sourceHashes.Source,delta.sourceHashes).map(r=>r.file),
    ['Effects','Inventory','QA'].map(name=>'BreziTwin/BreziHome'+name+'.cpp'));
  if (!editorImport) {
    assert.equal(compiledGame?.configuration, 'Shipping');
    assert.notEqual(compiledGame.linkedEntry.codeSection.sha256, clone.nativeGame.linkedEntry.codeSection.sha256);
  }
}

function verifyActors(before, after, report, oven, vanity) {
  const permitted = new Set([
    'Dom | KITCHEN-OVEN-PANEL', 'Dom | KITCHEN-OVEN-0', 'Dom | KITCHEN-OVEN-3',
    'DOM_00661','DOM_00662','DOM_00663','Dom | KITCHEN-OVEN-inside',
    'Dom | KITCHEN-OVEN-UPPER-0','Dom | KITCHEN-OVEN-UPPER-1',
    'Dom | KITCHEN-OVEN-DRAWER-3-0','Dom | KITCHEN-OVEN-DRAWER-3-2','VU_Rounded_DOM_00659',
    'COLL_cefafd7c3c2e3ccab057', 'COLL_e3d24f4bebfb35444c0a',
    ...Array.from({length:17}, (_,i)=>'DOM_'+String(889+i).padStart(5,'0')),
    ...['WC','WCSeat','WCHinges','WCWater','Basin','BasinWaste'].map(s=>'Interior finish | Powder'+s),
    'Dom2 | Interior | Powder'
  ]);
  const changed = [];
  const hidden = new Set([...oven.hidden, ...vanity.hidden]);
  const moved = new Set([...oven.moved, ...vanity.moved]);
  const replaced = new Set([...oven.replaced, ...(vanity.replaced ?? [])]);
  same(vanity.moved.length, 17);
  same(vanity.hidden.length, 5);
  same(oven.hidden.length, 3);
  same(oven.moved.length, 6);
  same(oven.replaced.length, 3);
  for (const [path, original] of Object.entries(before)) {
    const current = after[path];
    const label = original.label.split(' · ')[0];
    assert(current, 'Missing actor '+path);
    if (!permitted.has(label) || (!hidden.has(path) && !moved.has(path) && !replaced.has(path))) {
      same(current, original, 'Unexpected actor change '+label);
      continue;
    }
    changed.push(path);
    const [part] = current.components;
    if (hidden.has(path)) {
      assert(current.hidden && !part.visible && part.hiddenInGame && part.collision.includes('NO_COLLISION'),
        'Retired fixture still present '+label);
      assert(!current.tags.some(t=>t.startsWith('BreziFitting=')));
    } else if (replaced.has(path)) {
      assert(part.mesh.startsWith('/Game/'+folder));
    } else {
      const [x,y,z] = original.transform[0];
      if (oven.moved.includes(path)) same(current.transform[0], [x,y,z-22]);
      if (/^(DOM_008(89|9[0-6])|Interior finish \| PowderWC.*|COLL_cefafd7c3c2e3ccab057)$/.test(label))
        same(current.transform[0], [x-20,y,z]);
      same(part.transform, current.transform);
      same(part.mesh, original.components[0].mesh);
    }
  }
  same(changed.sort(), report.changedActors.toSorted());
  same(report.removedActors, []);
  const added = Object.keys(after).filter(k=>!Object.hasOwn(before,k)).sort();
  same(added, report.addedActors.toSorted());
  const geometry = {...oven.geometry,...vanity.geometry};
  same(added, [...Object.values(geometry).map(m=>m.actor).filter(a=>!before[a]),...vanity.lights].sort());
  for (const [key, spec] of Object.entries(geometry)) {
    assert(/^(Stack|WC)[a-zA-Z0-9_]+$/.test(key), key);
    const row = after[spec.actor];
    const [part] = row.components;
    assert(!row.hidden && part.visible && !part.hiddenInGame && !part.navigation && part.renderFlags.render_in_main_pass);
    assert.equal(part.mesh, '/Game/'+folder+'SM_'+key+'.SM_'+key);
    same(part.materials, [spec.material]);
    assert(spec.triangles>0 && spec.mesh===part.mesh);
    const [lo,hi] = spec.bounds;
    const bounds = key.startsWith('Stack') ? [[819,-85,key==='StackInside'?11.8:61],[879.2,-21,225]] : [[907,8,0],[956,190,219]];
    for (let i=0; i<3; ++i) assert(lo[i]>=bounds[0][i] && hi[i]<=bounds[1][i] && lo[i]<hi[i],
      key+' falls outside its cabinet '+JSON.stringify(spec.bounds));
  }
  for (const path of vanity.lights) {
    const row = after[path];
    assert(row.class==='/Script/Engine.RectLight' && !row.hidden);
    assert(row.components.some(c=>c.visible && !c.hiddenInGame && c.light?.intensity>0));
  }
  const [base,top] = geometry.WCCounter.bounds;
  near(base[0],908.3,'Front edge'); near(base[1],8.8,'North wall'); near(top[1],188.8,'South wall');
  near(top[2],85,'Finished vanity height');
  near(geometry.StackDoor.bounds[0][2],123.5,'Microwave bottom');
  near(geometry.StackDoor.bounds[1][2],161.7,'Microwave top');
  return Object.keys(geometry).map(k=>folder+'SM_'+k+'.uasset');
}

async function verifyData(config, clone, after, report) {
  const data = (project,name)=>read(resolve(project,'Content/Data',name+'.json'));
  const original = name=>data(clone.sourceProject,name);
  const current = name=>data(config.project,name);
  const unchanged = r=>!/^KITCHEN-(OVEN(-UPPER|-DRAWER-3)?|MICROWAVE)$|^WC-VANITY-[123]-[12]$/.test(r.id);
  const entries = await current('dom-fittings');
  const lookup = new Map(entries.map(r=>[r.id,r]));
  same(entries.filter(unchanged), (await original('dom-fittings')).filter(unchanged));
  same(verifyHomeBindings(after,entries), {fittings:147,tilt:15,moving:543,switches:15});
  same(report.bindings, {verifiedActors:543,verifiedSwitches:15,dataSha256:report.finalContentHashes['Data/dom-fittings.json']});
  assert(!lookup.has('KITCHEN-OVEN-DRAWER-3'));
  const microwave = lookup.get('KITCHEN-MICROWAVE');
  assert(microwave.parts.length===3 && microwave.parts.every(p=>p.angle===-90 && p.pivot[2]===123.5));
  assert(lookup.get('KITCHEN-OVEN').parts.every(p=>p.pivot[2]===66.8));
  for (const bay of [1,2,3]) for (const row of [1,2]) {
    const drawer = lookup.get('WC-VANITY-'+bay+'-'+row);
    assert(drawer.kind==='slide' && drawer.parts.length===2);
    for (const p of drawer.parts) same(p.move,[-29,0,0]);
  }
  const hidden = await original('hidden-collision');
  const saved = await current('hidden-collision');
  const envelopes = new Map([
    ['COLL_cefafd7c3c2e3ccab057', [[814.8,136.8],[851.8,188.8]]],
    ['COLL_e3d24f4bebfb35444c0a', [[908.3,8.8],[955.2,188.8]]],
  ]);
  for (const [id,limits] of envelopes) {
    const obj = saved.objects.find(o=>o.id===id);
    for (const [i,edge] of ['min','max'].entries())
      limits[i].forEach((value,k)=>near(obj.nativeBoundsCm[edge][k],value,id));
    hidden.objects.find(o=>o.id===id).nativeBoundsCm = obj.nativeBoundsCm;
  }
  same(saved,hidden);
  for (const [name,hash] of Object.entries(clone.geometry.inputHashes)) {
    const digest = name==='hidden-collision.json' ? report.finalContentHashes['Data/'+name] : hash;
    assert.equal(await hashFile(resolve(config.output,'final-geometry',name)),digest);
  }
  const views = await original('viewpoints');
  const extra = await read(resolve(import.meta.dirname,'dom-joinery-views.json'));
  same(extra.map(v=>v.id),['kitchen-ovens','kitchen-ovens-detail','wc-vanity','wc-vanity-detail']);
  assert(extra.every(v=>v.walking===false));
  views.views.push(...extra);
  same(await current('viewpoints'),views);
}

export async function verifyJoinery(config, clone, changes, report) {
  const file = name=>resolve(config.output,name);
  for (const name of ['visual-baseline-witness.json','dom2-reloaded-witness.json'])
    assert.equal(await hashFile(file(name)),report.witnesses[name]);
  for (const name of ['lib/kitchen-appliance-stack.json','lib/guest-wc.json'])
    assert.equal(await hashFile(resolve(ROOT,name)),report.productHashes[name]);
  const before = await read(file('visual-baseline-witness.json'));
  const after = await read(file('dom2-reloaded-witness.json'));
  assert.equal(Object.keys(before).length,6887);
  same(report.passes.map(p=>p.kind),['appliances','vanity']);
  const meshes = verifyActors(before,after,report,...report.passes);
  await verifyData(config,clone,after,report);
  const allowed = [map,'Data/dom-fittings.json','Data/hidden-collision.json','Data/viewpoints.json',
    ...meshes,folder+'M_WCMirror.uasset'];
  same(changes.map(r=>r.file).sort(),allowed.sort());
}
