import { GARAGE_DEPTH_REVISION, HOUSE as baseline, SOURCES, SITE_SURFACES, ARCHIVED_SITE_SURFACES, ACTIVE_HOUSE_PLACEMENT, PARCEL_LAWN_INTERIOR_CUTOUTS_MM as siteCutouts, type Point2Mm } from './twin-active-site';
import { ACTIVE_CONCEPT, ACTIVE_LAYOUT_ID, OFFICE_FITOUT, totalActiveFloorAreaM2 } from './twin-interior';
import { withChildrenWindow } from './twin-children-design';
import { SERVICE_CORE_REVISION } from './technical-design';
import { LIVING_GABLE } from './living-gable';
import { formerOpening } from './office-comfort.json';
/** Same exterior/roof; C suite openings and client-approved children's glazing. */
/** Client revision, 13 Sep 2026: axes follow the current rooms and kitchen aisle. */
export const ACTIVE_WINDOW_POSITIONS = {
  // Keep the approved facade opening when the back joinery is fitted to its wall.
  kitchenStartYmm:11800,
  // Preserve the approved opening when H200 moves 50 mm toward the office.
  showerStartYmm:6801.5,
  // Client revision, 13 Sep 2026: move FRONT-07 150 mm east, toward the cabinet.
  // Its desk-side jamb now sits 100 mm beyond the desk's outer edge.
  officeFrontStartXmm:OFFICE_FITOUT.desk.footprintMm.x1+100,
};
const originalGardenPortal=baseline.facades.garden.openings.find(opening=>opening.id==='GARDEN-02')!;
// The archived C studies retain the side sash at its pre-R13 position. Keep the
// remaining facade openings in the same order and on the same axes in both views.
export const ARCHIVED_EAST_OPENINGS=baseline.facades.east.openings.map(o=>{
  if(o.id==='EAST-03')return {...o,...SERVICE_CORE_REVISION.exteriorDoor};
  if(o.id===formerOpening.id)return {...o,...formerOpening};
  return {...o,startYmm:o.id==='EAST-02'?ACTIVE_WINDOW_POSITIONS.showerStartYmm:
    o.id==='EAST-04'?ACTIVE_WINDOW_POSITIONS.kitchenStartYmm:o.startYmm};
});
/** Client screenshot, 15 Sep 2026: narrow the selected 2,500 mm portal symmetrically. */
export const ACTIVE_GARDEN_PORTAL={
  ...originalGardenPortal,
  startXmm:originalGardenPortal.startXmm+(originalGardenPortal.widthMm-2200)/2,
  widthMm:2200,
};

// The August instructions to remove the masonry pier belong to the historical A layout.
const commonHouseSources = baseline.sourceIds.filter(id =>
  id !== SOURCES.clientFireplaceRevision20260824.id &&
  id !== SOURCES.clientFireplacePositionRevision20260825.id);
