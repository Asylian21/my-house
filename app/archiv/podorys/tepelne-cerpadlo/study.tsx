'use client';

import { useId, useState } from 'react';
import { ACTIVE_DESIGN } from '@/lib/twin-design-selection';
import { numberSk, PLAN_FULL_BOUNDS } from '@/lib/plan-documentation';
import { STRAIGHT_STUDY } from '@/lib/archive/heat-pump-straight-study';
import { GALLERY_STUDY } from '@/lib/archive/heat-pump-gallery-study';
import { COURTYARD_STUDY } from '@/lib/archive/heat-pump-courtyard-study';
import { COMPACT_SERVICE_WALL_STUDY, SERVICE_WALL_STUDY } from '@/lib/archive/heat-pump-service-wall-study';
import { NICHE_SERVICE_WALL_STUDY } from '@/lib/archive/heat-pump-niche-study';
import { RECESSED_TANK_STUDY } from '@/lib/archive/heat-pump-recessed-tank-study';
import { CROSSWISE_SHOWER_STUDY } from '@/lib/archive/heat-pump-crosswise-shower-study';
import { RECTANGULAR_BATH_STUDY } from '@/lib/archive/heat-pump-rectangular-bath-study';
import { CROSS_SHOWER_WINDOW_MESH_OVERRIDES, OFFICE_WINDOW, OFFICE_WINDOW_MESH_OVERRIDES } from '@/lib/archive/heat-pump-office-window';
import { OFFICE_SOFA, OFFICE_STORAGE_BED } from '@/lib/archive/heat-pump-office-sofa';
import { OfficeSofa, OfficeStorageBed } from './office-sofa';
import { TechnicalWindowInfill } from './technical-window-infill';
import { GalleryFixtures, GalleryUse } from './gallery-details';
import { CourtyardFixtures, CourtyardUse } from './courtyard-fixtures';
import { GardenRoute, gardenWalkM, previousGardenWalkM } from './garden-route';
import {
  FORMER_BASIN_OFFSET, FORMER_CORE_MESHES, hideHeatPumpStudyMesh, STUDY_BASE_ROOMS, STUDY_BASIN, STUDY_BATH_ENTRY_CLEARANCE_MM, STUDY_BATH_PASSAGE_MM, STUDY_EQUIPMENT,
  STUDY_FACADE_INFILL, STUDY_INSULATION_FACE_MM, STUDY_LAUNDRY, STUDY_MESH_OFFSETS_Y_MM, STUDY_NOOK_AREA,
  STUDY_OFFICE_NOOK, STUDY_OFFICE_PARTITIONS, STUDY_ROOM_AREAS, STUDY_ROOMS, STUDY_SHOWER,
  STUDY_TECH_PARTITION, STUDY_TOWEL_RAIL,
} from '@/lib/archive/heat-pump-study';
import {
  hideHeatPumpWcStudyMesh, WC_STUDY_BASIN, WC_STUDY_DHW, WC_STUDY_DHW_ACCESS, WC_STUDY_EQUIPMENT, WC_STUDY_LAUNDRY,
  WC_STUDY_LAUNDRY_RECESS, WC_STUDY_MESH_OFFSETS_X_MM, WC_STUDY_PARTITIONS, WC_STUDY_ROOM_AREAS,
  WC_STUDY_ROOMS, WC_STUDY_TOWEL_RAIL,
} from '@/lib/archive/heat-pump-wc-study';
import { PlanGeometry } from '@/app/koncept-2d/documentation-plan';
import { Box, Label } from '@/app/koncept-2d/plan-svg';
import { StudyDimensions, type DimensionMode } from './study-dimensions';

const detailBounds = { x0: 21560, y0: 2530, x1: 28450, y1: 11900 };
const coreBounds = { x0: 22090, y0: 5180, x1: 28420, y1: 11360 };
const tankBayBounds = { x0: 20560, y0: 2760, x1: 28182, y1: 11580 };
const serviceWallBounds = { x0: 21420, y0: 2670, x1: 28380, y1: 11490 };
const courtyardBounds = { x0: 19500, y0: 5000, x1: 28450, y1: 14050 };
const galleryBounds = { x0: 21640, y0: 5200, x1: 28180, y1: 11850 };
const dimensionBounds = { x0: 21270, y0: 2100, x1: 29460, y1: 11900 };
const layers = { furniture: true, equipment: true, walls: true, openings: true, lighting: false, finishes: true };
const roomFills = { 'ROOM-1-04': '#e6ebf2', 'ROOM-1-05': '#e0edf0', 'ROOM-1-06': '#f0ede4', 'ROOM-1-07': '#edf0e8' };
const m2 = (area: number) => `${numberSk(area, 2)} m²`;
const bathClearance = WC_STUDY_LAUNDRY_RECESS.y0 - WC_STUDY_BASIN.y1;
const addedOfficeStrip = { ...COMPACT_SERVICE_WALL_STUDY.officeExtension, y0: SERVICE_WALL_STUDY.officeExtension.y1 };
const addedDepthCm = (addedOfficeStrip.y1 - addedOfficeStrip.y0) / 10;

const layouts = {
  crossShower: CROSSWISE_SHOWER_STUDY,
  tankBay: RECESSED_TANK_STUDY,
  rectangle: RECTANGULAR_BATH_STUDY,
  niche: NICHE_SERVICE_WALL_STUDY,
  compact: COMPACT_SERVICE_WALL_STUDY,
  serviceWall: SERVICE_WALL_STUDY,
  courtyard: COURTYARD_STUDY,
  gallery: GALLERY_STUDY,
  straight: STRAIGHT_STUDY,
  recess: {
    rooms: WC_STUDY_ROOMS, areas: WC_STUDY_ROOM_AREAS, partitions: WC_STUDY_PARTITIONS,
    basin: WC_STUDY_BASIN, laundry: WC_STUDY_LAUNDRY, towelRail: WC_STUDY_TOWEL_RAIL,
    equipment: WC_STUDY_EQUIPMENT, dhw: WC_STUDY_DHW, hideMesh: hideHeatPumpWcStudyMesh,
    meshOffsetsX: WC_STUDY_MESH_OFFSETS_X_MM, meshOffsetsY: STUDY_MESH_OFFSETS_Y_MM,
  },
  previous: {
    rooms: STUDY_ROOMS, areas: STUDY_ROOM_AREAS, partitions: [STUDY_TECH_PARTITION],
    basin: STUDY_BASIN, laundry: STUDY_LAUNDRY, towelRail: STUDY_TOWEL_RAIL,
    equipment: STUDY_EQUIPMENT, dhw: null, hideMesh: hideHeatPumpStudyMesh,
    meshOffsetsX: FORMER_BASIN_OFFSET, meshOffsetsY: STUDY_MESH_OFFSETS_Y_MM,
  },
};

