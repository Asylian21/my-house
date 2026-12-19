import { STUDY_FACADE_INFILL, STUDY_OFFICE_NOOK, STUDY_OFFICE_PARTITIONS, STUDY_ROOMS, STUDY_SHOWER_SHIFT_MM, STUDY_TECH_PARTITION } from '@/lib/archive/heat-pump-study';
import { WC_STUDY_LAUNDRY_RECESS, WC_STUDY_PARTITIONS, WC_STUDY_ROOMS } from '@/lib/archive/heat-pump-wc-study';
import { STRAIGHT_STUDY } from '@/lib/archive/heat-pump-straight-study';
import { GALLERY_STUDY } from '@/lib/archive/heat-pump-gallery-study';
import { COURTYARD_STUDY } from '@/lib/archive/heat-pump-courtyard-study';
import { COMPACT_SERVICE_WALL_STUDY, SERVICE_WALL_STUDY } from '@/lib/archive/heat-pump-service-wall-study';
import { NICHE_SERVICE_WALL_STUDY } from '@/lib/archive/heat-pump-niche-study';
import { RECTANGULAR_BATH_STUDY } from '@/lib/archive/heat-pump-rectangular-bath-study';
import { RECESSED_TANK_STUDY } from '@/lib/archive/heat-pump-recessed-tank-study';
import { CROSSWISE_SHOWER_STUDY } from '@/lib/archive/heat-pump-crosswise-shower-study';
import { CROSS_SHOWER_WINDOW, OFFICE_WINDOW } from '@/lib/archive/heat-pump-office-window';
import { CROSS_TECH_WINDOW } from '@/lib/archive/heat-pump-technical-window';
import { numberSk, unionBounds } from '@/lib/plan-documentation';
import { ARCHIVED_EAST_OPENINGS, HOUSE } from '@/lib/twin-active-house';
import { INTERIOR_DOORS, type RectMm } from '@/lib/twin-interior';

export type DimensionMode = 'walls' | 'openings' | 'off';

interface Chain {
  name: string;
  axis: 'x' | 'y';
  at: number;
  points: number[];
  from?: number;
  fromPoints?: number[];
  opening?: boolean;
  shortLabelsAbove?: boolean;
  labelAt?: number;
}

const [officeMain, officeEntry] = STUDY_ROOMS.find(room => room.number === '1.04')!.rectsMm;
const [bathWest, bathEast] = STUDY_ROOMS.find(room => room.number === '1.05')!.rectsMm;
const [technical] = STUDY_ROOMS.find(room => room.number === '1.07')!.rectsMm;
const nook = STUDY_OFFICE_NOOK;
const eastInside = STUDY_FACADE_INFILL.x0;
const eastOutside = STUDY_FACADE_INFILL.x1;
const streetInside = HOUSE.facades.front.faceYmm + (eastOutside - eastInside);
const fmt = (value: number) => numberSk(value, 1);

const standardBathWidth: Chain = {
  name: 'Kúpeľňa · celá stena pod WC a technickou', axis: 'x', at: bathWest.y1 + 220, from: bathWest.y1, points: [bathWest.x0, eastInside],
};
const standardTechnicalWidth: Chain = {
  name: 'Technická · šírka novej priečky', axis: 'x', at: technical.y1 - 220, points: [technical.x0, technical.x1],
};
function officeOuterWalls(leftTop: number, rightTop: number): Chain[] {
  return [
    { name: 'Pracovňa · uličná stena', axis: 'x', at: 2740, from: streetInside, points: [officeMain.x0, eastInside] },
    { name: 'Pracovňa · ľavá stena pri stole', axis: 'y', at: 21680, from: officeMain.x0, points: [streetInside, officeMain.y1] },
    { name: 'Pracovňa · stena pri dverách', axis: 'y', at: 21680, from: officeEntry.x0, points: [officeEntry.y0, leftTop] },
    { name: 'Pracovňa · odskok pri vstupe', axis: 'x', at: officeEntry.y0 - 290, from: officeEntry.y0, points: [officeEntry.x0, officeMain.x0] },
    { name: 'Pracovňa · pravá fasáda', axis: 'y', at: 28490, from: eastInside, points: [streetInside, rightTop] },
  ];
}
function officeWallChains(nook: RectMm): Chain[] {
  return [
    ...officeOuterWalls(nook.y0, nook.y1),
    { name: 'Pracovňa · priečka pred zalomením', axis: 'x', at: nook.y0 - 215, from: nook.y0, points: [officeEntry.x0, nook.x0] },
    { name: 'Pracovňa · kolmé zalomenie', axis: 'y', at: nook.x0 + 210, from: nook.x0, points: [nook.y0, nook.y1] },
    { name: 'Pracovňa · zadná stena výklenku', axis: 'x', at: nook.y1 - 215, from: nook.y1, points: [nook.x0, eastInside] },
    { name: 'Pracovňa · šírka pri vstupe', axis: 'x', at: 5885, points: [officeEntry.x0, eastInside] },
  ];
}

