/**
 * Switchable arrangements of the living/dining zone in room 1.03.
 *
 * Variant A is the client concept of 23. 8. 2026. The current 3D preview
 * defaults to B, following the client's sketch of 11. 9. 2026: the TV wall
 * moves onto the solid part of the garden gable, the L sofa turns its back to
 * the kitchen, the dining table stands along the west wall and the tapered
 * stove sits in the north-west corner beside the fixed glazing. The kitchen,
 * peninsula and east return are shared by both variants; since 11. 9. 2026 the
 * peninsula worktop edge sits at 13 800 (flush with the terrace-door reveal)
 * and both variants seat six at a 2 000 × 900 mm table. All values are plan
 * millimetres in the house frame (x east, y toward the garden).
 */
import { TABLES } from './salon/tables';
import { SCENE_CENTER_MM } from './twin-render-frame';
import { KYLIE, kylieFootprint } from "./kylie-xtra";
import { LIVING_GABLE } from "./living-gable";
import { K1 } from "./kylie-masonry";
import { K1_PLAN } from "./kylie-plan";
import { HOUSE as SOURCE_HOUSE, SOURCES, type Point2Mm } from "./twin-site";
import {
  FIREPLACE_STOVE,
  KITCHEN_RUN as SOURCE_KITCHEN_RUN,
  LIVING_DINING_FITOUT,
  type FireplaceStove,
  type CornerStove,
  type LivingDiningFitout,
  type RectMm,
} from "./twin-interior-baseline";
// The active model's kitchen run follows the 300 mm load-bearing kitchen wall (12. 9. 2026).
import { INTERIOR_DOORS, INTERIOR_ROOMS, KITCHEN_BEARING_WALL, KITCHEN_BEARING_WALL_EAST, KITCHEN_DESIGN, KITCHEN_ISLAND, KITCHEN_RUN } from "./twin-interior";
import { SERVICE_CORE_REVISION } from "./technical-design";

export type LivingLayoutId = "A" | "B";

export type CoffeeTableSpec = {
  readonly centerMm:Point2Mm;
  readonly widthMm:number;
  readonly depthMm:number;
  readonly topElevationM:number;
  readonly top:"TRAVERTINE"|"SMOKED_OAK";
} | {
  readonly centerMm: Point2Mm;
  /** Base cylinder diameter and the plan scaling that turns it into an oval. */
  readonly diameterM: number;
  readonly scaleX: number;
  readonly scaleZ: number;
  readonly topElevationM: number;
  readonly pedestalDiameterM: number;
  readonly top: "LIMESTONE" | "OAK";
}

export interface LivingLayout {
  readonly id: LivingLayoutId;
  readonly sourceId: string;
  /** Short name for the switch. */
  readonly label: string;
  /** One-sentence description shown under the switch. */
  readonly summary: string;
  readonly fitout: LivingDiningFitout;
  readonly stove: FireplaceStove;
  readonly rugRectMm: RectMm;
  readonly coffeeTables: readonly CoffeeTableSpec[];
  /** Single walk-collision envelope around both coffee tables. */
  readonly coffeeTableGuardRectMm: RectMm;
  /** Dimensional reasoning shown in the room guide ("Prečo je to takto"). */
  readonly notes: readonly string[];
}

export const DEFAULT_LIVING_LAYOUT_ID: LivingLayoutId = "A";

export function normalizeLivingLayout(value: string | null | undefined): LivingLayoutId {
  return value?.toUpperCase() === "B" ? "B" : "A";
}

/** The complete roof penetration follows the same stove as the interior. */
export function houseFluesForLiving(layout: LivingLayoutId) {
  const stove = LIVING_LAYOUTS[layout].stove;
  return SOURCE_HOUSE.flues.map(flue => ({
    ...flue,
    id: stove.flue.id,
    sourceId: stove.sourceId,
    centerMm: stove.centerMm,
    outerDiameterMm: stove.flue.outerDiameterMm,
    baseElevationMm: stove.flue.startElevationMm,
    terminationElevationMm: stove.flue.terminationElevationMm,
  }));
}

