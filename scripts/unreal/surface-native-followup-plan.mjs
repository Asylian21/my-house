// Bind independently scoped reverse coverage and actual float32 residual
// repairs into one guarded native import. The full-scene preview is a separate
// gate so no scoped local audit can masquerade as complete native evidence.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { nativeFloat32SpacingMm } from './surface-native-quantization.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function combineNativeFollowupPlans(reverse, residual) {
  assert.equal(reverse.status, 'native-post-import-surface-plan-validated', 'Audited reverse coverage plan required');
  assert.equal(residual.status, 'actual-native-float32-residual-plan-validated', 'Audited native-storage residual plan required');
  for (const key of ['sourceMapSha256', 'sourceSceneSha256', 'sourceObjSha256'])
    assert.equal(reverse[key], residual[key], 'Follow-up scopes refer to different native input: ' + key);
  assert.equal(residual.statistics.afterEligibleCompetingPairs, 0, 'Native-storage residual closure has not passed');
  assert.equal(reverse.statistics.afterCompetingPairsWithinReviewedProfiles, 0, 'Reverse profile coverage has not passed');
  assert.equal(reverse.statistics.afterTargetedSelfSeamContacts, 0, 'Targeted self seams have not passed');
  const ids = new Set(reverse.objects.map(object => object.id));
  assert(residual.objects.every(object => !ids.has(object.id)), 'Overlapping repair scopes require barycentric composition before merging');
  const objects = [...reverse.objects, ...residual.objects];
  const precisionByDistance = { nearHouseWithin100m: { changedTriangles: 0, maximumParentInsetMm: 0 },
    contextBeyond1km: { changedTriangles: 0, maximumParentInsetMm: 0 }, otherContext: { changedTriangles: 0, maximumParentInsetMm: 0 } };
  for (const object of residual.objects) for (const edit of object.edits) {
    const extent = Math.max(...edit.originalTriangleMm.map(point => Math.hypot(point[0], point[1])));
    const group = extent <= 100000 ? precisionByDistance.nearHouseWithin100m
      : extent > 1000000 ? precisionByDistance.contextBeyond1km : precisionByDistance.otherContext;
    group.changedTriangles++;
    group.maximumParentInsetMm = Math.max(group.maximumParentInsetMm,
      2 * Math.max(...edit.originalTriangleMm.map(point => nativeFloat32SpacingMm(point, object.native.transform))));
  }
  const pipelineFiles = { ...reverse.pipelineFiles };
  for (const [path, digest] of Object.entries(residual.pipelineFiles)) {
    assert(!pipelineFiles[path] || pipelineFiles[path] === digest, 'Repair planner dependencies differ: ' + path);
    pipelineFiles[path] = digest;
  }
  return { ...reverse, status: 'native-post-import-surface-plan-pending-independent-audit', stage: 'SurfaceRoundtripR1',
    generatedAt: new Date().toISOString(), pipelineFiles, objects,
    geometryPlanSha256: sha(JSON.stringify(objects)), statistics: {
      objectsChanged: objects.length, trianglesChanged: objects.reduce((sum, object) => sum + object.edits.length, 0),
      replacementTriangles: objects.reduce((sum, object) => sum + object.edits.reduce((n, edit) => n + edit.barycentricTriangles.length, 0), 0),
      reverseCoverage: reverse.statistics, actualNativeStorageResiduals: residual.statistics, precisionByDistance },
    actualNativeStorageResidualProof: { statistics: residual.statistics, finalAudit: residual.finalAudit, history: residual.history },
    scope: reverse.scope + ' A separate actual-native same-facing closure covers every triangle in all saved-native residual objects. '
      + 'Every generated fragment is reconstructed through original-face barycentric weights and native local float32 storage. '
      + 'Repeated numerical boundary contacts use a bounded in-plane coverage margin of two measured full native float32 ULPs; '
      + 'the proof records the maximum margin, additional removed boundary area and storage displacement. '
      + 'A complete independent native-float32 scene preview is mandatory before importing this combined plan.' };
}

