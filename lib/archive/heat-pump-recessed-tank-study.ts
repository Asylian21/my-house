import { area, rect } from '../floor-plan-concept';
import { unionBounds } from '../plan-documentation';
import type { RectMm } from '../twin-interior';
import { RECTANGULAR_BATH_STUDY as previous } from './heat-pump-rectangular-bath-study';

const { bathroom, shower } = previous;
const wcWideningMm = 250;
const wcFloor = { ...previous.wcFloor, x1: previous.wcFloor.x1 + wcWideningMm };
const technicalFloor = { ...previous.technicalFloor, x0: previous.technicalFloor.x0 + wcWideningMm };
const [previousWcSouth, previousTechSouth, previousDivider] = previous.partitions;
const wcSouth = { ...previousWcSouth, x1: wcFloor.x1 };
const techSouth = { ...previousTechSouth, x0: shower.x0 };
const wcDivider = { ...previousDivider, x0: wcFloor.x1, x1: technicalFloor.x0 };

// The three walls form a U with no cross-wall at the mouth into the technical room.
// The eastern leg also forms the tiled shower partition.
const tankBayFloorMm = rect(technicalFloor.x0, 8480, previous.showerWallMm.x0, technicalFloor.y0);
const tankBaySouthMm = rect(tankBayFloorMm.x0, 8340, tankBayFloorMm.x1, tankBayFloorMm.y0);
const tankBayWestMm = rect(wcFloor.x1, tankBaySouthMm.y0, tankBayFloorMm.x0, tankBayFloorMm.y1);
const showerWallMm = rect(tankBayFloorMm.x1, tankBaySouthMm.y0, shower.x0, technicalFloor.y0);
const partitions = [wcSouth, techSouth, wcDivider, tankBayWestMm, tankBaySouthMm, showerWallMm];
const showerEntryMm = rect(shower.x0, bathroom.y0, shower.x0, showerWallMm.y0);
const technicalRects = [technicalFloor, tankBayFloorMm];
const bathRects = [
  { ...bathroom, y1: tankBaySouthMm.y0 },
  rect(bathroom.x0, tankBaySouthMm.y0, tankBayWestMm.x0, bathroom.y1),
  rect(shower.x0, tankBaySouthMm.y0, bathroom.x1, bathroom.y1),
];

const east = (r: RectMm, dx: number) => ({ ...r, x0: r.x0 + dx, x1: r.x1 + dx });
const wcCistern = east(previous.wcCistern, wcWideningMm);
const wcBowl = east(previous.wcBowl, wcWideningMm);
const wcApproachMm = { ...previous.wcApproachMm, x1: wcBowl.x0 };

const tankCenter = { x: 25700, y: 9010 };
const reserveMm = rect(tankCenter.x - 375, tankCenter.y - 375, tankCenter.x + 375, tankCenter.y + 375);
const dhw = {
  ...previous.dhw, centerMm: tankCenter, reserveMm,
  serviceMm: rect(tankCenter.x - 300, reserveMm.y1, tankCenter.x + 300, reserveMm.y1 + 900),
};

const laundry = east(previous.laundry, tankBayWestMm.x0 - previous.laundry.x1);
const laundryFillerMm = { ...laundry, y0: laundry.y1, y1: bathroom.y1 };
const vanityCabinetMm = { ...previous.basin, x1: bathroom.x0 + 850 };
const basinCounterExtensionMm = { ...vanityCabinetMm, x0: vanityCabinetMm.x1, x1: vanityCabinetMm.x1 + 185 };
const basin = { ...vanityCabinetMm, x1: basinCounterExtensionMm.x1 };
const basinBowlCenterMm = { x: 23410, y: previous.basinBowlCenterMm.y };
const occupiedBasinMm = rect(basinBowlCenterMm.x - 350, basin.y0 - 650, basinBowlCenterMm.x + 350, basin.y0);
const cabinetModules = [{ kind: 'basin', rectMm: basin }, { kind: 'laundry', rectMm: laundry }] as const;
const cabinetRunMm = unionBounds(cabinetModules.map(unit => unit.rectMm));
const openBayMm = rect(basin.x1, laundry.y0, laundry.x0, bathroom.y1);
const laundryFaceGapMm = openBayMm.x1 - openBayMm.x0;

// The sketch retains a west-facing appliance. Its desired loading area now overlaps
// the vanity. Keep the interference in the model so the overlay can show exactly where.
const laundryLoadingMm = { ...laundry, x0: laundry.x0 - 800, x1: laundry.x0 };
const laundryCollisionMm = rect(Math.max(laundryLoadingMm.x0, basin.x0), Math.max(laundryLoadingMm.y0, basin.y0),
  Math.min(laundryLoadingMm.x1, basin.x1), Math.min(laundryLoadingMm.y1, basin.y1));
const basinBypassMm = { ...occupiedBasinMm, y0: bathroom.y0, y1: occupiedBasinMm.y0 };
const laundryBypassMm = { ...laundryLoadingMm, y0: bathroom.y0, y1: laundryLoadingMm.y0 };
const occupiedAisleMm = basinBypassMm.y1 - basinBypassMm.y0;
const loadingAisleMm = laundryBypassMm.y1 - laundryBypassMm.y0;
const freeAisleMm = showerEntryMm.y1 - showerEntryMm.y0;
const occupiedEntryStraightMm = occupiedBasinMm.y0 - (previous.bathDoor.startMm + previous.bathDoor.frameInsetMm);
const occupiedRouteMm = rect(bathroom.x0, 7603, previous.routeMm.x1, 8103);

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

export const RECESSED_TANK_STUDY = {
  ...previous, rooms, areas, wcFloor, wcCistern, wcBowl, wcApproachMm, technicalFloor, technicalRects, partitions,
  tankBayFloorMm, tankBayWestMm, tankBaySouthMm, showerWallMm, showerEntryMm, bathRects, dhw,
  cabinetModules, cabinetRunMm, openBayMm, towelRail: null, laundry, laundryFillerMm, basin, vanityCabinetMm,
  basinCounterExtensionMm, basinBowlCenterMm, occupiedBasinMm, laundryFaceGapMm, laundryLoadingMm, laundryCollisionMm,
  basinBypassMm, laundryBypassMm, freeAisleMm, occupiedAisleMm, loadingAisleMm, occupiedRouteMm, occupiedEntryStraightMm,
  aisleMm: dhw.serviceMm.y1 - dhw.serviceMm.y0,
};
