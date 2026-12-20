import { createGarageEnvelope } from './floor-plan-garage';
import { ACOUSTIC_ASSEMBLY, OFFICE_ACOUSTIC_ASSEMBLY } from './acoustic-walls';
import { SERVICE_CORE_REVISION } from './technical-design';
import { BEDROOM_FITOUT, INTERIOR_DOORS, INTERIOR_ROOMS, INTERIOR_WALLS, type InteriorDoor, type RectMm } from './twin-interior-baseline';

/** Studies derive from the preserved drawing; the active 3D model consumes variant C. */
export interface ConceptSettings { expansion: number; bedWidth: number; wardrobe: boolean; garageConnected: boolean; layout: 'private' | 'nested' | 'wardrobe' | 'vestibule'; wardrobeDepth: number; gardenRecess: boolean; garageBayWidth: number; nestedClosetDepth: number }
export const DEFAULT_CONCEPT: ConceptSettings = { expansion: 0, bedWidth: 1800, wardrobe: true, garageConnected: true, layout: 'private', wardrobeDepth: 2000, gardenRecess: true, garageBayWidth: 1500, nestedClosetDepth: 1700 };
export const DEFAULT_NESTED_CONCEPT: ConceptSettings = {...DEFAULT_CONCEPT,layout:'nested',garageConnected:false,garageBayWidth:2000};
export const BED_LENGTH = 2200;
// C's slider adds at most 100 mm on top of the shortened child rooms, so both
// rooms stay above 15.1 m².
export const NESTED_MAX_EXPANSION = 100;
/** West face of both child rooms in the source plan, A, B and D. */
export const CHILD_ROOMS_WEST_MM = 15143;
/** C shortens both child rooms by 100 mm (client, 11 Sep 2026): the suite wall moves east and the bedroom and bathroom gain the difference. */
export const NESTED_CHILD_ROOMS_WEST_MM = CHILD_ROOMS_WEST_MM + 100;
/** Faces of the central hall's two walls towards the child rooms: the street room's north face and the garden room's south face. */
export interface HallLinesMm { streetKidTopMm: number; gardenKidBottomMm: number }
/** Source plan, A, B and D: the hall is off-centre, so the garden room is 101 mm deeper than the street room. */
export const SOURCE_HALL_LINES: HallLinesMm = { streetKidTopMm: 6361, gardenKidBottomMm: 7741 };
/**
 * C centres the hall between the facades (client, 11 Sep 2026): both child rooms
 * are 2 908 mm deep between 3504 and 10699, both hall walls stay 140 mm and the
 * hall is 1 099 mm wide. The closet, bedroom door and bedroom wall follow the
 * garden line, so the whole north side of the hall is one plane.
 */
export const NESTED_HALL_LINES: HallLinesMm = { streetKidTopMm: 6412, gardenKidBottomMm: 7791 };
/** Both child-room doors in C are 900 mm openings centred on the rooms' shared length, exactly opposite each other. */
export const NESTED_CHILD_DOOR_MM = 900;
/** A, B and D keep the 140 mm suite partition; the active C model builds it 300 mm thick. */
export const SUITE_PARTITION_MM = 140;
/** Load-bearing masonry in the active model; acoustic suite partitions have their own build-up. */
export const BEARING_WALL_MM = 300;
/** Office lobby masonry retained; the door and its return move south for the acoustic wall. */
export const OFFICE_LOBBY_WALL_MM = 175;
/** Accepted H200 base build-up; tile, waterproofing and final skim are additional finishes. */
export const OFFICE_BATH_WALL_MM = OFFICE_ACOUSTIC_ASSEMBLY.totalMm;
export const OFFICE_ENTRY_SHIFT_MM = 30;
/** C thins the wall between the street child room / lobby and the central hall to a partition; the hall gains the difference. */
export const HALL_PARTITION_MM = 140;
/** Client, 16 Sep 2026: bathroom face flush with the corridor-facing hall partition. */
export const OFFICE_BATHROOM_FACE_MM = NESTED_HALL_LINES.streetKidTopMm + HALL_PARTITION_MM;
/** Client, 16 Sep 2026: the internal garage/suite wall matches the room partitions. */
export const GARAGE_PARTITION_MM = HALL_PARTITION_MM;
/** Longitudinal X axis of the main hall, halfway between its two clear faces. */
export const CENTRAL_HALL_AXIS_Y_MM = (NESTED_HALL_LINES.streetKidTopMm + HALL_PARTITION_MM + NESTED_HALL_LINES.gardenKidBottomMm - HALL_PARTITION_MM) / 2;
export interface ConceptCabinet {
  id: string;
  label: string;
  roomNumber: '1.01' | '1.02' | '1.11';
  facing: 'NORTH' | 'SOUTH' | 'EAST';
  rectMm: RectMm;
}
export const rect = (x0: number, y0: number, x1: number, y1: number): RectMm => ({ x0, y0, x1, y1 });
export const area = (rects: readonly RectMm[]) => rects.reduce((sum, r) => sum + (r.x1-r.x0)*(r.y1-r.y0)/1e6, 0);
export function normalizeConcept(input: Partial<ConceptSettings>): ConceptSettings {
  const bounded = (v: unknown, fallback: number, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(lo, Math.min(hi, v))/50)*50 : fallback;
  const layout=input.layout==='vestibule'?'vestibule':input.layout==='wardrobe'?'wardrobe':input.layout==='nested'?'nested':'private';
  return { expansion: bounded(input.expansion, 0, 0, 600), bedWidth: bounded(input.bedWidth, 1800, 1600, 2200), wardrobe: typeof input.wardrobe === 'boolean' ? input.wardrobe : true, garageConnected: typeof input.garageConnected === 'boolean' ? input.garageConnected : layout!=='nested', layout, wardrobeDepth: bounded(input.wardrobeDepth, 2000, 2000, 2200), gardenRecess: typeof input.gardenRecess === 'boolean' ? input.gardenRecess : true, garageBayWidth: bounded(input.garageBayWidth,layout==='nested'?2000:1500,1000,layout==='nested'?2000:1700), nestedClosetDepth: bounded(input.nestedClosetDepth,1700,layout==='private'?1700:1600,1900) };
}
export function createVestibuleConcept(input: ConceptSettings, original = false) {
  const settings = normalizeConcept(input);
  const delta = original ? 0 : settings.expansion;
  const rooms = INTERIOR_ROOMS.map(r => ({ ...r, rectsMm: [...r.rectsMm] }));
  const walls = INTERIOR_WALLS.map(w => ({ ...w, rectMm: { ...w.rectMm }, changed: false }));
  let doors = INTERIOR_DOORS.map(d => ({ ...d }));
  const vestibule = [rect(13941,5561,15143,6462), rect(15143,5561,16142,7601), rect(16142,5561,16743,6420)];
  if (!original) {
    const bedroom = rooms.find(r => r.number === '1.10')!;
    bedroom.name = 'Spálňa do dvora';
    bedroom.rectsMm = [rect(11143,6699,15003,7741), rect(11143,7741,15003+delta,10699)];
    const kid = rooms.find(r => r.number === '1.09')!;
    kid.name = 'Detská izba · dvor';
    kid.rectsMm = [rect(15143+delta,7741,20641,10699)];
    rooms.find(r => r.number === '1.08')!.name = 'Detská izba · ulica';
    const hall = rooms.find(r => r.number === '1.02')!;
    hall.rectsMm = [rect(16282,6560,21543,7601), ...hall.rectsMm.slice(4)];
    const removed = ['IW-ROOM-110-EAST','IW-ROOM-109-SOUTH-W','IW-ROOM-109-SOUTH-E'];
    for (let i=walls.length-1;i>=0;i--) if(removed.includes(walls[i].id)) walls.splice(i,1);
    const add = (id:string, r:RectMm) => walls.push({id,role:'PARTITION',rectMm:r,changed:true});
    add('NEW-BED-KID',rect(15003+delta,7741,15143+delta,10699));
    add('NEW-KID-SOUTH-W',rect(15003,7601,17350,7741));
    add('NEW-KID-SOUTH-E',rect(18250,7601,21543,7741));
    add('NEW-SUITE-SOUTH',rect(16142,6560,16282,6690));
    add('NEW-SUITE-NORTH',rect(16142,7490,16282,7601));
    add('CLOSED-KID-BATH',rect(16743,3601,16942,4401));
    // An extension above the entrance makes a stepped room; it never narrows the vestibule.
    doors = doors.filter(d => !['DOOR-108-111','DOOR-102-109'].includes(d.id));
    doors.push({...INTERIOR_DOORS.find(d=>d.id==='DOOR-102-109')!,startMm:17350,widthMm:900});
    doors.push({id:'NEW-SUITE-ENTRY',label:'Vstup do rodičovskej zóny',axis:'Y',wallSpanMm:[16142,16282],startMm:6690,widthMm:800,heightMm:2100,leafWidthMm:800,swing:1,hinge:-1,fromRoomId:'ROOM-1-02',toRoomId:'SUITE'} satisfies InteriorDoor);
    if (!settings.garageConnected) {
      doors = doors.filter(d=>d.id!=='DOOR-102-112');
      add('CLOSED-GARAGE',rect(13742,5561,13941,6462));
    }
  }
  const sideClearance = (4000-settings.bedWidth)/2;
  const bedY = 6699+sideClearance;
  // Headboard against the solid garage wall, never across the full-height garden glazing.
  const bed = original ? BEDROOM_FITOUT.bed.footprintMm : rect(11143,bedY,13343,bedY+settings.bedWidth);
  const wardrobeRect = rect(14403+delta,7899,15003+delta,10299);
  const footClearance = 3860+delta-BED_LENGTH-(settings.wardrobe?600:0);
  return { ...createGarageEnvelope(true), rooms, walls, doors, vestibule: original ? [] : vestibule, bed, wardrobeRect, sideClearance, footClearance, bedroomArea: area(rooms.find(r=>r.number===(original?'1.08':'1.10'))!.rectsMm), kidGardenArea: area(rooms.find(r=>r.number==='1.09')!.rectsMm), kidStreetArea: area(rooms.find(r=>r.number==='1.08')!.rectsMm), bathroomArea: area(rooms.find(r=>r.number==='1.11')!.rectsMm), vestibuleArea: area(vestibule), settings };
}