type HeatPumpLayout = keyof typeof layouts;
type ServiceLayout = 'compact' | 'serviceWall';
type SlidingLayout = ServiceLayout | 'crossShower' | 'tankBay' | 'rectangle' | 'niche' | 'courtyard' | 'gallery';
function hasStorageBed(layout: HeatPumpLayout | 'base') {
  return layout === 'crossShower' || layout === 'tankBay' || layout === 'rectangle';
}
function hasOfficeBed(layout: HeatPumpLayout | 'base') {
  return hasStorageBed(layout) || layout === 'niche';
}
function hasServiceWall(layout: HeatPumpLayout | 'base') {
  return hasOfficeBed(layout) || layout === 'compact' || layout === 'serviceWall';
}
function hasCourtyardWc(layout: HeatPumpLayout | 'base') {
  return hasServiceWall(layout) || layout === 'courtyard';
}
const swingDoors = {
  crossShower: CROSSWISE_SHOWER_STUDY.doors.filter(door => door.id !== CROSSWISE_SHOWER_STUDY.bathDoor.id),
  tankBay: RECESSED_TANK_STUDY.doors.filter(door => door.id !== RECESSED_TANK_STUDY.bathDoor.id),
  rectangle: RECTANGULAR_BATH_STUDY.doors.filter(door => door.id !== RECTANGULAR_BATH_STUDY.bathDoor.id),
  niche: NICHE_SERVICE_WALL_STUDY.doors.filter(door => door.id !== NICHE_SERVICE_WALL_STUDY.bathDoor.id),
  compact: COMPACT_SERVICE_WALL_STUDY.doors.filter(door => door.motion !== 'SURFACE_SLIDING'),
  serviceWall: SERVICE_WALL_STUDY.doors.filter(door => door.motion !== 'SURFACE_SLIDING'),
  courtyard: COURTYARD_STUDY.doors.filter(door => door.motion !== 'SURFACE_SLIDING'),
  gallery: GALLERY_STUDY.doors.filter(door => door.motion !== 'SURFACE_SLIDING'),
};

function SlidingBathDoor({ layout }: { layout: SlidingLayout }) {
  const { bathDoor, bathDoorClearMm, parkedLeafMm } = layouts[layout];
  const [x0, x1] = bathDoor.wallSpanMm;
  const start = bathDoor.startMm;
  const end = start + bathDoor.widthMm;
  const jamb = (bathDoor.widthMm - bathDoorClearMm) / 2;
  const inPocket = hasOfficeBed(layout);
  return <g data-study={inPocket ? 'pocket-door' : 'surface-door'}>
    <title>{inPocket ? 'Posuvné dvere kúpeľne zasunuté do puzdra v stene' : 'Posuvné dvere kúpeľne v otvorenej polohe'}</title>
    <Box r={{ x0, x1, y0: start, y1: end }} fill="#edefe9" />
    <Box r={{ x0, x1, y0: start, y1: start + jamb }} fill="#7b8c86" />
    <Box r={{ x0, x1, y0: end - jamb, y1: end }} fill="#7b8c86" />
    <Box r={parkedLeafMm} rx="8" fill={inPocket ? '#efe0c3' : '#d4b48e'} stroke={inPocket ? '#806c50' : '#836e54'} strokeWidth="9" strokeDasharray={inPocket ? '40 22' : undefined} />
  </g>;
}

function Clearance({ x, y, length, vertical = false }: { x: number; y: number; length: number; vertical?: boolean }) {
  const half = length / 2;
  return (
    <g transform={`translate(${x} ${-y}) rotate(${vertical ? -90 : 0})`} className="heat-clearance">
      <title>{`Voľná vzdialenosť ${numberSk(length)} mm`}</title>
      <path d={`M${-half} -38v76m0 -38H${half}m0 -38v76`} />
      <text y="-42" textAnchor="middle">{numberSk(length)} mm</text>
    </g>
  );
}

function WindowShiftMark() {
  const axis = OFFICE_WINDOW.startYmm + OFFICE_WINDOW.widthMm / 2;
  const x = STUDY_FACADE_INFILL.x1 + 145;
  return <g data-study="office-window-shift" transform={`translate(${x} ${-axis})`}>
    <title>Posun bočného okna smerom k čelu postele</title>
    <path d={`M0 ${OFFICE_WINDOW.shiftMm}V0m-37 68L0 0l37 68`} fill="none" stroke="#52776e" strokeWidth="12" />
    <text transform={`translate(112 ${OFFICE_WINDOW.shiftMm / 2}) rotate(-90)`} textAnchor="middle" fill="#46655f" fontSize="112">
      posun {OFFICE_WINDOW.shiftMm / 10} cm
    </text>
  </g>;
}

function ShowerPartitionLabel({ showUse, layout }: { showUse: boolean; layout: 'rectangle' | 'tankBay' }) {
  const wall = layouts[layout].showerWallMm;
  const rail = RECTANGULAR_BATH_STUDY.towelRail;
  const wallMiddle = (wall.x0 + wall.x1) / 2;
  return <g data-study="bathroom-fitout-labels" fill="#496568" fontSize="106" fontWeight="550">
    <path d={`M${wallMiddle} ${-wall.y0 + 4}l147 119h70`} fill="none" stroke="#668384" strokeWidth="9" />
    <Label x={wallMiddle + 248} y={wall.y0 - 159} textAnchor="start">Priečka {cm(wall.x1 - wall.x0)} cm</Label>
    {layout === 'rectangle' && !showUse && <Label x={(rail.x0 + rail.x1) / 2} y={rail.y0 - 153}>Uteráky</Label>}
  </g>;
}

function CoreLabels({ dimensions, layout, showUse }: { dimensions: boolean; layout: SlidingLayout | 'straight' | 'recess'; showUse: boolean }) {
  const positions = layout === 'crossShower' ? [
    { number: '1.04', x: dimensions ? 25180 : 23850, y: dimensions ? 5430 : 6170 },
    { number: '1.05', x: dimensions ? 24450 : 24940, y: dimensions ? 7690 : 7870 },
    { number: '1.06', x: 23890, y: dimensions ? 10170 : 10240 },
    { number: '1.07', x: 26330, y: dimensions ? 9850 : 9780 },
  ] : hasCourtyardWc(layout) ? [
    { number: '1.04', x: hasOfficeBed(layout) && !dimensions ? 23850 : 25180, y: hasStorageBed(layout) && !dimensions ? 6200 : layout === 'niche' && !dimensions ? 6640 : dimensions ? 5430 : 5750 },
    { number: '1.05', x: layout === 'tankBay' ? (dimensions ? 25130 : 24740) : layout === 'rectangle' ? (showUse ? 25790 : 24740) : hasServiceWall(layout) ? 24380 : 24520, y: layout === 'tankBay' ? (dimensions ? 7710 : showUse ? 8120 : 8030) : layout === 'rectangle' ? (showUse ? 8010 : 8040) : hasServiceWall(layout) ? layouts[layout].routeMm.y1 - 205 : dimensions ? 8460 : 8530 },
    { number: '1.06', x: layout === 'tankBay' && !dimensions ? 23965 : dimensions ? 23630 : 23720, y: dimensions ? 10160 : 10540 },
    { number: '1.07', x: 26220, y: 10080 },
  ] : layout === 'gallery' ? [
    { number: '1.04', x: 25180, y: dimensions ? 5430 : 5750 },
    { number: '1.05', x: 24540, y: 8750 },
    { number: '1.06', x: 23440, y: 7250 },
    { number: '1.07', x: 26220, y: 10080 },
  ] : [
    { number: '1.04', x: 25250, y: dimensions ? 5390 : 5630 },
    { number: '1.05', x: dimensions ? 23390 : 23580, y: dimensions ? 7790 : 7950 },
    { number: '1.06', x: layout === 'straight' ? 23420 : 23600, y: layout === 'straight' ? 9900 : 9890 },
    { number: '1.07', x: 26180, y: layout === 'straight' ? 10110 : 10030 },
  ];
  return <g className="heat-core-labels">
    {hasCourtyardWc(layout) && !dimensions && <g className="heat-context-labels">
      <Label x={25030} y={11980}>Kuchyňa</Label>
      <Label x={22080} y={8530}>Chodba</Label>
      {hasStorageBed(layout) && <Label className="heat-door-move" x={22185} y={7920}>↑ 10 cm k WC</Label>}
    </g>}
    {positions.map(({ number, x, y }) => {
    const room = layouts[layout].rooms.find(room => room.number === number)!;
    if (layout === 'crossShower' && number === '1.05' && showUse) return null;
    return <g key={number}>
      {layout === 'crossShower' && !dimensions && <Label className="heat-room-number" x={x} y={y + 200}>{number}</Label>}
      <Label x={x} y={y}>{room.name}</Label>
      {!dimensions && <Label className="heat-room-area" x={x} y={y - 185}>{m2(room.area)}</Label>}
    </g>;
  })}</g>;
}

