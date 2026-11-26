import { describe, expect, it } from 'vitest';
import { GALLERY_STUDY as study } from '../lib/archive/heat-pump-gallery-study';
import { STRAIGHT_STUDY } from '../lib/archive/heat-pump-straight-study';
import { rect } from '../lib/floor-plan-concept';
import { planItemsFor } from '../lib/plan-documentation';
import { ACTIVE_DESIGN } from '../lib/twin-design-selection';
import { INTERIOR_DOORS, WC_FITOUT, type RectMm } from '../lib/twin-interior';

const overlaps = (a: RectMm, b: RectMm) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const contains = (a: RectMm, b: RectMm) => a.x0 <= b.x0 && b.x1 <= a.x1 && a.y0 <= b.y0 && b.y1 <= a.y1;
const size = (r: RectMm) => [r.x1 - r.x0, r.y1 - r.y0];
const walls = [...study.partitions, ...study.officePartitions, ...study.hallPartitions];

describe('bathroom with a separate wash area north of the route to the shower', () => {
  it('fits the four room floors between their actual walls and increases the office area', () => {
    expect(study.areas.map(row => [row.original.toFixed(2), row.proposed.toFixed(2)])).toEqual([
      ['8.08', '8.41'], ['2.64', '2.36'], ['4.70', '4.41'],
    ]);
    const office = study.rooms.find(r => r.number === '1.04')!;
    expect(office.area.toFixed(2)).toBe('15.45');
    expect(study.officeGain.toFixed(2)).toBe('3.32');
    expect(office.area - STRAIGHT_STUDY.rooms.find(r => r.number === '1.04')!.area).toBeCloseTo(.17835, 7);
    for (const room of study.rooms.filter(r => ['1.04', '1.05', '1.06', '1.07'].includes(r.number))) {
      const otherRooms = study.rooms.filter(r => r !== room).flatMap(r => r.rectsMm);
      for (const [index, floor] of room.rectsMm.entries()) {
        expect([...walls, ...otherRooms, ...room.rectsMm.slice(index + 1)].some(r => overlaps(r, floor))).toBe(false);
      }
    }
    expect(walls.some((wall, index) => walls.slice(index + 1).some(other => overlaps(wall, other)))).toBe(false);
  });

  it('preserves a straight 950 mm band from the open slider into the shower with the basin occupied', () => {
    const { routeMm: path, bathDoor: door, shower, parkedLeafMm, closedLeafMm } = study;
    const [, gallery, washBay] = study.bathRects;
    expect(contains(gallery, path)).toBe(true);
    expect(path.x0).toBe(door.wallSpanMm[1]);
    expect(path.x1 - shower.x0).toBe(400);
    const threshold = [door.startMm + door.frameInsetMm, door.startMm + door.widthMm - door.frameInsetMm];
    expect(threshold).toEqual([shower.y0 + study.showerScreenMm, shower.y1]);
    expect([path.y0 - threshold[0], path.y1 - path.y0, threshold[1] - path.y1]).toEqual([25, 950, 25]);
    expect(study.passageMm).toBe(1030);
    expect(study.bathDoorClearMm).toBe(1000);
    const equipment = [study.occupiedBasinMm, study.laundryLoadingMm, study.laundry, study.basin, study.towelRail];
    expect(size(study.occupiedBasinMm)).toEqual([700, 650]);
    expect(size(study.laundryLoadingMm)).toEqual([800, 680]);
    expect(equipment.every(piece => contains(washBay, piece))).toBe(true);
    expect(equipment.some((piece, index) => equipment.slice(index + 1).some(other => overlaps(piece, other)))).toBe(false);
    expect([...walls, ...equipment, parkedLeafMm].some(piece => overlaps(path, piece))).toBe(false);
    const slidingTravel = { ...closedLeafMm, y1: parkedLeafMm.y1 };
    expect([...walls, ...equipment].some(piece => overlaps(slidingTravel, piece))).toBe(false);
    expect(overlaps(closedLeafMm, path)).toBe(true);
    expect(study.laundry.x0 - parkedLeafMm.x1).toBe(70);
    const distanceToOffice = study.officePartitions.map(wall => Math.hypot(
      Math.max(wall.x0 - study.laundry.x1, study.laundry.x0 - wall.x1, 0),
      Math.max(wall.y0 - study.laundry.y1, study.laundry.y0 - wall.y1, 0),
    ));
    expect(Math.min(...distanceToOffice)).toBeGreaterThan(2450);
  });

  it('uses the old bathroom opening for WC, fills the old WC opening and keeps the kitchen door in place', () => {
    const oldBath = INTERIOR_DOORS.find(d => d.id === study.bathDoor.id)!;
    const oldWc = INTERIOR_DOORS.find(d => d.id === study.wcDoor.id)!;
    const door = study.wcDoor;
    expect([door.startMm, door.widthMm, door.hinge, door.swing]).toEqual([oldBath.startMm, oldBath.widthMm, oldBath.hinge, oldBath.swing]);
    expect(door.toRoomId).toBe('ROOM-1-06');
    expect(study.doors.find(d => d.id === study.techDoor.id)).toBe(INTERIOR_DOORS.find(d => d.id === 'DOOR-103-107'));
    expect(study.doors).toHaveLength(INTERIOR_DOORS.length);
    const oldOpening = rect(oldWc.wallSpanMm[0], oldWc.startMm, oldWc.wallSpanMm[1], oldWc.startMm + oldWc.widthMm);
    expect(study.hallPartitions.some(wall => contains(wall, oldOpening))).toBe(true);
    const hingeY = door.startMm + door.frameInsetMm!;
    const wcSweep = rect(door.wallSpanMm[1], hingeY, door.wallSpanMm[1] + door.leafWidthMm, hingeY + door.leafWidthMm);
    for (const fixture of [study.wcBasin, study.wcBowl, study.wcCistern]) {
      expect(contains(study.wcFloor, fixture)).toBe(true);
      expect(overlaps(wcSweep, fixture)).toBe(false);
    }
    expect(study.wcCistern.y1).toBe(study.wcFloor.y1);
    expect(study.wcBowl.y1).toBe(study.wcCistern.y0);
    const fixtures = [study.dhw.reserveMm, ...study.equipment.map(e => e.rectMm)];
    const approachCenter = study.techDoor.startMm + study.techDoor.widthMm / 2;
    const approach = rect(approachCenter - 450, study.technicalFloor.y0, approachCenter + 450, study.technicalFloor.y1);
    expect(contains(study.technicalFloor, study.dhw.serviceMm)).toBe(true);
    for (const [index, fixture] of fixtures.entries()) {
      expect(contains(study.technicalFloor, fixture)).toBe(true);
      expect([approach, study.dhw.serviceMm, ...fixtures.slice(index + 1)].some(other => overlaps(fixture, other))).toBe(false);
    }
    const items = planItemsFor(ACTIVE_DESIGN.livingLayout, ACTIVE_DESIGN.heatingLayout);
    for (const id of [`${WC_FITOUT.id}-WALL-HUNG-WC`, `${WC_FITOUT.id}-COMPACT-BASIN`, 'Vnútorná stena IW-SPINE-EAST-2', 'Vnútorná stena C-WC-DOOR-JAMB']) {
      const item = items.find(candidate => candidate.id === id)!;
      expect(item.meshes.every(mesh => study.hideMesh(item, mesh))).toBe(true);
    }
    const window = items.find(candidate => candidate.id === 'Bočná výplň otvoru EAST-02')!;
    const dy = study.meshOffsetsY.get(window.id)!;
    expect(window.rect.y0 + dy).toBeGreaterThan(study.shower.y0);
    expect(window.rect.y1 + dy).toBeLessThan(study.shower.y1);
  });
});
