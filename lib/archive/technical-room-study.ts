import { area, rect } from '../floor-plan-concept';
import { HEATING_MODELS, pelletFeedPath, PREVIOUS_SERVICE_CORE, SERVICE_CORE_REVISION, wallHeatingFitout } from '../technical-design';
import { HOUSE } from '../twin-active-house';
import {
  BATHROOM_FITOUT, INTERIOR_DOORS, INTERIOR_ROOMS, INTERIOR_WALLS, WC_FITOUT,
  type RectMm,
} from '../twin-interior';

/** Local C/B/B comparison. These keys never select a main plan or a heating size. */
export const CORE_VIEWS = ['today', 'row', 'wider', 'setback'] as const;
export type CoreView = (typeof CORE_VIEWS)[number];
export const CORE_CAMERAS = ['overview', 'entry', 'passage', 'service', 'climate', 'bath', 'wc'] as const;
export type CameraView = (typeof CORE_CAMERAS)[number];
export const TARGET_SHIFT_MM = SERVICE_CORE_REVISION.shiftMm;
export const BOILER_GUIDE = { side: 500, rear: 500, front: 2000 } as const;
export const FINISH_MM = 10;
const room = (id: string) => INTERIOR_ROOMS.find(r => r.id === id)!;
const [wc] = room('ROOM-1-06').rectsMm;
const [utility] = room('ROOM-1-07').rectsMm;
const [bathWest, bathEast] = room('ROOM-1-05').rectsMm;
const kitchenDoor = INTERIOR_DOORS.find(d => d.id === 'DOOR-103-107')!;
const wcDoor = INTERIOR_DOORS.find(d => d.id === 'DOOR-102-106')!;
const bathDoor = INTERIOR_DOORS.find(d => d.id === 'DOOR-102-105')!;
export const CORE_DOORS = { kitchen: kitchenDoor, wc: wcDoor, bathroom: bathDoor, outside: SERVICE_CORE_REVISION.exteriorDoor };
export const SHOWER_WINDOW = HOUSE.facades.east.openings.find(o => o.id === 'EAST-02')!;
export const CORE_FIXED_WALLS = INTERIOR_WALLS.filter(w =>
  ['IW-SPINE-EAST-1', 'IW-SPINE-EAST-2', 'IW-STUDY-NORTH', 'C-KITCHEN-BEARING-WALL',
    'C-KITCHEN-BEARING-WALL-E', 'C-WC-DOOR-JAMB'].includes(w.id)
).map(w => ({ ...w, rectMm: { ...w.rectMm, y0: Math.max(w.rectMm.y0, bathWest.y0 - 187.5) } }));
const facade = HOUSE.facades.east.faceXmm;
const outer = CORE_DOORS.outside;
export const CORE_FACADE = [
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
const partitions = INTERIOR_WALLS.filter(w => partitionIds.includes(w.id));
const base = wallHeatingFitout({westFaceMm:PREVIOUS_SERVICE_CORE.technicalWestMm+FINISH_MM});

// The open leaf and handle occupy the south side. Use the clear opening's
// centre, not the midpoint of the 900 mm masonry opening (see facadePassage).
const exitAxisY = outer.startYmm + (outer.widthMm + 96) / 2;
const pathWidth = 600;

function comparePassages(heating:ReturnType<typeof wallHeatingFitout>, passage:number[][]) {
  const {boiler, storage, accumulator} = heating;
  const {outlet, motorSize} = pelletFeedPath(boiler);
  const x = boiler.originMm.x + outlet.x, y = boiler.originMm.y + outlet.y;
  const motor = rect(x-motorSize/2, y-motorSize/2, x+motorSize/2, y+motorSize/2);
  const burner = boiler.burner.footprintMm;
  const straight = rect(boiler.body.footprintMm.x0, exitAxisY-pathWidth/2,
    heating.flue.stack.facadeXmm-150, exitAxisY+pathWidth/2);
  const overlap = (part:RectMm) => {
    const x0 = Math.max(straight.x0, part.x0), y0 = Math.max(straight.y0, part.y0);
    const x1 = Math.min(straight.x1, part.x1), y1 = Math.min(straight.y1, part.y1);
    return x1>x0 && y1>y0 ? rect(x0, y0, x1, y1) : rect(x0, y0, x0, y0);
  };
  // This south-east approach runs between two opposite corners. Measure the
  // shortest perpendicular distance to the swept path, including its turns.
  const margin = (px:number, py:number) => {
    let distance = Infinity;
    for (let i=1;i<passage.length;i++) {
      const [ax,ay]=passage[i-1], [bx,by]=passage[i];
      const dx=bx-ax, dy=by-ay;
      const t = Math.max(0, Math.min(1, ((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy)));
      distance = Math.min(distance, Math.hypot(px-ax-t*dx, py-ay-t*dy));
    }
    return distance-pathWidth/2;
  };
  return {
    widthMm:pathWidth, doorWidthMm:accumulator.transport.clearWidthMm, straight,
    motorOverlap:overlap(motor), burnerOverlap:overlap(burner),
    motorMarginMm:margin(motor.x1, motor.y1),
    cabinetMarginMm:margin(storage.footprintMm.x0, storage.footprintMm.y0),
  };
}

export function technicalRoomStudy(view: CoreView, withRack = true, keepWc = false) {
  const shift = view === 'wider' || view === 'setback' ? TARGET_SHIFT_MM : 0;
  const wcShift = keepWc ? 0 : shift;
  // C/B/B already has the straight +150 mm wall. Only historical views move it back.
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
  const wcFitout = {
    ...WC_FITOUT,
    // Preserve the toilet waste position. Move only the wall-mounted basin and its mirror.
    basin: { ...WC_FITOUT.basin, footprintMm: left(WC_FITOUT.basin.footprintMm, wcDx) },
    clearFloorRectMm: shorten(WC_FITOUT.clearFloorRectMm, wcDx),
  };
  const run = BATHROOM_FITOUT.builtIn;
  const bathFitout = {
    ...BATHROOM_FITOUT,
    builtIn: {
      ...run, footprintMm: shorten(run.footprintMm, dx),
      basin: { ...run.basin, footprintMm: left(run.basin.footprintMm, dx / 2) },
      appliances: run.appliances.map(a => ({ ...a, footprintMm: left(a.footprintMm, dx) })),
    },
    clearFloorRectMm: shorten(BATHROOM_FITOUT.clearFloorRectMm, dx),
    applianceServiceRectMm: left(BATHROOM_FITOUT.applianceServiceRectMm, dx),
  };
  const vanityEnd = bathFitout.builtIn.appliances[0].footprintMm.x0 - 36;
  const vanity = { ...bathFitout.builtIn.footprintMm, x1: vanityEnd };
  const tower = { ...bathFitout.builtIn.footprintMm, x0: vanityEnd };
  const heating = view === 'today' ? base : view==='wider' && !keepWc && withRack ? HEATING_MODELS['B-wall'] : wallHeatingFitout({
    serviceWestMm:clear.x0, withRack,
    inRow: true, westFaceMm: (bay ?? technical).x0+FINISH_MM,
    rearGapMm: view === 'setback' ? BOILER_GUIDE.rear : base.boiler.modeledRearClearanceMm,
  });
  const { accumulator: tank, boiler } = heating;
  const radius = tank.outerDiameterMm / 2;
  const tankRect = rect(tank.centerMm.x - radius, tank.centerMm.y - radius,
    tank.centerMm.x + radius, tank.centerMm.y + radius);
  const equipment = heating.equipment;
  const gap = view === 'today' ? null : boiler.body.footprintMm.x0 - tankRect.x1;
  const portGap = gap === null ? null : gap - tank.connectionProjectionMm;
  // Show the side setback as a collision check, never build a boiler through
  // the four ports. The rear setback remains visible in both 2D and 3D.
  const sideLimit = clear.x1 - BOILER_GUIDE.side - boiler.catalogueSizeMm.width;
  const sideCheck = view === 'setback' ? {
    bodyX: sideLimit, overlap: tankRect.x1 + tank.connectionProjectionMm - sideLimit,
  } : null;
  // Unobstructed floor shared by maintenance and daily handling. No built-in furniture here.
  // Reserve 10 mm for the gauge and controls beyond the nominal housings.
  const staging = equipment && rect(equipment.dhw.footprintMm.x1+10, tankRect.y1,
    boiler.assemblyFootprintMm.x0, equipment.ventilation.footprintMm.y0-10);
  // The round jacket clears the finished corner although its rectangular bounds overlap the return.
  const cornerGap = bay ? Math.hypot(tank.centerMm.x-clear.x0,bay.y1-FINISH_MM-tank.centerMm.y)-radius : null;
  const areas = { technical: area(bay ? [technical,bay] : [technical]), wc: area([toilet]), bathroom: area(bathroom) };
  const targetDepth = BOILER_GUIDE.rear + boiler.model.body.y1 - boiler.model.body.y0 + BOILER_GUIDE.front;
  const flueOffset = heating.flue.stack.centerMm.x - heating.flue.centerMm.x;
  // Centreline for a 600 mm moving envelope through the two OPEN leaves.
  // The scene test checks the actual frame, handles, auger and hose along this line.
  const passage = view === 'wider' ? [
    [26470, 11370], [26470, 9960], [27260, exitAxisY], [28610, exitAxisY],
  ] : [
    [26460, 11370], [26460, 9920],
    ...(view === 'setback' ? [[26780, 9770], [27080, 9680]] : [[26980, 9618]]),
    [27470, 9595], [27775, exitAxisY], [28610, exitAxisY],
  ];
  return {
    view, shift, wcShift, technical, bay, cornerGap, clear, toilet, bathroom, walls, areas, heating, tankRect, vanity, tower,
    wcFitout, bathFitout, equipment, staging, gap, portGap, sideCheck, targetDepth,
    flueOffset, passage, passageCheck:view==='wider'?comparePassages(heating,passage):null,
    depthShortfall: targetDepth - (clear.y1 - clear.y0),
    wcApproach: wcFitout.basin.footprintMm.x0 - toilet.x0,
    // Preserve the actual leaf swing including the hinge offset beyond the lining.
    openWcLeafToBasin: wcFitout.basin.footprintMm.x0 -
      (wcDoor.wallSpanMm[1] + (wcDoor.hingeOffsetMm ?? 0) + wcDoor.leafWidthMm),
  };
}
export type CoreStudy = ReturnType<typeof technicalRoomStudy>;
