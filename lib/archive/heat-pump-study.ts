import { area, OFFICE_BATH_WALL_MM, rect } from '../floor-plan-concept';
import { planItemsFor, PLAN_ROOMS, unionBounds, type PlanItem, type PlanMesh } from '../plan-documentation';
import { PREVIOUS_SERVICE_CORE, SERVICE_CORE_REVISION } from '../technical-design';
import { ACTIVE_DESIGN } from '../twin-design-selection';
import { BATHROOM_FITOUT, OFFICE_FITOUT, WC_FITOUT, type RectMm } from '../twin-interior';
import { HOUSE } from '../twin-active-house';
import { technicalRoomStudy } from './technical-room-study';

// These historical alternatives were dimensioned against the pre-R5 partitions.
const previous = technicalRoomStudy('today');
const formerFloors: Record<string, typeof previous.bathroom> = {
  '1.05': previous.bathroom, '1.06': [previous.toilet], '1.07': [previous.technical],
};
const originalRooms = PLAN_ROOMS.map(room=>{
  const rectsMm=formerFloors[room.number];
  return rectsMm ? {...room,rectsMm,bounds:unionBounds(rectsMm),area:area(rectsMm)} : room;
});

export const FORMER_BASIN_OFFSET = new Map([[`${WC_FITOUT.id}-COMPACT-BASIN`, previous.toilet.x1-WC_FITOUT.basin.footprintMm.x1]]);

// The archive transforms the exported meshes. Read both jambs from that same
// export so the door, tiling and lintel stay together across design revisions.
const door = PREVIOUS_SERVICE_CORE.exteriorDoor;
const sourceItems = planItemsFor(ACTIVE_DESIGN.livingLayout, ACTIVE_DESIGN.heatingLayout);
const sourceDoor = sourceItems.find(item=>item.id===`Bočná výplň otvoru ${door.id}`)!;
const doorOffset = door.startYmm - sourceDoor.rect.y0;
export const FORMER_DOOR_JAMBS = new Map([
  [sourceDoor.rect.y0, door.startYmm],
  [sourceDoor.rect.y1, door.startYmm + door.widthMm],
]);

export function resizeStrip(mesh: PlanMesh, start: number, end: number) {
  // Redraw the strip in plan coordinates so the insulation hatching continues
  // at the same spacing and angle across adjacent pieces.
  const { x0, x1 } = mesh.rect;
  return { rect: { ...mesh.rect, y0: start, y1: end }, path: `M${x0} ${-start}H${x1}V${-end}H${x0}Z` };
}