function Cylinder({ detail, tank, name = 'Samostatný stojatý bojler' }: { detail: boolean; tank: typeof WC_STUDY_DHW; name?: string }) {
  const { centerMm: center, diameterMm, reserveMm } = tank;
  const radius = diameterMm / 2;
  return (
    <g data-study="dhw-cylinder">
      <title>{`${name} · Ø ${diameterMm} mm`}</title>
      <Box r={reserveMm} fill="none" rx="20" stroke="#a47243" strokeWidth="10" strokeDasharray="32 25" />
      <circle cx={center.x} cy={-center.y} r={radius} fill="#efcf9c" stroke="#946539" strokeWidth="15" />
      <circle cx={center.x} cy={-center.y} r={radius - 38} fill="none" stroke="#c39662" strokeWidth="8" />
      {detail && <g className="heat-study-symbol heat-tank-label">
        <Label x={center.x} y={center.y + 8}>Bojler</Label>
        <Label x={center.x} y={center.y - 126} className="heat-tank-size">Ø {diameterMm}</Label>
      </g>}
    </g>
  );
}

function WalkInShower() {
  const { shower, showerScreenMm } = STRAIGHT_STUDY;
  const drainX = shower.x1 - 105;
  const mixerX = shower.x1 - 380;
  return <g data-study="walk-in-shower">
    <title>{`Sprcha pri okne · voľný vstup ${STRAIGHT_STUDY.passageMm - showerScreenMm} mm`}</title>
    <Box r={shower} fill="#f5fbfb" stroke="#93b1b6" strokeWidth="9" />
    <path d={`M${drainX} ${-shower.y0 - 190}V${-shower.y1 + 190}`} stroke="#708c91" strokeWidth="34" />
    <path d={`M${drainX} ${-shower.y0 - 200}V${-shower.y1 + 200}`} stroke="#e4ecee" strokeWidth="10" />
    <path d={`M${mixerX - 100} ${-shower.y0 - 32}h200m-100 0v-238`} fill="none" stroke="#3e5359" strokeWidth="27" />
    <circle cx={mixerX} cy={-shower.y0 - 270} r="80" fill="#62787e" stroke="#35494f" strokeWidth="10" />
    <path d={`M${shower.x0 + 8} ${-shower.y0}v${-showerScreenMm}`} stroke="#376475" strokeWidth="20" />
  </g>;
}

function ProposedGeometry({ detail, dimensioned, layout, furnitureOpen }: { detail: boolean; dimensioned: boolean; layout: HeatPumpLayout; furnitureOpen: boolean }) {
  const hatch = useId();
  const infill = STUDY_FACADE_INFILL;
  const { basin, laundry, towelRail, equipment, partitions, dhw } = layouts[layout];
  const gallery = layout === 'gallery';
  const courtyard = hasCourtyardWc(layout);
  const sliding = gallery || courtyard;
  const officeNook = sliding ? layouts[layout].officeNook : STUDY_OFFICE_NOOK;
  const officePartitions = sliding ? layouts[layout].officePartitions : STUDY_OFFICE_PARTITIONS;
  const southFacingLaundry = layout !== 'previous';
  const basinCenter = (basin.x0 + basin.x1) / 2;
  const laundryX = (laundry.x0 + laundry.x1) / 2;
  const laundryY = (laundry.y0 + laundry.y1) / 2;
  return (
    <g className="heat-study-geometry">
      <defs>
        <pattern id={hatch} width="90" height="90" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width="90" height="90" fill="#dde6eb" /><path d="M0 0V90" stroke="#6f8290" strokeWidth="14" />
        </pattern>
      </defs>
      {!hasOfficeBed(layout) && <Box r={officeNook} fill="#d3deee" data-study="office-nook" />}
      {layout === 'compact' && detail && <g className="heat-office-strip" data-study="additional-office-strip">
        <title>Časť pracovne získaná zúžením priechodu do sprchy</title>
        <Box r={addedOfficeStrip} fill="#b5cbe7" />
        <path d={`M${addedOfficeStrip.x0} ${-addedOfficeStrip.y0}H${addedOfficeStrip.x1}`} stroke="#7794b6" strokeWidth="9" strokeDasharray="40 30" />
        <Label x={(addedOfficeStrip.x0 + addedOfficeStrip.x1) / 2} y={addedOfficeStrip.y0 + 44} fill="#294666" fontSize="124" fontWeight="600">+{addedDepthCm} cm pre pracovňu</Label>
      </g>}
      <g fill="#4058a3" stroke="#2e4079" strokeWidth="8">
        <title>{layout === 'crossShower' ? 'Navrhované priečky a okno v mieste bývalých bočných dverí' : 'Navrhované priečky a zamurovanie bočných dverí'}</title>
        {officePartitions.map((wall, index) => <Box key={index} r={wall} data-study={sliding ? 'office-acoustic-wall' : undefined} />)}
        {partitions.map((wall, index) => <Box key={index} r={wall} data-study="technical-partition" />)}
        {sliding && layouts[layout].hallPartitions.map((wall, index) => <Box key={index} r={wall} data-study="hall-partition" />)}
        {layout === 'crossShower' ? <TechnicalWindowInfill hatchId={hatch} /> : <>
          <Box r={{ ...infill, x1: STUDY_INSULATION_FACE_MM }} data-study="closed-east-door" />
          <Box r={{ ...infill, x0: STUDY_INSULATION_FACE_MM }} fill={`url(#${hatch})`} />
        </>}
      </g>
      {layout === 'straight' && <WalkInShower />}
      {gallery && <GalleryFixtures detail={detail} />}
      {courtyard && <CourtyardFixtures detail={detail && !(layout === 'crossShower' && dimensioned)} variant={layout} />}
      {sliding && <SlidingBathDoor layout={layout} />}
      {hasStorageBed(layout) && <OfficeStorageBed open={furnitureOpen} detail={detail} />}
      {layout === 'niche' && <>
        <OfficeSofa open={furnitureOpen} detail={detail} />
        {furnitureOpen && detail && <Clearance x={OFFICE_SOFA.openMm.x0 + 200}
          y={OFFICE_SOFA.openMm.y0 - OFFICE_SOFA.chairGapMm / 2} length={OFFICE_SOFA.chairGapMm} vertical />}
      </>}
      {sliding && !hasOfficeBed(layout) && detail && <Label className="gallery-acoustic-label" x={hasServiceWall(layout) ? 25100 : 26100} y={hasServiceWall(layout) ? layouts[layout].officeExtension.y1 - 300 : 7290}>
        {hasServiceWall(layout) ? 'Akustická priečka bez rozvodov vody' : 'akustická stena · 187,5 mm'}
      </Label>}
      <g fill="#fcfefd" stroke="#638184" strokeWidth="13">
        {!sliding && <g data-study="bath-vanity">
          <title>Umývadlová skrinka · 1 000 × 450 mm</title>
          <Box r={basin} rx="18" fill="#eadcc9" />
          <rect x={basinCenter - 250} y={-basin.y1 + (layout === 'previous' ? 100 : 70)} width="500" height="280" rx="80" />
          <circle cx={basinCenter} cy={layout === 'previous' ? -basin.y1 + 53 : -basin.y0 - 53} r="24" fill="#638184" stroke="none" />
        </g>}
        {towelRail && <Box r={towelRail} rx="10" fill="#475f65" />}
        {!courtyard && <g data-study="bath-laundry">
          <title>Práčka dole, sušička hore · prístup z kúpeľne</title>
          <Box r={laundry} rx="18" fill="#d5e3e4" />
          <path d={gallery
            ? `M${laundry.x1 - 44} ${-laundry.y1 + 45}V${-laundry.y0 - 45}`
            : `M${laundry.x0 + 38},${southFacingLaundry ? -laundry.y0 - 53 : -laundry.y1 + 53}H${laundry.x1 - 38}`} fill="none" />
        </g>}
      </g>
      {equipment.map(({ label, name, rectMm }) => (
        <g key={label}>
          <title>{name}</title>
          <Box r={rectMm} rx="25" fill="#d9e4da" stroke="#527b68" strokeWidth="13" strokeDasharray="38 20" />
          {detail && (label === 'Rozdeľovač' && rectMm.y1 - rectMm.y0 > rectMm.x1 - rectMm.x0
            ? <g transform={`translate(${(rectMm.x0 + rectMm.x1) / 2} ${-(rectMm.y0 + rectMm.y1) / 2}) rotate(-90)`}>
              <Label className="heat-manifold-label" x={0} y={-32}>{label}</Label>
            </g>
            : <Label className="heat-study-symbol" x={(rectMm.x0 + rectMm.x1) / 2} y={(rectMm.y0 + rectMm.y1) / 2 - 34}>{label}</Label>)}
        </g>
      ))}
      {dhw && <Cylinder detail={detail} tank={dhw} name={layout === 'crossShower' ? CROSSWISE_SHOWER_STUDY.dhw.model : undefined} />}
      {detail && !courtyard && (
        <g className="heat-study-symbol">
          <Label x={laundryX} y={laundryY + 52}>Sušička</Label>
          <Label x={laundryX} y={laundryY - 110}>Práčka</Label>
          {!gallery && <Label x={(STUDY_SHOWER.x0 + STUDY_SHOWER.x1) / 2} y={8435}>Sprcha</Label>}
        </g>
      )}
    </g>
  );
}

