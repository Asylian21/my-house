import equipment from './technical-equipment.json';
import guestWc from './guest-wc.json';
import { exhaust, sanitary } from './kitchen-air.json';
import r20 from './archive/technical-equipment-r20.json';
import { cooling as officeCooling } from './office-comfort.json';
import r18 from './archive/technical-equipment-r18.json';
import { BATHROOM_FITOUT as bathroom, TECHNICAL_HEATING_FITOUT as heating, WC_FITOUT as wc, type RectMm } from './twin-interior-baseline';

const rect=(x0:number,y0:number,x1:number,y1:number):RectMm=>({x0,y0,x1,y1});
const shift=(r:RectMm,dx:number):RectMm=>({...r,x0:r.x0+dx,x1:r.x1+dx});

/** Dimensions checked against the Czech product drawings, 7 September 2026.
 * Agreement: supplier 16 February, client acceptance 17 February 2026.
 * Product dimensions are not a construction, hydraulic or fire-safety approval.
 */
export const PREVIOUS_SERVICE_CORE={id:'C-HEATING-STRAIGHT-WALL-2026-09-12',wcExpansionMm:600,bathroomReturnShiftMm:717,
  // The laundry partition meets both faces of the retained WC partition (139 mm).
  // The technical room becomes one 2 689 × 2 971 mm rectangle.
  technicalWestMm:24821,boilerBayWestMm:24821,bathroomEastMm:24682,technicalFacadeInsideMm:27510,
  previousBoilerBayWestMm:25243,previousBathroomEastMm:25099,
  // 12. 9. 2026: a 900 mm single leaf instead of the 1 700 mm transport door, for the
  // statics of the east facade next to the load-bearing kitchen wall (10 712–11 012).
  // Moving the opening 300 mm south frees 812 mm of masonry at the kitchen end.
  exteriorDoor:{id:'EAST-03',startYmm:9000,widthMm:900,heightMm:2250,sillMm:0},
  exteriorDoorRevision:{sourceId:'C-KITCHEN-BEARING-WALL-2026-09-12',previousWidthMm:1700,layout:'SINGLE_LEAF_OUTWARD',hinge:'SOUTH_JAMB'},
} as const;
const shiftMm=equipment.partitionShiftMm;
const southShiftMm=equipment.showerPartitionShiftMm;
export const R18_SERVICE_CORE={
  ...PREVIOUS_SERVICE_CORE, shiftMm:r18.partitionShiftMm,
  technicalWestMm:PREVIOUS_SERVICE_CORE.technicalWestMm-r18.partitionShiftMm,
  bathroomEastMm:PREVIOUS_SERVICE_CORE.bathroomEastMm-r18.partitionShiftMm,
  exteriorDoor:{...PREVIOUS_SERVICE_CORE.exteriorDoor,startYmm:PREVIOUS_SERVICE_CORE.exteriorDoor.startYmm+r18.exteriorDoorShiftMm},
};
const previousDoor=PREVIOUS_SERVICE_CORE.exteriorDoor;
const exteriorDoor={...previousDoor,startYmm:previousDoor.startYmm+equipment.exteriorDoorShiftMm};
export const SERVICE_CORE_REVISION={
  ...PREVIOUS_SERVICE_CORE, id:'C-SERVICE-CORE-2026-12-20', shiftMm, southShiftMm, exteriorDoor,
  bathroomNorthMm:7601+southShiftMm, technicalSouthMm:7741+southShiftMm,
  exteriorDoorRevision:{...PREVIOUS_SERVICE_CORE.exteriorDoorRevision,
    sourceId:'C-TECHNICAL-ENTRY-2026-12-20',hinge:'NORTH_JAMB',shiftTowardKitchenMm:equipment.exteriorDoorShiftMm},
  technicalWestMm:PREVIOUS_SERVICE_CORE.technicalWestMm-shiftMm,
  boilerBayWestMm:PREVIOUS_SERVICE_CORE.boilerBayWestMm-shiftMm,
  bathroomEastMm:PREVIOUS_SERVICE_CORE.bathroomEastMm-shiftMm,
  wcExpansionMm:PREVIOUS_SERVICE_CORE.wcExpansionMm-shiftMm,
  bathroomReturnShiftMm:PREVIOUS_SERVICE_CORE.bathroomReturnShiftMm+shiftMm,
} as const;

// Mirror the clear band with the open leaf. Archived studies specify their original jamb.
export const PASSAGE_WIDTH_MM=600;
export function sidePassage(door=exteriorDoor,hinge:'NORTH_JAMB'|'SOUTH_JAMB'=SERVICE_CORE_REVISION.exteriorDoorRevision.hinge) {
  const frameMm=78,openLeafMm=96;
  const clearWidthMm=door.widthMm-2*frameMm-openLeafMm;
  return {frameMm,clearWidthMm,axisY:door.startYmm+door.widthMm/2+(hinge==='NORTH_JAMB'?-1:1)*openLeafMm/2};
}

// DEFRO DRX installation manual, §6.1, approximate space on the controller side.
export const DRX_CONTROL_SERVICE_MM=400;

