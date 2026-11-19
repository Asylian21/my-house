import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { guardFloat32SelfCoverage } from '../lib/surface-float32-self-guard.mjs';
import { auditTriangles } from '../scripts/unreal/surface-overlap-audit.mjs';

const matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const audit = positions => auditTriangles(positions.map(points => ({ objectId: 'road',
  points: (() => {
    const result = points.map(p => [p[0] * 1000, -p[2] * 1000, p[1] * 1000]);
    // The exporter follows the road's authored upward normal. Include folded
    // float32 needles in this regression rather than hiding their overlaps
    // behind their accidentally reversed stored winding.
    const [a, b, c] = result;
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) [result[1], result[2]] = [result[2], result[1]];
    return result;
  })() })), [{ id: 'road', enabled: true }],
{ planeToleranceMm: .01, minimumAreaMm2: 1, normalTolerance: 1e-5, includeSelfOverlaps: true });

test('the exact real GPU road fixture closes its three stored-float32 contacts', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/source-road-gpu-float32.json', import.meta.url)));
  const original = JSON.stringify(fixture);
  assert.deepEqual(fixture.positions.map(Math.fround), fixture.gpuPositions);
  const before = Array.from({ length: fixture.indices.length / 3 }, (_, i) => fixture.indices.slice(i * 3, i * 3 + 3)
    .map(index => fixture.gpuPositions.slice(index * 3, index * 3 + 3)));
  assert.equal(audit(before).statistics.triangleOverlaps, 3);
  const result = guardFloat32SelfCoverage(fixture.positions, fixture.indices, fixture.worldMatrix);
  assert(result);
  assert.equal(audit(result.triangles.map(t => t.positions)).findings.length, 0);
  assert(result.maximumLocalInsetMm > 0 && result.maximumLocalInsetMm < .009);
  assert(result.conservativeAreaMm2 < 2500);
  assert(result.triangles.every(triangle => triangle.positions.every(p => p[1] === fixture.gpuPositions[1])));
  assert.equal(JSON.stringify(fixture), original);
});

test('every stored output retains valid original-face attribute coordinates and one exact float32 position format', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/source-road-gpu-float32.json', import.meta.url)));
  const result = guardFloat32SelfCoverage(fixture.positions, fixture.indices, fixture.worldMatrix);
  for (const triangle of result.triangles) {
    assert(triangle.sourceTriangleIndex >= 0 && triangle.sourceTriangleIndex < 86);
    for (const weights of triangle.barycentric) {
      assert(weights.every(weight => weight >= -1e-10 && weight <= 1 + 1e-10));
      assert(Math.abs(weights.reduce((sum, weight) => sum + weight, 0) - 1) < 1e-10);
    }
    assert(triangle.positions.every(p => p.every(value => value === Math.fround(value))));
  }
});

test('different material layers and opposite faces cannot cut one another', () => {
  const p = [0, 0, 0, 10.000000001, 0, 0, 0, 0, 10.000000001];
  assert.equal(guardFloat32SelfCoverage(p, [0, 1, 2, 0, 1, 2], matrix, [0, 1]), null);
  assert.equal(guardFloat32SelfCoverage(p, [0, 1, 2, 0, 2, 1], matrix), null);
});

test('already stored coordinates use the unchanged fast path', () => {
  const p = Array.from(new Float32Array([0, 0, 0, 10.25, 0, 0, 0, 0, 10.25]));
  assert.equal(guardFloat32SelfCoverage(p, [0, 1, 2], matrix), null);
});
