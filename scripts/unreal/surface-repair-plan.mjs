// Clip only duplicate opaque render faces. Original solids remain authoritative
// for collisions; the native importer retains them and adds owned visual copies.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { subtractTriangleCoverage, surfaceOwnershipPriority } from '../../lib/surface-face-clipping.mjs';
import { auditTriangles, parseObjTriangles } from './surface-overlap-audit.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n');
export const CLIPPING_OPTIONS = Object.freeze({ planeToleranceMm: .01, minimumAreaMm2: 1,
  normalTolerance: 1e-5, cellSizeMm: 500, includeSelfOverlaps: true });

export function nativeSurfaceEligibility(row) {
  if (!row.enabled) return 'hidden';
  if (row.native?.dynamic || !row.native?.mobility?.includes('STATIC')) return 'moving';
  if (!row.native.materials?.length || !row.native.materials.every(m => m.blend?.includes('BLEND_OPAQUE')))
    return 'transparent-masked-or-unresolved-material';
  // These materials can displace vertices or vary their coverage in the shader.
  if (/flame|fire_atlas|firecard|water|foliage|canopy|grass|wind|cloud|sky/i.test(row.materialNames.join(' ')))
    return 'animated-or-displaced-material';
  return 'eligible';
}

export function nativeSurfacePriority(row) {
  return surfaceOwnershipPriority(row.name, row.materialNames);
}

const surfaceArea = row => {
  const d = row.boundsMm.max.map((v, i) => v - row.boundsMm.min[i]);
  return 2 * (d[0] * d[1] + d[1] * d[2] + d[2] * d[0]);
};

/** Stable ownership: exposed trim/finishes cover substrates; smaller details
 * cover larger surfaces at equal semantic rank. A total order avoids holes
 * when three or more triangles share the same plane. */
function compareOwners(a, b) {
  return nativeSurfacePriority(a) - nativeSurfacePriority(b)
    || surfaceArea(b) - surfaceArea(a) || a.id.localeCompare(b.id);
}

function semanticSourceId(row) {
  if (row.native.sourceId) return row.native.sourceId;
  if (row.native.mesh.startsWith('/Game/Brezi/VisualUpgrade/'))
    return /VU_Rounded_(DOM_\d+)/.exec(row.name)?.[1] ?? null;
  return null;
}

export function focusedNativeSurfaceChanges(scene) {
  const garden = new Set(['DOM_00303', 'DOM_00304', 'DOM_00305', 'DOM_00306', 'DOM_00307']);
  const west = new Set(['DOM_00430', 'DOM_00431', 'DOM_00432', 'DOM_00433', 'DOM_00434']);
  const changes = new Map();
  for (const row of scene.objects) {
    const sourceId = semanticSourceId(row);
    const scale = [1, 1, 1], translationMm = [0, 0, 0];
    let reason = '';
    if (garden.has(sourceId)) { translationMm[1] = 10; reason = 'Fixed garden sash: 2 mm separation between sliding tracks'; }
    else if (west.has(sourceId)) { translationMm[0] = -10; reason = 'Fixed west sash: 2 mm separation between sliding tracks'; }
    else if (sourceId === 'DOM_00200') {
      for (const axis of [0, 2]) {
        const lo = row.boundsMm.min[axis], hi = row.boundsMm.max[axis];
        scale[axis] = (hi - lo - 4) / (hi - lo);
        translationMm[axis] = (lo + hi) / 2 * (1 - scale[axis]);
      }
      reason = 'Gable glazing: 2 mm clearance from opaque rails';
    } else if (sourceId === 'DOM_00916') {
      const lo = row.boundsMm.min[2], hi = row.boundsMm.max[2];
      scale[2] = (hi - 15) / (hi - lo); translationMm[2] = 15 - scale[2] * lo;
      reason = 'Shower glass: bottom 15 mm above datum, 2 mm above finished floor';
    }
    if (!reason) continue;
    assert(!row.native.dynamic, 'Focused repairs may not move an interactive member: ' + sourceId);
    assert.deepEqual(row.native.transform, [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]], 'Focused repair requires baked native coordinates');
    changes.set(row.id, { sourceId, reason, scale, translationMm,
      visualGeometryTransform: { scale, translationCm: [translationMm[0] / 10, -translationMm[1] / 10, translationMm[2] / 10] } });
  }
  assert.equal(changes.size, 12, 'Expected ten fixed sash parts and two glass joints');
  return changes;
}