/** The wall hanger and lower support are part of the installed projection. */
export function serviceEquipment(westFaceMm:number,withRack=true,condenserYmm=r18.condensers.centerYmm,dhwCenterYmm=r20.dhw.centerYmm) {
  const {dhw}=equipment;
  const ac=r18.condensers;
  const {ventilation:v,rack}=r18;
  const wallXmm=westFaceMm, y=dhwCenterYmm, r=dhw.widthMm/2;
  const mountWall='wc' as 'wc'|'kitchen';
  const footprintMm=rect(wallXmm,y-r,wallXmm+dhw.depthMm,y+r);
  const caseMm={...footprintMm,x0:wallXmm+dhw.wallGapMm};
  const topMm=dhw.bottomMm+dhw.heightMm;
  const rackRear=wallXmm+rack.wallGapMm;
  const caseStartYmm=v.startYmm+v.widthMm-v.caseWidthMm;
  return {
    dhw:{...dhw,centerYmm:y,mountWall,wallXmm,footprintMm,caseMm,topMm,centerMm:{x:(caseMm.x0+caseMm.x1)/2,y},
      bracketElevationMm:topMm-dhw.bracketFromTopMm,
      ports:dhw.portOffsetsMm.map(offset=>({x:wallXmm+dhw.portWallOffsetMm,y:y+offset})),
    },
    ventilation:{...v,mountWall,caseStartYmm,footprintMm:rect(wallXmm,v.startYmm,wallXmm+v.depthMm,v.startYmm+v.widthMm),
      ports:v.portsFromCaseRearLeftMm.map(([dx,dy])=>({x:wallXmm+dy,y:caseStartYmm+dx})),
      headroomMm:v.ceilingMm-v.bottomMm-v.caseHeightMm-v.neckHeightMm,
      controlSideClearanceMm:v.startYmm-footprintMm.y1},
    rack:withRack?{...rack,footprintMm:rect(rackRear,rack.startYmm,rackRear+rack.depthMm,rack.startYmm+rack.widthMm)}:null,
    condensers:{...ac,centerYmm:condenserYmm,footprintMm:rect(ac.wallXmm,condenserYmm-ac.widthMm/2,ac.wallXmm+ac.depthMm,condenserYmm+ac.widthMm/2)},
  };
}
export type ServiceEquipment=ReturnType<typeof serviceEquipment>|typeof HEATING_MODELS['B-wall']['equipment'];

export const HEATING_SOURCES={
  boiler:'https://defro.cz/nabidka-heat/firewood-duo/',
  accumulator:'https://defro.cz/nabidka-heat/dbo-s/',
  manual:'https://e-kominki24h.pl/templates/images/files/1652/1755679863-instrukcja-obslugi-firewood-duo-plus-wyd-ii-pazdziernik-2024-razem-z-gwarancja.pdf',
  loadingUnit:'https://defro.cz/nabidka-heat/defromat-78/',
  vacuum:'https://www.electrolux.sk/vacuums-home-comfort/vacuum-cleaners/stick-vacuum-cleaners/cordless-sticks/wq61-40og/',
  safetyGroup:'https://afriso.cz/produkt/pojistna-souprava-ksg-mini-s-izolaci-25-bar/',
};
export const HEATING_LAYOUT_IDS=['A','B'] as const;
export type HeatingLayoutId=typeof HEATING_LAYOUT_IDS[number];
export const DEFAULT_HEATING_LAYOUT_ID:HeatingLayoutId='A';
export const normalizeHeatingLayout=(value:string|null|undefined):HeatingLayoutId=>value?.toLowerCase()==='b'?'B':'A';

/** Catalogue frame: front +Y. Installed front faces east, hopper south.
 * The manufacturer permits the hopper on either side; doors are drawn closed.
 * The rear gap accommodates the stock outlet and proposed upward elbow.
 * Separate hopper / auger positions are a mounting proposal, not a catalogue approval.
 */
