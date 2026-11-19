// Read-only comparison of the actual per-corner attributes on coincident
// opposite native faces. World-normal-driven material graphs require review.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { auditTriangles, clipTriangle } from './surface-overlap-audit.mjs';

const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = a => { const length = Math.hypot(...a); return a.map(v => v / length); };
const interpolate = (values, weights) => values[0].map((_, axis) => weights.reduce((sum, w, i) => sum + w * values[i][axis], 0));
function barycentric(points, point) {
  const a = sub(points[1], points[0]), b = sub(points[2], points[0]), p = sub(point, points[0]);
  const aa = dot(a, a), bb = dot(b, b), ab = dot(a, b), ap = dot(a, p), bp = dot(b, p);
  const denominator = aa * bb - ab * ab;
  const v = (bb * ap - ab * bp) / denominator, w = (aa * bp - ab * ap) / denominator;
  return [1 - v - w, v, w];
}
function overlapSamples(a, b) {
  const normal = normalize(cross(sub(a[1], a[0]), sub(a[2], a[0])));
  const dropped = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
  const axes = [0, 1, 2].filter(axis => axis !== dropped), d = dot(normal, a[0]);
  const polygon = clipTriangle(a.map(p => axes.map(i => p[i])), b.map(p => axes.map(i => p[i])));
  const points = polygon.map(p => { const result = [0, 0, 0]; axes.forEach((axis, i) => result[axis] = p[i]);
    result[dropped] = (d - axes.reduce((sum, axis) => sum + normal[axis] * result[axis], 0)) / normal[dropped]; return result; });
  return [...points, [0, 1, 2].map(axis => points.reduce((sum, point) => sum + point[axis], 0) / points.length)];
}

export function compareOppositeAttributes(a, b, materialA, materialB) {
  const samples = overlapSamples(a.pointsMm, b.pointsMm);
  let maxUvDifference = 0, maxEffectiveNormalDifference = 0, maxEffectiveTangentDifference = 0, maxEffectiveBitangentDifference = 0;
  const hasTangents = a.validAuthoredTangents && b.validAuthoredTangents
    && [a, b].every(triangle => [triangle.tangents, triangle.bitangents]
      .every(vectors => vectors?.length === 3 && vectors.every(vector => vector?.length === 3 && vector.every(Number.isFinite))));
  for (const point of samples) {
    const wa = barycentric(a.pointsMm, point), wb = barycentric(b.pointsMm, point);
    for (let channel = 0; channel < Math.min(a.uvs.length, b.uvs.length); channel++) {
      const ua = interpolate(a.uvs[channel], wa), ub = interpolate(b.uvs[channel], wb);
      maxUvDifference = Math.max(maxUvDifference, ...ua.map((v, i) => Math.abs(v - ub[i])));
    }
    // A fixed view sees opposite raster-facing signs. UE multiplies its whole
    // world normal by TwoSidedSign after tangent-to-world transformation.
    const na = normalize(interpolate(a.normals, wa)), nb = normalize(interpolate(b.normals, wb));
    maxEffectiveNormalDifference = Math.max(maxEffectiveNormalDifference, Math.hypot(...na.map((v, i) => v + nb[i])));
    if (hasTangents) for (const [key, setter] of [['tangents', value => maxEffectiveTangentDifference = Math.max(maxEffectiveTangentDifference, value)],
      ['bitangents', value => maxEffectiveBitangentDifference = Math.max(maxEffectiveBitangentDifference, value)]]) {
      const ta = normalize(interpolate(a[key], wa)), tb = normalize(interpolate(b[key], wb));
      setter(Math.hypot(...ta.map((v, i) => v + tb[i])));
    }
  }
  const sameMaterial = materialA?.asset === materialB?.asset;
  const matchingUv = a.uvs.length === b.uvs.length && maxUvDifference < 1e-4;
  const matchingEffectiveNormals = maxEffectiveNormalDifference < 1e-4;
  const matchingEffectiveTangentFrame = hasTangents && matchingEffectiveNormals
    && maxEffectiveTangentDifference < 1e-4 && maxEffectiveBitangentDifference < 1e-4;
  const normalRootConnected = materialA?.normalRootConnected || materialA?.normalAttributeConnected;
  const unknownNormalAttributes = materialA?.materialAttributesConnected
    && typeof materialA.normalAttributeConnected !== 'boolean';
  const status = !sameMaterial ? 'different-material-opposite-contact'
    : !materialA?.twoSided || !materialB?.twoSided ? 'one-or-both-materials-cull-backfaces'
      : unknownNormalAttributes ? 'material-attribute-normal-connection-needs-review'
        : !materialA?.tangentSpaceNormal && normalRootConnected ? 'world-normal-material-graph-needs-review'
        : matchingUv && matchingEffectiveNormals && (!normalRootConnected || matchingEffectiveTangentFrame)
          ? 'matching-effective-corner-shading-inputs' : 'different-effective-corner-shading-inputs';
  return { status, sameMaterial, matchingUv, matchingEffectiveNormals, matchingEffectiveTangentFrame,
    normalRootConnected: Boolean(normalRootConnected), sampleCount: samples.length,
    maxUvDifference, maxEffectiveNormalDifference,
    ...(hasTangents ? { maxEffectiveTangentDifference, maxEffectiveBitangentDifference } : {}) };
}

async function main() {
  const [input, output] = process.argv.slice(2);
  assert(input && output, 'Use <opposite-face-attributes.json> <audit.json>');
  const witness = JSON.parse(await readFile(resolve(input), 'utf8'));
  const objects = witness.objects.map(row => ({ ...row, id: row.id ?? row.actorLabel, enabled: true }));
  const owners = new Map(objects.map(row => [row.id, row]));
  const triangles = objects.flatMap(row => row.triangles.map(triangle => ({ objectId: row.id, points: triangle.pointsMm, attribute: triangle })));
  const pairs = [];
  const audit = auditTriangles(triangles, objects, { planeToleranceMm: .01, normalTolerance: 1e-5,
    minimumAreaMm2: 1, cellSizeMm: 500, includeSelfOverlaps: true, includeOppositeFaces: true,
    onOverlap: pair => { if (pair.oppositeFacing) pairs.push(pair); } });
  const counts = {}, results = pairs.map(pair => {
    const a = triangles[pair.triangleIndex], b = triangles[pair.otherTriangleIndex];
    const first = a.attribute, second = b.attribute;
    const comparison = compareOppositeAttributes(first, second,
      owners.get(a.objectId).materials[first.materialId], owners.get(b.objectId).materials[second.materialId]);
    counts[comparison.status] = (counts[comparison.status] ?? 0) + 1;
    return { objectIds: [a.objectId, b.objectId], triangleIndices: [first.triangleIndex, second.triangleIndex],
      areaMm2: pair.areaMm2, ...comparison };
  });
  await writeFile(resolve(output), JSON.stringify({ status: 'actual-native-opposite-corner-attributes-compared',
    sourceWitness: resolve(input), sourceMapSha256: witness.sourceMapSha256,
    scope: 'All positive-area opposite contacts in the selected actual native attribute objects; '
      + 'corners and centroid of every clipped overlap compared. Vertex-normal/world-position material '
      + 'graphs require semantic review even when exported UVs match.', statistics: audit.statistics, counts, pairs: results }, null, 2) + '\n');
  console.log(JSON.stringify({ counts, pairs: results.length, statistics: audit.statistics }, null, 2));
}
if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) await main();
