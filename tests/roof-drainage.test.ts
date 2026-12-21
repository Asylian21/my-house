import { describe, expect, it } from "vitest";
import { HOUSE } from "../lib/twin-active-house";
import { FOUNDATIONS, GARDEN_POOL, POOL_SURROUND_DECK, POOL_TECHNOLOGY_SHAFT } from "../lib/twin-active-site";
import { SITE_BOUNDARY } from "../lib/plan-export";
import {
  at, breaks, divides, eaves, edge, gutterLength, invert, outlets, panelShiftZ,
  roof, seams, skins, solar, type XYZ,
} from "../lib/roof-drainage";
import {
  buffer, catchmentM2, crossings, distance, filter, gardenBasin, gardenTank, gravity,
  greenhouse, nodes, roomForRain, runs, stormEnvelope, trace,
} from "../lib/rainwater-site";
import { drainHours, irrigationCapacityM3, peakShortfallM3, rainBalance, storageAtOutletM3 } from "../lib/rainwater-balance";
import { catchment, fiveMinuteFlow, valleyM2 } from "../lib/roof-catchments";
import { roofMetalwork } from "../lib/roof-metalwork";
import { siteMetalwork } from "../lib/rainwater-geometry";
import { drainageViewFor, siteViewFor } from "../lib/site-views";

type Rect = { x0: number; x1: number; y0: number; y1: number };

// Slab intersection including the pipe envelope and both endpoints.
const touches = (start: XYZ, end: XYZ, rect: Rect, radius: number) => {
  let lo = 0, hi = 1;
  for (const axis of [0, 1]) {
    const min = (axis ? rect.y0 : rect.x0) - radius;
    const max = (axis ? rect.y1 : rect.x1) + radius;
    const a = start[axis], delta = end[axis] - a;
    if (!delta) {
      if (a < min || a > max) return false;
      continue;
    }
    const p = (min - a) / delta, q = (max - a) / delta;
    lo = Math.max(lo, Math.min(p, q));
    hi = Math.min(hi, Math.max(p, q));
    if (lo > hi) return false;
  }
  return true;
};

// This particular parcel is convex, with its street edge running east.
function clearance(x: number, y: number) {
  return Math.min(...SITE_BOUNDARY.slice(1).map((b, i) => {
    const a = SITE_BOUNDARY[i], dx = b.x - a.x, dy = b.y - a.y;
    return (dx * (y - a.y) - dy * (x - a.x)) / Math.hypot(dx, dy);
  }));
}