export function createLinearConcept(input: ConceptSettings, original = false, suiteWallMm = SUITE_PARTITION_MM, childRoomsWestMm = CHILD_ROOMS_WEST_MM, hallLines: HallLinesMm = SOURCE_HALL_LINES) {
  const settings = normalizeConcept(input);
  const previous = createVestibuleConcept(settings, original);
  const originalFixtures = { bath: rect(13980,3600,14780,5300), basin: rect(15370,3550,16170,4000), toilet: rect(15945,4710,16355,5310) };
  if (original || settings.layout === 'vestibule') return {
    ...previous, isWardrobe: false, dressing: null as RectMm | null, storageRuns: [] as RectMm[], storageLength: 0,
    dressingAisle: 0, bedroomDepth: 4000, suiteRight: 15003+settings.expansion, suiteWallMm: SUITE_PARTITION_MM, bathRight: 16743,
    privateHallArea: original ? 0 : previous.vestibuleArea, fixtures: originalFixtures,
    convertedTerraceArea: 0, garageDepth: 5245, structuralChanges: [] as typeof INTERIOR_WALLS[number][],
    frontWindowStart: 14965, sharedHallArea: area(previous.rooms.find(r=>r.number==='1.02')!.rectsMm),
  };

  // B is a new architectural study. The old garage cross-wall is deliberately
  // replaced, not silently treated as a movable non-bearing partition.
  // The child rooms' west face is 15143 (+ expansion) except in C, which moves
  // it 100 mm east; a thicker suite wall grows west into the parents' suite,
  // whose fitout is placed relatively.
  const wall=suiteWallMm, right=childRoomsWestMm-wall+settings.expansion, center=(11143+right)/2;
  // The hall's two walls: the street room's face and the garden room's face; the
  // garden-side wall is always a 140 mm partition.
  const streetKidTop=hallLines.streetKidTopMm, gardenKidBottom=hallLines.gardenKidBottomMm, gardenWallTop=gardenKidBottom-HALL_PARTITION_MM;
  const bathTop=5404, dressingBottom=5544, dressingTop=dressingBottom+settings.wardrobeDepth, bedroomBottom=dressingTop+140;
  const dressing=rect(11143,dressingBottom,right,dressingTop);
  const rooms=INTERIOR_ROOMS.map(r=>({...r,rectsMm:[...r.rectsMm]}));
  const replace=(number:string,name:string,rectsMm:RectMm[])=>Object.assign(rooms.find(r=>r.number===number)!,{name,rectsMm});
  replace('1.10','Spálňa do dvora',[rect(11143,bedroomBottom,right,10699)]);
  replace('1.11','Rodičovská kúpeľňa',[rect(11143,3504,right,bathTop)]);
  replace('1.08','Detská izba · ulica',[rect(right+wall,3504,21242,streetKidTop)]);
  replace('1.09','Detská izba · dvor',[rect(right+wall,gardenKidBottom,20641,10699)]);
  replace('1.12','Garáž',[rect(6944,3504,10842,!settings.gardenRecess?10699:8749)]);
  replace('1.02','Spoločná chodba',[rect(right+wall,6560,21543,gardenWallTop),...INTERIOR_ROOMS.find(r=>r.number==='1.02')!.rectsMm.slice(4)]);
  rooms.push({...INTERIOR_ROOMS.find(r=>r.number==='1.10')!,id:'ROOM-DRESSING',number:'1.14',name:'Priechodný šatník',documentedAreaM2:area([dressing]),rectsMm:[dressing]});

  const removed = new Set(['IW-GARAGE-EAST','IW-GARAGE-NORTH','IW-GARAGE-LOGGIA','IW-BATH-111-TOP-W','IW-BATH-111-TOP-E','IW-BATH-111-EAST-S','IW-BATH-111-EAST-N','IW-BED-108-TOP-W','IW-ROOM-110-EAST','IW-ROOM-109-SOUTH-W','IW-ROOM-109-SOUTH-E']);
  const structuralChanges=INTERIOR_WALLS.filter(w=>removed.has(w.id)&&w.role==='LOAD_BEARING');
  const walls=INTERIOR_WALLS.filter(w=>!removed.has(w.id)).map(w=>({...w,rectMm:{...w.rectMm},changed:false}));
  const add=(id:string,r:RectMm)=>walls.push({id,role:'PARTITION',rectMm:r,changed:true});
  add('B-GARAGE-WALL-S',rect(10842,3504,11143,6650));
  add('B-GARAGE-WALL-N',rect(10842,settings.garageConnected?7450:6650,11143,10699));
  add('B-SUITE-WALL-S',rect(right,3504,right+wall,6650));
  add('B-SUITE-WALL-N',rect(right,7450,right+wall,10699));
  add('B-BATH-WALL-W',rect(11143,bathTop,center-400,dressingBottom));
  add('B-BATH-WALL-E',rect(center+400,bathTop,right,dressingBottom));
  add('B-BED-WALL-W',rect(11143,dressingTop,center-400,bedroomBottom));
  add('B-BED-WALL-E',rect(center+400,dressingTop,right,bedroomBottom));
  add('B-STREET-KID-TOP',rect(right+wall,streetKidTop,17141,6560));
  add('B-GARDEN-KID-SOUTH-W',rect(right+wall,gardenWallTop,17350,gardenKidBottom));
  add('B-GARDEN-KID-SOUTH-E',rect(18250,gardenWallTop,21543,gardenKidBottom));
  // Window in the former bathroom moves into the expanded street-facing child room.
  const frontWindowStart=right+440;
  const replacedDoors=new Set(['DOOR-108-111','DOOR-102-111','DOOR-102-110','DOOR-102-112','DOOR-102-109']);
  const doors=INTERIOR_DOORS.filter(d=>!replacedDoors.has(d.id)).map(d=>({...d}));
  doors.push({...INTERIOR_DOORS.find(d=>d.id==='DOOR-102-109')!,wallSpanMm:[gardenWallTop,gardenKidBottom] as const,startMm:17350,widthMm:900});
  const door=(id:string,label:string,axis:'X'|'Y',wallSpanMm:readonly[number,number],startMm:number,swing:-1|1,fromRoomId:string,toRoomId:string,motion:'HINGED'|'POCKET_SLIDING'='HINGED'):InteriorDoor=>({id,label,axis,wallSpanMm,startMm,widthMm:800,heightMm:2100,leafWidthMm:800,swing,hinge:-1,fromRoomId,toRoomId,motion,...(motion==='POCKET_SLIDING'?{pocketDirection:1 as const,pocketTravelMm:850}:{})});
  doors.push(door('B-HALL-DRESSING','Chodba → šatník · 800 mm','Y',[right,right+wall],6650,1,'ROOM-1-02','ROOM-DRESSING'));
  doors.push(door('B-DRESSING-BATH','Šatník → kúpeľňa · 800 mm','X',[bathTop,dressingBottom],center-400,-1,'ROOM-DRESSING','ROOM-1-11'));
  doors.push(door('B-DRESSING-BED','Šatník → spálňa · posuvné 800 mm','X',[dressingTop,bedroomBottom],center-400,1,'ROOM-DRESSING','ROOM-1-10','POCKET_SLIDING'));
  if(settings.garageConnected) doors.push(door('B-GARAGE-DRESSING','Garáž → šatník · 800 mm','Y',[10842,11143],6650,-1,'ROOM-1-12','ROOM-DRESSING'));

  const storageRuns=[rect(11143,dressingBottom,center-500,dressingBottom+600),rect(center+500,dressingBottom,right,dressingBottom+600)];
  const bedroomDepth=10699-bedroomBottom, sideClearance=Math.floor((bedroomDepth-settings.bedWidth)/2);
  const bed=rect(11143,bedroomBottom+sideClearance,13343,bedroomBottom+sideClearance+settings.bedWidth);
  return {
    ...createGarageEnvelope(settings.gardenRecess),rooms,walls,doors,settings,isWardrobe:true,dressing,storageRuns,
    storageLength:right-11143-1000,dressingAisle:settings.wardrobeDepth-600,
    vestibule:[] as RectMm[],vestibuleArea:0,privateHallArea:0,
    bed,wardrobeRect:storageRuns[0],sideClearance,footClearance:right-bed.x1,bedroomDepth,suiteRight:right,suiteWallMm:wall,bathRight:right,
    bedroomArea:area(rooms.find(r=>r.number==='1.10')!.rectsMm),
    kidGardenArea:area(rooms.find(r=>r.number==='1.09')!.rectsMm),
    kidStreetArea:area(rooms.find(r=>r.number==='1.08')!.rectsMm),
    bathroomArea:area(rooms.find(r=>r.number==='1.11')!.rectsMm),
    fixtures:{bath:rect(11193,3604,11993,5304),basin:rect(12300,3504,13300,4004),toilet:rect(right-700,4550,right-100,5100)},
    convertedTerraceArea:!settings.gardenRecess?(10842-6944)*(10699-9247)/1e6:0,
    garageDepth:!settings.gardenRecess?7195:5245,structuralChanges,frontWindowStart,
    sharedHallArea:area(rooms.find(r=>r.number==='1.02')!.rectsMm),
  };
}

