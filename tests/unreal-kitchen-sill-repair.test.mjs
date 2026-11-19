import test from 'node:test';
import assert from 'node:assert/strict';
import { sillRepairPlan } from '../scripts/unreal/kitchen-sill-repair.mjs';

function fixture() {
  const before = { activeDesign: { variant: 'C', heatingLayout: 'B', livingLayout: 'B' },
    housePlacement: { streetSetbackMm: 3000, eastSetbackMm: 3000 }, units: 'millimetres',
    objects: [{ id: 'DOM_00405', name: 'EAST-04 · vnútorný parapet', triangles: 12,
      boundsMm: { min: [12270, 960, 862], max: [12645, 2040, 900] } },
    { id: 'DOM_00770', name: 'L-RETURN-EAST · minerálna doska pri okne', triangles: 12,
      boundsMm: { min: [11721, 212, 880], max: [12341, 3000, 900] } }] };
  const after = structuredClone(before); after.objects[0].boundsMm.min[0] = 12343;
  return { before, after };
}

test('sill front trimming removes the overlapping top and leaves a physical 2 mm joint', () => {
  const { before, after } = fixture(), plan = sillRepairPlan(before, after);
  assert.equal(plan.previousCoplanarOverlapMm, 71); assert.equal(plan.jointMm, 2);
  for (const key of ['min', 'max']) for (let axis = 0; axis < 3; axis++)
    assert(Math.abs(plan.beforeCm[key][axis] * plan.scale[axis] + plan.translationCm[axis] - plan.afterCm[key][axis]) < 1e-10);
  assert.deepEqual(plan.afterCm.min.slice(1), plan.beforeCm.min.slice(1));
  assert.deepEqual(plan.afterCm.max, plan.beforeCm.max);
});

test('moving the countertop or changing the window envelope fails before native authoring', () => {
  const f = fixture(); f.after.objects[1].boundsMm.min[0] += 10;
  assert.throws(() => sillRepairPlan(f.before, f.after), /Unrelated source geometry/);
  const g = fixture(); g.after.objects[0].boundsMm.max[2] += 2;
  assert.throws(() => sillRepairPlan(g.before, g.after), /Only the sill front edge/);
  const h = fixture(); h.after.objects[0].boundsMm.min[0] -= 2;
  assert.throws(() => sillRepairPlan(h.before, h.after), /2 mm worktop/);
});
