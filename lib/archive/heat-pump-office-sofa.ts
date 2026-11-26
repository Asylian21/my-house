import { rect } from '../floor-plan-concept';
import { OFFICE_FITOUT } from '../twin-interior';
import { COMPACT_SERVICE_WALL_STUDY as compact } from './heat-pump-service-wall-study';
import { RECTANGULAR_BATH_STUDY as rectangular } from './heat-pump-rectangular-bath-study';

// NYHAMN has a continuous mattress and folds along its 2000 mm length. Reserve the
// full difference in depth behind the upright couch for lowering the backrest.
const foldedMm = rect(24870, 5710, 26870, 6680);
const openMm = { ...foldedMm, y1: foldedMm.y0 + 1400 };
const boardOffset = compact.meshOffsetsY.get(`${OFFICE_FITOUT.id}-WHITEBOARD`)!;
const boardFront = OFFICE_FITOUT.whiteboard.footprintMm.y0 + boardOffset;

export const OFFICE_SOFA = {
  name: 'IKEA NYHAMN',
  sourceUrl: 'https://www.ikea.com/cz/cs/p/nyhamn-3mistna-rozkladaci-pohovka-s-penovou-matraci-knisa-seda-bezova-s39306368/',
  foldedMm, openMm,
  chairGapMm: openMm.y0 - OFFICE_FITOUT.chair.footprintMm.y1,
  eastWallGapMm: compact.officeExtension.x1 - openMm.x1,
  dayBoardGapMm: boardFront - foldedMm.y1,
};

const cornerWall = rectangular.officePartitions[0];
const eastWallGapMm = 50;
const northWallGapMm = 15;
const right = cornerWall.x1 - eastWallGapMm;
const back = cornerWall.y0 - northWallGapMm;
const frameMm = rect(right - 2045, back - 1250, right, back);
const mattressMm = rect(frameMm.x0 + 22.5, frameMm.y0 + 25, frameMm.x1 - 22.5, frameMm.y1 - 25);
// The two wheeled units occupy the exposed long side, with the small table by the head.
// The catalogue gives each unit's complete width and depth. The foot offset and the
// gap between their fronts are estimated from the mirrored assembly drawing (p. 7).
const drawerStart = frameMm.x0 + 430;
const drawerOpenMm = rect(drawerStart, frameMm.y0 - 815, drawerStart + 1165, frameMm.y0);
const tableStart = drawerOpenMm.x1 + 20;
const tableOpenMm = rect(tableStart, frameMm.y0 - 425, tableStart + 405, frameMm.y0);
const { cabinet, chair } = OFFICE_FITOUT;

export const OFFICE_STORAGE_BED = {
  name: 'ASKO Junior', article: '4592752.4',
  sourceUrl: 'https://www.asko-nabytek.cz/4592752.4-ulozna-postel-se-zastenou-junior-120x200-cm-vintage-optika-dreva-tmavy-beton',
  assemblyUrl: 'https://www.asko-nabytek.cz/storage/asko_nabytek_cz/downloads/25/16425/16425-ulozna-postel-se-zastenou.pdf',
  frameMm, mattressMm, drawerOpenMm, tableOpenMm, heightMm: 855, eastWallGapMm, northWallGapMm,
  chairGapMm: Math.round(Math.hypot(frameMm.x0 - chair.footprintMm.x1, frameMm.y0 - chair.footprintMm.y1)),
  cabinetGapMm: frameMm.y0 - cabinet.footprintMm.y1,
  drawerCabinetGapMm: drawerOpenMm.y0 - cabinet.footprintMm.y1,
  tableCabinetGapMm: tableOpenMm.y0 - cabinet.footprintMm.y1,
};
