// Predict MeshDescription's local float32 vertex storage. Plans and native
// readback remain separately audited; this is a preview, not native evidence.
import assert from 'node:assert/strict';

const IDENTITY = [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]];
const rotate = (p, q) => {
  const [x, y, z, w] = q;
  const t = [2 * (y * p[2] - z * p[1]), 2 * (z * p[0] - x * p[2]), 2 * (x * p[1] - y * p[0])];
  return [p[0] + w * t[0] + y * t[2] - z * t[1],
    p[1] + w * t[1] + z * t[0] - x * t[2],
    p[2] + w * t[2] + x * t[1] - y * t[0]];
};
function validTransform(transform) {
  assert(Array.isArray(transform) && transform.length === 3
    && transform.every((v, i) => Array.isArray(v) && v.length === (i === 1 ? 4 : 3) && v.every(Number.isFinite)),
  'Native transform must be [translationCm, quaternionXyzw, scale]');
  assert(transform[2].every(value => value !== 0), 'Native scale must be invertible');
  assert(Math.abs(Math.hypot(...transform[1]) - 1) < 1e-6, 'Native rotation must be normalized');
}
export function nativeLocalCmToWorldMm(point, transform = IDENTITY) {
  validTransform(transform);
  const [translation, quaternion, scale] = transform;
  const rotated = rotate(point.map((v, i) => v * scale[i]), quaternion);
  return rotated.map((v, i) => (v + translation[i]) * (i === 1 ? -10 : 10));
}
export function nativeWorldMmToLocalCm(point, transform = IDENTITY) {
  validTransform(transform);
  const [translation, quaternion, scale] = transform;
  const translated = point.map((v, i) => v / (i === 1 ? -10 : 10) - translation[i]);
  return rotate(translated, [-quaternion[0], -quaternion[1], -quaternion[2], quaternion[3]])
    .map((v, i) => v / scale[i]);
}
export function nativeFloat32Point(point, transform = IDENTITY) {
  return nativeLocalCmToWorldMm(nativeWorldMmToLocalCm(point, transform).map(Math.fround), transform);
}
export function nativeFloat32Fragment(originalTriangleMm, barycentricTriangle, transform = IDENTITY) {
  assert(originalTriangleMm.length === 3 && barycentricTriangle.length === 3, 'Triangle corners required');
  const localObj = originalTriangleMm.map(point => nativeWorldMmToLocalCm(point, transform));
  // Native corners are [OBJ a, OBJ c, OBJ b]. Preserve the importer's sum order
  // as well as its units: floating point addition is not associative.
  const localNative = [localObj[0], localObj[2], localObj[1]];
  return barycentricTriangle.map(weights => {
    assert(weights.length === 3 && weights.every(Number.isFinite)
      && weights.every(value => value >= -1e-10 && value <= 1 + 1e-10)
      && Math.abs(weights.reduce((sum, v) => sum + v, 0) - 1) < 1e-10, 'Invalid barycentric corner');
    const nativeWeights = [weights[0], weights[2], weights[1]];
    const stored = [0, 1, 2].map(axis => Math.fround(localNative.reduce(
      (sum, point, index) => sum + point[axis] * nativeWeights[index], 0)));
    return nativeLocalCmToWorldMm(stored, transform);
  });
}
export function nativeFloat32SpacingMm(point, transform = IDENTITY) {
  const local = nativeWorldMmToLocalCm(point, transform);
  // A full ULP, including the spacing above powers of two; safely exceeds a
  // nearest-rounding half-ULP. Rotation's Euclidean norm preserves this bound.
  const localSteps = local.map(value => value === 0 ? 2 ** -149
    : Math.max(2 ** -149, 2 ** (Math.floor(Math.log2(Math.abs(value))) - 23)));
  return Math.hypot(...localSteps.map((v, i) => v * Math.abs(transform[2][i]) * 10));
}
