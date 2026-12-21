import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  asset,
  base,
  chosen,
  concepts,
  descriptions,
  gallery,
  ids,
  keys,
  linkFor,
  opening,
  readSelection,
  seats,
  selectConcept,
  size,
  spec,
  studyHref,
  tops,
} from "../app/archiv/3d/obyvacka/choices";
import { ACTIVE_DESIGN, designHref } from "../lib/twin-design-selection";
import { HOUSE } from "../lib/twin-active-house";
import { aperture } from "../lib/gable-window";
import { K1_PLAN, masonryPlan } from "../lib/kylie-plan";
import { kylieGeometry } from "../lib/kylie-geometry";
import { diningTableRectMm, LIVING_LAYOUTS } from "../lib/twin-living-layouts";

const local = (url: string) => new URL(url, "https://house.test");
const parse = (url: string) => readSelection(local(url).searchParams);
const assetBytes = (url: string) => readFileSync("public" + url);

describe("Living room window study", () => {
  it("uses the current room as reference and stays in the archive", () => {
    const room = LIVING_LAYOUTS[ACTIVE_DESIGN.livingLayout].fitout;
    const window = HOUSE.porches.wingEnd;
    expect(local(studyHref).pathname).toBe("/archiv/3d/obyvacka");
    expect(local(studyHref).search).toBe(local(designHref("/3d", ACTIVE_DESIGN, true)).search);
    expect(K1_PLAN.finish.x1).toBe(aperture.x0);
    expect(room.tvWall.rectMm.x0).toBe(aperture.x1);
    expect(room.tvWall.rectMm.y0).toBe(K1_PLAN.finish.y0);
    expect(opening.width).toBe(room.tvWall.rectMm.x0 - K1_PLAN.finish.x1);
    expect(opening.depth).toBe(window.glazingFaceYmm - 150 - 45 - K1_PLAN.finish.y0);
    expect(opening.head).toBe(window.ringBeam.bottomMm);
    expect(opening.beamTop).toBe(aperture.baseMm);
    expect(opening.head - room.tvWall.heightMm).toBe(150);
    expect(K1_PLAN.finish.y0 - diningTableRectMm(room.dining).y1).toBe(1235);
    expect(size("sklo").openingHeight).toBe(275);
    expect(spec("dnes")).toEqual({ top: "dnes", seat: "sklo" });
  });

  it("separates the masonry sill, the near edge and the finished seat", () => {
    expect(size("lan")).toMatchObject({
      sill: 39,
      deck: 39,
      pad: 6,
      height: 45,
      openingHeight: 236,
      depth: 57,
    });
    expect(size("vyska")).toMatchObject({
      sill: 50,
      deck: 39,
      pad: 6,
      height: 45,
      openingHeight: 225,
      depth: 52,
    });
    expect(size("kamen")).toMatchObject({ sill: 44, height: 44, pad: 0, depth: 74.2 });
    const rightEdge = Math.max(
      ...Object.entries(kylieGeometry())
        .filter(([name]) => name !== "Guard" && name !== "Hearth")
        .flatMap(([, part]) => part.vertices.map(([x, y]) => masonryPlan(x, y).x)),
    );
    // A check on the modelled layout alone, not a fire-safety assessment.
    expect(aperture.x0 + opening.end - rightEdge).toBeGreaterThan(800);
    for (const seat of keys(seats)) {
      const s = size(seat);
      if (s.pad) expect(s.softWidth).toBeCloseTo(93.2);
      expect(10 * s.depth).toBeLessThanOrEqual(opening.depth);
    }
  });

  it("supports all camera, comparison and mix links without changing the source", () => {
    const start = parse(studyHref);
    expect(start.id).toBe("citanie");
    expect(ids).toHaveLength(9);
    expect(Object.keys(descriptions)).toEqual(ids);
    for (const key of ids) {
      expect(chosen(spec(key).top, spec(key).seat)).toBe(key);
      for (const view of gallery) {
        const selected = {
          ...selectConcept(start, key),
          view,
          compare: key === "dnes" ? ("citanie" as const) : ("dnes" as const),
        };
        expect(parse(linkFor(selected))).toEqual(selected);
        expect(selectConcept(selected, selected.compare).compare).toBe(key);
      }
    }
    expect(keys(tops).length * keys(seats).length).toBe(35);
    for (const top of keys(tops))
      for (const seat of keys(seats)) {
        const selected = { ...start, top, seat, orbit: true };
        expect(parse(linkFor(selected))).toEqual(selected);
      }
    expect(
      parse(studyHref + "&navrh=toString&rezim=3d&vrch=__proto__&okno=chybne&pohlad=vecer&s=dnes"),
    ).toEqual({ ...start, orbit: true });
    expect(parse(studyHref + "&navrh=citanie&s=citanie&heating=a&living=a")).toEqual(start);
    expect(designHref("/3d")).toBe("/3d?variant=c&heating=b&living=b");
  });

  it("ships every camera at both sizes and the matching 3D nodes", () => {
    const paths = ids.flatMap((id) => [
      base + "/" + id + "-mini.webp",
      ...gallery.flatMap((view) => [asset(id, view), asset(id, view, true)]),
    ]);
    expect(new Set(paths).size).toBe(ids.length * (1 + gallery.length * 2));
    for (const path of paths) {
      const image = assetBytes(path);
      expect(image.toString("ascii", 8, 12), path).toBe("WEBP");
      expect(image.length, path).toBeGreaterThan(2000);
    }
    const zipped = assetBytes(base + "/izba.bin");
    expect(zipped.length).toBeLessThan(5 * 1024 * 1024);
    const bytes = gunzipSync(zipped);
    expect(bytes.toString("ascii", 0, 4)).toBe("glTF");
    expect(bytes.readUInt32LE(4)).toBe(2);
    expect(bytes.readUInt32LE(8)).toBe(bytes.length);
    const scene = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
    expect(scene.nodes.map((n: { name: string }) => n.name).sort()).toEqual(
      ["base", ...keys(tops).map((t) => "top-" + t), ...keys(seats).map((s) => "seat-" + s)].sort(),
    );
    expect(scene.images.every((i: { bufferView: number }) => Number.isInteger(i.bufferView))).toBe(true);
    expect(Object.values(concepts).length).toBe(ids.length);
  });
});
