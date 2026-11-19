import test from 'node:test';
import assert from 'node:assert/strict';
import { affineRow, buildPlan, nativeBounds } from '../scripts/unreal/kitchen-wall-fit.mjs';

test('plan millimetres convert once and affine translation closes the 97 mm gap', () => {
  const old = nativeBounds({ min: [7591, 309, 100], max: [8191, 898, 2250] });
  const next = nativeBounds({ min: [7591, 212, 100], max: [8191, 801, 2250] });
  const row = affineRow('DOM_00644', 'fridge', old, next);
  assert(row.scale.every(v => Math.abs(v - 1) < 1e-10));
  assert(Math.abs(row.translationCm[1] - 9.7) < 1e-10);
  assert.equal(next.max[1], -21.2);
});

test('east return extends at the wall while its forward end stays fixed', () => {
  const old = { min: [1172.1, -300, -200], max: [1234.1, -30.9, 400] };
  const next = { min: [1172.1, -300, -200], max: [1234.1, -21.2, 400] };
  const row = affineRow('COLL_return', 'return', old, next);
  for (const key of ['min', 'max']) assert(Math.abs(old[key][1] * row.scale[1] + row.translationCm[1] - next[key][1]) < 1e-10);
  assert(row.scale[1] > 1);
});

test('unrelated architecture drift fails before native mutation', () => {
  const boundsMm = { min: [0, 0, 0], max: [1000, 1000, 1000] };
  const before = { activeDesign: { variant: 'C', heatingLayout: 'B', livingLayout: 'B' }, layoutId: 'C', housePlacement: { streetSetbackMm: 3000, eastSetbackMm: 3000 },
    objects: [{ id: 'DOM_00001', name: 'EAST-04 window', triangles: 12, boundsMm }] };
  const after = structuredClone(before); after.objects[0].boundsMm.min[1] -= 48.5;
  assert.throws(() => buildPlan(before, after, { objects: [] }, { objects: [] }), /Unrelated architecture moved/);
});

function sourceFixture() {
  const objects = Array.from({ length: 97 }, (_, i) => ({ id: 'DOM_' + String(i).padStart(5, '0'),
    name: 'KITCHEN-RUN · ' + (i < 86 ? 'nika · piece ' : 'L-RETURN-EAST · piece ') + i,
    triangles: 12, boundsMm: { min: [7591, 309, 100], max: [8191, i < 86 ? 898 : 2980, 2250] } }));
  objects.push({ id: 'DOM_00100', name: 'KITCHEN-RUN · ostrovček · dubový základ 2026', triangles: 12,
    boundsMm: { min: [8191, 2090, 100], max: [10811, 2970, 650] } });
  const before = { activeDesign: { variant: 'C', heatingLayout: 'B', livingLayout: 'B' }, layoutId: 'C',
    units: 'mm', housePlacement: { streetSetbackMm: 3000, eastSetbackMm: 3000 }, objects };
  const after = structuredClone(before);
  for (const [i, row] of after.objects.entries()) if (i < 97) {
    row.boundsMm.min[1] -= 97; if (i < 86) row.boundsMm.max[1] -= 97;
  }
  const hidden = { objects: [{ id: 'COLL_return', sourceId: 'KITCHEN-RUN · L-RETURN-EAST · hladký navigačný obrys',
    nativeBoundsCm: { min: [1172.1, -300, -200], max: [1234.1, -30.9, 400] } }] };
  const nextHidden = structuredClone(hidden); nextHidden.objects[0].nativeBoundsCm.max[1] += 9.7;
  return { before, after, hidden, nextHidden };
}

test('complete source diff accepts only the 97 kitchen pieces and return guard', () => {
  const f = sourceFixture(), plan = buildPlan(f.before, f.after, f.hidden, f.nextHidden);
  assert.equal(plan.objects.length, 97); assert.equal(plan.hiddenCollision.length, 1);
  assert.equal(plan.workAisleMm, 1247); assert.equal(plan.islandUnchanged, true);
});

test('moving the island or changing source identity is rejected', () => {
  const f = sourceFixture(); f.after.objects.at(-1).boundsMm.min[1] -= 97;
  assert.throws(() => buildPlan(f.before, f.after, f.hidden, f.nextHidden), /Island moved/);
  const g = sourceFixture(); g.after.objects[0].name += ' replacement';
  assert.throws(() => buildPlan(g.before, g.after, g.hidden, g.nextHidden), /Source identity\/topology changed/);
});

test('selection, placement and source units cannot drift', () => {
  for (const mutate of [s => { s.activeDesign.heatingLayout = 'A'; }, s => { s.housePlacement.eastSetbackMm = 3100; }, s => { s.units = 'cm'; }]) {
    const f = sourceFixture(); mutate(f.after);
    assert.throws(() => buildPlan(f.before, f.after, f.hidden, f.nextHidden), /selection\/frame\/placement changed/);
  }
});