/** C nests the closet beside the bedroom's entrance area and restores a garage bay. */
export function createNestedConcept(input: ConceptSettings, original = false, suiteWallMm = SUITE_PARTITION_MM, childRoomsWestMm = CHILD_ROOMS_WEST_MM, hallLines: HallLinesMm = SOURCE_HALL_LINES) {
  const settings=normalizeConcept(input);
  const base=createLinearConcept(settings,original,suiteWallMm,childRoomsWestMm,hallLines);
  if(original||settings.layout!=='nested') return {
    ...base,isNested:false,garageBay:null as RectMm|null,garageShelves:[] as RectMm[],
    bathLeft:original||settings.layout==='vestibule'?13941:11143,garageWindowStart:11715,
  };
  const right=base.suiteRight, bayRight=10842+settings.garageBayWidth, bathLeft=bayRight+140;
  const closetBottom=5744, closetTop=closetBottom+settings.nestedClosetDepth, bedroomBottom=closetTop+140;
  const dressing=rect(11143,closetBottom,13343,closetTop);
  const garageBay=rect(10842,3504,bayRight,5604);
  // C retains the garage window when its bay grows past 1.50 m; the bathroom
  // window follows the actual room centre. Earlier studies keep their garage adjustment.
  const windowBayRight=suiteWallMm===BEARING_WALL_MM?Math.min(bayRight,12342):bayRight;
  const rooms=base.rooms.map(r=>({...r,rectsMm:[...r.rectsMm]}));
  const replace=(number:string,name:string,rectsMm:RectMm[])=>Object.assign(rooms.find(r=>r.number===number)!,{name,rectsMm});
  replace('1.10','Spálňa do dvora',[rect(11143,bedroomBottom,right,10699),rect(13483,5744,right,bedroomBottom)]);
  replace('1.11','Kúpeľňa',[rect(bathLeft,3504,right,5604)]);
  replace('1.14','Šatník',[dressing]);
  replace('1.12','Garáž',[rect(6944,3504,10842,!settings.gardenRecess?10699:8749),garageBay]);
  const walls=base.walls.filter(w=>!w.id.startsWith('B-GARAGE-WALL')&&!w.id.startsWith('B-BATH-WALL')&&!w.id.startsWith('B-BED-WALL'));
  const add=(id:string,r:RectMm)=>walls.push({id,role:'PARTITION',rectMm:r,changed:true});
  add('C-GARAGE-BAY-EAST',rect(bayRight,3504,bathLeft,5604));
  add('C-GARAGE-BAY-RETURN',rect(10842,5604,bathLeft,5744));
  add('C-GARAGE-SPINE-S',rect(10842,5744,11143,5844));
  add('C-GARAGE-SPINE-N',rect(10842,settings.garageConnected?6644:5844,11143,10699));
  add('C-CLOSET-EAST',rect(13343,5744,13483,bedroomBottom));
  add('C-CLOSET-NORTH-W',rect(11143,closetTop,11793,bedroomBottom));
  add('C-CLOSET-NORTH-E',rect(12593,closetTop,13483,bedroomBottom));
  add('C-BATH-NORTH-W',rect(bathLeft,5604,right-1360,5744));
  add('C-BATH-NORTH-E',rect(right-560,5604,right,5744));
  const doors=base.doors.filter(d=>!['B-HALL-DRESSING','B-DRESSING-BATH','B-DRESSING-BED','B-GARAGE-DRESSING'].includes(d.id));
  const make=(id:string,label:string,axis:'X'|'Y',span:readonly[number,number],start:number,swing:-1|1,from:string,to:string,sliding=false):InteriorDoor=>({id,label,axis,wallSpanMm:span,startMm:start,widthMm:800,heightMm:2100,leafWidthMm:800,swing,hinge:-1,fromRoomId:from,toRoomId:to,motion:sliding?'POCKET_SLIDING':'HINGED',...(sliding?{pocketDirection:1 as const,pocketTravelMm:850}:{})});
  doors.push(make('C-HALL-BED','Chodba → spálňa · 800 mm','Y',[right,right+base.suiteWallMm],6650,1,'ROOM-1-02','ROOM-1-10'));
  doors.push(make('C-BED-BATH','Spálňa → kúpeľňa · 800 mm','X',[5604,5744],right-1360,-1,'ROOM-1-10','ROOM-1-11'));
  doors.push(make('C-BED-CLOSET','Spálňa → šatník · posuvné 800 mm','X',[closetTop,bedroomBottom],11793,1,'ROOM-1-10','ROOM-DRESSING',true));
  if(settings.garageConnected) doors.push(make('C-GARAGE-CLOSET','Garáž → šatník · 800 mm','Y',[10842,11143],5844,-1,'ROOM-1-12','ROOM-DRESSING'));
  const storageRuns=[rect(11143,settings.garageConnected?6744:closetBottom,11743,closetTop),rect(12743,closetBottom,13343,closetTop)];
  const sideClearance=Math.floor((10699-bedroomBottom-settings.bedWidth)/2);
  const bed=rect(11143,bedroomBottom+sideClearance,13343,bedroomBottom+sideClearance+settings.bedWidth);
  return {
    ...base,settings,rooms,walls,doors,isNested:true,dressing,storageRuns,
    storageLength:storageRuns.reduce((n,r)=>n+r.y1-r.y0,0),dressingAisle:1000,
    bed,wardrobeRect:storageRuns[0],sideClearance,footClearance:right-bed.x1,bedroomDepth:10699-bedroomBottom,
    bedroomArea:area(rooms.find(r=>r.number==='1.10')!.rectsMm),bathroomArea:area(rooms.find(r=>r.number==='1.11')!.rectsMm),
    bathLeft,bathRight:right,frontWindowStart:Math.round((bathLeft+right)/2-375),garageWindowStart:windowBayRight-1400,
    garageBay,garageShelves:[rect(10842,5104,bayRight,5604)],
    fixtures:{bath:rect(bathLeft+50,3554,bathLeft+800,5354),basin:rect(right-500,4554,right,5454),toilet:rect(right-1150,3504,right-750,4204)},
  };
}

