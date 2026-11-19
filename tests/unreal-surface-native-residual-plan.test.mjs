import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { insetNativeParentFootprint, planNativeFloat32Residuals } from '../scripts/unreal/surface-native-residual-plan.mjs';
import { nativeFloat32Fragment } from '../scripts/unreal/surface-native-quantization.mjs';

test('actual 21m gutter intersection closes after local float32 storage with a measured numerical margin', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/native-float32-gutter-closure.json', import.meta.url)));
  const plan = planNativeFloat32Residuals(fixture.objects, fixture.triangles);
  assert.equal(plan.statistics.afterEligibleCompetingPairs, 0);
  assert.equal(plan.objects.length, 1);
  assert.equal(plan.objects[0].edits.length, 1);
  assert.equal(plan.objects[0].edits[0].triangleIndex, 185);
  assert(plan.statistics.maximumBoundaryInsetMm > 0);
  assert(plan.statistics.maximumBoundaryInsetMm < .005);
  assert(plan.statistics.maximumRoundtripDisplacementMm <= plan.statistics.maximumFullUlpMm);
  assert(plan.statistics.additionalConservativeBoundaryAreaMm2 > 0);
  for (const triangle of plan.objects[0].edits[0].barycentricTriangles) for (const weights of triangle) {
    assert(weights.every(weight => weight >= -1e-10 && weight <= 1 + 1e-10));
    assert(Math.abs(weights.reduce((sum, weight) => sum + weight, 0) - 1) < 1e-10);
  }
});

test('stored replacement vertices stay inside the original parent including its shared long diagonal', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/native-float32-gutter-closure.json', import.meta.url)));
  const plan = planNativeFloat32Residuals(fixture.objects, fixture.triangles);
  const edit = plan.objects[0].edits[0], points = edit.originalTriangleMm;
  const [a, b, c] = points, denominator = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  for (const fragment of edit.barycentricTriangles) for (const p of nativeFloat32Fragment(points, fragment, fixture.objects[0].native.transform)) {
    const w0 = ((b[1] - c[1]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[1] - c[1])) / denominator;
    const w1 = ((c[1] - a[1]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[1] - c[1])) / denominator;
    assert([w0, w1, 1 - w0 - w1].every(weight => weight >= 0));
  }
  const needle = [[0, 0, 0], [1e6, 0, 0], [0, .0001, 0]], identity = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]];
  assert.deepEqual(insetNativeParentFootprint(needle, identity, .001), []);
});

test('native storage is audited without changing separated triangles or interactive members', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/native-float32-gutter-closure.json', import.meta.url)));
  const separated = fixture.triangles.map((triangle, i) => ({ ...triangle,
    points: triangle.points.map(point => point.map((value, axis) => value + (i && axis === 2 ? 1 : 0))) }));
  const plan = planNativeFloat32Residuals(fixture.objects, separated);
  assert.equal(plan.objects.length, 0);
  assert.equal(plan.statistics.closurePasses, 0);
  const moving = structuredClone(fixture.objects); moving[0].native.dynamic = true;
  assert.throws(() => planNativeFloat32Residuals(moving, fixture.triangles), /moving or unresolved depth/);
});
