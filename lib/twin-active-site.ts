import * as c3 from './twin-site';
import access from './side-access.json';
import { ACTIVE_HOUSE_PLACEMENT, siteToHouseFrameMm } from './twin-house-placement';
import type { Point2Mm, FenceRunMm, PhysicalFenceRunMm } from './twin-site';

// Original C3 recipes remain available in twin-site and historical snapshots.
export * from './twin-site';
export { sjtskToLocalMm, ACTIVE_HOUSE_PLACEMENT, ACTIVE_LOCAL_ORIGIN_SJTSK_MM } from './twin-house-placement';

const rebase = siteToHouseFrameMm;
const ring = (points: readonly Point2Mm[]) => points.map(rebase);
const rings = (polygons: readonly (readonly Point2Mm[])[]) => polygons.map(ring);
const road = c3.ROAD_CONTEXT;
const frontAccessXs = new Set<number>([
  ...c3.SITE_SURFACES.driveway.polygonMm.map(p => p.x),
  ...c3.SITE_SURFACES.entry.polygonMm.map(p => p.x),
]);

export const ARCHIVED_ROAD_CONTEXT = Object.freeze({
  ...road,
  frontParcelEdgeMm: ring(road.frontParcelEdgeMm),
  frontOppositeParcelEdgeMm: ring(road.frontOppositeParcelEdgeMm),
  frontReservePolygonMm: ring(road.frontReservePolygonMm),
  // Straight garage/entry approaches follow the house through the street verge.
  frontReserveSurfacePolygonsMm: road.frontReserveSurfacePolygonsMm.map(points =>
    points.map(p => frontAccessXs.has(p.x) ? p : rebase(p))),
  frontagePolygonMm: ring(road.frontagePolygonMm),
  cornerParcelEdgeMm: ring(road.cornerParcelEdgeMm),
  cornerAsphaltEdgeMm: ring(road.cornerAsphaltEdgeMm),
  cornerReservePolygonMm: ring(road.cornerReservePolygonMm),
  cornerReserveSurfacePolygonsMm: rings(road.cornerReserveSurfacePolygonsMm),
  cornerOuterEdgeMm: ring(road.cornerOuterEdgeMm),
  cornerPolygonMm: ring(road.cornerPolygonMm),
  cornerCarriagewayPolygonMm: ring(road.cornerCarriagewayPolygonMm),
  visualReference: { ...road.visualReference,
    vergeClustersMm: road.visualReference.vergeClustersMm.map(p => ({ ...p, ...rebase(p) })),
  },
  streetLighting: { ...road.streetLighting, polesMm: ring(road.streetLighting.polesMm) },
  sideCurbAccessMm: {
    transitionStart: rebase({ x: 34270, y: 8750 }),
    gateStart: rebase({ x: 34268, y: 9250 }),
    gateEnd: rebase({ x: 34262, y: 11050 }),
    transitionEnd: rebase({ x: 34260, y: 11550 }),
  },
});

// Use the very same vertices on the paving, grass and dropped kerb. The
// cadastral and asphalt lines are slightly oblique in the house frame.
const { boundaryStartMm, boundaryEndMm, curb, gate }=access;
export const ROAD_CONTEXT = Object.freeze({
  ...ARCHIVED_ROAD_CONTEXT,
  sideCurbAccessMm: curb,
  cornerReserveSurfacePolygonsMm: ARCHIVED_ROAD_CONTEXT.cornerReserveSurfacePolygonsMm.map(ring=>ring.map(p=>{
    const old=ARCHIVED_ROAD_CONTEXT.sideCurbAccessMm;
    if(p.y===old.gateStart.y)return p.x===old.gateStart.x?curb.gateStart:boundaryStartMm;
    if(p.y===old.gateEnd.y)return p.x===old.gateEnd.x?curb.gateEnd:boundaryEndMm;
    return p;
  })),
});

const fence = c3.SITE_FENCE;
function rebaseFenceRun<T extends FenceRunMm | PhysicalFenceRunMm>(run: T) {
  return { ...run, pointsMm: run.pointsMm.map((p, i) => {
    // The front fence changes length at its cadastral end, retaining facade/gate fixings.
    if (run.id.endsWith('FRONT-LEFT') && i === run.pointsMm.length - 1) return p;
    if (run.id.endsWith('FRONT-RIGHT') && i === 0) return p;
    return rebase(p);
  }) };
}
const sideGate = fence.sidePedestrianGate;
export const ARCHIVED_SITE_FENCE = Object.freeze({
  ...fence,
  annotatedCenterlineRuns: fence.annotatedCenterlineRuns.map(rebaseFenceRun),
  fixedRuns: fence.fixedRuns.map(rebaseFenceRun),
  // Rigid translation preserves the 100 mm inset and shared side/rear miters.
  physicalFixedRuns: fence.physicalFixedRuns.map(rebaseFenceRun),
  vehicleGate: { ...fence.vehicleGate,
    availableStackPocketMm: fence.vehicleGate.availableStackPocketMm + ACTIVE_HOUSE_PLACEMENT.translationMm.x,
  },
  sidePedestrianGate: { ...sideGate,
    startMm: rebase(sideGate.startMm), endMm: rebase(sideGate.endMm),
    physicalStartMm: rebase(sideGate.physicalStartMm), physicalEndMm: rebase(sideGate.physicalEndMm),
    terminalFrameCenterMm: rebase(sideGate.terminalFrameCenterMm),
    supportPostCentersMm: ring(sideGate.supportPostCentersMm),
  },
});

