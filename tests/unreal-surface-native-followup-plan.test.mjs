import assert from 'node:assert/strict';
import test from 'node:test';
import { combineNativeFollowupPlans } from '../scripts/unreal/surface-native-followup-plan.mjs';

const inputs = () => {
  const source = { sourceMapSha256: 'map', sourceSceneSha256: 'scene', sourceObjSha256: 'obj', pipelineFiles: { shared: 'same' } };
  const edit = { triangleIndex: 0, originalTriangleMm: [[0, 0, 0], [100, 0, 0], [0, 100, 0]], barycentricTriangles: [] };
  return { reverse: { ...source, status: 'native-post-import-surface-plan-validated', scope: 'Explicit reverse profiles.',
    statistics: { afterCompetingPairsWithinReviewedProfiles: 0, afterTargetedSelfSeamContacts: 0 },
    objects: [{ id: 'reverse', edits: [edit] }] }, residual: { ...source, status: 'actual-native-float32-residual-plan-validated',
    statistics: { afterEligibleCompetingPairs: 0 }, finalAudit: {}, history: [],
    objects: [{ id: 'residual', native: { transform: [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]] }, edits: [edit] }] } };
};

test('combining proven local scopes still requires a complete independent scene gate', () => {
  const { reverse, residual } = inputs(), plan = combineNativeFollowupPlans(reverse, residual);
  assert.equal(plan.status, 'native-post-import-surface-plan-pending-independent-audit');
  assert.equal(plan.objects.length, 2);
  assert.match(plan.geometryPlanSha256, /^[a-f0-9]{64}$/);
  assert.equal(plan.statistics.precisionByDistance.nearHouseWithin100m.changedTriangles, 1);
  assert(plan.statistics.precisionByDistance.nearHouseWithin100m.maximumParentInsetMm > 0);
});

test('different native snapshots, unresolved contacts and overlapping edit scopes cannot be combined', () => {
  const { reverse, residual } = inputs();
  assert.throws(() => combineNativeFollowupPlans(reverse, { ...residual, sourceObjSha256: 'different' }), /different native input/);
  assert.throws(() => combineNativeFollowupPlans(reverse, { ...residual, statistics: { afterEligibleCompetingPairs: 1 } }), /has not passed/);
  assert.throws(() => combineNativeFollowupPlans(reverse, { ...residual, objects: reverse.objects }), /barycentric composition/);
});