/** C keeps the closet, bedroom entrance and child's corridor wall in one line. */
function encloseNestedBedroom(base:ReturnType<typeof createNestedConcept>) {
  const right=base.suiteRight, wall=base.suiteWallMm;
  // The garden child room's hall wall sets one plane for the closet's north wall,
  // the bedroom door and the bedroom's south wall.
  const hallWall=base.walls.find(w=>w.id==='B-GARDEN-KID-SOUTH-W')!.rectMm;
  const top=hallWall.y0, bedroomBottom=hallWall.y1;
  // The street child room keeps its face; its hall-side wall is a 140 mm partition
  // (instead of the source plan's 199 mm) and the central hall takes the difference.
  const streetKidTop=base.walls.find(w=>w.id==='B-STREET-KID-TOP')!.rectMm;
  const hallSouth=streetKidTop.y0+HALL_PARTITION_MM;
  // This alignment fixes the closet's depth; old slider values cannot restore a step.
  const dressing={...base.dressing!,y1:top};
  const settings={...base.settings,nestedClosetDepth:top-dressing.y0};
  const storageRuns=base.storageRuns.map(r=>({...r,y1:top}));
  const bedroomDepth=10699-bedroomBottom, sideClearance=Math.floor((bedroomDepth-settings.bedWidth)/2);
  const bed=rect(base.bed.x0,bedroomBottom+sideClearance,base.bed.x1,bedroomBottom+sideClearance+settings.bedWidth);
  const doorStart=right-1000, doorEnd=right-200;
  const rooms=base.rooms.map(room=>({...room,rectsMm:[...room.rectsMm]}));
  Object.assign(rooms.find(room=>room.number==='1.10')!,{
    rectsMm:[rect(11143,bedroomBottom,right,10699)],
  });
  rooms.find(room=>room.number==='1.14')!.rectsMm=[dressing];
  // Client, 12 Sep 2026: the bathroom wall carrying the hall door moves onto
  // the plane of the hall's south partition (6412–6552), so the hall's south
  // side is one line from the closet's east wall to the lobby. The bathroom
  // gains the former hall end between the closet wall and the bearing wall as
  // an L-shaped extension; the closet at the hall end shrinks to the hall's
  // width. The west part of the bathroom wall, towards the dressing room,
  // stays on 5604–5744 and the closet's east wall now runs down to it.
  const closetEast=base.walls.find(w=>w.id==='C-CLOSET-EAST')!.rectMm;
  const bathHallWall:[number,number]=[streetKidTop.y0,hallSouth];
  const bathroom=rooms.find(room=>room.number==='1.11')!;
  const bathTop=bathroom.rectsMm[0].y1;
  bathroom.rectsMm=[...bathroom.rectsMm,rect(closetEast.x1,bathTop,right,bathHallWall[0])];
  // Client sketch, 12 Sep 2026: bath across the street wall, WC on the east
  // wall and vanity on the garage partition. The default 2 m garage bay moves
  // that partition 500 mm east, transferring 1.05 m² out of the bathroom.
  // A 761 mm aisle remains between the 500 mm vanity and the 700 mm WC.
  const bath=rect(base.bathLeft,3504,right,4254);
  const fixtures={
    bath,
    toilet:rect(right-700,4804,right,5204),
    basin:rect(base.bathLeft,bathTop-900,base.bathLeft+500,bathTop),
  };
  const hall=rooms.find(room=>room.number==='1.02')!;
  hall.rectsMm=hall.rectsMm.map(r=>r.x0===right+wall&&r.y0===streetKidTop.y1?{...r,y0:hallSouth}:r);
  hall.rectsMm.push(rect(closetEast.x1,hallSouth,right,top),rect(right,hallSouth,right+wall,top));
  const walls=base.walls.filter(w=>!['B-SUITE-WALL-S','B-SUITE-WALL-N','C-BATH-NORTH-E'].includes(w.id))
    .map(w=>w.id==='C-CLOSET-EAST'?{...w,rectMm:{...w.rectMm,y0:bathTop,y1:bedroomBottom}}
      :['C-CLOSET-NORTH-W','C-CLOSET-NORTH-E'].includes(w.id)?{...w,rectMm:{...w.rectMm,y0:top,y1:bedroomBottom}}
      :w.id==='C-BATH-NORTH-W'?{...w,rectMm:{...w.rectMm,x1:closetEast.x0}}
      :w.id==='B-STREET-KID-TOP'?{...w,rectMm:{...w.rectMm,y1:hallSouth}}:w);
  const add=(id:string,r:RectMm)=>walls.push({id,role:'PARTITION',rectMm:r,changed:true});
  add('C-BATH-HALL-W',rect(closetEast.x1,bathHallWall[0],doorStart,bathHallWall[1]));
  add('C-BATH-HALL-E',rect(doorEnd,bathHallWall[0],right,bathHallWall[1]));
  add('C-BED-PRIVACY-W',rect(13483,top,doorStart,bedroomBottom));
  add('C-BED-PRIVACY-E',rect(doorEnd,top,right,bedroomBottom));
  // Client revision: two 100 mm masonry leaves + 100 mm wool, not load-bearing masonry.
  const suiteWallRole='PARTITION' as const;
  walls.push(
    {id:'C-OPEN-HALL-S',role:suiteWallRole,changed:true,rectMm:rect(right,3504,right+wall,hallSouth)},
    {id:'C-OPEN-HALL-N',role:suiteWallRole,changed:true,rectMm:rect(right,top,right+wall,10699)},
  );
  const doors=base.doors.filter(d=>d.id!=='C-HALL-BED').map(d=>d.id==='C-BED-BATH'
    ? {...d,id:'C-HALL-BATH',label:'Otvorený vstup z chodby → kúpeľňa · 800 mm',wallSpanMm:bathHallWall,startMm:doorStart,hinge:1 as const,fromRoomId:'ROOM-1-02'}
    : d.id==='C-BED-CLOSET'?{...d,wallSpanMm:[top,bedroomBottom] as const}
    : d.id==='DOOR-102-108'?{...d,wallSpanMm:[streetKidTop.y0,hallSouth] as const}:d);
  doors.push({id:'C-PRIVATE-BED',label:'Spálňa za novou priečkou · dvere 800 mm',axis:'X',wallSpanMm:[top,bedroomBottom],startMm:doorStart,widthMm:800,heightMm:2100,leafWidthMm:800,swing:1,hinge:1,motion:'HINGED',fromRoomId:'ROOM-1-02',toRoomId:'ROOM-1-10'});
  return {...base,settings,rooms,walls,doors,dressing,storageRuns,fixtures,wardrobeRect:storageRuns[0],
    storageLength:storageRuns.reduce((sum,r)=>sum+r.y1-r.y0,0),bed,sideClearance,bedroomDepth,
    bedroomArea:area(rooms.find(room=>room.number==='1.10')!.rectsMm),bathroomArea:area(bathroom.rectsMm),sharedHallArea:area(hall.rectsMm)};
}