const infillChain: Chain = {
  name: 'Technická · zamurovaný bočný otvor', axis: 'y', at: 29000, from: eastOutside, points: [STUDY_FACADE_INFILL.y0, STUDY_FACADE_INFILL.y1],
};
const sharedWallChains: Chain[] = [
  ...officeWallChains(nook),
  { name: 'Kúpeľňa · priečka pred zalomením', axis: 'x', at: bathWest.y0 + 858, from: bathWest.y0, points: [bathWest.x0, bathWest.x1] },
  { name: 'Kúpeľňa · kolmé zalomenie', axis: 'y', at: bathWest.x1 - 782, from: bathWest.x1, points: [bathWest.y0, bathEast.y0] },
  { name: 'Kúpeľňa · priečka pod sprchou', axis: 'x', at: bathEast.y0 + 135, from: bathEast.y0, points: [bathEast.x0, eastInside] },
  infillChain,
];

function depthChains(west: RectMm, east: RectMm, plant: RectMm): Chain[] {
  return [
    { name: 'Kúpeľňa · ľavá stena', axis: 'y', at: 21680, from: west.x0, points: [west.y0, west.y1] },
    { name: 'Kúpeľňa · pravá fasáda pri sprche', axis: 'y', at: 28490, from: east.x1, points: [east.y0, east.y1] },
    { name: 'Technická · vnútorná hĺbka', axis: 'y', at: 28490, from: plant.x1, points: [plant.y0, plant.y1] },
  ];
}

const wallChains = [...sharedWallChains, ...depthChains(bathWest, bathEast, technical), standardBathWidth, standardTechnicalWidth];
const { bathWest: straightWest, bathEast: straightEast, wcFloor: straightWc, technicalFloor: straightTechnical } = STRAIGHT_STUDY;
const straightWallChains: Chain[] = [
  ...sharedWallChains,
  ...depthChains(straightWest, straightEast, straightTechnical),
  { name: 'Kúpeľňa · súvislá rovná stena', axis: 'x', at: straightWest.y1 - 145, from: straightWest.y1, points: [straightWest.x0, straightEast.x1] },
  { name: 'WC · vnútorná hĺbka', axis: 'y', at: 21680, from: straightWc.x0, points: [straightWc.y0, straightWc.y1] },
  { name: 'WC a technická · vnútorné šírky a deliaca priečka', axis: 'x', at: straightWc.y1 + 130, from: straightWc.y1,
    points: [straightWc.x0, straightWc.x1, straightTechnical.x0, straightTechnical.x1] },
];

const { officeNook: galleryNook, wcFloor: galleryWc, technicalFloor: galleryPlant } = GALLERY_STUDY;
const [eastFoot, gallery, upperBay] = GALLERY_STUDY.bathRects;
// Each inside face spans all adjoining floor rectangles up to the next corner.
const galleryWestFace = { ...gallery, y1: upperBay.y1 };
const galleryEastFace = { ...eastFoot, y1: gallery.y1 };
const galleryWallChains: Chain[] = [
  ...officeWallChains(galleryNook),
  ...depthChains(galleryWestFace, galleryEastFace, galleryPlant),
  infillChain,
  { name: 'WC · vnútorná šírka', axis: 'x', at: galleryWc.y0 + 145, from: galleryWc.y0, points: [galleryWc.x0, galleryWc.x1] },
  { name: 'WC · vnútorná hĺbka', axis: 'y', at: 21680, from: galleryWc.x0, points: [galleryWc.y0, galleryWc.y1] },
  { name: 'Kúpeľňa a technická · horné šírky a deliaca priečka', axis: 'x', at: upperBay.y1 + 130, from: upperBay.y1,
    points: [upperBay.x0, upperBay.x1, galleryPlant.x0, galleryPlant.x1] },
  { name: 'Kúpeľňa · stena pozdĺž technickej', axis: 'y', at: upperBay.x1 - 660, from: upperBay.x1, points: [upperBay.y0, upperBay.y1] },
  { name: 'Kúpeľňa · stena k technickej pri sprche', axis: 'x', at: gallery.y1 + 155, from: gallery.y1, points: [upperBay.x1, gallery.x1] },
  { name: 'Kúpeľňa · stena pod sprchou', axis: 'x', at: eastFoot.y0 + 135, from: eastFoot.y0, points: [eastFoot.x0, eastFoot.x1] },
  { name: 'Kúpeľňa · kolmé zalomenie pri WC', axis: 'y', at: eastFoot.x0 + 190, from: eastFoot.x0, points: [eastFoot.y0, eastFoot.y1] },
  { name: 'Kúpeľňa · stena nad WC', axis: 'x', at: gallery.y0 + 155, from: gallery.y0, points: [gallery.x0, eastFoot.x0] },
];

