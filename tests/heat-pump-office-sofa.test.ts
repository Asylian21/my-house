import { describe, expect, it } from 'vitest';
import { area, rect } from '../lib/floor-plan-concept';
import { OFFICE_STORAGE_BED as bed, OFFICE_SOFA as sofa } from '../lib/archive/heat-pump-office-sofa';
import { RECTANGULAR_BATH_STUDY as rectangular } from '../lib/archive/heat-pump-rectangular-bath-study';
import { OFFICE_WINDOW_MESH_OVERRIDES } from '../lib/archive/heat-pump-office-window';
import { COMPACT_SERVICE_WALL_STUDY as study } from '../lib/archive/heat-pump-service-wall-study';
import { planItemsFor } from '../lib/plan-documentation';
import { ACTIVE_DESIGN } from '../lib/twin-design-selection';
import { OFFICE_FITOUT, type RectMm } from '../lib/twin-interior';

const office = study.rooms.find(room => room.number === '1.04')!;
const door = study.doors.find(d => d.id === 'DOOR-102-104')!;
const items = planItemsFor(ACTIVE_DESIGN.livingLayout, ACTIVE_DESIGN.heatingLayout);
const board = items.find(i => i.id === `${OFFICE_FITOUT.id}-WHITEBOARD`)!;
const boardOffset = study.meshOffsetsY.get(board.id)!;
const cabinet = items.find(i => i.id === `${OFFICE_FITOUT.id}-CABINET`)!.rect;
const fittings = [
  OFFICE_FITOUT.desk.footprintMm, OFFICE_FITOUT.chair.footprintMm, OFFICE_FITOUT.cabinet.footprintMm,
  cabinet,
  items.find(i => i.id === 'Výplň otvoru FRONT-07')!.rect, items.find(i => i.id === 'Bočná výplň otvoru EAST-01')!.rect,
  { ...board.rect, y0: board.rect.y0 + boardOffset, y1: board.rect.y1 + boardOffset },
];
const overlaps = (a: RectMm, b: RectMm) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

function segmentClearance([ax, ay]: number[], [bx, by]: number[], obstacles: RectMm[]) {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay));
  let clearance = Infinity;
  for (let j = 0; j <= steps; j++) {
    const x = ax + (bx - ax) * j / steps;
    const y = ay + (by - ay) * j / steps;
    for (const r of obstacles) clearance = Math.min(clearance, Math.hypot(
      Math.max(r.x0 - x, x - r.x1, 0), Math.max(r.y0 - y, y - r.y1, 0),
    ));
  }
  // Samples are at most 1 mm apart, so each intermediate centre lies within 0.5 mm of a sample.
  return clearance - 0.5;
}

describe('office sofa bed', () => {
  it('fits the reference sofa, bed and space behind the back within the office and clear of its fittings', () => {
    const { foldedMm: folded, openMm: bed } = sofa;
    expect([folded.x1 - folded.x0, folded.y1 - folded.y0, bed.x1 - bed.x0, bed.y1 - bed.y0]).toEqual([2000, 970, 2000, 1400]);
    expect([bed.x0, bed.x1, bed.y0]).toEqual([folded.x0, folded.x1, folded.y0]);
    expect(bed.y1 - folded.y1).toBe(430);
    const pivotPlane = (door.wallSpanMm[0] + door.wallSpanMm[1]) / 2;
    const doorSweep = rect(pivotPlane, door.startMm, pivotPlane + door.leafWidthMm, door.startMm + door.leafWidthMm);
    expect([doorSweep, ...fittings, ...study.officePartitions, ...study.hallPartitions].some(r => overlaps(bed, r))).toBe(false);
    const pieces = office.rectsMm.filter(floor => overlaps(floor, bed)).map(floor => rect(
      Math.max(floor.x0, bed.x0), Math.max(floor.y0, bed.y0), Math.min(floor.x1, bed.x1), Math.min(floor.y1, bed.y1),
    ));
    expect(area(pieces)).toBeCloseTo(area([bed]), 8);
    expect(sofa.chairGapMm).toBe(906);
    expect(sofa.eastWallGapMm).toBe(640);
    expect(sofa.dayBoardGapMm).toBe(559.5);
  });

  it('keeps a connected 800 mm passage past the open door to the long bedside, and 700 mm to the east window', () => {
    const pivotPlane = (door.wallSpanMm[0] + door.wallSpanMm[1]) / 2;
    const openLeaf = rect(pivotPlane, door.startMm, pivotPlane + door.leafWidthMm, door.startMm + 20);
    const entryPartitions = ['C-ENTRY-OFFICE-EAST', 'C-ENTRY-OFFICE-RETURN'].map(id =>
      items.find(item => item.id === `Vnútorná stena ${id}`)!.rect,
    );
    const obstacles = [openLeaf, ...fittings, ...entryPartitions, ...study.hallPartitions, ...study.officePartitions, sofa.openMm];
    // The last leg serves the window. At the desk corner the route turns diagonally
    // between the desktop and the southwest corner of the lowered bed.
    const path = [[23242, 5890], [24053, 5889], [24772, 5262], [26200, 5262], [26800, 5323], [27000, 5333]];
    for (let i = 1; i < path.length; i++) {
      expect(segmentClearance(path[i - 1], path[i], obstacles)).toBeGreaterThanOrEqual(i <= 3 ? 400 : 350);
    }
    expect(path[0][1] - door.startMm).toBeGreaterThan(400);
    expect(door.startMm + door.widthMm - path[0][1]).toBeGreaterThan(400);
  });
});