export async function prepareCombinedNativeFollowup(output, reviewPath) {
  const path = resolve(output, 'native-surface-followup-plan.json'), root = resolve(output, '../../..');
  const [reverseBytes, residualBytes] = await Promise.all([readFile(resolve(output, 'native-reverse-shell-plan.json')),
    readFile(resolve(output, 'native-float32-residual-plan.json'))]);
  const reverse = JSON.parse(reverseBytes), residual = JSON.parse(residualBytes);
  const plan = combineNativeFollowupPlans(reverse, residual);
  plan.proofInputs = { ...plan.proofInputs, [resolve(output, 'native-reverse-shell-plan.json')]: sha(reverseBytes),
    [resolve(output, 'native-float32-residual-plan.json')]: sha(residualBytes), [residual.fixturePath]: residual.fixtureSha256 };
  const self = 'scripts/unreal/surface-native-followup-plan.mjs';
  plan.pipelineFiles[self] = sha(await readFile(resolve(root, self)));
  if (reviewPath) {
    const previousBytes = await readFile(path), previous = JSON.parse(previousBytes);
    const reviewBytes = await readFile(resolve(reviewPath)), review = JSON.parse(reviewBytes);
    assert.equal(previous.geometryPlanSha256, plan.geometryPlanSha256, 'Independent review refers to different repair geometry');
    assert.equal(review.sourceMapSha256, plan.sourceMapSha256, 'Independent full-scene review map differs');
    assert.equal(review.sourcePlanSha256, sha(previousBytes), 'Independent full-scene review is not bound to the pending plan');
    assert.equal(review.eligibleCompetingPairsAfterNativeFloat32, 0, 'Independent complete native-float32 scene gate failed');
    assert.equal(review.scope, 'complete-native-render-geometry', 'A local audit cannot validate the complete native follow-up');
    plan.status = 'native-post-import-surface-plan-validated';
    plan.independentFullSceneReview = { path: resolve(reviewPath), sha256: sha(reviewBytes),
      reviewedCandidatePlanSha256: sha(previousBytes), geometryPlanSha256: plan.geometryPlanSha256 };
    plan.proofInputs[resolve(reviewPath)] = sha(reviewBytes);
  }
  for (const [name, digest] of Object.entries(plan.pipelineFiles))
    assert.equal(sha(await readFile(resolve(root, name))), digest, 'Follow-up planner pipeline changed: ' + name);
  for (const [name, digest] of Object.entries(plan.proofInputs))
    assert.equal(sha(await readFile(name)), digest, 'Follow-up proof changed: ' + name);
  const scene = JSON.parse(await readFile(plan.sourceScenePath));
  assert.equal(scene.sourceMapSha256, plan.sourceMapSha256, 'Actual native source scene changed');
  assert.equal(sha(await readFile(plan.sourceScenePath)), plan.sourceSceneSha256, 'Actual native manifest changed');
  assert.equal(sha(await readFile(plan.sourceObjPath)), plan.sourceObjSha256, 'Actual native geometry changed');
  assert.equal(sha(await readFile(resolve(output, 'Project/BreziTwin/Content/Brezi/Maps/Brezi.umap'))), plan.sourceMapSha256, 'Actual native map changed');
  assert.equal(sha(await readFile(resolve(output, 'visual-import-report.json'))), plan.previousImportReportSha256, 'Previous native import report changed');
  await writeFile(path, JSON.stringify(plan, null, 2) + '\n');
  return plan;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const plan = await prepareCombinedNativeFollowup(resolve(process.argv[2] ?? 'output/unreal/surface-repair-20261018-r1'), process.argv[3]);
  console.log(JSON.stringify({ status: plan.status, geometryPlanSha256: plan.geometryPlanSha256, statistics: plan.statistics }, null, 2));
}
