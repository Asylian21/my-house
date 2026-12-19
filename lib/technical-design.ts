import equipment from './technical-equipment.json';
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
const previousDoor=PREVIOUS_SERVICE_CORE.exteriorDoor;
const exteriorDoor={...previousDoor,startYmm:previousDoor.startYmm+equipment.exteriorDoorShiftMm};
export const SERVICE_CORE_REVISION={
  ...PREVIOUS_SERVICE_CORE, id:'C-HEATING-ROW-ENTRY-2026-12-19', shiftMm, exteriorDoor,
  exteriorDoorRevision:{...PREVIOUS_SERVICE_CORE.exteriorDoorRevision,
    sourceId:'C-TECHNICAL-ENTRY-2026-12-19',shiftTowardKitchenMm:equipment.exteriorDoorShiftMm},
  technicalWestMm:PREVIOUS_SERVICE_CORE.technicalWestMm-shiftMm,
  boilerBayWestMm:PREVIOUS_SERVICE_CORE.boilerBayWestMm-shiftMm,
  bathroomEastMm:PREVIOUS_SERVICE_CORE.bathroomEastMm-shiftMm,
  wcExpansionMm:PREVIOUS_SERVICE_CORE.wcExpansionMm-shiftMm,
  bathroomReturnShiftMm:PREVIOUS_SERVICE_CORE.bathroomReturnShiftMm+shiftMm,
} as const;

// The open leaf and handle take up the south side, shifting the centre of the clear opening.
export const PASSAGE_WIDTH_MM=600;
export function sidePassage(door=exteriorDoor) {
  const frameMm=78,openLeafMm=96;
  const clearWidthMm=door.widthMm-2*frameMm-openLeafMm;
  return {frameMm,clearWidthMm,axisY:door.startYmm+door.widthMm-frameMm-clearWidthMm/2};
}

// DEFRO DRX installation manual, §6.1, approximate space on the controller side.
export const DRX_CONTROL_SERVICE_MM=400;

