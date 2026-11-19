// External fire diagnostic: receipt-bound native pixels, never authoring or acceptance.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { checkPackage, configuration, hashFile, requireNativeIdle, ROOT } from './visual-upgrade.mjs';
import { resolveAppLaunch, inspectLauncherExecution } from './app-launch.mjs';
import { inspectWalkthroughPng, inspectWalkthroughScreenshots } from './walkthrough-qa.mjs';
import { buildFireDetailFixtures } from './visual-effects-fire-detail-fixture.mjs';

const sha = b => createHash('sha256').update(b).digest('hex');
const save = (p, v) => writeFile(p, JSON.stringify(v, null, 2) + '\n');
const inside = (parent, file) => { const r = relative(parent, file); return r && !r.startsWith('..') && !isAbsolute(r); };
const vector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const sameSet = (a, b) => Array.isArray(a) && a.length === new Set(a).size && isDeepStrictEqual([...a].sort(), [...b].sort());
const PIPELINE = ['visual-effects-fire-detail-qa.mjs', 'visual-effects-fire-detail-fixture.mjs', 'visual-upgrade.mjs',
  'app-launch.mjs', 'package-verify.mjs', 'walkthrough-qa.mjs', 'walkthrough-contract.mjs', 'startup-entry.mjs',
  'startup-entry-package.mjs', 'cook-log.mjs', 'visual-upgrade-quality.mjs'];
const RUNTIME = ['BreziPawn.cpp', 'BreziPawn.h', 'BreziPawnAvatar.cpp', 'BreziPlayerController.cpp', 'BreziPlayerController.h',
  'BreziWalkingTraversal.cpp', 'BreziWalkingTraversal.h', 'BreziGameViewportClient.cpp', 'BreziGameViewportClient.h',
  'BreziOutputPolicy.h', 'BreziRenderQuality.cpp', 'BreziRenderQualityPolicy.h'];

export function fireDetailArguments(options, sandbox, fixturePath) {
  assert(['4k', 'retina'].includes(options.mode), 'Fire diagnostic output must be 4k or retina');
  assert(typeof options.night === 'boolean' && typeof options.offscreen === 'boolean');
  assert(isAbsolute(sandbox) && isAbsolute(fixturePath) && inside(sandbox, fixturePath), 'Fresh sandbox fixture required');
  return ['-windowed', '-ResX=1920', '-ResY=1080', '-nosplash', `-UserDir=${sandbox}/`, `-abslog=${sandbox}/runtime.log`,
    `-BreziOutput=${options.mode}`, '-BreziView=room-1-03', '-BreziRenderProfile=full', '-BreziFirstPerson',
    `-BreziWalkthrough=${fixturePath}`, '-BreziWalkthroughScreenshots', '-BreziTraversalExit',
    ...(options.night ? ['-BreziNight'] : []), ...(options.offscreen ? ['-RenderOffScreen', '-unattended'] : [])];
}