export const installedBoilerRect=(r:RectMm,bodyWidthMm:number):RectMm=>rect(25321+r.y0,8551+southShiftMm+bodyWidthMm-r.x1,25321+r.y1,8551+southShiftMm+bodyWidthMm-r.x0);
function heatingFitout(layout:HeatingLayoutId){
  const shelfStart=exteriorDoor.startYmm+exteriorDoor.widthMm+42;
  const compact=layout==='B',output=compact?15:19,volume=compact?800:1000;
  const width=compact?488:538,depth=compact?1296:1298,diameter=compact?958:1106;
  // Drawing: K = 1 224, I = 656, J = 429. Rear projection = K − I − J = 139.
  // L includes the feeder's additional FRONT projection, not a longer rear pipe.
  const rearProjection=1224-656-429;
  const model={assemblyFootprintMm:rect(0,-rearProjection,width+700,depth-rearProjection),
    body:rect(0,0,width,656),hopper:rect(width+86,-70,width+700,544),burner:rect(width/2-110,656,width/2+110,1085)};
  const installed=(r:RectMm)=>installedBoilerRect(r,width);
  const body=installed(model.body),assembly=installed(model.assemblyFootprintMm);
  const openDoorEnvelopeWidth=compact?1566:1663,doorSideExtension=openDoorEnvelopeWidth-(width+700);
  // Preserve the hand of the original layout within the shared C shell.
  const westFinish=SERVICE_CORE_REVISION.technicalWestMm+10;
  const tankCenter={x:westFinish+100+diameter/2,y:10702-100-diameter/2};
  const storageId=compact?'TECHNICAL-STORAGE-COMPACT-RESERVE':'TECHNICAL-STORAGE-RESERVE';
  return {...heating,id:`TECHNICAL-PLUS${output}-DBOS${volume}`,sourceId:PREVIOUS_SERVICE_CORE.id,layout,
    label:compact?'15 kW + 800 l':'19 kW + 1 000 l',
    summary:compact?'Menšia zostava na dopracovanie · pelety, drevo ako záloha.':'Pôvodne navrhnutá veľkosť v novom rozložení.',
    boiler:{...heating.boiler,referenceProductFamily:'DEFRO_FIREWOOD_DUO_PLUS',referenceOutputKw:output,
      pelletOutputRangeKw:compact?[4.2,15.2] as const:[5.3,19.3] as const,
      catalogueSizeMm:{width:width+700,depth,height:1391},model,
      originMm:{x:25321,y:8551+southShiftMm+width},rotationDegrees:-90,mirrorX:false,front:'EAST' as const,doorState:'CLOSED' as const,
      assemblyFootprintMm:assembly,heightMm:1391,baseElevationMm:50,
      body:{footprintMm:body,heightMm:compact?1213:1233,controllerTopElevationMm:1389},
      hopper:{...heating.boiler.hopper,footprintMm:installed(model.hopper),forwardOffsetMm:-70,side:'SOUTH' as const,
        fillingStandingPointMm:{x:26180,y:8063+southShiftMm},depthBasis:'DERIVED_FROM_ORTHOGRAPHIC_DRAWING' as const},
      feeder:{outletAcrossMm:width-32,accessoryDirection:-1,installationStatus:'POSITION_LENGTH_AND_INCLINE_REQUIRE_SUPPLIER_CONFIRMATION' as const},
      burner:{footprintMm:installed(model.burner),housingWidthMm:220,housingDepthMm:350,heightMm:260,bottomMm:230,neckLengthMm:79,
        shapeBasis:'DRAWING_PROPORTION_ESTIMATE' as const,closedProjectionMm:429},
      serviceRectMm:rect(body.x1,body.y0,27500,body.y1),frontServiceClearanceMm:27500-body.x1,
      previousFrontServiceClearanceMm:1920,manufacturerFrontRecommendationMm:2000,
      clearFloorBeyondBurnerMm:27500-body.x1-429,clearFloorBeyondFeederMm:27500-assembly.x1,serviceMeasuredFrom:'BODY_FRONT' as const,
      openDoorEnvelopeWidthMm:openDoorEnvelopeWidth,doorSideExtensionMm:doorSideExtension,
      // Conservative room allocation: body width ahead of the front, C1−C beyond its south side.
      // Does not certify a hinge mechanism or clearance from removable pellet accessories.
      doorOpeningReserveMm:rect(body.x1,body.y0-doorSideExtension,body.x1+width,body.y1),
      doorOpeningStatus:'ROOM_ENVELOPE_ONLY_ACCESSORIES_REQUIRE_SERVICE_PROCEDURE' as const,
      modeledSideClearanceMm:tankCenter.y-diameter/2-body.y1,sideServiceMeasuredFrom:'NORTH_BODY_TO_TANK' as const,
      modeledRearClearanceMm:body.x0-westFinish,rearServiceMeasuredFrom:'BODY_REAR' as const,
      modeledRearConnectionClearanceMm:assembly.x0-westFinish,clearanceStatus:'BELOW_MANUFACTURER_RECOMMENDATION' as const,
      sideClearancesMm:{west:assembly.x0-westFinish,east:27500-assembly.x1},
    },
    flue:{id:`TECHNICAL-PLUS${output}-DBOS${volume}-FLUE`,stockRearProjectionMm:rearProjection,
      diameterMm:159,elbowCenterlineRadiusMm:100,outletElevationMm:964,topElevationMm:2600,
      centerMm:{x:body.x0-rearProjection-100,y:(body.y0+body.y1)/2},
      wallClearanceMm:body.x0-rearProjection-100-159/2-westFinish,
      fittingSelectionStatus:'COMPACT_ELBOW_REQUIRES_SUPPLIER_CONFIRMATION' as const,
      termination:'ROOM_CEILING_CONNECTION_RESERVE' as const},
    accumulator:{...heating.accumulator,referenceProduct:`DEFRO DBO-S ${volume}`,centerMm:tankCenter,
      placementZoneMm:rect(westFinish,tankCenter.y-diameter/2-100,tankCenter.x+diameter/2+100,10702),wallClearanceMm:100,
      nominalVolumeL:volume,outerDiameterMm:diameter,transportDiameterWithoutInsulationMm:compact?745:897,heightMm:compact?2106:1913,
      transport:{openingId:'EAST-03',openingWidthMm:exteriorDoor.widthMm,clearWidthMm:sidePassage().clearWidthMm,
        passesInsulated:false,passesWithoutInsulation:false,passesBareThroughTrue900MmClear:true,
        clearanceAtTrue900Mm:900-(compact?745:897),status:'VERIFY_FINISHED_CLEAR_OPENING' as const,
        method:'REMOVE_INSULATION_VERIFY_CLEAR_OPENING' as const},
      connectionProjectionMm:180,connectionAzimuthDegrees:330,
      serviceRectMm:rect(26320,9400,26920,10100),
    },
    storage:{id:storageId,footprintMm:rect(27239,7751+southShiftMm,27500,8471+southShiftMm),heightMm:1750,
      pelletBagCount:3,pelletBagMassKg:15,bagSizeMm:{width:330,depth:190,height:430},
      vacuumSizeMm:{width:255,depth:140,height:1105},fireSeparationApprovalRequired:true,
      front:'WEST',frontClearanceRectMm:rect(26639,7751+southShiftMm,27239,8471+southShiftMm)},
    hydraulicReserve:{id:`${storageId}-HYDRAULIC`,footprintMm:rect(27239,7751+southShiftMm,27500,8471+southShiftMm),bottomMm:1850,heightMm:650,
      loadingUnitEnvelopeMm:{width:420,height:500,depth:220},exactLoadingUnitDimensionsVerified:false,
      safetyGroupMm:{width:147,height:140,depth:70}},
    shelving:{id:`TECHNICAL-SHELVING-${layout}`,footprintMm:rect(27200,shelfStart,27500,10692),heightMm:2000,
      shelfCount:5,front:'WEST' as const,frontClearanceRectMm:rect(26600,10092,27200,10692)},
    installationStatus:'SPATIAL_DESIGN_REQUIRES_INSTALLER_AND_FIRE_REVIEW' as const,
  };
}
export const HEATING_LAYOUTS={A:heatingFitout('A'),B:heatingFitout('B')};
export const TECHNICAL_HEATING_FITOUT=HEATING_LAYOUTS[DEFAULT_HEATING_LAYOUT_ID];

