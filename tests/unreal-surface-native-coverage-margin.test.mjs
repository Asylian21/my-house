import test from 'node:test';
import assert from 'node:assert/strict';
import { expandedNativeCoverageMasks } from '../scripts/unreal/surface-native-coverage-margin.mjs';
import { subtractTriangleCoverage } from '../lib/surface-face-clipping.mjs';
const sub = (a, b) => a.map((value, i) => value - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
test('margin covers the exterior edge band and remains in the original plane', () => {
  const source = [[0, 0, 4], [10, 0, 4], [0, 10, 4]];
  const result = expandedNativeCoverageMasks(source, .1);
  const band = [[2, -.09, 4], [3, -.09, 4], [2, -.01, 4]];
  assert(subtractTriangleCoverage(band, result.triangles).remainingAreaMm2 < 1e-8);
  assert(result.triangles.flat().every(point => point[2] === 4));
  assert(result.maximumExpansionMm <= Math.SQRT2 * .1 + 1e-14);
});
test('needle and distant rotated triangles have a bounded margin without miter spikes', () => {
  for (const source of [
    [[0, 0, 0], [1e6, 0, 0], [1e6, 1e-4, 0]],
    [[1.5e7, -3e6, 10], [1.5e7 + 300, -3e6 + 100, 210], [1.5e7 + 100, -3e6 + 500, -90]],
  ]) {
    const d = .0028, result = expandedNativeCoverageMasks(source, d);
    assert.equal(result.triangles.length, 13);
    assert(result.maximumExpansionMm <= Math.SQRT2 * d + 1e-8);
    const normal = cross(sub(source[1], source[0]), sub(source[2], source[0]));
    const length = Math.hypot(...normal);
    for (const point of result.triangles.flat()) {
      const distance = Math.abs(sub(point, source[0]).reduce((sum, value, i) => sum + value * normal[i], 0)) / length;
      assert(distance < 1e-8);
      // Every added vertex is anchored at an original corner. This stronger
      // bound also bounds its distance to the entire original triangle.
      assert(Math.min(...source.map(anchor => Math.hypot(...sub(point, anchor)))) <= result.maximumExpansionMm + 1e-12);
    }
  }
});
test('zero margin leaves exact coverage unchanged and invalid masks are rejected', () => {
  const triangle = [[0, 0, 0], [2, 0, 0], [0, 2, 0]];
  assert.deepEqual(expandedNativeCoverageMasks(triangle, 0), { triangles: [triangle], maximumExpansionMm: 0 });
  assert.throws(() => expandedNativeCoverageMasks(triangle, -1));
  assert.throws(() => expandedNativeCoverageMasks([[0, 0, 0], [0, 0, 0], [0, 0, 0]], 1));
});
