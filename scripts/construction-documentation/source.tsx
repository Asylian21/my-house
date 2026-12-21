import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExportSheet } from '../../app/koncept-2d/export-sheet';
import { HOUSE, SIDE_ENTRY_APPROACH } from '../../lib/twin-active-house';
import { ACTIVE_DESIGN } from '../../lib/twin-design-selection';
import { SITE_SURFACES, SITE_AXIS, ACTIVE_HOUSE_PLACEMENT, ACTIVE_LOCAL_ORIGIN_SJTSK_MM, ROAD_CONTEXT, SITE_FENCE, SIDE_GATE_LEAF, FIREWOOD_RACK, RETURN_RACK, CHOPPING_BLOCK, WOODCOURT_FENCE, WOODCOURT_ROOF_MM, WOODCOURT_PAVING } from '../../lib/twin-active-site';
import { INTERIOR_ROOMS, INTERIOR_DOORS, INTERIOR_WALLS, BATHROOM_FITOUT, ceilingElevationMm, WING_RIDGE_XMM } from '../../lib/twin-interior';
import { ACOUSTIC_ASSEMBLIES, ACOUSTIC_WALL_SPECS } from '../../lib/acoustic-walls';
import { CODED_OPENINGS, FACADES, GRID_X, GRID_Y, FOOTPRINT, SITE_BOUNDARY, SHELL_WALL_MESHES, INTERIOR_WALL_MESHES, MATERIAL_LEGEND, PLAN_EXTENT, TERRACES } from '../../lib/plan-export';
import { ACTIVE_JOINED_ROOF_PARAMETERS, deriveJoinedRoofGeometry, roofHeightMm } from '../../lib/twin-roof';
import { HEATING_MODELS, heatingModelFor } from '../../lib/technical-design';
import kitchenAir from '../../lib/kitchen-air.json';
import { cooling, formerOpening } from '../../lib/office-comfort.json';
import readingCorner from '../../lib/reading-corner.json';
import showerColumn from '../../lib/shower-column.json';
import { kylieProfile } from '../../lib/kylie-xtra';
import { K1, k1Masonry } from '../../lib/kylie-masonry';
import { K1_PLAN, masonryPlan } from '../../lib/kylie-plan';
import { LIVING_LAYOUTS, MASONRY_STOVE_B } from '../../lib/twin-living-layouts';
import h200Junction from '../../lib/h200-junction.json';
import { DECK_BOARD_LAYOUT } from '../../lib/deck-boards';
import { EXTERIOR_RENDER_STABILITY } from '../../lib/twin-viewport-contract';
import generated from '../../lib/plan-geometry.generated.json';
import { derivePorchEnvelope } from './porch-envelope';
import { CLIENT_BRIEF, elevationBasis, floorFromFoundation } from './client-brief';