/** Project the same catalogue-frame feeder into the 3D assembly and the study plan. */
export function pelletFeedPath(boiler: TechnicalHeatingFitout['boiler']) {
  const { model, feeder } = boiler;
  const { hopper, body, burner, assemblyFootprintMm } = model;
  const { accessoryDirection: direction, outletAcrossMm } = feeder;
  const motorSize = 155;
  const outlet = { x:outletAcrossMm, y:assemblyFootprintMm.y1-motorSize/2, elevationM:1.09 };
  const hoseStart = { ...outlet, x:outlet.x+direction*75 };
  const hoseEnd = { x:(burner.x0+burner.x1)/2, y:burner.y0+195,
    elevationM:(boiler.burner.bottomMm+boiler.burner.heightMm)/1000 };
  // The current row drops directly to the burner. Archived assemblies retain their bend.
  const hoseControl = 'directHose' in feeder && feeder.directHose
    ? { x:(hoseStart.x+hoseEnd.x)/2, y:(hoseStart.y+hoseEnd.y)/2, elevationM:(hoseStart.elevationM+hoseEnd.elevationM)/2 }
    : { x:direction>0?body.x1+86:body.x0-86, y:body.y1+84, elevationM:1.03 };
  return {
    motorSize, outlet, hoseStart, hoseControl, hoseEnd,
    inlet: { x:(hopper.x0+hopper.x1)/2+direction*22, y:(hopper.y0+hopper.y1)/2+10 },
  };
}