// The gate follows the angled property line. The covered store is square to the house.
const { along } = gate;
const inward = { x: -along.y, y: along.x };
const move = (p:Point2Mm, distance:number, offset=0):Point2Mm=>({
  x:p.x+along.x*distance+inward.x*offset,
  y:p.y+along.y*distance+inward.y*offset,
});
const gateOnBoundary = (p:Point2Mm) => move(p,0,-fence.visualProposal.physicalBoundaryInsetMm);
const sidePedestrianGate = {
  ...sideGate,...gate,
  startMm:gateOnBoundary(gate.physicalStartMm),endMm:gateOnBoundary(gate.physicalEndMm),
  terminalFrameCenterMm:gate.physicalEndMm,
};
function closeFence<T extends FenceRunMm|PhysicalFenceRunMm>(run:T,start:Point2Mm,end:Point2Mm) {
  if(run.id.endsWith('EAST-UPPER'))return {...run,pointsMm:[run.pointsMm[0],start]};
  if(run.id.endsWith('EAST-LOWER'))return {...run,pointsMm:[end,run.pointsMm[1]]};
  return run;
}
export const SITE_FENCE = Object.freeze({
  ...ARCHIVED_SITE_FENCE,sidePedestrianGate,
  fixedRuns:ARCHIVED_SITE_FENCE.fixedRuns.map(run=>closeFence(run,sidePedestrianGate.startMm,sidePedestrianGate.endMm)),
  physicalFixedRuns:ARCHIVED_SITE_FENCE.physicalFixedRuns.map(run=>run.id.endsWith('FRONT-RIGHT')
    ? {...run, treatment:'SOLID_ALUMINIUM' as const}
    : closeFence(run,gate.physicalStartMm,gate.physicalEndMm)),
});
export const WOODCOURT_FENCE = SITE_FENCE.physicalFixedRuns.find(run=>run.id.endsWith('FRONT-RIGHT'))!;

// The opening is measured between posts. The moving leaf leaves a reveal at
// each post and pivots off its house-facing edge rather than the fence axis.
const reveal=(gate.clearWidthMm-gate.leafWidthMm)/2;
// Leaf points run from the hinge to the latch. Boundary points keep their survey order.
const south=move(gate.physicalStartMm,reveal), north=move(gate.physicalEndMm,-reveal);
const [startMm,endMm]=gate.hingeAtEnd?[north,south]:[south,north];
const swingSign=gate.hingeAtEnd?-1:1;
const hingeMm=move(startMm,0,gate.hingeInsetMm);
export function rotateSideGatePoint(p:Point2Mm,angleDeg=gate.openingDeg):Point2Mm {
  const radians=swingSign*angleDeg*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians);
  const x=p.x-hingeMm.x,y=p.y-hingeMm.y;
  return {x:hingeMm.x+c*x-s*y,y:hingeMm.y+s*x+c*y};
}
export const SIDE_GATE_LEAF=Object.freeze({
  startMm,endMm,hingeMm,widthMm:gate.leafWidthMm,openingDeg:gate.openingDeg,swingSign,
  openStartMm:rotateSideGatePoint(startMm),openEndMm:rotateSideGatePoint(endMm),
});

const { centerMm:rackCenter, along:rackAxis, ...rackSize } = access.firewoodRack;
const rackInward = {x:-rackAxis.y, y:rackAxis.x};
export const WOODCOURT_PAVING=Object.freeze(access.woodcourtPaving);

/** Millimetres from rack center. Positive inward faces the house, positive along faces the wicket. */
export function firewoodRackPoint(alongMm: number, inwardMm: number): Point2Mm {
  return {
    x:rackCenter.x+rackAxis.x*alongMm+rackInward.x*inwardMm,
    y:rackCenter.y+rackAxis.y*alongMm+rackInward.y*inwardMm,
  };
}

