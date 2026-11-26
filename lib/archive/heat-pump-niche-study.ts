import { area, rect } from '../floor-plan-concept';
import { unionBounds } from '../plan-documentation';
import { INTERIOR_DOORS, type RectMm } from '../twin-interior';
import { COMPACT_SERVICE_WALL_STUDY as compact } from './heat-pump-service-wall-study';

const [wcSouth, oldPlantSouth, oldPlantWest] = compact.partitions;
const bathWest = compact.officeExtension.x0;
const facade = compact.technicalFloor.x1;
const shower = compact.shower;
const partitionDepth = oldPlantSouth.y1 - oldPlantSouth.y0;
const returnWest = shower.x0 - partitionDepth;
const officePartitions = [{ ...compact.officePartitions[0], x0: bathWest }];
const bathRects = [
  rect(bathWest, shower.y0, facade, shower.y1),
  rect(bathWest, shower.y1, returnWest, wcSouth.y0),
];
const technicalRects = [
  { ...compact.technicalFloor, y0: wcSouth.y1 },
  rect(shower.x0, oldPlantSouth.y1, facade, wcSouth.y1),
];
const partitions = [
  wcSouth,
  rect(wcSouth.x1, wcSouth.y0, returnWest, wcSouth.y1),
  rect(returnWest, shower.y1, shower.x0, wcSouth.y1),
  { ...oldPlantSouth, x0: shower.x0 },
  { ...oldPlantWest, y0: wcSouth.y1 },
];

// The appliances occupy the former corner below the WC. They open west, away from the basin.
const laundry = rect(wcSouth.x1 - 680, wcSouth.y0 - 680, wcSouth.x1, wcSouth.y0);
const laundryLoadingMm = rect(laundry.x0 - 800, laundry.y0, laundry.x0, laundry.y1);
const basin = rect(25020, wcSouth.y0 - 450, 26120, wcSouth.y0);
const occupiedBasinMm = rect(basin.x0 + 200, basin.y0 - 650, basin.x1 - 200, basin.y0);
const towelRail = rect(laundry.x1 + 30, wcSouth.y0 - 70, basin.x0 - 30, wcSouth.y0);

const bathDoor = {
  ...compact.bathDoor,
  label: 'Dvere chodba → kúpeľňa 1.05 · posuvné do puzdra',
  wallSpanMm: [compact.bathDoor.wallSpanMm[0], bathWest] as const,
  motion: 'POCKET_SLIDING' as const,
  pocketDirection: 1 as const,
  pocketTravelMm: compact.parkedLeafMm.y0 - compact.closedLeafMm.y0,
};
const doors = INTERIOR_DOORS.map(door => door.id === bathDoor.id ? bathDoor : door);
const [hallWest] = bathDoor.wallSpanMm;
const pocketAxis = (hallWest + bathWest) / 2;
const closedLeafMm = { ...compact.closedLeafMm, x0: pocketAxis - 20, x1: pocketAxis + 20 };
const parkedLeafMm = { ...compact.parkedLeafMm, x0: closedLeafMm.x0, x1: closedLeafMm.x1 };
const pocketMm = rect(pocketAxis - 32, parkedLeafMm.y0, pocketAxis + 32, parkedLeafMm.y1 + 10);
const southRebate = { ...pocketMm, y0: closedLeafMm.y0 - 5, y1: bathDoor.startMm };
function pocketSkins(cavity: RectMm) {
  return [
    rect(hallWest, cavity.y0, cavity.x0, cavity.y1),
    rect(cavity.x1, cavity.y0, bathWest, cavity.y1),
  ];
}
const hallPartitions = [
  rect(hallWest, compact.hallPartitions[0].y0, bathWest, southRebate.y0),
  ...pocketSkins(southRebate),
  ...pocketSkins(pocketMm),
  rect(hallWest, pocketMm.y1, bathWest, wcSouth.y0),
  rect(hallWest, wcSouth.y0, wcSouth.x0, compact.wcDoor.startMm),
  compact.hallPartitions.at(-1)!,
];
const routeMm = { ...compact.routeMm, x0: bathWest };

// The plant keeps its full-depth eastern bay for the heat pump and ventilation unit.
// The cylinder follows the new wall, retaining the 900 mm service space on its east side.
const plantWallShift = wcSouth.y0 - oldPlantSouth.y0;
const shiftNorth = (r: RectMm) => ({ ...r, y0: r.y0 + plantWallShift, y1: r.y1 + plantWallShift });
const dhw = {
  ...compact.dhw,
  centerMm: { ...compact.dhw.centerMm, y: compact.dhw.centerMm.y + plantWallShift },
  reserveMm: shiftNorth(compact.dhw.reserveMm),
  serviceMm: shiftNorth(compact.dhw.serviceMm),
};
const equipment = compact.equipment.map(item => item.label === 'Rozdeľovač' ? {
  ...item, rectMm: rect(25390, compact.technicalFloor.y1 - 310, 26020, compact.technicalFloor.y1),
} : item);
const floorUpdates = new Map([
  ['1.05', bathRects],
  ['1.07', technicalRects],
]);
const rooms = compact.rooms.map(room => {
  const floor = floorUpdates.get(room.number);
  return floor ? { ...room, rectsMm: floor, bounds: unionBounds(floor), area: area(floor) } : room;
});
const areas = compact.areas.map(row => ({
  ...row, original: row.proposed, proposed: rooms.find(room => room.id === row.id)!.area,
}));

export const NICHE_SERVICE_WALL_STUDY = {
  ...compact, rooms, areas, partitions, officePartitions, bathRects, technicalRects, technicalFloor: technicalRects[0],
  laundry, laundryLoadingMm, basin, occupiedBasinMm, towelRail, doors, bathDoor, closedLeafMm, parkedLeafMm,
  pocketMm, hallPartitions, routeMm, dhw, equipment,
};
