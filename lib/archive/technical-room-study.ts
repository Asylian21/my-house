import { area, rect } from '../floor-plan-concept';
import { R18_HEATING, sidePassage, straightPassage, PREVIOUS_SERVICE_CORE, R18_SERVICE_CORE, wallHeatingFitout } from '../technical-design';
import { BATHROOM_FITOUT as originalBathroom } from '../twin-interior-baseline';
import { HOUSE } from '../twin-active-house';
import {
  BATHROOM_FITOUT as currentBath, INTERIOR_DOORS, INTERIOR_WALLS, WC_FITOUT as currentWc,
  type RectMm,
} from '../twin-interior';

/** Local C/B/B comparison. These keys never select a main plan or a heating size. */
export const CORE_VIEWS = ['today', 'row', 'r9', 'wider', 'setback'] as const;
export type CoreView = (typeof CORE_VIEWS)[number];
export const CORE_CAMERAS = ['overview', 'entry', 'passage', 'service', 'duct', 'kitchen', 'climate', 'bath', 'wc'] as const;
export type CameraView = (typeof CORE_CAMERAS)[number];
export const TARGET_SHIFT_MM = R18_SERVICE_CORE.shiftMm;
export const BOILER_GUIDE = { side: 500, rear: 500, front: 2000 } as const;
export const FINISH_MM = 10;
// The comparison is a record of the R5–R18 shell, including the 900 mm shower.
const {bathroomEastMm:east,technicalWestMm:west}=R18_SERVICE_CORE;
const wc=rect(22783,8912,east,10712),utility=rect(west,7741,27510,10712);
const bathWest=rect(22783,6552,east,8772),bathEast=rect(east,6552,27541,7601);
const kitchenDoor = INTERIOR_DOORS.find(d => d.id === 'DOOR-103-107')!;
const wcDoor = INTERIOR_DOORS.find(d => d.id === 'DOOR-102-106')!;
const bathDoor = INTERIOR_DOORS.find(d => d.id === 'DOOR-102-105')!;
export const CORE_DOORS = { kitchen: kitchenDoor, wc: wcDoor, bathroom: bathDoor, outside: R18_SERVICE_CORE.exteriorDoor };
export const SHOWER_WINDOW = HOUSE.facades.east.openings.find(o => o.id === 'EAST-02')!;
export const CORE_FIXED_WALLS = INTERIOR_WALLS.filter(w =>
  ['IW-SPINE-EAST-1', 'IW-SPINE-EAST-2', 'IW-STUDY-NORTH', 'C-KITCHEN-BEARING-WALL',
    'C-KITCHEN-BEARING-WALL-E', 'C-WC-DOOR-JAMB'].includes(w.id)
).map(w => ({ ...w, rectMm: { ...w.rectMm, y0: Math.max(w.rectMm.y0, bathWest.y0 - 187.5) } }));
const facade = HOUSE.facades.east.faceXmm;
type SideDoor = typeof R18_SERVICE_CORE.exteriorDoor | typeof PREVIOUS_SERVICE_CORE.exteriorDoor;
const facadeWalls = (outer: SideDoor) => [
  rect(bathEast.x1, bathEast.y0 - 187.5, facade, SHOWER_WINDOW.startYmm),
  rect(bathEast.x1, SHOWER_WINDOW.startYmm + SHOWER_WINDOW.widthMm, facade, utility.y0),
  rect(utility.x1, utility.y0, facade, outer.startYmm),
  rect(utility.x1, outer.startYmm + outer.widthMm, facade, utility.y1),
  rect(bathEast.x1, utility.y1, facade, kitchenDoor.wallSpanMm[1]),
];
const leftEdge = (r:RectMm,dx:number) => ({...r,x0:r.x0-dx});
const left = (r: RectMm, dx: number) => rect(r.x0 - dx, r.y0, r.x1 - dx, r.y1);
const shorten = (r: RectMm, dx: number) => ({ ...r, x1: r.x1 - dx });
const partitionIds = ['IW-BATH-105-EAST', 'IW-WC-EAST', 'IW-BATH-105-NORTH', 'IW-BATH-105-SOUTH-E'];
const historicalWalls:Record<string,RectMm>={
  'IW-BATH-105-EAST':rect(east,7741,west,8772), 'IW-WC-EAST':rect(east,8912,west,10712),
  'IW-BATH-105-NORTH':rect(22783,8772,west,8912), 'IW-BATH-105-SOUTH-E':rect(east,7601,27541,7741),
};
const partitions = INTERIOR_WALLS.filter(w => partitionIds.includes(w.id)).map(w=>({...w,rectMm:historicalWalls[w.id]}));
const base = wallHeatingFitout({westFaceMm:PREVIOUS_SERVICE_CORE.technicalWestMm+FINISH_MM});

