import { describe, expect, it } from 'vitest';
import { CROSSWISE_SHOWER_STUDY as study } from '../lib/archive/heat-pump-crosswise-shower-study';
import { RECESSED_TANK_STUDY as previous } from '../lib/archive/heat-pump-recessed-tank-study';
import { CROSS_TECH_WINDOW as window, TECH_WINDOW_JOINERY as joinery, TECH_WINDOW_WALL as wall, hidesFormerDoorLintel } from '../lib/archive/heat-pump-technical-window';
import { PLAN_ITEMS } from '../lib/plan-documentation';
import { SERVICE_CORE_REVISION } from '../lib/technical-design';

describe('technical-room window replacing the side door in the transverse-shower study', () => {
  it('centres an independent second 600 × 750 window in the original 900 mm opening', () => {
    const door = SERVICE_CORE_REVISION.exteriorDoor;
    const start = window.startYmm, end = start + window.widthMm;
    expect([start - door.startYmm, window.widthMm, door.startYmm + door.widthMm - end]).toEqual([150, 600, 150]);
    expect([start, end, window.sillMm, window.heightMm]).toEqual([9150, 9750, 1750, 750]);
    expect([study.showerWindow.startYmm, study.showerWindow.widthMm]).toEqual([7502, 600]);
    expect(start - study.technicalFloor.y0).toBe(658);
    expect(study.technicalFloor.y1 - end).toBe(962);
    const formerDoor = PLAN_ITEMS.find(i => i.id === 'Bočná výplň otvoru EAST-03')!;
    expect(formerDoor.meshes.every(m => study.hideMesh(formerDoor, m))).toBe(true);
  });

  it('replaces the old 2,250 mm lintel with aligned jambs, parapet and a 2,500 mm head in both layers', () => {
    const [oldHead] = PLAN_ITEMS.filter(hidesFormerDoorLintel);
    expect(PLAN_ITEMS.filter(hidesFormerDoorLintel)).toHaveLength(1);
    expect([oldHead.z0, oldHead.z1, oldHead.rect.y0, oldHead.rect.y1]).toEqual([2250, 3125, 9000, 9900]);
    expect(oldHead.meshes.every(m => study.hideMesh(oldHead, m))).toBe(true);
    expect(oldHead.meshes.some(m => previous.hideMesh(oldHead, m))).toBe(false);
    for (const [layer, x0, x1] of [['masonry', 27510, 27840], ['insulation', 27840, 28040]] as const) {
      const sections = wall.filter(s => s.layer === layer);
      expect(sections.every(s => s.rect.x0 === x0 && s.rect.x1 === x1)).toBe(true);
      const count = (y: number, z: number) => sections.filter(s =>
        s.rect.y0 < y && y < s.rect.y1 && s.z0 < z && z < s.z1).length;
      for (const z of [100, 1749, 1751, 2249, 2251, 2499, 2501, 3100]) {
        for (const y of [9001, 9149, 9151, 9450, 9749, 9751, 9899]) {
          const insideOpening = y > 9150 && y < 9750 && z > 1750 && z < 2500;
          expect(count(y, z)).toBe(insideOpening ? 0 : 1);
        }
      }
    }
  });

  it('locates both jambs, the glazing and the oversailing sills on the new opening', () => {
    const part = (label: string) => joinery.meshes.find(m => m.name.endsWith(label))!;
    const range = (label: string) => {
      const { y0, y1 } = part(label).rect;
      return [y0 + joinery.offsetYmm, y1 + joinery.offsetYmm];
    };
    expect(range('rám ľavý stĺpik')).toEqual([9150, 9228]);
    expect(range('rám pravý stĺpik')).toEqual([9672, 9750]);
    expect(range('izolačné dvojsklo')).toEqual([9282, 9618]);
    expect(range('vnútorný parapet')).toEqual([9110, 9790]);
    expect(range('exteriérový hliníkový parapet')).toEqual([9120, 9780]);
    expect(joinery.meshes.filter(m => m.name.endsWith('izolačné dvojsklo'))).toHaveLength(1);
    const sill = part('vnútorný parapet').rect;
    const [sillStart, sillEnd] = range('vnútorný parapet');
    const equipment = [...study.equipment.map(item => item.rectMm), study.dhw.reserveMm];
    for (const item of equipment) {
      const interferes = item.x1 > sill.x0 && item.x0 < sill.x1 && item.y0 < sillEnd && item.y1 > sillStart;
      expect(interferes).toBe(false);
    }
  });
});
