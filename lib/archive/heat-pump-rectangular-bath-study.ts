import { area, rect } from '../floor-plan-concept';
import { unionBounds } from '../plan-documentation';
import { INTERIOR_DOORS, OFFICE_FITOUT, type RectMm } from '../twin-interior';
import { NICHE_SERVICE_WALL_STUDY as niche } from './heat-pump-niche-study';

const offsetY = (r: RectMm, dy: number): RectMm => ({ ...r, y0: r.y0 + dy, y1: r.y1 + dy });

const officeExtension = { ...niche.officeExtension, y1: niche.officeExtension.y1 - 190 };
const officeJamb = { ...niche.officeJamb, y1: officeExtension.y1 };
const officePartitions = [offsetY(niche.officePartitions[0], -190)];
const bathroom = rect(officeExtension.x0, officePartitions[0].y1, officeExtension.x1, 9240);
const shower = { ...niche.shower, y0: bathroom.y0, y1: bathroom.y1 };
const showerWallMm = rect(shower.x0 - 120, bathroom.y1 - 920, shower.x0, bathroom.y1);
const showerEntryMm = rect(shower.x0, bathroom.y0, shower.x0, showerWallMm.y0);
const bathRects = [
  { ...bathroom, y1: showerWallMm.y0 },
  rect(bathroom.x0, showerWallMm.y0, showerWallMm.x0, bathroom.y1),
  rect(shower.x0, showerWallMm.y0, bathroom.x1, bathroom.y1),
];
const wetWall = rect(bathroom.x0, bathroom.y1, bathroom.x1, bathroom.y1 + 140);
const wcFloor = { ...niche.wcFloor, y0: wetWall.y1 };
const technicalFloor = { ...niche.technicalFloor, y0: wetWall.y1 };
const technicalRects = [technicalFloor];
const partitions = [
  { ...wetWall, x1: wcFloor.x1 },
  { ...wetWall, x0: wcFloor.x1 },
  rect(wcFloor.x1, wetWall.y1, technicalFloor.x0, technicalFloor.y1),
  showerWallMm,
];
const wcBasin = offsetY(niche.wcBasin, wcFloor.y0 - niche.wcFloor.y0);

const basin = rect(bathroom.x0, bathroom.y1 - 480, bathroom.x0 + 1600, bathroom.y1);
const basinBowlCenterMm = { x: basin.x1 - 280, y: (basin.y0 + basin.y1) / 2 };
// The tower backs onto the dry side of the shower partition. It opens sideways into
// the towel bay, keeping the open appliance and the person loading it out of the walking lane.
const laundry = rect(showerWallMm.x0 - 680, bathroom.y1 - 790, showerWallMm.x0, bathroom.y1 - 90);
const laundryFillerMm = { ...laundry, y0: laundry.y1, y1: bathroom.y1 };
const cabinetModules = [
  { kind: 'basin', rectMm: basin },
  { kind: 'laundry', rectMm: laundry },
] as const;
const cabinetRunMm = unionBounds(cabinetModules.map(module => module.rectMm));
const openBayMm = rect(basin.x1, cabinetRunMm.y0, laundry.x0, bathroom.y1);
const towelRail = rect(openBayMm.x0 + 70, bathroom.y1 - 70, openBayMm.x0 + 640, bathroom.y1);
const occupiedBasinMm = rect(basinBowlCenterMm.x - 350, basin.y0 - 650, basinBowlCenterMm.x + 350, basin.y0);
const laundryLoadingMm = { ...laundry, x0: laundry.x0 - 800, x1: laundry.x0 };
const basinBypassMm = { ...occupiedBasinMm, y0: bathroom.y0, y1: occupiedBasinMm.y0 };
const laundryBypassMm = { ...laundryLoadingMm, y0: bathroom.y0, y1: laundryLoadingMm.y0 };
const freeAisleMm = cabinetRunMm.y0 - bathroom.y0;
const occupiedAisleMm = basinBypassMm.y1 - basinBypassMm.y0;
const loadingAisleMm = laundryBypassMm.y1 - laundryBypassMm.y0;