const transformPoint = (point, change) => point.map((v, i) => v * change.scale[i] + change.translationMm[i]);
const IDENTITY_BARYCENTRICS = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const barycentricPoint = (points, weights) => [0, 1, 2].map(axis =>
  weights.reduce((value, weight, i) => value + weight * points[i][axis], 0));
const triangleArea = points => {
  const ab = points[1].map((v, i) => v - points[0][i]), ac = points[2].map((v, i) => v - points[0][i]);
  return Math.hypot(ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]) / 2;
};

/** Repeated cuts keep weights in the original OBJ face's corner order. */
export function composeBarycentricFragments(parent, fragments) {
  return fragments.map(fragment => fragment.map(weights => {
    const composed = [0, 1, 2].map(axis => weights.reduce((sum, weight, corner) => sum + weight * parent[corner][axis], 0));
    assert(composed.every(weight => Number.isFinite(weight) && weight >= -1e-10 && weight <= 1 + 1e-10),
      'Refined fragment left its original triangle');
    assert(Math.abs(composed.reduce((sum, weight) => sum + weight, 0) - 1) < 1e-10,
      'Refined barycentric weights lost their affine sum');
    return composed;
  }));
}

function reconstructTriangles(original, replacements) {
  const triangles = [], originalIndices = [], barycentrics = new Map(), parentStarts = new Map();
  original.forEach((triangle, index) => {
    const replacement = replacements.get(index);
    if (!replacement) { originalIndices.push(index); triangles.push(triangle); }
    else {
      parentStarts.set(index, triangles.length);
      for (const weights of replacement) {
        originalIndices.push(index); barycentrics.set(triangles.length, weights);
        triangles.push({ objectId: triangle.objectId, points: weights.map(w => barycentricPoint(triangle.points, w)) });
      }
    }
  });
  return { triangles, originalIndices, barycentrics, parentStarts };
}

function residualDetails(audit, pairs, current, original, pass) {
  return { pass, after: audit, pairs: pairs.map(pair => ({ ...pair,
    triangles: [pair.triangleIndex, pair.otherTriangleIndex].map(index => ({ afterIndex: index,
      triangle: current.triangles[index], originalIndex: current.originalIndices[index],
      originalTriangle: original[current.originalIndices[index]],
      barycentricTriangle: current.barycentrics.get(index) ?? IDENTITY_BARYCENTRICS })) })) };
}

function refineResiduals(current, replacements, pairs, rows) {
  const coverage = new Map(), parentEdits = new Map();
  for (const { triangleIndex: a, otherTriangleIndex: b } of pairs) {
    const first = current.triangles[a], second = current.triangles[b];
    const order = first.objectId === second.objectId
      ? current.originalIndices[b] - current.originalIndices[a] || b - a
      : compareOwners(rows.get(first.objectId), rows.get(second.objectId));
    const loser = order > 0 ? b : a, winner = order > 0 ? a : b;
    const coveredBy = coverage.get(loser) ?? [];
    coveredBy.push(winner); coverage.set(loser, coveredBy);
  }
  let removedAreaMm2 = 0;
  for (const [index, covers] of coverage) {
    const triangle = current.triangles[index];
    const result = subtractTriangleCoverage(triangle.points, covers.map(i => current.triangles[i].points));
    if (result.removedAreaMm2 <= .01) continue;
    const originalIndex = current.originalIndices[index];
    const parentWeights = current.barycentrics.get(index) ?? IDENTITY_BARYCENTRICS;
    const fragmentIndex = replacements.has(originalIndex) ? index - current.parentStarts.get(originalIndex) : 0;
    const edits = parentEdits.get(originalIndex) ?? new Map();
    edits.set(fragmentIndex, composeBarycentricFragments(parentWeights, result.triangles));
    parentEdits.set(originalIndex, edits); removedAreaMm2 += result.removedAreaMm2;
  }
  for (const [index, edits] of parentEdits) {
    const previous = replacements.get(index) ?? [IDENTITY_BARYCENTRICS];
    replacements.set(index, previous.flatMap((weights, fragmentIndex) => edits.get(fragmentIndex) ?? [weights]));
  }
  assert(parentEdits.size > 0, 'Residual clipping made no geometric progress');
  return { changedOriginalIndices: [...parentEdits.keys()], removedAreaMm2, trianglesReconsidered: coverage.size };
}