describe('fixed ASKO Junior storage bed in the northeast office corner', () => {
  const { frameMm: frame, mattressMm: mattress, drawerOpenMm: drawer, tableOpenMm: table } = bed;
  const wall = rectangular.officePartitions[0];
  const windowParts = items.find(i => i.id === 'Bočná výplň otvoru EAST-01')!.meshes.map(mesh => ({
    ...mesh, rect: OFFICE_WINDOW_MESH_OVERRIDES.get(mesh.id)!.rect,
  }));
  const currentDoor = rectangular.doors.find(d => d.id === door.id)!;
  const plane = (currentDoor.wallSpanMm[0] + currentDoor.wallSpanMm[1]) / 2;
  const doorLeaf = rect(plane, currentDoor.startMm, plane + currentDoor.leafWidthMm, currentDoor.startMm + 20);
  const obstacles = [OFFICE_FITOUT.desk.footprintMm, OFFICE_FITOUT.chair.footprintMm, cabinet, doorLeaf,
    ...windowParts.filter(m => m.z0 < bed.heightMm).map(m => m.rect),
    ...rectangular.hallPartitions, ...rectangular.officePartitions,
    ...items.filter(i => ['Vnútorná stena C-ENTRY-OFFICE-EAST', 'Vnútorná stena C-ENTRY-OFFICE-RETURN'].includes(i.id)).map(i => i.rect),
  ];

  it('uses the fixed frame and mattress from article 4592752.4, with independently movable storage below', () => {
    expect(bed.article).toBe('4592752.4');
    expect([wall.x1 - frame.x1, wall.y0 - frame.y1]).toEqual([50, 15]);
    expect([frame.x1 - frame.x0, frame.y1 - frame.y0, bed.heightMm]).toEqual([2045, 1250, 855]);
    expect([mattress.x1 - mattress.x0, mattress.y1 - mattress.y0]).toEqual([2000, 1200]);
    expect([drawer.x1 - drawer.x0, table.x1 - table.x0]).toEqual([1165, 405]);
    expect([frame.y0 - drawer.y0, frame.y0 - table.y0]).toEqual([815, 425]);
    expect([drawer.y1, table.y1]).toEqual([frame.y0, frame.y0]);
    expect(drawer.x1).toBeLessThan(table.x0);
    expect(table.x1).toBeLessThan(frame.x1);
    expect(mattress.x0).toBeGreaterThan(frame.x0);
    expect(mattress.x1).toBeLessThan(frame.x1);
    expect(mattress.y0).toBeGreaterThan(frame.y0);
    expect(mattress.y1).toBeLessThan(frame.y1);
  });

  it('fits the bed and both fully drawn storage pieces around the actual cabinet, desk, chair and door swing', () => {
    const officeFloors = rectangular.rooms.find(room => room.number === '1.04')!.rectsMm;
    const doorSweep = { ...doorLeaf, y1: doorLeaf.y0 + currentDoor.leafWidthMm };
    for (const footprint of [frame, drawer, table]) {
      expect([...obstacles, doorSweep].some(r => overlaps(footprint, r))).toBe(false);
      const coverage = officeFloors.filter(r => overlaps(r, footprint)).map(r => rect(
        Math.max(r.x0, footprint.x0), Math.max(r.y0, footprint.y0), Math.min(r.x1, footprint.x1), Math.min(r.y1, footprint.y1),
      ));
      expect(area(coverage)).toBeCloseTo(area([footprint]), 8);
    }
    expect(bed.chairGapMm).toBe(1007);
    expect([bed.cabinetGapMm, bed.drawerCabinetGapMm, bed.tableCabinetGapMm]).toEqual([834.5, 19.5, 409.5]);
    expect(drawer.x1).toBeGreaterThan(cabinet.x0);
    expect(drawer.y0 - cabinet.y1).toBe(bed.drawerCabinetGapMm);
  });

  it('clears the east window sill, curtains and the adjacent office board', () => {
    const sill = windowParts.find(m => m.name.endsWith('vnútorný parapet'))!;
    expect(sill.rect.x0 - frame.x1).toBe(10);
    expect(sill.z0 - bed.heightMm).toBe(7);
    const overhead = windowParts.filter(m => overlaps(frame, m.rect));
    expect(overhead.length).toBeGreaterThan(0);
    expect(overhead.every(m => m.z0 > bed.heightMm)).toBe(true);
    const boardEnd = board.rect.x1 + rectangular.meshOffsetsX.get(board.id)!;
    expect(frame.x0 - boardEnd).toBeGreaterThan(300);
  });

  it('maintains an 800 mm route to the foot with storage extended, and to the side window with storage parked', () => {
    const entry = [23242, 5890];
    expect(segmentClearance(entry, [24995, 5800], [...obstacles, frame, drawer, table])).toBeGreaterThanOrEqual(400);
    const closed = [entry, [24053, 5889], [24772, 5262], [26000, 5380], [26950, 5380]];
    for (let i = 1; i < closed.length; i++) {
      expect(segmentClearance(closed[i - 1], closed[i], [...obstacles, frame])).toBeGreaterThanOrEqual(400);
    }
  });
});
