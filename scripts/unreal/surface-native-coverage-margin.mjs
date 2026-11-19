// Bounded in-plane coverage margin for native float32 cut boundaries. The
// original triangle, edge strips and corner squares form a union of masks;
// no needle-triangle miter can extend arbitrarily far from its source.
import assert from 'node:assert/strict';
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const length = Math.hypot(...v); assert(length > 0 && Number.isFinite(length), 'Degenerate coverage mask'); return v.map(n => n / length); };
export function expandedNativeCoverageMasks(triangleMm, distanceMm) {
  assert(Array.isArray(triangleMm) && triangleMm.length === 3 && triangleMm.every(
    point => Array.isArray(point) && point.length === 3 && point.every(Number.isFinite)), 'Finite triangle corners required');
  assert(Number.isFinite(distanceMm) && distanceMm >= 0, 'Nonnegative finite margin required');
  if (distanceMm === 0) return { triangles: [triangleMm], maximumExpansionMm: 0 };
  const edges = triangleMm.map((point, i) => sub(triangleMm[(i + 1) % 3], point));
  const n = unit(cross(edges[0], sub(triangleMm[2], triangleMm[0])));
  const longest = edges.reduce((a, b) => Math.hypot(...a) >= Math.hypot(...b) ? a : b);
  const u = unit(longest), v = unit(cross(n, u));
  const triangles = [triangleMm]; let maximumExpansionMm = 0;
  const displaced = (anchor, delta) => {
    const point = anchor.map((value, i) => value + delta[i]);
    maximumExpansionMm = Math.max(maximumExpansionMm, Math.hypot(...sub(point, anchor)));
    return point;
  };
  triangleMm.forEach((a, i) => {
    const b = triangleMm[(i + 1) % 3], outward = unit(cross(edges[i], n)).map(value => value * distanceMm);
    const aa = displaced(a, outward), bb = displaced(b, outward);
    triangles.push([a, aa, b], [b, aa, bb]);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) =>
      displaced(a, u.map((value, axis) => distanceMm * (x * value + y * v[axis]))));
    triangles.push([corners[0], corners[1], corners[2]], [corners[0], corners[2], corners[3]]);
  });
  return { triangles, maximumExpansionMm };
}
