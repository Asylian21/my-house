// Run from the repository root before rendering. Keep the web study on the same
// O8/O11 jambs, K1 meshes and furniture layout as the installed house.
import { require as load } from "tsx/cjs/api";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const lib = (name) => load("../../../lib/" + name + ".ts", import.meta.url);
const { ACTIVE_DESIGN } = lib("twin-design-selection");
const { LIVING_LAYOUTS, diningChairSeatRectMm, diningTableRectMm } = lib("twin-living-layouts");
const { HOUSE } = lib("twin-active-house");
const { aperture, gableWindowProfiles } = lib("gable-window");
const { SCENE_CENTER_MM } = lib("twin-render-frame");
const { KYLIE } = lib("kylie-xtra");
const { K1_PLAN, masonryPlan } = lib("kylie-plan");
const { kylieGeometry } = lib("kylie-geometry");
const { k1Masonry } = lib("kylie-masonry");
const { fitout, coffeeTables, rugRectMm } = LIVING_LAYOUTS[ACTIVE_DESIGN.livingLayout];
const { tvWall, dining, sofa } = fitout;
const { x0, y0, x1, y1 } = K1_PLAN.finish;
assert.equal(x1, aperture.x0);
assert.equal(tvWall.rectMm.x0, aperture.x1);
assert.equal(tvWall.rectMm.y0, y0);
assert.equal(tvWall.rectMm.y1, y1);
const xyz = ({ x, y }, z) => [x - x0, y - y0, z];
const parts = {};
for (const [name, part] of Object.entries(kylieGeometry())) {
  if (name === "Guard" || name === "Flames") continue;
  parts[name] = {
    ...part,
    vertices: part.vertices.map(([r, d, z]) => xyz(masonryPlan(r, d), z + KYLIE.hearth.thickness)),
  };
}
for (const [name, part] of Object.entries(k1Masonry())) {
  if (!["Elbow", "Trim", "Frame", "Seat", "Leaf", "Latch"].includes(name)) continue;
  parts["K1" + name] = {
    ...part,
    vertices: part.vertices.map(([x, y, z]) =>
      xyz({ x: SCENE_CENTER_MM.x + x, y: SCENE_CENTER_MM.y - y }, z),
    ),
  };
}
const model = {
  origin: [x0, y0],
  tvWall,
  sofa,
  table: diningTableRectMm(dining),
  chairs: dining.chairs.map((c) => diningChairSeatRectMm(dining, c)),
  coffeeTables,
  rugRectMm,
  aperture,
  profiles: gableWindowProfiles,
  wall: HOUSE.porches.wingEnd,
  parts,
};
mkdirSync("output/archviz/obyvacka", { recursive: true });
writeFileSync("output/archviz/obyvacka/model.json", JSON.stringify(model));
