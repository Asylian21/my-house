import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha = data => createHash('sha256').update(data).digest('hex');
const inside = (p, r) => p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3];
const cmBounds = b => ({ min: [b.min[0] / 10, -b.max[1] / 10, b.min[2] / 10], max: [b.max[0] / 10, -b.min[1] / 10, b.max[2] / 10] });
const boxDistance = (p, b) => Math.hypot(Math.max(b.min[0] - p[0], 0, p[0] - b.max[0]), Math.max(b.min[1] - p[1], 0, p[1] - b.max[1]));

/** External diagnostic input only. This does not edit Content or certify the native result. */
export function buildFireDetailFixtures(scene, walking, hidden, provenance) {
  assert.deepEqual(scene.activeDesign, { variant: 'C', heatingLayout: 'B', livingLayout: 'B' });
  assert.equal(scene.units, 'millimetres');
  assert.equal(walking.coordinateSystem, 'unreal-centimeters');
  assert.equal(walking.provenance.sceneSha256, provenance.sceneSha256);
  assert.equal(hidden.sourceManifestSha256, provenance.sceneSha256);
  assert.equal(hidden.mainObjSha256, scene.objSha256);
  assert.equal(scene.housePlacement.streetSetbackMm, 3000);
  assert.equal(scene.housePlacement.eastSetbackMm, 3000);
  const room = scene.interior.rooms.find(r => r.id === 'ROOM-1-03');
  const stove = scene.objects.find(o => o.id === 'DOM_00553');
  assert(room && stove && stove.enabled, 'Current living room and stove source body are required');
  const center = scene.sceneCenterMm;
  const rectsCm = room.rectsMm.map(r => [(r.x0 - center.x) / 10, (center.y - r.y1) / 10, (r.x1 - center.x) / 10, (center.y - r.y0) / 10]);
  const stoveBounds = cmBounds(stove.boundsMm);
  const stoveCenterCm = [0, 1].map(i => (stoveBounds.min[i] + stoveBounds.max[i]) / 2);
  const angle = 15 * Math.PI / 180;
  const startForward = [-Math.cos(angle), -Math.sin(angle), 0];
  const clearanceCm = walking.capsuleRadiusCm + 3;
  const obstacles = [
    ...scene.objects.filter(o => o.enabled && !o.metadata?.doorId && !o.metadata?.walkSurface
      && (o.metadata?.babylonCheckCollisions || o.metadata?.cameraOccluder))
      .map(o => ({ ...cmBounds(o.boundsMm), id: o.id, sourceId: o.sourceId })),
    ...hidden.objects.map(o => ({ ...o.nativeBoundsCm, id: o.id, sourceId: o.sourceId })),
    ...scene.doorMotion.doors.filter(d => d.architectural).flatMap(d => d.members.filter(m => m.collision)
      .map(m => ({ ...m.closedBoundsCm, id: m.objectId, sourceId: d.id }))),
  ].filter(b => b.min[2] < walking.capsuleHalfHeightCm * 2 && b.max[2] > walking.maxStepHeightCm);
  const diagnosticScope = 'Fire detail and temporal screenshots at one source-bound living-room pose. Repeated region labels are capture slots within ROOM-1-03, not separate rooms. Native walkthrough status covers only this diagnostic fixture; no full-house walking, visual quality, performance or foreground-input acceptance is claimed.';
  const make = (distanceCm, count, purpose) => {
    const startEyeCm = [...stoveCenterCm.map((v, i) => v - startForward[i] * distanceCm), walking.eyeHeightCm];
    assert(rectsCm.some(r => inside(startEyeCm, r)), 'Diagnostic start is outside the authored living room');
    const blockers = obstacles.filter(b => startEyeCm[0] > b.min[0] - clearanceCm && startEyeCm[0] < b.max[0] + clearanceCm
      && startEyeCm[1] > b.min[1] - clearanceCm && startEyeCm[1] < b.max[1] + clearanceCm);
    assert.equal(blockers.length, 0, `Diagnostic start is conservatively blocked by ${blockers.map(b => b.id)}`);
    const sourceFloors = walking.walkSurfaces.filter(f => f.kind === 'interior' && inside(startEyeCm,
      [f.nativeBoundsCm.min[0], f.nativeBoundsCm.min[1], f.nativeBoundsCm.max[0], f.nativeBoundsCm.max[1]]));
    assert(sourceFloors.some(f => f.sourceId.includes('1.03')), 'Authored living-room floor support is missing');
    const requiredRegions = Array.from({ length: count }, (_, i) => ({
      id: `ROOM-1-03_FIRE-${String(i).padStart(2, '0')}`, label: `Fire diagnostic capture ${i + 1}`, kind: 'diagnostic-capture-slot',
      sourceRegionId: room.id, source: 'scene.interior.rooms[id=ROOM-1-03]', rectsCm,
    }));
    const fixture = {
      schemaVersion: 1, coordinateSystem: 'unreal-centimeters', status: 'diagnostic-prepared-native-pending',
      sceneSha256: provenance.sceneSha256, provenance, activeDesign: scene.activeDesign, purpose,
      startEyeCm, startForward, requiredRegions,
      steps: requiredRegions.map((r, i) => ({ id: `fire-capture-${String(i).padStart(2, '0')}`, kind: 'visit', regionId: r.id, targetCm: [...startEyeCm.slice(0, 2), 0] })),
      allowedSupportObjectIds: walking.walkSurfaces.map(f => f.objectId), scope: diagnosticScope,
    };
    const nearest = [...obstacles].sort((a, b) => boxDistance(startEyeCm, a) - boxDistance(startEyeCm, b)).slice(0, 5)
      .map(b => ({ objectId: b.id, sourceId: b.sourceId, sourceBoundsClearanceCm: boxDistance(startEyeCm, b) }));
    const fireCenterHeightCm = (48.5 + 79) / 2;
    return { fixture, planning: { distanceToStoveCenterCm: distanceCm, capsulePlanningClearanceCm: clearanceCm,
      nearestObstacles: nearest, sourceFloorObjectIds: sourceFloors.map(f => f.objectId),
      suggestedManualPitchDegrees: -Math.atan2(walking.eyeHeightCm - fireCenterHeightCm, distanceCm) * 180 / Math.PI,
      cameraLimitation: 'The existing walkthrough driver uses horizontal aiming. Automatic frames have the fire low in the image. Actual mouse input after completion can pitch down; the fixture cannot set camera pitch or FOV.' } };
  };
  return { automatic: make(270, 12, 'Twelve real scene screenshots to inspect atlas fire motion at a fixed pose with source eye height.'),
    handoff: make(180, 1, 'One close native placement and screenshot, then release automation for actual mouse inspection.') };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [outputArg, destinationArg] = process.argv.slice(2);
  assert(outputArg, 'Usage: visual-effects-fire-detail-fixture.mjs <visual-effects-output> [diagnostic-output-directory]');
  const output = resolve(outputArg), destination = resolve(destinationArg ?? resolve(output, 'fire-detail-fixtures'));
  const names = ['scene.json', 'walking.json', 'hidden-collision.json'];
  const bytes = await Promise.all(names.map(n => readFile(resolve(output, 'geometry', n))));
  const helperPath = fileURLToPath(import.meta.url);
  const provenance = { sceneSha256: sha(bytes[0]), walkingSha256: sha(bytes[1]), hiddenCollisionSha256: sha(bytes[2]), helperSha256: sha(await readFile(helperPath)) };
  const prepared = buildFireDetailFixtures(...bytes.map(b => JSON.parse(b)), provenance);
  await mkdir(destination, { recursive: true });
  const paths = {};
  for (const name of ['automatic', 'handoff']) {
    paths[name] = resolve(destination, `fire-detail-${name}.json`);
    await writeFile(paths[name], JSON.stringify(prepared[name].fixture, null, 2) + '\n');
  }
  const commonFlags = ['-BreziView=room-1-03', '-BreziNight', '-BreziRenderProfile=full', '-BreziOutput=4k', '-BreziFirstPerson', '-BreziWalkthroughScreenshots'];
  const receipt = { schemaVersion: 1, status: 'diagnostic-prepared-native-pending', output, paths, provenance,
    inputFiles: names.map((name, i) => ({ path: resolve(output, 'geometry', name), sha256: sha(bytes[i]) })),
    pipelineFiles: [{ path: helperPath, sha256: provenance.helperSha256 }],
    automatic: { ...prepared.automatic.planning, flags: [...commonFlags, `-BreziWalkthrough=${paths.automatic}`, '-BreziTraversalExit'] },
    handoff: { ...prepared.handoff.planning, flags: [...commonFlags, `-BreziWalkthrough=${paths.handoff}`],
      interaction: 'Wait for walkthrough JSON completion. App stays open. Press Escape OR F2 once to resume normal pointer navigation from the controls opened by automation shutdown. Pressing both would pause again. Use actual mouse to pitch down about 29 degrees. Keep native capture evidence distinct from screenshot crop/viewer magnification.' },
    reportLocation: 'Native Saved/Diagnostics/walkthrough-<UTC>.json plus region-ROOM-1-03_FIRE-XX.png, resolved from the chosen package Saved path.',
    scope: prepared.automatic.fixture.scope };
  await writeFile(resolve(destination, 'preparation.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log(JSON.stringify({ status: receipt.status, paths, preparation: resolve(destination, 'preparation.json'), planning: { automatic: receipt.automatic, handoff: receipt.handoff } }, null, 2));
}