const previousNotes = [
  'Priečka sa zalomí pri kúpeľni a pokračuje až k fasáde. Pracovňa tak získa pravý výklenok široký 2,64 m a hlboký 1,19 m.',
  `Práčka a sušička sú nad sebou v pravom rohu pri vstupe. Medzi ich bokom a ľavou stenou je ${numberSk(STUDY_BATH_ENTRY_CLEARANCE_MM)} mm. Umývadlová skrinka 1 000 × 450 mm je na protiľahlej stene pri WC. K sprche pod oknom vedie pás široký ${numberSk(STUDY_BATH_PASSAGE_MM)} mm.`,
  'Vstup je z kuchyne. Prerušované obrysy ukazujú rezervy pre tepelné čerpadlo, rozvody a rekuperáciu.',
];

const recessNotes = [
  `Práčka a sušička stoja nad sebou v nike 740 × 750 mm otvorenej do kúpeľne. Od jej ústia po umývadlovú skrinku je ${numberSk(bathClearance)} mm. K sprche pri okne vedie voľný pás široký ${numberSk(STUDY_BATH_PASSAGE_MM)} mm.`,
  'Misa má vlastný výklenok široký 1 220 mm. Pri dverách a umývadielku sa WC rozšíri na 1 899 mm. Vstup ostáva samostatný z chodby.',
  `Samostatný bojler má v štúdii priemer ${WC_STUDY_DHW.diameterMm} mm a vyhradené miesto 750 × 750 mm. Od tejto rezervy po rekuperáciu je ${numberSk(WC_STUDY_DHW_ACCESS.technicalSideAisleMm)} mm. Vnútorná jednotka TČ má miesto na východnej stene.`,
];

const straightNotes = [
  `Práčka a sušička stoja nad sebou pri stene WC. Umývadlo je šikmo oproti pri pracovni. Pred sprchou pri okne je voľný pás široký ${numberSk(STRAIGHT_STUDY.passageMm)} mm. Popri pevnom skle sa do sprchy vchádza otvorom ${numberSk(STRAIGHT_STUDY.passageMm - STRAIGHT_STUDY.showerScreenMm)} mm.`,
  'WC má obdĺžnikový pôdorys 1 649 × 1 600 mm. Dvere z chodby sa otvárajú pozdĺž steny, umývadielko je napravo od misy.',
  `Samostatný bojler má vyhradený štvorec 750 × 750 mm. Medzi jeho okrajom a rekuperáciou je ${numberSk(STRAIGHT_STUDY.aisleMm)} mm. K vnútornej jednotke tepelného čerpadla sa dá prísť priamo od kuchynských dverí.`,
];

function serviceDescription(key: ServiceLayout) {
  const study = layouts[key];
  const compact = key === 'compact';
  const bathWallY = study.officePartitions[0].y1;
  const routeCm = (study.routeMm.y1 - study.routeMm.y0) / 10;
  return {
    title: 'Umývadlo aj práčka pri WC a technickej',
    comparison: compact ? 'Oproti priechodu širokému 95 cm' : 'Úprava variantu WC pri dvore',
    notes: [
      compact
        ? `Od posuvných dverí ku sprche pri okne vedie rovný pás široký ${routeCm} cm. Za človekom pri umývadle je ${(study.occupiedBasinMm.y0 - bathWallY) / 10} cm a popri mieste na nakladanie práčky ${(study.laundryLoadingMm.y0 - bathWallY) / 10} cm. Svetlá šírka dverí aj vstupu do sprchy je ${study.bathDoorClearMm / 10} cm.`
        : `Umývadlo široké 110 cm je na priečke WC. O kúsok ďalej, už pri stene technickej, sú práčka a sušička nad sebou. Aj počas umývania rúk a nakladania práčky vedie do sprchy pri okne voľný pás široký ${routeCm} cm.`,
      'WC je prístupné prvými dverami z chodby pri kuchyni. Od terasového prahu je to približne 4,6 m.',
      'Do technickej sa vchádza z kuchyne. Vnútri je samostatný bojler, vnútorná jednotka tepelného čerpadla, rozdeľovač aj rekuperácia.',
    ],
    coordination: 'Vedenie odpadov pri WC a technickej je návrh. Prípojné miesta a spád treba porovnať so skutočnými vývodmi v doske.',
  };
}

const rectangleStudy = RECTANGULAR_BATH_STUDY;
const tankStudy = RECESSED_TANK_STUDY;
const crossShowerStudy = CROSSWISE_SHOWER_STUDY;
const cm = (lengthMm: number) => numberSk(lengthMm / 10, 1);

