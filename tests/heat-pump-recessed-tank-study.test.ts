import { describe, expect, it } from 'vitest';
import { RECESSED_TANK_STUDY as study } from '../lib/archive/heat-pump-recessed-tank-study';
import { RECTANGULAR_BATH_STUDY as previous } from '../lib/archive/heat-pump-rectangular-bath-study';
import { area, rect } from '../lib/floor-plan-concept';
import type { RectMm } from '../lib/twin-interior';

const width = (r: RectMm) => r.x1 - r.x0;
const depth = (r: RectMm) => r.y1 - r.y0;
const overlaps = (a: RectMm, b: RectMm) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const intersection = (a: RectMm, b: RectMm) => rect(
  Math.max(a.x0, b.x0), Math.max(a.y0, b.y0), Math.min(a.x1, b.x1), Math.min(a.y1, b.y1),
);
function withinFloors(piece: RectMm, floors: RectMm[]) {
  const clipped = floors.filter(floor => overlaps(piece, floor)).map(floor => intersection(piece, floor));
  return Math.abs(area([piece]) - area(clipped)) < 1e-9;
}
const walls = [...study.partitions, ...study.hallPartitions, ...study.officePartitions];

describe('north-accessible boiler alcove between the bathroom laundry and shower', () => {
  it('matches the unchanged north/south reference walls and recomputes usable room areas around the bay', () => {
    expect(study.bathroom).toBe(previous.bathroom);
    expect(study.wcFloor.y0).toBe(previous.wcFloor.y0);
    expect(study.technicalFloor.y0).toBe(previous.technicalFloor.y0);
    expect(study.wcFloor.x1 - previous.wcFloor.x1).toBe(250);
    expect([width(study.wcFloor), depth(study.wcFloor)]).toEqual([1899, 1332]);
    expect([width(study.technicalFloor), depth(study.technicalFloor)]).toEqual([2689, 1332]);
    expect(study.wcBasin).toBe(previous.wcBasin);
    expect([study.wcCistern.x1, study.wcBowl.x1, study.wcApproachMm.x1]).toEqual([
      study.wcFloor.x1, study.wcCistern.x0, study.wcBowl.x0,
    ]);
    for (const id of ['1.04', '1.05', '1.06', '1.07']) {
      const room = study.rooms.find(candidate => candidate.number === id)!;
      expect(room.area).toBeCloseTo(area(room.rectsMm), 10);
      expect(room.rectsMm.some(floor => walls.some(wall => overlaps(floor, wall)))).toBe(false);
    }
    expect(study.rooms.filter(r => ['1.04', '1.05', '1.06', '1.07'].includes(r.number)).map(r => r.area.toFixed(2)))
      .toEqual(['15.40', '7.83', '2.53', '4.80']);
    expect(study.areas.map(row => row.original)).toEqual(previous.areas.map(row => row.proposed));
    const newCore = [...study.partitions, ...study.bathRects, ...study.technicalRects, study.wcFloor];
    const oldCore = [...previous.partitions, ...previous.bathRects, ...previous.technicalRects, previous.wcFloor];
    expect(newCore.some((piece, i) => newCore.slice(i + 1).some(other => overlaps(piece, other)))).toBe(false);
    expect(area(newCore)).toBeCloseTo(area(oldCore), 9);
    expect(study.doors).toBe(previous.doors);
    expect(study.meshOffsetsY).toBe(previous.meshOffsetsY);
  });

  it('backs the bay with an actual U and keeps service and removal entirely on the technical-room side', () => {
    const { tankBayFloorMm: bay, tankBaySouthMm: front, tankBayWestMm: west, showerWallMm: east, technicalFloor: main } = study;
    expect([width(bay), depth(bay), width(west), depth(front), width(east)]).toEqual([1350, 900, 139, 140, 120]);
    expect([west.x1, front.y1, east.x0, main.y0]).toEqual([bay.x0, bay.y0, bay.x1, bay.y1]);
    expect([west.y0, east.y0, west.y1, east.y1]).toEqual([front.y0, front.y0, main.y0, main.y0]);
    expect([study.shower.y1 - east.y0, depth(study.showerEntryMm)]).toEqual([900, 1088]);
    const { centerMm, diameterMm, reserveMm, serviceMm } = study.dhw;
    expect([diameterMm, width(reserveMm), depth(reserveMm), width(serviceMm), depth(serviceMm)]).toEqual([650, 750, 750, 600, 900]);
    expect(centerMm).toEqual({ x: 25700, y: 9010 });
    expect(serviceMm.y0).toBe(reserveMm.y1);
    expect(study.equipment).toBe(previous.equipment);
    const radius = diameterMm / 2;
    const doorCenter = study.techDoor.startMm + study.techDoor.widthMm / 2;
    // Move the cylinder north, across the free floor below the manifold, then through the kitchen doorway.
    const turnY = 10050;
    const transport = [
      rect(centerMm.x - radius, centerMm.y - radius, centerMm.x + radius, turnY + radius),
      rect(centerMm.x - radius, turnY - radius, doorCenter + radius, turnY + radius),
      rect(doorCenter - radius, turnY - radius, doorCenter + radius, main.y1),
    ];
    for (const piece of [reserveMm, serviceMm, ...transport]) {
      expect(withinFloors(piece, study.technicalRects)).toBe(true);
      expect([...study.equipment.map(item => item.rectMm), ...walls].some(other => overlaps(piece, other))).toBe(false);
    }
    expect(diameterMm).toBeLessThan(study.techDoor.leafWidthMm);
  });

  it('quantifies the photographed conflict at the west-facing stack instead of treating the vanity as loading space', () => {
    const { basin, vanityCabinetMm: vanity, basinCounterExtensionMm: extension, laundry, laundryLoadingMm: wanted } = study;
    expect([width(vanity), width(extension), width(basin), depth(basin)]).toEqual([850, 185, 1035, 480]);
    expect([vanity.x0, vanity.x1, extension.x1]).toEqual([study.bathroom.x0, extension.x0, basin.x1]);
    expect(study.cabinetModules.map(unit => unit.kind)).toEqual(['basin', 'laundry']);
    expect([width(laundry), depth(laundry), width(wanted), wanted.x1, laundry.x1]).toEqual([
      680, 700, 800, laundry.x0, study.tankBayWestMm.x0,
    ]);
    expect(study.towelRail).toBeNull();
    expect(study.laundryFaceGapMm).toBe(laundry.x0 - basin.x1);
    expect(study.laundryFaceGapMm).toBe(125);
    expect(intersection(wanted, basin)).toEqual(study.laundryCollisionMm);
    expect([width(study.laundryCollisionMm), depth(study.laundryCollisionMm)]).toEqual([675, 390]);
    expect(depth(laundry) - depth(study.laundryCollisionMm)).toBe(310);
    expect(withinFloors(laundry, study.bathRects)).toBe(true);
    expect(withinFloors(basin, study.bathRects)).toBe(true);
  });

  it('separates the vacant entrance route from the limited path beside a person using the relocated basin', () => {
    const clearStart = study.bathDoor.startMm + study.bathDoor.frameInsetMm;
    const clearEnd = clearStart + study.bathDoorClearMm;
    const fixed = [study.basin, study.laundry, study.laundryFillerMm, ...walls];
    for (const lane of study.routeRectsMm) {
      expect(withinFloors(lane, study.bathRects)).toBe(true);
      expect(fixed.some(item => overlaps(lane, item))).toBe(false);
    }
    const person = study.occupiedBasinMm;
    expect([width(person), depth(person), person.x0 - study.bathroom.x0]).toEqual([700, 650, 218]);
    expect(study.routeRectsMm.some(lane => overlaps(lane, person))).toBe(true);
    expect([person.y0 - clearStart, study.occupiedEntryStraightMm, study.occupiedAisleMm]).toEqual([513, 513, 858]);
    const path = study.occupiedRouteMm;
    expect(depth(path)).toBe(500);
    expect(path.x0).toBe(study.bathDoor.wallSpanMm[1]);
    expect(path.x1).toBeGreaterThan(study.showerEntryMm.x0);
    expect(path.y0 >= clearStart && path.y1 <= clearEnd && path.y1 <= study.showerEntryMm.y1).toBe(true);
    expect(withinFloors(path, study.bathRects)).toBe(true);
    expect([...fixed, person].some(item => overlaps(path, item))).toBe(false);
  });
});
