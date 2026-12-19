import { area, rect } from '../floor-plan-concept';
import { unionBounds, type PlanItem, type PlanMesh } from '../plan-documentation';
import { BATHROOM_FITOUT, WC_FITOUT, type RectMm } from '../twin-interior';
import { STUDY_MESH_OFFSETS_Y_MM, STUDY_ROOMS, STUDY_SHOWER } from './heat-pump-study';
import {
  hideHeatPumpWcStudyMesh, WC_STUDY_BASIN, WC_STUDY_DHW, WC_STUDY_EQUIPMENT, WC_STUDY_ROOMS,
} from './heat-pump-wc-study';

const bathroom = STUDY_ROOMS.find(room => room.number === '1.05')!;
const wc = STUDY_ROOMS.find(room => room.number === '1.06')!;
const technical = STUDY_ROOMS.find(room => room.number === '1.07')!;
const [previousWest, previousEast] = bathroom.rectsMm;
const bathWallShift = 200;
const wcWallShift = -250;

const bathWest = { ...previousWest, y1: previousWest.y1 + bathWallShift };
const bathEast = { ...previousEast, y1: bathWest.y1 };
const wcFloor = { ...wc.bounds, x1: wc.bounds.x1 + wcWallShift, y0: wc.bounds.y0 + bathWallShift };
const technicalFloor = { ...technical.bounds, x0: technical.bounds.x0 + wcWallShift, y0: wcFloor.y0 };
const partitions = [
  rect(bathWest.x0, bathWest.y1, bathEast.x1, wcFloor.y0),
  rect(wcFloor.x1, wcFloor.y0, technicalFloor.x0, wcFloor.y1),
];

const laundry = rect(bathWest.x0, bathWest.y1 - 700, bathWest.x0 + 680, bathWest.y1);
const basin = WC_STUDY_BASIN;
// On the south wall, below the open entrance leaf and clear of the laundry loading area.
const towelRail = rect(basin.x0 - 682, bathWest.y0, basin.x0 - 82, bathWest.y0 + 90);
const shower = { ...bathEast, x0: STUDY_SHOWER.x0 };

function translate(r: RectMm, dx: number, dy: number): RectMm {
  return rect(r.x0 + dx, r.y0 + dy, r.x1 + dx, r.y1 + dy);
}

const tankDx = technicalFloor.x0 + 40 - WC_STUDY_DHW.reserveMm.x0;
const dhw = {
  diameterMm: WC_STUDY_DHW.diameterMm,
  centerMm: { x: WC_STUDY_DHW.centerMm.x + tankDx, y: WC_STUDY_DHW.centerMm.y + bathWallShift },
  reserveMm: translate(WC_STUDY_DHW.reserveMm, tankDx, bathWallShift),
  serviceMm: translate(WC_STUDY_DHW.serviceMm, tankDx, bathWallShift),
};
const [heatPump, manifold, previousVentilation] = WC_STUDY_EQUIPMENT;
const ventilation = { ...previousVentilation, rectMm: translate(previousVentilation.rectMm, 0, bathWallShift) };
const equipment = [
  heatPump,
  { ...manifold, rectMm: translate(manifold.rectMm, wcWallShift, 0) },
  ventilation,
];

const previousShowerId = `${BATHROOM_FITOUT.id}-WALK-IN-1250`;
const meshOffsetsX = new Map([[`${WC_FITOUT.id}-COMPACT-BASIN`, wcFloor.x1-WC_FITOUT.basin.footprintMm.x1]]);
const meshOffsetsY = new Map(STUDY_MESH_OFFSETS_Y_MM);
meshOffsetsY.delete(previousShowerId);
meshOffsetsY.set(`${WC_FITOUT.id}-WALL-HUNG-WC`, bathWallShift);

const floorUpdates = new Map([
  [bathroom.id, { rectsMm: [bathWest, bathEast], standingPointMm: { x: 23840, y: 7740 } }],
  [wc.id, { rectsMm: [wcFloor], standingPointMm: { x: 23520, y: 9890 } }],
  [technical.id, { rectsMm: [technicalFloor], standingPointMm: { x: 26180, y: 10030 } }],
]);
const rooms = STUDY_ROOMS.map(room => {
  const update = floorUpdates.get(room.id);
  return update ? { ...room, ...update, bounds: unionBounds(update.rectsMm), area: area(update.rectsMm) } : room;
});
const areas = [bathroom, wc, technical].map(room => ({
  id: room.id,
  name: room.name,
  original: WC_STUDY_ROOMS.find(previous => previous.id === room.id)!.area,
  proposed: rooms.find(updated => updated.id === room.id)!.area,
}));

export const STRAIGHT_STUDY = {
  rooms, areas, partitions, bathWest, bathEast, wcFloor, technicalFloor,
  laundry, basin, towelRail, shower, showerScreenMm: 400,
  dhw, equipment, meshOffsetsX, meshOffsetsY,
  passageMm: bathEast.y1 - bathEast.y0,
  towerSideMm: bathWest.x1 - laundry.x1,
  aisleMm: ventilation.rectMm.x0 - dhw.reserveMm.x1,
  hideMesh: (item: PlanItem, mesh: PlanMesh) => item.id === previousShowerId || hideHeatPumpWcStudyMesh(item, mesh),
};