const { wcFloor: courtyardWc, technicalFloor: courtyardPlant } = COURTYARD_STUDY;
const [southBay, centralBand, northBay] = COURTYARD_STUDY.bathRects;
const courtyardWestFace = { ...southBay, y1: northBay.y1 };
function northRoomDimensions(wc: RectMm, plant: RectMm): Chain[] {
  return [
    { name: 'WC · vnútorná hĺbka', axis: 'y', at: 21680, from: wc.x0, points: [wc.y0, wc.y1] },
    { name: 'WC a technická · horné šírky a deliaca priečka', axis: 'x', at: wc.y1 + 130, from: wc.y1,
      points: [wc.x0, wc.x1, plant.x0, plant.x1] },
  ];
}
function northServiceWalls(wc: RectMm, plant: RectMm, bay: RectMm | undefined, bath: RectMm): Chain[] {
  const northRooms = northRoomDimensions(wc, plant);
  if (!bay) return [
    ...northRooms,
    { name: 'Kúpeľňa · celková šírka pri zadnej stene', axis: 'x', at: bath.y1 + 170, from: bath.y1, points: [bath.x0, bath.x1] },
  ];
  const spansPlant = bay.x1 > plant.x0;
  return [
    ...northRooms,
    { name: spansPlant ? 'Kúpeľňa · súvislá stena pod WC a technickou' : 'Kúpeľňa · stena pod WC', axis: 'x', at: bay.y1 + 165, from: bay.y1, points: [bay.x0, bay.x1] },
    { name: 'Kúpeľňa · krátka stena pozdĺž technickej', axis: 'y', at: bay.x1 - 165, from: bay.x1, points: [bay.y0, bay.y1] },
    { name: 'Kúpeľňa · stena pod technickou', axis: 'x', at: bath.y1 + (spansPlant ? -185 : 155), from: bath.y1, points: [bay.x1, bath.x1] },
  ];
}
const courtyardWallChains: Chain[] = [
  ...officeWallChains(COURTYARD_STUDY.officeNook),
  ...depthChains(courtyardWestFace, centralBand, courtyardPlant),
  ...northServiceWalls(courtyardWc, courtyardPlant, northBay, centralBand),
  infillChain,
  { name: 'Kúpeľňa · stena pod sprchou', axis: 'x', at: centralBand.y0 + 135, from: centralBand.y0, points: [southBay.x1, centralBand.x1] },
  { name: 'Kúpeľňa · kolmé zalomenie k pracovni', axis: 'y', at: COURTYARD_STUDY.basin.x0 - 155, from: southBay.x1, points: [southBay.y0, southBay.y1] },
  { name: 'Kúpeľňa · stena pri umývadle', axis: 'x', at: southBay.y0 + 880, from: southBay.y0, points: [southBay.x0, southBay.x1] },
];

const recess = WC_STUDY_LAUNDRY_RECESS;
const wcRoom = WC_STUDY_ROOMS.find(room => room.number === '1.06')!;
const recessedTechnical = WC_STUDY_ROOMS.find(room => room.number === '1.07')!;
const wc = wcRoom.bounds;
const wcSouth = wcRoom.rectsMm.find(floor => floor.y0 === wc.y0)!;
const techSouth = recessedTechnical.rectsMm.find(floor => floor.y0 === recessedTechnical.bounds.y0)!;
const recessCap = WC_STUDY_PARTITIONS.find(wall => wall.y0 === recess.y1 && wall.x0 < recess.x0)!;
const recessedWallChains: Chain[] = [
  ...wallChains.filter(chain => chain !== standardBathWidth && chain !== standardTechnicalWidth),
  { name: 'Kúpeľňa · steny a otvor práčovne', axis: 'x', at: recess.y0 - 175, from: recess.y0, points: [bathWest.x0, recess.x0, recess.x1, eastInside] },
  { name: 'Nika práčovne · čistá hĺbka', axis: 'y', at: recess.x1 + 90, from: recess.x1, points: [recess.y0, recess.y1] },
  { name: 'WC · vnútorná šírka vedľa niky', axis: 'x', at: recess.y0 - 540, from: wcSouth.y0, points: [wcSouth.x0, wcSouth.x1] },
  { name: 'WC · vnútorná šírka pri kuchynskej stene', axis: 'x', at: wc.y1 + 100, from: wc.y1, points: [wc.x0, wc.x1] },
  { name: 'Technická · vnútorná šírka pri kúpeľni', axis: 'x', at: techSouth.y0 + 200, from: techSouth.y0, points: [techSouth.x0, techSouth.x1] },
  { name: 'Technická · vnútorná šírka pri kuchyni', axis: 'x', at: technical.y1 - 220, points: [recessedTechnical.bounds.x0, recessedTechnical.bounds.x1] },
];