/** C pairs deeper storage with a continuous, furnished entrance lobby. */
function balanceNestedChildRooms(base:ReturnType<typeof encloseNestedBedroom>) {
  // Both child rooms end on one 300 mm bearing line (20541–20842); the lobby
  // storage keeps its back at 20842. The office's 175 mm return and its door
  // move 30 mm south; the revised flush H200 leaves a 42.5 mm office nib.
  // Keep the bathroom face fixed to preserve the shower and EAST-02 window.
  const kidsEast=20541, storageBack=20842, hallLine=21543, wall=base.suiteWallMm, kidsWest=base.suiteRight+wall;
  const officeWest=23542-OFFICE_LOBBY_WALL_MM, officeReturnNorth=5400-OFFICE_ENTRY_SHIFT_MM, returnSouth=officeReturnNorth-OFFICE_LOBBY_WALL_MM;
  const officeBathroomFace=base.walls.find(w=>w.id==='B-STREET-KID-TOP')!.rectMm.y1;
  const officeNorth=officeBathroomFace-OFFICE_BATH_WALL_MM;
  const officeDoor=base.doors.find(d=>d.id==='DOOR-102-104')!;
  const officeDoorStart=officeDoor.startMm-OFFICE_ENTRY_SHIFT_MM, officeDoorEnd=officeDoorStart+officeDoor.widthMm;
  // The 140 mm hall-side partition continues along the lobby up to the office spine.
  const kidTop=base.walls.find(w=>w.id==='B-STREET-KID-TOP')!.rectMm, hallSouth=kidTop.y1, streetTop=kidTop.y0;
  // The garden room, its east bearing wall and the hall cabinet niche start on the
  // hall's north wall; a 140 mm stub closes the niche's south end.
  const gardenBottom=base.walls.find(w=>w.id==='B-GARDEN-KID-SOUTH-W')!.rectMm.y1, nicheSouth=gardenBottom+HALL_PARTITION_MM;
  const hallAxisY=(hallSouth+gardenBottom-HALL_PARTITION_MM)/2;
  const bathroomDoor=base.doors.find(d=>d.id==='DOOR-102-105')!;
  const bathroomDoorStart=hallAxisY-bathroomDoor.widthMm/2, bathroomDoorEnd=hallAxisY+bathroomDoor.widthMm/2;
  // Both child rooms share one length, so one centred 900 mm opening puts the
  // two doors exactly opposite each other across the hall.
  const kidDoorStart=Math.round((kidsWest+kidsEast)/2)-NESTED_CHILD_DOOR_MM/2, kidDoorEnd=kidDoorStart+NESTED_CHILD_DOOR_MM;
  const rooms=base.rooms.map(room=>({...room,rectsMm:[...room.rectsMm]}));
  const core=SERVICE_CORE_REVISION;
  const wc=rooms.find(room=>room.number==='1.06')!;
  wc.rectsMm=wc.rectsMm.map(r=>({...r,x1:r.x1+core.wcExpansionMm}));
  wc.standingPointMm={x:23733,y:9900};
  const technical=rooms.find(room=>room.number==='1.07')!;
  technical.rectsMm=[rect(core.technicalWestMm,core.technicalSouthMm,25830,10712),rect(25830,core.technicalSouthMm,core.technicalFacadeInsideMm,11411)];
  technical.standingPointMm={x:26500,y:10750};
  const bathroom=rooms.find(room=>room.number==='1.05')!;
  bathroom.rectsMm=[rect(22783,officeBathroomFace,core.bathroomEastMm,8772),rect(core.bathroomEastMm,officeBathroomFace,27541,core.bathroomNorthMm)];
  const bathExtension=rooms.find(room=>room.number==='1.11')!.rectsMm[1];
  const street=rooms.find(room=>room.number==='1.08')!;
  street.rectsMm=[rect(base.suiteRight+wall,3504,kidsEast,streetTop)];
  const garden=rooms.find(room=>room.number==='1.09')!;
  garden.rectsMm=[rect(base.suiteRight+wall,gardenBottom,kidsEast,10699)];
  // Move the office return 650 mm into the lobby, aligning it with the open door leaf.
  const office=rooms.find(room=>room.number==='1.04')!;
  office.rectsMm=[rect(23542,3504,27541,officeReturnNorth),...office.rectsMm.slice(1).map(r=>({...r,y0:officeReturnNorth,y1:officeNorth}))];
  const entry=rooms.find(room=>room.number==='1.01')!;
  entry.rectsMm=[rect(storageBack,3504,22639,streetTop),rect(22639,3504,officeWest,returnSouth)];
  const hall=rooms.find(room=>room.number==='1.02')!;
  // The former door approach is now inside the entrance lobby. Cabinet fronts
  // stay on the same corridor line; the extra 100 mm comes from both rooms.
  hall.rectsMm=hall.rectsMm.map(r=>r.x0===21543&&r.y0===5341
    ?rect(r.x0,hallSouth,r.x1,r.y1)
    :r.x0===20942&&r.y0===7902?rect(storageBack,nicheSouth,r.x1,r.y1):r);
  const removed=new Set(['IW-BED-108-EAST','IW-BED-108-TOP-E','IW-ROOM-109-EAST','IW-CLOSET-SOUTH','IW-ENTRY-TOP-W','IW-ENTRY-TOP-E','IW-ENTRY-EAST','IW-ENTRY-STUDY']);
  const walls=base.walls.filter(w=>!removed.has(w.id)).map(w=>w.id==='IW-WC-EAST'?{...w,changed:true,rectMm:rect(24082+core.wcExpansionMm,8912,core.technicalWestMm,10712)}
    :w.id==='IW-BATH-105-NORTH'?{...w,changed:true,rectMm:{...w.rectMm,x1:core.boilerBayWestMm}}
    :w.id==='IW-BATH-105-SOUTH-E'?{...w,changed:true,rectMm:{...w.rectMm,x0:core.bathroomEastMm,y0:core.bathroomNorthMm,y1:core.technicalSouthMm}}
    :w.id==='IW-STUDY-NORTH'?{...w,role:'PARTITION' as const,changed:true,rectMm:{...w.rectMm,y0:officeNorth,y1:officeBathroomFace}}
    :w.id==='IW-SPINE-EAST-1'?{...w,changed:true,rectMm:{...w.rectMm,y0:officeDoorEnd,y1:bathroomDoorStart}}
    :w.id==='IW-SPINE-EAST-2'?{...w,changed:true,rectMm:{...w.rectMm,y0:bathroomDoorEnd}}
    // The retained corner block follows the thinner office return up to the alcove.
    :w.id==='IW-ENTRY-TOP-E2'?{...w,changed:true,rectMm:{...w.rectMm,y0:returnSouth,y1:officeDoorStart}}
    // The hall-side walls of both child rooms end at the centred door jambs.
    :['B-STREET-KID-TOP','B-GARDEN-KID-SOUTH-W'].includes(w.id)?{...w,rectMm:{...w.rectMm,x1:kidDoorStart}}
    :w.id==='B-GARDEN-KID-SOUTH-E'?{...w,rectMm:{...w.rectMm,x0:kidDoorEnd}}
    :w.id==='IW-BATH-105-EAST'?{...w,changed:true,rectMm:rect(core.bathroomEastMm,core.technicalSouthMm,core.boilerBayWestMm,8772)}:w);
  walls.push(
    {id:'C-KID-ENTRY-WALL',role:'LOAD_BEARING',changed:true,rectMm:rect(kidsEast,3504,storageBack,streetTop)},
    {id:'C-KID-HALL-POCKET-WALL',role:'PARTITION',changed:true,rectMm:rect(kidDoorEnd,streetTop,21640,hallSouth)},
    {id:'C-ENTRY-HALL-JAMB',role:'PARTITION',changed:true,rectMm:rect(22540,streetTop,22639,hallSouth)},
    {id:'C-GARDEN-KID-EAST',role:'LOAD_BEARING',changed:true,rectMm:rect(kidsEast,gardenBottom,storageBack,10699)},
    {id:'C-GARDEN-CLOSET-SOUTH',role:'PARTITION',changed:true,rectMm:rect(storageBack,gardenBottom,hallLine,nicheSouth)},
    {id:'C-ENTRY-OFFICE-EAST',role:'LOAD_BEARING',changed:true,rectMm:rect(officeWest,3504,23542,returnSouth)},
    {id:'C-ENTRY-OFFICE-RETURN',role:'LOAD_BEARING',changed:true,rectMm:rect(22842,returnSouth,23542,officeReturnNorth)},
    // Close the change in thickness between the office jamb and corridor spine.
    {id:'C-OFFICE-NORTH-JAMB',role:'PARTITION',changed:true,rectMm:rect(22783,officeDoorEnd,22842,officeNorth)},
  );
  const structuralChanges=[...base.structuralChanges,...INTERIOR_WALLS.filter(w=>(removed.has(w.id)||w.id==='IW-STUDY-NORTH')&&w.role==='LOAD_BEARING')];
  const doors=base.doors.map(d=>d.id==='DOOR-101-102'
    ?{...d,label:'Zádverie → centrálna chodba · posuvné 900 mm',wallSpanMm:[streetTop,hallSouth] as const,startMm:21640,widthMm:900,leafWidthMm:900,motion:'POCKET_SLIDING' as const,pocketDirection:-1 as const,pocketTravelMm:950}
    :d.id==='DOOR-102-106'?{...d,label:'Dvere chodba → WC · otváravé 700/2100',motion:'HINGED' as const,hinge:1 as const,swing:1 as const,hingeOffsetMm:34,pocketDirection:undefined,pocketTravelMm:undefined,revisionSourceId:'C-WC-HINGED-2026-09-08'}
    :d.id==='DOOR-102-104'?{...d,label:'Zádverie → pracovňa · 800 mm',fromRoomId:'ROOM-1-01',startMm:officeDoorStart}
    :d.id==='DOOR-102-105'?{...d,startMm:bathroomDoorStart,frameInsetMm:(d.widthMm-d.leafWidthMm)/2}
    // Both child rooms keep their inward swing; handles move to the left
    // side of each opening in the plan, with hinges on the right jamb.
    :d.id==='DOOR-102-108'||d.id==='DOOR-102-109'?{...d,startMm:kidDoorStart,widthMm:NESTED_CHILD_DOOR_MM,hinge:1 as const,...(d.id==='DOOR-102-109'?{hingeOffsetMm:0}:{})}:d);
  // The 1.9 m lobby cabinet ends on the lobby's hall wall; the bench keeps the street corner.
  const entryCabinet=rect(storageBack,streetTop-1900,hallLine,streetTop);
  const entryBench=rect(storageBack,3554,storageBack+450,4404);
  const builtInCabinets:ConceptCabinet[]=[
    {id:'C-ENTRY-CABINET',label:'Súvislá skriňa v zádverí · posuvné čelá',roomNumber:'1.01',facing:'EAST',rectMm:entryCabinet},
    {id:'C-GARDEN-HALL-CABINET',label:'Vstavaná skriňa z chodby · dvor',roomNumber:'1.02',facing:'EAST',rectMm:rect(storageBack,nicheSouth,hallLine,10699)},
    // Between the bathroom's hall wall and the hall's north plane, stopping at
    // both door jambs so a full metre stays free between bedroom and bathroom.
    {id:'C-HALL-END-CABINET',label:'Vstavaná skriňa na konci chodby · posuvné dubové čelá',roomNumber:'1.02',facing:'EAST',rectMm:rect(13483,hallSouth,base.suiteRight-1000,base.dressing!.y1)},
  ];
  // Replace the doorway cabinet with a 600 mm towel ladder, projecting only
  // 100 mm from the closet wall and centred in the 808 mm extension.
  const bathroomRadiator=rect(bathExtension.x0,bathExtension.y0+104,bathExtension.x0+100,bathExtension.y1-104);
  return {...base,rooms,walls,doors,structuralChanges,builtInCabinets,entryBench,bathroomRadiator,
    kidStreetArea:area(street.rectsMm),kidGardenArea:area(garden.rectsMm),entryArea:area(entry.rectsMm),officeArea:area(office.rectsMm),
    entryClearArea:area(entry.rectsMm)-area([entryCabinet,entryBench]),
    sharedHallArea:area(hall.rectsMm),
    streetKidDesk:rect(kidsEast-1300,3650,kidsEast-50,4250),gardenKidBed:rect(kidsEast-900,8000,kidsEast,10000),
  };
}

