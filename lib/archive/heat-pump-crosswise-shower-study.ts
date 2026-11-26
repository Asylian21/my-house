import { area, rect } from '../floor-plan-concept';
import { unionBounds, type PlanItem, type PlanMesh } from '../plan-documentation';
import type { RectMm } from '../twin-interior';
import { CROSS_SHOWER_DEPTH_MM, CROSS_SHOWER_WINDOW } from './heat-pump-office-window';
import { RECESSED_TANK_STUDY as previous } from './heat-pump-recessed-tank-study';
import { CROSS_TECH_WINDOW, hidesFormerDoorLintel } from './heat-pump-technical-window';

const { bathroom, bathDoor } = previous;
const wcFloor = { ...previous.wcFloor, x1: previous.wcFloor.x1 + 430 };
const wcSouth = { ...previous.partitions[0], x1: wcFloor.x1 };
const showerNorth = bathroom.y0 + CROSS_SHOWER_DEPTH_MM;
const techSouthMm = rect(wcFloor.x1, showerNorth, bathroom.x1, showerNorth + 140);
const technicalFloor = { ...previous.technicalFloor, x0: previous.technicalFloor.x0 + 430, y0: techSouthMm.y1 };
const wcDivider = rect(wcFloor.x1, techSouthMm.y1, technicalFloor.x0, technicalFloor.y1);
const partitions = [wcSouth, techSouthMm, wcDivider];
const technicalRects = [technicalFloor];
const tankRadius = 262;
const centerMm = { x: technicalFloor.x1 - 100 - tankRadius, y: technicalFloor.y0 + 192 + tankRadius };
const bodyMm = rect(centerMm.x - tankRadius, centerMm.y - tankRadius, centerMm.x + tankRadius, centerMm.y + tankRadius);
// The installation square and the north maintenance space are design allowances.
const reserveMm = rect(centerMm.x - 300, centerMm.y - 300, centerMm.x + 300, centerMm.y + 300);
const dhw = {
  model: 'Dražice OKC 125 NTR/HV', manufacturerCode: '1103706101', heightMm: 1067, capacityL: 113,
  diameterMm: tankRadius * 2, centerMm, bodyMm, reserveMm, serviceSide: 'north' as const,
  serviceMm: rect(reserveMm.x0, reserveMm.y1, reserveMm.x1, reserveMm.y1 + 800),
};
const ventilation = rect(25970, technicalFloor.y0, 26620, technicalFloor.y0 + 450);
const equipment = previous.equipment.map(item => item.label === 'VZT' ? { ...item, rectMm: ventilation } : item);
const ventilationServiceMm = rect(ventilation.x0, ventilation.y1, ventilation.x1, ventilation.y1 + 600);
const windowApproachMm = rect(technicalFloor.x1 - 660, CROSS_TECH_WINDOW.startYmm + 110,
  technicalFloor.x1 - 60, CROSS_TECH_WINDOW.startYmm + 710);
const bathRects = [
  { ...bathroom, y1: techSouthMm.y0 },
  rect(bathroom.x0, techSouthMm.y0, wcFloor.x1, bathroom.y1),
];
const east = (r: RectMm, dx: number) => ({ ...r, x0: r.x0 + dx, x1: r.x1 + dx });
const wcCistern = east(previous.wcCistern, wcFloor.x1 - previous.wcFloor.x1);
const wcBowl = east(previous.wcBowl, wcFloor.x1 - previous.wcFloor.x1);
const wcApproachMm = { ...previous.wcApproachMm, x1: wcBowl.x0 };

const shower = rect(bathroom.x1 - 1700, bathroom.y0, bathroom.x1, techSouthMm.y0);
// The shower head and mixer are at the far end of the 1.7 m wet area. The west
// entrance is level and open for its full width, with no glass panel to turn around.
const showerEntryMm = { ...shower, x1: shower.x0 };
const showerMixerMm = { x: shower.x1 - 450, y: techSouthMm.y0 };
const showerHeadMm = { x: showerMixerMm.x, y: showerMixerMm.y - 450 };
const showerHeadRadiusMm = 90;
const showerDrainMm = rect(showerMixerMm.x - 280, shower.y1 - 88, showerMixerMm.x + 280, shower.y1 - 62);
const meshOffsetsY = new Map(previous.meshOffsetsY);
meshOffsetsY.set('Bočná výplň otvoru EAST-02', CROSS_SHOWER_WINDOW.shiftMm);

const basin = { ...previous.basin, x1: bathroom.x0 + 1460 };
// The former 90 mm blank behind the tower is put back into the aisle. The 680 mm
// installation envelope includes the appliance body, door and rear connections.
const laundry = rect(wcDivider.x0 - 700, bathroom.y1 - 680, wcDivider.x0, bathroom.y1);
const laundryLoadingMm = { ...laundry, y0: laundry.y0 - 800, y1: laundry.y0 };
const counterFillerMm = rect(basin.x1, basin.y0, laundry.x0, bathroom.y1);
const vanityTopMm = { ...basin, x1: counterFillerMm.x1 };
const basinBowlCenterMm = { x: (vanityTopMm.x0 + vanityTopMm.x1) / 2, y: (vanityTopMm.y0 + vanityTopMm.y1) / 2 };
const wcBasin = rect(basinBowlCenterMm.x - 300, wcFloor.y0, basinBowlCenterMm.x + 300, wcFloor.y0 + 320);
const occupiedBasinMm = rect(basinBowlCenterMm.x - 350, basin.y0 - 650, basinBowlCenterMm.x + 350, basin.y0);
const cabinetModules = [
  { kind: 'basin', rectMm: basin }, { kind: 'filler', rectMm: counterFillerMm }, { kind: 'laundry', rectMm: laundry },
] as const;
const cabinetRunMm = unionBounds(cabinetModules.map(module => module.rectMm));
const basinBypassMm = { ...occupiedBasinMm, y0: bathroom.y0, y1: occupiedBasinMm.y0 };
const laundryBypassMm = { ...laundryLoadingMm, y0: bathroom.y0, y1: laundryLoadingMm.y0 };
const freeAisleMm = laundry.y0 - bathroom.y0;
const occupiedAisleMm = basinBypassMm.y1 - basinBypassMm.y0;
const loadingAisleMm = laundryBypassMm.y1 - laundryBypassMm.y0;

