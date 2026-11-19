import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { exportPoint } from '../archviz/geometry.mjs';
import { parseObjTriangles } from './surface-overlap-audit.mjs';

const hash = value => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
// Match the OBJ serializer's one rounding step; coarser double rounding can
// straddle a half-unit even when the original floating-point value is equal.
const canonicalTriangle = points => points.map(point => point.map(value => Number(value.toFixed(6))).join(',')).sort().join('|');
const triangleHash = triangles => hash(triangles.map(canonicalTriangle).sort().join('\n'));
const byObject = triangles => {
  const map = new Map();
  for (const triangle of triangles) { const list = map.get(triangle.objectId) ?? []; list.push(triangle.points); map.set(triangle.objectId, list); }
  return map;
};
const hiddenTriangles = collider => collider.transforms.flatMap(transform => {
  const points = Array.from({ length: collider.positions.length / 3 }, (_, index) => exportPoint(collider.positions.slice(index * 3, index * 3 + 3), transform));
  return Array.from({ length: collider.indices.length / 3 }, (_, index) => collider.indices.slice(index * 3, index * 3 + 3).map(vertex => points[vertex]));
});
const load = async directory => {
  const sceneBytes = await readFile(resolve(directory, 'scene.json'));
  const objBytes = await readFile(resolve(directory, 'dom-mm.obj'));
  const hiddenBytes = await readFile(resolve(directory, 'hidden-collision-source.json'));
  return { scene: JSON.parse(sceneBytes), hidden: JSON.parse(hiddenBytes), triangles: byObject(parseObjTriangles(objBytes.toString())),
    hashes: { scene: hash(sceneBytes.toString()), obj: hash(objBytes.toString()), hidden: hash(hiddenBytes.toString()) } };
};

const [baselinePath, afterPath, receiptPath] = process.argv.slice(2);
assert(baselinePath && afterPath && receiptPath, 'Expected baseline directory, cleaned source directory and receipt path');
await rm(resolve(receiptPath), { force: true });
const [baseline, after] = await Promise.all([load(resolve(baselinePath)), load(resolve(afterPath))]);
assert.deepEqual(after.scene.activeDesign, baseline.scene.activeDesign);
assert.deepEqual(after.scene.housePlacement, baseline.scene.housePlacement);
assert.deepEqual(after.scene.doorMotion, baseline.scene.doorMotion, 'Animated mechanisms changed during static face cleanup');
assert.deepEqual(after.scene.objects.map(row => row.name), baseline.scene.objects.map(row => row.name), 'Source object inventory or stable IDs changed');
const replacements = new Map(after.hidden.colliders.filter(row => row.metadata?.surfaceCleanupCollider)
  .map(row => [row.metadata.surfaceCleanupSourceName, row]));