// Map only the affected meshes back to the dimensions used to draw the pump studies.
// The basin is placed independently because several layouts move its wall again.
export const FORMER_CORE_MESHES = new Map<string,{rect:RectMm;transform?:string;path?:string}>();
for (const item of sourceItems) for (const mesh of item.meshes) {
  const {name,rect:r}=mesh;
  if (item === sourceDoor) {
    FORMER_CORE_MESHES.set(mesh.id, { rect: { ...r, y0: r.y0 + doorOffset, y1: r.y1 + doorOffset },
      transform: `translate(0 ${-doorOffset})` });
    continue;
  }
  const {shiftMm:delta,technicalWestMm,bathroomEastMm,technicalSouthMm,bathroomNorthMm,southShiftMm}=SERVICE_CORE_REVISION;
  const formerY=(y:number)=>[technicalSouthMm,bathroomNorthMm].some(face=>Math.abs(y-face)<=10)?y-southShiftMm:y;
  if (item.id.startsWith('Východná fasáda · úsek ') || item.id === '1.07-Obklad stien' && r.x0===27500) {
    const start = FORMER_DOOR_JAMBS.get(r.y0) ?? formerY(r.y0), end = FORMER_DOOR_JAMBS.get(r.y1) ?? formerY(r.y1);
    if (start !== r.y0 || end !== r.y1) FORMER_CORE_MESHES.set(mesh.id, resizeStrip(mesh, start, end));
    continue;
  }
  if (name.startsWith('TECHNICAL-SHELVING-') && r.y0 === item.rect.y0) {
    const start = door.startYmm + door.widthMm + 42;
    const end = r.y1 === item.rect.y1 ? r.y1 : start + (r.y1 - r.y0);
    FORMER_CORE_MESHES.set(mesh.id, resizeStrip(mesh, start, end));
    continue;
  }
  let left=0,right=0,bottom=0,top=0;
  if (/^Vnútorná stena IW-(WC-EAST|BATH-105-(EAST|NORTH|SOUTH-E))|^1\.0[567].* · (keramický obklad|podlaha|SDK podhľad)/.test(name)) {
    const moved=(x:number)=>[technicalWestMm, bathroomEastMm].some(face=>Math.abs(x-face)<=10);
    left=moved(r.x0)?delta:0;
    right=moved(r.x1)?delta:0;
    bottom=formerY(r.y0)-r.y0;
    top=formerY(r.y1)-r.y1;
  } else if (name.startsWith('TECHNICAL-PLUS')) {
    left=right=delta;
    if (!name.includes('BUFFER-TANK')) bottom=top=-southShiftMm;
  } else if (name.startsWith('TECHNICAL-STORAGE-')) {
    bottom=top=-southShiftMm;
  } else if (name.startsWith(BATHROOM_FITOUT.id+' · WALK-IN-1250')) {
    const shower=BATHROOM_FITOUT.shower, source=previous.bathFitout.shower;
    const glassDelta=source.glassPanelMm.y1-shower.glassPanelMm.y1;
    if (/žľabu?/.test(name)) bottom=top=source.linearDrainMm.y0-shower.linearDrainMm.y0;
    else if (name.endsWith('čierny profil 2')) bottom=top=glassDelta;
    else if (r.y1===shower.glassPanelMm.y1) top=glassDelta;
    else if (r.y1>=shower.footprintMm.y1-40) top=-southShiftMm;
  } else if (name.startsWith(BATHROOM_FITOUT.id+' · LAUNDRY-TOWER')) {
    left=right=delta;
  } else if (name.startsWith(BATHROOM_FITOUT.id+' · BUILT-IN-')) {
    if (r.x0>previous.vanity.x1-delta-4) left=right=delta;
    else if (/umývadlo\b|misa|výpusť|batéri/.test(name)) left=right=delta/2;
    else right=delta;
  }
  if (!left && !right && !bottom && !top) continue;
  const rect={x0:r.x0+left,x1:r.x1+right,y0:r.y0+bottom,y1:r.y1+top};
  const sx=left===right?1:(rect.x1-rect.x0)/(r.x1-r.x0);
  const sy=bottom===top?1:(rect.y1-rect.y0)/(r.y1-r.y0);
  FORMER_CORE_MESHES.set(mesh.id,{rect,transform:`matrix(${sx} 0 0 ${sy} ${rect.x0-sx*r.x0} ${sy*r.y0-rect.y0})`});
}

const office = originalRooms.find(room => room.number === '1.04')!;
const bathroom = originalRooms.find(room => room.number === '1.05')!;
const technical = originalRooms.find(room => room.number === '1.07')!;
const [bathWest] = bathroom.rectsMm;
const [technicalBase] = technical.rectsMm;
const facadeInside = technicalBase.x1;
const bathReturnX = bathWest.x1;
const bathReturnY = technicalBase.y0;
const acousticDepth = OFFICE_BATH_WALL_MM;
const wcWallDepth = 140;

export const STUDY_OFFICE_NOOK = rect(
  bathReturnX + acousticDepth, office.bounds.y1, facadeInside, bathReturnY - acousticDepth,
);
const nook = STUDY_OFFICE_NOOK;
export const STUDY_BATH_PASSAGE_MM = bathWest.y1 - bathReturnY;

export const STUDY_OFFICE_PARTITIONS = [
  rect(bathWest.x0, nook.y0, nook.x0, bathWest.y0),
  rect(bathReturnX, bathWest.y0, nook.x0, bathReturnY),
  rect(nook.x0, nook.y1, facadeInside, bathReturnY),
];
export const STUDY_TECH_PARTITION = rect(technicalBase.x0, bathWest.y1, facadeInside, bathWest.y1 + wcWallDepth);
const technicalFloor = rect(technicalBase.x0, STUDY_TECH_PARTITION.y1, facadeInside, technicalBase.y1);

