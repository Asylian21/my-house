// R31 replaces only the former hood duct. The split unit, R30 furniture,
// interaction tags, collision and walking contract must all survive reload.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { extractDonor, verifyHomeBindings } from './dom-home-qa.mjs';
import { hashFile, ROOT } from './visual-upgrade.mjs';

const read = async file => JSON.parse(await readFile(file, 'utf8'));
const same = assert.deepEqual;
const map = 'Brezi/Maps/Brezi.umap';
export const extractFinishes = {
  V1Zinc: 'Zinc', V1Cloud: 'Cloud', V1TerminalZinc: 'Zinc', V1TerminalCharcoal: 'Charcoal',
  V2WC: 'Porcelain', V2Bath: 'Porcelain', V2Common: 'Porcelain', V2Cloud: 'Cloud', V2Charcoal: 'Charcoal',
  V2TerminalZinc: 'Zinc', V2TerminalCharcoal: 'Charcoal',
};

function verifyRuns(geometry, { exhaust, sanitary: { wc, bath, common } }) {
  const cm = ([x,y,z]) => [(x-15200)/10, (10800-y)/10, z/10];
  const near = (a,b) => assert(Math.abs(a-b) < .05, 'Vent dimension '+a+' vs '+b);
  same([exhaust.diameterMm, wc.diameterMm, bath.diameterMm, common.diameterMm], [150,100,125,160]);
  same(wc.axisMm.at(-1), common.axisMm[0]);
  same(bath.axisMm.at(-1), common.axisMm[0]);
  // The sanitary collector and hood must terminate at separate east grilles.
  for (const [key, spec] of [['V1TerminalCharcoal',exhaust], ['V2TerminalCharcoal',common]]) {
    const [x,y,z] = cm(spec.axisMm.at(-1));
    const [lo,hi] = geometry[key].bounds;
    near(x, 1284);
    near(lo[0], x);
    near(hi[0], x + spec.terminalDepthMm/10);
    near(lo[1], y - spec.terminalWidthMm/20);
    near(hi[1], y + spec.terminalWidthMm/20);
    near(lo[2], z - spec.terminalHeightMm/20);
    near(hi[2], z + spec.terminalHeightMm/20);
  }
  assert(geometry.V1TerminalCharcoal.bounds[1][1] < geometry.V2TerminalCharcoal.bounds[0][1]);
  for (const [key, spec] of [['V1Zinc',exhaust], ['V2WC',wc], ['V2Bath',bath]]) {
    const [lo,hi] = geometry[key].bounds;
    assert(cm(spec.axisMm[0]).every((v,i)=>lo[i]-.1 <= v && v <= hi[i]+.1), 'Missing inlet '+key);
  }
}

function verifyActors(before, after, report, { hidden, geometry }, { namespace, finishes, retire }) {
  const expectedHidden = [];
  const folder = 'Brezi/VisualUpgrade/Dom2/'+namespace+'/';
  const labels = new Set(retire);
  for (const [path, row] of Object.entries(before)) {
    if (row.tags.some(tag=>labels.has(tag))) {
      expectedHidden.push(path);
      const [part] = row.components;
      assert(!row.hidden && part.visible && !part.hiddenInGame && part.collision.includes('NO_COLLISION'));
      row.hidden = part.hiddenInGame = true;
      part.visible = false;
    }
    same(after[path], row, 'Unexpected actor change '+path);
  }
  same(expectedHidden.flatMap(p=>before[p].tags.filter(tag=>labels.has(tag))).sort(), retire.toSorted());
  same(hidden.toSorted(), expectedHidden.sort());
  same(report.changedActors.toSorted(), expectedHidden);
  same(report.removedActors, []);
  const added = Object.keys(after).filter(k=>!Object.hasOwn(before,k)).sort();
  same(added, report.addedActors.toSorted());
  same(added, Object.values(geometry).map(m=>m.actor).sort());
  same(Object.keys(geometry).sort(), Object.keys(finishes).sort());
  for (const [key, spec] of Object.entries(geometry)) {
    const row = after[spec.actor];
    // The reloaded witness emits tags in alphabetical order.
    same(row.tags, ['BreziVisualUpgrade20261008',namespace+'Part='+key].sort());
    same(row.transform, [[0,0,0],[0,0,0,1],[1,1,1]]);
    assert.equal(row.components.length, 1);
    const [part] = row.components;
    same(part.transform, row.transform);
    assert(!row.hidden && part.visible && !part.hiddenInGame && part.renderFlags.render_in_main_pass);
    assert(!part.navigation && part.collision.includes('NO_COLLISION') && part.mobility.includes('STATIC'));
    assert.equal(part.mesh, '/Game/'+folder+'SM_'+key+'.SM_'+key);
    same(part.materials, [spec.material]);
    assert.equal(spec.material.split('.').at(-1), 'M_Core'+finishes[key]);
    assert(spec.triangles > 0 && spec.mesh === part.mesh);
    const [lo,hi] = spec.bounds;
    assert(lo.length === 3 && hi.length === 3 && lo.every((v,i)=>Number.isFinite(v) && Number.isFinite(hi[i]) && v<hi[i]));
  }
}

