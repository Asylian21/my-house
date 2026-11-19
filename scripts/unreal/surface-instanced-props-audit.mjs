import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { auditTriangles, classifyExposure, parseObjTriangles } from './surface-overlap-audit.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const [nativePath, propsPath, outputPath] = process.argv.slice(2);
assert(nativePath && propsPath && outputPath, 'Use surface-instanced-props-audit.mjs <native-export> <props-export> <report.json>');
const loaded = await Promise.all([nativePath, propsPath].map(async directory => {
  const sceneBytes = await readFile(resolve(directory, 'scene.json'));
  const objBytes = await readFile(resolve(directory, 'dom-mm.obj'));
  return { directory: resolve(directory), scene: JSON.parse(sceneBytes),
    sceneSha256: sha(sceneBytes), objSha256: sha(objBytes), triangles: parseObjTriangles(objBytes.toString()) };
}));
for (const source of loaded) assert.deepEqual(source.scene.activeDesign, { variant: 'C', heatingLayout: 'B', livingLayout: 'B' });
assert.equal(loaded[1].scene.instances, 26, 'Expected all 26 nonvegetative native prop instances');
const objects = loaded.flatMap(source => source.scene.objects), triangles = loaded.flatMap(source => source.triangles);
assert.equal(new Set(objects.map(row => row.id)).size, objects.length, 'Native and prop audit identities overlap');
const props = loaded[1].scene.objects, propIds = new Set(props.map(row => row.id));
const nearProps = objects.map(row => ({ ...row, enabled: row.enabled && (propIds.has(row.id)
  || props.some(prop => row.boundsMm.min.every((minimum, axis) => minimum <= prop.boundsMm.max[axis] + .15
    && row.boundsMm.max[axis] >= prop.boundsMm.min[axis] - .15))) }));
const result = auditTriangles(triangles, nearProps, { planeToleranceMm: .01, minimumAreaMm2: 1,
  includeSelfOverlaps: true, includeOppositeFaces: false });
result.findings = result.findings.filter(finding => finding.objectIds.some(id => propIds.has(id)));
result.findings = classifyExposure(result, triangles, objects);
const report = { schemaVersion: 1, status: 'native-nonvegetative-instanced-prop-overlaps-audited',
  scope: 'Actual world-transformed triangles for all 26 nonvegetative instances, compared with each other and the rendered native static scene. Same-facing overlaps greater than 1 mm2 within 0.01 mm are classified using actual surrounding opaque solid triangles.',
  activeDesign: loaded[0].scene.activeDesign, generatedAt: new Date().toISOString(),
  sources: loaded.map(({ directory, sceneSha256, objSha256 }) => ({ directory, sceneSha256, objSha256 })),
  instanceGroups: loaded[1].scene.instanceGroups, instances: props.length,
  nearbyNativeObjects: nearProps.filter(row => row.enabled && !propIds.has(row.id)).length,
  ...result };
await writeFile(resolve(outputPath), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ status: report.status, instances: report.instances,
  findings: report.findings.length, potentiallyExposed: report.findings.filter(row =>
    row.exposure.status === 'potentially-exposed-competing-faces').length, output: resolve(outputPath) }));