const collisionChecks = baseline.scene.objects.filter(row => row.enabled && row.metadata?.babylonCheckCollisions).map(row => {
  const current = after.scene.objects.find(candidate => candidate.name === row.name);
  const replacement = replacements.get(row.name);
  const actual = replacement ? hiddenTriangles(replacement) : after.triangles.get(current.id);
  assert(replacement || current.metadata?.babylonCheckCollisions, `Lost collision: ${row.name}`);
  const beforeHash = triangleHash(baseline.triangles.get(row.id));
  const afterHash = triangleHash(actual);
  assert.equal(afterHash, beforeHash, `Collision triangles changed: ${row.name}`);
  return { name: row.name, originalId: row.id, replacementHidden: !!replacement, triangles: actual.length, geometrySha256: beforeHash };
});
const existingHiddenChecks = baseline.hidden.colliders.map(collider => {
  const current = after.hidden.colliders.find(row => row.name === collider.name);
  assert(current, `Missing existing hidden collision: ${collider.name}`);
  const beforeHash = triangleHash(hiddenTriangles(collider));
  assert.equal(triangleHash(hiddenTriangles(current)), beforeHash, `Existing hidden collision changed: ${collider.name}`);
  return { name: collider.name, triangles: collider.indices.length / 3, geometrySha256: beforeHash };
});
const movingGeometryChecks = baseline.scene.objects.filter(row => row.metadata?.doorId || row.metadata?.doorMotion
  || row.metadata?.dynamicCameraOccluder).map(row => {
  const current = after.scene.objects.find(candidate => candidate.id === row.id);
  assert.equal(current.name, row.name);
  const beforeHash = triangleHash(baseline.triangles.get(row.id));
  assert.equal(triangleHash(after.triangles.get(row.id)), beforeHash, `Moving geometry changed: ${row.name}`);
  return { id: row.id, name: row.name, geometrySha256: beforeHash };
});
const close = (a, b, label) => assert(Math.abs(a - b) < .002, `${label}: expected ${b}, got ${a}`);
const focusedGeometryChecks = baseline.scene.objects.filter(row => /pevné krídlo/.test(row.name)).map(row => {
  const current = after.scene.objects.find(candidate => candidate.id === row.id);
  const delta = row.name.includes('2 250') ? [-10, 0, 0] : [0, 10, 0];
  for (const key of ['min', 'max']) for (let axis = 0; axis < 3; axis++)
    close(current.boundsMm[key][axis], row.boundsMm[key][axis] + delta[axis], `${row.name}/${key}/${axis}`);
  return { id: row.id, name: row.name, translationMm: delta, beforeBoundsMm: row.boundsMm, afterBoundsMm: current.boundsMm };
});
for (const [id, insetMm] of [['DOM_00200', [2, 0, 2]], ['DOM_00916', [0, 0, 15]]]) {
  const before = baseline.scene.objects.find(row => row.id === id), current = after.scene.objects.find(row => row.id === id);
  for (let axis = 0; axis < 3; axis++) {
    close(current.boundsMm.min[axis], before.boundsMm.min[axis] + insetMm[axis], `${id}/min/${axis}`);
    close(current.boundsMm.max[axis], before.boundsMm.max[axis] - (id === 'DOM_00916' ? 0 : insetMm[axis]), `${id}/max/${axis}`);
  }
  focusedGeometryChecks.push({ id, name: before.name, insetLowerEdgeMm: insetMm, beforeBoundsMm: before.boundsMm, afterBoundsMm: current.boundsMm });
}
const receipt = { schemaVersion: 1, status: 'source-surface-cleanup-collision-and-design-verified', generatedAt: new Date().toISOString(),
  baseline: { directory: resolve(baselinePath), ...baseline.hashes }, after: { directory: resolve(afterPath), ...after.hashes },
  activeDesign: after.scene.activeDesign, housePlacementPreserved: true, stableSourceObjectInventoryPreserved: true,
  animatedDoorContractsPreserved: true, collisionGeometryPreserved: true,
  visibleCollisionObjectsChecked: collisionChecks.length, existingHiddenCollisionObjectsChecked: existingHiddenChecks.length,
  preservedCollisionReplacements: replacements.size, cleanup: after.scene.surfaceCleanup,
  movingGeometryObjectsChecked: movingGeometryChecks.length, focusedGeometryChecks, movingGeometryChecks,
  collisionChecks, existingHiddenChecks };
await writeFile(resolve(receiptPath), JSON.stringify(receipt, null, 2) + '\n');
console.log(JSON.stringify({ status: receipt.status, visibleCollisionObjectsChecked: collisionChecks.length,
  existingHiddenCollisionObjectsChecked: existingHiddenChecks.length, preservedCollisionReplacements: replacements.size,
  movingGeometryObjectsChecked: movingGeometryChecks.length, focusedGeometryObjectsChecked: focusedGeometryChecks.length,
  sourceObjectCount: after.scene.objects.length, cleanupMs: after.scene.surfaceCleanup.elapsedMs }, null, 2));
