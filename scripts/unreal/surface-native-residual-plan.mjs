// Actual saved-native residuals need a storage-aware pass: new intersections
// are written to native local float32 positions before acceptance is checked.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { subtractTriangleCoverage, surfaceOwnershipPriority } from '../../lib/surface-face-clipping.mjs';
import { auditTriangles } from './surface-overlap-audit.mjs';
import { nativeFloat32Fragment, nativeFloat32SpacingMm } from './surface-native-quantization.mjs';
import { expandedNativeCoverageMasks } from './surface-native-coverage-margin.mjs';
import { selectedObjTriangles } from './surface-reverse-shell-plan.mjs';

const IDENTITY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const barycentricPoint = (points, weights) => [0, 1, 2].map(axis => weights.reduce((sum, value, i) => sum + value * points[i][axis], 0));
const area = points => {
  const ab = points[1].map((value, i) => value - points[0][i]), ac = points[2].map((value, i) => value - points[0][i]);
  return Math.hypot(ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]) / 2;
};
const compose = (parent, child) => child.map(weights => [0, 1, 2].map(axis => weights.reduce((sum, weight, corner) => sum + weight * parent[corner][axis], 0)));
export const NATIVE_RESIDUAL_OPTIONS = Object.freeze({ planeToleranceMm: .01, minimumAreaMm2: 1,
  normalTolerance: 1e-5, cellSizeMm: 500, includeSelfOverlaps: true });

/** Remove only a measured-width band next to each original subject edge.
 * This prevents rounding a newly created cut vertex across an unchanged
 * neighbouring triangle's shared original diagonal. No point leaves the
 * original parent plane or barycentric domain. */