describe("C/B/B · folded roof perimeter", () => {
  it("uses the four horizontal eaves and keeps the existing ridge geometry", () => {
    expect(gutterLength).toBe(66070);
    expect(eaves.map(r => r.to - r.from)).toEqual([21600, 19035, 10835, 14600]);
    expect(catchmentM2).toBe(252.965);
    expect(catchmentM2).toBe(HOUSE.derivedFootprintAreaM2);
    expect(skins).toHaveLength(4);
    for (const s of skins) {
      expect(Math.min(...s.vertices.map(v => v.elevationMm))).toBeCloseTo(edge.cutZ);
      expect(Math.max(...s.vertices.map(v => v.elevationMm))).toBe(roof.parameters.ridgeElevationMm);
    }
    for (const seam of seams) {
      expect(Math.min(seam.start.elevationMm, seam.end.elevationMm)).toBeGreaterThanOrEqual(edge.cutZ - .001);
    }
  });

  it("preserves projected area, including both halves of the common valley exactly once", () => {
    const basins = outlets.map(catchment);
    expect(valleyM2).toBeCloseTo(14.35, 6);
    expect(basins.reduce((sum,c) => sum + c.direct, valleyM2)).toBeCloseTo(catchmentM2, 6);
    expect(outlets.filter(o => catchment(o).receivesValley).map(o => o.id)).toEqual(["Z07", "Z10"]);
    expect(Math.max(...basins.map(c => c.upper))).toBeCloseTo(37.966, 6);
    expect(fiveMinuteFlow(catchmentM2)).toBeCloseTo(11.80503, 5);
  });

  it("joins both corners at identical coordinates even with unequal pitches", () => {
    const [front, side, court, garden] = eaves;
    for (const [x, y] of [[front, side], [garden, court]]) {
      for (const d of [edge.face, edge.lip, edge.bedEnd, edge.cut]) {
        expect(at(x, x.to, d, invert(x, x.to))).toEqual(at(y, y.from, d, invert(y, y.from)));
      }
    }
  });

  it("puts a low point at each drain, below its scupper and clear of the old soffit", () => {
    const p = roof.parameters;
    const slope = (p.ridgeElevationMm - p.eavesElevationMm) / (p.mainRidgeYmm - p.frontEaveYmm);
    expect(edge.invertZ - (p.eavesElevationMm - 70 + edge.bedEnd * slope)).toBeGreaterThan(15);
    expect(edge.spillZ + edge.spillHeight).toBeLessThan(edge.lipZ);
    for (const run of eaves) {
      const high = divides(run);
      expect(edge.pipeAxis - edge.pipeDepth / 2).toBeGreaterThan(edge.lip * run.scale);
      expect(edge.pipeAxis + edge.pipeDepth / 2).toBeLessThan(edge.bedEnd * run.scale);
      run.stations.forEach((s, i) => {
        expect(invert(run, s)).toBe(edge.invertZ);
        for (const side of [high[i], high[i+1]]) {
          const samples = Array.from({length: 21}, (_, n) => invert(run, s + (side - s) * n / 20));
          expect(samples.slice(1).every((z, j) => z > samples[j])).toBe(true);
        }
      });
      expect(Math.max(...breaks(run).map(s => invert(run, s)))).toBeLessThan(edge.spillZ);
    }
  });

  it("keeps all ten concealed leaders in the insulation, clear of active openings", () => {
    expect(outlets.map(o => o.id)).toEqual(Array.from({ length: 10 }, (_, i) => 'Z' + String(i+1).padStart(2, '0')));
    expect(edge.pipeAxis - edge.pipeDepth / 2).toBeGreaterThan(0);
    expect(edge.pipeAxis + edge.pipeDepth / 2).toBeLessThan(HOUSE.exteriorWall.insulationMm);
    const f = HOUSE.facades;
    const apertures = {
      MAIN_FRONT: [f.front.garageDoor, ...f.front.openings],
      MAIN_GARDEN: f.garden.openings,
      WING_INNER: [f.wingWest.opening],
      WING_OUTER: f.east.openings,
    };
    for (const { id, run, station } of outlets) {
      for (const opening of apertures[run.face]) {
        const a = "startXmm" in opening ? opening.startXmm : opening.startYmm;
        const gap = Math.max(a - station, station - a - opening.widthMm) - edge.pipeWidth / 2;
        expect(gap, id + ' vs ' + opening.id).toBeGreaterThan(250);
      }
    }
  });

  it("moves all six existing solar panels along their slope, clear of the channel", () => {
    const p = roof.parameters;
    const slope = (p.ridgeElevationMm - p.eavesElevationMm) / (p.wingRidgeXmm - p.wingInnerEaveXmm);
    const half = solar.moduleSlopeLengthMm / Math.hypot(1, slope) / 2;
    expect(solar.firstModuleCenterMm.x - HOUSE.photovoltaics.firstModuleCenterMm.x).toBe(225);
    expect(panelShiftZ).toBeCloseTo(slope * edge.panelShift);
    expect(solar.moduleCount).toBe(6);
    expect(solar.firstModuleCenterMm.x - half).toBeGreaterThan(p.wingInnerEaveXmm + edge.cut * eaves[2].scale);
    expect(solar.firstModuleCenterMm.x + solar.rowStepMm.x + half).toBeLessThan(p.wingRidgeXmm);
  });
});