function showerApproach(width: number, southMargin: number) {
  const corridorStart = bathDoor.startMm + bathDoor.frameInsetMm + 10;
  const turnWest = bathroom.x0 + 40;
  const turnEast = turnWest + width;
  const route = rect(turnWest, bathroom.y0 + southMargin, shower.x0 + width / 2, bathroom.y0 + southMargin + width);
  const entry = rect(bathroom.x0, corridorStart, turnEast, corridorStart + width);
  const turn = rect(turnWest, route.y0, turnEast, entry.y1);
  const middleX = (turnWest + turnEast) / 2;
  return {
    route, rectangles: [entry, turn, route],
    centerline: [
      { x: entry.x0, y: entry.y0 + width / 2 },
      { x: middleX, y: entry.y0 + width / 2 },
      { x: middleX, y: route.y0 + width / 2 },
      { x: route.x1, y: route.y0 + width / 2 },
    ],
  };
}
const idleApproach = showerApproach(800, 28);
const loadedApproach = showerApproach(480, 14);

// Enter on the perpendicular bisector of the gap between the southern door jamb
// and the standing person's south-west corner. The walker's circular footprint
// then clears both corners equally before reaching the straight aisle.
const jamb = { x: bathroom.x0, y: bathDoor.startMm + bathDoor.frameInsetMm };
const dx = occupiedBasinMm.x0 - jamb.x;
const dy = occupiedBasinMm.y0 - jamb.y;
const entryGapMm = Math.hypot(dx, dy);
const entryY = jamb.y + (dx * dx + dy * dy) / (2 * dy);
const aisleY = (bathroom.y0 + occupiedBasinMm.y0) / 2;
const turnX = jamb.x + (entryY - aisleY) * dy / dx;
const occupiedRouteWidthMm = 650;
const routeMm = rect(turnX, aisleY - occupiedRouteWidthMm / 2, shower.x0 + occupiedRouteWidthMm / 2, aisleY + occupiedRouteWidthMm / 2);
const routeCenterlineMm = [
  { x: bathDoor.wallSpanMm[0], y: entryY }, { x: jamb.x, y: entryY },
  { x: turnX, y: aisleY }, { x: routeMm.x1, y: aisleY },
];

const floorUpdates = new Map([
  ['1.05', bathRects], ['1.06', [wcFloor]], ['1.07', technicalRects],
]);
const rooms = previous.rooms.map(room => {
  const pieces = floorUpdates.get(room.number);
  return pieces ? { ...room, rectsMm: pieces, bounds: unionBounds(pieces), area: area(pieces) } : room;
});
const areas = previous.areas.map(row => ({
  ...row, original: row.proposed, proposed: rooms.find(room => room.id === row.id)!.area,
}));

export const CROSSWISE_SHOWER_STUDY = {
  rooms, areas, bathroom, bathRects, wcFloor, wcCistern, wcBowl, wcBasin, wcApproachMm,
  technicalFloor, technicalRects, techSouthMm, partitions, dhw, equipment, ventilationServiceMm, windowApproachMm,
  shower, showerEntryMm, showerScreenMm: 0, showerMixerMm, showerHeadMm, showerHeadRadiusMm, showerDrainMm, showerWindow: CROSS_SHOWER_WINDOW,
  basin, vanityTopMm, basinBowlCenterMm, occupiedBasinMm, laundry, laundryLoadingMm, cabinetModules, cabinetRunMm, counterFillerMm,
  basinBypassMm, laundryBypassMm, freeAisleMm, occupiedAisleMm, loadingAisleMm, towelRail: null,
  routeMm, routeCenterlineMm, occupiedRouteWidthMm, entryGapMm,
  idleRouteMm: idleApproach.route, idleRouteRectsMm: idleApproach.rectangles, idleRouteCenterlineMm: idleApproach.centerline,
  loadedRouteMm: loadedApproach.route, loadedRouteRectsMm: loadedApproach.rectangles, loadedRouteCenterlineMm: loadedApproach.centerline,
  passageMm: techSouthMm.y0 - bathroom.y0, aisleMm: dhw.serviceMm.y1 - dhw.serviceMm.y0,
  officeNook: previous.officeNook, officeGain: previous.officeGain, officeExtension: previous.officeExtension,
  officeJamb: previous.officeJamb, officePartitions: previous.officePartitions, hallPartitions: previous.hallPartitions,
  bathDoor, bathDoorClearMm: previous.bathDoorClearMm, wcDoor: previous.wcDoor, techDoor: previous.techDoor, doors: previous.doors,
  closedLeafMm: previous.closedLeafMm, parkedLeafMm: previous.parkedLeafMm, pocketMm: previous.pocketMm,
  corridorSavedMm: previous.corridorSavedMm, meshOffsetsX: previous.meshOffsetsX, meshOffsetsY,
  hideMesh: (item: PlanItem, mesh: PlanMesh) => hidesFormerDoorLintel(item) || previous.hideMesh(item, mesh),
};