export function insetNativeParentFootprint(original, fragments, distanceMm) {
  const subtract = (a, b) => a.map((value, axis) => value - b[axis]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a.reduce((sum, value, axis) => sum + value * b[axis], 0);
  const raw = cross(subtract(original[1], original[0]), subtract(original[2], original[0])), length = Math.hypot(...raw);
  assert(length > 0, 'Cannot inset a degenerate native parent');
  const normal = raw.map(value => value / length), output = [];
  for (const fragment of fragments) {
    let polygon = fragment;
    for (let edge = 0; edge < 3 && polygon.length >= 3; edge++) {
      const a = original[edge], b = original[(edge + 1) % 3], rawEdge = subtract(b, a), edgeLength = Math.hypot(...rawEdge);
      const inward = cross(normal, rawEdge.map(value => value / edgeLength));
      const signed = weights => dot(inward, subtract(barycentricPoint(original, weights), a)) - distanceMm;
      const clipped = [];
      for (let index = 0; index < polygon.length; index++) {
        const p = polygon[index], q = polygon[(index + 1) % polygon.length], dp = signed(p), dq = signed(q);
        const insideP = dp >= 0, insideQ = dq >= 0;
        if (insideP) clipped.push(p);
        if (insideP !== insideQ) {
          const t = Math.max(0, Math.min(1, dp / (dp - dq)));
          clipped.push(p.map((value, axis) => value + (q[axis] - value) * t));
        }
      }
      polygon = clipped;
    }
    for (let index = 1; index < polygon.length - 1; index++) {
      const triangle = [polygon[0], polygon[index], polygon[index + 1]];
      if (area(triangle.map(weights => barycentricPoint(original, weights))) > .01) output.push(triangle);
    }
  }
  return output;
}

function reconstruct(original, replacements, rows) {
  const current = [];
  original.forEach((triangle, parentIndex) => {
    const edits = replacements.get(parentIndex);
    if (!edits) current.push({ ...triangle, parentIndex, fragmentIndex: 0, weights: IDENTITY });
    else edits.forEach((weights, fragmentIndex) => current.push({ objectId: triangle.objectId,
      points: nativeFloat32Fragment(triangle.points, weights, rows.get(triangle.objectId).native.transform),
      parentIndex, fragmentIndex, weights }));
  });
  return current;
}

function ownerOrder(a, b) {
  const priority = row => surfaceOwnershipPriority(row.name, row.materialNames);
  const surfaceArea = row => { const d = row.boundsMm.max.map((v, i) => v - row.boundsMm.min[i]); return 2 * (d[0] * d[1] + d[0] * d[2] + d[1] * d[2]); };
  return priority(a) - priority(b) || surfaceArea(b) - surfaceArea(a) || a.id.localeCompare(b.id);
}

export function planNativeFloat32Residuals(objects, originalTriangles, { initialPairs, progress = () => {}, maximumPasses = 8, checkpoint = () => {} } = {}) {
  const rows = new Map(objects.map(row => [row.id, row])), replacements = new Map(), history = [];
  for (const row of objects) assert(row.enabled && !row.native.dynamic && row.native.mobility.includes('STATIC')
    && row.native.materials.length && row.native.materials.every(material => material.blend.includes('BLEND_OPAQUE')
      && material.depthAudit.staticDepthVerified), 'Actual residual includes a moving or unresolved depth surface');
  let current = reconstruct(originalTriangles, replacements, rows), pairs = initialPairs, firstAudit;
  let maximumBoundaryInsetMm = 0, additionalConservativeBoundaryAreaMm2 = 0;
  const attempted = new Set();
  for (let pass = 0; pass <= maximumPasses; pass++) {
    progress(`Actual native float32 closure pass ${pass}; ${current.length} triangles`);
    if (!pairs) {
      pairs = [];
      const audit = auditTriangles(current, objects, { ...NATIVE_RESIDUAL_OPTIONS, onOverlap: pair => pairs.push(pair) });
      progress(`Pass ${pass}: ${audit.findings.length} competing object pairs, ${pairs.length} triangle contacts`);
      if (!firstAudit) firstAudit = audit;
      if (!pairs.length) {
        const editsByObject = new Map();
        for (const [parentIndex, barycentricTriangles] of replacements) {
          const original = originalTriangles[parentIndex], list = editsByObject.get(original.objectId) ?? [];
          const removedAreaMm2 = Math.max(0, area(original.points) - barycentricTriangles.reduce((sum, weights) =>
            sum + area(weights.map(w => barycentricPoint(original.points, w))), 0));
          list.push({ triangleIndex: original.triangleIndex, originalTriangleMm: original.points,
            barycentricTriangles, removedAreaMm2 }); editsByObject.set(original.objectId, list);
        }
        let maximumRoundtripDisplacementMm = 0, maximumFullUlpMm = 0;
        for (const [parentIndex, triangles] of replacements) {
          const original = originalTriangles[parentIndex], transform = rows.get(original.objectId).native.transform;
          for (const weights of triangles) {
            const expected = weights.map(w => barycentricPoint(original.points, w));
            const predicted = nativeFloat32Fragment(original.points, weights, transform);
            expected.forEach((point, i) => {
              maximumRoundtripDisplacementMm = Math.max(maximumRoundtripDisplacementMm, Math.hypot(...point.map((v, axis) => v - predicted[i][axis])));
              maximumFullUlpMm = Math.max(maximumFullUlpMm, nativeFloat32SpacingMm(point, transform));
            });
          }
        }
        assert(maximumRoundtripDisplacementMm <= maximumFullUlpMm + 1e-7, 'Native quantized position escaped measured full-ULP envelope');
        return { objects: [...editsByObject].map(([id, edits]) => ({ id, name: rows.get(id).name,
          native: rows.get(id).native, edits: edits.sort((a, b) => a.triangleIndex - b.triangleIndex) })),
          statistics: { affectedObjects: objects.length, objectsChanged: editsByObject.size, trianglesChanged: replacements.size,
            replacementTriangles: [...replacements.values()].reduce((sum, triangles) => sum + triangles.length, 0),
            maximumBoundaryInsetMm, additionalConservativeBoundaryAreaMm2, maximumRoundtripDisplacementMm, maximumFullUlpMm,
            closurePasses: history.length, afterEligibleCompetingPairs: audit.findings.length },
          history, finalAudit: audit, currentTriangles: current };
      }
    }
    assert(pass < maximumPasses, 'Native float32 closure did not converge within its bounded pass count');
    const coverage = new Map();
    for (const pair of pairs) {
      const a = pair.triangleIndex, b = pair.otherTriangleIndex, first = current[a], second = current[b];
      assert(first && second, 'Actual residual face provenance is stale');
      const order = first.objectId === second.objectId ? second.parentIndex - first.parentIndex || b - a
        : ownerOrder(rows.get(first.objectId), rows.get(second.objectId));
      const loser = order > 0 ? b : a, winner = order > 0 ? a : b, covers = coverage.get(loser) ?? new Set();
      covers.add(winner); coverage.set(loser, covers);
    }
    const parentEdits = new Map(); let removedAreaMm2 = 0, extraAreaMm2 = 0, insetCount = 0;
    for (const [index, covers] of coverage) {
      const subject = current[index], targets = [...covers].map(i => current[i]);
      const exact = subtractTriangleCoverage(subject.points, targets.map(t => t.points));
      let result = exact;
      if (attempted.has(subject.parentIndex)) {
        // Both newly stored boundary endpoints can round in opposite
        // directions. Two full local float32 ULPs bound that uncertainty.
        const distance = 2 * Math.max(...[subject, ...targets].flatMap(triangle => triangle.points.map(point =>
          nativeFloat32SpacingMm(point, rows.get(triangle.objectId).native.transform))));
        const expanded = targets.map(target => expandedNativeCoverageMasks(target.points, distance));
        maximumBoundaryInsetMm = Math.max(maximumBoundaryInsetMm, ...expanded.map(mask => mask.maximumExpansionMm));
        result = subtractTriangleCoverage(subject.points, expanded.flatMap(mask => mask.triangles));
        extraAreaMm2 += Math.max(0, result.removedAreaMm2 - exact.removedAreaMm2); insetCount++;
      }
      if (result.removedAreaMm2 <= .01) continue;
      const parent = originalTriangles[subject.parentIndex], parentRow = rows.get(parent.objectId);
      const margin = 2 * Math.max(...parent.points.map(point => nativeFloat32SpacingMm(point, parentRow.native.transform)));
      const composed = result.triangles.map(triangle => compose(subject.weights, triangle));
      const inset = insetNativeParentFootprint(parent.points, composed, margin);
      const insetArea = inset.reduce((sum, weights) => sum + area(weights.map(w => barycentricPoint(parent.points, w))), 0);
      const composedArea = composed.reduce((sum, weights) => sum + area(weights.map(w => barycentricPoint(parent.points, w))), 0);
      extraAreaMm2 += Math.max(0, composedArea - insetArea);
      maximumBoundaryInsetMm = Math.max(maximumBoundaryInsetMm, margin);
      const edits = parentEdits.get(subject.parentIndex) ?? new Map();
      edits.set(subject.fragmentIndex, inset);
      parentEdits.set(subject.parentIndex, edits); removedAreaMm2 += result.removedAreaMm2;
      attempted.add(subject.parentIndex);
    }
    assert(parentEdits.size, 'Native float32 closure made no geometric progress');
    for (const [index, fragments] of parentEdits) {
      const previous = replacements.get(index) ?? [IDENTITY];
      replacements.set(index, previous.flatMap((weights, fragmentIndex) => fragments.get(fragmentIndex) ?? [weights]));
    }
    additionalConservativeBoundaryAreaMm2 += extraAreaMm2;
    history.push({ pass, competingContacts: pairs.length, changedOriginalTriangles: parentEdits.size,
      removedAreaMm2, conservativeInsetTriangles: insetCount, additionalConservativeBoundaryAreaMm2: extraAreaMm2 });
    checkpoint({ replacements: [...replacements], history, maximumBoundaryInsetMm, additionalConservativeBoundaryAreaMm2 });
    current = reconstruct(originalTriangles, replacements, rows); pairs = null;
  }
  assert.fail('Unreachable native closure exit');
}

export async function prepareNativeFloat32ResidualPlan(output) {
  const root = resolve(output, '../../..'), source = resolve(output, 'native-surfaces-after');
  const scenePath = resolve(source, 'scene.json'), objPath = resolve(source, 'dom-mm.obj');
  const fixturePath = resolve(output, 'native-actual-same-facing-residual-fixture.json');
  const [sceneBytes, fixtureBytes] = await Promise.all([readFile(scenePath), readFile(fixturePath)]);
  const scene = JSON.parse(sceneBytes), fixture = JSON.parse(fixtureBytes);
  assert.equal(scene.coordinateEncoding, '%.17g', 'Actual full precision native export required');
  assert.equal(scene.sourceMapSha256, fixture.sourceMapSha256, 'Actual residual fixture map changed');
  assert.equal(scene.objSha256, fixture.sourceObjSha256, 'Actual residual fixture geometry changed');
  const selected = await selectedObjTriangles(objPath, new Set(fixture.objects.map(row => row.id)));
  const original = [...selected].flatMap(([objectId, triangles]) => triangles.map((triangle, triangleIndex) => ({ ...triangle, objectId, triangleIndex })));
  const originalIndices = new Map(original.map((triangle, i) => [triangle.objectId + ':' + triangle.triangleIndex, i]));
  const fixtureToOriginal = fixture.triangles.map(triangle => {
    const index = originalIndices.get(triangle.objectId + ':' + triangle.triangleIndex);
    assert(Number.isInteger(index), 'Residual original triangle ID missing');
    assert.deepEqual(original[index].points, triangle.points, 'Residual fixture differs from full precision native source');
    return index;
  });
  const initialPairs = fixture.pairs.map(pair => ({ ...pair, triangleIndex: fixtureToOriginal[pair.triangleIndex],
    otherTriangleIndex: fixtureToOriginal[pair.otherTriangleIndex] }));
  const result = planNativeFloat32Residuals(fixture.objects, original, { initialPairs, progress: message => console.error(message),
    checkpoint: state => writeFileSync(resolve(output, 'native-float32-residual-checkpoint.json'), JSON.stringify({
      sourceMapSha256: scene.sourceMapSha256, sourceObjSha256: scene.objSha256, state })) });
  const pipelineNames = ['scripts/unreal/surface-native-residual-plan.mjs', 'scripts/unreal/surface-native-quantization.mjs',
    'scripts/unreal/surface-native-coverage-margin.mjs', 'scripts/unreal/surface-reverse-shell-plan.mjs',
    'lib/surface-face-clipping.mjs', 'scripts/unreal/surface-overlap-audit.mjs'];
  const pipelineFiles = Object.fromEntries(await Promise.all(pipelineNames.map(async path => [path, sha(await readFile(resolve(root, path)))])));
  const saved = { ...result };
  delete saved.currentTriangles;
  const proof = { schemaVersion: 1, status: 'actual-native-float32-residual-plan-validated', generatedAt: new Date().toISOString(),
    sourceMapSha256: scene.sourceMapSha256, sourceScenePath: scenePath, sourceSceneSha256: sha(sceneBytes),
    sourceObjPath: objPath, sourceObjSha256: scene.objSha256, fixturePath, fixtureSha256: sha(fixtureBytes), pipelineFiles,
    options: NATIVE_RESIDUAL_OPTIONS, ...saved };
  await writeFile(resolve(output, 'native-float32-residual-plan.json'), JSON.stringify(proof, null, 2) + '\n');
  return proof;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const result = await prepareNativeFloat32ResidualPlan(resolve(process.argv[2] ?? 'output/unreal/surface-repair-20261018-r1'));
  console.log(JSON.stringify({ status: result.status, ...result.statistics }, null, 2));
}
