import { describe, expect, it } from 'vitest';
import { COURTYARD_STUDY as study } from '../lib/archive/heat-pump-courtyard-study';
import { GALLERY_STUDY as gallery } from '../lib/archive/heat-pump-gallery-study';
import { area, rect } from '../lib/floor-plan-concept';
import { planItemsFor } from '../lib/plan-documentation';
import { ACTIVE_DESIGN } from '../lib/twin-design-selection';
import { INTERIOR_DOORS, type RectMm } from '../lib/twin-interior';

const overlaps = (a: RectMm, b: RectMm) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const contains = (a: RectMm, b: RectMm) => a.x0 <= b.x0 && b.x1 <= a.x1 && a.y0 <= b.y0 && b.y1 <= a.y1;
const size = (r: RectMm) => [r.x1 - r.x0, r.y1 - r.y0];
const walls = [...study.partitions, ...study.officePartitions, ...study.hallPartitions];

describe('courtyard-side WC with the window shower opposite the bathroom entrance', () => {
  it('returns the WC to the original door and keeps the basin and pan outside the entire door swing', () => {
    const d = study.wcDoor;
    expect(d).toBe(INTERIOR_DOORS.find(door => door.id === 'DOOR-102-106'));
    expect(study.doors.filter(door => door.id === d.id)).toEqual([d]);
    expect([d.startMm, d.widthMm, d.leafWidthMm, d.hinge, d.swing]).toEqual([9866, 800, 700, 1, 1]);
    expect(study.corridorSavedMm).toBe(3164.5);
    const opening = rect(d.wallSpanMm[0], d.startMm, d.wallSpanMm[1], d.startMm + d.widthMm);
    expect(walls.some(wall => overlaps(opening, wall))).toBe(false);
    const hingeX = d.wallSpanMm[1] + d.hingeOffsetMm!;
    const hingeY = d.startMm + d.widthMm - (d.frameInsetMm ?? 60);
    const sweep = rect(hingeX, hingeY - d.leafWidthMm, hingeX + d.leafWidthMm, hingeY);
    expect(size(study.wcFloor)).toEqual([1649, 1140]);
    expect(size(study.wcApproachMm)).toEqual([1009, 600]);
    expect(size(study.wcBasin)).toEqual([400, 220]);
    for (const fixture of [study.wcBasin, study.wcCistern, study.wcBowl]) {
      expect(contains(study.wcFloor, fixture)).toBe(true);
      expect(overlaps(sweep, fixture) || overlaps(study.wcApproachMm, fixture)).toBe(false);
    }
  });

  it('keeps a 950 mm route from the open door to the wet floor with the vanity and tower in use', () => {
    const { routeMm: path, bathDoor: door, shower, showerEntryMm: entry, laundry, basin } = study;
    expect(study.bathDoorClearMm).toBe(1000);
    expect([door.startMm + door.frameInsetMm, door.startMm + door.widthMm - door.frameInsetMm]).toEqual([entry.y0, entry.y1]);
    expect(study.showerScreenSide).toBe('north');
    expect([entry.x0, entry.y0, entry.y1 + study.showerScreenMm]).toEqual([shower.x0, shower.y0, shower.y1]);
    expect([path.y0 - entry.y0, path.y1 - path.y0, entry.y1 - path.y1]).toEqual([25, 950, 25]);
    expect(path.x0).toBe(door.wallSpanMm[1]);
    expect(path.x1).toBeGreaterThan(shower.x0);
    expect(contains(study.bathRects[1], path)).toBe(true);
    const facilities = [basin, study.occupiedBasinMm, laundry, study.laundryLoadingMm, study.towelRail];
    const leafTravel = { ...study.parkedLeafMm, y1: study.closedLeafMm.y1 };
    expect(leafTravel.y0).toBeLessThan(door.startMm);
    expect(overlaps(study.closedLeafMm, path)).toBe(true);
    expect(overlaps(study.parkedLeafMm, path)).toBe(false);
    expect([...facilities, ...walls].some(r => overlaps(path, r) || overlaps(leafTravel, r))).toBe(false);
    expect(facilities.some((r, i) => facilities.slice(i + 1).some(other => overlaps(r, other)))).toBe(false);
    expect(study.occupiedBasinMm.y0).toBe(basin.y1);
    expect(study.laundryLoadingMm.x0).toBe(laundry.x1);
    for (const fixture of facilities) {
      const coverage = study.bathRects.filter(r => overlaps(fixture, r)).map(r => rect(
        Math.max(r.x0, fixture.x0), Math.max(r.y0, fixture.y0), Math.min(r.x1, fixture.x1), Math.min(r.y1, fixture.y1),
      ));
      expect(area(coverage)).toBeCloseTo(area([fixture]), 8);
    }
  });

  it('accounts for the new partitions while preserving the office, technical access, equipment and window', () => {
    for (const room of study.rooms.filter(r => ['1.04', '1.05', '1.06', '1.07'].includes(r.number))) {
      const otherFloors = study.rooms.filter(r => r.id !== room.id).flatMap(r => r.rectsMm);
      for (const [i, floor] of room.rectsMm.entries()) {
        expect([...otherFloors, ...room.rectsMm.slice(i + 1), ...walls].some(r => overlaps(r, floor))).toBe(false);
        expect(area([floor])).toBeGreaterThan(0);
      }
    }
    expect(walls.some((wall, index) => walls.slice(index + 1).some(other => overlaps(wall, other)))).toBe(false);
    const office = study.rooms.find(r => r.number === '1.04')!;
    expect(office).toBe(gallery.rooms.find(r => r.number === '1.04'));
    expect(office.area.toFixed(2)).toBe('15.45');
    expect(study.rooms.find(r => r.number === '1.07')).toBe(gallery.rooms.find(r => r.number === '1.07'));
    expect(study.techDoor).toBe(INTERIOR_DOORS.find(d => d.id === 'DOOR-103-107'));
    expect([study.dhw, study.equipment]).toEqual([gallery.dhw, gallery.equipment]);
    const items = planItemsFor(ACTIVE_DESIGN.livingLayout, ACTIVE_DESIGN.heatingLayout);
    const window = items.find(item => item.id === 'Bočná výplň otvoru EAST-02')!;
    const dy = study.meshOffsetsY.get(window.id)!;
    expect(window.rect.y0 + dy).toBeGreaterThan(study.shower.y0);
    expect(window.rect.y1 + dy).toBeLessThan(study.shower.y1);
    const infilledDoor = items.find(item => item.id === 'Bočná výplň otvoru EAST-03')!;
    expect(infilledDoor.meshes.every(mesh => study.hideMesh(infilledDoor, mesh))).toBe(true);
  });
});