// Keep the catalogue and both archived arrangements intact. Unreal C/B/B R4
// has its rear spigot at (1205.5, 266.9) cm in the common 15200/10800 mm frame.
export function wallHeatingFitout({
  westFaceMm = R18_SERVICE_CORE.technicalWestMm + 10,
  southFaceMm = 7751, bufferGapMm = 100, bufferCenterYmm = r18.buffer.centerYmm,
  eastGapMm = 1,
  rearGapMm = 380,
  inRow = false,
  serviceWestMm = westFaceMm,
  withRack = true,
  hopperSide = 'WEST',
  condenserYmm = r18.condensers.centerYmm,
  dhwCenterYmm = r18.dhw.centerYmm,
}: {westFaceMm?:number;southFaceMm?:number;bufferGapMm?:number;bufferCenterYmm?:number;eastGapMm?:number;rearGapMm?:number;inRow?:boolean;serviceWestMm?:number;withRack?:boolean;hopperSide?:'WEST'|'EAST';condenserYmm?:number;dhwCenterYmm?:number} = {}) {
  const original=HEATING_LAYOUTS.B, b=original.boiler;
  const id=original.id+'-WALL';
  const bodyWidth=b.model.body.x1;
  const oppositeSide=(r:RectMm)=>rect(bodyWidth-r.x1,r.y0,bodyWidth-r.x0,r.y1);
  // A change of hand mirrors only the hopper and its feed. The front still
  // faces north and the exterior chimney stays in the same position.
  const eastHopper=hopperSide==='EAST';
  const model=eastHopper?b.model:{...b.model,hopper:oppositeSide(b.model.hopper),assemblyFootprintMm:oppositeSide(b.model.assemblyFootprintMm)};
  const originMm={x:27500-eastGapMm-model.assemblyFootprintMm.x1,y:southFaceMm+rearGapMm};
  const placed=(r:RectMm)=>rect(originMm.x+r.x0,originMm.y+r.y0,originMm.x+r.x1,originMm.y+r.y1);
  const body=placed(model.body), hopper=placed(model.hopper), assembly=placed(model.assemblyFootprintMm);
  const storageRect=rect(27239,9961,27500,10681);
  const storageId='TECHNICAL-WALL-STORAGE-COMPACT-RESERVE';
  const serviceRectMm=rect(body.x0,body.y1,body.x1,!inRow && body.x1>storageRect.x0?storageRect.y0:10702);
  const tank=original.accumulator, radius=tank.outerDiameterMm/2;
  const tankX=westFaceMm+bufferGapMm+radius, tankY=inRow?bufferCenterYmm:southFaceMm+bufferGapMm+radius;
  const tipX=tankX+radius+tank.connectionProjectionMm;
  const service=inRow?serviceEquipment(serviceWestMm,withRack,condenserYmm,dhwCenterYmm):null;
  const accumulator=service?{
    ...tank,wallClearanceMm:bufferGapMm,centerMm:{x:tankX,y:tankY},connectionAzimuthDegrees:0,
    placementZoneMm:rect(westFaceMm,southFaceMm,tipX,service.dhw.footprintMm.y0),
    // Measure to the nearest housing, including the pellet hopper.
    serviceRectMm:rect(tipX,tankY-300,assembly.x0,tankY+300),
  }:{...tank,centerMm:{...tank.centerMm,x:25410},placementZoneMm:rect(24831,9544,25989,10702)};
  const centerMm={x:originMm.x+bodyWidth/2,y:originMm.y-original.flue.stockRearProjectionMm-original.flue.elbowCenterlineRadiusMm};
  const facadeXmm=28040;
  const stack={centerMm:{x:facadeXmm+275,y:centerMm.y},facadeXmm,diameterMm:230,
    branchElevationMm:1870,baseElevationMm:440,topElevationMm:6160,upperElbowRadiusMm:120};
  const summary=eastHopper?'Nádrž má vývody ku kotlu. Zásobník peliet stojí pri vonkajšej stene.'
    :inRow?'Kotol je pri východnej fasáde. Medzi kotlom a akumulačnou nádržou stojí zásobník peliet.'
    :'Kotol pri východnej stene, chrbtom k sprche. Dymovod vedie cez stenu do vonkajšieho komína.';
  return {...original,id,accumulator,summary,sourceId:inRow?SERVICE_CORE_REVISION.id:PREVIOUS_SERVICE_CORE.id,
    equipment:service,
    boiler:{...b,model,originMm,rotationDegrees:0,front:'NORTH' as const,
      assemblyFootprintMm:assembly,body:{...b.body,footprintMm:body},
      hopper:{...b.hopper,footprintMm:hopper,side:hopperSide,
        fillingStandingPointMm:{x:eastHopper?(hopper.x0+hopper.x1)/2:hopper.x0+249,y:hopper.y1+515}},
      burner:{...b.burner,footprintMm:placed(model.burner)},
      feeder:{...b.feeder,directHose:inRow,
        outletAcrossMm:eastHopper?b.feeder.outletAcrossMm:bodyWidth-b.feeder.outletAcrossMm,
        accessoryDirection:eastHopper?-1:1},
      serviceRectMm,frontServiceClearanceMm:serviceRectMm.y1-body.y1,
      clearFloorBeyondBurnerMm:serviceRectMm.y1-placed(model.burner).y1,
      clearFloorBeyondFeederMm:serviceRectMm.y1-assembly.y1,
      doorOpeningReserveMm:eastHopper?rect(body.x0,body.y1,body.x1+b.doorSideExtensionMm,body.y1+bodyWidth)
        :rect(body.x0-b.doorSideExtensionMm,body.y1,body.x1,body.y1+bodyWidth),
      modeledSideClearanceMm:27500-body.x1,sideServiceMeasuredFrom:'EAST_BODY_TO_WALL' as const,
      modeledRearClearanceMm:body.y0-southFaceMm,modeledRearConnectionClearanceMm:assembly.y0-southFaceMm,
      sideClearancesMm:{west:assembly.x0-westFaceMm,east:27500-assembly.x1}},
    flue:{...original.flue,id:id+'-FLUE',centerMm,stack,topElevationMm:stack.topElevationMm,
      wallClearanceMm:centerMm.y-original.flue.diameterMm/2-southFaceMm,termination:'EXTERIOR_WALL_STACK' as const},
    storage:inRow?null:{...original.storage,id:storageId,footprintMm:storageRect,
      frontClearanceRectMm:rect(storageRect.x0-600,storageRect.y0,storageRect.x0,storageRect.y1)},
    hydraulicReserve:inRow?null:{...original.hydraulicReserve,id:storageId+'-HYDRAULIC',footprintMm:storageRect},
    shelving:null,
  };
}
/** Internal placement key, never a URL parameter or a third heating size. */
export const R18_HEATING=wallHeatingFitout({inRow:true});
export const R20_HEATING=wallHeatingFitout({
  inRow:true, withRack:false, westFaceMm:SERVICE_CORE_REVISION.technicalWestMm+10,
  southFaceMm:SERVICE_CORE_REVISION.technicalSouthMm+10, ...r20.boiler,
  bufferGapMm:r20.buffer.wallGapMm, bufferCenterYmm:r20.buffer.centerYmm,
  dhwCenterYmm:r20.dhw.centerYmm, condenserYmm:r20.condensers.centerYmm,
});
// The archived wall pair still shares one set of brackets. Each current
// outdoor unit has its own XY footprint, mounting height and collision body.
function outdoorUnit(centerYmm:number,centerHeightMm:number,mount:'wall'|'ground'){
  const {wallXmm,widthMm,depthMm,heightMm}=equipment.condensers;
  return {wallXmm,widthMm,depthMm,heightMm,centerHeightMm,centerYmm,mount,
    footprintMm:rect(wallXmm,centerYmm-widthMm/2,wallXmm+depthMm,centerYmm+widthMm/2)};
}
const outdoor=equipment.condensers;
export const OUTDOOR_UNITS=[
  outdoorUnit(outdoor.centerYmm,outdoor.centerHeightsMm[0],'wall'),
  outdoorUnit(officeCooling.centerYmm,outdoor.officeCenterHeightMm,'ground'),
] as const;
// R21 is the approved 2D study, installed in the catalogue frame. The
// rotation sends +Y west, +X north, including the complete feed assembly.
function westFacingHeating() {
  const {boiler:b,accumulator:t,flue} = HEATING_LAYOUTS.B;
  const {centerYmm:axis,rearGapMm,branchElevationMm} = equipment.boiler;
  const east = SERVICE_CORE_REVISION.technicalFacadeInsideMm - 10;
  const south = SERVICE_CORE_REVISION.technicalSouthMm + 10;
  const north = 10702;
  const originMm = {x:east-rearGapMm, y:axis-b.model.body.x1/2};
  const placed = (r:RectMm) => rect(originMm.x-r.y1,originMm.y+r.x0,originMm.x-r.y0,originMm.y+r.x1);
  const body = placed(b.model.body), hopper = placed(b.model.hopper), burner = placed(b.model.burner);
  const assembly = placed(b.model.assemblyFootprintMm);
  const services = serviceEquipment(equipment.dhw.wallXmm,false,outdoor.centerYmm,equipment.dhw.centerYmm);
  const dhw = {...services.dhw, mountWall:'bathroom' as const};
  const frontLimit = dhw.footprintMm.x1;
  const tank = equipment.buffer, radius=t.outerDiameterMm/2;
  const centerMm = {x:tank.centerXmm,y:tank.centerYmm};
  const stack = {...R20_HEATING.flue.stack, centerMm:{x:R20_HEATING.flue.stack.centerMm.x,y:axis},
    branchElevationMm, upperElbowRadiusMm:0};
  const spigot = {x:body.x1+flue.stockRearProjectionMm, y:axis};
  const doorGap = exteriorDoor.startYmm-hopper.y1;
  const frontGap = body.x0-frontLimit;
  return {
    ...HEATING_LAYOUTS.B,id:R20_HEATING.id,sourceId:SERVICE_CORE_REVISION.id,
    summary:'Kotol je otočený čelom k závesnému bojleru. Zásobník peliet stojí pri dverách na dvor a akumulačná nádrž v kúte pri kuchyni.',
    equipment:{dhw,ventilation:null,rack:null,condensers:{...services.condensers,centerHeightsMm:outdoor.centerHeightsMm},outdoorUnits:OUTDOOR_UNITS},
    boiler:{...b,originMm,rotationDegrees:90,front:'WEST' as const,
      assemblyFootprintMm:assembly,body:{...b.body,footprintMm:body},burner:{...b.burner,footprintMm:burner},
      hopper:{...b.hopper,footprintMm:hopper,side:'NORTH' as const,openingGapMm:doorGap,
        fillingStandingPointMm:{x:hopper.x0-400,y:hopper.y1-60}},
      feeder:{...b.feeder,directHose:true},
      serviceRectMm:rect(frontLimit,body.y0,body.x0,body.y1),frontServiceClearanceMm:frontGap,
      frontToWallMm:body.x0-dhw.wallXmm,previousFrontServiceClearanceMm:R20_HEATING.boiler.frontServiceClearanceMm,
      clearFloorBeyondBurnerMm:burner.x0-frontLimit,clearFloorBeyondFeederMm:assembly.x0-frontLimit,
      doorOpeningReserveMm:rect(body.x0-b.model.body.x1,body.y0,body.x0,body.y1+b.doorSideExtensionMm),
      modeledSideClearanceMm:body.y0-south,sideServiceMeasuredFrom:'SOUTH_BODY_TO_WALL' as const,
      sideClearancesMm:{south:body.y0-south,north:north-hopper.y1},
      modeledRearClearanceMm:rearGapMm,modeledRearConnectionClearanceMm:east-spigot.x},
    flue:{...flue,id:R20_HEATING.flue.id,centerMm:spigot,stack,wallClearanceMm:east-spigot.x,
      topElevationMm:stack.topElevationMm,elbowCenterlineRadiusMm:0,
      fittingSelectionStatus:'STRAIGHT_WALL_CONNECTION_REQUIRES_SUPPLIER_CONFIRMATION' as const,
      termination:'EXTERIOR_WALL_STACK' as const},
    accumulator:{...t,centerMm,connectionAzimuthDegrees:tank.connectionAzimuthDegrees,
      wallClearanceMm:Math.min(north-centerMm.y-radius,centerMm.x-radius-dhw.wallXmm),
      placementZoneMm:rect(dhw.wallXmm,dhw.footprintMm.y1,centerMm.x+radius,north),
      serviceRectMm:rect(dhw.wallXmm,dhw.footprintMm.y1,dhw.wallXmm+600,dhw.footprintMm.y1+600)},
    storage:null,hydraulicReserve:null,shelving:null,
  };
}
export const HEATING_MODELS={...HEATING_LAYOUTS,'B-wall':westFacingHeating()};
export type HeatingModelId=keyof typeof HEATING_MODELS;
export type TechnicalHeatingFitout=typeof HEATING_MODELS[HeatingModelId]|ReturnType<typeof wallHeatingFitout>;
export const heatingModelFor=(layout:HeatingLayoutId,archive=false):HeatingModelId=>!archive&&layout==='B'?'B-wall':layout;
export const HEATING_OPERATION_NOTES=[
  'Primárne pelety; kusové drevo v kotle iba ako núdzová záloha. Samostatné kachle v obývačke sa neodpočítavajú od potrebného výkonu hlavného zdroja.',
  'Podlahovka: dve detské izby, pracovňa, spálňa, obývačka s kuchyňou a WC pri kuchyni. V kúpeľniach iba rebríky, v chladnejšej garáži malé vykurovacie teleso.',
  'Klimatizácia je v obývačke a pracovni. Odťah digestora je samostatný. Prívod vzduchu pre kotol, vetranie domu a súbeh s digestorom musí preveriť projektant.',
  '15 kW + 800 l je vhodný kandidát na preverenie pri peletovej prevádzke. PENB opisuje ročnú energetickú bilanciu; predchádzajúci odhad 8–10 kW nie je výpočtová tepelná strata podľa miestností. Výkon aj akumuláciu pre záložné drevo musí potvrdiť projekt vykurovania.',
];
export function heatingTransportNote(layout:HeatingLayoutId){
  const tank=HEATING_LAYOUTS[layout].accumulator;
  return `Izolácia je odnímateľná: na prepravu má nádrž Ø${tank.transportDiameterWithoutInsulationMm} mm. Pri skutočne voľných 900 mm zostáva ${tank.transport.clearanceAtTrue900Mm} mm celkovej rezervy. Označenie dverí „90“ samo nepotvrdzuje čistý priechod; súčasná kresba rámu a otvoreného krídla modeluje 648 mm. Pred objednaním overiť konkrétnu zárubňu, demontáž krídla, presahy hrdiel a celú trasu. Izolácia sa montuje späť v miestnosti.`;
}
export function straightPassage(heating:Pick<ReturnType<typeof wallHeatingFitout>|ReturnType<typeof westFacingHeating>,'boiler'>, axisY:number) {
  const {boiler} = heating;
  const {outlet, motorSize} = pelletFeedPath(boiler);
  const west = boiler.front==='WEST';
  const x = boiler.originMm.x + (west?-outlet.y:outlet.x), y = boiler.originMm.y + (west?outlet.x:outlet.y);
  const motor = rect(x-motorSize/2, y-motorSize/2, x+motorSize/2, y+motorSize/2);
  const burner = boiler.burner.footprintMm;
  // Only projections opposite this run constrain it. The motor in R21 sits
  // past the kitchen turn, so use the hopper to describe the actual gap.
  const edgeY = axisY-PASSAGE_WIDTH_MM/2;
  return {
    edgeY, motor, burner, hopperMarginMm:edgeY-boiler.hopper.footprintMm.y1,
    motorMarginMm:edgeY-motor.y1, burnerMarginMm:edgeY-burner.y1,
  };
}