function auditReconstruction(current, auditObjects, changedOriginalIndices, original) {
  // Only newly shortened fragments can introduce new near-plane contacts.
  // Include every current triangle whose bounds meet those original faces;
  // the final acceptance audit still scans the complete native geometry.
  const regions = changedOriginalIndices?.map(index => [0, 1, 2].map(axis => [
    Math.min(...original[index].points.map(point => point[axis])) - CLIPPING_OPTIONS.planeToleranceMm,
    Math.max(...original[index].points.map(point => point[axis])) + CLIPPING_OPTIONS.planeToleranceMm]));
  const eligible = new Set(auditObjects.filter(row => row.enabled).map(row => row.id));
  const indices = [];
  const triangles = !regions ? current.triangles : current.triangles.filter((triangle, index) => {
    if (!eligible.has(triangle.objectId)) return false;
    const bounds = [0, 1, 2].map(axis => [Math.min(...triangle.points.map(point => point[axis])), Math.max(...triangle.points.map(point => point[axis]))]);
    if (!regions.some(region => bounds.every(([lo, hi], axis) => lo <= region[axis][1] && hi >= region[axis][0]))) return false;
    indices.push(index); return true;
  });
  const pairs = [];
  const audit = auditTriangles(triangles, auditObjects, { ...CLIPPING_OPTIONS, onOverlap: pair => pairs.push(regions
    ? { ...pair, triangleIndex: indices[pair.triangleIndex], otherTriangleIndex: indices[pair.otherTriangleIndex] } : pair) });
  return { audit, pairs, scope: regions ? 'affected-original-face-bounds' : 'complete-native-render-geometry' };
}