/**
 * Client, 12 Sep 2026: the wall between the kitchen and the WC / technical
 * room carries the ring beam and the steel roof frames of the living-room
 * cathedral ceiling, and stands on the cross foundation strip of D1.1.001
 * (axis ≈ 10 950). It is therefore 300 mm load-bearing masonry, not a 140 mm
 * partition. The WC and the technical room keep their south face at 10 712 so
 * the WC door and the boiler service zone are untouched; the wall grows 160 mm
 * north into the kitchen bay (10 712 – 11 012) and the back kitchen run
 * follows it (`KITCHEN_RUN` in twin-interior).
 * Same day, second step: for the statics of the east facade the exterior door
 * EAST-03 shrinks to a 900 mm single leaf (technical-design.ts), and the wall
 * runs in one line from the corridor mouth (22 639) to the east facade
 * (27 541). The technical room's 1 680 × 699 mm protrusion north of 10 712,
 * which carried the kitchen door, goes to the kitchen bay; the door keeps its
 * 800 mm opening at 25 881–26 681 but sits in the bearing wall, swinging into
 * the kitchen with its hinge on the east jamb (the leaf would otherwise sweep
 * the accumulator tank or stand before the pellet cabinet). East of the door a
 * second 860 mm piece of the wall reaches the facade; over the 1 096 mm
 * corridor opening and the door the ring beam / lintel carries the load.
 * Client, 13 Sep 2026: move the door 150 mm east to 26 031–26 831 and
 * extend the back kitchen run by the same amount. On 14 Sep, add another
 * 50 mm: opening 26 081–26 881, total shift 200 mm, east wall 660 mm.
 */
