import { describe, expect, it } from 'vitest';
import { CROSSWISE_SHOWER_STUDY as crossShower } from '../lib/archive/heat-pump-crosswise-shower-study';
import { CROSS_SHOWER_WINDOW, CROSS_SHOWER_WINDOW_MESH_OVERRIDES as crossPlacements, OFFICE_WINDOW, OFFICE_WINDOW_MESH_OVERRIDES as placements } from '../lib/archive/heat-pump-office-window';
import { OFFICE_STORAGE_BED } from '../lib/archive/heat-pump-office-sofa';
import { RECTANGULAR_BATH_STUDY } from '../lib/archive/heat-pump-rectangular-bath-study';
import { STUDY_FACADE_INFILL } from '../lib/archive/heat-pump-study';
import { PLAN_ITEMS, exteriorWallLayer } from '../lib/plan-documentation';
import { ARCHIVED_EAST_OPENINGS, HOUSE } from '../lib/twin-active-house';

const office = PLAN_ITEMS.find(item => item.id === 'Bočná výplň otvoru EAST-01')!;
const facade = PLAN_ITEMS.filter(item => item.id.startsWith('Východná fasáda · úsek ')).flatMap(item => item.meshes);
const placed = (mesh: typeof office.meshes[number]) => placements.get(mesh.id)?.rect ?? mesh.rect;

describe('rectangle study – office side window beside the headboard', () => {
  it('closes the old cutout and cuts both wall layers around the actual office and shower frames', () => {
    const opening = OFFICE_WINDOW;
    expect([opening.startYmm, opening.widthMm, opening.sillMm, opening.heightMm]).toEqual([5712, 1000, 900, 1600]);
    for (const layer of ['masonry', 'insulation']) {
      const sections = facade.filter(m => exteriorWallLayer(m) === layer);
      const count = (y: number, z: number) => sections.filter(m => {
        const r = placed(m);
        return y > r.y0 && y < r.y1 && z > m.z0 && z < m.z1;
      }).length;
      for (const [y, atWindowHeight] of [[5462, 1], [5711, 1], [5713, 0], [6412, 0], [6711, 0], [6713, 1],
        [7000, 1], [8000, 1], [8003, 0], [8600, 0], [8603, 1]]) {
        expect(count(y, 1900)).toBe(atWindowHeight);
        expect(count(y, 400)).toBe(1);
        expect(count(y, 2700)).toBe(1);
      }
      // O5 is transparent above a 900 mm parapet, O6 only above 1750 mm.
      expect(count(6210, 1000)).toBe(0);
      expect(count(8300, 1000)).toBe(1);
    }
    const original = ARCHIVED_EAST_OPENINGS.find(o => o.id === 'EAST-01')!;
    expect(original.startYmm).toBe(5212);
    expect(facade.find(m => m.name.includes('úsek 4 · murivo'))!.rect.y0).toBe(6212);
    const leftSkirts = PLAN_ITEMS.find(i => i.id === '1.04-Soklové lišty')!.meshes
      .filter(m => m.name.includes('soklová lišta východ')).map(placed);
    expect(leftSkirts.map(r => [r.y0, r.y1])).toEqual([[3504, 5712], [6712, RECTANGULAR_BATH_STUDY.officePartitions[0].y0]]);
  });

  it('moves every glazing, frame, sill and curtain mesh and puts the handle at the exposed end of the bed', () => {
    const { frameMm: bed, heightMm } = OFFICE_STORAGE_BED;
    expect(office.meshes.every(m => placements.has(m.id))).toBe(true);
    for (const m of office.meshes) {
      const p = placed(m);
      expect([p.x0, p.x1, p.y1 - p.y0]).toEqual([m.rect.x0, m.rect.x1, m.rect.y1 - m.rect.y0]);
      if (!m.name.includes('kľučk')) expect(p.y0 - m.rect.y0).toBe(500);
    }
    const handle = placed(office.meshes.find(m => m.name.endsWith(' · kľučka'))!);
    expect((handle.y0 + handle.y1) / 2 - bed.y0).toBe(21.5);
    const sill = office.meshes.find(m => m.name.endsWith('vnútorný parapet'))!;
    expect([placed(sill).x0 - bed.x1, sill.z0 - heightMm]).toEqual([10, 7]);
    expect(office.meshes.filter(m => m.name.includes('záclona')).every(m => m.z0 > heightMm)).toBe(true);
    expect(OFFICE_WINDOW.startYmm + OFFICE_WINDOW.widthMm - bed.y0).toBe(912.5);
  });
});