/** Inspect only fixed-pose source support and actual screenshot observations. */
export function inspectFireDetailRuntime(fixture, runtime, images, outcome) {
  const errors = [];
  const check = (ok, message) => { if (!ok && errors.length < 100) errors.push(message); };
  const required = fixture.requiredRegions.map(r => r.id);
  check(runtime?.schemaVersion === 1 && runtime.status === 'passed-continuous-walkthrough' && runtime.error === '', 'Native diagnostic fixture did not finish');
  check(isDeepStrictEqual(runtime?.fixture, fixture) && runtime?.sceneSha256 === fixture.sceneSha256, 'Native fixture or scene hash differs');
  check(runtime?.initialPlacements === 1 && runtime.completedSteps === fixture.steps.length, 'Exactly one initial placement and all diagnostic steps are required');
  check(runtime?.inputOpenCount === 0 && runtime.inputCloseCount === 0 && sameSet(runtime.openedDoors, []), 'Unexpected door interaction');
  check(sameSet(runtime?.visitedRegions, required), 'Diagnostic capture slots differ');
  check(runtime?.automatedInputMode === 'background-engine-bindings-without-os-capture' && runtime.automationStarted === true
    && runtime.foregroundCaptureVerified === false, 'Background diagnostic scope differs');
  const startMs = Date.parse(outcome.startedAt) - 1000, endMs = Date.parse(outcome.endedAt) + 1000;
  const recordedMs = Date.parse(runtime?.recordedAtUtc);
  check(Number.isFinite(recordedMs) && recordedMs >= startMs && recordedMs <= endMs, 'Stale native diagnostic report');
  const walking = runtime?.walking;
  check(walking?.contractLoaded === true && walking.worldContractValidated === true && walking.sceneSha256 === fixture.sceneSha256
    && Array.isArray(walking.worldContractErrors) && walking.worldContractErrors.length === 0
    && walking.successfulEntries === 1 && walking.cameraMode === 'walking'
    && walking.avatar?.thirdPersonRequested === false, 'Native source world or first-person camera differs');
  const samples = runtime?.path ?? [];
  check(samples.length > fixture.steps.length && samples.length <= 120000, 'Missing physical support observations');
  for (const [i, s] of samples.entries()) {
    check(vector(s.capsuleCenterCm) && Math.hypot(s.capsuleCenterCm[0] - fixture.startEyeCm[0], s.capsuleCenterCm[1] - fixture.startEyeCm[1]) <= .5
      && s.grounded === true && fixture.allowedSupportObjectIds.includes(s.supportObjectId)
      && s.unexpectedOverlap === false && Number.isFinite(s.eyeErrorCm) && s.eyeErrorCm <= .5,
    `Sample ${i}: camera placement, source floor or capsule overlap differs`);
  }
  let priorTime = -Infinity;
  for (const [i, c] of (runtime?.screenshots ?? []).entries()) {
    const stamp = Date.parse(c.recordedAtUtc);
    check(Number.isFinite(stamp) && stamp >= startMs && stamp <= endMs && stamp > priorTime, `Capture ${i}: stale or nonincreasing capture clock`);
    priorTime = stamp;
    check(vector(c.cameraEyeCm) && distance(c.cameraEyeCm, fixture.startEyeCm) <= .5
      && vector(c.cameraForward) && distance(c.cameraForward, fixture.startForward) <= .001,
    `Capture ${i}: rendered camera eye or direction differs`);
  }
  const screenshots = inspectWalkthroughScreenshots(fixture, runtime, images);
  errors.push(...screenshots.errors);
  return { status: errors.length ? 'failed' : 'native-fire-detail-diagnostic-pixels-validated', errors,
    captureCount: images.length, screenshotValidation: screenshots, visualQualityAccepted: false,
    motionAccepted: false, performanceAccepted: false, fullHouseWalkingAccepted: false,
    scope: 'Actual fixed-pose first-person scene screenshots and physical support samples. Distinct capture times permit temporal inspection; visible fire animation still requires image comparison. No current RHI/profile readback is provided by the existing walkthrough report.' };
}

async function execute(launch, args, evidence) {
  const startedAt = new Date().toISOString(), buffers = [];
  let bytes = 0, truncated = false, timedOut = false;
  const outcome = await new Promise(accept => {
    const child = spawn(launch.executable, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let killTimer, processError = null;
    const stop = () => { child.kill('SIGTERM'); killTimer ??= setTimeout(() => child.kill('SIGKILL'), 10000); };
    const timeout = setTimeout(() => { timedOut = true; stop(); }, 240000);
    for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => {
      bytes += chunk.length;
      if (bytes <= 64 * 1024 * 1024) buffers.push(chunk); else { truncated = true; stop(); }
    });
    child.once('error', error => { processError = String(error.message); });
    child.once('spawn', () => console.log(JSON.stringify({ event: 'native-fire-detail-process-started', pid: child.pid, evidence })));
    child.once('close', (code, signal) => {
      clearTimeout(timeout); clearTimeout(killTimer);
      accept({ pid: child.pid ?? null, code, signal, startedAt, endedAt: new Date().toISOString(), timedOut, truncated, processError });
    });
  });
  const log = Buffer.concat(buffers);
  await writeFile(resolve(evidence, 'process.log'), log); await save(resolve(evidence, 'process.json'), outcome);
  return { outcome, log };
}

