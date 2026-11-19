import test from 'node:test';
import assert from 'node:assert/strict';
import { nativeLocalCmToWorldMm, nativeWorldMmToLocalCm, nativeFloat32Fragment,
  nativeFloat32Point, nativeFloat32SpacingMm } from '../scripts/unreal/surface-native-quantization.mjs';

test('native local/world conversion preserves UE Y handedness and arbitrary actor transforms', () => {
  const transform = [[24, -56, 78], [0, 0, Math.sin(.37), Math.cos(.37)], [2, .5, 3]];
  const point = [123.75, -47.125, 8.5];
  const restored = nativeWorldMmToLocalCm(nativeLocalCmToWorldMm(point, transform), transform);
  point.forEach((v, i) => assert(Math.abs(v - restored[i]) < 1e-12));
  assert.deepEqual(nativeLocalCmToWorldMm([1, 2, 3]), [10, -20, 30]);
});
test('fragment preview stores centimeters as float32 and preserves native corner order', () => {
  const original = [[12345.6789, -98765.4321, 123.4567], [23345.6789, -12765.4321, 345.6789],
    [-345.6789, 24567.4321, 567.8912]];
  const weights = [[.11, .22, .67], [.31, .13, .56], [.09, .53, .38]];
  const preview = nativeFloat32Fragment(original, weights);
  for (let corner = 0; corner < 3; corner++) for (let axis = 0; axis < 3; axis++) {
    const sign = axis === 1 ? -10 : 10;
    const expected = Math.fround(0 + original[0][axis] / sign * weights[corner][0]
      + original[2][axis] / sign * weights[corner][2]
      + original[1][axis] / sign * weights[corner][1]) * sign;
    assert.equal(preview[corner][axis], expected);
  }
});
test('the float32 error envelope grows with distant local coordinates', () => {
  for (const point of [[12345.6789, -9876.54321, 2234.5678], [15323047.486, -3795279.631, -250]]) {
    const stored = nativeFloat32Point(point);
    assert(Math.hypot(...point.map((v, i) => v - stored[i])) <= nativeFloat32SpacingMm(point));
  }
  assert(nativeFloat32SpacingMm([15323047, 0, 0]) > 1);
  assert(nativeFloat32SpacingMm([12345, 0, 0]) < .002);
});
test('invalid transforms and barycentric extrapolation fail closed', () => {
  assert.throws(() => nativeWorldMmToLocalCm([1, 2, 3], [[0, 0, 0], [0, 0, 0, 1], [0, 1, 1]]));
  assert.throws(() => nativeFloat32Fragment([[0, 0, 0], [1, 0, 0], [0, 1, 0]],
    [[2, -1, 0], [1, 0, 0], [0, 0, 1]]));
});
