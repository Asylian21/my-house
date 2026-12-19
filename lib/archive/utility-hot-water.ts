import { rect } from '../floor-plan-concept';
import { PASSAGE_WIDTH_MM, PREVIOUS_SERVICE_CORE, straightPassage } from '../technical-design';
import { CORE_DOORS, FINISH_MM, studyEntrance, technicalRoomStudy, type CoreStudy } from './technical-room-study';

export const moves = [0, 50, 100] as const;
export type DoorMove = typeof moves[number];
export type Support = 'kitchen' | 'east';
export type PlanPoint = readonly [number, number];
// The corner study compares R7 and R8. Keep its original tank, pipe lengths
// and kitchen-wall fixtures independent of the current WC-wall arrangement.
function cornerBase():CoreStudy {
  const study = technicalRoomStudy('wider');
  const {dhw,ventilation:v,rack,condensers}=study.equipment!;
  const wallY=study.clear.y1, x=27195.5, r=dhw.widthMm/2;
  const footprintMm=rect(x-r,wallY-dhw.depthMm,x+r,wallY);
  const caseMm={...footprintMm,y1:wallY-dhw.wallGapMm};
  const left=25081, caseLeft=left+v.widthMm-v.caseWidthMm;
  const mountWall='kitchen' as const;
  const equipment={
    dhw:{...dhw,mountWall,footprintMm,caseMm,wallXmm:footprintMm.x0,centerYmm:(caseMm.y0+caseMm.y1)/2,
      centerMm:{x,y:(caseMm.y0+caseMm.y1)/2},
      ports:dhw.portOffsetsMm.map(offset=>({x:x+offset,y:wallY-dhw.portWallOffsetMm}))},
    ventilation:{...v,mountWall,startYmm:wallY-v.depthMm,caseStartYmm:wallY-v.depthMm,
      footprintMm:rect(left,wallY-v.depthMm,left+v.widthMm,wallY),
      controlSideClearanceMm:left-study.clear.x0,
      ports:v.portsFromCaseRearLeftMm.map(([dx,dy])=>({x:caseLeft+dx,y:wallY-dy}))},
    rack:rack && {...rack,startYmm:10357,footprintMm:rect(25280,10357,25880,10637)},condensers,
  };
  const tank=study.heating.accumulator, y=8330, radius=tank.outerDiameterMm/2;
  const accumulator={...tank,centerMm:{...tank.centerMm,y},
    placementZoneMm:{...tank.placementZoneMm,y1:y+radius+tank.wallClearanceMm},
    serviceRectMm:{...tank.serviceRectMm,y0:y-300,y1:y+300}};
  return {...study,equipment,heating:{...study.heating,equipment,accumulator},
    tankRect:{...study.tankRect,y0:y-radius,y1:y+radius},staging:null};
}
const base = cornerBase();
const { kitchen } = CORE_DOORS;
// Freeze the comparison at R7 even when the main entrance moves again.
const r7StartY=PREVIOUS_SERVICE_CORE.exteriorDoor.startYmm+150;
export const chosenMove=50;
const r7CondenserY=10540;
const { dhw, condensers: ac } = base.equipment!;
const { clear, heating } = base;
const startX = kitchen.startMm + kitchen.widthMm;
const clearance = (available: number) => (available - FINISH_MM - dhw.widthMm) / 2;

// Orthogonal axes in the floor buildup. The two ports on the buffer are
// schematic, as in the active model. The installer assigns the actual tappings.
function coilRoute(endX:number, endY:number) {
  const tank = heating.accumulator;
  const tip = tank.centerMm.x + tank.outerDiameterMm / 2 + tank.connectionProjectionMm;
  const run = (sign:number): PlanPoint[] => {
    const startY = tank.centerMm.y + sign * 245;
    const turnX = tip + 170 - sign * 50;
    const turnY = 9480 + sign * 50;
    const x = endX - sign * 60;
    return [[tip, startY], [turnX, startY], [turnX, turnY], [x, turnY], [x, endY]];
  };
  const flow = run(1), back = run(-1);
  const length = (p:PlanPoint[])=>p.slice(1).reduce((sum,[x,y],i)=>sum+Math.hypot(x-p[i][0],y-p[i][1]),0);
  const horizontal = length(flow) + length(back);
  // From the modeled 1.66 m and 0.34 m buffer ports to the floor and up
  // to the underside twice. No allowance for bends, fittings or floor depth.
  return { flow, back, horizontal, total:horizontal + 1660 + 340 + 2 * dhw.bottomMm };
}