function openingPoints(wallStart: number, openingStart: number, width: number, wallEnd: number) {
  return [wallStart, openingStart, openingStart + width, wallEnd];
}

const officeDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-102-104')!;
const bathDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-102-105')!;
const wcDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-102-106')!;
const techDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-103-107')!;
const frontWindow = HOUSE.facades.front.openings.find(opening => opening.id === 'FRONT-07')!;
const officeWindow = ARCHIVED_EAST_OPENINGS.find(opening => opening.id === 'EAST-01')!;
const showerWindow = HOUSE.facades.east.openings.find(opening => opening.id === 'EAST-02')!;
const archiveShowerWindow = { ...showerWindow, startYmm: showerWindow.startYmm + STUDY_SHOWER_SHIFT_MM };
type DoorOpening = Pick<typeof bathDoor, 'startMm' | 'widthMm'>;
function openingChainsFor(
  west: RectMm, east: RectMm, plant: RectMm, wcFloor?: RectMm,
  entries: { bath: DoorOpening; wc: DoorOpening } = { bath: bathDoor, wc: wcDoor },
  office: { entryEnd: number; facadeEnd: number; window?: Pick<typeof officeWindow, 'startYmm' | 'widthMm'> }
    = { entryEnd: nook.y0, facadeEnd: nook.y1 },
  bathWindow: Pick<typeof showerWindow, 'startYmm' | 'widthMm'> = archiveShowerWindow,
): Chain[] {
  const sideWindow = office.window ?? officeWindow;
  const chains: Chain[] = [
    { name: 'Dvere zádverie – pracovňa', axis: 'y', at: 21940, from: officeEntry.x0, opening: true,
      points: openingPoints(officeEntry.y0, officeDoor.startMm, officeDoor.widthMm, office.entryEnd) },
    { name: 'Dvere chodba – kúpeľňa', axis: 'y', at: 21690, from: west.x0, opening: true,
      points: openingPoints(west.y0, entries.bath.startMm, entries.bath.widthMm, west.y1) },
    { name: 'Dvere kuchyňa – technická', axis: 'x', at: 11480, from: plant.y1, opening: true,
      points: openingPoints(plant.x0, techDoor.startMm, techDoor.widthMm, plant.x1) },
    { name: 'Bočné okno pracovne EAST-01', axis: 'y', at: 28550, from: eastInside, opening: true,
      points: openingPoints(streetInside, sideWindow.startYmm, sideWindow.widthMm, office.facadeEnd) },
    { name: 'Posunuté okno sprchy EAST-02', axis: 'y', at: 28550, from: eastInside, opening: true,
      points: openingPoints(east.y0, bathWindow.startYmm, bathWindow.widthMm, east.y1) },
    { name: 'Uličné okno pracovne FRONT-07', axis: 'x', at: 2740, from: streetInside, opening: true,
      points: openingPoints(officeMain.x0, frontWindow.startXmm, frontWindow.widthMm, eastInside) },
  ];
  if (wcFloor) chains.push({
    name: 'Dvere chodba – WC', axis: 'y', at: 21690, from: wcFloor.x0, opening: true,
    points: openingPoints(wcFloor.y0, entries.wc.startMm, entries.wc.widthMm, wcFloor.y1),
  });
  return chains;
}

const standardChains = { walls: wallChains, openings: openingChainsFor(bathWest, bathEast, technical) };
const recessedChains = { walls: recessedWallChains, openings: openingChainsFor(bathWest, bathEast, technical, wc) };
const straightChains = { walls: straightWallChains, openings: openingChainsFor(straightWest, straightEast, straightTechnical, straightWc) };
const galleryChains = {
  walls: galleryWallChains,
  openings: openingChainsFor(galleryWestFace, galleryEastFace, galleryPlant, galleryWc, { bath: GALLERY_STUDY.bathDoor, wc: GALLERY_STUDY.wcDoor }),
};
const courtyardChains = {
  walls: courtyardWallChains,
  openings: openingChainsFor(courtyardWestFace, centralBand, courtyardPlant, courtyardWc, { bath: COURTYARD_STUDY.bathDoor, wc: COURTYARD_STUDY.wcDoor }),
};
function steppedPlantDimensions(north: RectMm, east: RectMm): Chain[] {
  return [
    { name: 'Technická · západná stena k WC', axis: 'y', at: north.x0 + 130, from: north.x0, points: [north.y0, north.y1] },
    { name: 'Technická · stena za umývadlom', axis: 'x', at: north.y0 + 170, from: north.y0, points: [north.x0, east.x0] },
    { name: 'Technická · krátka stena pri sprche', axis: 'y', at: east.x0 + 255, from: east.x0, points: [east.y0, north.y0] },
    { name: 'Technická · stena nad sprchou', axis: 'x', at: east.y0 + 155, from: east.y0, points: [east.x0, east.x1] },
  ];
}