export async function prepareFireDetail(outputArg, options) {
  const config = configuration({ ...process.env, DOM_VISUAL_OUTPUT: resolve(outputArg) });
  const receipt = await checkPackage(config), receiptPath = resolve(config.output, 'visual-package.json');
  assert(receipt.gameConfiguration === 'Shipping' && receipt.activeDesign === 'C/B/B' && receipt.streetAndRightSetbackMm === 3000);
  const receiptBytes = await readFile(receiptPath), receiptSha256 = sha(receiptBytes);
  const launch = await resolveAppLaunch(receipt.appPath, receipt.bundle);
  const clone = JSON.parse(await readFile(resolve(config.output, 'source-clone.json')));
  const runtimeSources = [];
  for (const name of RUNTIME) {
    const staged = resolve(config.project, 'Source/BreziTwin', name), workspace = resolve(ROOT, 'unreal/BreziTwin/Source/BreziTwin', name);
    const digest = await hashFile(staged), workspaceSha256 = await hashFile(workspace);
    if (name !== 'BreziRenderQualityPolicy.h')
      assert.equal(workspaceSha256, digest, `Current diagnostic source differs from the packaged source: ${name}`);
    assert.equal(digest, clone.sourceHashes.Source[`BreziTwin/${name}`], `Diagnostic source differs from pinned cloned runtime: ${name}`);
    runtimeSources.push({ name, staged, workspace, sha256: digest, workspaceSha256,
      workspaceMatchesPackagedSource: workspaceSha256 === digest,
      sourceBinding: name === 'BreziRenderQualityPolicy.h'
        ? 'Actual packaged staged policy hard-equals cloned runtime provenance. Mutable workspace policy is recorded separately; exact compiled Shipping native proof is verified by checkPackage.'
        : 'Fixture-controlling source hard-equals both pinned staged runtime and current workspace implementation.' });
  }
  const pipelineFiles = await Promise.all(PIPELINE.map(async name => ({ path: resolve(ROOT, 'scripts/unreal', name), sha256: await hashFile(resolve(ROOT, 'scripts/unreal', name)) })));
  const sourceNames = ['scene.json', 'walking.json', 'hidden-collision.json'];
  const bytes = await Promise.all(sourceNames.map(n => readFile(resolve(config.output, 'geometry', n))));
  const provenance = { sceneSha256: sha(bytes[0]), walkingSha256: sha(bytes[1]), hiddenCollisionSha256: sha(bytes[2]),
    helperSha256: pipelineFiles.find(f => f.path.endsWith('visual-effects-fire-detail-fixture.mjs')).sha256 };
  for (const [i, name] of ['walking.json', 'hidden-collision.json'].entries())
    assert.equal(await hashFile(resolve(config.project, 'Content/Data', name)), sha(bytes[i + 1]), 'Geometry differs from staged native data: ' + name);
  const prepared = buildFireDetailFixtures(...bytes.map(b => JSON.parse(b)), provenance);
  const invocation = `fire-detail-${options.night ? 'night' : 'day'}-${randomUUID()}`;
  const evidence = resolve(config.output, 'qa', invocation);
  const sandbox = resolve(homedir(), 'Library/Containers/local.brezi.twin/Data/Library/Application Support/BreziTwin/QA', invocation);
  await mkdir(resolve(config.output, 'qa'), { recursive: true });
  await mkdir(resolve(sandbox, '..'), { recursive: true });
  await mkdir(evidence, { recursive: false }); await mkdir(sandbox, { recursive: false });
  const fixture = prepared.automatic.fixture, fixtureBytes = Buffer.from(JSON.stringify(fixture, null, 2) + '\n');
  const fixturePath = resolve(sandbox, 'fixture.json');
  await writeFile(fixturePath, fixtureBytes); await writeFile(resolve(evidence, 'fixture.json'), fixtureBytes);
  await writeFile(resolve(evidence, 'package.json'), receiptBytes);
  const args = fireDetailArguments(options, sandbox, fixturePath);
  const row = { schemaVersion: 1, status: 'fire-detail-prepared-native-pending', startedAt: new Date().toISOString(),
    output: config.output, evidence, sandbox, receiptPath, receiptSha256, appPath: receipt.appPath, launch, args, options,
    fixtureSha256: sha(fixtureBytes), geometryInputFiles: sourceNames.map((name, i) => ({ path: resolve(config.output, 'geometry', name), sha256: sha(bytes[i]) })),
    runtimeSources, pipelineFiles, planning: prepared.automatic.planning,
    nativeSourceBinding: { method: 'checkPackage validates all packaged file hashes, source Content, Source/Config/Build inventories, exact Shipping target and executable against pinned clone/build provenance',
      gameConfiguration: receipt.gameConfiguration, nativeGame: receipt.nativeGame, unchangedRuntimeSources: receipt.unchangedRuntimeSources },
    contemporaneousRendererReadback: null, contemporaneousRenderProfileReadback: null,
    visualQualityAccepted: false, performanceAccepted: false, motionAccepted: false,
    scope: fixture.scope + ' Package and runtime source proof is complete; existing walkthrough screenshots provide no contemporaneous RHI or complete render-profile readback. Offscreen measurements are diagnostic only.' };
  await save(resolve(evidence, 'invocation.json'), row);
  return { config, receipt, receiptBytes, fixture, fixturePath, row };
}

