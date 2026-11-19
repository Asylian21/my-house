// GPU upload stores Babylon positions in local float32 metres. CPU arrays can
// retain extra precision after clipping, so verify changed self-coverage in
// that storage format before publishing the render buffers.
import { planCoplanarTriangleCleanup } from './surface-face-clipping.mjs';

const IDENTITY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const point = (points, weights) => [0, 1, 2].map(axis => weights.reduce((sum, weight, corner) => sum + weight * points[corner][axis], 0));
const compose = (parent, child) => child.map(weights => [0, 1, 2].map(axis => weights.reduce((sum, weight, corner) => sum + weight * parent[corner][axis], 0)));
const fullUlp = value => value === 0 ? 2 ** -149 : Math.max(2 ** -149, 2 ** (Math.floor(Math.log2(Math.abs(value))) - 23));
const rawNormal = p => {
  const a = p[1].map((v, i) => v - p[0][i]), b = p[2].map((v, i) => v - p[0][i]);
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
};
const area = p => Math.hypot(...rawNormal(p)) / 2;
const worldMm = (p, m) => [0, 1, 2].map(axis => (p[0] * m[axis] + p[1] * m[4 + axis] + p[2] * m[8 + axis] + m[12 + axis]) * 1000);

function insetWeights(localMm, fragments, distanceMm) {
  const doubledArea = 2 * area(localMm);
  if (!doubledArea) return [];
  const limits = localMm.map((_, i) => distanceMm * Math.hypot(...localMm[(i + 1) % 3]
    .map((value, axis) => value - localMm[(i + 2) % 3][axis])) / doubledArea);
  if (limits.reduce((sum, value) => sum + value, 0) >= 1) return [];
  const result = [];
  for (const fragment of fragments) {
    let polygon = fragment;
    for (let axis = 0; axis < 3 && polygon.length >= 3; axis++) {
      const clipped = [];
      for (let i = 0; i < polygon.length; i++) {
        const p = polygon[i], q = polygon[(i + 1) % polygon.length], dp = p[axis] - limits[axis], dq = q[axis] - limits[axis];
        if (dp >= 0) clipped.push(p);
        if ((dp >= 0) !== (dq >= 0)) {
          const t = Math.min(1, Math.max(0, dp / (dp - dq)));
          clipped.push(p.map((value, j) => value + (q[j] - value) * t));
        }
      }
      polygon = clipped;
    }
    for (let i = 1; i < polygon.length - 1; i++) {
      const triangle = [polygon[0], polygon[i], polygon[i + 1]];
      if (area(triangle.map(weights => point(localMm, weights))) > .01) result.push(triangle);
    }
  }
  return result;
}

/** Return null when GPU storage introduces no competing self-coverage.
 * Returned weights preserve the original CPU face's UV/normal/material
 * provenance; explicit positions are the verified local float32 vertices.
 * Different material slots never cut one another. */
export function guardFloat32SelfCoverage(positions, indices, worldMatrix, materialIndices = []) {
  // Whole-face removals retain the already-stored coordinates. Most repaired
  // meshes need no second broad phase when no local position can round again.
  if (positions.every(value => value === Math.fround(value))) return null;
  let triangles = Array.from({ length: indices.length / 3 }, (_, sourceTriangleIndex) => ({ sourceTriangleIndex,
    material: materialIndices[sourceTriangleIndex] ?? 0, barycentric: IDENTITY,
    positions: indices.slice(sourceTriangleIndex * 3, sourceTriangleIndex * 3 + 3)
      .map(index => positions.slice(index * 3, index * 3 + 3).map(Math.fround)) }));
  let changed = false, maximumLocalInsetMm = 0, conservativeAreaMm2 = 0, clippedFragments = 0;
  let discardedInvertedTriangles = 0, discardedInvertedAreaMm2 = 0;
  for (let pass = 0; pass <= 4; pass++) {
    const groups = new Map();
    triangles.forEach((triangle, id) => {
      const list = groups.get(triangle.material) ?? [];
      list.push({ id, owner: 'same-material-static-self', priority: -triangle.sourceTriangleIndex,
        vertices: triangle.positions.map(p => worldMm(p, worldMatrix)) });
      groups.set(triangle.material, list);
    });
    const edits = new Map();
    for (const input of groups.values()) for (const [id, edit] of planCoplanarTriangleCleanup(input,
      { planeToleranceMm: .01, minimumAreaMm2: .01 }).edits) edits.set(id, edit);
    if (!edits.size) return changed ? { triangles, passes: pass, clippedFragments, maximumLocalInsetMm,
      conservativeAreaMm2, discardedInvertedTriangles, discardedInvertedAreaMm2,
      sourceTriangles: indices.length / 3, outputTriangles: triangles.length } : null;
    if (pass === 4) throw new Error('Static source float32 self-coverage did not close within four passes');
    changed = true;
    triangles = triangles.flatMap((triangle, id) => {
      const edit = edits.get(id);
      if (!edit) return [triangle];
      clippedFragments++;
      const localMm = triangle.positions.map(p => p.map(v => v * 1000));
      const distanceMm = 2 * Math.max(...triangle.positions.map(p => Math.hypot(...p.map(fullUlp)) * 1000));
      const inset = insetWeights(localMm, edit.triangles, distanceMm);
      const before = edit.triangles.reduce((sum, weights) => sum + area(weights.map(w => point(localMm, w))), 0);
      const after = inset.reduce((sum, weights) => sum + area(weights.map(w => point(localMm, w))), 0);
      conservativeAreaMm2 += Math.max(0, before - after); maximumLocalInsetMm = Math.max(maximumLocalInsetMm, distanceMm);
      const parentNormal = rawNormal(localMm);
      return inset.flatMap(weights => {
        const positions = weights.map(w => point(triangle.positions, w).map(Math.fround));
        const storedMm = positions.map(p => p.map(value => value * 1000)), storedNormal = rawNormal(storedMm);
        if (storedNormal.reduce((sum, value, axis) => sum + value * parentNormal[axis], 0) <= 0) {
          // A sub-grid needle can fold when stored. The exporter correctly
          // follows its authored normal, making that folded coverage visible
          // again. Discard only needles contained in the measured edge band.
          const longest = Math.max(...storedMm.map((p, i) => Math.hypot(...p.map((value, axis) => value - storedMm[(i + 1) % 3][axis]))));
          const storedArea = area(storedMm), altitude = longest > 0 ? 2 * storedArea / longest : 0;
          if (altitude > distanceMm + 1e-7) throw new Error('Native float32 face reversed outside its numerical edge band');
          discardedInvertedTriangles++; discardedInvertedAreaMm2 += storedArea;
          return [];
        }
        return [{ sourceTriangleIndex: triangle.sourceTriangleIndex, material: triangle.material,
          barycentric: compose(triangle.barycentric, weights), positions }];
      });
    });
  }
  throw new Error('Unreachable float32 self-coverage guard exit');
}