const doorShift = 100;
const bathDoor = { ...niche.bathDoor, startMm: niche.bathDoor.startMm + doorShift };
const doors = INTERIOR_DOORS.map(door => door.id === bathDoor.id ? bathDoor : door);
const [hallWest, bathWest] = bathDoor.wallSpanMm;
const wcWest = wcFloor.x0;
// The rail runs in the existing 144 mm wall core as the northern end is already beside WC.
// The finished bathroom face remains aligned with the 203 mm wall by the office.
const pocketAxis = (hallWest + wcWest) / 2;
const closedLeafMm = { ...offsetY(niche.closedLeafMm, doorShift), x0: pocketAxis - 20, x1: pocketAxis + 20 };
const parkedLeafMm = offsetY(closedLeafMm, bathDoor.pocketTravelMm);
const pocketMm = rect(pocketAxis - 32, parkedLeafMm.y0, pocketAxis + 32, parkedLeafMm.y1 + 10);
const southRebate = { ...pocketMm, y0: closedLeafMm.y0 - 5, y1: bathDoor.startMm };
function pocketSkins(y0: number, y1: number, east: number) {
  return [
    rect(hallWest, y0, pocketMm.x0, y1),
    rect(pocketMm.x1, y0, east, y1),
  ];
}
const hallPartitions = [
  rect(hallWest, niche.hallPartitions[0].y0, bathWest, southRebate.y0),
  ...pocketSkins(southRebate.y0, southRebate.y1, bathWest),
  ...pocketSkins(pocketMm.y0, wcFloor.y0, bathWest),
  ...pocketSkins(wcFloor.y0, pocketMm.y1, wcWest),
  rect(hallWest, pocketMm.y1, wcWest, niche.wcDoor.startMm),
  niche.hallPartitions.at(-1)!,
];
// Enter through the original 900 mm pocket opening, then turn south before reaching the basin.
// The landing fits an 800 mm square throughout that turn even with someone at the bowl.
const routeWidth = 800;
const doorRouteY = bathDoor.startMm + bathDoor.frameInsetMm + 10;
const turnWest = bathWest + 80;
const turnEast = turnWest + routeWidth;
const routeStartY = bathroom.y0 + 28;
const routeMm = rect(turnWest, routeStartY, niche.routeMm.x1, routeStartY + routeWidth);
const entryLane = rect(bathWest, doorRouteY, turnEast, doorRouteY + routeWidth);
const turnLane = rect(turnWest, routeStartY, turnEast, entryLane.y1);
const routeRectsMm = [entryLane, turnLane, routeMm];
const turnX = (turnWest + turnEast) / 2;
const routeCenterlineMm = [
  { x: bathWest, y: doorRouteY + routeWidth / 2 },
  { x: turnX, y: doorRouteY + routeWidth / 2 },
  { x: turnX, y: routeStartY + routeWidth / 2 },
  { x: routeMm.x1, y: routeStartY + routeWidth / 2 },
];

const plantShift = technicalFloor.y0 - niche.technicalFloor.y0;
const dhw = {
  ...niche.dhw, centerMm: { ...niche.dhw.centerMm, y: niche.dhw.centerMm.y + plantShift },
  reserveMm: offsetY(niche.dhw.reserveMm, plantShift), serviceMm: offsetY(niche.dhw.serviceMm, plantShift),
};
const equipment = niche.equipment.map(item => {
  if (item.label === 'VZT') return { ...item, rectMm: offsetY(item.rectMm, 148) };
  if (item.label === 'TČ') return { ...item, rectMm: offsetY(item.rectMm, 40) };
  return item;
});

const meshOffsetsX = new Map(niche.meshOffsetsX);
const meshOffsetsY = new Map(niche.meshOffsetsY);
const board = `${OFFICE_FITOUT.id}-WHITEBOARD`;
meshOffsetsX.set(board, -1850);
meshOffsetsY.set(board, officeExtension.y1 - officeExtension.y0);
const floorUpdates = new Map([
  ['1.05', bathRects], ['1.06', [wcFloor]], ['1.07', technicalRects],
]);
const rooms = niche.rooms.map(room => {
  const floor = room.number === '1.04'
    ? room.rectsMm.map(piece => piece === niche.officeExtension ? officeExtension : piece)
    : floorUpdates.get(room.number);
  return floor ? { ...room, rectsMm: floor, bounds: unionBounds(floor), area: area(floor) } : room;
});
const areas = niche.areas.map(row => ({
  ...row, original: row.proposed, proposed: rooms.find(room => room.id === row.id)!.area,
}));

export const RECTANGULAR_BATH_STUDY = {
  ...niche, rooms, areas, officeExtension, officeNook: officeExtension, officeGain: area([officeExtension]),
  officeJamb, officePartitions, bathroom, bathRects, wcFloor, wcBasin, technicalFloor, technicalRects, partitions,
  cabinetRunMm, cabinetModules, openBayMm, laundry, laundryFillerMm, basin, basinBowlCenterMm, towelRail, occupiedBasinMm, laundryLoadingMm,
  basinBypassMm, laundryBypassMm, freeAisleMm, occupiedAisleMm, loadingAisleMm,
  shower, showerWallMm, showerEntryMm, showerScreenMm: 0, bathDoor, doors, closedLeafMm, parkedLeafMm, pocketMm, hallPartitions,
  routeMm, routeRectsMm, routeCenterlineMm, passageMm: bathroom.y1 - bathroom.y0, dhw, equipment, meshOffsetsX, meshOffsetsY,
};