export async function captureFireDetail(outputArg, options) {
  const prepared = await prepareFireDetail(outputArg, options), { config, fixture, row } = prepared;
  try {
    await requireNativeIdle();
    assert.equal(await hashFile(row.receiptPath), row.receiptSha256, 'Receipt changed before native launch');
    row.status = 'native-running'; await save(resolve(row.evidence, 'qa.json'), row);
    const { outcome, log } = await execute(row.launch, row.args, row.evidence); row.outcome = outcome;
    assert(outcome.code === 0 && outcome.signal === null && !outcome.timedOut && !outcome.truncated && !outcome.processError, 'Native process did not exit cleanly');
    const runtimeLog = await readFile(resolve(row.sandbox, 'runtime.log')).catch(e => { if (e.code === 'ENOENT') return Buffer.from(''); throw e; });
    await writeFile(resolve(row.evidence, 'runtime.log'), runtimeLog);
    row.entry = inspectLauncherExecution(row.launch, outcome, String(log) + '\n' + runtimeLog);
    assert(row.entry.errors.every(e => e === 'Engine initialization after app entry was not observed'), 'Native startup PID/entry chain differs');
    const diagnostics = resolve(row.sandbox, 'Saved/Diagnostics');
    const reports = (await readdir(diagnostics)).filter(n => /^walkthrough-.*\.json$/.test(n));
    assert.equal(reports.length, 1, 'Exactly one fresh native walkthrough report is required');
    const reportPath = resolve(diagnostics, reports[0]), reportBytes = await readFile(reportPath), runtime = JSON.parse(reportBytes);
    await writeFile(resolve(row.evidence, 'runtime.json'), reportBytes);
    const pixels = options.mode === '4k' ? [3840, 2160] : [1920, 1080], images = [];
    for (const capture of runtime.screenshots ?? []) {
      assert(fixture.requiredRegions.some(r => r.id === capture.regionId) && inside(diagnostics, resolve(capture.path)), 'Screenshot escaped invocation or fixture');
      const originalPath = resolve(capture.path), png = await readFile(originalPath), image = inspectWalkthroughPng(png, pixels);
      const path = resolve(row.evidence, `${capture.regionId}.png`); await writeFile(path, png);
      images.push({ regionId: capture.regionId, path, originalPath, recordedAtUtc: capture.recordedAtUtc,
        cameraEyeCm: capture.cameraEyeCm, cameraForward: capture.cameraForward, ...image });
    }
    row.images = images; row.validation = inspectFireDetailRuntime(fixture, runtime, images, outcome);
    assert.equal(row.validation.status, 'native-fire-detail-diagnostic-pixels-validated', row.validation.errors.join('; '));
    for (const f of [...row.geometryInputFiles, ...row.pipelineFiles]) assert.equal(await hashFile(f.path), f.sha256, 'Diagnostic input/helper changed during capture');
    assert.equal(await hashFile(prepared.fixturePath), row.fixtureSha256, 'Native fixture changed during capture');
    await checkPackage(config);
    assert.equal(await hashFile(row.receiptPath), row.receiptSha256, 'Package receipt changed during capture');
    Object.assign(row, { status: row.validation.status, originalReport: reportPath, runtimeReportSha256: sha(reportBytes),
      processLogSha256: sha(log), runtimeLogSha256: sha(runtimeLog), nativePayloadUnchangedAfterCapture: true,
      diagnosticClockSpanSeconds: images.length > 1 ? (Date.parse(images.at(-1).recordedAtUtc) - Date.parse(images[0].recordedAtUtc)) / 1000 : 0 });
  } catch (error) { row.status = 'failed'; row.error = String(error.stack ?? error); }
  row.endedAt = new Date().toISOString(); await save(resolve(row.evidence, 'qa.json'), row);
  console.log(JSON.stringify({ status: row.status, qaPath: resolve(row.evidence, 'qa.json'), captures: row.images?.map(i => i.path), error: row.error }, null, 2));
  if (row.status === 'failed') process.exitCode = 1;
  return row;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { output: { type: 'string' }, mode: { type: 'string', default: '4k' },
    night: { type: 'boolean', default: false }, offscreen: { type: 'boolean', default: false },
    'prepare-only': { type: 'boolean', default: false } }, allowPositionals: false });
  assert(values.output, 'Use --output <visual-effects-output> [--night] [--offscreen] [--prepare-only]');
  const options = { mode: values.mode, night: values.night, offscreen: values.offscreen };
  if (values['prepare-only']) {
    const { row } = await prepareFireDetail(values.output, options);
    console.log(JSON.stringify({ status: row.status, invocationPath: resolve(row.evidence, 'invocation.json'), args: row.args }, null, 2));
  } else await captureFireDetail(values.output, options);
}