/** A safe arrival in B's kitchen-side aisle, outside the relocated sofa. */
export function livingWalkArrival(layout: LivingLayoutId) {
  if (layout !== 'B') return null;
  const {sofa, tvWall} = LIVING_LAYOUTS[layout].fitout;
  return {
    standing: {x: sofa.mainRectMm.x0 - 750, y: sofa.mainRectMm.y0 - 400},
    look: {x: (tvWall.rectMm.x0 + tvWall.rectMm.x1) / 2, y: tvWall.rectMm.y0},
  };
}

/** Plan rectangle of the dining table derived from its centre, axis and size. */
export function diningTableRectMm(dining: LivingDiningFitout["dining"]): RectMm {
  const [sizeX, sizeY] =
    dining.axis === "X"
      ? [dining.tableLengthMm, dining.tableDepthMm]
      : [dining.tableDepthMm, dining.tableLengthMm];
  return {
    x0: dining.tableCenterMm.x - sizeX / 2,
    x1: dining.tableCenterMm.x + sizeX / 2,
    y0: dining.tableCenterMm.y - sizeY / 2,
    y1: dining.tableCenterMm.y + sizeY / 2,
  };
}

/** Plan rectangle of a dining chair seat for its facing. */
export function diningChairSeatRectMm(
  dining: LivingDiningFitout["dining"],
  chair: LivingDiningFitout["dining"]["chairs"][number],
): RectMm {
  const alongX = chair.facing === "NORTH" || chair.facing === "SOUTH";
  const sizeX = alongX ? dining.chairSeatWidthMm : dining.chairSeatDepthMm;
  const sizeY = alongX ? dining.chairSeatDepthMm : dining.chairSeatWidthMm;
  return {
    x0: chair.centerMm.x - sizeX / 2,
    x1: chair.centerMm.x + sizeX / 2,
    y0: chair.centerMm.y - sizeY / 2,
    y1: chair.centerMm.y + sizeY / 2,
  };
}

/** Plan bounding box of an oval coffee table. */
export function coffeeTableRectMm(table: CoffeeTableSpec): RectMm {
  const halfX = ("widthMm" in table ? table.widthMm : table.diameterM * table.scaleX * 1000) / 2;
  const halfY = ("depthMm" in table ? table.depthMm : table.diameterM * table.scaleZ * 1000) / 2;
  return {
    x0: table.centerMm.x - halfX,
    x1: table.centerMm.x + halfX,
    y0: table.centerMm.y - halfY,
    y1: table.centerMm.y + halfY,
  };
}

/**
 * Variant B fit-out. The main sofa module faces the garden gable, so the
 * cushion layout is the variant A module turned a quarter clockwise; the
 * chaise keeps its 1 100 × 2 750 mm size and now runs north along the east
 * wall. With the peninsula worktop edge at 13 800 the sofa back stands at
 * 14 600 (an 800 mm walkway) and 200 mm off the east wall; the screen bay
 * follows the sofa axis. The six-seat table stands north–south by the west wall.
 */