export const KITCHEN_BEARING_WALL_ID='C-KITCHEN-BEARING-WALL';
export const KITCHEN_BEARING_WALL_EAST_ID='C-KITCHEN-BEARING-WALL-E';
const KITCHEN_TECH_DOOR_START_MM=26081, KITCHEN_TECH_DOOR_MM=800, WING_EAST_FACE_MM=27541;
export const KITCHEN_BEARING_WALL_MM:RectMm=rect(22639,10712,KITCHEN_TECH_DOOR_START_MM,10712+BEARING_WALL_MM);
export const KITCHEN_BEARING_WALL_EAST_MM:RectMm=rect(KITCHEN_TECH_DOOR_START_MM+KITCHEN_TECH_DOOR_MM,10712,WING_EAST_FACE_MM,10712+BEARING_WALL_MM);
function bearKitchenWall(base:ReturnType<typeof balanceNestedChildRooms>) {
  const bearing=KITCHEN_BEARING_WALL_MM, east=KITCHEN_BEARING_WALL_EAST_MM, core=SERVICE_CORE_REVISION;
  const rooms=base.rooms.map(room=>({...room,rectsMm:[...room.rectsMm]}));
  const living=rooms.find(room=>room.number==='1.03')!;
  // The kitchen bay starts on the wall's north face and now runs from the corridor spine to the east facade.
  living.rectsMm=living.rectsMm.map(r=>r.y0<bearing.y1&&r.y1>bearing.y1&&r.x0>=bearing.x0?rect(r.x0,bearing.y1,east.x1,r.y1):r);
  const technical=rooms.find(room=>room.number==='1.07')!;
  // The laundry return aligns with the WC wall: no step or degenerate floor strips.
  technical.rectsMm=[rect(core.technicalWestMm,core.technicalSouthMm,core.technicalFacadeInsideMm,bearing.y0)];
  technical.standingPointMm={x:26710,y:10050};
  const spine=base.walls.find(w=>w.id==='IW-SPINE-EAST-3')!.rectMm;
  const removed=new Set(['IW-KITCHEN-BACK','IW-TECH-WEST','IW-TECH-PIER','IW-TECH-NORTH']);
  // The corridor spine now starts on the bearing wall's north face.
  const walls=base.walls.filter(w=>!removed.has(w.id)).map(w=>w.id==='IW-SPINE-EAST-3'?{...w,rectMm:{...w.rectMm,y0:bearing.y1}}:w);
  walls.push(
    {id:KITCHEN_BEARING_WALL_ID,role:'LOAD_BEARING',changed:true,rectMm:bearing},
    {id:KITCHEN_BEARING_WALL_EAST_ID,role:'LOAD_BEARING',changed:true,rectMm:east},
    // The 46 mm between the WC door's north jamb and the bearing wall's south face.
    {id:'C-WC-DOOR-JAMB',role:'PARTITION',changed:true,rectMm:rect(spine.x0,spine.y0,spine.x1,bearing.y0)},
  );
  const doors=base.doors.map(d=>d.id==='DOOR-103-107'
    // Like the WC door: a rebated leaf closing in front of the lining, pivot 34 mm before the kitchen-side face.
    ?{...d,label:'Dvere obytný priestor → technická miestnosť · 700/2100 · v nosnej stene',wallSpanMm:[bearing.y0,bearing.y1] as const,startMm:bearing.x1,swing:1 as const,hinge:1 as const,hingeOffsetMm:34,revisionSourceId:'C-KITCHEN-DOOR-SHIFT-2026-09-14'}
    :d);
  return {...base,rooms,walls,doors,kitchenBearingWall:bearing,kitchenBearingWallEast:east};
}

