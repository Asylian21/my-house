// R16 HISM witnesses hash every transform in native instance order. Preserve
// the original float spelling so JS can verify both snapshots byte for byte.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

function checkPatch(actor, rows) {
  assert.equal(actor.class, '/Script/BreziTwin.BreziVegetationPatch');
  assert.match(actor.label, /^(plants_|EX_(meadow|grass|groundcover|nettle|shrub)_)/);
  assert.equal(actor.components.length, 1);
  const [c] = actor.components;
  assert.deepEqual(c.transform, [[0,0,0],[0,0,0,1],[1,1,1]]);
  assert(c.collision.includes('NO_COLLISION') && !c.navigation);
  assert(rows.length > 0 && rows.length === c.instanceCount);
  const digest = createHash('sha256').update('[' + rows.join(',') + ']').digest('hex');
  assert.equal(c.orderedInstanceTransformsSha256, digest);
  return c;
}

export function verifyWoodcourtVegetation(expected, actual, before, after) {
  const changed = Object.keys(before).sort();
  assert.equal(changed.length, 23);
  assert.deepEqual(Object.keys(after).sort(), changed);
  let removed = 0;
  for (const id of changed) {
    const old = checkPatch(expected[id], before[id]);
    const current = checkPatch(actual[id], after[id]);
    const survivors = before[id].filter(line => {
      const [[x,y]] = JSON.parse(line);
      // House face through splash strip and paving to the two fence axes.
      return x < 1284 || x > 1578 || y < 195 || y > 780;
    });
    assert(survivors.length < old.instanceCount);
    assert.deepEqual(after[id], survivors, 'Changed planting outside the woodcourt: ' + id);
    removed += old.instanceCount - survivors.length;
    old.instanceCount = current.instanceCount;
    old.orderedInstanceTransformsSha256 = current.orderedInstanceTransformsSha256;
    assert.deepEqual(expected[id], actual[id]);
  }
  assert.equal(removed, 590);
  return changed;
}
