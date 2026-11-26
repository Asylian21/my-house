import { area, rect } from '../floor-plan-concept';
import { unionBounds, type PlanItem, type PlanMesh } from '../plan-documentation';
import { INTERIOR_DOORS, WC_FITOUT, type RectMm } from '../twin-interior';
import { STUDY_BASE_ROOMS, STUDY_OFFICE_NOOK, STUDY_OFFICE_PARTITIONS } from './heat-pump-study';
import { STRAIGHT_STUDY as previous } from './heat-pump-straight-study';

const mainOffice = STUDY_BASE_ROOMS.find(room => room.number === '1.04')!;
const officeNook = { ...STUDY_OFFICE_NOOK, x0: STUDY_OFFICE_NOOK.x0 - 150 };
const officePartitions = STUDY_OFFICE_PARTITIONS.map((wall, index) => ({
  ...wall,
  x0: index === 0 ? wall.x0 : wall.x0 - 150,
  x1: index === 2 ? wall.x1 : wall.x1 - 150,
}));
const [southOfficeWall, officeReturn] = officePartitions;
const wcFloor = rect(previous.bathWest.x0, southOfficeWall.y1, officeReturn.x0, 7902);
const technicalFloor = { ...previous.technicalFloor, y0: previous.technicalFloor.y0 + 100 };
const wcBack = rect(wcFloor.x0, wcFloor.y1, officeReturn.x1, wcFloor.y1 + 140);
const wcEast = rect(officeReturn.x0, officeReturn.y1, officeReturn.x1, wcFloor.y1);
const techSouth = rect(previous.wcFloor.x1, technicalFloor.y0 - 140, technicalFloor.x1, technicalFloor.y0);
const techWest = rect(techSouth.x0, techSouth.y1, technicalFloor.x0, technicalFloor.y1);
const partitions = [wcBack, wcEast, techSouth, techWest];
const eastFoot = rect(wcBack.x1, previous.bathEast.y0, technicalFloor.x1, wcBack.y1);
const gallery = rect(wcFloor.x0, wcBack.y1, technicalFloor.x1, techSouth.y0);
const washBay = rect(gallery.x0, gallery.y1, techSouth.x0, technicalFloor.y1);
const bathRects = [eastFoot, gallery, washBay];

const originalBathDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-102-105')!;
const originalWcDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-102-106')!;
const techDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-103-107')!;
const bathDoor = {
  ...originalBathDoor, label: 'Dvere chodba → kúpeľňa 1.05 · posuvné po stene',
  startMm: 8047, widthMm: 1050, frameInsetMm: 25, leafWidthMm: 1080, motion: 'SURFACE_SLIDING' as const,
};
const wcDoor = { ...originalBathDoor, id: originalWcDoor.id, toRoomId: originalWcDoor.toRoomId, label: 'Dvere chodba → WC' };
const doors = INTERIOR_DOORS.map(door => {
  if (door.id === bathDoor.id) return bathDoor;
  if (door.id === wcDoor.id) return wcDoor;
  return door;
});
const [hallWest, hallEast] = bathDoor.wallSpanMm;
const oldOfficeDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-102-104')!;
const hallPartitions = [
  rect(hallWest, oldOfficeDoor.startMm + oldOfficeDoor.widthMm, hallEast, wcDoor.startMm),
  rect(hallWest, wcDoor.startMm + wcDoor.widthMm, hallEast, bathDoor.startMm),
  rect(hallWest, bathDoor.startMm + bathDoor.widthMm, hallEast, technicalFloor.y1),
];
const bathDoorClearMm = bathDoor.widthMm - 2 * bathDoor.frameInsetMm;
const parkedLeafMm = rect(hallEast + 20, bathDoor.startMm + bathDoor.widthMm, hallEast + 60, bathDoor.startMm + bathDoor.widthMm + bathDoor.leafWidthMm);
const closedLeafMm = { ...parkedLeafMm, y0: bathDoor.startMm, y1: bathDoor.startMm + bathDoor.leafWidthMm };