function pocketWallDimension(study: Pick<typeof NICHE_SERVICE_WALL_STUDY, 'bathDoor' | 'parkedLeafMm'>): Chain {
  const [hall, bath] = study.bathDoor.wallSpanMm;
  return { name: 'Kúpeľňa · celková hrúbka priečky s puzdrom dverí', axis: 'x', at: study.parkedLeafMm.y0 + 270, points: [hall, bath] };
}
function nicheFitoutDimensions(study: Pick<typeof NICHE_SERVICE_WALL_STUDY, 'laundry' | 'basin'>): Chain[] {
  const { laundry, basin } = study;
  return [
    { name: 'Práčka a sušička · hĺbka zostavy od západného čela', axis: 'x', at: laundry.y0 - 160, from: laundry.y0, points: [laundry.x0, laundry.x1] },
    { name: 'Umývadlová skrinka · hĺbka od čela po stenu', axis: 'y', at: basin.x0 - 110, from: basin.x0, points: [basin.y0, basin.y1] },
  ];
}

function rectangularFitoutDimensions(study: Pick<typeof RECTANGULAR_BATH_STUDY, 'bathroom' | 'basin' | 'laundry' | 'showerWallMm'>): Chain[] {
  const { bathroom, basin, laundry, showerWallMm: wall } = study;
  return [
    { name: 'Šírka umývadlovej skrinky, voľné miesto pred práčkou, hĺbka práčovňovej veže, hrúbka priečky a šírka sprchy',
      axis: 'x', at: laundry.y0 - 85, fromPoints: [basin.y0, basin.y0, laundry.y0, wall.y0, wall.y0, wall.y0],
      points: [basin.x0, basin.x1, laundry.x0, wall.x0, wall.x1, bathroom.x1] },
    { name: 'Umývadlo · voľný priechod a hĺbka skrinky', axis: 'y', at: basin.x0 + 175,
      points: [bathroom.y0, basin.y0, basin.y1] },
    { name: 'Práčovňová veža · priechod, šírka zostavy a výplň pri zadnej stene', axis: 'y', at: laundry.x0 - 155, from: laundry.x0,
      points: [bathroom.y0, laundry.y0, laundry.y1, bathroom.y1] },
    { name: 'Sprcha · svetlý vstup a dĺžka deliacej priečky', axis: 'y', at: wall.x1 + 510, from: wall.x1,
      points: [bathroom.y0, wall.y0, wall.y1] },
  ];
}

function tankBayDimensions(study: typeof RECESSED_TANK_STUDY): Chain[] {
  const { bathroom, wcFloor, technicalFloor: plant, tankBayFloorMm: bay, tankBayWestMm: west, tankBaySouthMm: south,
    showerWallMm: east, basin, laundry, dhw } = study;
  return [
    ...northRoomDimensions(wcFloor, plant),
    { name: 'Kúpeľňa · stena pod WC od chodby k nike', axis: 'x', at: wcFloor.y0 + 145, from: bathroom.y1,
      points: [bathroom.x0, west.x0] },
    { name: 'Technická · voľné ústie niky a stena po fasádu', axis: 'x', at: plant.y0 + 145, from: plant.y0,
      points: [bay.x0, bay.x1, plant.x1] },
    { name: 'Technická · čistá hĺbka niky otvorenej do technickej', axis: 'y', at: bay.x0 + 260, from: bay.x0,
      points: [bay.y0, plant.y0] },
    { name: 'Bojler · voľná hĺbka na obsluhu zo severu', axis: 'y', at: bay.x0 + 305, from: dhw.serviceMm.x0,
      points: [dhw.serviceMm.y0, dhw.serviceMm.y1] },
    { name: 'Kúpeľňa · šírka skrinky, medzera, hĺbka práčky, vonkajšia šírka niky a šírka sprchy', axis: 'x',
      at: south.y0 - 145, shortLabelsAbove: true, fromPoints: [basin.y0, basin.y0, laundry.y0, south.y0, south.y0, south.y0],
      points: [basin.x0, basin.x1, laundry.x0, west.x0, east.x1, bathroom.x1] },
    { name: 'Umývadlo · voľný priestor a hĺbka skrinky', axis: 'y', at: basin.x0 + 175,
      points: [bathroom.y0, basin.y0, basin.y1] },
    { name: 'Práčovňová veža · odstup od pracovne a šírka zostavy', axis: 'y', at: laundry.x0 - 95, from: laundry.x0,
      points: [bathroom.y0, laundry.y0, laundry.y1] },
    { name: 'Sprcha · svetlý vstup a dĺžka steny k nike', axis: 'y', at: east.x1 + 510, from: east.x1,
      points: [bathroom.y0, east.y0, bathroom.y1] },
    { name: 'Nika bojlera · hrúbka priečky medzi nikou a sprchou', axis: 'x', at: east.y0 + 395,
      points: [east.x0, east.x1] },
  ];
}

