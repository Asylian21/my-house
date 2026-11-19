// External source-bound native inspection poses. Does not edit packaged data.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const inside = (p, r) => p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3];
const cmBounds = b => ({ min: [b.min[0] / 10, -b.max[1] / 10, b.min[2] / 10],
  max: [b.max[0] / 10, -b.min[1] / 10, b.max[2] / 10] });

export function kitchenSillFixtures(scene, walking, hidden, provenance) {
  assert.deepEqual(scene.activeDesign, { variant: 'C', heatingLayout: 'B', livingLayout: 'B' });
  assert.equal(walking.provenance.sceneSha256, provenance.sceneSha256);
  assert.equal(hidden.sourceManifestSha256, provenance.sceneSha256);
  const room = scene.interior.rooms.find(row => row.id === 'ROOM-1-03');
  const sill = scene.objects.find(row => /EAST-04.*vnútorný parapet$/.test(row.name));
  assert(room && sill, 'Kitchen room/window source required');
  const center = scene.sceneCenterMm;
  const rectsCm = room.rectsMm.map(r => [(r.x0 - center.x) / 10, (center.y - r.y1) / 10,
    (r.x1 - center.x) / 10, (center.y - r.y0) / 10]);
  const obstacles = [...scene.objects.filter(row => row.enabled && !row.metadata?.doorId && !row.metadata?.walkSurface
    && (row.metadata?.babylonCheckCollisions || row.metadata?.cameraOccluder))
    .map(row => ({ ...cmBounds(row.boundsMm), id: row.id })),
  ...hidden.objects.map(row => ({ ...row.nativeBoundsCm, id: row.id }))]
    .filter(b => b.min[2] < walking.capsuleHalfHeightCm * 2 && b.max[2] > walking.maxStepHeightCm);
  const radius = walking.capsuleRadiusCm + 3;
  const scope = 'Two separate source-supported kitchen poses, each with repeated capture slots. '
    + 'The existing walkthrough contract constrains automatic camera pitch to horizontal. After handoff, use actual mouse input to look down about 30 degrees and move along the worktop. '
    + 'Fixture preparation and screenshot timing alone do not establish absence of visible flicker.';
  return [{ id: 'north-oblique', eye: [1125, -120], target: [1249.4, -145, 90] },
    { id: 'south-oblique', eye: [1125, -195], target: [1249.4, -175, 90] }].map(pose => {
    const startEyeCm = [...pose.eye, walking.eyeHeightCm];
    assert(rectsCm.some(r => inside(startEyeCm, r)), 'Pose outside kitchen');
    const blockers = obstacles.filter(b => pose.eye[0] > b.min[0] - radius && pose.eye[0] < b.max[0] + radius
      && pose.eye[1] > b.min[1] - radius && pose.eye[1] < b.max[1] + radius);
    assert.equal(blockers.length, 0, 'Conservatively blocked pose: ' + blockers.map(row => row.id));
    const floor = walking.walkSurfaces.filter(row => row.kind === 'interior' && inside(pose.eye,
      [row.nativeBoundsCm.min[0], row.nativeBoundsCm.min[1], row.nativeBoundsCm.max[0], row.nativeBoundsCm.max[1]]));
    assert(floor.some(row => row.sourceId.includes('1.03')), 'Source kitchen floor support missing');
    const dx = pose.target[0] - pose.eye[0], dy = pose.target[1] - pose.eye[1], distance = Math.hypot(dx, dy);
    const startForward = [dx / distance, dy / distance, 0];
    const make = count => {
      const requiredRegions = Array.from({ length: count }, (_, i) => ({
        id: `ROOM-1-03_SILL-${pose.id}-${i}`, label: `Kitchen sill ${pose.id} capture ${i + 1}`,
        kind: 'diagnostic-capture-slot', sourceRegionId: room.id,
        source: 'scene.interior.rooms[id=ROOM-1-03]', rectsCm,
      }));
      return { schemaVersion: 1, status: 'diagnostic-prepared-native-pending', coordinateSystem: 'unreal-centimeters',
        sceneSha256: provenance.sceneSha256, provenance, activeDesign: scene.activeDesign, startEyeCm, startForward,
        requiredRegions, allowedSupportObjectIds: walking.walkSurfaces.map(row => row.objectId),
        steps: requiredRegions.map((row, i) => ({ id: `sill-${pose.id}-${i}`, kind: 'visit', regionId: row.id,
          targetCm: [...pose.eye, 0] })), scope };
    };
    return { id: pose.id, automatic: make(6), handoff: make(1), planning: {
      eyeCm: startEyeCm, sillTargetCm: pose.target, horizontalDistanceCm: distance,
      suggestedManualPitchDegrees: -Math.atan2(walking.eyeHeightCm - pose.target[2], distance) * 180 / Math.PI,
      floorObjectIds: floor.map(row => row.objectId), conservativeCapsuleClearanceCm: radius } };
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [outputArg] = process.argv.slice(2);
  assert(outputArg, 'Use kitchen-sill-fixture.mjs <visual-output-directory>');
  const output = resolve(outputArg), destination = resolve(output, 'kitchen-sill-fixtures');
  const names = ['scene.json', 'walking.json', 'hidden-collision.json'];
  const bytes = await Promise.all(names.map(name => readFile(resolve(output, 'geometry', name))));
  const helperPath = fileURLToPath(import.meta.url);
  const provenance = { sceneSha256: sha(bytes[0]), walkingSha256: sha(bytes[1]), hiddenCollisionSha256: sha(bytes[2]),
    helperSha256: sha(await readFile(helperPath)) };
  const poses = kitchenSillFixtures(...bytes.map(value => JSON.parse(value)), provenance);
  await mkdir(destination, { recursive: true });
  const flags = ['-BreziView=room-1-03', '-BreziRenderProfile=full', '-BreziOutput=retina', '-BreziFirstPerson', '-BreziWalkthroughScreenshots'];
  const paths = [];
  for (const pose of poses) for (const mode of ['automatic', 'handoff']) {
    const path = resolve(destination, `sill-${pose.id}-${mode}.json`);
    await writeFile(path, JSON.stringify(pose[mode], null, 2) + '\n');
    paths.push({ pose: pose.id, mode, path, sha256: sha(await readFile(path)), planning: pose.planning,
      flags: [...flags, `-BreziWalkthrough=${path}`, ...(mode === 'automatic' ? ['-BreziTraversalExit'] : [])] });
  }
  const preparation = { status: 'diagnostic-prepared-native-pending', paths, provenance,
    handoff: 'After the single native capture and report completion the app remains open. Press Escape OR F2 once to resume pointer navigation, pitch down by the suggested angle, and inspect the sill while moving the view. Do not press both controls consecutively.',
    scope: poses[0].automatic.scope };
  await writeFile(resolve(destination, 'preparation.json'), JSON.stringify(preparation, null, 2) + '\n');
  console.log(JSON.stringify(preparation, null, 2));
}
