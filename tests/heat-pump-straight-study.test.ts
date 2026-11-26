import { describe, expect, it } from 'vitest';
import { STRAIGHT_STUDY as study } from '../lib/archive/heat-pump-straight-study';
import { STUDY_OFFICE_PARTITIONS, STUDY_ROOMS, STUDY_SHOWER_SHIFT_MM } from '../lib/archive/heat-pump-study';
import { rect } from '../lib/floor-plan-concept';
import { planItemsFor } from '../lib/plan-documentation';
import { ACTIVE_DESIGN } from '../lib/twin-design-selection';
import { BATHROOM_FITOUT, INTERIOR_DOORS, WC_FITOUT, type RectMm } from '../lib/twin-interior';

const overlaps = (a: RectMm, b: RectMm) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const contains = (a: RectMm, b: RectMm) => a.x0 <= b.x0 && a.x1 >= b.x1 && a.y0 <= b.y0 && a.y1 >= b.y1;
const size = (r: RectMm) => [r.x1 - r.x0, r.y1 - r.y0];

function doorSweepBounds(id: string) {
  const door = INTERIOR_DOORS.find(candidate => candidate.id === id)!;
  const inset = door.frameInsetMm ?? 60;
  const hinge = door.hinge === 1 ? door.startMm + door.widthMm - inset : door.startMm + inset;
  const x = door.wallSpanMm[1] + (door.hingeOffsetMm ?? 0);
  const end = hinge - door.hinge * door.leafWidthMm;
  return rect(x, Math.min(hinge, end), x + door.leafWidthMm, Math.max(hinge, end));
}

