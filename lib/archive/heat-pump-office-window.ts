import { PLAN_ITEMS, type PlanMesh } from '../plan-documentation';
import { HOUSE } from '../twin-active-house';
import type { RectMm } from '../twin-interior';
import { RECTANGULAR_BATH_STUDY } from './heat-pump-rectangular-bath-study';

const east = HOUSE.facades.east.openings;
const original = east.find(opening => opening.id === 'EAST-01')!;
const shower = east.find(opening => opening.id === 'EAST-02')!;
const shiftMm = 500;
export const OFFICE_WINDOW = { ...original, startYmm: original.startYmm + shiftMm, shiftMm, handleSide: 'south' as const };

export const CROSS_SHOWER_DEPTH_MM = 1100;
const crossShowerStart = RECTANGULAR_BATH_STUDY.bathroom.y0 + (CROSS_SHOWER_DEPTH_MM - shower.widthMm) / 2;
export const CROSS_SHOWER_WINDOW = { ...shower, startYmm: crossShowerStart, shiftMm: crossShowerStart - shower.startYmm };

const officeEnd = original.startYmm + original.widthMm;
const officeInsideNorth = RECTANGULAR_BATH_STUDY.officePartitions[0].y0;
const showerShift = RECTANGULAR_BATH_STUDY.meshOffsetsY.get('Bočná výplň otvoru EAST-02')!;

function resizeStrip(mesh: PlanMesh, start: number, end: number) {
  // Redraw the strip in plan coordinates so the insulation hatching continues
  // at the same spacing and angle across adjacent pieces.
  const { x0, x1 } = mesh.rect;
  return { rect: { ...mesh.rect, y0: start, y1: end }, path: `M${x0} ${-start}H${x1}V${-end}H${x0}Z` };
}

interface MeshPlacement { rect: RectMm; transform?: string; path?: string }
function windowPlacements(showerStartYmm: number): ReadonlyMap<string, MeshPlacement> {
  // Both adjacent façade segments share each jamb. Moving these four boundaries
  // resizes the piers, parapets and lintels while retaining their elevations.
  const facadeBoundaries = new Map([
    [original.startYmm, OFFICE_WINDOW.startYmm], [officeEnd, officeEnd + shiftMm],
    [shower.startYmm, showerStartYmm], [shower.startYmm + shower.widthMm, showerStartYmm + shower.widthMm],
  ]);
  const placements = new Map<string, MeshPlacement>();
  for (const item of PLAN_ITEMS) {
    for (const mesh of item.meshes) {
      const { y0, y1 } = mesh.rect;
      if (item.id === 'Bočná výplň otvoru EAST-01') {
        // The single sash is symmetrical; the handle/rose change jamb so the
        // operating point is by the accessible southern edge of the bed.
        const handle = / · (kľučka|rozeta kľučky)$/.test(mesh.name);
        const mirror = original.startYmm + officeEnd + shiftMm;
        placements.set(mesh.id, handle
          ? { rect: { ...mesh.rect, y0: mirror - y1, y1: mirror - y0 }, transform: `matrix(1 0 0 -1 0 ${-mirror})` }
          : { rect: { ...mesh.rect, y0: y0 + shiftMm, y1: y1 + shiftMm }, transform: `translate(0 ${-shiftMm})` });
      } else if (item.id.startsWith('Východná fasáda · úsek ') && (facadeBoundaries.has(y0) || facadeBoundaries.has(y1))) {
        placements.set(mesh.id, resizeStrip(mesh, facadeBoundaries.get(y0) ?? y0, facadeBoundaries.get(y1) ?? y1));
      } else if (item.id === '1.04-Soklové lišty' && mesh.name.includes('soklová lišta východ')) {
        if (y1 === original.startYmm) placements.set(mesh.id, resizeStrip(mesh, y0, OFFICE_WINDOW.startYmm));
        if (y0 === officeEnd) placements.set(mesh.id, resizeStrip(mesh, officeEnd + shiftMm, officeInsideNorth));
      }
    }
  }
  return placements;
}

export const OFFICE_WINDOW_MESH_OVERRIDES = windowPlacements(shower.startYmm + showerShift);
export const CROSS_SHOWER_WINDOW_MESH_OVERRIDES = windowPlacements(CROSS_SHOWER_WINDOW.startYmm);
