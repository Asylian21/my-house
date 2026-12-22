import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { describe, expect, it } from 'vitest';
import { buildHouse } from './babylon-house-fixture';
import { ACTIVE_WC_FITOUT as wc, WC_FITOUT as archived } from '../lib/technical-design';
import { room } from '../lib/guest-wc.json';
import { GUEST_VANITY_ID, PLAN_ROOMS, planItemsFor, planRoomNotes } from '../lib/plan-documentation';
import { codedItems } from '../lib/plan-export';
import { sceneXM, sceneZM } from '../lib/twin-render-frame';

const { basin, drain, counter, mirror, tap, cabinet } = wc.vanity;
const activeItems = planItemsFor('B', 'B-wall').filter(item => item.id.startsWith('WC-FITOUT-'));

describe('Guest WC behind the kitchen', () => {
  it('centres the bowl between the corridor wall and the full-width vanity', () => {
    expect(PLAN_ROOMS.find(r => r.id === wc.roomId)?.bounds).toEqual(room);
    const bowl = wc.toilet.footprintMm, old = archived.toilet.footprintMm;
    expect(bowl.x0 - old.x0).toBe(-200);
    expect(bowl.x0 - room.x0).toBe(counter.x0 - bowl.x1);
    expect([counter.y0, counter.y1, counter.x1]).toEqual([room.y0, room.y1, room.x1]);
    expect(cabinet.z0).toBe(270);
    expect(cabinet.z1).toBe(counter.z0);
    expect([basin.z1, tap.y, drain.y]).toEqual([counter.z1, (basin.y0 + basin.y1)/2, tap.y]);
    expect(tap.x).toBeGreaterThan(basin.x1);
    expect(tap.outletX).toBeGreaterThan(basin.x0);
    expect(tap.outletX).toBeLessThan(basin.x1);
    expect(mirror.z0).toBeGreaterThan(tap.spoutZ);
  });

  it('projects only the installed fixtures into the main drawing, its schedule and its room notes', () => {
    expect(activeItems.map(item => item.id)).toEqual([wc.id + '-WALL-HUNG-WC', GUEST_VANITY_ID]);
    expect(activeItems.every(item => item.roomId === wc.roomId)).toBe(true);
    const vanity = activeItems[1];
    expect(vanity.meshes.find(m => m.name.endsWith(' · perlátor'))?.z0).toBe(tap.spoutZ);
    const waste = vanity.meshes.find(m => m.name.endsWith(' · DRAIN'))!.rect;
    expect(waste.x1 - waste.x0).toBe(drain.diameterMm);
    for (const [part, box] of Object.entries({ COUNTER: counter, BASIN: basin, MIRROR: mirror })) {
      const { x0, x1, y0, y1, z0, z1 } = box;
      const mesh = vanity.meshes.find(m => m.name.endsWith(' · ' + part));
      expect(mesh).toMatchObject({ rect: { x0, x1, y0, y1 }, z0, z1 });
    }
    expect(codedItems(4, 'B', 'B-wall').find(c => c.item.id === GUEST_VANITY_ID)).toMatchObject({
      width: 469, depth: 1800, mount: 270,
    });
    const text = planRoomNotes(wc.roomId, 'B', 'B-wall')!.join(' ');
    expect(text).toContain('650 × 335');
    expect(text).not.toContain('550 × 350');
    for (const heating of ['A', 'B'] as const) {
      const items = planItemsFor('B', heating).filter(item => item.id.startsWith('WC-FITOUT-'));
      expect(items.map(item => item.id)).toEqual([archived.id + '-WALL-HUNG-WC', archived.id + '-COMPACT-BASIN']);
      expect(planRoomNotes(wc.roomId, 'B', heating)!.join(' ')).toContain('550 × 350');
    }
  });

  it('leaves a genuine opening in the counter, slopes to the drain and blocks the complete cabinet in walk mode', () => {
    const { scene, dispose } = buildHouse('B-wall');
    try {
      const prefix = wc.id + ' · VANITY · ';
      const meshes = scene.meshes.filter(m => m.name.startsWith(prefix));
      const guard = meshes.find(m => m.metadata?.walkCollisionOnly)!;
      expect(guard.checkCollisions).toBe(true);
      expect(guard.getBoundingInfo().boundingBox.extendSizeWorld.z * 2000).toBeCloseTo(1800, 2);
      expect(meshes.filter(m => m.name.includes('čelo'))).toHaveLength(6);
      expect(scene.meshes.some(m => m.name.startsWith(archived.id))).toBe(false);
      const vertical = (x: number, y: number) => {
        const ray = new Ray(new Vector3(sceneXM(x), 0.9, sceneZM(y)), Vector3.Down(), 0.3);
        return scene.pickWithRay(ray, m => m.name.startsWith(prefix) && m.isVisible)!;
      };
      const slab = vertical(drain.x, basin.y0 - 70);
      expect(slab.pickedMesh?.name).toBe(prefix + 'COUNTER');
      expect(slab.pickedPoint?.y).toBeCloseTo(counter.z1 / 1000, 4);
      const bowl = vertical(drain.x - 100, drain.y);
      expect(bowl.pickedMesh?.name).toBe(prefix + 'BASIN');
      expect(bowl.pickedPoint!.y).toBeLessThan(slab.pickedPoint!.y - 0.10);
      expect(bowl.pickedPoint!.y).toBeGreaterThan(drain.z / 1000);
      expect(vertical(drain.x, drain.y).pickedMesh?.name).toBe(prefix + 'DRAIN');
    } finally { dispose(); }
  });
});