const eastFacade = HOUSE.facades.east;
export const STUDY_FACADE_INFILL = rect(facadeInside, door.startYmm, eastFacade.faceXmm, door.startYmm + door.widthMm);
export const STUDY_INSULATION_FACE_MM = 27840;

const shower = previous.bathFitout.shower.footprintMm;
export const STUDY_SHOWER_SHIFT_MM = 1200;
export const STUDY_SHOWER = rect(shower.x0, shower.y0 + STUDY_SHOWER_SHIFT_MM, facadeInside, shower.y1 + STUDY_SHOWER_SHIFT_MM);
export const STUDY_MESH_OFFSETS_Y_MM = new Map([
  [`${BATHROOM_FITOUT.id}-WALK-IN-1250`, STUDY_SHOWER_SHIFT_MM],
  ['Bočná výplň otvoru EAST-02', STUDY_SHOWER_SHIFT_MM],
  [`${OFFICE_FITOUT.id}-WHITEBOARD`, nook.y1 - nook.y0],
]);

export const STUDY_LAUNDRY = rect(bathReturnX - 680, bathWest.y0, bathReturnX, bathWest.y0 + 700);
export const STUDY_BATH_ENTRY_CLEARANCE_MM = STUDY_LAUNDRY.x0 - bathWest.x0;
export const STUDY_BASIN = rect(bathWest.x0 + 30, bathWest.y1 - 450, bathWest.x0 + 1030, bathWest.y1);
const towelRailEnd = STUDY_LAUNDRY.x0 - 40;
export const STUDY_TOWEL_RAIL = rect(towelRailEnd - 600, bathWest.y0, towelRailEnd, bathWest.y0 + 90);

export const STUDY_EQUIPMENT = [
  { label: 'TČ / TÚV', name: 'Rezerva pre vnútornú jednotku a zásobník TÚV', rectMm: rect(24861, 8980, 25561, 9760) },
  { label: 'Rozvody', name: 'Rezerva pre hydrauliku a rozdeľovač podlahovky', rectMm: rect(24861, 9910, 25531, 10620) },
  { label: 'VZT', name: 'Rezerva pre rekuperáciu', rectMm: rect(facadeInside - 450, 9250, facadeInside, 9900) },
];

const proposals = {
  [office.id]: {
    rectsMm: [...office.rectsMm, nook],
    standingPointMm: { x: 25175, y: 5580 },
  },
  [bathroom.id]: {
    rectsMm: [bathWest, rect(bathReturnX, bathReturnY, facadeInside, bathWest.y1)],
    standingPointMm: { x: 23765, y: 7650 },
  },
  [technical.id]: {
    rectsMm: [technicalFloor],
    standingPointMm: { x: 26320, y: 9890 },
  },
};
const roomNames = { [office.id]: 'Pracovňa', [bathroom.id]: 'Kúpeľňa', [technical.id]: 'Technická' };
export const STUDY_BASE_ROOMS = originalRooms.map(room => room.id in roomNames ? { ...room, name: roomNames[room.id] } : room);
export const STUDY_ROOMS = STUDY_BASE_ROOMS.map(room => {
  const proposal = proposals[room.id];
  return proposal ? { ...room, ...proposal, area: area(proposal.rectsMm), bounds: unionBounds(proposal.rectsMm) } : room;
});
export const STUDY_ROOM_AREAS = [office, bathroom, technical].map(room => ({
  id: room.id,
  name: roomNames[room.id],
  original: room.area,
  proposed: area(proposals[room.id].rectsMm),
}));
export const STUDY_NOOK_AREA = area([nook]);

const hiddenItems = new Set([
  'AK-03',
  'Vnútorná stena IW-BATH-105-EAST',
  'Vnútorná stena IW-BATH-105-SOUTH-E',
  'Bočná výplň otvoru EAST-03',
  '1.05-Obklad stien',
  '1.07-Obklad stien',
]);

export function hideHeatPumpStudyMesh(item: PlanItem, mesh: PlanMesh) {
  const [group, element] = mesh.name.split(' · ');
  return hiddenItems.has(item.id)
    || Boolean(item.heatingLayout)
    || (group === '1.04' && element.startsWith('soklová lišta sever'))
    || (group === BATHROOM_FITOUT.id && element !== 'WALK-IN-1250');
}