export const ARCHIVED_LIVING_DINING_FITOUT_B: LivingDiningFitout = Object.freeze({
  id: "LIVING-DINING-FITOUT-B-2026-09-11",
  sourceId: SOURCES.clientLivingVariantB20260911.id,
  status: "CLIENT_DESIGN_CONCEPT",
  tvWall: {
    // Solid larch-clad gable wall runs 24 040–27 540; the cabinet leaves a
    // 100 mm reveal beside the fixed pane and meets the east wall.
    rectMm: { x0: 24140, y0: 18598, x1: 27541, y1: 19035 },
    facing: "SOUTH" as const,
    heightMm: 2600,
    centralBayMm: [24741, 27041] as const,
    towerLabels: ["pri presklení terasy", "pri východnej stene"] as const,
    tv: LIVING_DINING_FITOUT.tvWall.tv,
  },
  sofa: {
    mainRectMm: { x0: 24441, y0: 14600, x1: 27341, y1: 15830 },
    chaiseRectMm: { x0: 26241, y0: 14600, x1: 27341, y1: 17350 },
    facing: "NORTH" as const,
    seatHeightMm: LIVING_DINING_FITOUT.sofa.seatHeightMm,
  },
  dining: {
    tableCenterMm: { x: 22950, y: 16400 },
    axis: "Y" as const,
    tableLengthMm: LIVING_DINING_FITOUT.dining.tableLengthMm,
    tableDepthMm: LIVING_DINING_FITOUT.dining.tableDepthMm,
    tableHeightMm: LIVING_DINING_FITOUT.dining.tableHeightMm,
    chairSeatWidthMm: LIVING_DINING_FITOUT.dining.chairSeatWidthMm,
    chairSeatDepthMm: LIVING_DINING_FITOUT.dining.chairSeatDepthMm,
    // Chair centres sit 100 mm inside the table edge (330 mm tuck) at a 650 mm pitch.
    chairs: [
      { id: "DINING-CHAIR-W1", centerMm: { x: 22600, y: 15750 }, facing: "EAST" as const },
      { id: "DINING-CHAIR-W2", centerMm: { x: 22600, y: 16400 }, facing: "EAST" as const },
      { id: "DINING-CHAIR-W3", centerMm: { x: 22600, y: 17050 }, facing: "EAST" as const },
      { id: "DINING-CHAIR-E1", centerMm: { x: 23300, y: 15750 }, facing: "WEST" as const },
      { id: "DINING-CHAIR-E2", centerMm: { x: 23300, y: 16400 }, facing: "WEST" as const },
      { id: "DINING-CHAIR-E3", centerMm: { x: 23300, y: 17050 }, facing: "WEST" as const },
    ],
  },
});

// The TV centreline stays on the sofa. Only the tower at the glazing grows.
// Move the whole dining group with the stove to maintain its hearth clearance.
const { tvWall, dining } = ARCHIVED_LIVING_DINING_FITOUT_B;
const towardKitchen = ({x,y}: Point2Mm) => ({x, y:y-(K1.finish.depth-K1.shaft.width)});
export const LIVING_DINING_FITOUT_B: LivingDiningFitout = Object.freeze({
  ...ARCHIVED_LIVING_DINING_FITOUT_B,
  sourceId: SOURCES.clientKylieGableR25.id,
  tvWall: {
    ...tvWall,
    rectMm: {...tvWall.rectMm, x0:LIVING_GABLE.eastJambX, y0:K1_PLAN.finish.y0},
  },
  dining: {
    ...dining,
    tableCenterMm: towardKitchen(dining.tableCenterMm),
    chairs: dining.chairs.map(chair => ({...chair, centerMm:towardKitchen(chair.centerMm)})),
  },
});

/** R22 retains the existing vertical pipe. Its axis, not the centre of
 * the tapered casing, is the placement datum in all three renderers. */
export const FIREPLACE_STOVE_B: CornerStove = Object.freeze({
  shape: "KYLIE_XTRA" as const,
  product: KYLIE,
  id: "FIREPLACE-STOVE-B-KYLIE-XTRA",
  sourceId: SOURCES.clientKylieXtra20261220.id,
  status: "CLIENT_DESIGN_CONCEPT" as const,
  roomId: "ROOM-1-03" as const,
  facing: "SOUTH_EAST" as const,
  facingAngleDeg: KYLIE.facingAngleDeg,
  centerMm: KYLIE.axis,
  footprintMm: kylieFootprint,
  bodyHeightMm: KYLIE.height,
  flue: {
    id: "FLUE-LIVING-103-B" as const,
    outerDiameterMm: KYLIE.pipe.diameter,
    startElevationMm: KYLIE.pipe.start,
    terminationElevationMm: KYLIE.pipe.end,
    roofFace: "WING_INNER" as const,
  },
});

/** Current C/B/B placement. The straight assembly stays the renderer's
 * unshifted datum and is still used by the earlier living-room studies. */
