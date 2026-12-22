// Archive-only study. Reuse the main house and the catalogue geometry. Never
// mutate either the live equipment or the frozen R20 and R21 arrangements.
import { INTERIOR_DOORS, INTERIOR_ROOMS } from '../twin-interior';
import { HEATING_MODELS, HEATING_SOURCES, R20_HEATING, SERVICE_CORE_REVISION,
  pelletFeedPath, sidePassage } from '../technical-design';
import { CODED_OPENINGS } from '../plan-export';
import air from './kitchen-air-r30.json';

const source = HEATING_MODELS['B-wall'];
const { boiler, flue } = R20_HEATING;
const { stack } = flue;
const technical = INTERIOR_ROOMS.find(room => room.number==='1.07')!;
const room = technical.rectsMm[0];
const finish = 10;
const inside = {x0:room.x0+finish, y0:room.y0+finish, x1:room.x1-finish, y1:room.y1-finish};
const door = INTERIOR_DOORS.find(d => d.id==='DOOR-103-107')!;
const exterior = SERVICE_CORE_REVISION.exteriorDoor;
const facadeOpening = CODED_OPENINGS.find(o => o.item.id.endsWith(exterior.id))!;
const leaf = facadeOpening.item.meshes.find(m => m.name.includes('krídlo otvárané von'))!.rect;
const frame = sidePassage();
const body = boiler.body.footprintMm, hopper = boiler.hopper.footprintMm;
const burner = boiler.burner.footprintMm, assembly = boiler.assemblyFootprintMm;
const feed = pelletFeedPath(boiler);
const { accumulator, equipment: {dhw} } = source;
const radius = accumulator.outerDiameterMm / 2;

// The photo defines the orientation and the approximate offsets. These
// three setting-out points are explicit choices, not a site survey.
const center = { x:25450, y:8590 };
const hotWaterAxisY = 9790;
const heater = { x0:inside.x0, x1:inside.x0+dhw.depthMm,
  y0:hotWaterAxisY-dhw.widthMm/2, y1:hotWaterAxisY+dhw.widthMm/2 };
const nozzleDirection = 60;
const ports = [-45,45].map(offset=>{
  const angle = nozzleDirection+offset;
  const at = (d:number) => ({x:center.x+Math.cos(angle*Math.PI/180)*d,
    y:center.y+Math.sin(angle*Math.PI/180)*d});
  return {angle,base:at(radius),end:at(radius+accumulator.connectionProjectionMm)};
});

// DEFRO CZ uses A–K, the Polish DBO manual, ed. 6, fig. 6 uses A–L.
// Never use the Polish letters with the Czech drawing (E/J, J/L, A).
export const dboCZ = { A:149,B:728,C:1222,D:1691,E:2106,F:332,G:798,H:1265,I:1731,J:958,K:745 };
export const dboPL = { A:137,B:372,C:728,D:1222,E:1691,F:332,G:798,H:1265,I:1731,J:2106,K:745,L:958 };
export const duoCZ = { A:488,B:614,C:1188,C1:1566,D:1213,E:1389,F:1391,G:964,H:159,I:656,
  J:429,K:1224,L:1296,M:175,N:160,O:373,P:386 };