export function planNativeSurfaceClipping(scene, originalTriangles, progress = () => {}, focusedChanges = new Map(), diagnostics = {}) {
  const triangles = originalTriangles.map(triangle => {
    const change = focusedChanges.get(triangle.objectId);
    return change ? { ...triangle, points: triangle.points.map(point => transformPoint(point, change)) } : triangle;
  });
  const rows = new Map(scene.objects.map(row => [row.id, row]));
  const dispositions = scene.objects.map(row => ({ id: row.id, reason: nativeSurfaceEligibility(row) }));
  const eligible = new Set(dispositions.filter(row => row.reason === 'eligible').map(row => row.id));
  const auditObjects = scene.objects.map(row => ({ ...row, enabled: eligible.has(row.id) }));
  const coverage = new Map(), localIndices = [], counters = new Map();
  triangles.forEach((triangle, index) => {
    localIndices[index] = counters.get(triangle.objectId) ?? 0;
    counters.set(triangle.objectId, localIndices[index] + 1);
  });
  progress('Audit original native triangles');
  const before = diagnostics.initialAudit?.before ?? auditTriangles(triangles, auditObjects, { ...CLIPPING_OPTIONS,
    onOverlap({ triangleIndex: a, otherTriangleIndex: b }) {
      const first = triangles[a], second = triangles[b];
      const order = first.objectId === second.objectId ? b - a : compareOwners(rows.get(first.objectId), rows.get(second.objectId));
      const loser = order > 0 ? b : a, winner = order > 0 ? a : b;
      const list = coverage.get(loser) ?? [];
      list.push(winner); coverage.set(loser, list);
    } });
  if (diagnostics.initialAudit) for (const [index, list] of diagnostics.initialAudit.coverage) coverage.set(index, list);
  else diagnostics.checkpoint?.({ before, coverage: [...coverage] });
  progress(`Clip ${coverage.size} overlapping native triangles`);
  const editsByObject = new Map(), replacements = new Map(diagnostics.resumeReplacements ?? []);
  if (replacements.size) progress(`Resume ${replacements.size} input-bound original face replacements`);
  else for (const [index, higher] of coverage) {
    const triangle = triangles[index];
    const result = subtractTriangleCoverage(triangle.points, higher.map(i => triangles[i].points));
    if (result.removedAreaMm2 < .01) continue;
    replacements.set(index, result.triangles);
  }
  for (const [index, fragments] of replacements) {
    assert(Number.isInteger(index) && index >= 0 && index < triangles.length, 'Invalid resumed original face index');
    composeBarycentricFragments(IDENTITY_BARYCENTRICS, fragments);
  }
  let current = reconstructTriangles(triangles, replacements);
  progress('Independently audit reconstructed native triangles');
  const seed = diagnostics.seedResiduals;
  const seedMatches = seed?.pairs?.length && seed.pairs.every(pair => pair.triangles.every(entry => {
    const actual = current.triangles[entry.afterIndex];
    return actual?.objectId === entry.triangle.objectId && current.originalIndices[entry.afterIndex] === entry.originalIndex
      && actual.points.every((point, i) => point.every((v, axis) => Math.abs(v - entry.triangle.points[i][axis]) < 1e-7));
  }));
  let verification = seedMatches ? { audit: seed.after,
    pairs: seed.pairs.map(pair => ({ triangleIndex: pair.triangleIndex, otherTriangleIndex: pair.otherTriangleIndex,
      areaMm2: pair.areaMm2 })), scope: 'input-bound-residual-diagnostic-seed' }
    : auditReconstruction(current, auditObjects);
  const refinementHistory = [];
  for (let pass = 0; ; pass++) {
    if (!verification.audit.findings.length) {
      if (verification.scope === 'complete-native-render-geometry') break;
      progress('Final independent audit of every reconstructed native triangle');
      verification = auditReconstruction(current, auditObjects);
      if (!verification.audit.findings.length) break;
    }
    diagnostics.residuals?.(residualDetails(verification.audit, verification.pairs, current, originalTriangles, pass));
    assert(pass < 12, 'Residual face refinement exceeded twelve bounded passes');
    progress(`Refine ${verification.audit.findings.length} remaining pairs (${verification.pairs.length} triangle contacts), pass ${pass + 1}`);
    const refined = refineResiduals(current, replacements, verification.pairs, rows);
    refinementHistory.push({ pass: pass + 1, beforePairs: verification.audit.findings.length,
      inputScope: verification.scope, ...refined });
    diagnostics.refinementCheckpoint?.({ replacements: [...replacements], refinementHistory });
    current = reconstructTriangles(triangles, replacements);
    verification = auditReconstruction(current, auditObjects, refined.changedOriginalIndices, triangles);
  }
  const after = verification.audit;
  assert.equal(after.findings.length, 0, 'Coplanar face clipping left eligible competing surfaces');
  let removedAreaMm2 = 0, fragments = 0;
  for (const [index, weights] of replacements) {
    const triangle = triangles[index], remainingArea = weights.reduce((sum, barycentric) =>
      sum + triangleArea(barycentric.map(w => barycentricPoint(triangle.points, w))), 0);
    const removedArea = Math.max(0, triangleArea(triangle.points) - remainingArea);
    const edits = editsByObject.get(triangle.objectId) ?? [];
    edits.push({ triangleIndex: localIndices[index], originalTriangleMm: originalTriangles[index].points,
      barycentricTriangles: weights, removedAreaMm2: removedArea });
    editsByObject.set(triangle.objectId, edits); removedAreaMm2 += removedArea; fragments += weights.length;
  }
  for (const id of focusedChanges.keys()) if (!editsByObject.has(id)) editsByObject.set(id, []);
  return { objects: [...editsByObject].map(([id, edits]) => ({ id, name: rows.get(id).name,
    native: rows.get(id).native, priority: nativeSurfacePriority(rows.get(id)),
    ...(focusedChanges.has(id) ? { visualGeometryTransform: focusedChanges.get(id).visualGeometryTransform,
      focusedRepair: focusedChanges.get(id) } : {}),
    edits: edits.sort((a, b) => a.triangleIndex - b.triangleIndex) })),
    statistics: { objectsConsidered: scene.objects.length, eligibleObjects: eligible.size,
      objectsChanged: editsByObject.size, trianglesChanged: replacements.size,
      replacementTriangles: fragments, removedDuplicateAreaMm2: removedAreaMm2,
      refinementPasses: refinementHistory.length },
    before: { statistics: before.statistics, findingCount: before.findings.length, findings: before.findings },
    after: { statistics: after.statistics, findingCount: after.findings.length }, exclusions: dispositions.filter(row => row.reason !== 'eligible'),
    refinementHistory, settings: CLIPPING_OPTIONS };
}