export function hotWaterStudy(move:DoorMove, support:Support) {
  const original = CORE_DOORS.outside;
  const entry = studyEntrance({...original, startYmm:r7StartY + move});
  const endY = entry.door.startYmm + entry.door.widthMm;
  const eastLength = clear.y1 - endY;
  const kitchenLength = clear.x1 - startX;
  const cross = support === 'kitchen';
  // Deduct a provisional 10 mm on the reveal as well as the finished wall in the corner.
  const side = clearance(cross ? kitchenLength : eastLength);
  const axis = (cross ? startX : endY) + FINISH_MM + side + dhw.widthMm/2;
  const r = dhw.widthMm/2;
  const caseMm = cross ? rect(axis-r, clear.y1-dhw.depthMm, axis+r, clear.y1)
    : rect(clear.x1-dhw.depthMm, axis-r, clear.x1, axis+r);
  const route = cross ? coilRoute(axis, clear.y1-dhw.portWallOffsetMm) : coilRoute(clear.x1-dhw.portWallOffsetMm, axis);
  const acBox = ac.footprintMm;
  const dy=r7CondenserY+move-ac.centerYmm;
  const equipment = {...base.equipment!, condensers:{...ac,centerYmm:ac.centerYmm+dy,
    footprintMm:rect(acBox.x0,acBox.y0+dy,acBox.x1,acBox.y1+dy)}};
  const passage = base.passage.map(([x,y])=>[x, y===base.entry.axisY ? entry.axisY : y]);
  const check = straightPassage(heating,entry.axisY);
  // The replacement heater is a separate drawn layer. Never modify the R7 machine,
  // the saved archive scenarios or the active door and HVAC geometry.
  const plan: CoreStudy = {...base, equipment, entry, passage, passageCheck:check, staging:null};
  return {
    move, support, plan, dhw, side, caseMm, route, axis, check, eastLength, kitchenLength,
    doorMargin:caseMm.y0-endY, kitchenMargin:caseMm.x0-startX,
    clearanceToStrip:Math.min(caseMm.y0-entry.axisY,caseMm.x0-passage[0][0])-PASSAGE_WIDTH_MM/2,
    nearestAnchor:axis - dhw.bracketSpanMm/2 - (cross?startX:endY),
    currentAcMargin:r7CondenserY-ac.widthMm/2-endY, movedAcMargin:equipment.condensers.footprintMm.y0-endY,
    eastSide:clearance(eastLength), kitchenSide:clearance(kitchenLength),
    headroom:base.equipment!.ventilation.ceilingMm-dhw.topMm
  };
}

// The R7 plan alone retains the former WC-side heater and the old HRV position.
export function previousCornerPlan():CoreStudy {
  const {plan}=hotWaterStudy(0,'kitchen');
  const equipment=plan.equipment!;
  const v=equipment.ventilation;
  const dx=24940-v.footprintMm.x0;
  const r=v.footprintMm;
  const ventilation={...v,
    controlSideClearanceMm:v.controlSideClearanceMm+dx,
    footprintMm:rect(r.x0+dx,r.y0,r.x1+dx,r.y1),
    ports:v.ports.map(({x,y})=>({x:x+dx,y}))};
  return {...plan,equipment:{...equipment,ventilation}};
}

export type WaterStudy = ReturnType<typeof hotWaterStudy>;