export const ARCHIVED_HOUSE_SOURCE_IDS = {
  A: baseline.sourceIds,
  B: [...commonHouseSources, SOURCES.clientKylieXtra20261220.id],
} as const;
export const ARCHIVED_WING_END = baseline.porches.wingEnd;
const { westJambX, eastJambX } = LIVING_GABLE;
const sourceId = SOURCES.clientKylieGableR25.id;
const wingEnd = {
  ...ARCHIVED_WING_END,
  westPier: { ...ARCHIVED_WING_END.westPier, endXmm: westJambX },
  glazing: { ...ARCHIVED_WING_END.glazing, startXmm: westJambX, widthMm: eastJambX-westJambX, sourceId },
  gableWindow: { ...ARCHIVED_WING_END.gableWindow, startXmm: westJambX, endXmm: eastJambX, apexXmm: eastJambX, sourceId },
  backWall: { ...ARCHIVED_WING_END.backWall, startXmm: eastJambX },
};
export const HOUSE={...baseline,
  porches: {...baseline.porches, wingEnd},
  sourceIds: [...commonHouseSources, sourceId] as const,
  placement: ACTIVE_HOUSE_PLACEMENT,
  detailedRevision: { ...baseline.detailedRevision,
    placementStatus: ACTIVE_HOUSE_PLACEMENT.status,
    alignmentNote: 'C3 + požiadavka stavebníka z 13. 9. 2026: uličný aj pravý kolmý odstup 3 000 mm. Posun celého domu, bez zmeny rozmerov.',
  },
  // Current room geometry, including garage; never change the preserved D1 legend.
  floorAreaM2: totalActiveFloorAreaM2(),
  floorAreaAuthority: {
    kind: 'ACTIVE_ROOM_RECTANGLE_SUM',
    layoutId: ACTIVE_LAYOUT_ID,
    source: 'lib/twin-interior.ts:INTERIOR_ROOMS',
    includesGarage: true,
  } as const,
  historicalFloorArea: {
    areaM2: baseline.floorAreaM2,
    originalD1LegendAreaM2: baseline.originalFloorAreaM2,
    kind: 'D1_ROOM_LEGEND_PLUS_CLIENT_GARAGE_REVISION',
    sourceId: GARAGE_DEPTH_REVISION.sourceId,
  } as const,
  facades:{...baseline.facades,front:{...baseline.facades.front,
  openings:baseline.facades.front.openings.filter(o=>o.id!=='FRONT-04').map(opening=>({...withChildrenWindow(opening),
    startXmm:opening.id==='FRONT-02'?ACTIVE_CONCEPT.garageWindowStart:
      opening.id==='FRONT-03'?ACTIVE_CONCEPT.frontWindowStart:
      opening.id==='FRONT-07'?ACTIVE_WINDOW_POSITIONS.officeFrontStartXmm:withChildrenWindow(opening).startXmm,
  })).sort((a,b)=>a.startXmm-b.startXmm),
},garden:{...baseline.facades.garden,openings:baseline.facades.garden.openings.map(opening=>withChildrenWindow(opening.id==='GARDEN-02'?ACTIVE_GARDEN_PORTAL:opening))},
east:{...baseline.facades.east,openings:ARCHIVED_EAST_OPENINGS.filter(o=>o.id!==formerOpening.id)},
wingWest:{...baseline.facades.wingWest,opening:{...baseline.facades.wingWest.opening,frameWidthMm:35}},
}};

// Only archived assemblies retain the old splayed route. Their boundary gate
// and lowered street kerb are still centred on the original entrance.
const originalSideDoor=baseline.facades.east.openings.find(o=>o.id==='EAST-03')!;
const sideDoorShiftMm=SERVICE_CORE_REVISION.exteriorDoor.startYmm+SERVICE_CORE_REVISION.exteriorDoor.widthMm/2
  -originalSideDoor.startYmm-originalSideDoor.widthMm/2;
const alignHouseEdge=(points:readonly Point2Mm[])=>points.map(p=>Math.abs(p.x-HOUSE.facades.east.faceXmm)<=2?{...p,y:p.y+sideDoorShiftMm}:p);
const polygonAreaM2=(points:readonly Point2Mm[])=>Math.abs(points.reduce((sum,p,i)=>{
  const q=points[(i+1)%points.length];return sum+p.x*q.y-q.x*p.y;
},0))/2_000_000;
const sidePolygon=alignHouseEdge(ARCHIVED_SITE_SURFACES.sideEntryApproach.polygonMm);
const sidePrivatePolygon=alignHouseEdge(ARCHIVED_SITE_SURFACES.sideEntryApproach.privatePolygonMm);
export const ARCHIVED_SIDE_ENTRY_APPROACH={...ARCHIVED_SITE_SURFACES.sideEntryApproach,
  sourceId:SERVICE_CORE_REVISION.id,placementStatus:'CURRENT_DOOR_WITH_RETAINED_BOUNDARY_GATE',
  polygonMm:sidePolygon,privatePolygonMm:sidePrivatePolygon,areaM2:polygonAreaM2(sidePolygon),
  streetConnection:{...ARCHIVED_SITE_SURFACES.sideEntryApproach.streetConnection,privateAreaM2:polygonAreaM2(sidePrivatePolygon)},
};
export const ARCHIVED_PARCEL_LAWN_INTERIOR_CUTOUTS_MM = [sidePrivatePolygon, ...siteCutouts.slice(1)];
export const SIDE_ENTRY_APPROACH=SITE_SURFACES.sideEntryApproach;
export const PARCEL_LAWN_INTERIOR_CUTOUTS_MM=siteCutouts;