export async function prepareNativeSurfacePlan(output) {
  const pipelineNames = ['scripts/unreal/surface-repair-plan.mjs',
    'scripts/unreal/surface-overlap-audit.mjs', 'lib/surface-face-clipping.mjs'];
  const pipelineFiles = Object.fromEntries(await Promise.all(pipelineNames.map(async path =>
    [path, sha(await readFile(resolve(output, '../../..', path)))])));
  const directory = resolve(output, 'native-surfaces-before');
  const scenePath = resolve(directory, 'scene.json'), objPath = resolve(directory, 'dom-mm.obj');
  const sceneBytes = await readFile(scenePath), objBytes = await readFile(objPath), scene = JSON.parse(sceneBytes);
  assert.deepEqual(scene.activeDesign, { variant: 'C', heatingLayout: 'B', livingLayout: 'B' });
  const mapPath = resolve(output, 'Project/BreziTwin/Content/Brezi/Maps/Brezi.umap');
  assert.equal(sha(await readFile(mapPath)), scene.sourceMapSha256, 'Native export is stale');
  const focusedChanges = focusedNativeSurfaceChanges(scene);
  const cachePath = resolve(output, 'native-surface-clipping-initial-checkpoint.json');
  const checkpointKey = sha(JSON.stringify({ scene: sha(sceneBytes), obj: sha(objBytes), focusedChanges: [...focusedChanges],
    settings: CLIPPING_OPTIONS, detector: pipelineFiles['scripts/unreal/surface-overlap-audit.mjs'],
    ownership: [nativeSurfaceEligibility.toString(), compareOwners.toString(), nativeSurfacePriority.toString(), surfaceOwnershipPriority.toString()] }));
  const cached = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath)) : null;
  const initialAudit = cached?.checkpointKey === checkpointKey ? cached.initialAudit : null;
  if (initialAudit) console.error('Reuse input-bound original native audit checkpoint');
  const residualPath = resolve(output, 'native-surface-clipping-residuals.json');
  const savedResiduals = existsSync(residualPath) ? JSON.parse(readFileSync(residualPath)) : null;
  const compatible = checkpoint => checkpoint?.checkpointKey === checkpointKey
    && checkpoint.pipelineFiles?.['lib/surface-face-clipping.mjs'] === pipelineFiles['lib/surface-face-clipping.mjs']
    && checkpoint.pipelineFiles?.['scripts/unreal/surface-overlap-audit.mjs'] === pipelineFiles['scripts/unreal/surface-overlap-audit.mjs'];
  const seedResiduals = compatible(savedResiduals) ? savedResiduals : null;
  const refinementPath = resolve(output, 'native-surface-clipping-refinement-checkpoint.json');
  const savedRefinement = existsSync(refinementPath) ? JSON.parse(readFileSync(refinementPath)) : null;
  const resumeReplacements = compatible(savedRefinement) ? savedRefinement.state.replacements : null;
  const plan = planNativeSurfaceClipping(scene, parseObjTriangles(objBytes.toString()), message => console.error(message), focusedChanges, {
    initialAudit, seedResiduals, resumeReplacements,
    checkpoint: audit => writeFileSync(cachePath, JSON.stringify({ schemaVersion: 1, checkpointKey, initialAudit: audit })),
    residuals: residuals => {
      const firstPath = resolve(output, 'native-surface-clipping-first-pass-residuals.json');
      if (!existsSync(firstPath) && existsSync(residualPath)) writeFileSync(firstPath, readFileSync(residualPath));
      writeFileSync(residualPath, JSON.stringify({ schemaVersion: 1, status: 'native-clipping-residual-diagnostics',
        generatedAt: new Date().toISOString(), checkpointKey, pipelineFiles, ...residuals }, null, 2));
    },
    refinementCheckpoint: state => writeFileSync(refinementPath, JSON.stringify({
      schemaVersion: 1, checkpointKey, pipelineFiles, state })),
  });
  const result = { schemaVersion: 1, status: 'native-coplanar-surface-repair-plan-validated',
    generatedAt: new Date().toISOString(), activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000,
    sourceMapSha256: scene.sourceMapSha256, sourceScenePath: scenePath, sourceSceneSha256: sha(sceneBytes),
    sourceObjPath: objPath, sourceObjSha256: sha(objBytes), ...plan,
    pipelineFiles,
    scope: 'Strict same-facing coplanar static opaque triangle coverage only, including duplicates inside a single mesh. '
      + 'Original world positions and interpolated attributes are preserved; source collision solids are retained. '
      + 'Moving, transparent, masked and identified displaced materials are excluded as both occluders and targets.' };
  for (const [path, digest] of Object.entries(pipelineFiles))
    assert.equal(sha(await readFile(resolve(output, '../../..', path))), digest, 'Planner source changed during execution: ' + path);
  await save(resolve(output, 'native-surface-repair-plan.json'), result);
  return result;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const output = resolve(process.argv[2] ?? 'output/unreal/surface-repair-20261018-r1');
  const result = await prepareNativeSurfacePlan(output);
  console.log(JSON.stringify({ status: result.status, ...result.statistics, remainingPairs: result.after.findingCount }, null, 2));
}