function serviceOfficeWalls(office: RectMm, bath: RectMm): Chain[] {
  return [
    ...officeOuterWalls(office.y1, office.y1),
    { name: 'Pracovňa · celá stena ku kúpeľni', axis: 'x', at: office.y1 - 185, from: office.y1, points: [office.x0, office.x1] },
    { name: 'Pracovňa · hĺbka rozšírenia od pôvodnej priečky', axis: 'y', at: office.x1 - 1700, points: [office.y0, office.y1] },
    { name: 'Kúpeľňa · celá stena k pracovni', axis: 'x', at: bath.y0 + 165, from: bath.y0, points: [bath.x0, bath.x1] },
  ];
}

type ServiceWallStudy = typeof SERVICE_WALL_STUDY | typeof NICHE_SERVICE_WALL_STUDY | typeof RECTANGULAR_BATH_STUDY | typeof RECESSED_TANK_STUDY;
function serviceOpenings(study: ServiceWallStudy | typeof CROSSWISE_SHOWER_STUDY, west: RectMm, east: RectMm, plant: RectMm,
  sideWindow: typeof officeWindow, bathWindow: typeof showerWindow, showerEntryLabel: string): Chain[] {
  const { officeExtension: office, wcFloor, bathDoor, wcDoor, showerEntryMm } = study;
  const doorClearStart = bathDoor.startMm + bathDoor.frameInsetMm;
  const openings: Chain[] = [
    ...openingChainsFor(west, east, plant, wcFloor, { bath: bathDoor, wc: wcDoor }, {
      entryEnd: office.y1, facadeEnd: office.y1, window: sideWindow,
    }, bathWindow),
    { name: 'Kúpeľňa · svetlá šírka posuvných dverí', axis: 'y', at: west.x0 + 300, from: west.x0,
      points: [doorClearStart, doorClearStart + study.bathDoorClearMm] },
    { name: showerEntryLabel, axis: 'y', at: showerEntryMm.x0 - 220, from: showerEntryMm.x0,
      points: [showerEntryMm.y0, showerEntryMm.y1] },
  ];
  if ('pocketMm' in study) {
    const { pocketMm } = study;
    openings.push({ name: 'Kúpeľňa · dĺžka dutiny puzdra za otvorom', axis: 'y', at: bathDoor.wallSpanMm[0] - 210,
      from: pocketMm.x0, points: [pocketMm.y0, pocketMm.y1] });
  }
  return openings;
}

function serviceWallDimensions(study: ServiceWallStudy) {
  const rectangular = 'bathroom' in study ? study : undefined;
  const tankBay = 'tankBayFloorMm' in study ? study : undefined;
  const fittedNiche = 'technicalRects' in study ? study : undefined;
  const plant = tankBay?.technicalFloor ?? (fittedNiche ? unionBounds(fittedNiche.technicalRects) : study.technicalFloor);
  const bath = rectangular?.bathroom ?? study.bathRects[0];
  const bay = rectangular ? undefined : study.bathRects[1];
  const west = { ...bath, y1: bay?.y1 ?? bath.y1 };
  const walls: Chain[] = [
    ...serviceOfficeWalls(study.officeExtension, bath),
    ...depthChains(west, bath, plant),
    ...(tankBay ? tankBayDimensions(tankBay) : northServiceWalls(study.wcFloor, plant, bay, bath)),
    infillChain,
    ...(!tankBay && fittedNiche?.technicalRects[1] ? steppedPlantDimensions(fittedNiche.technicalRects[0], fittedNiche.technicalRects[1]) : []),
    ...(fittedNiche ? [pocketWallDimension(fittedNiche)] : []),
    ...(tankBay ? [] : rectangular ? rectangularFitoutDimensions(rectangular) : fittedNiche ? nicheFitoutDimensions(fittedNiche) : []),
  ];
  const openings = serviceOpenings(study, west, bath, plant, rectangular ? OFFICE_WINDOW : officeWindow, archiveShowerWindow,
    rectangular ? 'Sprcha · svetlá šírka vstupu po priečku' : 'Sprcha · svetlá šírka vstupu po sklo');
  return { walls, openings, study };
}

