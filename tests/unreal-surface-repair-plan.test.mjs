import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { composeBarycentricFragments, focusedNativeSurfaceChanges, nativeSurfaceEligibility, planNativeSurfaceClipping } from '../scripts/unreal/surface-repair-plan.mjs';
import { auditTriangles } from '../scripts/unreal/surface-overlap-audit.mjs';

const row = (id, name = id, extra = {}) => ({ id, name, enabled: true,
  boundsMm: { min: [0, 0, 0], max: [10, 10, 1] }, materialNames: ['opaque'],
  native: { mobility: 'STATIC', dynamic: false, materials: [{ blend: 'BLEND_OPAQUE' }], ...extra } });
const points = [[0, 0, 0], [10, 0, 0], [0, 10, 0]];
const triangle = objectId => ({ objectId, points });

test('retains one visible finish across three competing layers', () => {
  const scene = { objects: [row('wall'), row('fascia', 'fascia'), row('light', 'LED')] };
  const result = planNativeSurfaceClipping(scene, scene.objects.map(r => triangle(r.id)));
  assert.equal(result.after.findingCount, 0);
  assert.deepEqual(result.objects.map(r => r.id).sort(), ['fascia', 'wall']);
  assert(result.objects.every(r => r.edits[0].barycentricTriangles.length === 0));
});

test('moving and masked surfaces never punch a hole in static geometry', () => {
  const scene = { objects: [row('wall'), row('door', 'LED door', { dynamic: true }),
    row('card', 'LED card', { materials: [{ blend: 'BLEND_MASKED' }] })] };
  const result = planNativeSurfaceClipping(scene, scene.objects.map(r => triangle(r.id)));
  assert.equal(result.objects.length, 0);
  assert.deepEqual(result.exclusions.map(r => r.reason), ['moving', 'transparent-masked-or-unresolved-material']);
  assert.equal(nativeSurfaceEligibility({ ...row('water'), materialNames: ['water'] }), 'animated-or-displaced-material');
});

test('removes duplicate faces within a mesh and keeps opposing contacts', () => {
  const scene = { objects: [row('solid')] };
  const result = planNativeSurfaceClipping(scene, [triangle('solid'), triangle('solid'),
    { objectId: 'solid', points: [...points].reverse() }]);
  assert.equal(result.objects[0].edits.length, 1);
  assert.equal(result.objects[0].edits[0].triangleIndex, 1);
});

test('partial coverage keeps the uncovered surface in its original triangle', () => {
  const scene = { objects: [row('wall'), row('detail', 'LED')] };
  const result = planNativeSurfaceClipping(scene, [triangle('wall'),
    { objectId: 'detail', points: [[0, 0, 0], [5, 0, 0], [0, 5, 0]] }]);
  assert.equal(result.objects.length, 1);
  const edit = result.objects[0].edits[0];
  assert.equal(edit.removedAreaMm2, 12.5);
  assert(edit.barycentricTriangles.length > 0);
  for (const t of edit.barycentricTriangles) for (const weights of t)
    assert(Math.abs(weights.reduce((a, b) => a + b) - 1) < 1e-9);
});

test('a mirror owns its visible face over indirect lighting behind it', () => {
  const scene = { objects: [row('mirror', 'BATH-1.11 · zrkadlo'),
    row('backlight', 'BATH-1.11 · nepriame LED za zrkadlom')] };
  const result = planNativeSurfaceClipping(scene, scene.objects.map(r => triangle(r.id)));
  assert.deepEqual(result.objects.map(r => r.id), ['backlight']);
});

test('the garden fixed track moves toward source positive Y and native negative Y', () => {
  const ids = ['DOM_00303', 'DOM_00304', 'DOM_00305', 'DOM_00306', 'DOM_00307',
    'DOM_00430', 'DOM_00431', 'DOM_00432', 'DOM_00433', 'DOM_00434', 'DOM_00200', 'DOM_00916'];
  const objects = ids.map(id => ({ ...row(id, id, { sourceId: id,
    transform: [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]] }),
    boundsMm: { min: [0, 237, 0], max: [1860, 307, 2100] } }));
  const garden = focusedNativeSurfaceChanges({ objects }).get('DOM_00303');
  assert.equal(237 + garden.translationMm[1], 247);
  assert.equal(-23.7 + garden.visualGeometryTransform.translationCm[1], -24.7);
});