const {wc:wcBranch,bath:bathBranch,common}=sanitary;
const hoodOutlet=exhaust.axisMm.at(-1)!;
const sanitaryOutlet=common.axisMm.at(-1)!;
export const EXHAUST_NOTES={
  kitchen:`Samostatný odťah V1 Ø ${exhaust.diameterMm} mm stúpa od digestora v hornej skrinke. Cez nosnú stenu prechádza pod uhlom 45° na povalu a pokračuje k východnej fasáde. Os výduchu je ${hoodOutlet[2].toLocaleString('sk-SK')} mm nad podlahou.`,
  utility:'Potrubie digestora V1 prechádza po povale nad technickou miestnosťou. Strop nad nádržou, bojlerom aj kotlom ostáva bez viditeľných rozvodov odsávania.',
  wc:`Na strope je iba biely tanierový ventil Ø ${wcBranch.valveDiameterMm} mm. Pod strop vystupuje ${wcBranch.valveDepthMm} mm. Jeho vetva V2 Ø ${wcBranch.diameterMm} mm sa na povale pripája k odťahu z kúpeľne. Navrhovaný prietok ${wcBranch.flowM3h} m³/h musí potvrdiť projektant.`,
  bath:`Na strope je iba biely tanierový ventil Ø ${bathBranch.valveDiameterMm} mm. Pod strop vystupuje ${bathBranch.valveDepthMm} mm. Vetva V2 Ø ${bathBranch.diameterMm} mm sa na povale nad pracovňou spája s vetvou z WC. Spoločný ventilátor odvádza vzduch potrubím Ø ${common.diameterMm} mm cez východnú fasádu. Prietoky ${bathBranch.flowM3h} m³/h z kúpeľne a ${wcBranch.flowM3h} m³/h z WC musí potvrdiť projektant.`,
  terminals:`Výduchy V1 a V2 sú po stranách kúpeľňového okna. Ich osi sú vodorovne od seba ${Math.abs(hoodOutlet[1]-sanitaryOutlet[1]).toLocaleString('sk-SK')} mm. Projektant musí preveriť odstupy, prestupy, izoláciu, kondenzát, prístup na čistenie a prívod vzduchu pri súbehu oboch odťahov s kotlom a kachľami vrátane možného podtlaku.`,
};

