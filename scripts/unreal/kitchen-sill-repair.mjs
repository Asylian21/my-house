// Source-derived visual repair: retain the original structural/collision scene.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { configuration, hashFile, ROOT } from './visual-upgrade.mjs';
import { nativeBounds } from './kitchen-wall-fit.mjs';

const read = async path => JSON.parse(await readFile(path, 'utf8'));
const near = (a, b) => Math.abs(a - b) < .025;
const sameBounds = (a, b) => ['min', 'max'].every(k => a[k].every((v, i) => near(v, b[k][i])));

export function sillRepairPlan(before, after) {
  for (const key of ['activeDesign', 'layoutId', 'units', 'axes', 'coordinateSystem', 'sceneCenterMm', 'housePlacement'])
    assert.deepEqual(before[key], after[key], 'Protected architectural frame changed: ' + key);
  assert.deepEqual(before.activeDesign, { variant: 'C', heatingLayout: 'B', livingLayout: 'B' });
  assert(before.housePlacement.streetSetbackMm === 3000 && before.housePlacement.eastSetbackMm === 3000);
  assert.equal(before.objects.length, after.objects.length, 'Source object count changed');
  const select = (scene, pattern) => {
    const rows = scene.objects.filter(row => pattern.test(row.name));
    assert.equal(rows.length, 1, 'One semantic source object required: ' + pattern);
    return rows[0];
  };
  const sill = select(before, /EAST-04.*vnútorný parapet$/);
  const counter = select(before, /L-RETURN-EAST · minerálna doska pri okne$/);
  const target = after.objects.find(row => row.id === sill.id);
  const next = new Map(after.objects.map(row => [row.id, row]));
  for (const original of before.objects) {
    const current = next.get(original.id);
    assert(current && current.name === original.name && current.triangles === original.triangles,
      'Source identity/topology changed: ' + original.id);
    if (original.id !== sill.id) assert(sameBounds(original.boundsMm, current.boundsMm), 'Unrelated source geometry changed: ' + original.name);
  }
  assert(near(sill.boundsMm.max[2], counter.boundsMm.max[2]), 'The reported surfaces no longer share a top elevation');
  const overlapMm = Math.min(sill.boundsMm.max[0], counter.boundsMm.max[0]) - Math.max(sill.boundsMm.min[0], counter.boundsMm.min[0]);
  assert(overlapMm > 60 && overlapMm < 80, 'Expected the measured 71 mm coplanar overlap');
  const jointMm = target.boundsMm.min[0] - counter.boundsMm.max[0];
  assert(near(jointMm, 2), 'A 2 mm worktop/sill joint is required');
  for (const key of ['min', 'max']) for (let axis = 0; axis < 3; axis++) {
    if (key === 'min' && axis === 0) continue;
    assert(near(sill.boundsMm[key][axis], target.boundsMm[key][axis]), 'Only the sill front edge may change');
  }
  const beforeCm = nativeBounds(sill.boundsMm), afterCm = nativeBounds(target.boundsMm);
  const scaleX = (afterCm.max[0] - afterCm.min[0]) / (beforeCm.max[0] - beforeCm.min[0]);
  assert(scaleX > 0 && scaleX < 1, 'The sill must be trimmed');
  return { schemaVersion: 1, status: 'kitchen-sill-visual-repair-plan-validated',
    activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000, sourceId: sill.id, sourceName: sill.name,
    countertopId: counter.id, countertopName: counter.name, beforeCm, afterCm,
    scale: [scaleX, 1, 1], translationCm: [afterCm.max[0] - beforeCm.max[0] * scaleX, 0, 0],
    previousCoplanarOverlapMm: overlapMm, jointMm, openingAndCountertopUnchanged: true,
    originalSourceAndCollisionAssetsRetained: true, originalWalkingDataRetained: true,
    scope: 'Replace only the visible EAST-04 interior sill with its source-derived trimmed visual. Original hidden source geometry and collision/walking contract remain intact.' };
}

export async function prepareSillPlan(config = configuration(), sourceExport) {
  assert(sourceExport, 'Specify the freshly exported source scene directory');
  const sourceDirectory = resolve(ROOT, sourceExport);
  const clone = await read(resolve(config.output, 'source-clone.json'));
  const beforePath = resolve(clone.geometry.directory, 'scene.json'), afterPath = resolve(sourceDirectory, 'scene.json');
  const after = await read(afterPath), plan = sillRepairPlan(await read(beforePath), after);
  for (const file of ['lib/babylon-openings.ts', 'lib/babylon-scene.ts'])
    assert(await hashFile(resolve(ROOT, file)) === after.sourceFiles[file], 'Source changed after export: ' + file);
  Object.assign(plan, { baselineScenePath: beforePath, baselineSceneSha256: await hashFile(beforePath),
    visualSourceScenePath: afterPath, visualSourceSceneSha256: await hashFile(afterPath),
    visualSourceFiles: after.sourceFiles });
  await writeFile(resolve(config.output, 'kitchen-sill-repair-plan.json'), JSON.stringify(plan, null, 2) + '\n');
  return plan;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [action, source] = process.argv.slice(2);
  assert.equal(action, 'plan', 'Use plan <source-export-directory>');
  const plan = await prepareSillPlan(configuration(), source);
  console.log(JSON.stringify({ status: plan.status, sourceId: plan.sourceId, jointMm: plan.jointMm,
    previousCoplanarOverlapMm: plan.previousCoplanarOverlapMm }, null, 2));
}
