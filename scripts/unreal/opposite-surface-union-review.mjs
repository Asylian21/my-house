// Read-only diagnostic: nonzero winding keeps overlapping solid components
// occupied, unlike parity. Reverse-paired Babylon shells are collapsed once.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseObjTriangles } from './surface-overlap-audit.mjs';

const [dirArg, reportArg, outputArg] = process.argv.slice(2);
assert(dirArg && reportArg && outputArg, 'Use <native-export-dir> <review.json> <output.json>');
const directory = resolve(dirArg), scene = JSON.parse(await readFile(resolve(directory, 'scene.json'), 'utf8'));
const review = JSON.parse(await readFile(resolve(reportArg), 'utf8'));
const findings = review.findings.filter(row => row.status === 'exposed-opaque-two-sided-opposite-contact');
const samples = findings.flatMap(f => f.exposedSamples);
const containsBounds = (row, point) => row.boundsMm.min.every((lo, i) => point[i] > lo + .01 && point[i] < row.boundsMm.max[i] - .01);
const opaque = scene.objects.filter(row => row.enabled && row.native.materials.length
  && row.native.materials.every(m => m.blend?.includes('BLEND_OPAQUE'))
  && !row.native.dynamic && !/water|flame|foliage|grass|wind/i.test(row.materialNames.join(' ')));
const needed = new Set(opaque.filter(row => samples.some(sample => containsBounds(row, sample.exteriorProbePointMm))).map(row => row.id));
const byObject = new Map();
for (const triangle of parseObjTriangles(await readFile(resolve(directory, 'dom-mm.obj'), 'utf8'))) {
  if (!needed.has(triangle.objectId)) continue;
  const list = byObject.get(triangle.objectId) ?? []; list.push(triangle); byObject.set(triangle.objectId, list);
}
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vertexKey = point => point.map(v => Math.round(v * 1000)).join(',');
const geometry = new Map(), summaries = new Map();
for (const [id, triangles] of byObject) {
  const groups = new Map();
  for (const triangle of triangles) {
    const vertices = triangle.points.map(vertexKey), sorted = [...vertices].sort(), key = sorted.join('/');
    if (new Set(vertices).size !== 3) continue;
    const row = groups.get(key) ?? { first: triangle, orientations: new Set(), count: 0 };
    const permutation = vertices.map(v => sorted.indexOf(v));
    const inversions = Number(permutation[0] > permutation[1]) + Number(permutation[0] > permutation[2]) + Number(permutation[1] > permutation[2]);
    row.orientations.add(inversions % 2); row.count++; groups.set(key, row);
  }
  const reversePairedGroups = [...groups.values()].filter(group => group.orientations.size === 2).length;
  const isReversePairedShell = reversePairedGroups === groups.size && groups.size > 0;
  // Ordinary composite solids keep all oriented internal contacts: opposite
  // mating faces cancel while overlapping enclosed parts add winding number.
  // Babylon DOUBLESIDE shells have two complete opposite copies, so retain
  // the original copy once. Exact per-corner material/UV proof is separate.
  const unique = [...groups.values()].map(group => group.first);
  geometry.set(id, isReversePairedShell ? unique : triangles);
  summaries.set(id, { inputTriangles: triangles.length, uniqueGeometricTriangles: groups.size,
    reversePairedGroups, isReversePairedShell,
    containmentGeometry: isReversePairedShell ? 'one-copy-of-globally-reverse-paired-shell' : 'oriented-composite-nonzero-winding' });
}
function winding(point, triangles) {
  let angle = 0;
  for (const triangle of triangles) {
    const [a, b, c] = triangle.points.map(p => sub(p, point));
    const la = Math.hypot(...a), lb = Math.hypot(...b), lc = Math.hypot(...c);
    const numerator = dot(a, cross(b, c));
    const denominator = la * lb * lc + dot(a, b) * lc + dot(b, c) * la + dot(c, a) * lb;
    angle += 2 * Math.atan2(numerator, denominator);
  }
  return angle / (4 * Math.PI);
}
const counts = {}, result = findings.map(finding => {
  const evaluated = finding.exposedSamples.map(sample => {
    const point = sample.exteriorProbePointMm;
    const candidates = opaque.filter(row => geometry.has(row.id) && containsBounds(row, point));
    const windingValues = candidates.map(row => ({ id: row.id, value: winding(point, geometry.get(row.id)) }));
    const coveringIds = windingValues.filter(row => Math.abs(row.value) > .5 && Math.abs(row.value - Math.round(row.value)) < .025).map(row => row.id);
    return { ...sample, nonzeroWindingCoverIds: coveringIds,
      nonzeroWindingValues: windingValues.filter(row => Math.abs(row.value) > .01) };
  });
  const unoccupied = evaluated.filter(sample => !sample.nonzeroWindingCoverIds.length);
  const self = finding.objectIds[0] === finding.objectIds[1];
  const reversePairedSelf = self && summaries.get(finding.objectIds[0])?.isReversePairedShell;
  const status = !unoccupied.length ? 'contact-probes-inside-opaque-solid-union'
    : reversePairedSelf ? 'intentional-reverse-shell-needs-corner-attribute-proof'
      : 'unoccupied-opposite-probes-need-geometric-review';
  counts[status] = (counts[status] ?? 0) + 1;
  return { objectIds: finding.objectIds, names: finding.objects.map(row => row.name), status,
    topology: finding.objects.map(row => summaries.get(row.id) ?? row.topology),
    evaluatedSampleCount: evaluated.length, unoccupiedSampleCount: unoccupied.length, samples: evaluated };
});
await writeFile(resolve(outputArg), JSON.stringify({ schemaVersion: 1,
  status: 'baseline-opposite-nonzero-winding-diagnostic', scope: 'Read-only baseline geometry diagnostic. '
    + 'Nonzero oriented winding treats overlapping closed components as a union. '
    + 'Only near-integer magnitude above one half counts as occupancy; open surfaces remain unresolved. '
    + 'Reverse shells require separate material/normal/UV equality proof. Post-import geometry supersedes this baseline.',
  counts, findings: result }, null, 2) + '\n');
console.log(JSON.stringify({ counts, unoccupied: result.filter(row => row.unoccupiedSampleCount)
  .map(({ objectIds, names, status, unoccupiedSampleCount }) => ({ objectIds, names, status, unoccupiedSampleCount })) }, null, 2));
