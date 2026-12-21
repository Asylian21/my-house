import { divides, outlets, roof } from "./roof-drainage";

type PlanPoint = readonly [number, number];
type Outlet = typeof outlets[number];
const { maxXmm: east, frontEaveYmm: street, mainRidgeYmm: ridge,
  wingInnerEaveXmm: court, wingRidgeXmm: hip, gardenEaveYmm: garden } = roof.parameters;

// Opposing roof faces feed the same valley. Its triangular tributaries
// reach the corner together. Keep the two potential receivers separate
// from the direct catchments so that no rain can be counted twice.
export const valleyFootprint: PlanPoint[] = [
  [court, ridge], [hip, ridge], [hip, garden], [court, garden],
];

const area = (polygon: PlanPoint[]) => Math.abs(polygon.reduce((s, [x, y], i) => {
  const [u, v] = polygon[(i + 1) % polygon.length];
  return s + x * v - y * u;
}, 0)) / 2e6;

export const valleyM2 = area(valleyFootprint);

// Project a selected pan between its two high points. On the outer
// corner split the polygon at the hip before integrating its area.
function projected(o: Outlet): PlanPoint[] {
  const { run } = o;
  const i = run.stations.indexOf(o.station);
  const limits = divides(run);
  const a = limits[i], b = limits[i + 1];
  switch (run.face) {
    case "MAIN_FRONT": {
      const high = (x: number) => ridge - Math.max(0, x - hip) * (ridge - street) / (east - hip);
      const points: PlanPoint[] = [[a,street], [a,high(a)]];
      if (a < hip && b > hip) points.push([hip,ridge]);
      if (b < east) points.push([b,high(b)]);
      return [...points, [b,street]];
    }
    case "WING_OUTER": {
      const high = (y: number) => hip + Math.max(0, ridge - y) * (east - hip) / (ridge - street);
      const points: PlanPoint[] = [[east,a]];
      if (a > street) points.push([high(a),a]);
      if (a < ridge && b > ridge) points.push([hip,ridge]);
      return [...points, [high(b),b], [east,b]];
    }
    case "WING_INNER": return [[court,a],[hip,a],[hip,b],[court,b]];
    case "MAIN_GARDEN": return [[a,garden],[a,ridge],[b,ridge],[b,garden]];
  }
}

export function catchment(o: Outlet) {
  const polygon = projected(o);
  const receivesValley = (o.run.face === "WING_INNER" && o.station === o.run.stations[0])
    || (o.run.face === "MAIN_GARDEN" && o.station === o.run.stations.at(-1));
  const direct = area(polygon);
  return { polygon, receivesValley, direct, upper: direct + (receivesValley ? valleyM2 : 0) };
}

// IO 01, pp. 4–5, shortest interval in the project series. A comparison
// scenario only, with no hydraulic allowance for wind, blockages or freeboard.
export const fiveMinuteFlow = (areaM2: number) => areaM2 * 14 / (5 * 60);
