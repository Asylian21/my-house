import { describe, expect, it } from 'vitest';
import { CROSSWISE_SHOWER_STUDY as study } from '../lib/archive/heat-pump-crosswise-shower-study';
import { RECESSED_TANK_STUDY as previous } from '../lib/archive/heat-pump-recessed-tank-study';
import { CROSS_TECH_WINDOW, hidesFormerDoorLintel } from '../lib/archive/heat-pump-technical-window';
import { area, rect } from '../lib/floor-plan-concept';
import { PLAN_ITEMS } from '../lib/plan-documentation';
import type { RectMm } from '../lib/twin-interior';
import type { Point2Mm } from '../lib/twin-site';

const width = (r: RectMm) => r.x1 - r.x0;
const depth = (r: RectMm) => r.y1 - r.y0;
const overlaps = (a: RectMm, b: RectMm) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const contains = (a: RectMm, b: RectMm) => a.x0 <= b.x0 && b.x1 <= a.x1 && a.y0 <= b.y0 && b.y1 <= a.y1;
const walls = [...study.partitions, ...study.hallPartitions, ...study.officePartitions];

// For a segment and an axis-aligned rectangle, their separating axes are x, y
// and the segment normal. Also check the endpoint-to-corner axes for the round
// ends of the moving disk. A positive gap proves that separation in millimetres.
function sweptClearance(p: Point2Mm, q: Point2Mm, obstacle: RectMm) {
  const corners = [
    { x: obstacle.x0, y: obstacle.y0 }, { x: obstacle.x1, y: obstacle.y0 },
    { x: obstacle.x0, y: obstacle.y1 }, { x: obstacle.x1, y: obstacle.y1 },
  ];
  const axes = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: p.y - q.y, y: q.x - p.x }];
  for (const end of [p, q]) {
    for (const corner of corners) axes.push({ x: end.x - corner.x, y: end.y - corner.y });
  }
  let clearance = 0;
  for (const axis of axes) {
    const length = Math.hypot(axis.x, axis.y);
    if (length === 0) continue;
    const project = (point: Point2Mm) => (axis.x * point.x + axis.y * point.y) / length;
    const path = [project(p), project(q)];
    const box = corners.map(project);
    clearance = Math.max(clearance, Math.min(...path) - Math.max(...box), Math.min(...box) - Math.max(...path));
  }
  return clearance;
}