function crosswiseShowerDimensions(study: typeof CROSSWISE_SHOWER_STUDY) {
  const { bathroom, shower, basin, basinBowlCenterMm, laundry, technicalFloor: plant, techSouthMm: plantWall, wcFloor, wcBasin } = study;
  const tankService = study.dhw.serviceMm;
  const ventilation = study.equipment.find(item => item.label === 'VZT')!.rectMm;
  const walls: Chain[] = [
    ...serviceOfficeWalls(study.officeExtension, bathroom),
    ...depthChains(bathroom, shower, plant),
    ...northRoomDimensions(wcFloor, plant),
    pocketWallDimension(study),
    { name: 'Kúpeľňa · stena pod WC za umývadlom a práčkou', axis: 'x', at: (wcFloor.y0 + bathroom.y1) / 2, from: bathroom.y1,
      points: [bathroom.x0, plantWall.x0] },
    { name: 'WC · šírka umývadla', axis: 'x', at: wcBasin.y1 + 115, from: wcBasin.y1, points: [wcBasin.x0, wcBasin.x1] },
    { name: 'WC · hĺbka umývadla', axis: 'y', at: wcBasin.x0 - 75, shortLabelsAbove: true,
      from: wcBasin.x0, points: [wcBasin.y0, wcBasin.y1] },
    { name: 'Kúpeľňa a WC · spoločná os umývadiel medzi stenou a práčkovou vežou', axis: 'x', at: basin.y0 - 175,
      fromPoints: [basin.y0, basinBowlCenterMm.y, laundry.y0], points: [basin.x0, basinBowlCenterMm.x, laundry.x0] },
    { name: 'Kúpeľňa · stena medzi technickou a sprchou', axis: 'x', at: (plantWall.y0 + plantWall.y1) / 2, from: shower.y1,
      labelAt: (ventilation.x1 + plantWall.x1) / 2,
      points: [plantWall.x0, plantWall.x1] },
    { name: 'Kúpeľňa · kolmá stena vedľa práčky', axis: 'y', at: plantWall.x0 + 360, from: plantWall.x0,
      points: [shower.y1, bathroom.y1] },
    { name: 'Kúpeľňa · umývadlová skrinka, výplň, šírka veže, priestor pred vstupom a dĺžka sprchy', axis: 'x',
      at: shower.y1 - 165, shortLabelsAbove: true, fromPoints: [basin.y0, basin.y0, laundry.y0, plantWall.y0, shower.y1, shower.y1],
      points: [basin.x0, basin.x1, laundry.x0, plantWall.x0, shower.x0, shower.x1] },
    { name: 'Umývadlo · voľná hĺbka pred skrinkou a hĺbka skrinky', axis: 'y', at: basin.x0 + 175,
      points: [bathroom.y0, basin.y0, basin.y1] },
    { name: 'Práčovňová veža · voľná hĺbka pred južným čelom a hĺbka zostavy', axis: 'y', at: laundry.x1 + 100, from: laundry.x1,
      points: [bathroom.y0, laundry.y0, laundry.y1] },
    { name: 'Bojler · voľná hĺbka na obsluhu zo severu', axis: 'y', at: tankService.x0 + 65, from: tankService.x0,
      points: [tankService.y0, tankService.y1] },
    { name: 'Bojler · šírka servisného priestoru pred zásobníkom', axis: 'x', at: tankService.y0 + 110, from: tankService.y0,
      points: [tankService.x0, tankService.x1] },
    { name: 'Rekuperácia · šírka rezervy pri južnej stene', axis: 'x', at: ventilation.y1 + 115, from: ventilation.y1,
      points: [ventilation.x0, ventilation.x1] },
    { name: 'Rekuperácia · hĺbka rezervy', axis: 'y', at: ventilation.x0 - 95, from: ventilation.x0,
      points: [ventilation.y0, ventilation.y1] },
  ];
  const openings = serviceOpenings(study, bathroom, shower, plant, OFFICE_WINDOW, CROSS_SHOWER_WINDOW, 'Sprcha · otvorený vstup zo západu');
  openings.push({ name: 'Bočné okno technickej miestnosti EAST-03', axis: 'y', at: 28550, from: plant.x1, opening: true,
    points: openingPoints(plant.y0, CROSS_TECH_WINDOW.startYmm, CROSS_TECH_WINDOW.widthMm, plant.y1) });
  return { walls, openings, study };
}

const dimensionSets = {
  previous: standardChains,
  recess: recessedChains,
  straight: straightChains,
  gallery: galleryChains,
  courtyard: courtyardChains,
  serviceWall: serviceWallDimensions(SERVICE_WALL_STUDY),
  compact: serviceWallDimensions(COMPACT_SERVICE_WALL_STUDY),
  niche: serviceWallDimensions(NICHE_SERVICE_WALL_STUDY),
  rectangle: serviceWallDimensions(RECTANGULAR_BATH_STUDY),
  tankBay: serviceWallDimensions(RECESSED_TANK_STUDY),
  crossShower: crosswiseShowerDimensions(CROSSWISE_SHOWER_STUDY),
};