const descriptions = {
  crossShower: {
    title: 'Priečna sprcha pri okne',
    comparison: 'Oproti variantu Bojler vo výklenku',
    notes: [
      `Umývadlo je uprostred ${cm(crossShowerStudy.vanityTopMm.x1 - crossShowerStudy.vanityTopMm.x0)} cm širokej dosky medzi stenou a práčkovou vežou. Pri obsadenom umývadle má vyznačená trasa od dverí do sprchy šírku ${cm(crossShowerStudy.occupiedRouteWidthMm)} cm. Za človekom pri umývadle zostáva ${cm(crossShowerStudy.occupiedAisleMm)} cm, pri nakladaní práčky zostáva za jej obsluhou ${cm(crossShowerStudy.loadingAisleMm)} cm.`,
      `Umývadlo na WC má ${cm(crossShowerStudy.wcBasin.x1 - crossShowerStudy.wcBasin.x0)} × ${cm(crossShowerStudy.wcBasin.y1 - crossShowerStudy.wcBasin.y0)} cm. Je presne oproti kúpeľňovému umývadlu, na druhej strane spoločnej priečky. Od terasových dverí je to na WC približne 4,6 m.`,
      'Bojler stojí v pravom dolnom rohu. VZT je hneď naľavo od neho pri stene sprchy. Pred bojlerom je smerom do stredu miestnosti vyhradených 60 × 80 cm na obsluhu. Z kuchyne sa vchádza pôvodnými dverami.',
    ],
    coordination: `Sprcha má 170 × 110 cm a otvára sa do kúpeľne celou užšou stranou. Okno široké ${cm(crossShowerStudy.showerWindow.widthMm)} cm je v strede protiľahlej obvodovej steny. Po oboch stranách otvoru je ${cm((crossShowerStudy.shower.y1 - crossShowerStudy.shower.y0 - crossShowerStudy.showerWindow.widthMm) / 2)} cm muriva. Pre výber spotrebičov treba porovnať skutočnú hĺbku veže vrátane prípojok so 68 cm v návrhu a servisné odstupy s montážnym listom každej jednotky.`,
  },
  tankBay: {
    title: 'Bojler vo výklenku',
    comparison: 'Oproti obdĺžnikovej kúpeľni',
    notes: [
      `Pri posuvných dverách je ${cm(tankStudy.vanityCabinetMm.x1 - tankStudy.vanityCabinetMm.x0)} cm široká umývadlová skrinka s bočnou odkladacou plochou. Práčková veža je vedľa nej, naľavo od výklenku. Sprcha má vlastné okno a vstup široký ${cm(tankStudy.showerEntryMm.y1 - tankStudy.showerEntryMm.y0)} cm.`,
      `Priečka k technickej miestnosti aj závesná misa sa posunuli o ${cm(tankStudy.wcFloor.x1 - rectangleStudy.wcFloor.x1)} cm doprava. Malé umývadlo je pri pôvodných dverách z chodby.`,
      `Výklenok medzi práčkou a sprchou má vnútorný rozmer ${cm(tankStudy.tankBayFloorMm.x1 - tankStudy.tankBayFloorMm.x0)} × ${cm(tankStudy.tankBayFloorMm.y1 - tankStudy.tankBayFloorMm.y0)} cm. Bojler je pri jeho pravej stene a obsluhuje sa z technickej miestnosti. Rozdeľovač, tepelné čerpadlo a rekuperácia sú v hlavnej časti pri vstupe z kuchyne.`,
    ],
    coordination: `Rozmery sú odvodené zo skice. Medzi ľavým čelom veže a koncom dosky je približne ${cm(tankStudy.laundryFaceGapMm)} cm. Skrinka zasahuje do priestoru potrebného na otvorenie a plnenie práčky. Prekrytie zobrazí tlačidlo „Priestor pred práčkou“.`,
  },
  rectangle: {
    title: 'Obdĺžniková kúpeľňa',
    comparison: 'Oproti kúpeľni s výrezom',
    notes: [
      `Pri dverách je závesná umývadlová skrinka široká ${cm(rectangleStudy.basin.x1 - rectangleStudy.basin.x0)} cm. Ďalej je voľné miesto na uteráky. Práčka a sušička sa otvárajú zboku do tejto medzery. Za osobou pri umývadle zostáva ${cm(rectangleStudy.occupiedAisleMm)} cm. Vstup do sprchy popri murovanej priečke je široký ${cm(rectangleStudy.showerEntryMm.y1 - rectangleStudy.showerEntryMm.y0)} cm.`,
      'Samostatné WC je pri chodbe z dvora. Zväčšilo sa posunutím spoločnej steny s kúpeľňou.',
      'Rovná priečka vedie od chodby až k fasáde. V technickej je pri pôvodnom vstupe z kuchyne miesto pre samostatný bojler, vnútornú jednotku tepelného čerpadla, rozdeľovač a rekuperáciu.',
    ],
    coordination: `Práčková veža má od dvierok po sprchovú priečku vyhradenú hĺbku ${cm(rectangleStudy.laundry.x1 - rectangleStudy.laundry.x0)} cm. Pri výbere spotrebičov treba započítať aj prípojky a dvierka.`,
  },
  niche: {
    title: 'Práčka vo výreze a gauč',
    comparison: 'Oproti variantu s priechodom 80 cm',
    notes: [
      'Pri chodbe lícuje stena kúpeľne so stenou pracovne a dvere sa zasúvajú do puzdra. Práčka so sušičkou využíva pôvodný 36 cm hlboký výrez. Veža má v návrhu hĺbku 68 cm a plní sa zo strany vstupu. Umývadlo široké 110 cm je hneď vedľa sprchy. Pri obsadenom umývadle je za človekom 89 cm a ku sprche vedie súvislý priechod široký 80 cm.',
      'Samostatné WC má vstup z chodby pri kuchyni. Od terasového prahu je to približne 4,6 m.',
      'Úsek priečky pri bojleri je posunutý o 36 cm do technickej. Zalomenie je teraz pri okraji sprchového skla. Vznikla tak súvislá stena pre práčku aj umývadlo. V technickej je zakreslený samostatný bojler, rozdeľovač, vnútorná jednotka TČ a rekuperácia.',
    ],
    coordination: 'Pri výbere spotrebičov treba porovnať ich hĺbku vrátane hadíc so 68 cm vyznačenými vo výkrese. V technickej treba overiť servisné odstupy podľa konkrétneho bojlera a jednotiek.',
  },
  compact: serviceDescription('compact'),
  serviceWall: serviceDescription('serviceWall'),
  courtyard: {
    title: 'WC pri dvore', comparison: 'Oproti variantu Priamo do sprchy',
    notes: [
      'Pri vstupe do kúpeľne je umývadlo po pravej ruke a práčka so sušičkou po ľavej. Rovný pás široký 95 cm vedie od posuvných dverí až do sprchy pri okne. Človek stojaci pri umývadle má vlastné miesto mimo tejto trasy.',
      'Zo dvora vojdeš cez bočné posuvné dvere obývačky. Prvé dvere naľavo z chodby vedú na WC. Misa je otočená k chodbe, malé umývadielko je hneď pri vstupe.',
      'Z kuchyne sa do technickej vchádza pôvodnými dverami. Priestor pre vnútornú jednotku tepelného čerpadla, samostatný bojler, rozdeľovač aj rekuperáciu ostáva rovnaký ako v predošlom variante.',
    ],
    coordination: 'Dvere WC sú v pôvodnom otvore. Misa je otočená na priečku pri technickej, preto treba pred realizáciou porovnať polohu jej nového napojenia s vývodom v doske.',
  },
  gallery: {
    title: 'Priamo do sprchy', comparison: 'Oproti variantu s rovnou priečkou',
    notes: [
      'Od posuvných dverí vedie k sprche pri okne priamy priechod. Pri závesnej skrinke so zrkadlom sa dá stáť mimo neho. V pôdoryse je vyznačený pás široký 950 mm a miesto 700 × 650 mm pre človeka pri umývadle. Práčka a sušička stoja nad sebou pri kuchynskej stene.',
      'Samostatné WC sa otvára z chodby cez bývalé dvere kúpeľne. Nádržka aj umývadielko sú na priečke medzi WC a kúpeľňou.',
      'Dvere z kuchyne majú pôvodný otvor aj smer otvárania. Bojler stojí samostatne a má pred sebou voľný priestor na obsluhu.',
    ],
    coordination: 'Pred výberom tejto dispozície treba zamerať vývod WC a overiť, či sa nový odpad so spádom zmestí nad hotovú dosku. Svetlú šírku posuvných dverí treba potvrdiť podľa vybraného kovania.',
  },
  straight: {
    title: 'Rovná priečka', comparison: 'Oproti variantu s nikou', notes: straightNotes,
    coordination: 'Misa sa oproti hlavnému pôdorysu posúva o 200 mm ku kuchyni. Na hotovej doske treba overiť jej odpad aj odtok sprchy. Servisný priestor a šírku na prenesenie bojlera treba skontrolovať podľa konkrétneho modelu.',
  },
  recess: {
    title: 'WC s nikou', comparison: 'Oproti prvému návrhu TČ', notes: recessNotes,
    coordination: 'Pred realizáciou treba preveriť posun odpadu WC o 340 mm na hotovej doske. Objem bojlera, transport cez kuchynské dvere a potrebný priestor na servis určí vybraný model.',
  },
  previous: {
    title: 'Prvý návrh TČ', comparison: 'Oproti hlavnému návrhu', notes: previousNotes,
    coordination: 'Pred murovaním treba preveriť polohu okna, odtok sprchy, prípojky práčky v kúpeľni a napojenie zalomenej priečky.',
  },
};