export { PASSAGE_WIDTH_MM } from '../technical-design';
export function studyEntrance(door:SideDoor) {
  const endY = door.startYmm + door.widthMm;
  return {
    door, ...sidePassage(door,'SOUTH_JAMB'),
    moveMm:door.startYmm-PREVIOUS_SERVICE_CORE.exteriorDoor.startYmm,
    wallReturnMm:utility.y1-endY, facadeWalls:facadeWalls(door),
  };
}

// R9 and the earlier row studies share a 200 mm entrance shift and
// the original condenser and heater positions.
const r9Door={...PREVIOUS_SERVICE_CORE.exteriorDoor,startYmm:9200};

export function technicalRoomStudy(view: CoreView, withRack = true, keepWc = false) {
  const shift = view === 'wider' || view === 'r9' || view === 'setback' ? TARGET_SHIFT_MM : 0;
  const wcShift = keepWc ? 0 : shift;
  // Transform today's fixtures directly into the requested study frame.
  const dx = shift - TARGET_SHIFT_MM, wcDx = wcShift - TARGET_SHIFT_MM;
  const technical = leftEdge(utility, wcDx);
  const bay = shift > wcShift ? rect(utility.x0-dx,utility.y0,technical.x0,bathWest.y1) : null;
  const clear = rect(technical.x0 + FINISH_MM, technical.y0 + FINISH_MM,
    technical.x1 - FINISH_MM, technical.y1 - FINISH_MM);
  const toilet = shorten(wc, wcDx);
  // Only the return of the L changes. The shower, its glazing and its approach stay in place.
  const bathroom = [shorten(bathWest, dx), leftEdge(bathEast, dx)];
  const walls = partitions.map(w => {
    const r = w.rectMm;
    if (w.id === 'IW-BATH-105-NORTH') return { ...w, rectMm: shorten(r, wcDx) };
    if (w.id === 'IW-BATH-105-SOUTH-E') return { ...w, rectMm: leftEdge(r, dx) };
    return { ...w, rectMm: left(r, w.id==='IW-WC-EAST' ? wcDx : dx) };
  });
  const wcOffset = currentWc.basin.footprintMm.x1-toilet.x1;
  const bathOffset = currentBath.builtIn.footprintMm.x1-bathroom[0].x1;
  const wcFitout = {
    ...currentWc,
    // Preserve the toilet waste position. Move only the wall-mounted basin and its mirror.
    basin: { ...currentWc.basin, footprintMm: left(currentWc.basin.footprintMm, wcOffset) },
    clearFloorRectMm: shorten(currentWc.clearFloorRectMm, wcOffset),
  };
  const run = currentBath.builtIn;
  const bathFitout = {
    ...currentBath,shower:originalBathroom.shower,
    builtIn: {
      ...run, footprintMm: shorten(run.footprintMm, bathOffset),
      basin: { ...run.basin, footprintMm: left(run.basin.footprintMm, bathOffset / 2) },
      appliances: run.appliances.map(a => ({ ...a, footprintMm: left(a.footprintMm, bathOffset) })),
    },
    clearFloorRectMm: shorten(currentBath.clearFloorRectMm, bathOffset),
    applianceServiceRectMm: left(currentBath.applianceServiceRectMm, bathOffset),
  };
  const vanityEnd = bathFitout.builtIn.appliances[0].footprintMm.x0 - 36;
  const vanity = { ...bathFitout.builtIn.footprintMm, x1: vanityEnd };
  const tower = { ...bathFitout.builtIn.footprintMm, x0: vanityEnd };
  const heating = view === 'today' ? base : view==='wider' && !keepWc && withRack ? R18_HEATING : wallHeatingFitout({
    serviceWestMm:clear.x0, withRack,
    ...(view==='wider'?{}:{hopperSide:'EAST',condenserYmm:10590,dhwCenterYmm:9025}),
    inRow: true, westFaceMm: (bay ?? technical).x0+FINISH_MM,
    rearGapMm: view === 'setback' ? BOILER_GUIDE.rear : base.boiler.modeledRearClearanceMm,
  });
  const { accumulator: tank, boiler } = heating;
  const radius = tank.outerDiameterMm / 2;
  const tankRect = rect(tank.centerMm.x - radius, tank.centerMm.y - radius,
    tank.centerMm.x + radius, tank.centerMm.y + radius);
  const equipment = heating.equipment;
  const gap = view === 'today' ? null : boiler.assemblyFootprintMm.x0 - tankRect.x1;
  const portGap = gap === null ? null : gap - tank.connectionProjectionMm;
  // Show the side setback as a collision check, never build a boiler through
  // the four ports. The rear setback remains visible in both 2D and 3D.
  const sideLimit = clear.x1 - BOILER_GUIDE.side - boiler.catalogueSizeMm.width;
  const sideCheck = view === 'setback' ? {
    bodyX: sideLimit, overlap: tankRect.x1 + tank.connectionProjectionMm - sideLimit,
  } : null;
  // Unobstructed floor shared by maintenance and daily handling. No built-in furniture here.
  // Reserve 10 mm beyond the HRV trim and keep clear of the tank and boiler.
  const staging = equipment && rect(equipment.ventilation.footprintMm.x1+10, tankRect.y1,
    boiler.assemblyFootprintMm.x0, clear.y1-10);
  // The round jacket clears the finished corner although its rectangular bounds overlap the return.
  const cornerGap = bay ? Math.hypot(tank.centerMm.x-clear.x0,bay.y1-FINISH_MM-tank.centerMm.y)-radius : null;
  const areas = { technical: area(bay ? [technical,bay] : [technical]), wc: area([toilet]), bathroom: area(bathroom) };
  const targetDepth = BOILER_GUIDE.rear + boiler.model.body.y1 - boiler.model.body.y0 + BOILER_GUIDE.front;
  const flueOffset = heating.flue.stack.centerMm.x - heating.flue.centerMm.x;
  const entry = studyEntrance(view==='today' ? PREVIOUS_SERVICE_CORE.exteriorDoor : view==='wider' ? R18_SERVICE_CORE.exteriorDoor : r9Door);
  // The outside end is beyond the sweep of the leaf, even with a 300 mm radius.
  // Only the former arrangement and the deeper service setback require a detour.
  const passage = [
    [26470, 11370],
    ...(view==='today' ? [[26470,9920],[26980,9618],[27470,9595],[27775,entry.axisY]]
      : view==='setback' ? [[26470,9768],[26980,9768],[27470,entry.axisY]]
      : [[26470,entry.axisY]]),
    [29000,entry.axisY],
  ];
  return {
    view, shift, wcShift, technical, bay, cornerGap, clear, toilet, bathroom, walls, areas, heating, tankRect, vanity, tower,
    wcFitout, bathFitout, equipment, staging, gap, portGap, sideCheck, targetDepth,
    flueOffset, entry, passage, passageCheck:view==='wider'||view==='r9'?straightPassage(heating,entry.axisY):null,
    depthShortfall: targetDepth - (clear.y1 - clear.y0),
    wcApproach: wcFitout.basin.footprintMm.x0 - toilet.x0,
    // Preserve the actual leaf swing including the hinge offset beyond the lining.
    openWcLeafToBasin: wcFitout.basin.footprintMm.x0 -
      (wcDoor.wallSpanMm[1] + (wcDoor.hingeOffsetMm ?? 0) + wcDoor.leafWidthMm),
  };
}
export type CoreStudy = ReturnType<typeof technicalRoomStudy>;
