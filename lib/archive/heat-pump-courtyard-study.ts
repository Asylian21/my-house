import { area, rect } from '../floor-plan-concept';
import { unionBounds } from '../plan-documentation';
import { INTERIOR_DOORS } from '../twin-interior';
import { GALLERY_STUDY as gallery } from './heat-pump-gallery-study';

const { officePartitions, technicalFloor, shower } = gallery;
const [, officeReturn] = officePartitions;
const [, , techSouth, techWest] = gallery.partitions;
const wcDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-102-106')!;
const [hallWest, hallEast] = wcDoor.wallSpanMm;
const wcFloor = rect(hallEast, technicalFloor.y1 - 1140, techWest.x0, technicalFloor.y1);
const wcSouth = rect(hallEast, wcFloor.y0 - 140, wcFloor.x1, wcFloor.y0);
const partitions = [wcSouth, techSouth, techWest];

// The two dry areas open directly onto the full-width band between the office and plant.
const southBay = rect(hallEast, gallery.wcFloor.y0, officeReturn.x0, officeReturn.y1);
const centralBand = rect(hallEast, southBay.y1, technicalFloor.x1, techSouth.y0);
const northBay = rect(hallEast, centralBand.y1, techSouth.x0, wcSouth.y0);
const bathRects = [southBay, centralBand, northBay];

const bathDoor = { ...gallery.bathDoor, startMm: shower.y0 - gallery.bathDoor.frameInsetMm };
const doors = INTERIOR_DOORS.map(door => door.id === bathDoor.id ? bathDoor : door);
const officeDoor = doors.find(door => door.id === 'DOOR-102-104')!;
const hallPartitions = [
  rect(hallWest, officeDoor.startMm + officeDoor.widthMm, hallEast, bathDoor.startMm),
  rect(hallWest, bathDoor.startMm + bathDoor.widthMm, hallEast, wcDoor.startMm),
  rect(hallWest, wcDoor.startMm + wcDoor.widthMm, hallEast, technicalFloor.y1),
];
// An equal overlap at both jambs lets the south-parking door cover the rough opening.
const leafOverlap = (bathDoor.leafWidthMm - bathDoor.widthMm) / 2;
const closedLeafMm = rect(hallEast + 20, bathDoor.startMm - leafOverlap,
  hallEast + 60, bathDoor.startMm + bathDoor.widthMm + leafOverlap);
const parkedLeafMm = rect(closedLeafMm.x0, bathDoor.startMm - bathDoor.leafWidthMm,
  closedLeafMm.x1, bathDoor.startMm);
const bathDoorClearMm = bathDoor.widthMm - 2 * bathDoor.frameInsetMm;
const showerEntryMm = rect(shower.x0, shower.y0, shower.x0, shower.y0 + bathDoorClearMm);
const showerScreenMm = shower.y1 - showerEntryMm.y1;
const routeMm = rect(hallEast, showerEntryMm.y0 + 25, shower.x0 + 400, showerEntryMm.y1 - 25);

const basin = rect(23580, southBay.y0, 24480, southBay.y0 + 450);
const occupiedBasinMm = rect(basin.x0 + 100, basin.y1, basin.x1 - 100, basin.y1 + 650);
const towelRail = rect(basin.x0 - 630, basin.y0, basin.x0 - 80, basin.y0 + 80);
const laundry = rect(22900, northBay.y1 - 680, 23600, northBay.y1);
const laundryLoadingMm = rect(laundry.x1, laundry.y0, laundry.x1 + 800, laundry.y1);

const bowlCenterY = (wcFloor.y0 + wcFloor.y1) / 2;
const wcCistern = rect(wcFloor.x1 - 120, bowlCenterY - 260, wcFloor.x1, bowlCenterY + 260);
const wcBowl = rect(wcCistern.x0 - 520, bowlCenterY - 185, wcCistern.x0, bowlCenterY + 185);
const wcApproachMm = rect(hallEast, bowlCenterY - 300, wcBowl.x0, bowlCenterY + 300);
const wcBasin = rect(22920, wcFloor.y0, 23320, wcFloor.y0 + 220);
const corridorSavedMm = (wcDoor.startMm + wcDoor.widthMm / 2)
  - (gallery.wcDoor.startMm + gallery.wcDoor.widthMm / 2);

const floors = new Map([
  ['1.05', { rectsMm: bathRects, standingPointMm: { x: 25000, y: 8380 } }],
  ['1.06', { rectsMm: [wcFloor], standingPointMm: { x: 23520, y: 10140 } }],
]);
const rooms = gallery.rooms.map(room => {
  const floor = floors.get(room.number);
  return floor ? { ...room, ...floor, bounds: unionBounds(floor.rectsMm), area: area(floor.rectsMm) } : room;
});
const areas = gallery.areas.map(row => ({ ...row,
  original: gallery.rooms.find(room => room.id === row.id)!.area,
  proposed: rooms.find(room => room.id === row.id)!.area,
}));

export const COURTYARD_STUDY = {
  ...gallery, rooms, areas, partitions, hallPartitions, wcFloor, bathRects, bathDoor, wcDoor, doors,
  basin, occupiedBasinMm, towelRail, laundry, laundryLoadingMm, wcBasin, wcBowl, wcCistern, wcApproachMm,
  closedLeafMm, parkedLeafMm, bathDoorClearMm, routeMm, showerEntryMm, showerScreenMm, corridorSavedMm,
  showerScreenSide: 'north' as const, passageMm: centralBand.y1 - centralBand.y0,
};