export const FIREWOOD_RACK = Object.freeze({
  id: 'SITE-FIREWOOD-RACK',
  label: 'Drevník do L',
  rows: 2,
  ...rackSize,
  centerMm: rackCenter,
  along:rackAxis,
  inward:rackInward,
  footprintMm: [
    firewoodRackPoint(-rackSize.widthMm / 2, -rackSize.depthMm / 2),
    firewoodRackPoint( rackSize.widthMm / 2, -rackSize.depthMm / 2),
    firewoodRackPoint( rackSize.widthMm / 2,  rackSize.depthMm / 2),
    firewoodRackPoint(-rackSize.widthMm / 2,  rackSize.depthMm / 2),
  ],
});

const arm = access.returnRack;
export const RETURN_RACK = Object.freeze({
  ...arm,
  id: 'SITE-FIREWOOD-RETURN',
  label: 'Drevník pri čelnom plote',
  rows: 1,
  heightMm: rackSize.heightMm,
  baseMm: rackSize.baseMm,
  footprintMm: [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>({
    x:arm.centerMm.x + x*arm.widthMm/2,
    y:arm.centerMm.y + y*arm.depthMm/2,
  })),
});

export const WOODCOURT_ROOF_MM = Object.freeze([
  RETURN_RACK.footprintMm[0], ...FIREWOOD_RACK.footprintMm.slice(0,3),
  RETURN_RACK.footprintMm[2], RETURN_RACK.footprintMm[3],
]);

export const CHOPPING_BLOCK = Object.freeze({
  ...access.choppingBlock,
  id: 'SITE-CHOPPING-BLOCK',
  label: 'Klát so zaseknutou sekerou',
  baseMm: rackSize.baseMm,
});

const approach = c3.SITE_SURFACES.sideEntryApproach;
const eastFaceX = c3.HOUSE.facades.east.faceXmm;
const approachBoundaryX = Math.min(...approach.privatePolygonMm.filter(p => p.x > eastFaceX + 2000).map(p => p.x));
const approachPoint = (p: Point2Mm): Point2Mm => {
  const fraction = Math.max(0, Math.min(1, (p.x - (eastFaceX - 2)) / (approachBoundaryX - (eastFaceX - 2))));
  return { x: p.x - ACTIVE_HOUSE_PLACEMENT.translationMm.x * fraction, y: p.y };
};
const privateApproach = approach.privatePolygonMm.map(approachPoint);
export const ARCHIVED_SITE_SURFACES = Object.freeze({
  ...c3.SITE_SURFACES,
  sideEntryApproach: { ...approach,
    polygonMm: approach.polygonMm.map(approachPoint),
    privatePolygonMm: privateApproach,
    roadReservePolygonMm: ring(approach.roadReservePolygonMm),
    areaM2: c3.polygonAreaM2(approach.polygonMm.map(approachPoint)),
    streetConnection: { ...approach.streetConnection, privateAreaM2: c3.polygonAreaM2(privateApproach) },
  },
});

const wallStart={x:access.doorFaceXmm,y:access.axisYmm-access.widthMm/2};
const wallEnd={x:access.doorFaceXmm,y:access.axisYmm+access.widthMm/2};
const polygonMm=[curb.gateEnd,curb.gateStart,wallStart,wallEnd,curb.gateEnd];
const privatePolygonMm=[boundaryEndMm,boundaryStartMm,wallStart,wallEnd,boundaryEndMm];
const roadReservePolygonMm=[curb.gateEnd,curb.gateStart,boundaryStartMm,boundaryEndMm,curb.gateEnd];
export const SITE_SURFACES = Object.freeze({
  ...c3.SITE_SURFACES,
  sideEntryApproach:{
    ...approach,polygonMm,privatePolygonMm,roadReservePolygonMm,
    placementStatus:'ALIGNED_WITH_EAST_03_AND_SIDE_GATE',
    areaM2:c3.polygonAreaM2(polygonMm),
    streetConnection:{
      ...approach.streetConnection,
      privateAreaM2:c3.polygonAreaM2(privatePolygonMm),
      roadReserveAreaM2:c3.polygonAreaM2(roadReservePolygonMm),
    },
  },
});

export const UTILITY_ROUTES = c3.UTILITY_ROUTES.map(route => ({ ...route,
  pointsMm: route.pointsMm.map(p => {
    if (route.status === 'EXISTING_CONTEXT') return rebase(p);
    // Keep internal water/sewer junctions together and taper only the street lead-ins.
    const fraction = route.id === 'UTIL-ELECTRICITY'
      ? Math.max(0, 1 - p.x / 7236)
      : Math.max(0, Math.min(1, -p.y / 1689));
    return { x: p.x - ACTIVE_HOUSE_PLACEMENT.translationMm.x * fraction, y: p.y };
  }),
}));

export const PARCEL_LAWN_INTERIOR_CUTOUTS_MM = Object.freeze([
  privatePolygonMm,
  ...c3.PARCEL_LAWN_INTERIOR_CUTOUTS_MM.slice(1),
]);