const casingToChimney = stack.centerMm.x - flue.centerMm.x;
const clearances = {
  westTank:center.x-radius-inside.x0, southTank:center.y-radius-inside.y0,
  bodyToNorth:inside.y1-body.y1, burnerToNorth:inside.y1-burner.y1,
  feedToNorth:inside.y1-assembly.y1, east:inside.x1-body.x1,
  rear:body.y0-inside.y0, behindSpigot:assembly.y0-inside.y0, west:hopper.x0-inside.x0,
  tankToHopper:hopper.x0-center.x-radius,
  portToHopper:Math.round(hopper.x0-ports[0].end.x),
  portToHeater:Math.round(heater.y0-ports[1].end.y),
  tankToDhw:heater.y0-center.y-radius, hotWaterToNorth:inside.y1-heater.y1,
  tankHeadroom:technical.clearHeightMm-accumulator.heightMm,
  hopperBody:body.x0-hopper.x1, serviceGap:duoCZ.C1-duoCZ.C-(inside.x1-body.x1),
  elbowWall:flue.centerMm.y-inside.y0-flue.diameterMm/2,
  atD3:exterior.startYmm-assembly.y1,
  stackToDoor:exterior.startYmm-stack.centerMm.y-stack.diameterMm/2,
  frameWithoutLeaf:exterior.widthMm-2*frame.frameMm,
  bareDeficit:accumulator.transportDiameterWithoutInsulationMm-frame.clearWidthMm,
  shellToFacade:stack.centerMm.x-stack.facadeXmm-stack.diameterMm/2,
};
export const references = {
  tank:HEATING_SOURCES.accumulator, boiler:HEATING_SOURCES.boiler, heater:dhw.source, heaterDrawing:dhw.drawing,
  boilerManual:'https://www.defro.pl/wp-content/uploads/pliki_produktow/kotly/kotly_pelletowe/FIREWOOD%20DUO/Instrukcja/instrukcja%20obs%C5%82ugi%20-%20FIREWOOD%20DUO%20PLUS%20-%20wyd.II%20-%20pa%C5%BAdziernik%202024-%20razem%20z%20gwarancj%C4%85.pdf',
  tankManual:'https://www.defro.pl/wp-content/uploads/pliki_produktow/bufory/DBO/instrukcja/Instrukcja%20obs%C5%82ugi%20-%20Bufor%20DBO%20-%20wyd.6_lipiec%202023.pdf',
  tankDrawing:'https://defro.cz/wp-content/uploads/2023/08/dbo-s-150-1000_tech.jpg', boilerDrawing:'https://defro.cz/wp-content/uploads/2024/03/Firewood-duo-plus.png',
};

export const defroStudy = {
  revision:'TM-01', date:'20. 12. 2026', area:(room.x1-room.x0)*(room.y1-room.y0)/1e6,
  room,inside,finish,height:technical.clearHeightMm, door, exterior, leaf, code:facadeOpening.code, frame,
  doorHinge:{x:door.startMm+door.widthMm-(door.frameInsetMm??60), y:door.wallSpanMm[1]+(door.hingeOffsetMm??0)},
  walls:{south:room.y0-SERVICE_CORE_REVISION.bathroomNorthMm,west:room.x0-SERVICE_CORE_REVISION.bathroomEastMm,
    north:door.wallSpanMm[1]-door.wallSpanMm[0],east:stack.facadeXmm-room.x1},
  tank:{...center,radius,ports,nozzleDirection,projection:accumulator.connectionProjectionMm,
    model:'DEFRO DBO-S 800 l',orderCode:'QWT0800-OS',cz:dboCZ,pl:dboPL},
  dhw:{box:heater,centerY:hotWaterAxisY,model:dhw.model,code:dhw.code,capacity:dhw.capacityL,
    width:dhw.widthMm,height:dhw.heightMm,depth:dhw.depthMm,top:dhw.topMm,bottom:dhw.bottomMm,
    service:dhw.serviceBelowMm,bracket:dhw.bracketFromTopMm,span:dhw.bracketSpanMm,offset:dhw.portWallOffsetMm,
    portOffsets:dhw.portOffsetsMm,wallGap:dhw.wallGapMm},
  plant:{body,hopper,burner,assembly,feed,hopperKg:boiler.hopper.nominalPelletCapacityKg,
    model:'DEFRO Firewood Duo Plus NZ 15 kW', orderCode:'QKD015-15',base:boiler.baseElevationMm,
    origin:boiler.originMm,cz:duoCZ,frontRequired:boiler.manufacturerFrontRecommendationMm,
    sideRequired:boiler.manufacturerSideAndRearRecommendationMm},
  k2:{stack,center:flue.centerMm,diameter:flue.diameterMm,diameterStack:stack.diameterMm,
    outlet:flue.outletElevationMm+boiler.baseElevationMm,axes:casingToChimney,
    projection:flue.stockRearProjectionMm,elbowRadius:flue.elbowCenterlineRadiusMm,
    shift:stack.centerMm.y-source.flue.stack.centerMm.y},
  hood:air.exhaust,clearances,references,
};
export const supplierPdf = '/studie/technicka-107/DEFRO-TM-01.pdf';
export const hidesPlant = (item:{id:string}) => item.id.startsWith(source.id+'-') || item.id==='TECHNICAL-SERVICE-DHW';
