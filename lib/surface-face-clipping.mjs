/** Convex, planar triangle subtraction with barycentric attribute coordinates.
 * Coordinates use millimetres. No vertex is displaced off its original plane.
 */
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const area = polygon => Math.abs(polygon.reduce((sum, p, i) => {
  const q = polygon[(i + 1) % polygon.length];
  return sum + p.xy[0] * q.xy[1] - q.xy[0] * p.xy[1];
}, 0)) / 2;
const interpolate = (a, b, t) => ({
  xy: a.xy.map((v, i) => v + (b.xy[i] - v) * t),
  barycentric: a.barycentric.map((v, i) => v + (b.barycentric[i] - v) * t),
});

/** Finish ownership shared by source and native render-only repairs. Light
 * backing behind a mirror is a substrate; the visible mirror always owns it. */
export function surfaceOwnershipPriority(name, materialNames = []) {
  const label = `${name} ${materialNames.join(' ')}`;
  if (/(?:LED|svetl|glow|backing).*(?:za zrkadlom|behind.?mirror)|(?:za zrkadlom|behind.?mirror).*(?:LED|svetl|glow|backing)/i.test(label)) return -20;
  if (/veľké bezrámové zrkadlo|(?:^|\W)mirror(?:\W|$)|vysoké zrkadlo/i.test(name)) return 110;
  if (/LED|emiss|sveteln|výustk|mriežk|ventilač/i.test(label)) return 100;
  if (/lamel|madlo|kovani|úchyt|tesnen|profil|obrub|lemovanie/i.test(label)) return 80;
  if (/parapet|doska|worktop|top.?cap|zrkadl|čelo|fascia|obklad|plaster|omietk/i.test(label)) return 60;
  return 0;
}

function split(polygon, a, b, orientation, epsilon) {
  const inside = [], outside = [];
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i], q = polygon[(i + 1) % polygon.length];
    const dp = cross(a, b, p.xy) * orientation, dq = cross(a, b, q.xy) * orientation;
    // A tolerance must not put two negative signed distances on different
    // sides: its intersection would then extrapolate outside this segment.
    // Snap only the distance itself to the boundary and clamp the parameter.
    const pDistance = Math.abs(dp) <= epsilon ? 0 : dp, qDistance = Math.abs(dq) <= epsilon ? 0 : dq;
    const pInside = pDistance >= 0, qInside = qDistance >= 0;
    (pInside ? inside : outside).push(p);
    if (pInside !== qInside) {
      const t = Math.min(1, Math.max(0, pDistance / (pDistance - qDistance)));
      const intersection = interpolate(p, q, t);
      inside.push(intersection); outside.push(intersection);
    }
  }
  return { inside, outside };
}

/**
 * Subtract higher-priority triangle coverage from one subject triangle.
 * Every output triangle contains three barycentric triples in subject order.
 * This preserves arbitrary source UV, normal and colour vertex attributes.
 * @param {number[][]} subject Three XYZ vertices in millimetres.
 * @param {number[][][]} occluders Already verified same-facing coplanar triangles.
 * @param {{minimumAreaMm2?: number}} options
 * @returns {{triangles: number[][][], originalAreaMm2:number, remainingAreaMm2:number, removedAreaMm2:number}}
 */
export function subtractTriangleCoverage(subject, occluders, options = {}) {
  const minimumAreaMm2 = options.minimumAreaMm2 ?? .01;
  const a = subject[0], b = subject[1], c = subject[2];
  const ab = b.map((v, i) => v - a[i]), ac = c.map((v, i) => v - a[i]);
  const normal = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
  const drop = normal.reduce((best, v, i) => Math.abs(v) > Math.abs(normal[best]) ? i : best, 0);
  const project = point => point.filter((_, i) => i !== drop);
  const original = subject.map((point, i) => ({ xy: project(point), barycentric: [0, 1, 2].map(j => +(i === j)) }));
  const originalAreaMm2 = Math.hypot(...normal) / 2;
  const projectionScale = originalAreaMm2 > 0 ? area(original) / originalAreaMm2 : 1;
  let polygons = [original];
  for (const occluder of occluders) {
    const clip = occluder.map(project), signedArea = cross(...clip);
    if (Math.abs(signedArea) < minimumAreaMm2 * projectionScale) continue;
    const orientation = signedArea > 0 ? 1 : -1, next = [];
    for (const polygon of polygons) {
      // Bounding boxes also meet when the actual triangles do not. Splitting
      // those disjoint polygons by every extended clip edge creates needless
      // fragments and accumulates numerical error along long road boundaries.
      let intersection = polygon;
      for (let edge = 0; edge < 3 && intersection.length >= 3; edge++) {
        intersection = split(intersection, clip[edge], clip[(edge + 1) % 3], orientation, 1e-8).inside;
      }
      if (intersection.length < 3 || area(intersection) <= minimumAreaMm2 * projectionScale) {
        next.push(polygon);
        continue;
      }
      let remaining = polygon;
      for (let edge = 0; edge < 3 && remaining.length >= 3; edge++) {
        const result = split(remaining, clip[edge], clip[(edge + 1) % 3], orientation, 1e-8);
        if (result.outside.length >= 3 && area(result.outside) > minimumAreaMm2 * projectionScale) next.push(result.outside);
        remaining = result.inside;
      }
    }
    polygons = next;
    if (!polygons.length) break;
  }
  const triangles = [];
  let remainingAreaMm2 = 0;
  for (const polygon of polygons) for (let i = 1; i < polygon.length - 1; i++) {
    const triangle = [polygon[0], polygon[i], polygon[i + 1]];
    const triangleArea = area(triangle) / projectionScale;
    if (triangleArea <= minimumAreaMm2) continue;
    triangles.push(triangle.map(p => p.barycentric)); remainingAreaMm2 += triangleArea;
  }
  return { triangles, originalAreaMm2, remainingAreaMm2, removedAreaMm2: Math.max(0, originalAreaMm2 - remainingAreaMm2) };
}