/** Direct snapshot: never copy a second set of architectural dimensions. */
export function drawingSource() {
  const rooms = INTERIOR_ROOMS.map(r => ({...r, ceilingPoints: [...new Set(r.rectsMm.flatMap(v => [v.x0,WING_RIDGE_XMM,v.x1]))].sort((a,b)=>a-b).map(x=>({x,z:ceilingElevationMm(r,x)}))}));
  const living=INTERIOR_ROOMS.find(r=>r.number==='1.03')!;
  const westXmm=Math.min(...living.rectsMm.map(r=>r.x0));
  const vaultAt=(x:number)=>4850-(4850-living.clearHeightMm)*Math.min(1,Math.abs(x-WING_RIDGE_XMM)/(WING_RIDGE_XMM-westXmm));
  const porch=HOUSE.porches.wingEnd,g=porch.gableWindow;
  // Same profile equations as buildPorchCurtainWall; 30 mm is its frame clearance.
  const triangle={code:'O11',source:'lib/babylon-scene.ts:buildPorchCurtainWall',vertices:[[g.startXmm,g.bottomMm],[g.endXmm,g.bottomMm],[g.apexXmm,vaultAt(g.apexXmm)-30]],closure:[[westXmm,porch.ringBeam.topMm],[porch.backWall.endXmm+1,porch.ringBeam.topMm],[WING_RIDGE_XMM,vaultAt(WING_RIDGE_XMM)],[g.endXmm,vaultAt(g.endXmm)],[g.endXmm,g.bottomMm],[g.startXmm,g.bottomMm],[g.startXmm,vaultAt(g.startXmm)]]};
  const rp=ACTIVE_JOINED_ROOF_PARAMETERS,clearance=porch.ceilingClearanceMm;
  const roofAtX=(x:number)=>roofHeightMm(x<WING_RIDGE_XMM?'WING_INNER':'WING_OUTER',x,porch.gablePlaneYmm)-clearance;
  const crossing=clearance*HOUSE.roof.wingHalfSpanMm/(HOUSE.ridgeElevationMm-HOUSE.eavesElevationMm);
  const porchExteriorProfiles=[
    [[rp.wingInnerEaveXmm+crossing,HOUSE.eavesElevationMm],[g.startXmm,roofAtX(g.startXmm)],[g.startXmm,porch.ringBeam.topMm],[westXmm,porch.ringBeam.topMm],[westXmm,HOUSE.eavesElevationMm]],
    [[g.startXmm,g.bottomMm],[g.endXmm,triangle.vertices[2][1]],[g.endXmm,roofAtX(g.endXmm)],[g.startXmm,roofAtX(g.startXmm)]],
    [[g.endXmm,porch.ringBeam.topMm],[Math.max(...living.rectsMm.map(r=>r.x1)),porch.ringBeam.topMm],[Math.max(...living.rectsMm.map(r=>r.x1)),HOUSE.eavesElevationMm],[rp.maxXmm-crossing,HOUSE.eavesElevationMm],[WING_RIDGE_XMM,HOUSE.ridgeElevationMm-clearance],[g.endXmm,roofAtX(g.endXmm)]],
  ];
  // buildGables uses a vertical surface, not a specified structural wall assembly.
  const garageGable={source:'lib/babylon-scene.ts:buildGables',planeMm:HOUSE.originMm.x-8,vertices:[[HOUSE.originMm.y,HOUSE.eavesElevationMm],[HOUSE.originMm.y+HOUSE.lowerBar.depthMm/2,HOUSE.ridgeElevationMm],[HOUSE.originMm.y+HOUSE.lowerBar.depthMm,HOUSE.eavesElevationMm]]};
  const h200Joints=h200Junction.joints;
  const entry=SITE_SURFACES.entry;
  const heatingKey=heatingModelFor(ACTIVE_DESIGN.heatingLayout);
  const services=generated.meshes.filter(m=>m.heatingLayout===heatingKey);
  const chimneyBracket=services.find(m=>m.name.endsWith(' · CHIMNEY · nástenná konzola'));
  const branch=services.find(m=>m.name.endsWith(' · CHIMNEY · odbočka'));
  const cleanout=services.find(m=>m.name.endsWith(' · CHIMNEY · čistiace dvierka'));
  if(!chimneyBracket||!branch||!cleanout)throw new Error('Missing K2 components in the active projection');
  // Use the web plan silhouettes for the handed auger and the oblique tank ports.
  // Several ports at different heights share one top-view outline.
  const outlines=(tag:string)=>[...new Set(services.filter(m=>m.name.includes(tag)).map(m=>m.polygon))];
  const serviceProjection={
    auger:outlines(' · PELLET-AUGER · '), hose:outlines(' · PELLET-FEED-HOSE · '),
    tankPorts:outlines(' · hydraulické hrdlo '),
    jointElevationsMm:services.filter(m=>m.name.endsWith(' · CHIMNEY · spoj plášťa')).map(m=>(m.z0+m.z1)/2),
    branch:{z0:branch.z0,z1:branch.z1},
    cleanout:{z0:cleanout.z0,z1:cleanout.z1,widthMm:cleanout.rect.y1-cleanout.rect.y0},
  };
  const entryOpening=CODED_OPENINGS.find(o=>o.item.id.endsWith(` ${entry.accessOpeningId}`));
  if(!entryOpening?.facade)throw new Error('Main entry opening is missing from the canonical plan');
  const entryProposal={status:CLIENT_BRIEF.entrance.designStatus,doorCode:entryOpening.code,sourceId:entry.id,
    landingRectMm:{x0:Math.min(...entry.polygonMm.map(p=>p.x)),x1:Math.max(...entry.polygonMm.map(p=>p.x)),
      y0:entryOpening.facade.outer-CLIENT_BRIEF.entrance.proposedLandingDepthMm,y1:entryOpening.facade.outer},
    stepHeightMm:CLIENT_BRIEF.entrance.proposedRiserMm,minimumStepCount:CLIENT_BRIEF.entrance.minimumStepCount,
    absoluteElevations:CLIENT_BRIEF.entrance.absoluteElevations};
  // B-B cuts the stove outlet. The chimney behind it meets the roof on
  // a different axis, and only the plaster inside continues to the window.
  const {Stack,Apron,Vent,Crown}=k1Masonry();
  const top=(part:typeof Stack)=>Math.max(...part.vertices.map(([, ,z])=>z));
  const width=(points:typeof Stack.vertices)=>2*Math.max(...points.map(([x])=>Math.abs(x-K1.shaft.x)));
  const cap=Apron.vertices.filter(([, ,z])=>z>K1.shaft.top);
  const stove={...MASONRY_STOVE_B,source:K1.source,bodyMm:K1_PLAN.body,linerMm:K1_PLAN.liner,
    crown:{stackTopMm:top(Stack),widthMm:width(Crown.vertices),ventWidthMm:width(Vent.vertices),
      capWidthMm:width(cap),capBottomMm:Math.min(...cap.map(([, ,z])=>z)),capTopMm:top(Apron)},
    hatch:{widthMm:K1.hatch.width,heightMm:K1.hatch.length,centerElevationMm:K1.hatch.height}};
  const stackRoof=(x:number)=>roofHeightMm(stove.flue.roofFace,x,stove.flue.centerMm.y);
  return {design:ACTIVE_DESIGN,house:{...HOUSE,flues:[stove.flue]},rooms,doors:INTERIOR_DOORS,walls:INTERIOR_WALLS,triangle,garageGable,
    clientBrief:CLIENT_BRIEF,entryProposal,showerFootprint:BATHROOM_FITOUT.shower.footprintMm,showerColumn,
    foundationFloorLevelMm:floorFromFoundation(CLIENT_BRIEF.foundations.reportedExistingLowerStrip.topAboveRoadMm,CLIENT_BRIEF.foundations.slab.topAboveUpperStripMm,CLIENT_BRIEF.services.floorAssemblyThicknessMm),
    elevations:{floor:elevationBasis(0),roofEdge:elevationBasis(HOUSE.eavesElevationMm),ridgePlane:elevationBasis(HOUSE.ridgeElevationMm)},
    h200Joints,exteriorSteps:generated.meshes.filter(m=>/betónový stupeň/.test(m.name)),porchEnvelope:derivePorchEnvelope(),
    porchExteriorProfiles,upperMeshes:generated.meshes.filter(m=>/štít podhľadu|štít nad vencom|pás venca/.test(m.name)),
    facades:FACADES,openings:CODED_OPENINGS,gridX:GRID_X,gridY:GRID_Y,footprint:FOOTPRINT,siteBoundary:SITE_BOUNDARY,
    siteAxis:SITE_AXIS,placement:ACTIVE_HOUSE_PLACEMENT,originSjtsk:ACTIVE_LOCAL_ORIGIN_SJTSK_MM,surfaces:{...SITE_SURFACES,sideEntryApproach:SIDE_ENTRY_APPROACH},
    sideAccess:{gate:SITE_FENCE.sidePedestrianGate,leaf:SIDE_GATE_LEAF,curb:ROAD_CONTEXT.sideCurbAccessMm,
      rack:FIREWOOD_RACK,arm:RETURN_RACK,block:CHOPPING_BLOCK,front:WOODCOURT_FENCE,roof:WOODCOURT_ROOF_MM,paving:WOODCOURT_PAVING,
      side:SITE_FENCE.physicalFixedRuns.find(r=>r.id.endsWith('EAST-UPPER')),bracket:chimneyBracket.rect},
    shellMeshes:SHELL_WALL_MESHES,interiorMeshes:INTERIOR_WALL_MESHES,materials:MATERIAL_LEGEND,planExtent:PLAN_EXTENT,
    terraces:TERRACES,acousticAssemblies:ACOUSTIC_ASSEMBLIES,acousticWalls:ACOUSTIC_WALL_SPECS,h200Junction,
    kitchenAir,officeComfort:{cooling,formerOpening,...readingCorner},roof:deriveJoinedRoofGeometry(),roofParameters:ACTIVE_JOINED_ROOF_PARAMETERS,
    heating:HEATING_MODELS[heatingKey],serviceProjection,living:{...LIVING_LAYOUTS[ACTIVE_DESIGN.livingLayout],stove},deck:DECK_BOARD_LAYOUT,renderTerrain:EXTERIOR_RENDER_STABILITY,
    stoveCasingMm:kylieProfile.map(([x,depth])=>masonryPlan(x,depth)),
    livingFlueRoofMm:stackRoof(stove.flue.centerMm.x),
    livingFlueRoofEdgesMm:[stackRoof(stove.bodyMm.x0),stackRoof(stove.bodyMm.x1)],
  };
}

export function originalPlanSvg(color:boolean) {
  return renderToStaticMarkup(createElement(ExportSheet,{level:3,color,livingLayout:ACTIVE_DESIGN.livingLayout,heatingLayout:heatingModelFor(ACTIVE_DESIGN.heatingLayout)}));
}