const basin = rect(washBay.x1 - 450, washBay.y0 + 30, washBay.x1, washBay.y0 + 930);
const occupiedBasinMm = rect(basin.x0 - 700, basin.y0 + 110, basin.x0, basin.y0 + 760);
const towelRail = rect(basin.x0 + 30, washBay.y0, basin.x1 - 20, basin.y0);
const laundry = rect(washBay.x0 + 130, washBay.y1 - 680, washBay.x0 + 830, washBay.y1);
const laundryLoadingMm = rect(laundry.x1, laundry.y0, laundry.x1 + 800, laundry.y1);
const wcBasin = rect(wcFloor.x0 + 80, wcFloor.y1 - 280, wcFloor.x0 + 580, wcFloor.y1);
const bowlCenterX = 23959;
const wcCistern = rect(bowlCenterX - 260, wcFloor.y1 - 120, bowlCenterX + 260, wcFloor.y1);
const wcBowl = rect(bowlCenterX - 185, wcCistern.y0 - 520, bowlCenterX + 185, wcCistern.y0);
const shower = { ...previous.shower, y1: gallery.y1 };
const showerEntryStart = bathDoor.startMm + bathDoor.frameInsetMm;
const showerScreenMm = showerEntryStart - shower.y0;
// Both openings have 25 mm to spare on either side of the illustrated 950 mm path.
const routeMm = rect(gallery.x0, showerEntryStart + 25, shower.x0 + 400, shower.y1 - 25);

function raise(r: RectMm, amount: number) {
  return { ...r, y0: r.y0 + amount, y1: r.y1 + amount };
}
const techShift = technicalFloor.y0 - previous.technicalFloor.y0;
const dhw = {
  ...previous.dhw,
  centerMm: { ...previous.dhw.centerMm, y: previous.dhw.centerMm.y + techShift },
  reserveMm: raise(previous.dhw.reserveMm, techShift),
  serviceMm: raise(previous.dhw.serviceMm, techShift),
};
const equipment = previous.equipment.map(item => {
  if (item.label === 'TČ') return item;
  const offset = item.label === 'VZT' ? techShift : technicalFloor.y1 - 10 - item.rectMm.y1;
  return { ...item, rectMm: raise(item.rectMm, offset) };
});

const floors = new Map([
  ['1.04', { rectsMm: [...mainOffice.rectsMm, officeNook], standingPointMm: { x: 25175, y: 5580 } }],
  ['1.05', { rectsMm: bathRects, standingPointMm: { x: 23800, y: 8530 } }],
  ['1.06', { rectsMm: [wcFloor], standingPointMm: { x: 23360, y: 7130 } }],
  ['1.07', { rectsMm: [technicalFloor], standingPointMm: { x: 26200, y: 10050 } }],
]);
const rooms = previous.rooms.map(room => {
  const update = floors.get(room.number);
  return update ? { ...room, ...update, area: area(update.rectsMm), bounds: unionBounds(update.rectsMm) } : room;
});
const areas = ['1.05', '1.06', '1.07'].map(number => {
  const current = rooms.find(room => room.number === number)!;
  return { id: current.id, name: current.name, original: previous.rooms.find(room => room.number === number)!.area, proposed: current.area };
});
const replacedWalls = new Set([
  'Vnútorná stena IW-SPINE-EAST-1', 'Vnútorná stena IW-SPINE-EAST-2', 'Vnútorná stena C-WC-DOOR-JAMB',
]);
const meshOffsetsY = new Map(previous.meshOffsetsY);
meshOffsetsY.delete(`${WC_FITOUT.id}-WALL-HUNG-WC`);
function hideMesh(item: PlanItem, mesh: PlanMesh) {
  return item.id.startsWith(`${WC_FITOUT.id}-`) || replacedWalls.has(item.id) || previous.hideMesh(item, mesh);
}

export const GALLERY_STUDY = {
  rooms, areas, officeNook, officeGain: area([officeNook]), officePartitions, partitions, hallPartitions,
  bathRects, wcFloor, technicalFloor, basin, laundry, towelRail, shower, showerScreenMm,
  dhw, equipment, meshOffsetsY, meshOffsetsX: new Map<string, number>(), hideMesh,
  doors, bathDoor, wcDoor, techDoor, closedLeafMm, parkedLeafMm, bathDoorClearMm, routeMm, occupiedBasinMm, laundryLoadingMm,
  wcBasin, wcCistern, wcBowl, passageMm: gallery.y1 - gallery.y0, aisleMm: previous.aisleMm,
};