describe('crosswise window shower with a rectangular plant and a south-loading laundry tower', () => {
  it('accounts for the full core after displacing the WC and opening the former tank bay', () => {
    expect(study.partitions).toHaveLength(3);
    const [wcSouth, techSouth, wcDivider] = study.partitions;
    expect([wcSouth.y0, wcSouth.x1, techSouth.x0]).toEqual([previous.partitions[0].y0, study.wcFloor.x1, study.wcFloor.x1]);
    expect([wcDivider.y0, wcDivider.x1, wcDivider.y1]).toEqual([techSouth.y1, study.technicalFloor.x0, study.technicalFloor.y1]);
    expect([techSouth.x1, study.wcFloor.x1 - previous.wcFloor.x1]).toEqual([study.bathroom.x1, 430]);
    expect([width(study.wcFloor), depth(study.wcFloor)]).toEqual([2329, 1332]);
    expect([width(study.technicalFloor), depth(study.technicalFloor)]).toEqual([2259, 2220]);
    const core = [...study.partitions, ...study.technicalRects, study.wcFloor, ...study.bathRects];
    const oldCore = [...previous.partitions, ...previous.technicalRects, previous.wcFloor, ...previous.bathRects];
    expect(core.some((item, i) => core.slice(i + 1).some(other => overlaps(item, other)))).toBe(false);
    expect(area(core)).toBeCloseTo(area(oldCore), 9);
    expect(study.rooms.filter(r => ['1.04', '1.05', '1.06', '1.07'].includes(r.number)).map(r => r.area.toFixed(2)))
      .toEqual(['15.40', '7.15', '3.10', '5.01']);
    expect(study.areas.map(r => r.original)).toEqual(previous.areas.map(r => r.proposed));
    expect(study.doors).toBe(previous.doors);
    expect(study.officePartitions).toBe(previous.officePartitions);
    expect(study.wcBowl.x1).toBe(study.wcCistern.x0);
    expect(study.wcCistern.x1).toBe(study.wcFloor.x1);
  });

  it('places the two bowls on one axis while clearing the WC door and toilet approach', () => {
    const { wcBasin: basin, wcDoor: door, wcFloor: floor, wcApproachMm: approach } = study;
    expect([width(basin), depth(basin), basin.y0]).toEqual([600, 320, floor.y0]);
    expect((basin.x0 + basin.x1) / 2).toBe(study.basinBowlCenterMm.x);
    expect(basin.x0).toBe(23327);
    expect(study.basin.y1).toBe(study.partitions[0].y0);
    expect(basin.y0).toBe(study.partitions[0].y1);
    expect(contains(floor, basin)).toBe(true);
    expect([door.hinge, door.swing]).toEqual([1, 1]);
    const hingeY = door.startMm + door.widthMm - (door.frameInsetMm ?? 60);
    const leafSouthLimit = hingeY - door.leafWidthMm - 20;
    expect(leafSouthLimit - basin.y1).toBe(186);
    expect([approach.y0 - basin.y1, floor.y1 - basin.y1, study.wcBowl.x0 - basin.x1]).toEqual([142, 1012, 545]);
    expect([approach, study.wcCistern, study.wcBowl, ...walls].some(item => overlaps(item, basin))).toBe(false);
  });

  it('keeps the open entry and centred east window clear of the north-wall fittings', () => {
    const { shower, showerWindow: window, showerMixerMm: mixer, showerHeadMm: head, showerDrainMm: drain } = study;
    expect([width(shower), depth(shower), depth(study.showerEntryMm)]).toEqual([1700, 1100, 1100]);
    expect([study.showerEntryMm.x0, shower.y1, shower.x1]).toEqual([shower.x0, study.techSouthMm.y0, study.bathroom.x1]);
    expect(study.showerScreenMm).toBe(0);
    expect(contains(study.bathRects[0], shower)).toBe(true);
    expect([mixer.y, shower.x1 - mixer.x, mixer.x - study.showerEntryMm.x0]).toEqual([study.techSouthMm.y0, 450, 1250]);
    expect([head.x, mixer.y - head.y, study.showerHeadRadiusMm]).toEqual([mixer.x, 450, 90]);
    expect(contains(shower, rect(head.x - 325, head.y - 325, head.x + 325, head.y + 325))).toBe(true);
    expect([width(drain), depth(drain), (drain.x0 + drain.x1) / 2]).toEqual([560, 26, mixer.x]);
    expect([shower.y1 - (drain.y0 + drain.y1) / 2, shower.x1 - drain.x1]).toEqual([75, 170]);
    expect(contains(shower, drain)).toBe(true);
    const plantSide = rect(mixer.x - 150, study.techSouthMm.y1, mixer.x + 150, study.techSouthMm.y1 + 150);
    expect(contains(study.technicalFloor, plantSide)).toBe(true);
    expect([study.dhw.reserveMm, study.dhw.serviceMm, ...study.equipment.map(item => item.rectMm)]
      .some(item => overlaps(item, plantSide))).toBe(false);
    expect([window.startYmm - shower.y0, window.widthMm, shower.y1 - window.startYmm - window.widthMm]).toEqual([250, 600, 250]);
    expect(study.meshOffsetsY.get('Bočná výplň otvoru EAST-02')).toBe(window.shiftMm);
    expect(previous.meshOffsetsY.get('Bočná výplň otvoru EAST-02')).toBe(1200);
  });

  it('clears both use zones and the 900 mm entrance, measuring closed and actively loading conditions separately', () => {
    const { basin, occupiedBasinMm: person, laundry, laundryLoadingMm: loading, counterFillerMm: filler } = study;
    expect([width(basin), depth(basin), width(study.vanityTopMm)]).toEqual([1460, 480, 1570]);
    expect([study.basinBowlCenterMm.x - study.bathroom.x0, laundry.x0 - study.basinBowlCenterMm.x]).toEqual([785, 785]);
    expect([width(laundry), depth(laundry), laundry.y1]).toEqual([700, 680, basin.y1]);
    expect([width(filler), depth(filler), filler.x0, filler.x1]).toEqual([110, 480, basin.x1, laundry.x0]);
    expect([width(loading), depth(loading), loading.y1]).toEqual([700, 800, laundry.y0]);
    expect([width(person), depth(person), person.x0 - study.bathroom.x0]).toEqual([700, 650, 435]);
    expect([study.freeAisleMm, study.occupiedAisleMm, study.loadingAisleMm]).toEqual([1308, 858, 508]);
    const fixtures = [basin, filler, laundry, ...walls];
    expect([...fixtures, person].some(piece => overlaps(piece, loading))).toBe(false);
    const cases = [
      { lanes: study.idleRouteRectsMm, size: 800, obstacles: fixtures },
      { lanes: study.loadedRouteRectsMm, size: 480, obstacles: [...fixtures, person, loading] },
    ];
    for (const { lanes: [entry, landing, final], size, obstacles } of cases) {
      expect([entry.x0, depth(entry), width(landing), depth(final)]).toEqual([study.bathroom.x0, size, size, size]);
      for (const lane of [entry, final]) {
        expect(Math.min(landing.x1, lane.x1) - Math.max(landing.x0, lane.x0)).toBe(size);
        expect(Math.min(landing.y1, lane.y1) - Math.max(landing.y0, lane.y0)).toBe(size);
      }
      const doorStart = study.bathDoor.startMm + study.bathDoor.frameInsetMm;
      expect(doorStart <= entry.y0 && entry.y1 <= doorStart + study.bathDoorClearMm).toBe(true);
      expect(study.shower.y0 <= final.y0 && final.y1 <= study.shower.y1 && study.shower.x0 < final.x1).toBe(true);
      for (const lane of [entry, landing, final]) {
        expect(contains(study.bathroom, lane)).toBe(true);
        expect(obstacles.some(other => overlaps(lane, other))).toBe(false);
      }
    }
    expect(study.idleRouteRectsMm.some(lane => overlaps(lane, person))).toBe(true);
    expect(study.idleRouteRectsMm.some(lane => overlaps(lane, loading))).toBe(true);
  });

  it('sweeps the full 650 mm turn through the finished door and past the occupied central basin', () => {
    const { bathDoor: door, routeCenterlineMm: path, occupiedRouteWidthMm: diameter, occupiedBasinMm: person } = study;
    expect(diameter).toBe(650);
    expect(depth(study.routeMm)).toBe(diameter);
    const roughEnd = door.startMm + door.widthMm;
    const [west, east] = door.wallSpanMm;
    const jambs = [
      rect(west, door.startMm, east, door.startMm + door.frameInsetMm),
      rect(west, roughEnd - door.frameInsetMm, east, roughEnd),
    ];
    const blockers = [person, study.basin, study.counterFillerMm, study.laundry, ...walls, ...jambs];
    for (let i = 1; i < path.length; i++) {
      for (const blocker of blockers) {
        expect(sweptClearance(path[i - 1], path[i], blocker)).toBeGreaterThanOrEqual(diameter / 2);
      }
    }
    expect(sweptClearance(path[1], path[2], jambs[0])).toBeCloseTo(study.entryGapMm / 2, 6);
    expect(sweptClearance(path[1], path[2], person)).toBeCloseTo(study.entryGapMm / 2, 6);
    expect(study.entryGapMm).toBeCloseTo(Math.hypot(435, 513), 6);
    expect(study.entryGapMm).toBeLessThan(800);
    expect(path[0].x).toBe(west);
    const last = path.at(-1)!;
    expect([last.x - diameter / 2, last.y - diameter / 2, last.y + diameter / 2]).toEqual([
      study.shower.x0, study.routeMm.y0, study.routeMm.y1,
    ]);
    expect(last.y - diameter / 2 >= study.shower.y0 && last.y + diameter / 2 <= study.shower.y1).toBe(true);
  });

  it('fits the selected tank beside the rotated ventilation unit with separate access to the valves, filters and east window', () => {
    const { dhw, equipment, technicalFloor: plant, ventilationServiceMm, windowApproachMm } = study;
    const [heatPump, manifold, ventilation] = equipment.map(item => item.rectMm);
    expect([dhw.model, dhw.manufacturerCode, dhw.diameterMm, dhw.heightMm, dhw.capacityL])
      .toEqual(['Dražice OKC 125 NTR/HV', '1103706101', 524, 1067, 113]);
    expect(dhw.centerMm).toEqual({ x: 27148, y: 8946 });
    expect([width(dhw.bodyMm), depth(dhw.bodyMm), plant.x1 - dhw.bodyMm.x1, dhw.bodyMm.y0 - plant.y0])
      .toEqual([524, 524, 100, 192]);
    expect([width(dhw.reserveMm), depth(dhw.reserveMm), dhw.bodyMm.x0 - dhw.reserveMm.x0]).toEqual([600, 600, 38]);
    expect(contains(dhw.reserveMm, dhw.bodyMm)).toBe(true);
    expect([dhw.serviceSide, width(dhw.serviceMm), depth(dhw.serviceMm), dhw.serviceMm.y0]).toEqual(['north', 600, 800, dhw.reserveMm.y1]);
    expect(equipment.map(item => item.label)).toEqual(['TČ', 'Rozdeľovač', 'VZT']);
    expect([heatPump, manifold]).toEqual(previous.equipment.slice(0, 2).map(item => item.rectMm));
    expect([width(ventilation), depth(ventilation), ventilation.y0, dhw.bodyMm.x0 - ventilation.x1]).toEqual([650, 450, plant.y0, 266]);
    expect([width(ventilationServiceMm), depth(ventilationServiceMm), ventilationServiceMm.y0]).toEqual([650, 600, ventilation.y1]);
    expect([width(windowApproachMm), depth(windowApproachMm), heatPump.y0 - dhw.serviceMm.y1]).toEqual([600, 600, 24]);
    const sillWest = plant.x1 - 40;
    expect([sillWest - dhw.bodyMm.x1, sillWest - windowApproachMm.x1, CROSS_TECH_WINDOW.sillMm - dhw.heightMm]).toEqual([60, 20, 683]);
    const approachCentre = (windowApproachMm.y0 + windowApproachMm.y1) / 2;
    expect(approachCentre).toBeGreaterThan(CROSS_TECH_WINDOW.startYmm);
    expect(approachCentre).toBeLessThan(CROSS_TECH_WINDOW.startYmm + CROSS_TECH_WINDOW.widthMm);
    const solids = [heatPump, manifold, ventilation, dhw.reserveMm];
    expect([...solids, dhw.serviceMm, ventilationServiceMm, windowApproachMm].every(item => contains(plant, item))).toBe(true);
    expect(solids.some((piece, i) => solids.slice(i + 1).some(other => overlaps(piece, other)))).toBe(false);
    for (const pad of [dhw.serviceMm, ventilationServiceMm, windowApproachMm]) {
      expect([...solids, ...walls].some(piece => overlaps(piece, pad))).toBe(false);
    }
    const formerHead = PLAN_ITEMS.find(hidesFormerDoorLintel)!;
    expect(study.hideMesh(formerHead, formerHead.meshes[0])).toBe(true);
  });

  it('admits the bare upright tank through the existing kitchen door and around the fixed equipment', () => {
    const { dhw, equipment, techDoor: door, technicalFloor: plant } = study;
    const tank = dhw.centerMm;
    const radius = dhw.diameterMm / 2;
    const turnY = 9300;
    // The 3-D door shows 60 mm linings and a 40 mm leaf hinged on the east edge.
    // Moving the bare tank 10 mm west of centre clears the inside edge of the 90° open leaf.
    const jamb = door.frameInsetMm ?? 60;
    const clearWest = door.startMm + jamb;
    const clearEast = door.startMm + door.widthMm - jamb;
    const doorX = (clearWest + clearEast - 20) / 2;
    const transport = [
      rect(tank.x - radius, tank.y - radius, tank.x + radius, turnY + radius),
      rect(doorX - radius, turnY - radius, tank.x + radius, turnY + radius),
      rect(doorX - radius, turnY - radius, doorX + radius, plant.y1),
    ];
    for (const piece of transport) {
      expect(contains(plant, piece)).toBe(true);
      expect([...equipment.map(item => item.rectMm), ...walls].some(other => overlaps(piece, other))).toBe(false);
    }
    expect([door.hinge, door.swing, door.wallSpanMm[0]]).toEqual([1, 1, plant.y1]);
    expect([doorX - radius - clearWest, clearEast - 20 - (doorX + radius)]).toEqual([68, 68]);
    expect(transport[1].y0 - equipment[2].rectMm.y1).toBe(96);
    expect(transport[2].x0 - equipment[1].rectMm.x1).toBe(189);
  });
});
