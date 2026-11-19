import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { canonicalClosedReverseShell, canonicalOpenReverseProfile, CLOSED_REVERSE_PROFILE_IDS,
  OPEN_REVERSE_PROFILE_IDS, planClosedReverseProfile, planConfirmedSelfSeams } from '../scripts/unreal/surface-reverse-shell-plan.mjs';

const reverse = points => [points[0], points[2], points[1]];
const triangle = points => ({ objectId: 'profile', points });
const material = asset => ({ asset, twoSided: true, blend: 'BLEND_OPAQUE', depthAudit: { staticDepthVerified: true } });
const attributeMaterial = asset => ({ asset, twoSided: true, tangentSpaceNormal: false, normalRootConnected: true });
const row = (count, materials = [material('plaster')]) => ({ id: 'profile', name: 'profile', enabled: true,
  native: { component: 'component', mesh: 'mesh', dynamic: false, mobility: 'STATIC', materials, triangles: count } });
const attributes = (points, materialIds = points.map(() => 0), materials = [attributeMaterial('plaster')]) => ({ id: 'profile',
  component: 'component', mesh: 'mesh', materials,
  triangles: points.map((pointsMm, triangleIndex) => ({ triangleIndex, pointsMm, materialId: materialIds[triangleIndex] })) });
const a = [[0, 0, 0], [10, 0, 0], [0, 10, 0]];
const seamPair = (winner, loser) => ({ sameMaterial: true, opaqueStatic: true, twoSided: true, exposedAfterComponentUnion: true,
  winnerTriangleIndex: winner, loserTriangleIndex: loser, material: { asset: 'plaster' } });

test('edge propagation selects a negative-volume native shell despite arbitrary first reverse copies', () => {
  const vertices = [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]];
  const faces = [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]].map(indices => indices.map(index => vertices[index]));
  const triangles = faces.flatMap((points, i) => (i % 2 ? [points, reverse(points)] : [reverse(points), points]).map(triangle));
  const shell = canonicalClosedReverseShell(triangles);
  assert.equal(shell.faces.length, 4);
  assert.equal(shell.proof.unpairedOrNonmanifoldEdges, 0);
  assert(Math.abs(shell.proof.components[0].signedVolumeMm3 + 1000 / 6) < 1e-10);
});

test('a thin double-sided plane cannot pass the closed-solid gate', () => {
  assert.throws(() => canonicalClosedReverseShell([triangle(a), triangle(reverse(a))]), /open or nonmanifold/);
  assert(!CLOSED_REVERSE_PROFILE_IDS.includes('DOM_01200'));
  assert(!OPEN_REVERSE_PROFILE_IDS.includes('DOM_01200'));
});

test('explicit open authoring rule keeps one two-sided layer without changing visible coverage', () => {
  const baseline = [triangle(a), triangle(reverse(a))];
  const canonical = canonicalOpenReverseProfile(baseline);
  assert.deepEqual(canonical.proof.selectedBaselineTriangleIndices, [0]);
  const result = planClosedReverseProfile(row(2), baseline, attributes([a, reverse(a)]), undefined, 'explicit-open');
  assert.deepEqual(result.object.edits.map(edit => [edit.triangleIndex, edit.barycentricTriangles]), [[1, []]]);
  assert.equal(result.proof.afterCompetingPairs, 0);
  assert.equal(result.proof.removedAreaMm2, 50);
});

test('an uncovered reverse fragment is retained when the canonical face was previously shortened', () => {
  const small = [[0, 0, 0], [5, 0, 0], [0, 5, 0]];
  const result = planClosedReverseProfile(row(2), [triangle(a), triangle(reverse(a))],
    attributes([small, reverse(a)]), undefined, 'explicit-open');
  assert.equal(result.object.edits.length, 1);
  assert.equal(result.object.edits[0].removedAreaMm2, 12.5);
  assert.equal(result.proof.uncoveredReverseAreaMm2, 37.5);
  assert(result.object.edits[0].barycentricTriangles.length > 0);
  assert.equal(result.proof.afterCompetingPairs, 0);
});

test('confirmed same-material self seams preserve the winner and uncovered loser regions', () => {
  const small = [[0, 0, 0], [5, 0, 0], [0, 5, 0]];
  const result = planConfirmedSelfSeams(row(2), attributes([small, reverse(a)]), [seamPair(0, 1)]);
  assert.deepEqual(result.object.edits.map(edit => edit.triangleIndex), [1]);
  assert.equal(result.proof.removedAreaMm2, 12.5);
  assert.equal(result.proof.afterTargetedPairContacts, 0);
  assert(result.object.edits[0].barycentricTriangles.length > 0);
});

test('opposing intentional front/back materials and moving surfaces are rejected', () => {
  const materialRows = [material('plaster'), material('different-back-finish')];
  const attrs = attributes([a, reverse(a)], [0, 1], materialRows.map(m => attributeMaterial(m.asset)));
  assert.throws(() => planConfirmedSelfSeams(row(2, materialRows), attrs, [seamPair(0, 1)]), /Different front\/back finishes/);
  const moving = row(2); moving.native.dynamic = true;
  assert.throws(() => planConfirmedSelfSeams(moving, attributes([a, reverse(a)]), [seamPair(0, 1)]), /not static/);
});

test('self seam ownership cannot remove the face that justified another removal', () => {
  assert.throws(() => planConfirmedSelfSeams(row(2), attributes([a, reverse(a)]), [seamPair(0, 1), seamPair(1, 0)]), /ownership contains a cycle/);
});

test('the exact concave gable fixture keeps the consistent native shell rather than first triangle order', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/native-reverse-profile.json', import.meta.url)));
  const result = planClosedReverseProfile(fixture.object, fixture.baselineTriangles, fixture.attributes);
  assert.deepEqual(result.proof.selectedBaselineTriangleIndices, fixture.expectedProof.selectedBaselineTriangleIndices);
  assert.equal(result.proof.currentTriangleCount, 33);
  assert.equal(result.object.edits.length, 17);
  assert(result.object.edits.every(edit => edit.barycentricTriangles.length === 0));
  assert.equal(result.proof.afterCompetingPairs, 0);
  assert(Math.abs(result.proof.components[0].signedVolumeMm3 + 18352205.947662886) < .01);
});
