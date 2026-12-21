// Čítanie+ reuses the R27 scene. Derive the permitted actor and data deltas
// independently of the editor's change list, including concealed geometry.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { nookDonor, verifyHomeBindings } from './dom-home-qa.mjs';
import { hashFile } from './package-verify.mjs';

const read = async file => JSON.parse(await readFile(file, 'utf8'));
const same = assert.deepEqual;
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Nook';
const dataFiles = ['Data/dom-fittings.json', 'Data/walking.json'];
const identity = [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]];

function near(value, expected, label, tolerance = .00001) {
  assert(Math.abs(value - expected) < tolerance, `${label}: ${value} vs ${expected}`);
}

function verifyDonor(before, after, pass, report) {
  const hidden = [], moved = [];
  for (const [path, row] of Object.entries(before)) {
    const [part] = row.components;
    const id = row.label.split(' · ')[0];
    if (/^Dom \| MEDIA-1422-(inside|outside|1-[123]-[01])$/.test(row.label)) {
      hidden.push(path);
      row.hidden = true;
      row.tags = ['BreziDom2Fitting'];
      part.visible = false;
      part.hiddenInGame = true;
      part.collision = '<CollisionEnabled.NO_COLLISION: 0>';
      for (const flag of Object.keys(part.renderFlags)) part.renderFlags[flag] = false;
    } else if (/^(VU_Rounded_)?DOM_0018[678]$/.test(id) || id === 'DOM_00190') {
      // The glass is inset by 7 cm at each end. Keep the original head,
      // shorten only the two jambs and pane, and translate the lower rail.
      moved.push(path);
      const pane = id === 'DOM_00190';
      const scaleZ = pane ? 222 / 261 : id.endsWith('188') ? 1 : 236 / 275;
      const [location, , scale] = after[path].transform;
      near(location[2], pane ? 268 * (1 - scaleZ) : 39, id);
      near(scale[2], scaleZ, id);
      for (const transform of [row.transform, part.transform]) {
        transform[0][2] = location[2];
        transform[2][2] = scale[2];
      }
    }
    same(after[path], row, 'Unexpected actor change ' + path);
  }
  assert.equal(hidden.length, 8);
  assert.equal(moved.length, 7);
  same(pass.hidden.toSorted(), hidden.toSorted());
  same(pass.moved.toSorted(), moved.toSorted());
  same(report.changedActors.toSorted(), [...hidden, ...moved].sort());
  same(report.removedActors, []);
}

async function verifyData(config, clone, after, pass, report) {
  const data = (project, name) => read(resolve(project, 'Content/Data', name + '.json'));
  const original = name => data(clone.sourceProject, name);
  const current = name => data(config.project, name);
  same(pass.changedData.toSorted(), dataFiles);
  const walking = await original('walking');
  const glass = walking.staticBlockers.find(b => b.objectId === 'DOM_00190');
  near(glass.nativeBoundsCm.min[2], 7, 'Donor O8');
  glass.nativeBoundsCm.min[2] = 46;
  same(await current('walking'), walking, 'Only O8 glass rises above the bench');
  // The next release will stage geometry from this directory. Keep the
  // reference scene and hidden blockers, but carry the raised pane forward.
  for (const [name, hash] of Object.entries(clone.geometry.inputHashes)) {
    const expected = name === 'walking.json' ? report.finalContentHashes['Data/walking.json'] : hash;
    assert.equal(await hashFile(resolve(config.output, 'final-geometry', name)), expected, 'Stale ' + name);
  }

  const fittings = (await original('dom-fittings')).filter(r => !/^MEDIA-1422-1-[123]$/.test(r.id));
  same(await current('dom-fittings'), fittings, 'Only three left cabinet doors may retire');
  same(verifyHomeBindings(after, fittings), { fittings: 141, tilt: 15, moving: 531, switches: 15 });
  same(report.bindings, { verifiedActors: 531, verifiedSwitches: 15, dataSha256: report.finalContentHashes[dataFiles[0]] });

  const views = await original('viewpoints');
  const extra = await read(resolve(import.meta.dirname, 'dom-nook-views.json'));
  assert(extra.length === 4 && extra.every(v => v.walking === false && v.id.startsWith('living-nook')));
  views.views.push(...extra);
  assert.equal(new Set(views.views.map(v => v.id)).size, 82);
  same(await current('viewpoints'), views);
}