function DimensionChain({ chain }: { chain: Chain }) {
  const { name, axis, at, points, from, fromPoints, opening } = chain;
  const transform = axis === 'x' ? `translate(0 ${-at})` : `translate(${at} 0) rotate(-90)`;
  return (
    <g transform={transform} data-dimension={name}>
      <title>{name}</title>
      <path className="heat-dim-line" d={`M${points[0]} 0H${points.at(-1)}`} />
      {points.map((point, index) => {
        const source = fromPoints?.[index] ?? from;
        const extension = source === undefined ? 0 : axis === 'x' ? at - source : source - at;
        return <g key={point}>
          {extension !== 0 && <path className="heat-dim-extension" d={`M${point} ${extension}V0`} />}
          <path className="heat-dim-line" d={`M${point - 29} 29l58 -58`} />
        </g>;
      })}
      {points.slice(1).map((to, index) => {
        const start = points[index];
        const length = to - start;
        const mid = (to + start) / 2;
        const outside = length < 350;
        const actualOpening = opening && index === 1;
        return (
          <g key={start}>
            {outside && <path className="heat-dim-extension" d={`M${mid} ${chain.shortLabelsAbove ? '-28v-100' : '28v125'}`} />}
            <text x={chain.labelAt ?? mid} y={outside ? (chain.shortLabelsAbove ? -180 : 300) : -57} className={actualOpening ? 'heat-dim-label heat-dim-opening' : 'heat-dim-label'}>
              {fmt(length)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function Thickness({ x, y0, y1, labelX, labelY }: { x: number; y0: number; y1: number; labelX: number; labelY: number }) {
  const mid = -(y0 + y1) / 2;
  const label = `${fmt(y1 - y0)} mm`;
  return (
    <g data-dimension={`Hrúbka priečky ${label}`}>
      <path className="heat-dim-line" d={`M${x - 42} ${-y0}h84m-42 0V${-y1}m-42 0h84`} />
      <path className="heat-dim-extension" d={`M${x} ${mid}L${labelX - 350} ${-labelY}H${labelX + 310}`} />
      <text className="heat-dim-label" x={labelX} y={-labelY - 44}>{label}</text>
    </g>
  );
}

export function StudyDimensions({ mode, variant }: {
  mode: Exclude<DimensionMode, 'off'>; variant: keyof typeof dimensionSets | 'base';
}) {
  if (variant === 'base') return null;
  const chains = dimensionSets[variant];
  const serviceStudy = 'study' in chains ? chains.study : undefined;
  const sharesGalleryWalls = variant === 'gallery' || variant === 'courtyard' || !!serviceStudy;
  const officeBathWall = serviceStudy ? serviceStudy.officePartitions[0]
    : sharesGalleryWalls ? GALLERY_STUDY.officePartitions[2] : STUDY_OFFICE_PARTITIONS[2];
  const thicknessLabelAbove = variant === 'niche' || variant === 'rectangle';
  const techWallX = variant === 'crossShower' ? eastInside - 65 : thicknessLabelAbove ? 25800 : 25690;
  const techWall = serviceStudy?.partitions.find(wall => wall.x0 <= techWallX && wall.x1 >= techWallX);
  const techWallY0 = techWall?.y0 ?? (sharesGalleryWalls ? gallery.y1 : variant === 'straight' ? straightEast.y1 : STUDY_TECH_PARTITION.y0);
  const techWallY1 = techWall?.y1 ?? (sharesGalleryWalls ? galleryPlant.y0 : variant === 'straight' ? straightTechnical.y0 : STUDY_TECH_PARTITION.y1);
  return (
    <g className="heat-dimensions" data-dimension-layer={mode} pointerEvents="none">
      {chains[mode].map(chain => <DimensionChain key={chain.name} chain={chain} />)}
      {mode === 'walls' && <>
        {variant === 'crossShower' && <g data-dimension="Spoločná os umývadla na WC a v kúpeľni">
          <title>Spoločná os oboch umývadiel</title>
          <line className="heat-dim-extension" strokeDasharray="80 22 12 22"
            x1={CROSSWISE_SHOWER_STUDY.basinBowlCenterMm.x} x2={CROSSWISE_SHOWER_STUDY.basinBowlCenterMm.x}
            y1={-CROSSWISE_SHOWER_STUDY.basinBowlCenterMm.y} y2={-CROSSWISE_SHOWER_STUDY.wcBasin.y1 - 55} />
        </g>}
        <Thickness x={26000} y0={officeBathWall.y0} y1={officeBathWall.y1} labelX={26540} labelY={serviceStudy ? officeBathWall.y0 - 115 : 6960} />
        {variant === 'recess'
          ? <Thickness x={recess.x1 + 50} y0={recessCap.y0} y1={recessCap.y1} labelX={recess.x1 - 45} labelY={recessCap.y1 + 185} />
          : <Thickness x={techWallX} y0={techWallY0} y1={techWallY1}
              labelX={variant === 'crossShower' ? eastInside + 525 : thicknessLabelAbove ? 26360 : 26220}
              labelY={variant === 'crossShower' ? techWallY1 + 135 : techWallY0 + (thicknessLabelAbove ? 415 : -252)} />}
      </>}
    </g>
  );
}
