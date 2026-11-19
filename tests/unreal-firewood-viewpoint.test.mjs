import assert from 'node:assert/strict';
import test from 'node:test';
import { addFirewoodView, firewoodView } from '../scripts/unreal/interior-review-firewood-view.mjs';

// Measured collider in the earlier standalone Shipping package. Its six visual parts
// and one pawn-blocking hull are baked into the room revision using this same frame.
const hull = {
  center: [1548.4066009521484, 370.14822959899897, 73.50000143051147],
  size: [239.99999461133228, 49.999998917490004, 160],
  yaw: -90.20993790791178,
};
const close = (a, b) => assert(Math.abs(a - b) < 1e-7, `${a} vs ${b}`);

test('the prior Shipping view follows the stocked rack and clears its measured bounds', () => {
  const view = firewoodView(hull);
  assert.equal(view.label, 'Drevník pri technickej miestnosti');
  assert.equal(view.horizontalFovDegrees, 76);
  assert.equal(view.walking, false);
  assert.deepEqual(view.targetCm, hull.center);
  [1327.7668603600694, 195.95550623932445, 155.00000143051147].forEach((v, i) => close(view.eyeCm[i], v));

  for (const yaw of [hull.yaw, 0, 90, 137]) {
    const rack = { ...hull, yaw };
    const { eyeCm, targetCm } = firewoodView(rack);
    const [dx, dy, dz] = eyeCm.map((n, i) => n - targetCm[i]);
    const angle = yaw * Math.PI / 180;
    const forward = dx * Math.cos(angle) + dy * Math.sin(angle);
    const right = -dx * Math.sin(angle) + dy * Math.cos(angle);
    close(forward, 175);
    close(right, -220);
    close(dz, 81.5);
    assert(forward > rack.size[0] / 2 && -right > rack.size[1] / 2);
  }
});

test('ordinary camera data preserves other destinations, their order and the default across staging retries', () => {
  const source = { coordinateSystem: 'unreal-centimeters', defaultView: 'interior',
    views: [{ id: 'interior' }, { id: 'greenhouse' }], sun: { yaw: 30 } };
  const staged = addFirewoodView(source, hull);
  assert.deepEqual(staged.views.map(v => v.id), ['interior', 'greenhouse', 'firewood']);
  assert.deepEqual(source.views, staged.views.slice(0, 2));
  assert.deepEqual({ ...staged, views: source.views }, source);
  assert.deepEqual(addFirewoodView(staged, hull), staged);
  const moved = { ...hull, center: [92, 381, 67] };
  assert.deepEqual(addFirewoodView(staged, moved).views.at(-1).targetCm, moved.center);
});