function verifyMesh(key, source, spec, row) {
  const [part] = row.components;
  assert(/^[a-zA-Z0-9_]+$/.test(key) && row.tags.includes('NookPart=' + key), 'Missing mesh tag ' + key);
  assert(!row.hidden && part.visible && !part.hiddenInGame && part.renderFlags.render_in_main_pass && !part.navigation);
  same(row.transform, identity);
  same(part.transform, identity);
  assert.equal(part.mesh, `/Game/${folder}/SM_${key}.SM_${key}`);
  assert.equal(spec.mesh, part.mesh);
  same(part.materials, [spec.material]);
  assert.equal(spec.triangles, source.indices.length / 3);
  assert(spec.triangles > 0 && source.verticesCm.length === source.uvs.length &&
    source.verticesCm.length === source.colors.length);
  const bounds = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (const p of source.verticesCm) {
    for (let i = 0; i < 3; i++) {
      bounds[0][i] = Math.min(bounds[0][i], p[i]);
      bounds[1][i] = Math.max(bounds[1][i], p[i]);
    }
  }
  same(spec.bounds, bounds, key + ' reloaded bounds');
  const [min, max] = bounds;
  assert(min[0] >= 698.99 && max[0] <= 1234.11 && min[1] >= -876 && max[1] <= -775 &&
    min[2] >= -.01 && max[2] <= 485.01, 'Outside the window and TV wall: ' + key);
  if (key === 'Bench') {
    assert(source.collision && part.collision.includes('QUERY_ONLY') && part.pawnResponse.includes('ECR_BLOCK'));
    near(min[0], 699, 'K1 side', .01);
    near(max[0], 884, 'TV side', .01);
    near(min[2], 0, 'Finished floor', .01);
  } else {
    assert(!source.collision && part.collision.includes('NO_COLLISION'), 'Unexpected blocker ' + key);
  }
}

function verifyDesign({ meshes, counts }) {
  same(Object.keys(meshes).sort(), ['Apron', 'Backing', 'Bench', 'Joinery', 'Joint', 'LED',
    'Linen', 'Liner', 'Objects', 'Reveal', 'Sill', 'Slats', 'Stone']);
  assert(counts['Oak shelf'] === 7 && counts['Concealed LED'] === 6 && counts['Oak fin'] === 79);
  // The mineral ledge runs from K1 to the bookcase. The textile starts a
  // further 91 cm east. Check the front lip, clear of the loose cushions.
  const stone = meshes.Stone.verticesCm;
  near(Math.min(...stone.map(p => p[0])), 699, 'Stone west edge', .01);
  near(Math.max(...stone.map(p => p[0])), 884, 'Stone east edge', .01);
  near(Math.max(...stone.map(p => p[2])), 39, 'Sill height', .01);
  const linen = meshes.Linen.verticesCm;
  near(Math.min(...linen.map(p => p[0])), 790, 'Mineral return', .01);
  near(Math.max(...linen.filter(p => p[1] > -787).map(p => p[2])), 45, 'Seat height', .05);
  // No battens over O11. The upper ends follow both ceiling slopes.
  for (const [x, , z] of meshes.Slats.verticesCm) {
    assert(x >= 884 && z >= 277.39);
    if (z > 277.41) near(z, 485 - Math.abs(x - 934) * 2100 / 2997, 'Gable pitch', .01);
  }
}

export async function verifyNook(config, clone, changes, report) {
  assert.equal(clone.packageReceiptSha256, nookDonor);
  assert.equal(clone.sourceHashes.Content[map], '8147c01077cac2839af29eb352d37bb7d8993f48a735e9e5d0834e29274de662');
  const file = name => resolve(config.output, name);
  for (const name of ['visual-baseline-witness.json', 'dom2-reloaded-witness.json', 'nook.json'])
    assert.equal(await hashFile(file(name)), report.witnesses[name], 'Changed witness ' + name);
  const model = await read(file('nook.json'));
  assert.equal(model.schemaVersion, 1);
  assert.equal(model.concept, 'citanie-lamely');
  verifyDesign(model);
  same(report.productHashes, model.sources);
  for (const [path, digest] of Object.entries(model.sources))
    assert.equal(await hashFile(resolve(import.meta.dirname, '../..', path)), digest, 'Changed source ' + path);

  const [pass] = report.passes;
  assert.equal(pass.kind, 'nook');
  const before = await read(file('visual-baseline-witness.json'));
  const after = await read(file('dom2-reloaded-witness.json'));
  assert.equal(Object.keys(before).length, 6867);
  verifyDonor(before, after, pass, report);
  await verifyData(config, clone, after, pass, report);

  const allowed = [map, ...dataFiles, 'Data/viewpoints.json', folder + '/M_NookLight.uasset'];
  const added = [];
  same(Object.keys(pass.geometry).sort(), Object.keys(model.meshes).sort());
  for (const [key, spec] of Object.entries(pass.geometry)) {
    verifyMesh(key, model.meshes[key], spec, after[spec.actor]);
    added.push(spec.actor);
    allowed.push(folder + '/SM_' + key + '.uasset');
  }
  const lights = [];
  for (const path of pass.lightActors) {
    const row = after[path];
    assert(row.class === '/Script/Engine.RectLight' && !row.hidden);
    assert(row.components.some(c => c.visible && !c.hiddenInGame && c.light?.intensity > 0));
    lights.push(row.tags.find(tag => tag.startsWith('NookLight=')));
    added.push(path);
  }
  same(lights.sort(), [1, 2, 3, 4, 5, 6, 7].map(i => 'NookLight=' + i));
  same(added.sort(), Object.keys(after).filter(path => !Object.hasOwn(before, path)).sort());
  same(pass.addedActors.toSorted(), added);
  same(report.addedActors.toSorted(), added);
  same(changes.map(r => r.file).sort(), allowed.sort(), 'Unexpected R28 assets');
}