function wallHeatingNotes(h:typeof HEATING_MODELS['B-wall']){
  const b=h.boiler,{stack}=h.flue;
  const {dhw}=h.equipment;
  const {hopperMarginMm}=straightPassage(h,sidePassage().axisY);
  return {
    orientation:`Technická miestnosť má 2 619 × 2 711 mm a plochu 7,10 m². Kotol stojí pri sprche čelom k bojleru. Pozdĺž fasády je medzi kotlom a dverami zásobník peliet, ${b.hopper.openingGapMm} mm od okraja otvoru. Nádrž pri kuchyni má vývody šikmo k bojleru.`,
    catalogue:'DEFRO Firewood Duo Plus 15 kW a DBO-S 800 l. Zostava vrátane podávača zaberá po otočení 1 296 × 1 188 mm. Má výšku 1 391 mm a stojí na 50 mm podstavci.',
    flue:`Priamy dymovod Ø159 mm vedie vo výške ${stack.branchElevationMm} mm cez východnú stenu. Od konca zadného hrdla po os komína je ${stack.centerMm.x-h.flue.centerMm.x} mm. Vonkajší komín Ø${stack.diameterMm} mm má čistiace dvierka a hornú hranu vo výške ${stack.topElevationMm} mm.`,
    clearances:`Od čela kotla po priemet bojlera je ${b.frontServiceClearanceMm} mm, od horáka ${b.clearFloorBeyondBurnerMm} mm. Po protiľahlú stenu je od čela ${b.frontToWallMm} mm. Pri sprche je ${b.modeledSideClearanceMm} mm, za telesom ${b.modeledRearClearanceMm} mm a od konca hrdla po stenu len ${h.flue.wallClearanceMm} mm. Odstupy 2 000 mm vpredu a 500 mm po bokoch a vzadu podľa návodu nevychádzajú. Priestorová štúdia vyžaduje pred realizáciou preverenie obsluhy, prívodu vzduchu, napojenia a požiarnej bezpečnosti.`,
    entry:`Vonkajšie dvere sa otvárajú do dvora k obývačke. Pánt je na strane klimatizácie. Po nosnú stenu zostáva 312 mm muriva. Od okraja priameho pásu širokého ${PASSAGE_WIDTH_MM/10} cm po zásobník peliet zostáva ${hopperMarginMm} mm. Od otvoru po vonkajšiu jednotku zostáva 406 mm. Jednotka pracovne stojí na pätkách za stenou s vnútornou jednotkou.`,
    service:`Na priečke pri kúpeľni oproti kotlu visí bojler ${dhw.model} (${dhw.capacityL} l). Spodná hrana je ${dhw.bottomMm/10} cm nad podlahou, pod prípojkami treba zachovať ${dhw.serviceBelowMm/10} cm na servis. Overiť kotvenie do priečky pri práčovni a prístup k vývodom nádrže.`,
  };
}
export const WALL_HEATING_NOTES=wallHeatingNotes(HEATING_MODELS['B-wall']);
export function heatingRoomNotes(layout:HeatingModelId){
  if(layout==='B-wall'){
    const h=HEATING_MODELS[layout];
    return [
      WALL_HEATING_NOTES.orientation,
      WALL_HEATING_NOTES.catalogue,
      WALL_HEATING_NOTES.flue,
      WALL_HEATING_NOTES.clearances,
      heatingTransportNote(h.layout),
      WALL_HEATING_NOTES.entry,
      WALL_HEATING_NOTES.service,
      EXHAUST_NOTES.utility,
      EXHAUST_NOTES.terminals,
      ...HEATING_OPERATION_NOTES,
    ];
  }
  const h=HEATING_LAYOUTS[layout],b=h.boiler,t=h.accumulator;
  return [
    'Pôvodná zostava kúrenia je prispôsobená súčasným priečkam. Miestnosť má 2 619 × 2 711 mm a plochu 7,10 m². Nádrž je 100 mm od oboch priľahlých stien. Pod nádržou je teleso kotla čelom doprava do miestnosti, pod kotlom násypka. Technológia tak tvorí jeden pás pri ľavej stene. Dvierka sú zatvorené. Výrobca umožňuje násypku na oboch stranách. Prípojky nádrže smerujú šikmo doprava dolu, mimo kuchynského vstupu.',
    `Variant ${layout}: DEFRO Firewood Duo Plus ${b.referenceOutputKw} kW + DBO-S ${t.nominalVolumeL} l. Katalógová zostava kotla ${b.catalogueSizeMm.width} × ${b.catalogueSizeMm.depth} × 1 391 mm, podstavec +50 mm. Nádrž s izoláciou Ø${t.outerDiameterMm} × ${t.heightMm} mm.`,
    '800 l nádrž je oproti 1 000 l o 148 mm užšia a o 193 mm vyššia; ušetrí približne 0,24 m² kruhového pôdorysu. Samotné teleso 15 kW má 488 × 656 mm, teleso 19 kW má 538 × 656 mm. Obe zostavy používajú rovnakú násypku približne 180 kg so šírkou 614 mm. Nižší výkon preto nemení zostavu na výrazne menší kotol.',
    `Zobrazený je zatvorený kotol: predný presah horáka 429 mm patrí aj k zatvoreným dvierkam. Horák je úzky stredový diel; jeho tvar 220 × 350 × 260 mm a krčok 79 mm sú odvodené z mierky výrobného výkresu, nie samostatne okótované výrobcom. Za telesom je ${b.modeledRearClearanceMm} mm, výrobné hrdlo 139 mm a návrh kolena nahor; zvislý dymovod Ø159 mm je ${h.flue.wallClearanceMm} mm od ľavej steny. Pred telesom je ${b.frontServiceClearanceMm} mm, pred horákom ${b.clearFloorBeyondBurnerMm} mm. Návod uvádza 2 000 mm vpredu a 500 mm po bokoch a vzadu; tieto odstupy nie sú všetky dodržané. Koleno, podávač a servisné otváranie s peletovým príslušenstvom musí vyriešiť dodávateľ.`,
    heatingTransportNote(layout),
    'Vonkajšie dvere sa otvárajú von. Pri kuchyni zostáva 312 mm muriva. V tejto zostave je v kúte otvorený oceľový regál 250 × 300 × 2 000 mm s piatimi policami a prístupom 600 mm. Plytká servisná skriňa vpravo dole pri východnej stene má 720 × 261 × 1 750 mm a čelo doľava, nad ňou je rezerva pre hydrauliku. Voľná plocha medzi skriňou a regálom slúži aj na obsluhu a priechod k vonkajším dverám; trvalé zariadenie tu potrebuje nové preverenie prístupu. Rozvody a expanzná nádoba ešte nemajú montážny návrh. Tri vrecia peliet predstavujú priestorovú rezervu; požiarne oddelenie musí byť vyriešené.',
    ...HEATING_OPERATION_NOTES,
  ];
}