export function HeatPumpStudy() {
  const [proposal, setProposal] = useState<Exclude<HeatPumpLayout, 'compact'> | 'base'>('crossShower');
  const [serviceLayout, setServiceLayout] = useState<ServiceLayout>('compact');
  const variant = proposal === 'serviceWall' ? serviceLayout : proposal;
  const service = hasServiceWall(variant) ? layouts[variant] : null;
  const [detail, setDetail] = useState(true);
  const [showUse, setShowUse] = useState(true);
  const [showRectangleUse, setShowRectangleUse] = useState(false);
  const [showTankBayUse, setShowTankBayUse] = useState(false);
  const [crossShowerUse, setCrossShowerUse] = useState<'off' | 'basin' | 'loading'>('off');
  const useVisible = variant === 'crossShower' ? crossShowerUse !== 'off' : variant === 'tankBay' ? showTankBayUse : variant === 'rectangle' ? showRectangleUse : showUse;
  const setUseVisible = variant === 'tankBay' ? setShowTankBayUse : variant === 'rectangle' ? setShowRectangleUse : setShowUse;
  const [storageOpen, setStorageOpen] = useState(false);
  const [sofaOpen, setSofaOpen] = useState(false);
  const [dimensionMode, setDimensionMode] = useState<DimensionMode>('off');
  const proposed = variant !== 'base';
  const courtyard = hasCourtyardWc(variant);
  const sliding = courtyard || variant === 'gallery';
  const coreLayout = sliding || variant === 'recess' || variant === 'straight';
  const layout = proposed ? layouts[variant] : null;
  const description = proposed ? descriptions[variant] : null;
  const visibleDimensionMode = proposed && detail ? dimensionMode : 'off';
  const dimensioned = visibleDimensionMode !== 'off';
  const coreDetail = coreLayout && detail && !dimensioned;
  const normalBounds = variant === 'tankBay' || variant === 'crossShower' ? tankBayBounds : service ? serviceWallBounds : variant === 'courtyard' ? courtyardBounds : variant === 'gallery' ? galleryBounds : coreBounds;
  const bounds = dimensioned ? dimensionBounds : coreDetail ? normalBounds : detail ? detailBounds : PLAN_FULL_BOUNDS;
  const showGardenRoute = !dimensioned && (variant === 'crossShower' || variant === 'courtyard' || hasServiceWall(variant) && !detail);
  const passage = variant === 'straight' ? STRAIGHT_STUDY.passageMm : STUDY_BATH_PASSAGE_MM;
  const aisle = sliding ? layouts[variant].aisleMm : variant === 'straight' ? STRAIGHT_STUDY.aisleMm : WC_STUDY_DHW_ACCESS.technicalSideAisleMm;
  const width = bounds.x1 - bounds.x0;
  const height = bounds.y1 - bounds.y0;
  const viewBox = `${bounds.x0} ${-bounds.y1} ${width} ${height}`;

  return (
    <div className="heat-study-layout">
      <section className="heat-study-board" aria-label="Porovnanie pôdorysov">
        <div className="heat-study-controls">
          <div role="group" aria-label="Variant pôdorysu">
            {(['crossShower', 'tankBay', 'rectangle', 'niche', 'serviceWall', 'courtyard', 'gallery', 'straight', 'recess', 'previous'] as const).map(key =>
              <button key={key} type="button" aria-pressed={proposal === key} onClick={() => setProposal(key)}>{descriptions[key].title}</button>)}
            <button type="button" aria-pressed={!proposed} onClick={() => setProposal('base')}>Pôvodný C/B/B</button>
          </div>
          {proposal === 'serviceWall' && <div role="group" aria-label="Šírka priechodu do sprchy">
            {(['compact', 'serviceWall'] as const).map(key => {
              const route = layouts[key].routeMm;
              return <button key={key} type="button" aria-pressed={variant === key} onClick={() => setServiceLayout(key)}>
                Priechod {(route.y1 - route.y0) / 10} cm
              </button>;
            })}
          </div>}
          <div role="group" aria-label="Rozsah pôdorysu">
            <button type="button" aria-pressed={detail} onClick={() => setDetail(true)}>Detail</button>
            <button type="button" aria-pressed={!detail} onClick={() => setDetail(false)}>Celý dom</button>
          </div>
          {proposed && detail && (
            <div role="group" aria-label="Zobrazené kóty">
              <button type="button" aria-pressed={dimensionMode === 'off'} onClick={() => setDimensionMode('off')}>Dispozícia</button>
              <button type="button" aria-pressed={dimensionMode === 'walls'} onClick={() => setDimensionMode('walls')}>Steny</button>
              <button type="button" aria-pressed={dimensionMode === 'openings'} onClick={() => setDimensionMode('openings')}>Otvory</button>
            </div>
          )}
          {hasStorageBed(variant) && !dimensioned && <div role="group" aria-label="Úložná posteľ v pracovni">
            <button type="button" aria-pressed={storageOpen} onClick={() => setStorageOpen(value => !value)}>
              {storageOpen ? 'Zasunúť zásuvku a stolík' : 'Vysunúť zásuvku a stolík'}
            </button>
          </div>}
          {variant === 'niche' && !dimensioned && <div role="group" aria-label="Rozloženie gauča v pracovni">
            <button type="button" aria-pressed={!sofaOpen} onClick={() => setSofaOpen(false)}>Gauč</button>
            <button type="button" aria-pressed={sofaOpen} onClick={() => setSofaOpen(true)}>Rozložená posteľ</button>
          </div>}
          {coreDetail && sliding && <div role="group" aria-label="Simulácia používania">
            {variant === 'crossShower' ? (['basin', 'loading'] as const).map(mode =>
              <button type="button" key={mode} aria-pressed={crossShowerUse === mode}
                onClick={() => setCrossShowerUse(value => value === mode ? 'off' : mode)}>
                {mode === 'basin' ? 'Obsadené umývadlo' : 'Nakladanie práčky'}
              </button>)
              : <button type="button" aria-pressed={useVisible} onClick={() => setUseVisible(value => !value)}>{variant === 'tankBay' ? 'Priestor pred práčkou' : service ? 'Umývadlo a práčka v prevádzke' : 'Obsadené umývadlo'}</button>}
          </div>}
        </div>
        <figure className={`heat-study-figure${proposed ? ' heat-study-proposed' : ''}`} data-variant={variant}>
          <div className="heat-study-drawing" data-dimensioned={dimensioned}
            role={dimensioned ? 'region' : undefined} aria-label={dimensioned ? 'Posúvateľný pôdorys' : undefined}
            tabIndex={dimensioned ? 0 : undefined}>
            <svg viewBox={viewBox} width={width} height={height} data-view={detail ? 'detail' : 'whole'} role="img"
              aria-label={`${detail ? 'Východné krídlo' : 'Celý pôdorys domu'} · ${description?.title ?? 'pôvodný C/B/B'}${dimensioned ? (visibleDimensionMode === 'walls' ? ' · kóty stien v mm' : ' · kóty otvorov v mm') : ''}`}>
              <PlanGeometry layers={layers} details={detail} overhead={false} selectedId={null} componentId={null}
                roomId="" labels={!(coreLayout && detail)} dimensions={!detail} unitsPerPixel={detail ? 15 : 24} clipRect={bounds}
                livingLayout={ACTIVE_DESIGN.livingLayout} heatingLayout={ACTIVE_DESIGN.heatingLayout}
                drawing={layout && proposed
                  ? { rooms: layout.rooms, roomFills, hideMesh: layout.hideMesh, meshOffsetsXMm: layout.meshOffsetsX,
                    meshOverrides: variant === 'crossShower' ? CROSS_SHOWER_WINDOW_MESH_OVERRIDES : hasStorageBed(variant) ? OFFICE_WINDOW_MESH_OVERRIDES : FORMER_CORE_MESHES,
                    doors: sliding ? swingDoors[variant] : undefined,
                    meshOffsetsYMm: layout.meshOffsetsY, overlay: <ProposedGeometry detail={detail} dimensioned={dimensioned} layout={variant} furnitureOpen={!dimensioned && (hasStorageBed(variant) ? storageOpen : sofaOpen)} /> }
                  : { rooms: STUDY_BASE_ROOMS, meshOffsetsXMm: FORMER_BASIN_OFFSET, meshOverrides: FORMER_CORE_MESHES }} />
              {showGardenRoute && <GardenRoute />}
              {coreDetail && sliding && useVisible && (courtyard ? <CourtyardUse variant={variant} loadingActive={variant !== 'crossShower' || crossShowerUse === 'loading'} /> : <GalleryUse />)}
              {coreDetail && (variant === 'rectangle' || variant === 'tankBay') && <>
                {variant === 'rectangle' && <WindowShiftMark />}
                <ShowerPartitionLabel showUse={useVisible} layout={variant} />
              </>}
              {coreLayout && detail && <CoreLabels dimensions={dimensioned} layout={variant} showUse={coreDetail && useVisible} />}
              {coreDetail && layout?.dhw && <>
                <Label x={26480} y={10905} className="heat-approach-label">z kuchyne</Label>
                {variant === 'recess' && <Clearance x={24480} y={WC_STUDY_BASIN.y1 + bathClearance / 2} length={bathClearance} vertical />}
                {variant === 'straight' && <Clearance x={STRAIGHT_STUDY.shower.x0 + 195}
                  y={STRAIGHT_STUDY.shower.y1 - (passage - STRAIGHT_STUDY.showerScreenMm) / 2} length={passage - STRAIGHT_STUDY.showerScreenMm} vertical />}
                {!sliding && <Clearance x={25420} y={STRAIGHT_STUDY.bathEast.y0 + passage / 2} length={passage} vertical />}
                {!hasOfficeBed(variant) && <Clearance x={layout.dhw.reserveMm.x1 + aisle / 2} y={layout.dhw.centerMm.y} length={aisle} />}
              </>}
              {detail && !coreDetail && <Label x={25050} y={dimensioned ? 2300 : 2720} className="heat-study-street">ULICA</Label>}
              {dimensioned && proposed && <StudyDimensions mode={visibleDimensionMode} variant={variant} />}
            </svg>
          </div>
          <figcaption>
            {dimensioned ? <>
              <span>Kóty medzi vnútornými lícami v mm{visibleDimensionMode === 'openings' && <> · <strong>šírky stavebných otvorov</strong>{service && ' · v kúpeľni aj svetlé šírky vstupov'}</>}</span>
              <span className="heat-study-scroll-hint">Posuň pôdorys do strany</span>
            </> : sliding && (coreDetail || showGardenRoute)
              ? <>{showGardenRoute && <><span className="heat-study-sample courtyard-path" /> Zo dvora na WC</>}
                {coreDetail && useVisible && variant === 'tankBay' && <><span className="heat-study-sample tank-conflict" /> Prekrytie priestoru pred práčkou so skrinkou</>}
                {coreDetail && useVisible && variant !== 'tankBay' && <><span className={`heat-study-sample ${variant === 'rectangle' ? 'rect-clearance' : 'gallery-path'}`} /> {variant === 'rectangle' ? 'Priechod za človekom' : 'Prechod do sprchy'} <span className="heat-study-sample gallery-user" /> Osoba pri umývadle {service && (variant !== 'crossShower' || crossShowerUse === 'loading') && <><span className="heat-study-sample laundry-user" /> Miesto pred práčkou</>}</>}
                <span className="heat-study-sample gallery-party" /> Akustická stena pracovne</>
              : proposed ? <><span className="heat-study-sample" /> Upravené priečky a zamurovaný otvor</> : 'Hlavný návrh C/B/B s kotlom'}
          </figcaption>
        </figure>
      </section>
      <aside className="heat-study-summary" aria-label="Zmeny miestností">
        {service && <div className="heat-study-walk heat-study-office">
          <h2>Pracovňa</h2>
          <p><strong>{m2(service.rooms.find(room => room.number === '1.04')!.area)}</strong></p>
          <small>{hasStorageBed(variant) ? `Bočné okno je o ${cm(OFFICE_WINDOW.shiftMm)} cm bližšie k čelu postele. Kľučka je pri okraji postele, odkiaľ na ňu dosiahneš z podlahy.` : variant === 'niche' ? 'Pri stene kúpeľne je trojmiestny gauč široký 200 cm. Po rozložení má lôžko 140 × 200 cm.' : variant === 'compact'
            ? `Posun priečky o ${addedDepthCm} cm po celej šírke izby pridal ${m2(service.officeGain - SERVICE_WALL_STUDY.officeGain)} oproti variantu s priechodom 95 cm.`
            : 'Pozdĺž celej steny pri kúpeľni pribudol pás hlboký 71 cm oproti pôvodnému návrhu C/B/B.'}</small>
        </div>}
        {hasStorageBed(variant) && <section className="heat-study-room">
          <h3>Úložná posteľ v rohu pracovne</h3>
          <p>{OFFICE_STORAGE_BED.name} má rám 204,5 × 125 cm a lôžko 200 × 120 cm. Dlhá zástena je pri kúpeľni, čelo pri pravej obvodovej stene. Zásuvka a nočný stolík sa vysúvajú smerom do izby. Od rámu postele po skriňu pri okne je {numberSk(OFFICE_STORAGE_BED.cabinetGapMm / 10)} cm. Pri plnom vysunutí zásuvky vychádza rezerva pri rohu skrine približne {numberSk(OFFICE_STORAGE_BED.drawerCabinetGapMm / 10)} cm.</p>
          <p className="heat-cylinder-reference"><a href={OFFICE_STORAGE_BED.sourceUrl}>Rozmery a vyhotovenie podľa ASKO</a></p>
        </section>}
        {variant === 'niche' && <section className="heat-study-room">
          <h3>Rozkladací gauč</h3>
          <p>Gauč {OFFICE_SOFA.name} má v zloženom stave hĺbku 97 cm. Za operadlom je miesto na rozloženie. Medzi posteľou a zakreslenou stoličkou je {numberSk(OFFICE_SOFA.chairGapMm / 10, 1)} cm. K bočnému oknu sa pristupuje spredu, popri stole.</p>
          <p className="heat-cylinder-reference"><a href={OFFICE_SOFA.sourceUrl}>Rozmery gauča podľa výrobcu</a></p>
        </section>}
        {variant === 'courtyard' && <div className="heat-study-walk">
          <h2>Zo dvora na WC</h2>
          <p><strong>{numberSk(gardenWalkM, 1)} m</strong><span>predtým {numberSk(previousGardenWalkM, 1)} m</span></p>
          <small>Dĺžka trasy v modeli od terasového prahu po stred dverí WC.</small>
        </div>}
        <h2>{description?.comparison ?? 'Hlavný návrh C/B/B'}</h2>
        {layout && description ? layout.areas.map(({ id, name, original, proposed }, index) => (
          <section key={id} className="heat-study-room">
            <h3>{name}</h3>
            <p className="heat-study-area">{m2(original) !== m2(proposed) && <>{m2(original)} <span aria-hidden="true">→</span></>}<strong>{m2(proposed)}</strong></p>
            <p>{description.notes[index]}</p>
            {variant === 'crossShower' && id === 'ROOM-1-07' && <p className="heat-cylinder-reference">
              {crossShowerStudy.dhw.model} ({crossShowerStudy.dhw.manufacturerCode}) má priemer {cm(crossShowerStudy.dhw.diameterMm)} cm, výšku {cm(crossShowerStudy.dhw.heightMm)} cm a objem {crossShowerStudy.dhw.capacityL} l.{' '}
              <a href="https://www.dzd.cz/ohrivace-a-zasobniky-teple-vody/neprimotopne/neprimotopny-zasobnik-okc-ntr-hv">Technické údaje výrobcu</a>
            </p>}
            {coreLayout && variant !== 'crossShower' && id === 'ROOM-1-07' && <p className="heat-cylinder-reference">
              Pre mierku má zásobník Dražice OKC 250 NTR/HP priemer 584 mm.{' '}
              <a href="https://www.dzd.cz/ohrivace-a-zasobniky-teple-vody/neprimotopne/neprimotopny-zasobnik-okc-ntr-hp">Rozmery výrobcu</a>
            </p>}
          </section>
        )) : STUDY_BASE_ROOMS.filter(room => ['1.04', '1.05', '1.06', '1.07'].includes(room.number)).map(room => (
          <section key={room.id} className="heat-study-room"><h3>{room.name}</h3><p className="heat-study-area"><strong>{m2(room.area)}</strong></p></section>
        ))}
        {sliding && <section className="heat-study-room">
          <h3>Hluk pri pracovni</h3>
          <p>{variant === 'crossShower' ? 'Prípojky umývadla a práčkovej veže vedú na strane WC. Sprchová hlavica a batéria sú na spoločnej priečke s technickou miestnosťou. V podlahe pri tejto priečke je aj líniový žľab. Priečka za posteľou v pracovni je navrhnutá bez rozvodov vody.' : variant === 'tankBay' ? 'Umývadlo a práčková veža sú pri WC. Bojler a sprchová batéria sú na strane technickej miestnosti. Priečka pri posteli je bez rozvodov vody.' : variant === 'rectangle' ? 'Prípojky umývadla sú pri WC. Práčka so sušičkou a sprchová batéria sú na strane technickej miestnosti. Stena za posteľou ostáva bez vodovodných a odpadových rozvodov.' : variant === 'niche' ? 'Práčka a jej prípojky sú pri WC. Umývadlo, batéria a odtok sprchy sú na strane technickej. Priečku medzi kúpeľňou a pracovňou navrhujem bez rozvodov vody a odpadu.' : service ? `Od kúpeľňového líca priečky pracovne je po najbližší okraj umývadlovej skrinky ${(service.basin.y0 - service.officePartitions[0].y1) / 10} cm a po práčku ${(service.laundry.y0 - service.officePartitions[0].y1) / 10} cm. Prívod a odpad umývadla navrhujem viesť pri WC, prípojky práčky a sprchy na strane technickej.` : variant === 'courtyard' ? 'Práčka stojí pri stene WC a batéria sprchy je na strane technickej. Pri umývadle navrhujem rozvody viesť v zadnej časti skrinky a uchytiť ich nezávisle od akustickej priečky pracovne.' : 'Práčka je pri kuchyni, batéria a žľab sprchy pri technickej. Pri stene pracovne navrhujem zachovať akustickú skladbu H200 a potrubie upevniť na iné priečky cez izolované objímky.'}</p>
          <p className="heat-cylinder-reference"><a href="https://www.geberit.co.uk/_assets/local-media/literature/installation-guides/geberit-flowfit-installation-guide.pdf">Technický podklad k uloženiu potrubia</a></p>
        </section>}
        {description && <p className="heat-study-coordination">{description.coordination}</p>}
        {variant === 'crossShower' && <section className="heat-study-room">
          <h3>Okno namiesto vonkajších dverí</h3>
          <p>V osi bývalých dverí je rovnaké okno ako v sprche, široké 60 cm a vysoké 75 cm. Parapet je 175 cm nad podlahou. Horná hrana otvoru vychádza do výšky 250 cm, o 25 cm nad pôvodný dverný otvor. Túto výšku treba zohľadniť v návrhu prekladu.</p>
        </section>}
        {variant === 'crossShower' && <section className="heat-study-room">
          <h3>Vnesenie bojlera</h3>
          <p>Pri otvorení dverí z kuchyne na 90° vychádza v modeli svetlá šírka 66 cm. Pre samotný zásobník s priemerom 52,4 cm to dáva spolu 13,6 cm rezervy. Pred objednaním treba porovnať výkon jeho výmenníka pri pracovnej teplote konkrétneho tepelného čerpadla s požiadavkami na ohrev vody.</p>
        </section>}
        {proposed && <p className="heat-study-gain">Pracovňa oproti C/B/B <strong>+{m2(sliding ? layouts[variant].officeGain : STUDY_NOOK_AREA)}</strong></p>}
      </aside>
    </div>
  );
}