/** The wall hanger and lower support are part of the installed projection. */
export function serviceEquipment(westFaceMm:number,withRack=true,condenserYmm=equipment.condensers.centerYmm,dhwCenterYmm=equipment.dhw.centerYmm) {
  const {dhw,ventilation:v,rack,condensers:ac}=equipment;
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
export type ServiceEquipment=ReturnType<typeof serviceEquipment>;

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
 * A 420 mm rear gap accommodates the stock outlet and proposed upward elbow.
 * Separate hopper / auger positions are a mounting proposal, not a catalogue approval.
 */
export const installedBoilerRect=(r:RectMm,bodyWidthMm:number):RectMm=>rect(25251+r.y0,8551+bodyWidthMm-r.x1,25251+r.y1,8551+bodyWidthMm-r.x0);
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
  // Keep archived fixtures in their original positions within the widened shell.
  const westFinish=SERVICE_CORE_REVISION.technicalWestMm+10;
  const tankCenter={x:PREVIOUS_SERVICE_CORE.technicalWestMm+10+100+diameter/2,y:10702-100-diameter/2};
  const storageId=compact?'TECHNICAL-STORAGE-COMPACT-RESERVE':'TECHNICAL-STORAGE-RESERVE';
  return {...heating,id:`TECHNICAL-PLUS${output}-DBOS${volume}`,sourceId:PREVIOUS_SERVICE_CORE.id,layout,
    label:compact?'15 kW + 800 l':'19 kW + 1 000 l',
    summary:compact?'Menšia zostava na dopracovanie · pelety, drevo ako záloha.':'Pôvodne navrhnutá veľkosť v novom rozložení.',
    boiler:{...heating.boiler,referenceProductFamily:'DEFRO_FIREWOOD_DUO_PLUS',referenceOutputKw:output,
      pelletOutputRangeKw:compact?[4.2,15.2] as const:[5.3,19.3] as const,
      catalogueSizeMm:{width:width+700,depth,height:1391},model,
      originMm:{x:25251,y:8551+width},rotationDegrees:-90,mirrorX:false,front:'EAST' as const,doorState:'CLOSED' as const,
      assemblyFootprintMm:assembly,heightMm:1391,baseElevationMm:50,
      body:{footprintMm:body,heightMm:compact?1213:1233,controllerTopElevationMm:1389},
      hopper:{...heating.boiler.hopper,footprintMm:installed(model.hopper),forwardOffsetMm:-70,side:'SOUTH' as const,
        fillingStandingPointMm:{x:26110,y:8063},depthBasis:'DERIVED_FROM_ORTHOGRAPHIC_DRAWING' as const},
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
      placementZoneMm:rect(24831,tankCenter.y-diameter/2-100,tankCenter.x+diameter/2+100,10702),wallClearanceMm:100,
      nominalVolumeL:volume,outerDiameterMm:diameter,transportDiameterWithoutInsulationMm:compact?745:897,heightMm:compact?2106:1913,
      transport:{openingId:'EAST-03',openingWidthMm:exteriorDoor.widthMm,clearWidthMm:sidePassage().clearWidthMm,
        passesInsulated:false,passesWithoutInsulation:false,passesBareThroughTrue900MmClear:true,
        clearanceAtTrue900Mm:900-(compact?745:897),status:'VERIFY_FINISHED_CLEAR_OPENING' as const,
        method:'REMOVE_INSULATION_VERIFY_CLEAR_OPENING' as const},
      connectionProjectionMm:180,connectionAzimuthDegrees:330,
      serviceRectMm:rect(26320,9400,26920,10100),
    },
    storage:{id:storageId,footprintMm:rect(27239,7751,27500,8471),heightMm:1750,
      pelletBagCount:3,pelletBagMassKg:15,bagSizeMm:{width:330,depth:190,height:430},
      vacuumSizeMm:{width:255,depth:140,height:1105},fireSeparationApprovalRequired:true,
      front:'WEST',frontClearanceRectMm:rect(26639,7751,27239,8471)},
    hydraulicReserve:{id:`${storageId}-HYDRAULIC`,footprintMm:rect(27239,7751,27500,8471),bottomMm:1850,heightMm:650,
      loadingUnitEnvelopeMm:{width:420,height:500,depth:220},exactLoadingUnitDimensionsVerified:false,
      safetyGroupMm:{width:147,height:140,depth:70}},
    shelving:{id:`TECHNICAL-SHELVING-${layout}`,footprintMm:rect(27200,shelfStart,27500,10692),heightMm:2000,
      shelfCount:5,front:'WEST' as const,frontClearanceRectMm:rect(26600,shelfStart,27200,10692)},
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
  westFaceMm = SERVICE_CORE_REVISION.technicalWestMm + 10,
  eastGapMm = 1,
  rearGapMm = 380,
  inRow = false,
  serviceWestMm = westFaceMm,
  withRack = true,
  hopperSide = 'WEST',
  condenserYmm = equipment.condensers.centerYmm,
  dhwCenterYmm = equipment.dhw.centerYmm,
}: {westFaceMm?:number;eastGapMm?:number;rearGapMm?:number;inRow?:boolean;serviceWestMm?:number;withRack?:boolean;hopperSide?:'WEST'|'EAST';condenserYmm?:number;dhwCenterYmm?:number} = {}) {
  const original=HEATING_LAYOUTS.B, b=original.boiler;
  const id=original.id+'-WALL';
  const bodyWidth=b.model.body.x1;
  const oppositeSide=(r:RectMm)=>rect(bodyWidth-r.x1,r.y0,bodyWidth-r.x0,r.y1);
  // A change of hand mirrors only the hopper and its feed. The front still
  // faces north and the exterior chimney stays in the same position.
  const eastHopper=hopperSide==='EAST';
  const model=eastHopper?b.model:{...b.model,hopper:oppositeSide(b.model.hopper),assemblyFootprintMm:oppositeSide(b.model.assemblyFootprintMm)};
  const originMm={x:27500-eastGapMm-model.assemblyFootprintMm.x1,y:7751+rearGapMm};
  const placed=(r:RectMm)=>rect(originMm.x+r.x0,originMm.y+r.y0,originMm.x+r.x1,originMm.y+r.y1);
  const body=placed(model.body), hopper=placed(model.hopper), assembly=placed(model.assemblyFootprintMm);
  const storageRect=rect(27239,9961,27500,10681);
  const storageId='TECHNICAL-WALL-STORAGE-COMPACT-RESERVE';
  const serviceRectMm=rect(body.x0,body.y1,body.x1,!inRow && body.x1>storageRect.x0?storageRect.y0:10702);
  const tank=original.accumulator, radius=tank.outerDiameterMm/2;
  const tankX=westFaceMm+tank.wallClearanceMm+radius, tankY=inRow?equipment.buffer.centerYmm:7751+tank.wallClearanceMm+radius;
  const tipX=tankX+radius+tank.connectionProjectionMm;
  const service=inRow?serviceEquipment(serviceWestMm,withRack,condenserYmm,dhwCenterYmm):null;
  const accumulator=service?{
    ...tank,centerMm:{x:tankX,y:tankY},connectionAzimuthDegrees:0,
    placementZoneMm:rect(westFaceMm,7751,tipX,service.dhw.footprintMm.y0),
    // Measure to the nearest housing, including the pellet hopper.
    serviceRectMm:rect(tipX,tankY-300,assembly.x0,tankY+300),
  }:tank;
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
      modeledRearClearanceMm:body.y0-7751,modeledRearConnectionClearanceMm:assembly.y0-7751,
      sideClearancesMm:{west:assembly.x0-westFaceMm,east:27500-assembly.x1}},
    flue:{...original.flue,id:id+'-FLUE',centerMm,stack,topElevationMm:stack.topElevationMm,
      wallClearanceMm:centerMm.y-original.flue.diameterMm/2-7751,termination:'EXTERIOR_WALL_STACK' as const},
    storage:inRow?null:{...original.storage,id:storageId,footprintMm:storageRect,
      frontClearanceRectMm:rect(storageRect.x0-600,storageRect.y0,storageRect.x0,storageRect.y1)},
    hydraulicReserve:inRow?null:{...original.hydraulicReserve,id:storageId+'-HYDRAULIC',footprintMm:storageRect},
    shelving:null,
  };
}
/** Internal placement key, never a URL parameter or a third heating size. */
export const HEATING_MODELS={...HEATING_LAYOUTS,'B-wall':wallHeatingFitout({inRow:true})};
export type HeatingModelId=keyof typeof HEATING_MODELS;
export type TechnicalHeatingFitout=typeof HEATING_MODELS[HeatingModelId];
export const heatingModelFor=(layout:HeatingLayoutId,archive=false):HeatingModelId=>!archive&&layout==='B'?'B-wall':layout;
export const HEATING_OPERATION_NOTES=[
  'Primárne pelety; kusové drevo v kotle iba ako núdzová záloha. Samostatné kachle v obývačke sa neodpočítavajú od potrebného výkonu hlavného zdroja.',
  'Podlahovka: dve detské izby, pracovňa, spálňa, obývačka s kuchyňou a WC pri kuchyni. V kúpeľniach iba rebríky, v chladnejšej garáži malé vykurovacie teleso.',
  'Rekuperácia v spálni, oboch detských izbách a pracovni; klimatizácia v obývačke a pracovni. Účinnosť, prietoky a spôsob vetrania ostatných miestností ešte nie sú určené.',
  '15 kW + 800 l je vhodný kandidát na preverenie pri peletovej prevádzke. PENB opisuje ročnú energetickú bilanciu; predchádzajúci odhad 8–10 kW nie je výpočtová tepelná strata podľa miestností. Čiastočná rekuperácia ho mení, ale bez prietokov ju nemožno presne vyčísliť. Výkon aj akumuláciu pre záložné drevo musí potvrdiť projekt vykurovania.',
];
export function heatingTransportNote(layout:HeatingLayoutId){
  const tank=HEATING_LAYOUTS[layout].accumulator;
  return `Izolácia je odnímateľná: na prepravu má nádrž Ø${tank.transportDiameterWithoutInsulationMm} mm. Pri skutočne voľných 900 mm zostáva ${tank.transport.clearanceAtTrue900Mm} mm celkovej rezervy. Označenie dverí „90“ samo nepotvrdzuje čistý priechod; súčasná kresba rámu a otvoreného krídla modeluje 648 mm. Pred objednaním overiť konkrétnu zárubňu, demontáž krídla, presahy hrdiel a celú trasu. Izolácia sa montuje späť v miestnosti.`;
}
export function straightPassage(heating:ReturnType<typeof wallHeatingFitout>, axisY:number) {
  const {boiler} = heating;
  const {outlet, motorSize} = pelletFeedPath(boiler);
  const x = boiler.originMm.x + outlet.x, y = boiler.originMm.y + outlet.y;
  const motor = rect(x-motorSize/2, y-motorSize/2, x+motorSize/2, y+motorSize/2);
  const burner = boiler.burner.footprintMm;
  // Both projections are opposite the straight segment, before the turn
  // towards the kitchen. Dimensions terminate on the near edge of the band.
  const edgeY = axisY-PASSAGE_WIDTH_MM/2;
  return {
    edgeY, motor, burner,
    motorMarginMm:edgeY-motor.y1, burnerMarginMm:edgeY-burner.y1,
  };
}

