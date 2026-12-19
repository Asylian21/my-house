import { area, rect } from '../floor-plan-concept';
import { unionBounds, type PlanItem, type PlanMesh } from '../plan-documentation';
import { INTERIOR_DOORS, KITCHEN_DESIGN, KITCHEN_ISLAND, WC_FITOUT } from '../twin-interior';
import { hideHeatPumpStudyMesh, STUDY_ROOMS, STUDY_TECH_PARTITION } from './heat-pump-study';

const bathroom = STUDY_ROOMS.find(room => room.number === '1.05')!;
const wc = STUDY_ROOMS.find(room => room.number === '1.06')!;
const technical = STUDY_ROOMS.find(room => room.number === '1.07')!;
const [bathWest] = bathroom.rectsMm;
const [wcBase] = wc.rectsMm;
const [technicalBase] = technical.rectsMm;
const partitionThickness = STUDY_TECH_PARTITION.y1 - STUDY_TECH_PARTITION.y0;

export const WC_STUDY_LAUNDRY_RECESS = rect(24143, bathWest.y1, 24883, bathWest.y1 + 750);
const recess = WC_STUDY_LAUNDRY_RECESS;
const lowerWcEast = recess.x0 - partitionThickness;
const lowerTechnicalWest = recess.x1 + partitionThickness;
const recessWallEnd = recess.y1 + partitionThickness;

// The open mouth faces the bathroom. The tower is set 50 mm back from that line.
export const WC_STUDY_LAUNDRY = rect(recess.x0 + 30, recess.y1 - 700, recess.x1 - 30, recess.y1);
export const WC_STUDY_BASIN = rect(bathWest.x1 - 1030, bathWest.y0, bathWest.x1 - 30, bathWest.y0 + 450);
export const WC_STUDY_TOWEL_RAIL = rect(bathWest.x0 + 30, bathWest.y1 - 90, bathWest.x0 + 630, bathWest.y1);

export const WC_STUDY_PARTITIONS = [
  rect(bathWest.x0, recess.y0, recess.x0, wcBase.y0),
  rect(recess.x1, recess.y0, technicalBase.x1, technicalBase.y0),
  rect(lowerWcEast, wcBase.y0, recess.x0, recess.y1),
  rect(recess.x1, technicalBase.y0, lowerTechnicalWest, recess.y1),
  rect(lowerWcEast, recess.y1, lowerTechnicalWest, recessWallEnd),
  rect(wcBase.x1, recessWallEnd, technicalBase.x0, technicalBase.y1),
];

const lowerWc = rect(wcBase.x0, wcBase.y0, lowerWcEast, recessWallEnd);
const upperWc = rect(wcBase.x0, recessWallEnd, wcBase.x1, wcBase.y1);
const lowerTechnical = rect(lowerTechnicalWest, technicalBase.y0, technicalBase.x1, recessWallEnd);
const upperTechnical = rect(technicalBase.x0, recessWallEnd, technicalBase.x1, technicalBase.y1);

const reserveMm = rect(lowerTechnicalWest + 40, technicalBase.y0 + 50, lowerTechnicalWest + 790, technicalBase.y0 + 800);
export const WC_STUDY_DHW = {
  // The circle is a planning footprint for a standalone cylinder. Height and
  // the removal envelope, including feet and connections, depend on the product.
  centerMm: { x: (reserveMm.x0 + reserveMm.x1) / 2, y: (reserveMm.y0 + reserveMm.y1) / 2 },
  diameterMm: 650,
  reserveMm,
  serviceMm: rect(reserveMm.x1, reserveMm.y0 + 75, reserveMm.x1 + 900, reserveMm.y1 - 75),
};

const ventilation = rect(technicalBase.x1 - 450, technicalBase.y0 + 40, technicalBase.x1, technicalBase.y0 + 690);
export const WC_STUDY_EQUIPMENT = [
  { label: 'TČ', name: 'Rezerva pre vnútornú jednotku tepelného čerpadla', rectMm: rect(technicalBase.x1 - 450, 10030, technicalBase.x1, 10640) },
  { label: 'Rozdeľovač', name: 'Plytká rezerva pre rozdeľovač podlahového vykurovania', rectMm: rect(technicalBase.x0, 10010, technicalBase.x0 + 310, 10640) },
  { label: 'VZT', name: 'Rezerva pre rekuperáciu', rectMm: ventilation },
];

const techDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-103-107')!;
const doorCenter = techDoor.startMm + techDoor.widthMm / 2;
export const WC_STUDY_DHW_ACCESS = {
  doorId: techDoor.id,
  doorRoughWidthMm: techDoor.widthMm,
  doorLeafWidthMm: techDoor.leafWidthMm,
  clearWidthVerified: false,
  kitchenSidePassageMm: KITCHEN_ISLAND.eastReturnWorktopRectMm.x0 - KITCHEN_DESIGN.backWorktopRectMm.x1,
  technicalSideAisleMm: ventilation.x0 - reserveMm.x1,
  approachMm: rect(doorCenter - 450, technicalBase.y0, doorCenter + 450, technicalBase.y1),
};

const wcCenter = (lowerWc.x0 + lowerWc.x1) / 2;
const existingWcCenter = (WC_FITOUT.toilet.footprintMm.x0 + WC_FITOUT.toilet.footprintMm.x1) / 2;
export const WC_STUDY_MESH_OFFSETS_X_MM = new Map([
  [`${WC_FITOUT.id}-COMPACT-BASIN`, wcBase.x1 - WC_FITOUT.basin.footprintMm.x1],
  [`${WC_FITOUT.id}-WALL-HUNG-WC`, wcCenter - existingWcCenter],
]);

const proposals = new Map([
  [bathroom.id, { rectsMm: [...bathroom.rectsMm, recess], standingPointMm: { x: 23560, y: 7655 } }],
  [wc.id, { rectsMm: [lowerWc, upperWc], standingPointMm: { x: 23520, y: 9660 } }],
  [technical.id, { rectsMm: [lowerTechnical, upperTechnical], standingPointMm: { x: 26265, y: 10020 } }],
]);

export const WC_STUDY_ROOMS = STUDY_ROOMS.map(room => {
  const proposal = proposals.get(room.id);
  return proposal ? { ...room, ...proposal, area: area(proposal.rectsMm), bounds: unionBounds(proposal.rectsMm) } : room;
});

export const WC_STUDY_ROOM_AREAS = [bathroom, wc, technical].map(room => ({
  id: room.id,
  name: room.name,
  original: room.area,
  proposed: area(proposals.get(room.id)!.rectsMm),
}));

const replacedItems = new Set([
  'Vnútorná stena IW-BATH-105-NORTH',
  'Vnútorná stena IW-WC-EAST',
  '1.06-Obklad stien',
]);

export function hideHeatPumpWcStudyMesh(item: PlanItem, mesh: PlanMesh) {
  return replacedItems.has(item.id) || hideHeatPumpStudyMesh(item, mesh);
}
