import { describe, expect, it } from 'vitest';
import { NICHE_SERVICE_WALL_STUDY as niche } from '../lib/archive/heat-pump-niche-study';
import { RECTANGULAR_BATH_STUDY as study } from '../lib/archive/heat-pump-rectangular-bath-study';
import { area } from '../lib/floor-plan-concept';
import { HOUSE } from '../lib/twin-active-house';
import { OFFICE_FITOUT, type RectMm } from '../lib/twin-interior';

const width = (r: RectMm) => r.x1 - r.x0;
const depth = (r: RectMm) => r.y1 - r.y0;
const overlaps = (a: RectMm, b: RectMm) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const contains = (a: RectMm, b: RectMm) => a.x0 <= b.x0 && b.x1 <= a.x1 && a.y0 <= b.y0 && b.y1 <= a.y1;
const walls = [...study.partitions, ...study.hallPartitions, ...study.officePartitions];

describe('rectangular bathroom with an entrance vanity and a side-loading laundry tower', () => {
  it('keeps rectangular room boundaries and deducts the full shower partition from the usable floor', () => {
    const [wcWall, plantWall, divider] = study.partitions;
    expect([wcWall.y0, wcWall.y1, wcWall.x1]).toEqual([plantWall.y0, plantWall.y1, plantWall.x0]);
    expect([wcWall.x0, plantWall.x1, divider.y0]).toEqual([study.bathroom.x0, study.bathroom.x1, wcWall.y1]);
    const serviceRooms = study.rooms.filter(room => ['1.05', '1.06', '1.07'].includes(room.number));
    expect(serviceRooms.map(room => room.rectsMm)).toEqual([study.bathRects, [study.wcFloor], [study.technicalFloor]]);
    expect(serviceRooms.map(room => room.area.toFixed(2))).toEqual(['9.17', '2.20', '3.91']);
    expect(area(study.bathRects) + area([study.showerWallMm])).toBeCloseTo(area([study.bathroom]), 10);
    expect(study.bathRects.every(floor => contains(study.bathroom, floor))).toBe(true);
    expect(study.bathRects.some((floor, i) => study.bathRects.slice(i + 1).some(other => overlaps(floor, other)))).toBe(false);
    expect(study.areas.every(row => row.proposed > row.original)).toBe(true);
    expect(study.rooms.find(r => r.number === '1.04')!.area.toFixed(2)).toBe('15.40');
    expect(depth(study.officeExtension)).toBe(depth(niche.officeExtension) - 190);
    expect([study.officePartitions[0].y0, study.officePartitions[0].y1]).toEqual([study.officeExtension.y1, study.bathroom.y0]);
    expect(study.meshOffsetsX.get(`${OFFICE_FITOUT.id}-WHITEBOARD`)).toBe(-1850);
    expect(study.meshOffsetsY.get(`${OFFICE_FITOUT.id}-WHITEBOARD`)).toBe(700);
    expect(study.rooms.flatMap(room => room.rectsMm).some(floor => walls.some(wall => overlaps(floor, wall)))).toBe(false);
    expect(walls.some((wall, index) => walls.slice(index + 1).some(other => overlaps(wall, other)))).toBe(false);
    expect(study.wcDoor).toBe(niche.wcDoor);
    expect(study.techDoor).toBe(niche.techDoor);
    expect(study.wcBasin.y0).toBe(study.wcFloor.y0);
  });

  it('places the off-centre basin near the entrance and opens the tower west into a separate towel bay', () => {
    const { basin, laundry, occupiedBasinMm: person, laundryLoadingMm: loading, openBayMm: bay } = study;
    expect(study.cabinetModules.map(m => m.kind)).toEqual(['basin', 'laundry']);
    expect([basin.x0, width(basin), depth(basin)]).toEqual([study.bathroom.x0, 1600, 480]);
    expect(study.basinBowlCenterMm.x).toBe((person.x0 + person.x1) / 2);
    expect(person.x0 - study.bathroom.x0).toBe(970);
    expect([depth(laundry), width(laundry), laundry.x1]).toEqual([700, 680, study.showerWallMm.x0]);
    expect([depth(study.laundryFillerMm), study.laundryFillerMm.y1]).toEqual([90, study.bathroom.y1]);
    expect([width(bay), bay.x0, bay.x1]).toEqual([1049, basin.x1, laundry.x0]);
    expect(study.cabinetModules.every(m => !overlaps(m.rectMm, bay))).toBe(true);
    expect(contains(bay, study.towelRail)).toBe(true);
    expect(contains(bay, loading)).toBe(true);
    expect([width(loading), depth(loading), loading.x1]).toEqual([800, 700, laundry.x0]);
    expect(study.towelRail.y0 - loading.y1).toBe(20);
    expect([width(person), depth(person), person.y1]).toEqual([700, 650, basin.y0]);
    expect([study.freeAisleMm, study.occupiedAisleMm, study.loadingAisleMm]).toEqual([1198, 858, 1198]);
    for (const [use, bypass] of [[person, study.basinBypassMm], [loading, study.laundryBypassMm]]) {
      expect([bypass.x0, bypass.x1, bypass.y0, bypass.y1]).toEqual([use.x0, use.x1, study.bathroom.y0, use.y0]);
      expect([study.towelRail, basin, laundry, study.laundryFillerMm, ...walls].some(piece => overlaps(piece, use) || overlaps(piece, bypass))).toBe(false);
    }
    expect(overlaps(person, loading)).toBe(false);
  });

  it('preserves the 900 mm door and its concealed northern pocket', () => {
    const { bathDoor: door, pocketMm: pocket, parkedLeafMm: open, closedLeafMm: closed } = study;
    expect(door.startMm - niche.bathDoor.startMm).toBe(100);
    expect([door.widthMm, door.wallSpanMm, door.leafWidthMm, door.motion]).toEqual([
      niche.bathDoor.widthMm, niche.bathDoor.wallSpanMm, niche.bathDoor.leafWidthMm, 'POCKET_SLIDING',
    ]);
    expect([pocket.y0 - niche.pocketMm.y0, pocket.y1 - niche.pocketMm.y1]).toEqual([100, 100]);
    expect(pocket.y1).toBeGreaterThan(study.wcFloor.y0);
    expect(contains(pocket, open)).toBe(true);
    const travel = { ...closed, y1: open.y1 };
    expect(walls.some(wall => overlaps(wall, travel))).toBe(false);
    expect(overlaps(travel, study.wcFloor)).toBe(false);
    const clearStart = door.startMm + door.frameInsetMm;
    const clearEnd = door.startMm + door.widthMm - door.frameInsetMm;
    expect([clearEnd - clearStart, study.basin.y0 - clearEnd]).toEqual([900, 263]);
    expect(study.routeRectsMm[0].y0 >= clearStart && study.routeRectsMm[0].y1 <= clearEnd).toBe(true);
  });

  it('connects the doorway to the window shower with an 800 mm route during simultaneous basin and washer use', () => {
    const [entry, landing, passage] = study.routeRectsMm;
    expect([entry.x0, depth(entry), width(landing), depth(passage)]).toEqual([study.bathroom.x0, 800, 800, 800]);
    for (const connectingLane of [entry, passage]) {
      const commonWidth = Math.min(landing.x1, connectingLane.x1) - Math.max(landing.x0, connectingLane.x0);
      const commonDepth = Math.min(landing.y1, connectingLane.y1) - Math.max(landing.y0, connectingLane.y0);
      expect([commonWidth, commonDepth]).toEqual([800, 800]);
    }
    const blockers = [
      study.basin, study.occupiedBasinMm, study.laundry, study.laundryLoadingMm, study.laundryFillerMm, study.towelRail, ...walls,
    ];
    study.routeRectsMm.forEach(rectangle => {
      expect(contains(study.bathroom, rectangle)).toBe(true);
      expect(blockers.some(piece => overlaps(piece, rectangle))).toBe(false);
    });
    expect(study.routeMm).toBe(passage);
    expect([width(study.showerWallMm), depth(study.showerWallMm)]).toEqual([120, 920]);
    expect(study.partitions).toContain(study.showerWallMm);
    expect([study.showerWallMm.x1, study.showerWallMm.y0, study.showerWallMm.y1]).toEqual([
      study.shower.x0, study.showerEntryMm.y1, study.shower.y1,
    ]);
    expect([depth(study.showerEntryMm), study.showerScreenMm]).toEqual([1068, 0]);
    expect(study.showerEntryMm.y0 <= passage.y0 && passage.y1 <= study.showerEntryMm.y1 && passage.x1 > study.shower.x0).toBe(true);
    const window = HOUSE.facades.east.openings.find(o => o.id === 'EAST-02')!;
    const windowStart = window.startYmm + study.meshOffsetsY.get('Bočná výplň otvoru EAST-02')!;
    expect(study.shower.y0 < windowStart && windowStart + window.widthMm < study.shower.y1).toBe(true);
  });

  it('keeps the independent hot water cylinder, equipment and service zones within the straightened plant', () => {
    const { technicalFloor: floor, dhw, equipment } = study;
    const [heatPump, manifold, ventilation] = equipment;
    const reserves = [dhw.reserveMm, ...equipment.map(e => e.rectMm)];
    const manifoldAccess = { ...manifold.rectMm, y0: manifold.rectMm.y0 - 650, y1: manifold.rectMm.y0 };
    for (const part of [...reserves, dhw.serviceMm, manifoldAccess]) {
      expect(contains(floor, part)).toBe(true);
      expect(reserves.some(other => other !== part && overlaps(part, other))).toBe(false);
    }
    expect([dhw.diameterMm, width(dhw.serviceMm), depth(dhw.serviceMm)]).toEqual([650, 900, 600]);
    expect(heatPump.rectMm.y0 - ventilation.rectMm.y1).toBe(20);
    expect(ventilation.rectMm.y0 - floor.y0).toBe(20);
  });
});