export const MASONRY_STOVE_B = {
  ...FIREPLACE_STOVE_B,
  sourceId: SOURCES.clientKylieGableR25.id,
  id: `${FIREPLACE_STOVE_B.id}-K1`,
  centerMm: K1_PLAN.stove,
  footprintMm: K1_PLAN.footprint,
  product: {
    ...KYLIE, axis: K1_PLAN.stove,
    pipe: { diameter: K1.stove.bore, start: K1.stove.z, end: K1.elbow.height },
  },
  system: K1.system,
  finishMm: K1_PLAN.finish,
  hatchMm: K1_PLAN.hatch,
  elbow: K1.elbow,
  flue: {
    id: `${FIREPLACE_STOVE_B.flue.id}-K1`,
    centerMm: K1_PLAN.shaft,
    widthMm: K1.shaft.width,
    linerWidthMm: K1.shaft.liner,
    baseElevationMm: 0,
    terminationElevationMm: K1.shaft.top,
    roofFace: FIREPLACE_STOVE_B.flue.roofFace,
  },
} as const;

export const MASONRY_STOVE_NOTE = `Kachle ${KYLIE.label} stoja šikmo k sedačke. Dymovod Ø${K1.stove.bore} mm vedie cez koleno do murovaného komína K1 (${K1.system}). Teleso ${K1.shaft.width} × ${K1.shaft.width} mm má prieduch ${K1.shaft.liner} × ${K1.shaft.liner} mm. Obostavba ${K1.finish.width} × ${K1.finish.depth} mm siaha po ľavé ostenie. Jej čelo lícuje s TV skrinkou na opačnej strane okna. Čistiace dvierka sa otvárajú z terasy.`;
export const STRAIGHT_STOVE_NOTE = "Austroflamm Kylie Xtra 2.0 stoja pri pevnom presklení. Dvierka smerujú šikmo k sedačke. Nad horným vývodom Ø130 mm je navrhnutý priamy prechod na pôvodný zvislý dymovod Ø150 mm bez kolena. Os prestupu zostáva na X 21 853 a Y 18 620 mm.";

