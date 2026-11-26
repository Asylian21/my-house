import { describe, expect, it } from 'vitest';
import { NICHE_SERVICE_WALL_STUDY as study } from '../lib/archive/heat-pump-niche-study';
import { COMPACT_SERVICE_WALL_STUDY as compact } from '../lib/archive/heat-pump-service-wall-study';
import { area, rect } from '../lib/floor-plan-concept';
import type { RectMm } from '../lib/twin-interior';

const width = (r: RectMm) => r.x1 - r.x0;
const depth = (r: RectMm) => r.y1 - r.y0;
const overlaps = (a: RectMm, b: RectMm) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
function areaOnFloor(item: RectMm, floors: RectMm[]) {
  return area(floors.filter(floor => overlaps(floor, item)).map(floor => rect(
    Math.max(item.x0, floor.x0), Math.max(item.y0, floor.y0),
    Math.min(item.x1, floor.x1), Math.min(item.y1, floor.y1),
  )));
}
const walls = [...study.hallPartitions, ...study.officePartitions, ...study.partitions];

describe('laundry in the old WC recess with a basin beside the window shower', () => {
  it('straightens the wall below the WC and the hall face of the enlarged office', () => {
    const [wcWall, basinWall, wetReturn, showerWall] = study.partitions;
    expect([wcWall.x1, wcWall.y0, wcWall.y1]).toEqual([basinWall.x0, basinWall.y0, basinWall.y1]);
    expect([basinWall.x1, basinWall.y1, wetReturn.x1, wetReturn.y0]).toEqual([
      wetReturn.x0, wetReturn.y1, study.shower.x0, showerWall.y0,
    ]);
    expect(wetReturn.x1).toBe(showerWall.x0);
    expect(study.officePartitions[0].x0).toBe(study.officeExtension.x0);
    expect(study.bathRects.every(floor => floor.x0 === study.officeExtension.x0)).toBe(true);
    expect(study.rooms.filter(r => ['1.04', '1.05', '1.06', '1.07'].includes(r.number)).map(r => r.area.toFixed(2)))
      .toEqual(['16.29', '8.80', '1.88', '3.79']);
    expect(study.areas.map(r => r.original)).toEqual(compact.areas.map(r => r.proposed));
    const floors = study.rooms.flatMap(room => room.rectsMm);
    expect(floors.some(floor => walls.some(wall => overlaps(floor, wall)))).toBe(false);
    expect(walls.some((wall, i) => walls.slice(i + 1).some(other => overlaps(wall, other)))).toBe(false);
    const changedFloors = [...study.bathRects, ...study.technicalRects];
    expect(changedFloors.some((floor, i) => changedFloors.slice(i + 1).some(other => overlaps(floor, other)))).toBe(false);
  });

  it('keeps the 800 mm shower route usable while the west-facing tower and south-facing basin are in use', () => {
    const { laundry, laundryLoadingMm: loading, basin, occupiedBasinMm: user, routeMm: path } = study;
    expect([width(laundry), depth(laundry), laundry.x1, laundry.y1]).toEqual([680, 680, compact.partitions[0].x1, compact.partitions[0].y0]);
    expect([loading.x1, width(loading), loading.x0 - path.x0]).toEqual([laundry.x0, 800, 110]);
    expect([width(basin), depth(basin), basin.y1, study.shower.x0 - basin.x1]).toEqual([1100, 450, study.partitions[1].y0, 171]);
    expect([width(user), depth(user), user.y1, user.y0 - study.shower.y0]).toEqual([700, 650, basin.y0, 890]);
    expect([depth(path), user.y0 - path.y1, path.x0, study.bathDoorClearMm, depth(study.showerEntryMm)])
      .toEqual([800, 25, study.bathDoor.wallSpanMm[1], 900, 900]);
    expect(path.y0 >= study.showerEntryMm.y0 && path.y1 <= study.showerEntryMm.y1 && path.x1 > study.shower.x0).toBe(true);
    const occupied = [laundry, loading, basin, user, study.towelRail, path];
    occupied.forEach((item, i) => {
      expect(areaOnFloor(item, study.bathRects)).toBeCloseTo(area([item]), 10);
      expect(occupied.slice(i + 1).some(other => overlaps(item, other))).toBe(false);
    });
    expect(study.shower).toBe(compact.shower);
  });

  it('keeps the open leaf entirely inside a 203 mm pocket with a continuous outer face', () => {
    const { bathDoor: door, parkedLeafMm: open, closedLeafMm: closed, pocketMm: pocket } = study;
    expect(door.motion).toBe('POCKET_SLIDING');
    expect([door.wallSpanMm[1] - door.wallSpanMm[0], door.widthMm - 2 * door.frameInsetMm]).toEqual([203, 900]);
    expect([open.y0, open.y1, open.y0 - closed.y0]).toEqual([8422, 9402, door.pocketTravelMm]);
    expect([open.x0 - pocket.x0, pocket.x1 - open.x1, pocket.y1 - open.y1]).toEqual([12, 12, 10]);
    expect(open.y0).toBe(pocket.y0);
    const travel = { ...closed, y1: open.y1 };
    expect(walls.some(wall => overlaps(wall, travel))).toBe(false);
    expect(study.routeMm.x0 - open.x1).toBeGreaterThan(0);
    expect(study.wcDoor.startMm - pocket.y1).toBeGreaterThan(400);
    expect(study.doors.find(d => d.id === door.id)).toBe(door);
  });

  it('fits the fixed kitchen door, separate cylinder and usable plant service areas in the stepped floor', () => {
    const { dhw, equipment, technicalRects, techDoor } = study;
    const [heatPump, manifold, ventilation] = equipment;
    expect([heatPump, ventilation, study.wcDoor, techDoor]).toEqual([
      compact.equipment[0], compact.equipment[2], compact.wcDoor, compact.techDoor,
    ]);
    expect([dhw.diameterMm, width(dhw.serviceMm), depth(dhw.serviceMm)]).toEqual([650, 900, 600]);
    expect(ventilation.rectMm.x0 - technicalRects[1].x0).toBe(769);
    expect(width(manifold.rectMm)).toBe(depth(compact.equipment[1].rectMm));
    expect(manifold.rectMm.x1).toBeLessThan(techDoor.startMm);
    const manifoldService = { ...manifold.rectMm, y0: manifold.rectMm.y0 - 650, y1: manifold.rectMm.y0 };
    const equipmentReserves = [dhw.reserveMm, ...equipment.map(item => item.rectMm)];
    for (const item of [...equipmentReserves, dhw.serviceMm, manifoldService]) {
      expect(areaOnFloor(item, technicalRects)).toBeCloseTo(area([item]), 10);
      expect(equipmentReserves.some(other => other !== item && overlaps(item, other))).toBe(false);
    }
    expect(study.meshOffsetsY.get('Bočná výplň otvoru EAST-02')).toBe(compact.meshOffsetsY.get('Bočná výplň otvoru EAST-02'));
  });
});
