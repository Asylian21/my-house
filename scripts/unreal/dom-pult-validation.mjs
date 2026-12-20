// Compare the saved UE canopy with its Babylon source and the pinned R17 map.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ROOT, hashFile } from './visual-upgrade.mjs';
import { verifyHomeBindings } from './dom-home-qa.mjs';

const same = assert.deepEqual;
const read = async f => JSON.parse(await readFile(f));
const near = (a,b) => assert(a.length === b.length && a.every((v,i) => Math.abs(v-b[i]) < .003));
const folder = 'Brezi/VisualUpgrade/Dom2/Pult/';

// Match oriented triangles independently of vertex renumbering and face order.
// The native static mesh stores its positions as single precision centimetres.
function triangles({points,faces}) {
  const keys = points.map(p => p.map(Math.fround).join(','));
  return faces.map(face => {
    const [a,b,c] = face.map(i => keys[i]);
    assert(a && b && c && new Set([a,b,c]).size === 3);
    return [[a,b,c],[b,c,a],[c,a,b]].map(t => t.join('|')).sort()[0];
  }).sort();
}

function checkRoof(roof, saved, box) {
  same(triangles(saved), triangles(roof), 'Reloaded roof triangles differ from the web mesh');
  near(box.min, [1329,185,144.5]);
  near(box.max, [1571,772,155.23]);
  // Both planes share the same diagonal. Each high edge faces the wood,
  // each low edge follows its fence. The common soffit rests on R17 posts.
  const outline = [[1329,772,147],[1571,772,147],[1571,185,147],
    [1474,185,154.5],[1474,723.5,154.5],[1329,723.5,154.5]];
  const {points,faces} = saved;
  const corners = points.map(p => outline.findIndex(q => Math.hypot(...p.map((v,i) => v-q[i])) < .003));
  const upper = faces.map(f => f.map(i => corners[i])).filter(f => !f.includes(-1));
  same(upper.map(f => f.sort().join('')).sort(), ['015','124','145','234']);
  for (const [x,y] of outline) {
    assert(points.some(p => Math.hypot(p[0]-x,p[1]-y,p[2]-144.5) < .003));
  }
  // All skins, fascia and raised folds must close after welding coincident edges.
  const edges = new Map();
  for (const face of faces) for (const [i,v] of face.entries()) {
    const a = points[v].join(','), b = points[face[(i+1)%3]].join(',');
    const key = [a,b].sort().join('|');
    edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
  }
  assert([...edges.values()].every(n => n === 0), 'Open seam in wood store roof');
}

export async function verifyPultContent(config, clone, changes, report) {
  const map = 'Brezi/Maps/Brezi.umap', asset = folder+'SM_Roof.uasset';
  assert.equal(clone.sourceHashes.Content[map], '6f32c7b003f3b0b3fdbfd1f33793f8783a0f35bd869fe335906829246791f3cb');
  same(changes.map(r => r.file).sort(), [map,asset]);
  same(report.changedAssets, [map,asset]);
  assert(changes.every(c => c.afterSha256 && Boolean(c.beforeSha256) === (c.file === map)));
  async function evidence(name) {
    const f = resolve(config.output,name);
    assert.equal(report.witnesses[name], await hashFile(f));
    return read(f);
  }
  assert.equal(report.witnesses['visual-baseline-witness.json'], 'ce489a64bf5c6f5223982bff66a863b49e896c060de4a8306adbd06c3f41b1e0');
  const old = await evidence('visual-baseline-witness.json'), actual = await evidence('dom2-reloaded-witness.json');
  const data = await evidence('assets/drevnik/model.json');
  for (const name of ['lib/side-access.json','lib/twin-active-site.ts','lib/twin-render-frame.ts',
    'lib/babylon-firewood-rack.ts','lib/twin-roof.ts','lib/babylon-woodcourt-paving.ts','scripts/unreal/dom-drevnik-export.mjs'])
    assert.equal(data.sources[name], await hashFile(resolve(ROOT,name)), 'Stale wood store export: '+name);
  const {Roof, ...retained} = data.parts;
  assert.equal(createHash('sha256').update(JSON.stringify(retained)).digest('hex'),
    '1f74baf8c5af84f76b3d7b3ef23aac6da64ad915afc80bb9a51d84c60e63abba', 'R17 frames, stock or paving changed');
  assert.equal(Roof.length,1);
  near(Roof[0].color, [.04943346,.06381487,.07805659,.26]);
  same(report.addedActors, []); same(report.removedActors, []);
  const [id] = report.changedActors;
  same(report.changedActors, [id]);
  const actor = old[id], [c] = actor.components, mesh = '/Game/'+folder+'SM_Roof.SM_Roof';
  assert.equal(actor.label,'Dom / Drevník / Roof');
  assert.equal(c.mesh,'/Game/Brezi/VisualUpgrade/Dom2/Drevnik/SM_Roof.SM_Roof');
  assert(c.visible && !actor.hidden && !c.navigation && c.collision.includes('NO_COLLISION'));
  same(c.transform, [[0,0,0],[0,0,0,1],[1,1,1]]);
  assert(c.materials[0].endsWith('.M_WoodStoreAnthracite') && c.renderFlags.cast_shadow);
  c.mesh = mesh;
  same(report.passes, [{kind:'pult',geometry:{Roof:{actor:id,mesh,triangles:Roof[0].faces.length}}}]);
  checkRoof(Roof[0], await evidence('pult-reloaded.json'), (await evidence('pult-bounds.json'))[id]);
  assert.equal(Object.keys(old).length,6834);
  assert.equal(Object.keys(actual).length,6834);
  for (const [path,row] of Object.entries(old)) same(actual[path],row,'Protected actor changed: '+row.label);
  const content = resolve(config.project,'Content'), views = 'Data/viewpoints.json';
  assert.equal(await hashFile(resolve(content,views)), clone.sourceHashes.Content[views]);
  const fittings = resolve(content,'Data/dom-fittings.json');
  same(verifyHomeBindings(actual, await read(fittings)), {fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings, {verifiedActors:537,verifiedSwitches:15,dataSha256:await hashFile(fittings)});
}