const mm = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
/** Worktop edge of the peninsula on the living-room side (11. 9. 2026: flush with the terrace-door reveal). */
export const PENINSULA_WORKTOP_EDGE_YMM = KITCHEN_RUN.peninsulaRectMm.y1 + KITCHEN_RUN.peninsulaOverhangMm;
const islandTop=KITCHEN_ISLAND.worktopRectMm;
const kitchenNote = (stack: boolean) => `Samostatný kuchynský ostrovček má pracovnú dosku ${mm(islandTop.x1-islandTop.x0)} × ${mm(islandTop.y1-islandTop.y0)} mm vo výške ${KITCHEN_RUN.counterHeightMm} mm. Jeho pravá hotová hrana lícuje s koncom pracovnej dosky linky oproti. Medzi ostrovčekom a plnou bočnou linkou zostáva ${mm(KITCHEN_ISLAND.sidePassageMm)} mm široký priechod. Pred zadnou linkou zostáva ${mm(KITCHEN_ISLAND.workAisleMm)} mm medzi doskami (${mm(KITCHEN_RUN.peninsulaRectMm.y0-KITCHEN_RUN.rectMm.y1)} mm medzi korpusmi). Drez 600 × 400 mm je na ostrovčeku, umývačka v krajnom východnom module smerom k malému oknu EAST-04. Od drezu ju oddeľuje zásuvková skrinka 600 mm; otvára sa do pracovnej uličky. Napravo od drezu je ${mm(KITCHEN_ISLAND.preparationWidthMm)} mm súvislej prípravnej plochy. Indukcia 800 mm je v nike pri stene, odsávač 880 mm v horných skrinkách, bez komína pod katedrálovým stropom. ${stack ? `V stĺpe vedľa chladničky zostávajú dve zásuvky. Rúra so zasúvacími dvierkami začína ${mm(KITCHEN_DESIGN.oven.bottomMm)} mm nad podlahou a nad ňou je od výšky ${mm(KITCHEN_DESIGN.microwave.bottomMm)} mm vstavaná mikrovlnka.` : "Vedľa chladničky je rúra so zasúvacími dvierkami vo výške 850–1 445 mm nad tromi zásuvkami."} Všetky kuchynské čelá sú z prírodného dubu; pracovné dosky a obklad niky majú čierny saténový povrch. Zo strany obývačky má ostrovček plytké uzavreté úložisko 260 mm. Pracovnú plochu osvetľuje štíhla línia nad ostrovčekom a svetlo pod skrinkami. Hrana smerom k obývačke (${mm(PENINSULA_WORKTOP_EDGE_YMM)} mm) naďalej lícuje s ostením terasových dverí do dvora. Bočná linka pod oknom EAST-04 zostáva v pôvodnej plnej dĺžke; jej doska končí na tej istej línii smerom k obývačke ako ostrovček. Pod parapetom pokračuje doska bez obkladu.`;
/** 12. 9. 2026: the kitchen's back wall carries the ring beam and the roof frames of the cathedral ceiling; both living layouts share it. */
const TECH_DOOR = INTERIOR_DOORS.find((door) => door.id === "DOOR-103-107")!;
const KITCHEN_BAY = INTERIOR_ROOMS.find((room) => room.id === "ROOM-1-03")!.rectsMm[1];
const BEARING_WALL_NOTE = `Stena za zadnou linkou medzi obývačkou a WC 1.06 / technickou miestnosťou 1.07 je nosné murivo hr. ${KITCHEN_BEARING_WALL.y1 - KITCHEN_BEARING_WALL.y0} mm (${mm(KITCHEN_BEARING_WALL.y0)}–${mm(KITCHEN_BEARING_WALL.y1)} mm) namiesto priečky 140 mm: stojí nad priečnym základovým pásom podľa D1.1.001 a nesie stužujúci veniec a oceľové rámy krovu katedrálového stropu obývačky. Vedie v jednej línii od ústia chodby (${mm(KITCHEN_BEARING_WALL.x0)} mm) po východnú fasádu (${mm(KITCHEN_BEARING_WALL_EAST.x1)} mm); prerušujú ju iba dvere do technickej miestnosti ${TECH_DOOR.widthMm} mm (${mm(TECH_DOOR.startMm)}–${mm(TECH_DOOR.startMm + TECH_DOOR.widthMm)} mm) s prekladom, za ktorými pokračuje ešte ${KITCHEN_BEARING_WALL_EAST.x1 - KITCHEN_BEARING_WALL_EAST.x0} mm muriva k fasáde. Zhrubla smerom do kuchyne, takže WC a jeho dvere sa nemenia; bývalý výstupok technickej miestnosti s dverami pripadol kuchynskému zálivu, ktorý má teraz ${mm(KITCHEN_BAY.x1 - KITCHEN_BAY.x0)} × ${KITCHEN_BAY.y1 - KITCHEN_BAY.y0} mm až po východnú stenu, dvere do technickej sa otvárajú do kuchyne s pántom pri východnom ostení a vonkajšie dvere ${SERVICE_CORE_REVISION.exteriorDoor.id} majú kvôli statike fasády ${SERVICE_CORE_REVISION.exteriorDoor.widthMm} mm namiesto ${mm(SERVICE_CORE_REVISION.exteriorDoorRevision.previousWidthMm)} mm. Zadná linka s chladničkou dosadá na severné líce nosnej steny bez zadnej medzery; oprava z 18. 10. 2026 ju prisunula o 97 mm k stene pri zachovaní hĺbky. Jej čelo (${mm(KITCHEN_RUN.rectMm.y1)} mm) predstupuje o ${KITCHEN_RUN.rectMm.y1 - SOURCE_KITCHEN_RUN.rectMm.y1} mm pred koniec priečky chodby pri zálive; medzi jej východným koncom (${mm(KITCHEN_RUN.rectMm.x1)} mm) a dverami technickej zostáva ${TECH_DOOR.startMm - KITCHEN_RUN.rectMm.x1} mm. Nad ústím chodby (1 096 mm) prenáša zaťaženie veniec ako preklad. Rozmery prekladov, kotvenie rámov a základ posúdi statik.`;