function wallHeatingNotes(h:typeof HEATING_MODELS['B-wall']){
  const b=h.boiler,{stack}=h.flue;
  const {dhw,ventilation}=h.equipment!;
  const bufferGapMm=dhw.footprintMm.y0-h.accumulator.centerMm.y-h.accumulator.outerDiameterMm/2;
  const {motorMarginMm}=straightPassage(h,sidePassage().axisY);
  return {
    orientation:'Technická miestnosť má po posune priečky o 15 cm rozmer 2 839 × 2 971 mm a plochu 8,43 m². Pri priečke so sprchou sú zľava akumulačná nádrž, zásobník peliet a kotol pri fasáde. Dvierka kotla smerujú ku kuchyni. Medzi vývodmi nádrže a zásobníkom je 392 mm.',
    catalogue:'DEFRO Firewood Duo Plus 15 kW a DBO-S 800 l. Zostava s násypkou má 1 188 × 1 296 × 1 391 mm a stojí na 50 mm podstavci.',
    flue:`Dymovod Ø159 mm sa vo výške ${stack.branchElevationMm} mm stáča k východnej fasáde. Po os komína vedie vodorovne ${stack.centerMm.x-h.flue.centerMm.x} mm. Vonkajší komín Ø${stack.diameterMm} mm má čistiace dvierka a hornú hranu vo výške ${stack.topElevationMm} mm.`,
    clearances:`Od čela kotla po stenu je ${b.frontServiceClearanceMm} mm, od horáka ${b.clearFloorBeyondBurnerMm} mm. Za telesom je ${b.modeledRearClearanceMm} mm, medzi kotlom a fasádou len ${b.sideClearancesMm.east} mm. Návod uvádza 2 000 mm pred kotlom a 500 mm vzadu i po bokoch. Tieto odstupy nevychádzajú. Pred montážou treba prepracovať aj napojenie komína a preveriť požiarnu bezpečnosť.`,
    entry:`Vonkajšie dvere sú o ${equipment.exteriorDoorShiftMm/10} cm bližšie ku kuchyni. Podlaha pri dverách ostáva voľná. Od okraja priameho pásu širokého ${PASSAGE_WIDTH_MM/10} cm po motor podávača zostáva ${motorMarginMm/10} cm. Na fasáde vedľa otvoru sú dve klimatizačné jednotky nad sebou.`,
    service:`Na stene za WC visí bojler ${equipment.dhw.model} (${equipment.dhw.capacityL} l). Spodná hrana je ${equipment.dhw.bottomMm/10} cm nad podlahou, pod prípojkami treba zachovať ${equipment.dhw.serviceBelowMm/10} cm na servis. Ďalej ku kuchyni je DEFRO Air DRX 300 V s malým regálom pod jednotkou. Od bojlera po nádrž je v pôdoryse ${bufferGapMm/10} cm a po reguláciu rekuperácie ${ventilation.controlSideClearanceMm/10} cm. DEFRO odporúča pri regulácii približne ${DRX_CONTROL_SERVICE_MM/10} cm. Pred montážou treba vyriešiť servisný prístup. Kút medzi dverami je prázdny. Preveriť únosnosť priečky WC, potrubia, vetranie pri prevádzke kotla a 36 mm za nádržou.`,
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
      ...HEATING_OPERATION_NOTES,
    ];
  }
  const h=HEATING_LAYOUTS[layout],b=h.boiler,t=h.accumulator;
  return [
    'Pôvodná zostava kúrenia je v miestnosti so súčasnou rovnou priečkou. Miestnosť má 2 839 × 2 971 mm a plochu 8,43 m². Nádrž je 250 mm od priečky s WC a 100 mm od steny kuchyne. Pod nádržou je teleso kotla čelom doprava do miestnosti, pod kotlom násypka. Technológia tak tvorí jeden pás pri ľavej stene. Dvierka sú zatvorené. Výrobca umožňuje násypku na oboch stranách. Prípojky nádrže smerujú šikmo doprava dolu, mimo kuchynského vstupu.',
    `Variant ${layout}: DEFRO Firewood Duo Plus ${b.referenceOutputKw} kW + DBO-S ${t.nominalVolumeL} l. Katalógová zostava kotla ${b.catalogueSizeMm.width} × ${b.catalogueSizeMm.depth} × 1 391 mm, podstavec +50 mm. Nádrž s izoláciou Ø${t.outerDiameterMm} × ${t.heightMm} mm.`,
    '800 l nádrž je oproti 1 000 l o 148 mm užšia a o 193 mm vyššia; ušetrí približne 0,24 m² kruhového pôdorysu. Samotné teleso 15 kW má 488 × 656 mm, teleso 19 kW má 538 × 656 mm. Obe zostavy používajú rovnakú násypku približne 180 kg so šírkou 614 mm. Nižší výkon preto nemení zostavu na výrazne menší kotol.',
    `Zobrazený je zatvorený kotol: predný presah horáka 429 mm patrí aj k zatvoreným dvierkam. Horák je úzky stredový diel; jeho tvar 220 × 350 × 260 mm a krčok 79 mm sú odvodené z mierky výrobného výkresu, nie samostatne okótované výrobcom. Za telesom je ${b.modeledRearClearanceMm} mm, výrobné hrdlo 139 mm a návrh kolena nahor; zvislý dymovod Ø159 mm je ${h.flue.wallClearanceMm} mm od ľavej steny. Pred telesom je ${b.frontServiceClearanceMm} mm, pred horákom ${b.clearFloorBeyondBurnerMm} mm. Návod uvádza 2 000 mm vpredu a 500 mm po bokoch a vzadu; tieto odstupy nie sú všetky dodržané. Koleno, podávač a servisné otváranie s peletovým príslušenstvom musí vyriešiť dodávateľ.`,
    heatingTransportNote(layout),
    'Vonkajšie dvere sa otvárajú von. Pri kuchyni zostáva 512 mm muriva. V tejto zostave je v kúte otvorený oceľový regál 450 × 300 × 2 000 mm s piatimi policami a prístupom 600 mm. Plytká servisná skriňa vpravo dole pri východnej stene má 720 × 261 × 1 750 mm a čelo doľava, nad ňou je rezerva pre hydrauliku. Medzi skriňou a regálom ostáva napravo voľná plocha aspoň 1 050 × 1 330 mm. Slúži aj na obsluhu a priechod k vonkajším dverám; trvalé zariadenie tu potrebuje nové preverenie prístupu. Rozvody a expanzná nádoba ešte nemajú montážny návrh. Tri vrecia peliet predstavujú priestorovú rezervu; požiarne oddelenie musí byť vyriešené.',
    ...HEATING_OPERATION_NOTES,
  ];
}