describe('transverse shower – EAST-02 between the mixer and the plant-room partition', () => {
  it('locates the complete high window and its projecting sills between the two finished faces', () => {
    const { startYmm: start, widthMm, sillMm, heightMm } = CROSS_SHOWER_WINDOW;
    const item = PLAN_ITEMS.find(i => i.id === 'Bočná výplň otvoru EAST-02')!;
    const shiftMm = crossShower.meshOffsetsY.get(item.id)!;
    const end = start + widthMm;
    expect([start, end, shiftMm, sillMm, heightMm]).toEqual([7502, 8102, 700.5, 1750, 750]);
    const southJamb = item.meshes.find(m => m.name.endsWith('rám ľavý stĺpik'))!;
    const northJamb = item.meshes.find(m => m.name.endsWith('rám pravý stĺpik'))!;
    expect([southJamb.rect.y0 + shiftMm, northJamb.rect.y1 + shiftMm]).toEqual([start, end]);
    // The fitout moves once with the per-item offset. Each façade pier is separately resized.
    expect(item.meshes.some(m => crossPlacements.has(m.id))).toBe(false);
    const innerSill = item.meshes.find(m => m.name.endsWith('vnútorný parapet'))!;
    const sillStart = innerSill.rect.y0 + shiftMm;
    const sillEnd = innerSill.rect.y1 + shiftMm;
    expect([start - crossShower.shower.y0, crossShower.techSouthMm.y0 - end]).toEqual([250, 250]);
    expect([sillStart - crossShower.shower.y0, crossShower.techSouthMm.y0 - sillEnd]).toEqual([210, 210]);
    expect(item.meshes.every(m => m.rect.y0 + shiftMm >= sillStart && m.rect.y1 + shiftMm <= sillEnd)).toBe(true);
    expect(sillEnd).toBeLessThan(STUDY_FACADE_INFILL.y0);
    const formerOutsideDoor = PLAN_ITEMS.find(i => i.id === 'Bočná výplň otvoru EAST-03')!;
    expect(formerOutsideDoor.meshes.every(m => crossShower.hideMesh(formerOutsideDoor, m))).toBe(true);
  });

  it('supports the plant partition on a solid pier and restores former jambs in both layers', () => {
    for (const layer of ['masonry', 'insulation']) {
      const sections = facade.filter(m => exteriorWallLayer(m) === layer);
      const count = (y: number, z: number) => sections.filter(m => {
        const r = crossPlacements.get(m.id)?.rect ?? m.rect;
        return y > r.y0 && y < r.y1 && z > m.z0 && z < m.z1;
      }).length;
      // The stock and preceding study had different cuts. Both now match the new wall.
      for (const [y, atWindowHeight] of [[6900, 1], [7380, 1], [7501, 1], [7503, 0],
        [7601, 0], [8003, 0], [8101, 0], [8103, 1], [8201, 1], [8352, 1], [8422, 1], [8492, 1], [8598, 1]]) {
        expect(count(y, 1900)).toBe(atWindowHeight);
        expect(count(y, 1749)).toBe(1);
        expect(count(y, 2501)).toBe(1);
      }
    }
    expect(office.meshes.map(m => crossPlacements.get(m.id))).toEqual(office.meshes.map(m => placements.get(m.id)));
    expect(HOUSE.facades.east.openings.find(o => o.id === 'EAST-02')!.startYmm).toBe(6801.5);
  });
});