const A: LivingLayout = {
  id: "A",
  sourceId: LIVING_DINING_FITOUT.sourceId,
  label: "TV stena pri západnej stene",
  summary:
    "TV zostava medzi kachľami a záhradným presklením, L-sedačka pri východnej stene oproti nej a jedálenský stôl pre šesť medzi kuchynským ostrovčekom a sedačkou.",
  fitout: LIVING_DINING_FITOUT,
  stove: FIREPLACE_STOVE,
  // Unchanged: the shipped ArchViz rug asset is matched to these exact bounds.
  rugRectMm: { x0: 22520, y0: 15580, x1: 27190, y1: 18880 },
  coffeeTables: [
    { centerMm: { x: 24380, y: 16680 }, diameterM: 1.15, scaleX: 1.12, scaleZ: 0.7, topElevationM: 0.34, pedestalDiameterM: 0.34, top: "LIMESTONE" },
    { centerMm: { x: 25020, y: 17140 }, diameterM: 0.78, scaleX: 1.05, scaleZ: 0.76, topElevationM: 0.42, pedestalDiameterM: 0.24, top: "OAK" },
  ],
  coffeeTableGuardRectMm: { x0: 23700, y0: 16220, x1: 25480, y1: 17580 },
  notes: [
    "TV zostava 437 × 3 370 mm stojí pri západnej stene medzi kachľami a pevným presklením štítu; 98″ televízor je v strednom poli 2 300 mm. Čelo hlavného modulu sedačky je 4 040 mm od čela TV zostavy.",
    "L-sedačka 1 230 × 2 900 mm s ležadlom 2 750 × 1 100 mm stojí pri východnej stene, 291 mm od nej. Jedálenský stôl 2 000 × 900 mm pre šesť osôb (23 800–25 800 × 14 580–15 480 mm) stojí rovnobežne s polostrovom s tromi stoličkami na každej dlhšej strane: za južnými stoličkami ostáva 650 mm k hrane pracovnej dosky, severné stoja nohami tesne pred kobercom a končia 240 mm pred líniou sedačky, k TV zostave ostáva 1 820 mm voľného nástupu; východný priechod k technickej miestnosti zostáva voľný.",
    "Krbové kachle Ø510 mm stoja 55 mm od západnej steny, 420 mm za koncom terasových dverí a 650 mm pred TV zostavou; dymovod stúpa zvislo v ich osi.",
    kitchenNote(false),
    BEARING_WALL_NOTE,
  ],
};