/**
 * Broad phase for static opaque triangles. Larger priority wins; equal-priority
 * faces are resolved in input order, with the later face retaining ownership.
 * Opposite-facing contacts and separated planes never remove any geometry.
 * @param {{id:number, owner:string, vertices:number[][], priority:number}[]} input
 * @param {{planeToleranceMm?:number, minimumAreaMm2?:number, cellSizeMm?:number}} options
 */
export function planCoplanarTriangleCleanup(input, options = {}) {
  const planeToleranceMm = options.planeToleranceMm ?? .01;
  const minimumAreaMm2 = options.minimumAreaMm2 ?? .01;
  const cellSizeMm = options.cellSizeMm ?? 1000;
  const planes = new Map(), edits = new Map();
  const statistics = { triangles: input.length, candidateChecks: 0, clippedTriangles: 0, removedAreaMm2: 0 };
  const prepared = input.map((triangle, order) => {
    const [a, b, c] = triangle.vertices;
    const ab = b.map((v, i) => v - a[i]), ac = c.map((v, i) => v - a[i]);
    const raw = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const length = Math.hypot(...raw), normal = raw.map(v => v / length);
    const drop = raw.reduce((best, v, i) => Math.abs(v) > Math.abs(raw[best]) ? i : best, 0);
    const axes = [0, 1, 2].filter(axis => axis !== drop);
    const bounds = axes.map(axis => [Math.min(a[axis], b[axis], c[axis]), Math.max(a[axis], b[axis], c[axis])]);
    return { ...triangle, order, normal, area: length / 2, bounds,
      planeKey: normal.map(v => Math.round(v * 100000)).join(','),
      offset: normal.reduce((sum, v, i) => sum + v * a[i], 0) };
  }).filter(triangle => triangle.area > minimumAreaMm2)
    .sort((a, b) => b.priority - a.priority || b.order - a.order);
  for (const triangle of prepared) {
    const plane = Math.floor(triangle.offset / planeToleranceMm);
    const ranges = triangle.bounds.map(([min, max]) => [Math.floor(min / cellSizeMm), Math.floor(max / cellSizeMm)]);
    const cellCount = (ranges[0][1] - ranges[0][0] + 1) * (ranges[1][1] - ranges[1][0] + 1);
    const candidates = new Set();
    for (let offset = plane - 1; offset <= plane + 1; offset++) {
      const group = planes.get(`${triangle.planeKey}/${offset}`);
      if (!group) continue;
      if (cellCount > 256) for (const previous of group.all) candidates.add(previous);
      else {
        for (const previous of group.large) candidates.add(previous);
        for (let x = ranges[0][0]; x <= ranges[0][1]; x++) for (let y = ranges[1][0]; y <= ranges[1][1]; y++) {
          for (const previous of group.cells.get(`${x}/${y}`) ?? []) candidates.add(previous);
        }
      }
    }
    const covers = [];
    for (const previous of candidates) {
      statistics.candidateChecks++;
      if (triangle.bounds.some(([min, max], axis) => max <= previous.bounds[axis][0] || min >= previous.bounds[axis][1])) continue;
      if (triangle.normal.reduce((sum, v, i) => sum + v * previous.normal[i], 0) < 1 - 1e-9) continue;
      if (previous.vertices.some(point => Math.abs(triangle.normal.reduce((sum, v, i) => sum + v * point[i], 0) - triangle.offset) > planeToleranceMm)) continue;
      covers.push(previous.vertices);
    }
    if (covers.length) {
      const result = subtractTriangleCoverage(triangle.vertices, covers, { minimumAreaMm2 });
      if (result.removedAreaMm2 > minimumAreaMm2) {
        edits.set(triangle.id, result);
        statistics.clippedTriangles++; statistics.removedAreaMm2 += result.removedAreaMm2;
      }
    }
    const key = `${triangle.planeKey}/${plane}`;
    let group = planes.get(key);
    if (!group) { group = { cells: new Map(), large: [], all: [] }; planes.set(key, group); }
    group.all.push(triangle);
    if (cellCount > 256) group.large.push(triangle);
    else for (let x = ranges[0][0]; x <= ranges[0][1]; x++) for (let y = ranges[1][0]; y <= ranges[1][1]; y++) {
      const cell = `${x}/${y}`, entries = group.cells.get(cell) ?? [];
      entries.push(triangle); group.cells.set(cell, entries);
    }
  }
  return { edits, statistics };
}