/** The compact washbasin remains part of the archived layouts. */
export const WC_FITOUT={...wc,id:'WC-FITOUT-COMFORT-C',sourceId:SERVICE_CORE_REVISION.id,
  toilet:{...wc.toilet,footprintMm:shift(wc.toilet.footprintMm,300),concealedCisternRectMm:shift(wc.toilet.concealedCisternRectMm,300)},
  basin:{...wc.basin,footprintMm:shift(rect(24332,9970,24682,10520),-shiftMm)},
  clearFloorRectMm:rect(22783,9432,24332-shiftMm,10712),
};

const { room, toilet, vanity } = guestWc;
const { x0, y0, x1, y1, z1 } = vanity.basin;
export const ACTIVE_WC_FITOUT = {
  ...wc, id: 'WC-FITOUT-GUEST-C', sourceId: guestWc.id,
  toilet: { ...wc.toilet, ...toilet },
  basin: { ...wc.basin, footprintMm: rect(x0, y0, x1, y1), rimElevationMm: z1 },
  vanity,
  clearFloorRectMm: rect(room.x0, toilet.footprintMm.y1, vanity.counter.x0, room.y1),
};

const toPartition=(r:RectMm):RectMm=>({...r,x1:SERVICE_CORE_REVISION.bathroomEastMm});
export const BATHROOM_FITOUT={...bathroom,sourceId:SERVICE_CORE_REVISION.id,
  shower:{...bathroom.shower,
    footprintMm:{...bathroom.shower.footprintMm,y1:bathroom.shower.footprintMm.y1+southShiftMm},
    glassPanelMm:{...bathroom.shower.glassPanelMm,y1:bathroom.shower.glassPanelMm.y1+200},
    clearEntryWidthMm:bathroom.shower.clearEntryWidthMm+southShiftMm-200,
    linearDrainMm:{...bathroom.shower.linearDrainMm,y0:bathroom.shower.linearDrainMm.y0+southShiftMm/2,
      y1:bathroom.shower.linearDrainMm.y1+southShiftMm/2},
  },
  builtIn:{...bathroom.builtIn,footprintMm:toPartition(bathroom.builtIn.footprintMm),
    // 1 283 mm vanity beside the ventilated 600 mm tower; basin and mirror follow it.
    basin:{...bathroom.builtIn.basin,footprintMm:shift(rect(22989.5,8222,23789.5,8672),-shiftMm/2)},
    appliances:bathroom.builtIn.appliances.map(a=>({...a,footprintMm:shift(a.footprintMm,-SERVICE_CORE_REVISION.bathroomReturnShiftMm)})),
  },
  clearFloorRectMm:toPartition(bathroom.clearFloorRectMm),
  applianceServiceRectMm:shift(bathroom.applianceServiceRectMm,-SERVICE_CORE_REVISION.bathroomReturnShiftMm),
};
