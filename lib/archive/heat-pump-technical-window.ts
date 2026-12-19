import { PLAN_ITEMS, type PlanItem } from '../plan-documentation';
import { PREVIOUS_SERVICE_CORE, SERVICE_CORE_REVISION } from '../technical-design';
import { HOUSE } from '../twin-active-house';
import { STUDY_FACADE_INFILL, STUDY_INSULATION_FACE_MM } from './heat-pump-study';

const formerDoor = PREVIOUS_SERVICE_CORE.exteriorDoor;
const sourceWindow = HOUSE.facades.east.openings.find(opening => opening.id === 'EAST-02')!;
const start = formerDoor.startYmm + (formerDoor.widthMm - sourceWindow.widthMm) / 2;
export const CROSS_TECH_WINDOW = { ...sourceWindow, id: formerDoor.id, startYmm: start };
const end = start + CROSS_TECH_WINDOW.widthMm;

// Identify the source lintel before moving the façade back to its study position.
const currentDoor = SERVICE_CORE_REVISION.exteriorDoor;
const formerLintel = PLAN_ITEMS.find(item => item.id.startsWith('Východná fasáda · úsek ')
  && item.rect.y0 === currentDoor.startYmm && item.rect.y1 === currentDoor.startYmm + currentDoor.widthMm
  && item.z0 === currentDoor.heightMm)!;
export function hidesFormerDoorLintel(item: PlanItem) {
  return item.id === formerLintel.id;
}

const top = formerLintel.z1;
const infill = STUDY_FACADE_INFILL;
const layers = [
  { layer: 'masonry', x0: infill.x0, x1: STUDY_INSULATION_FACE_MM },
  { layer: 'insulation', x0: STUDY_INSULATION_FACE_MM, x1: infill.x1 },
] as const;
// The old 2,250 mm door head would cut across the upper 250 mm of glass.
// Its whole bay is described afresh, including the 2,500 mm opening head.
export const TECH_WINDOW_WALL = [
  { part: 'south-jamb', y0: infill.y0, y1: start, z0: 0, z1: top },
  { part: 'north-jamb', y0: end, y1: infill.y1, z0: 0, z1: top },
  { part: 'parapet', y0: start, y1: end, z0: 0, z1: CROSS_TECH_WINDOW.sillMm },
  { part: 'lintel', y0: start, y1: end, z0: CROSS_TECH_WINDOW.sillMm + CROSS_TECH_WINDOW.heightMm, z1: top },
].flatMap(({ part, y0, y1, z0, z1 }) => layers.map(({ layer, x0, x1 }) => ({
  part, layer, rect: { x0, x1, y0, y1 }, z0, z1,
})));

const source = PLAN_ITEMS.find(item => item.id === 'Bočná výplň otvoru EAST-02')!;
export const TECH_WINDOW_JOINERY = {
  offsetYmm: start - sourceWindow.startYmm,
  meshes: source.meshes.filter(mesh => !mesh.name.includes('záclona')).sort((a, b) => a.z0 - b.z0 || a.z1 - b.z1),
};