/** Keep the suite face and the exterior loggia cheek; give the released strip to the garage. */
function narrowGaragePartition(base:ReturnType<typeof createNestedConcept>) {
  const oldSouth=base.walls.find(w=>w.id==='C-GARAGE-SPINE-S')!;
  const oldNorth=base.walls.find(w=>w.id==='C-GARAGE-SPINE-N')!;
  const suiteFace=oldNorth.rectMm.x1, garageFace=suiteFace-GARAGE_PARTITION_MM;
  const from=oldSouth.rectMm.y0, to=base.garageBackOpening.y0;
  const bayReturn=base.walls.find(w=>w.id==='C-GARAGE-BAY-RETURN')!;
  const walls=base.walls.filter(w=>w!==oldSouth&&w!==oldNorth).map(w=>w===bayReturn
    ?{...w,rectMm:{...w.rectMm,x0:garageFace}}:w);
  const add=(id:string,y0:number,y1:number)=>walls.push({...oldNorth,id,rectMm:rect(garageFace,y0,suiteFace,y1)});
  if(base.settings.garageConnected){
    add('C-GARAGE-PARTITION-S',from,oldSouth.rectMm.y1);
    add('C-GARAGE-PARTITION-N',oldNorth.rectMm.y0,to);
  }else add('C-GARAGE-PARTITION',from,to);
  // Retain this ID for the original grid B and foundation coordination route R6.
  if(to<oldNorth.rectMm.y1) walls.push({...oldNorth,rectMm:{...oldNorth.rectMm,y0:to}});
  const rooms=base.rooms.map(room=>room.number==='1.12'
    ?{...room,rectsMm:[...room.rectsMm,rect(oldNorth.rectMm.x0,bayReturn.rectMm.y0,garageFace,to)]}:room);
  const doors=base.doors.map(door=>door.id==='C-GARAGE-CLOSET'
    ?{...door,wallSpanMm:[garageFace,suiteFace] as const}:door);
  const garageShelves=base.garageShelves.map(shelf=>({...shelf,x0:garageFace}));
  return {...base,walls,rooms,doors,garageShelves};
}

/** D separates sleeping from the shared routes, within C's existing suite. */
export function createConcept(input: ConceptSettings, original = false) {
  const settings=normalizeConcept(input);
  if(!original&&settings.layout==='nested') settings.expansion=Math.min(settings.expansion,NESTED_MAX_EXPANSION);
  // Only the active model (C) builds the suite wall as a 300 mm acoustic assembly, moves it
  // 100 mm towards the child rooms and centres the hall between the facades.
  const active=!original&&settings.layout==='nested';
  const base=createNestedConcept(settings.layout==='private'?{...settings,layout:'nested'}:settings,original,active?ACOUSTIC_ASSEMBLY.totalMm:SUITE_PARTITION_MM,active?NESTED_CHILD_ROOMS_WEST_MM:CHILD_ROOMS_WEST_MM,active?NESTED_HALL_LINES:SOURCE_HALL_LINES);
  const entryArea=area(base.rooms.find(r=>r.number==='1.01')!.rectsMm);
  const entryDefaults={bathroomRadiator:null as RectMm|null,builtInCabinets:[] as ConceptCabinet[],entryBench:null as RectMm|null,kitchenBearingWall:null as RectMm|null,kitchenBearingWallEast:null as RectMm|null,entryArea,entryClearArea:entryArea,officeArea:area(base.rooms.find(r=>r.number==='1.04')!.rectsMm),streetKidDesk:rect(19900,3650,21150,4250),gardenKidBed:rect(19400,8000,20300,10000)};
  if(original||settings.layout!=='private') return {...entryDefaults,...(active?bearKitchenWall(balanceNestedChildRooms(encloseNestedBedroom(narrowGaragePartition(base)))):base),isPrivate:false};
  const right=base.suiteRight, top=base.dressing!.y1, bedroomBottom=top+140;
  const dressing=rect(11143,5744,right,top);
  const rooms=base.rooms.map(room=>({...room,rectsMm:[...room.rectsMm]}));
  Object.assign(rooms.find(r=>r.number==='1.10')!,{name:'Súkromná spálňa',rectsMm:[rect(11143,bedroomBottom,right,10699)]});
  Object.assign(rooms.find(r=>r.number==='1.14')!,{name:'Šatníkový vstup',rectsMm:[dressing]});
  const walls=base.walls.filter(w=>!['C-CLOSET-EAST','C-CLOSET-NORTH-W','C-CLOSET-NORTH-E','B-SUITE-WALL-S','B-SUITE-WALL-N'].includes(w.id));
  const add=(id:string,r:RectMm)=>walls.push({id,role:'PARTITION',rectMm:r,changed:true});
  add('D-BED-PRIVACY-W',rect(11143,top,right-1000,bedroomBottom));
  add('D-BED-PRIVACY-E',rect(right-200,top,right,bedroomBottom));
  add('D-SUITE-WALL-S',rect(right,3504,right+base.suiteWallMm,6600));
  add('D-SUITE-WALL-N',rect(right,7400,right+base.suiteWallMm,10699));
  const doors=base.doors.filter(d=>!['C-HALL-BED','C-BED-BATH','C-BED-CLOSET'].includes(d.id));
  doors.push({...base.doors.find(d=>d.id==='C-HALL-BED')!,id:'D-HALL-DRESSING',label:'Dom → šatníkový vstup · 800 mm',startMm:6600,toRoomId:'ROOM-DRESSING'});
  doors.push({...base.doors.find(d=>d.id==='C-BED-BATH')!,id:'D-DRESSING-BATH',label:'Šatníkový vstup → kúpeľňa · 800 mm',fromRoomId:'ROOM-DRESSING'});
  doors.push({id:'D-PRIVATE-BED',label:'Súkromná spálňa · zatvárateľné dvere 800 mm',axis:'X',wallSpanMm:[top,bedroomBottom],startMm:right-1000,widthMm:800,heightMm:2100,leafWidthMm:800,swing:1,hinge:-1,motion:'HINGED',fromRoomId:'ROOM-DRESSING',toRoomId:'ROOM-1-10'});
  // A single straight bank has fully accessible frontage; no double-counted L corner.
  const storageRuns=[rect(11143,top-600,right-1200,top)];
  return {...base,...entryDefaults,settings,isPrivate:true,rooms,walls,doors,dressing,storageRuns,wardrobeRect:storageRuns[0],
    storageLength:right-1200-11143,dressingAisle:settings.nestedClosetDepth-600,
    bedroomArea:area(rooms.find(r=>r.number==='1.10')!.rectsMm)};
}
