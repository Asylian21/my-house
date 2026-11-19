import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { planCoplanarTriangleCleanup, subtractTriangleCoverage, surfaceOwnershipPriority } from '../lib/surface-face-clipping.mjs';
import { auditTriangles } from '../scripts/unreal/surface-overlap-audit.mjs';

const subject = [[0, 0, 0], [1000, 0, 0], [0, 1000, 0]];
const reconstruct = bary => bary.map(weights => weights.map((_, axis) => weights.reduce((sum, value, i) => sum + value * subject[i][axis], 0)));

test('the visible mirror owns its indirect light backing and trim owns its substrate', () => {
  assert.ok(surfaceOwnershipPriority('veľké bezrámové zrkadlo') > surfaceOwnershipPriority('nepriame LED za zrkadlom'));
  assert.ok(surfaceOwnershipPriority('LED zvislá línia') > surfaceOwnershipPriority('dubové čelo'));
  assert.ok(surfaceOwnershipPriority('TOP-CAP') > surfaceOwnershipPriority('BODY'));
});

test('subtracts full, partial and disjoint coverage without moving its surface', () => {
  const full = subtractTriangleCoverage(subject, [subject]);
  assert.equal(full.triangles.length, 0); assert.equal(full.removedAreaMm2, 500000);
  const partial = subtractTriangleCoverage(subject, [[[0, 0, 0], [500, 0, 0], [0, 500, 0]]]);
  assert.equal(partial.remainingAreaMm2, 375000); assert.equal(partial.removedAreaMm2, 125000);
  for (const triangle of partial.triangles) for (const vertex of reconstruct(triangle)) assert.equal(vertex[2], 0);
  const disjoint = subtractTriangleCoverage(subject, [[[2000, 0, 0], [3000, 0, 0], [2000, 1000, 0]]]);
  assert.equal(disjoint.remainingAreaMm2, 500000);
  assert.equal(disjoint.triangles.length, 1);
});

test('nearly coincident clip boundaries never extrapolate outside the original triangle', () => {
  for (const displacement of [5e-12, 1e-11, 1e-10, -1e-11]) {
    const result = subtractTriangleCoverage(subject, [[[0, displacement, 0], [1000, displacement * 2, 0], [0, 1000, 0]]]);
    assert.ok(result.remainingAreaMm2 <= result.originalAreaMm2 + .01);
    for (const fragment of result.triangles) for (const weights of fragment) assert.ok(weights.every(value => value >= -1e-12 && value <= 1 + 1e-12));
  }
});

test('actual long road and curb boundaries retain five road triangles without new self-overlap', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/source-road-coplanar-coverage.json', import.meta.url)));
  const plan = planCoplanarTriangleCleanup(fixture.triangles.map((triangle, id) => ({
    id, owner: triangle.objectId, vertices: triangle.points,
    priority: surfaceOwnershipPriority(fixture.objects.find(object => object.id === triangle.objectId).name),
  })));
  const after = fixture.triangles.flatMap((triangle, id) => {
    const replacement = plan.edits.get(id);
    return replacement ? replacement.triangles.map(barycentric => ({ objectId: triangle.objectId,
      points: barycentric.map(weights => [0, 1, 2].map(axis => weights.reduce((sum, weight, index) => sum + weight * triangle.points[index][axis], 0))) })) : [triangle];
  });
  assert.equal(after.filter(triangle => triangle.objectId === 'DOM_00005').length, 5);
  assert.equal(auditTriangles(after, fixture.objects, { includeSelfOverlaps: true, planeToleranceMm: .01 }).findings.length, 0);
});

test('many near-parallel masks preserve finite barycentric fragments and a disjoint partition', () => {
  let state = 1618033;
  const random = () => ((state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 2 ** 32);
  for (let sample = 0; sample < 100; sample++) {
    const covers = Array.from({ length: 12 }, () => {
      const x = random() * 1400 - 200, y = random() * 1400 - 200, width = random() * 300 + 20;
      return [[x, y, 0], [x + width, y + (random() - .5) * 1e-10, 0], [x, y + width, 0]];
    });
    const result = subtractTriangleCoverage(subject, covers);
    assert.ok(result.remainingAreaMm2 >= 0 && result.remainingAreaMm2 <= result.originalAreaMm2 + .01);
    for (const triangle of result.triangles) for (const weights of triangle) {
      assert.ok(weights.every(value => Number.isFinite(value) && value >= -1e-10 && value <= 1 + 1e-10));
    }
    const after = result.triangles.map(weights => ({ objectId: 'subject', points: reconstruct(weights) }));
    assert.equal(auditTriangles(after, [{ id: 'subject', enabled: true }], { includeSelfOverlaps: true,
      minimumAreaMm2: .1, planeToleranceMm: .01 }).findings.length, 0);
  }
});

test('convex subtraction keeps barycentric weights valid with reversed clip winding and multiple masks', () => {
  const covers = [[[0, 0, 0], [0, 500, 0], [500, 0, 0]], [[500, 0, 0], [1000, 0, 0], [500, 500, 0]]];
  const result = subtractTriangleCoverage(subject, covers);
  assert.equal(result.remainingAreaMm2, 250000);
  for (const triangle of result.triangles) for (const weights of triangle) {
    assert.ok(Math.abs(weights.reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
    assert.ok(weights.every(value => value >= -1e-12 && value <= 1 + 1e-12));
  }
});

test('broad phase excludes opposite faces, edge contacts and nearby separate planes', () => {
  const input = [
    { id: 0, owner: 'base', priority: 0, vertices: subject },
    { id: 1, owner: 'back', priority: 2, vertices: [...subject].reverse() },
    { id: 2, owner: 'near', priority: 2, vertices: subject.map(p => [p[0], p[1], .02]) },
    { id: 3, owner: 'edge', priority: 2, vertices: [[1000, 0, 0], [1000, 1000, 0], [0, 1000, 0]] },
  ];
  assert.equal(planCoplanarTriangleCleanup(input).edits.size, 0);
});

test('ownership is deterministic for overlapping same-object faces and outside plane bucket boundaries', () => {
  const input = [
    { id: 0, owner: 'single-mesh', priority: 0, vertices: subject.map(p => [p[0], p[1], -.000001]) },
    { id: 1, owner: 'single-mesh', priority: 0, vertices: subject },
  ];
  const plan = planCoplanarTriangleCleanup(input);
  assert.equal(plan.edits.size, 1); assert.deepEqual(plan.edits.get(0).triangles, []);
});
