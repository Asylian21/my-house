import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  asset,
  base,
  chosen,
  comparisonFor,
  concepts,
  descriptions,
  gallery,
  hasBookcase,
  hasSlats,
  ids,
  keys,
  linkFor,
  numberLabel,
  opening,
  readSelection,
  readingStudies,
  seats,
  selectConcept,
  shotFor,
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
      if (s.bench && s.pad) expect(s.softWidth).toBeCloseTo(93.2);
      expect(10 * s.depth).toBeLessThanOrEqual(opening.depth);
    }
  });

  it("keeps the gallery order and distinguishes the different uses of the window", () => {
    expect(ids).toEqual([
      "dnes",
      "linia",
      "skrinky",
      "galeria",
      "lavica",
      "citanie",
      "obluk",
      "stit",
      "klub",
      "mesiac",
      "krajina",
      "hniezdo",
      "citanie-lamely",
      "os",
      "pas",
      "ostenie",
      "polica",
      "relief",
    ]);
    expect(ids.slice(9).map((id) => numberLabel(ids.indexOf(id)))).toEqual([
      "09", "10", "11", "12", "13", "14", "15", "16", "17",
    ]);
    expect(size("mesiac")).toMatchObject({ sill: 39, height: 45, depth: 54, bench: true });
    const { diameter, center, sill } = seats.mesiac;
    expect(diameter).toBeLessThan(opening.width - 156);
    expect(center - diameter / 2).toBeGreaterThan(sill + 78);
    expect(center + diameter / 2).toBeLessThan(opening.head - 78);
    expect(size("pult")).toMatchObject({ sill: 0, height: 45, softWidth: 41, bench: false });
    expect(seats.pult.worktopDepth).toBeGreaterThan(seats.pult.depth);
    expect(seats.pult.worktopDepth).toBeLessThan(opening.depth);
    expect(size("kreslo")).toMatchObject({ sill: 0, height: 44, softWidth: 69, depth: 53, bench: false });
    expect(seats.kreslo.basketWidth).toBeLessThan(opening.width - opening.end);
  });

  it("combines the reading bench and open shelves with slats only above the cabinets", () => {
    const reading = spec("citanie");
    const gable = spec("stit");
    const combined = parse(studyHref + "&navrh=citanie-lamely&pohlad=stit&s=citanie");
    expect(combined).toMatchObject({
      seat: reading.seat,
      top: "police-lamely",
      compare: "citanie",
      view: "stit",
    });
    expect(size(combined.seat)).toMatchObject({ sill: 39, height: 45, depth: 57 });
    expect([reading, gable, combined].map(({ top }) => [hasBookcase(top), hasSlats(top)])).toEqual([
      [true, false],
      [false, true],
      [true, true],
    ]);
    expect(chosen(combined.top, combined.seat)).toBe("citanie-lamely");
    expect(parse(linkFor(combined))).toEqual(combined);
  });

  it("compares the five quieter reading studies to 12 with the same seat and camera", () => {
    expect(ids.slice(13)).toEqual(readingStudies);
    for (const id of readingStudies) {
      expect(spec(id)).toEqual({ seat: spec("citanie-lamely").seat, top: id });
      expect(comparisonFor(id)).toBe("citanie-lamely");
      const solo = parse(studyHref + "&navrh=" + id + "&pohlad=detail");
      expect(shotFor(solo)).toBe(id === "ostenie" ? "bok" : "detail");
      expect(shotFor({ ...solo, compare: comparisonFor(id) })).toBe("detail");
      expect(hasBookcase(solo.top)).toBe(false); // The original six shelves must stay hidden.
    }
    expect(comparisonFor("citanie-lamely")).toBe("citanie");
    expect(comparisonFor("dnes")).toBe("citanie");
  });

  it("shares the blind position and only uses the additional TV stills for the art concept", () => {
    const art = parse(studyHref + "&navrh=krajina");
    expect(art.tv).toBe(false);
    expect(parse(linkFor({ ...art, tv: true }))).toEqual({ ...art, tv: true });
    expect(parse(studyHref + "&navrh=dnes&tv=0").tv).toBe(true);
    expect(selectConcept(art, "dnes").tv).toBe(true);
    expect(asset("mesiac", "detail", true, true)).toBe(asset("mesiac", "detail", true));
    expect(asset("krajina", "stit", true, true)).toBe(base + "/krajina-stit-tv-m.avif");
    expect(asset("krajina", "stit", false, true)).toBe(base + "/krajina-stit-tv.avif");
  });

  it("supports all camera, comparison and mix links without changing the source", () => {
    const start = parse(studyHref);
    expect(start.id).toBe("citanie");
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
    expect(keys(tops).length * keys(seats).length).toBe(128);
    for (const top of keys(tops))
      for (const seat of keys(seats))
        for (const tv of [true, false]) {
          const selected = { ...start, top, seat, orbit: true, tv };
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
      ...(id === "ostenie" ? [asset(id, "bok"), asset(id, "bok", true)] : []),
      ...(id === "krajina"
        ? gallery.flatMap((view) => [asset(id, view, false, true), asset(id, view, true, true)])
        : []),
    ]);
    expect(new Set(paths).size).toBe(ids.length * (1 + gallery.length * 2) + gallery.length * 2 + 2);
    for (const path of paths) {
      const image = assetBytes(path);
      expect(image.toString("ascii", 8, 12), path).toBe(path.endsWith(".avif") ? "avif" : "WEBP");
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
      [
        "base",
        "reading-tower",
        "art",
        "cassette",
        ...keys(tops).map((t) => "top-" + t),
        ...keys(seats).map((s) => "seat-" + s),
      ].sort(),
    );
    expect(scene.images.every((i: { bufferView: number }) => Number.isInteger(i.bufferView))).toBe(true);
    expect(Object.values(concepts).length).toBe(ids.length);
  });

  it("measures the resting chair against the glass and cabinet in the delivered scene", () => {
    const bytes = gunzipSync(assetBytes(base + "/izba.bin"));
    const jsonEnd = 20 + bytes.readUInt32LE(12);
    const scene = JSON.parse(bytes.toString("utf8", 20, jsonEnd));
    const chair = scene.nodes.find((node: { name: string }) => node.name === "seat-kreslo");
    const jamb = aperture.x1 - K1_PLAN.finish.x0;
    let left = Infinity,
      right = -Infinity,
      rear = -Infinity,
      glass = Infinity;
    for (const primitive of scene.meshes[chair.mesh].primitives) {
      const positions = scene.accessors[primitive.attributes.POSITION];
      const view = scene.bufferViews[positions.bufferView];
      const start = jsonEnd + 8 + (view.byteOffset ?? 0) + (positions.byteOffset ?? 0);
      if (scene.materials[primitive.material].name === "Glass") {
        glass = -positions.max[2] * 1000;
        continue;
      }
      for (let i = 0; i < positions.count; i++) {
        const offset = start + i * (view.byteStride ?? 12);
        const x = bytes.readFloatLE(offset) * 1000;
        const depth = -bytes.readFloatLE(offset + 8) * 1000;
        if (depth >= opening.depth - 0.1) continue; // O8 frame shares the seating node.
        left = Math.min(left, x);
        right = Math.max(right, x);
        rear = Math.max(rear, depth);
      }
    }
    expect(Math.round((right - left) / 10)).toBe(seats.kreslo.basketWidth / 10);
    expect(Math.round((jamb - right) / 10)).toBe(5);
    expect(Math.round((glass - rear) / 10)).toBe(13);
  });
});