// Both revisions may only replace their predecessor's ducts and reframe
// cameras. Compare every other actor and every other content file verbatim.
export async function verifyVentilation(config, clone, changes, report, contract) {
  const {donor, mapHash, product, namespace, finishes, actorCount, kind} = contract;
  assert.equal(clone.packageReceiptSha256, donor);
  assert.equal(clone.sourceHashes.Content[map], mapHash);
  const file = name=>resolve(config.output,name);
  for (const name of ['visual-baseline-witness.json','dom2-reloaded-witness.json'])
    assert.equal(await hashFile(file(name)),report.witnesses[name]);
  same(report.productHashes, {'lib/kitchen-air.json': await hashFile(resolve(ROOT,product))});
  const before = await read(file('visual-baseline-witness.json'));
  const after = await read(file('dom2-reloaded-witness.json'));
  assert.equal(Object.keys(before).length, actorCount);
  same(report.passes.map(p=>p.kind), [kind]);
  verifyActors(before, after, report, report.passes[0], contract);

  const views = 'Data/viewpoints.json';
  const folder = 'Brezi/VisualUpgrade/Dom2/'+namespace+'/';
  const allowed = [map, views, ...Object.keys(finishes).map(key=>folder+'SM_'+key+'.uasset')];
  same(changes.map(r=>r.file).sort(), allowed.sort());
  for (const [name,hash] of Object.entries(clone.geometry.inputHashes))
    assert.equal(await hashFile(file('final-geometry/'+name)), hash, 'Changed walking input '+name);
  const data = name=>read(resolve(config.project,'Content',name));
  const fittings = 'Data/dom-fittings.json';
  same(verifyHomeBindings(after, await data(fittings)), {fittings:147, tilt:15, moving:543, switches:15});
  same(report.bindings, {verifiedActors:543, verifiedSwitches:15, dataSha256:clone.sourceHashes.Content[fittings]});
  const original = await read(resolve(clone.sourceProject,'Content',views));
  const extra = await read(resolve(import.meta.dirname,'dom-'+kind+'-views.json'));
  contract.updateViews(original.views,extra);
  assert.equal(new Set(original.views.map(v=>v.id)).size, 90);
  same(await data(views), original);
  return read(resolve(ROOT,product));
}

function updateViews(views,extra) {
  same(extra.map(v=>v.id).sort(), ['exhaust-east','hood-path','sanitary-bath','sanitary-wc']);
  assert(extra.every(v=>v.walking===false));
  // Keep the existing menu entries and links aimed at the relocated equipment.
  for (const [id, target] of [['hood-duct','hood-path'], ['hood-outlet','exhaust-east']]) {
    const camera = views.find(v=>v.id===id);
    const pose = extra.find(v=>v.id===target);
    assert(camera?.walking === false);
    for (const field of ['eyeCm','targetCm','horizontalFovDegrees']) camera[field] = pose[field];
  }
  views.push(...extra);
}

export async function verifyExtract(config, clone, changes, report) {
  const spec = await verifyVentilation(config,clone,changes,report,{
    donor: extractDonor, mapHash: '45034f7413a33694f5738705c2a9e9e8f8e8f44f0b3d47b60e50b98ae5dfb055',
    kind: 'extract', namespace: 'Extract', finishes: extractFinishes, actorCount: 6913,
    product: 'lib/archive/kitchen-air-r31.json', updateViews,
    retire: ['Zinc','Cloud','Charcoal'].map(material=>'DomKitchenAir=Duct'+material),
  });
  const {geometry} = report.passes[0];
  for (const [key,{bounds:[lo,hi]}] of Object.entries(geometry)) {
    for (const [i,[min,max]] of [[860,1300],[-75,400],[key === 'V1Cloud' ? 160 : 180,275]].entries())
      assert(lo[i] >= min && hi[i] <= max, 'Duct outside the service area '+key);
  }
  verifyRuns(geometry,spec);
}