test('repeated fragment cuts compose attributes in the original face corner order', () => {
  const parent = [[.5, .5, 0], [0, .5, .5], [.5, 0, .5]];
  const fragment = [[[1, 0, 0], [.25, .75, 0], [.5, .25, .25]]];
  const result = composeBarycentricFragments(parent, fragment);
  assert.deepEqual(result, [[[.5, .5, 0], [.125, .5, .375], [.375, .375, .25]]]);
  assert.throws(() => composeBarycentricFragments(parent, [[[4, -3, 0], [1, 0, 0], [0, 1, 0]]]),
    /left its original triangle/);
});

test('a shorter fragment receives the same strict plane audit when a previous distant corner no longer exists', () => {
  const scene = { objects: [row('wall'), row('fascia', 'fascia'), row('light', 'LED')] };
  const source = [
    { objectId: 'wall', points: [[0, 0, 0], [5000, 0, .04], [0, 5000, 0]] },
    { objectId: 'fascia', points: [[0, 0, 0], [100, 0, 0], [0, 100, 0]] },
    { objectId: 'light', points: [[100, 0, .0008], [5000, 0, .04], [100, 4900, .0008]] },
  ];
  const result = planNativeSurfaceClipping(scene, source);
  assert.equal(result.settings.planeToleranceMm, .01);
  assert.equal(result.statistics.refinementPasses, 1);
  assert.equal(result.refinementHistory[0].beforePairs, 1);
  assert.equal(result.after.findingCount, 0);
  assert.equal(result.after.statistics.inputTriangles, 5);
  assert.deepEqual(result.objects.find(object => object.id === 'wall').edits[0].originalTriangleMm, source[0].points);
});

test('the exact five native residual objects close in one pass with original face provenance intact', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/native-localized-near-plane-closure.json', import.meta.url)));
  const result = planNativeSurfaceClipping({ objects: fixture.objects }, fixture.triangles);
  assert.equal(result.before.findingCount, 5);
  assert.equal(result.refinementHistory[0].beforePairs, fixture.originalResidualObjectPairs);
  assert.equal(result.statistics.refinementPasses, 1);
  assert.equal(result.after.findingCount, 0);
  const byObject = new Map(fixture.objects.map(object => [object.id, fixture.triangles.filter(triangle => triangle.objectId === object.id)]));
  const edits = new Map();
  for (const object of result.objects) for (const edit of object.edits) {
    assert.deepEqual(edit.originalTriangleMm, byObject.get(object.id)[edit.triangleIndex].points);
    edits.set(`${object.id}:${edit.triangleIndex}`, edit.barycentricTriangles);
    for (const triangle of edit.barycentricTriangles) for (const weights of triangle) {
      assert(weights.every(weight => Number.isFinite(weight) && weight >= -1e-10 && weight <= 1 + 1e-10));
      assert(Math.abs(weights.reduce((sum, weight) => sum + weight, 0) - 1) < 1e-10);
    }
  }
  const localCounters = new Map();
  const reconstructed = fixture.triangles.flatMap(triangle => {
    const index = localCounters.get(triangle.objectId) ?? 0; localCounters.set(triangle.objectId, index + 1);
    const replacement = edits.get(`${triangle.objectId}:${index}`);
    return replacement ? replacement.map(weights => ({ objectId: triangle.objectId,
      points: weights.map(corner => [0, 1, 2].map(axis => corner.reduce((sum, value, i) => sum + value * triangle.points[i][axis], 0))) })) : [triangle];
  });
  assert.equal(auditTriangles(reconstructed, fixture.objects, result.settings).findings.length, 0);
  assert.equal(result.after.statistics.inputTriangles, reconstructed.length);
});