const B: LivingLayout = {
  id: "B",
  sourceId: SOURCES.clientLivingVariantB20260911.id,
  label: "TV stena pri záhradnom štíte",
  summary:
    "TV zostava na plnej časti severnej steny, L-sedačka chrbtom ku kuchyni s ležadlom pri východnej stene, jedálenský stôl pre šesť pozdĺž západnej steny a kachle Austroflamm Kylie Xtra 2.0 v severozápadnom rohu pri presklení.",
  fitout: LIVING_DINING_FITOUT_B,
  stove: FIREPLACE_STOVE_B,
  rugRectMm: { x0: 24241, y0: 14900, x1: 27391, y1: 18300 },
  coffeeTables: TABLES.map(({x,y,width,depth,top},i)=>({
    centerMm:{x:SCENE_CENTER_MM.x+x*10,y:SCENE_CENTER_MM.y+y*10},
    widthMm:width*10,depthMm:depth*10,topElevationM:top/100,top:i===0?"TRAVERTINE":"SMOKED_OAK",
  })),
  coffeeTableGuardRectMm: { x0: 24770, y0: 16420, x1: 25930, y1: 17790 },
  notes: [
    "TV zostava 3 501 × 437 mm vypĺňa stenu od pravého ostenia pevného okna po východnú stenu (24 040–27 541 mm). Skrinka pri okne je široká 701 mm. Stred 98″ televízora zostáva na osi sedačky, 2 768 mm od čela hlavného modulu.",
    "L-sedačka 2 900 × 1 230 mm s ležadlom 1 100 × 2 750 mm je otočená chrbtom ku kuchyni a stojí 200 mm od východnej steny. Na požiadavku stavebníka z 13. 9. 2026 je posunutá o 200 mm ku kuchynskému drezu. Medzi operadlom (14 600 mm) a hranou pracovnej dosky ostrovčeka (13 800 mm) zostáva priechod 800 mm k jeho obslužnej strane; koberec 3 150 × 3 400 mm spája sedačku s TV stenou a dva stolíky. Travertínová doska so zaoblenými rohmi má 1 060 × 840 mm a je vo výške 360 mm. Pri ležadle stojí menší stolík z dymového duba s priemerom 540 mm a okrajom vo výške 440 mm.",
    "Jedálenský stôl 900 × 2 000 mm pre šesť osôb stojí pozdĺž západnej steny (22 500–23 400 × 15 363–17 363 mm). Od steny ho delí 957 mm, od sedačky 1 041 mm a od hrany dosky ostrovčeka 1 563 mm. Za zasunutou stoličkou ostáva k sedačke 911 mm.",
    MASONRY_STOVE_NOTE,
    "Pred montážou treba potvrdiť napojenie s kominárom, prívod vzduchu pri zapnutom digestore, odstupy, ochranu podlahy a únosnosť podkladu pre 276 kg.",
    "Varná doska je pri stene. Drez a umývačka sú v ostrovčeku.",
    kitchenNote(true),
    BEARING_WALL_NOTE,
  ],
};

export const ARCHIVED_COFFEE_GUARD_B = { x0: 24770, y0: 16420, x1: 26030, y1: 18210 };
export const ARCHIVED_TABLES_B: readonly CoffeeTableSpec[] = [
    { centerMm: { x: 25221, y: 17520 }, diameterM: 1.15, scaleX: 0.7, scaleZ: 1.12, topElevationM: 0.34, pedestalDiameterM: 0.34, top: "LIMESTONE" },
    { centerMm: { x: 25681, y: 16880 }, diameterM: 0.78, scaleX: 0.76, scaleZ: 1.05, topElevationM: 0.42, pedestalDiameterM: 0.24, top: "OAK" },
  ];
export const ARCHIVED_LIVING_NOTES_B = [
  "TV zostava 3 401 × 437 mm stojí na plnej časti záhradného štítu (24 140–27 541 mm), 100 mm od rámu pevného presklenia. Stred 98″ televízora leží na osi sedačky.",
    "L-sedačka 2 900 × 1 230 mm s ležadlom 1 100 × 2 750 mm je otočená chrbtom ku kuchyni a stojí 200 mm od východnej steny. Na požiadavku stavebníka z 13. 9. 2026 je posunutá o 200 mm ku kuchynskému drezu. Medzi operadlom (14 600 mm) a hranou pracovnej dosky ostrovčeka (13 800 mm) zostáva priechod 800 mm k jeho obslužnej strane; koberec 3 150 × 3 400 mm spája sedačku s TV stenou a dva oválne stolíky sú v rohu L.",
  "Jedálenský stôl 900 × 2 000 mm pre šesť osôb stojí pozdĺž západnej steny (22 500–23 400 × 15 400–17 400 mm). K západnej stene ostáva 957 mm, k sedačke 1 041 mm.",
  STRAIGHT_STOVE_NOTE,
  ...B.notes.slice(4,6),
  kitchenNote(false),
  BEARING_WALL_NOTE,
] as const;

export const LIVING_LAYOUTS: Readonly<Record<LivingLayoutId, LivingLayout>> = Object.freeze({ A, B });
export const LIVING_LAYOUT_IDS: readonly LivingLayoutId[] = ["A", "B"];