export const WC_FITOUT={...wc,id:'WC-FITOUT-COMFORT-C',sourceId:SERVICE_CORE_REVISION.id,
  toilet:{...wc.toilet,footprintMm:shift(wc.toilet.footprintMm,300),concealedCisternRectMm:shift(wc.toilet.concealedCisternRectMm,300)},
  basin:{...wc.basin,footprintMm:shift(rect(24332,9970,24682,10520),-shiftMm)},
  clearFloorRectMm:rect(22783,9432,24332-shiftMm,10712),
};

const toPartition=(r:RectMm):RectMm=>({...r,x1:SERVICE_CORE_REVISION.bathroomEastMm});
export const BATHROOM_FITOUT={...bathroom,sourceId:SERVICE_CORE_REVISION.id,
  builtIn:{...bathroom.builtIn,footprintMm:toPartition(bathroom.builtIn.footprintMm),
    // 1 063 mm vanity beside the ventilated 600 mm tower; basin and mirror follow it.
    basin:{...bathroom.builtIn.basin,footprintMm:shift(rect(22989.5,8222,23789.5,8672),-shiftMm/2)},
    appliances:bathroom.builtIn.appliances.map(a=>({...a,footprintMm:shift(a.footprintMm,-SERVICE_CORE_REVISION.bathroomReturnShiftMm)})),
  },
  clearFloorRectMm:toPartition(bathroom.clearFloorRectMm),
  applianceServiceRectMm:shift(bathroom.applianceServiceRectMm,-SERVICE_CORE_REVISION.bathroomReturnShiftMm),
};