describe('straight heat-pump layout', () => {
  it('forms a single T-junction outside the office and leaves both service rooms rectangular', () => {
    const [bathWall, wcWall] = study.partitions;
    expect(study.partitions).toHaveLength(2);
    expect(bathWall).toEqual(rect(study.bathWest.x0, study.bathWest.y1, study.bathEast.x1, study.wcFloor.y0));
    expect(wcWall).toEqual(rect(study.wcFloor.x1, bathWall.y1, study.technicalFloor.x0, study.technicalFloor.y1));
    expect(study.areas.map(({ original, proposed }) => [original.toFixed(2), proposed.toFixed(2)])).toEqual([
      ['7.69', '8.08'], ['2.91', '2.64'], ['4.69', '4.70'],
    ]);
    expect(size(study.wcFloor)).toEqual([1649, 1600]);
    expect(size(study.technicalFloor)).toEqual([2939, 1600]);
    expect(study.rooms.find(room => room.number === '1.04')).toBe(STUDY_ROOMS.find(room => room.number === '1.04'));
    for (const room of study.rooms.filter(room => ['1.05', '1.06', '1.07'].includes(room.number))) {
      expect(room.rectsMm).toHaveLength(room.number === '1.05' ? 2 : 1);
      const otherFloors = study.rooms.filter(other => other !== room).flatMap(other => other.rectsMm);
      const obstacles = [...otherFloors, ...study.partitions, ...STUDY_OFFICE_PARTITIONS];
      expect(room.rectsMm.some(floor => obstacles.some(obstacle => overlaps(floor, obstacle)))).toBe(false);
    }
  });

  it('fits the opposite bathroom fixtures with a free entrance, loading area and walk-in shower', () => {
    const { basin, towelRail, laundry, shower, bathWest, bathEast, passageMm, towerSideMm } = study;
    const sweep = doorSweepBounds('DOOR-102-105');
    const loadingArea = rect(laundry.x0, laundry.y0 - 800, laundry.x1, laundry.y0);
    const turn = rect(laundry.x1, basin.y1, bathWest.x1, bathWest.y1);
    const showerApproach = { ...bathEast, x1: shower.x0 };
    const fixtures = [basin, towelRail, laundry];
    for (const [index, fixture] of fixtures.entries()) {
      expect(contains(bathWest, fixture)).toBe(true);
      expect([turn, showerApproach, sweep, loadingArea, ...fixtures.slice(index + 1)].some(r => overlaps(fixture, r))).toBe(false);
    }
    expect(contains(bathWest, loadingArea)).toBe(true);
    expect(overlaps(loadingArea, sweep)).toBe(false);
    expect(size(laundry)).toEqual([680, 700]);
    expect(laundry.y1).toBe(bathWest.y1);
    expect(laundry.y0 - basin.y1).toBe(1270);
    expect([size(turn)[0], size(showerApproach)[1]]).toEqual([towerSideMm, passageMm]);
    expect([towerSideMm, passageMm]).toEqual([1219, 1231]);
    expect([shower.y0, shower.y1, shower.x1]).toEqual([bathEast.y0, bathEast.y1, bathEast.x1]);
    expect(size(shower)[1] - study.showerScreenMm).toBe(831);
    const items = planItemsFor(ACTIVE_DESIGN.livingLayout, ACTIVE_DESIGN.heatingLayout);
    const window = items.find(item => item.id.includes('Bočná výplň otvoru EAST-02'))!;
    const shift = study.meshOffsetsY.get(window.id)!;
    expect(shift).toBe(STUDY_SHOWER_SHIFT_MM);
    expect(window.rect.y0 + shift).toBeGreaterThan(shower.y0);
    expect(window.rect.y1 + shift).toBeLessThan(shower.y1);
    const oldShower = items.find(item => item.id === `${BATHROOM_FITOUT.id}-WALK-IN-1250`)!;
    expect(oldShower.meshes.every(mesh => study.hideMesh(oldShower, mesh))).toBe(true);
  });

  it('keeps WC fixtures outside the door sweep and gives each technical item an accessible place', () => {
    const previousToilet = WC_FITOUT.toilet.footprintMm;
    const previousBasin = WC_FITOUT.basin.footprintMm;
    const dy = study.meshOffsetsY.get(`${WC_FITOUT.id}-WALL-HUNG-WC`)!;
    const dx = study.meshOffsetsX.get(`${WC_FITOUT.id}-COMPACT-BASIN`)!;
    const toilet = { ...previousToilet, y0: previousToilet.y0 + dy, y1: previousToilet.y1 + dy };
    const handBasin = { ...previousBasin, x0: previousBasin.x0 + dx, x1: previousBasin.x1 + dx };
    expect([dy, dx]).toEqual([200, -250]);
    expect(toilet.y0).toBe(study.wcFloor.y0);
    expect(handBasin.x1).toBe(study.wcFloor.x1);
    const sweep = doorSweepBounds('DOOR-102-106');
    expect([toilet, handBasin].every(fixture => contains(study.wcFloor, fixture) && !overlaps(fixture, sweep))).toBe(true);

    const door = INTERIOR_DOORS.find(candidate => candidate.id === 'DOOR-103-107')!;
    expect(door.swing).toBe(1);
    expect(door.wallSpanMm[0]).toBe(study.technicalFloor.y1);
    const center = door.startMm + door.widthMm / 2;
    const kitchenApproach = rect(center - 450, study.technicalFloor.y0, center + 450, study.technicalFloor.y1);
    const { serviceMm, reserveMm } = study.dhw;
    const fixtures = [reserveMm, ...study.equipment.map(item => item.rectMm)];
    for (const [index, fixture] of fixtures.entries()) {
      expect(contains(study.technicalFloor, fixture)).toBe(true);
      expect([kitchenApproach, serviceMm, ...fixtures.slice(index + 1)].some(r => overlaps(fixture, r))).toBe(false);
    }
    expect(contains(study.technicalFloor, kitchenApproach)).toBe(true);
    expect(contains(study.technicalFloor, serviceMm)).toBe(true);
    expect(size(reserveMm)).toEqual([750, 750]);
    expect(study.dhw.diameterMm).toBe(650);
    expect(size(serviceMm)[0]).toBe(900);
    expect(study.aisleMm).toBe(1699);
  });
});
