import { area, OFFICE_BATH_WALL_MM, rect } from '../floor-plan-concept';
import { unionBounds } from '../plan-documentation';
import { OFFICE_FITOUT } from '../twin-interior';
import { STUDY_BASE_ROOMS } from './heat-pump-study';
import { COURTYARD_STUDY as courtyard } from './heat-pump-courtyard-study';

const mainOffice = STUDY_BASE_ROOMS.find(room => room.number === '1.04')!;
const officeEntry = mainOffice.rectsMm.find(floor => floor.y1 === mainOffice.bounds.y1)!;
const [wcSouth, techSouth] = courtyard.partitions;
const [hallWest, hallEast] = courtyard.bathDoor.wallSpanMm;
const facade = courtyard.technicalFloor.x1;

// Both fixtures meet their respective service wall. The tower opens to the west so its
// 800 mm loading envelope stays beside the appliance when its front door is open.
const basin = rect(22950, wcSouth.y0 - 450, 24050, wcSouth.y0);
const occupiedBasinMm = rect(basin.x0 + 200, basin.y0 - 650, basin.x1 - 200, basin.y0);
const laundry = rect(25100, techSouth.y0 - 680, 25800, techSouth.y0);
const laundryLoadingMm = rect(laundry.x0 - 800, laundry.y0, laundry.x0, laundry.y1);
const towelRail = rect(basin.x1 + 35, wcSouth.y0 - 70, wcSouth.x1 - 25, wcSouth.y0);

interface ServiceWallDimensions {
  extensionDepth: number;
  doorClearWidth: number;
  showerOpening: number;
  routeWidth: number;
  approachInset: number;
}

function makeServiceWallStudy(
  { extensionDepth, doorClearWidth, showerOpening, routeWidth, approachInset }: ServiceWallDimensions,
  comparisonRooms: typeof courtyard.rooms,
) {
  const officeExtension = rect(officeEntry.x0, officeEntry.y1, facade, officeEntry.y1 + extensionDepth);
  const acousticWall = rect(hallEast, officeExtension.y1, facade, officeExtension.y1 + OFFICE_BATH_WALL_MM);
  // The existing door jamb makes the inner face in the office 59 mm deeper than in the bathroom.
  const officeJamb = rect(hallEast, officeExtension.y0, officeExtension.x0, officeExtension.y1);
  const officePartitions = [acousticWall];
  const bathRects = [
    rect(hallEast, acousticWall.y1, facade, techSouth.y0),
    rect(hallEast, techSouth.y0, wcSouth.x1, wcSouth.y0),
  ];

  const sourceDoor = courtyard.bathDoor;
  const roughWidth = doorClearWidth + 2 * sourceDoor.frameInsetMm;
  const overlapAtJamb = (sourceDoor.leafWidthMm - sourceDoor.widthMm) / 2;
  const bathDoor = {
    ...sourceDoor, startMm: acousticWall.y1 + 30, widthMm: roughWidth, leafWidthMm: roughWidth + 2 * overlapAtJamb,
  };
  const roughDoorEnd = bathDoor.startMm + bathDoor.widthMm;
  const doorClearStart = bathDoor.startMm + bathDoor.frameInsetMm;
  const doorClearEnd = roughDoorEnd - bathDoor.frameInsetMm;
  const doors = courtyard.doors.map(door => door.id === bathDoor.id ? bathDoor : door);
  const officeDoor = doors.find(door => door.id === 'DOOR-102-104')!;
  const hallPartitions = [
    rect(hallWest, officeDoor.startMm + officeDoor.widthMm, hallEast, bathDoor.startMm),
    officeJamb,
    rect(hallWest, roughDoorEnd, hallEast, courtyard.wcDoor.startMm),
    courtyard.hallPartitions.at(-1)!,
  ];
  const closedLeafMm = { ...courtyard.closedLeafMm, y0: bathDoor.startMm - overlapAtJamb, y1: roughDoorEnd + overlapAtJamb };
  const parkedLeafMm = { ...closedLeafMm, y0: roughDoorEnd, y1: roughDoorEnd + bathDoor.leafWidthMm };

  const shower = { ...courtyard.shower, y0: acousticWall.y1 };
  const showerEntryMm = rect(shower.x0, shower.y0, shower.x0, shower.y0 + showerOpening);
  const showerScreenMm = shower.y1 - showerEntryMm.y1;
  const routeStart = doorClearStart + approachInset;
  const routeMm = rect(hallEast, routeStart, courtyard.routeMm.x1, routeStart + routeWidth);

  const meshOffsetsY = new Map(courtyard.meshOffsetsY);
  meshOffsetsY.set(`${OFFICE_FITOUT.id}-WHITEBOARD`, extensionDepth);
  const floorUpdates = new Map([
    ['1.04', { rectsMm: [...mainOffice.rectsMm, officeExtension], standingPointMm: { x: 25175, y: 5600 } }],
    ['1.05', { rectsMm: bathRects, standingPointMm: { x: 24780, y: 7920 } }],
  ]);
  const rooms = courtyard.rooms.map(room => {
    const update = floorUpdates.get(room.number);
    return update ? { ...room, ...update, bounds: unionBounds(update.rectsMm), area: area(update.rectsMm) } : room;
  });
  const areas = courtyard.areas.map(row => ({ ...row,
    original: comparisonRooms.find(room => room.id === row.id)!.area,
    proposed: rooms.find(room => room.id === row.id)!.area,
  }));

  return {
    ...courtyard, rooms, areas, officeExtension, officeNook: officeExtension, officeGain: area([officeExtension]),
    officeJamb, officePartitions, hallPartitions, bathRects, bathDoor, bathDoorClearMm: doorClearEnd - doorClearStart, doors,
    shower, showerEntryMm, showerScreenMm, routeMm, closedLeafMm, parkedLeafMm,
    basin, occupiedBasinMm, laundry, laundryLoadingMm, towelRail,
    meshOffsetsY, passageMm: bathRects[0].y1 - bathRects[0].y0,
  };
}

export const SERVICE_WALL_STUDY = makeServiceWallStudy({
  extensionDepth: 710, doorClearWidth: 1000, showerOpening: 1055, routeWidth: 950, approachInset: 25,
}, courtyard.rooms);

export const COMPACT_SERVICE_WALL_STUDY = makeServiceWallStudy({
  extensionDepth: 890, doorClearWidth: 900, showerOpening: 900, routeWidth: 800, approachInset: 10,
}, SERVICE_WALL_STUDY.rooms);
