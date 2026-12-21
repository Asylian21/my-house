import { ARCHIVED_WING_END, HOUSE } from "./twin-active-house";
import { wingInnerRoofHeightMm, wingOuterRoofHeightMm } from "./twin-roof";

/** Recessed terrace gable. All section vertices are [plan X, elevation] in mm. */
type Profile = [number, number][];

function gableWindowGeometry(porch:typeof HOUSE.porches.wingEnd | typeof ARCHIVED_WING_END, head:"vault"|"historic") {
  const {gableWindow: light, ringBeam, ceilingClearanceMm: clearance} = porch;
  const wingLeft = HOUSE.originMm.x + HOUSE.wing.xMm;
  const wingRight = wingLeft + HOUSE.wing.widthMm;
  const ridgeX = (wingLeft + wingRight) / 2;
  const west = ringBeam.spanStartXmm + 3;
  const east = porch.backWall.endXmm + 1;
  const eaves = HOUSE.eavesElevationMm;
  const ridge = HOUSE.ridgeElevationMm;
  const eaveCrossing = clearance * HOUSE.roof.wingHalfSpanMm / (ridge - eaves);
  const roofAt = (x:number) => (x < ridgeX ? wingInnerRoofHeightMm(x) : wingOuterRoofHeightMm(x)) - clearance;
  const vaultSlope = (4850-ringBeam.bottomMm)/(ridgeX-west);
  const vaultAt = (x:number) => 4850 - (4850-ringBeam.bottomMm) * Math.min(1, Math.abs(x-ridgeX)/(ridgeX-west));
  const {startXmm:x0, endXmm:x1, bottomMm:baseMm} = light;
  // Keep the sill and both jambs aligned with O8. Starting at the west
  // corner, follow the interior ceiling pitch across the full opening.
  const apexMm = head==="vault" ? baseMm+(x1-x0)*vaultSlope : vaultAt(light.apexXmm)-30;
  const slope = (apexMm-baseMm)/(x1-x0);

  // An equal perpendicular inset along all three edges. The diagonal is
  // mitred at the jamb and sill so no frame corner sticks out of the opening.
  const inset = (width:number): Profile => {
    const drop = width * Math.hypot(1,slope);
    return [
      [x0+(width+drop)/slope,baseMm+width],
      [x1-width,baseMm+width],
      [x1-width,apexMm-width*slope-drop],
    ];
  };
  const outer = inset(0), inner = inset(70);
  const frame = (a:number,b:number):Profile => [outer[a],outer[b],inner[b],inner[a]];
  const profiles = {
    pane: inset(72), // 2 mm glazing joint
    bottom: frame(0,1),
    upright: frame(1,2),
    diagonal: frame(2,0),
    // The active plaster strip follows the ceiling at a constant offset.
    plaster: [
      [west,ringBeam.topMm],outer[0],outer[2],outer[1],[east,ringBeam.topMm],
      [ridgeX,vaultAt(ridgeX)],[x1,vaultAt(x1)],[x0,vaultAt(x0)],
    ],
    // Larch stops inside the soffit, clear of the metal roof skin.
    larchWest: [
      [wingLeft+eaveCrossing,eaves],[x0,roofAt(x0)],outer[0],[west,ringBeam.topMm],[west,eaves],
    ],
    larchWedge: [outer[0],outer[2],[x1,roofAt(x1)],[x0,roofAt(x0)]],
    larchEast: [
      [x1,ringBeam.topMm],[east,ringBeam.topMm],[east,eaves],
      [wingRight-eaveCrossing,eaves],[ridgeX,ridge-clearance],[x1,roofAt(x1)],
    ],
  } satisfies Record<string,Profile>;
  return {aperture:{x0,x1,baseMm,apexMm},profiles};
}

export const {aperture, profiles:gableWindowProfiles} = gableWindowGeometry(HOUSE.porches.wingEnd,"vault");
// R25 used the current jambs with the previous head. Its import recipe
// must remain reproducible independently of the older 2 m archive pane.
export const {aperture:apertureR25, profiles:gableWindowProfilesR25} = gableWindowGeometry(HOUSE.porches.wingEnd,"historic");
export const archivedGableWindowProfiles = gableWindowGeometry(ARCHIVED_WING_END,"historic").profiles;