describe("C/B/B · site rainwater study", () => {
  it("traces every roof inlet via a service chamber and the common filter to AN", () => {
    const ids = nodes.map(n => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const o of outlets) {
      const { points, metres } = trace(o);
      expect(points.at(-2)).toEqual([filter.x, filter.y, filter.out]);
      expect(points.at(-1)).toEqual([gardenTank.x + gardenTank.radius, gardenTank.y, gardenTank.inlet]);
      expect(nodes.find(n => n.id === o.id)).toMatchObject({ x: o.endX, y: o.endY });
      expect(metres).toBeCloseTo(distance(points) / 1000);
      expect(points.slice(2).every((q, i) => q[2] < points[i+1][2])).toBe(true);
    }
    for (const line of gravity) {
      line.points.slice(1).forEach((q, i) => {
        const a = line.points[i];
        const grade = (a[2] - q[2]) / distance([a,q]);
        expect(grade, line.name).toBeGreaterThanOrEqual(.01 - 1e-8);
      });
    }
  });

  it("checks plan envelopes against foundations, pool, shaft, sump and water meter", () => {
    const coping = GARDEN_POOL.copingFootprintMm;
    const limits = [
      ...FOUNDATIONS.slice(0,6).map(({ startMm: a, endMm: b, widthMm: w }) => ({
        x0: Math.min(a.x,b.x) - w/2, x1: Math.max(a.x,b.x) + w/2,
        y0: Math.min(a.y,b.y) - w/2, y1: Math.max(a.y,b.y) + w/2,
      })),
      POOL_TECHNOLOGY_SHAFT.outerFootprintMm, greenhouse,
      { x0: Math.min(...coping.map(p => p.x)), x1: Math.max(...coping.map(p => p.x)),
        y0: Math.min(...coping.map(p => p.y)), y1: Math.max(...coping.map(p => p.y)) },
      {x0:16714,x1:19874,y0:483,y1:2483}, {x0:12731,x1:13631,y0:337,y1:1537},
    ];
    for (const line of runs) {
      line.points.slice(1).forEach((b, i) => {
        const a = line.points[i];
        expect(clearance(a[0], a[1])).toBeGreaterThan(line.od/2);
        expect(clearance(b[0], b[1])).toBeGreaterThan(line.od/2);
        expect(limits.find(r => touches(a, b, r, line.od/2)), line.name).toBeUndefined();
      });
    }
    expect(edge.turnZ - edge.outletFall - edge.pipeDepth/2).toBeGreaterThan(
      Math.max(...FOUNDATIONS.slice(0,6).map(f => f.baseElevationMm + f.heightMm))
    );
    expect(crossings.map(c => [c.name, c.line])).toEqual([
      ['UTIL-WATER','W'],['UTIL-ELECTRICITY','W'],['UTIL-ELECTRICITY','V'],
    ]);
  });

  it("keeps both buried volumes inside the lot and away from the pool service area", () => {
    const t = gardenTank;
    expect(t.y - t.radius - POOL_SURROUND_DECK.outerBoundsMm.y1).toBe(1325);
    expect(clearance(t.x,t.y) - t.radius).toBeGreaterThan(1560);
    expect(buffer.y0 - POOL_TECHNOLOGY_SHAFT.outerFootprintMm.y1).toBe(1500);
    for (const x of [buffer.x0,buffer.x1]) for (const y of [buffer.y0,buffer.y1]) {
      expect(clearance(x, y)).toBeGreaterThan(1360);
    }
    expect(t.x-t.radius-buffer.x1).toBe(725);
    expect(gardenBasin.x - gardenBasin.rx).toBeGreaterThan(greenhouse.x1);
    expect(gardenBasin.x + gardenBasin.rx).toBeLessThan(buffer.x0);
  });

  it("separates driveway runoff from irrigation water and distinguishes gravity from pumps", () => {
    const bypass = gravity.find(l => l.kind === "drive")!;
    expect(bypass.stops.some(s => s[2] === "V1")).toBe(true);
    expect(bypass.points.at(-1)?.[0]).toBe(buffer.x0);
    expect(gravity.find(l => l.kind === "overflow")?.points.at(-1)?.[0]).toBe(buffer.x1);
    expect(runs.filter(l => !gravity.some(g => g.name === l.name)).map(l => l.kind)).toEqual(["lift","irrigation"]);
    expect(roomForRain(0, 0)).toBe(0);
    expect(roomForRain(35,0)).toBeCloseTo(8.853775,6);
    expect(roomForRain(35,8.5)).toBeCloseTo(.353775,6);
    expect(stormEnvelope(.04).minutes).toBe(240);
    expect(stormEnvelope(.04).stored).toBeCloseTo(12.4627075);
    expect(stormEnvelope(0).stored).toBeCloseTo(20.575367);
    expect(stormEnvelope(0).stored).toBeGreaterThan(buffer.reserve);
  });

  it("does not credit the full nominal tank or assume a fail-safe discharge", () => {
    expect(storageAtOutletM3).toBeCloseTo(8.427, 3);
    expect(irrigationCapacityM3).toBeCloseTo(7.993, 3);
    expect(irrigationCapacityM3).toBeLessThan(storageAtOutletM3);
    expect(storageAtOutletM3).toBeLessThan(gardenTank.volume);
    expect(roomForRain(35,irrigationCapacityM3)).toBeCloseTo(.8612, 4);
    expect(peakShortfallM3).toBeCloseTo(6.575367, 6);
    expect(drainHours).toBeCloseTo(97.22, 2);
  });

  it("models a separate driveway bypass and full or partially empty storage in a 72 h outage", () => {
    expect(rainBalance(35,0,false).driveM3).toBe(0);
    expect(rainBalance(0,100,false).toBufferM3).toBe(0);
    const full = rainBalance(0,100,true);
    expect(full.toBufferM3).toBeCloseTo(20.575367,6);
    expect(full.driveM3).toBeCloseTo(48*.7*71.8/1000,6);
    expect(full.remainingM3).toBeCloseTo(-peakShortfallM3,6);
    const empty = rainBalance(90,0,true);
    expect(empty.toBufferM3).toBeCloseTo(full.toBufferM3 - irrigationCapacityM3,6);
    expect(rainBalance(0,15,true).remainingM3).toBeGreaterThan(0);
    expect(rainBalance(0,20,true).remainingM3).toBeLessThan(0);
  });

  it("builds finite indexed sheets for both clients and accepts only known site views", () => {
    for (const part of Object.values({...roofMetalwork(), ...siteMetalwork()})) {
      expect(part.vertices.length, part.label).toBeGreaterThan(0);
      expect(part.uvs.length).toBe(part.vertices.length);
      expect(part.vertices.every(v => v.every(Number.isFinite))).toBe(true);
      expect(part.indices.length % 3).toBe(0);
      expect(part.indices.every(i => i >= 0 && i < part.vertices.length)).toBe(true);
    }
    expect(siteViewFor('side-entry')).toBe('side-entry');
    expect(siteViewFor(['rain-tank', 'kylie'])).toBeUndefined();
    expect(drainageViewFor('rain-tank')).toBe('rain-tank');
    expect(drainageViewFor('kylie')).toBeUndefined();
  });
});
