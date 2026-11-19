// Native avatar-height images and diagnostics bound to the new package receipt.
// GUI/control review is explicit; original native pixels are retained unchanged.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { checkPackage, configuration } from './avatar-height-package.mjs';
import { hashFile, inventory, requireNativeIdle } from './visual-upgrade.mjs';
import { inspectLauncherExecution, resolveAppLaunch } from './app-launch.mjs';
import { executeGuiLaunch, prepareProcessObserver, validateGuiProcessEvidence } from './visual-upgrade-gui-launch.mjs';
import { inspectInteractiveRuntime, interactiveArguments } from './visual-upgrade-interactive.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const within = (parent, file) => { const name = relative(parent, file); return name && !name.startsWith('..') && !isAbsolute(name); };
const near = (actual, expected, label, tolerance = 0.02) => assert(Number.isFinite(actual)
  && Math.abs(actual - expected) < tolerance, label + ': expected ' + expected + ', received ' + actual);
export const HEIGHT_CASES = Object.freeze([
  { id: 'height-198', heightCm: 198, eyeHeightCm: 187, halfHeightCm: 99, mode: 0 },
  { id: 'height-161', heightCm: 161, eyeHeightCm: 150, halfHeightCm: 80.5, mode: 1 },
  { id: 'height-custom-183-5', heightCm: 183.5, eyeHeightCm: 172.5, halfHeightCm: 91.75, mode: 2 }
]);

export function inspectCaptureContext(runtime, expectedContext) {
  assert(['play', 'pause'].includes(expectedContext), 'Explicit gameplay capture context required');
  const actual = runtime.gameplayUI;
  assert(actual && typeof actual.controlsOpen === 'boolean'
    && ['play', 'pause'].includes(actual.context), 'Native gameplay UI context/menu readback is missing');
  assert(actual.context === expectedContext && actual.controlsOpen === (expectedContext === 'pause'),
    'Native capture changed gameplay context or displayed the wrong menu state');
  assert(actual.automationActive === true, 'Explicit engine-controlled capture automation was not accepted');
  if (expectedContext === 'play') assert(runtime.walking?.navigationActive === true && actual.navigationActive === true,
    'Native play capture did not retain its automated navigation state');
  else assert(actual.menuSection === 2, 'Native pause capture must show the controls section');
  return { status: 'native-gameplay-capture-context-and-menu-state-validated',
    context: actual.context, controlsOpen: actual.controlsOpen, menuSection: actual.menuSection,
    automationActive: actual.automationActive, navigationActive: actual.navigationActive,
    scope: 'Engine-controlled diagnostic capture; no macOS keyboard, pointer or foreground-input proof.' };
}

export function inspectHeightRuntime(runtime, expected, sceneSha256) {
  assert(runtime.presentation?.initialized === true && runtime.presentation.outputSelectionValid === true
    && runtime.presentation.targetMatchesOutputContract === true, 'Native presentation did not initialize with valid capture output');
  const walking = runtime.walking, avatar = walking?.avatar, camera = walking?.presentationCamera;
  assert(walking?.cameraMode === 'walking' && walking.contractLoaded === true && walking.worldContractValidated === true
    && walking.worldContractErrors?.length === 0 && walking.sceneSha256 === sceneSha256, 'Native walking world differs from packaged architecture');
  assert(walking.characterMovementMode === 'Walking' && walking.successfulEntries > 0
    && walking.groundedEyeSamples > 0, 'No grounded CharacterMovement walking sample');
  assert(avatar && avatar.thirdPersonRequested === false && avatar.visible === false, 'First-person view was not retained');
  assert(Array.isArray(camera?.eyeCm) && camera.eyeCm.length === 3 && Array.isArray(walking.currentCameraEyeCm)
    && walking.currentCameraEyeCm.length === 3, 'Physical/rendered camera coordinates missing');
  for (let axis = 0; axis < 3; axis++) near(camera.eyeCm[axis], walking.currentCameraEyeCm[axis], 'First-person rendered eye axis ' + axis);
  const heightCm = expected?.heightCm ?? avatar.heightCm;
  assert(Number.isFinite(heightCm) && heightCm >= 100 && heightCm <= 230, 'Invalid final native avatar height');
  const eyeHeightCm = expected?.eyeHeightCm ?? heightCm - 11, halfHeightCm = expected?.halfHeightCm ?? heightCm / 2;
  near(avatar.heightCm, heightCm, 'Avatar height');
  near(walking.expectedEyeHeightCm, eyeHeightCm, 'Expected eye height');
  near(walking.capsuleHalfHeightCm, halfHeightCm, 'Physical capsule half-height');
  near(avatar.eyeBelowCrownCm, 11, 'Eye-to-crown estimate');
  if (expected) assert(avatar.heightMode === expected.mode, 'Selected avatar-height mode differs');
  if (Number.isFinite(expected?.customHeightCm)) near(avatar.customHeightCm, expected.customHeightCm, 'Remembered custom height');
  else if (expected?.mode === 2) near(avatar.customHeightCm, heightCm, 'Custom height');
  for (const name of ['lastMeasuredEyeHeightCm', 'minMeasuredEyeHeightCm', 'maxMeasuredEyeHeightCm'])
    near(walking[name], eyeHeightCm, name);
  assert(Number.isFinite(walking.maxEyeHeightErrorCm) && walking.maxEyeHeightErrorCm < 0.02,
    'Ground-referenced eye error must be under 0.02 cm');
  return { status: 'native-avatar-body-capsule-and-first-person-eye-validated', heightCm, eyeHeightCm, halfHeightCm,
    mode: avatar.heightMode, customHeightCm: avatar.customHeightCm, firstPerson: true, walking: true,
    maxEyeHeightErrorCm: walking.maxEyeHeightErrorCm, groundedEyeSamples: walking.groundedEyeSamples,
    renderedEyeCm: camera.eyeCm, capsuleCenterCm: walking.currentCapsuleCenterCm, supportObjectId: walking.currentSupportObjectId };
}
async function artifact(file, parent) {
  const path = resolve(file); assert(within(parent, path), 'Native artifact escaped the fresh diagnostics directory');
  const stat = await lstat(path); assert(stat.isFile() && !stat.isSymbolicLink() && stat.size > 0
    && await realpath(path) === path, 'Native artifact is not a regular canonical file');
  return path;
}
async function preferences(sandbox) {
  const matches = [];
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      assert(!entry.isSymbolicLink(), 'A QA sandbox contains a symlink');
      const file = resolve(directory, entry.name);
      if (entry.isDirectory()) await visit(file);
      else if (entry.isFile() && entry.name === 'BreziAvatarHeight.ini') matches.push(file);
    }
  }
  await visit(sandbox); return matches;
}

async function restorePlan(sourceSuitePath, config, receiptSha256) {
  assert(typeof sourceSuitePath === 'string' && isAbsolute(sourceSuitePath), 'Restore requires --from-suite with an absolute menu suite path');
  const source = await artifact(sourceSuitePath, config.output), sourceBytes = await readFile(source), suite = JSON.parse(sourceBytes);
  assert(suite.options?.action === 'menu' && suite.status === 'avatar-height-native-qa-validated-awaiting-image-and-control-review'
    && suite.receiptSha256 === receiptSha256 && suite.cases?.length === 1, 'Restore requires a successful menu suite for this exact package');
  const row = suite.cases[0];
  assert(row.status === 'avatar-height-native-capture-validated-awaiting-image-and-control-review'
    && row.savedPreference && within(config.output, row.evidence), 'Successful menu preference evidence is required');
  const userDirectory = await realpath(row.userDirectory ?? row.sandbox);
  assert(userDirectory === (row.userDirectory ?? row.sandbox) && isAbsolute(userDirectory), 'Menu UserDir changed');
  const runtimePath = await artifact(resolve(row.evidence, 'runtime.json'), config.output), runtimeBytes = await readFile(runtimePath);
  assert(sha(runtimeBytes) === row.runtimeReportSha256, 'Source menu runtime changed');
  const runtime = JSON.parse(runtimeBytes), avatar = runtime.walking?.avatar;
  assert(runtime.processId === row.outcome?.pid && runtime.status === 'capture-complete'
    && avatar && [0, 1, 2].includes(avatar.heightMode), 'Source menu runtime identity or avatar mode differs');
  const preference = row.savedPreference;
  assert(within(userDirectory, preference.originalPath) && await hashFile(preference.originalPath) === preference.sha256
    && await hashFile(preference.evidencePath) === preference.sha256, 'Saved menu preference changed');
  const originalArtifacts = Object.fromEntries(Object.entries(await inventory(resolve(userDirectory, 'Saved/Diagnostics')))
    .map(([name, digest]) => [resolve(userDirectory, 'Saved/Diagnostics', name), digest]));
  const liveProcessReports = [];
  for (const name of ['initializer.json', 'shutdown.json']) {
    const path = resolve(userDirectory, 'Saved/Diagnostics/AX', name), originalSha256 = originalArtifacts[path];
    assert(/^[a-f0-9]{64}$/.test(originalSha256 ?? ''), 'Successful menu must retain its native AX process report: ' + name);
    const report = await read(path);
    if (name === 'initializer.json') assert(originalSha256 === row.initializerReport.sha256, 'Original menu initializer has already been replaced');
    else assert(report.nativeProcessId === runtime.processId, 'Original menu shutdown report belongs to another process');
    // These two app-owned paths are rewritten at process startup/shutdown. All
    // prior bytes are snapshotted before that declared lifecycle transition.
    liveProcessReports.push({ name, path, originalSha256,
      lifecycle: 'Exact app-owned AX process report, rewritten per process. Original bytes are retained in an immutable pre-restore snapshot.' });
    delete originalArtifacts[path];
  }
  for (const name of ['runtime.log', 'gui-native.stdout.log', 'gui-native.stderr.log']) {
    const file = resolve(userDirectory, name);
    try { originalArtifacts[file] = await hashFile(file); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  originalArtifacts[source] = sha(sourceBytes); originalArtifacts[runtimePath] = sha(runtimeBytes);
  originalArtifacts[preference.originalPath] = preference.sha256; originalArtifacts[preference.evidencePath] = preference.sha256;
  return { sourceSuitePath: source, sourceSuiteSha256: sha(sourceBytes), sourceBytes, userDirectory,
    sourceRuntimePath: runtimePath, sourceRuntimeSha256: sha(runtimeBytes), originalNativeProcessId: runtime.processId,
    savedPreference: preference, originalArtifacts,
    liveProcessReports,
    expected: { id: 'height-restore', heightCm: avatar.heightCm, eyeHeightCm: runtime.walking.expectedEyeHeightCm,
      halfHeightCm: runtime.walking.capsuleHalfHeightCm, mode: avatar.heightMode, customHeightCm: avatar.customHeightCm } };
}
async function verifyRestoreSource(plan) {
  for (const [file, digest] of Object.entries(plan.originalArtifacts))
    assert(await hashFile(file) === digest, 'Restore changed an original menu diagnostic/log/preference: ' + file);
}
async function inspectNativeInitializer(userDirectory, outcome, evidence) {
  const file = await artifact(resolve(userDirectory, 'Saved/Diagnostics/AX/initializer.json'), resolve(userDirectory, 'Saved/Diagnostics'));
  const stat = await lstat(file), bytes = await readFile(file), report = JSON.parse(bytes);
  assert(stat.mtimeMs >= Date.parse(outcome.startedAt) - 1000 && stat.mtimeMs <= Date.parse(outcome.endedAt) + 1000,
    'AX initializer live report was not freshly written during the new process');
  assert(report.schemaVersion === 1 && report.phase === 'queues-drained-before-slate-shutdown'
    && report.installedAtObjectiveCLoad === true && report.installationError === 'none'
    && report.engineGuard === '5.8.2-56702186-non-licensee' && report.engineDeallocUnchanged === true
    && report.shutdownStarted === true && report.outstanding === 0, 'New process AX initializer/shutdown report is incomplete');
  assert(report.nativeWindowBindingPolicy === 'registered-NSWindow-pointer-identity-class-and-AXWindow-property-readback'
    && Number.isInteger(report.nativeWindowBindings) && report.nativeWindowBindings > 0
    && Number.isInteger(report.nativeWindowBindingMisses) && report.nativeWindowBindingMisses >= 0,
    'Native AXWindow bindings were not read back against registered NSWindow objects');
  const snapshotPath = resolve(evidence, 'AX-initializer-process.json');
  await writeFile(snapshotPath, bytes, { flag: 'wx' });
  return { status: 'fresh-native-ax-initializer-and-drained-shutdown-report-validated', path: file,
    snapshotPath, sha256: sha(bytes), observedNativeProcessId: outcome.pid, reportContainsProcessId: false,
    phase: report.phase, outstanding: report.outstanding, nativeWindowBindings: report.nativeWindowBindings,
    nativeWindowBindingMisses: report.nativeWindowBindingMisses, modifiedAt: stat.mtime.toISOString(),
    scope: 'Known live report validated by its native shutdown fields and write time within the separately observed process. Original menu report bytes remain in the immutable pre-restore snapshot.' };
}

async function inspectNativeShutdown(userDirectory, outcome, evidence) {
  const path = await artifact(resolve(userDirectory, 'Saved/Diagnostics/AX/shutdown.json'), resolve(userDirectory, 'Saved/Diagnostics'));
  const stat = await lstat(path), bytes = await readFile(path), report = JSON.parse(bytes);
  assert(stat.mtimeMs >= Date.parse(outcome.startedAt) - 1000 && stat.mtimeMs <= Date.parse(outcome.endedAt) + 1000,
    'AX shutdown report was not freshly written during this process');
  assert(report.schemaVersion === 1 && report.nativeProcessId === outcome.pid
    && report.phase === 'queues-drained-before-slate-shutdown' && report.status === 'shutdown-handler-handoff-recorded'
    && report.slateDeactivatedOnGameThread === true && report.mainObservedExactInertHandler === true
    && report.inertOffMainDeactivations === 0 && report.offGameThreadLookups === 0
    && report.nativeCacheEmptyAfterDrain === true && report.stockUpdaterAndCacheStringsUnchanged === true,
    'Native AX shutdown handoff or process identity differs');
  const snapshotPath = resolve(evidence, 'AX-shutdown-process.json');
  await writeFile(snapshotPath, bytes, { flag: 'wx' });
  return { status: 'fresh-native-pid-bound-ax-shutdown-report-validated', path, snapshotPath,
    sha256: sha(bytes), processId: report.nativeProcessId, modifiedAt: stat.mtime.toISOString() };
}

export async function runHeightQA(options, config = configuration()) {
  assert(['captures', 'menu', 'restore'].includes(options.action), 'Use captures, menu or restore');
  assert(!options.regression || options.action === 'menu', 'Slate regression is only available in a fresh menu QA process');
  assert(Number.isInteger(options.warmupFrames) && options.warmupFrames >= 240 && options.warmupFrames <= 36000, 'Invalid warmup count');
  assert(Number.isInteger(options.frames) && options.frames >= 240 && options.frames <= 36000, 'Invalid frame count');
  assert(options.expectedHeight === null || Number.isFinite(options.expectedHeight)
    && options.expectedHeight >= 100 && options.expectedHeight <= 230, 'Expected height must be 100–230 cm');
  await requireNativeIdle();
  const receipt = await checkPackage(config), receiptPath = resolve(config.output, 'avatar-package.json');
  const receiptSha256 = await hashFile(receiptPath), launch = await resolveAppLaunch(receipt.appPath);
  assert.deepEqual(launch, receipt.bundle.launch, 'Native launch differs from exact candidate package');
  const restoration = options.action === 'restore' ? await restorePlan(options.fromSuite, config, receiptSha256) : null;
  if (restoration) await verifyRestoreSource(restoration);
  const walkingPath = resolve(config.project, 'Content/Data/walking.json'), walkingBytes = await readFile(walkingPath);
  const walking = JSON.parse(walkingBytes), viewsPath = resolve(config.project, 'Content/Data/viewpoints.json');
  const viewsBytes = await readFile(viewsPath), views = JSON.parse(viewsBytes);
  const viewIds = new Set((views.views ?? views.viewpoints).map(view => view.id));
  assert(viewIds.has('interior'), 'Packaged interior viewpoint is missing');
  const session = resolve(config.output, 'qa', `avatar-${options.action}-${Date.now()}-${randomUUID()}`);
  await mkdir(session, { recursive: true });
  const processObserver = await prepareProcessObserver(resolve(session, 'process-observer'));
  const suite = { schemaVersion: 1, status: 'running', session, startedAt: new Date().toISOString(),
    receiptPath, receiptSha256, sourceMapPath: receipt.sourceMapPath, sourceMapSha256: receipt.sourceMapSha256,
    appPath: receipt.appPath, activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000, options, processObserver, cases: [],
    nativeImagePixelsEdited: false, controlsAccepted: false, visualReviewPassed: false, performanceAccepted: false,
    scope: 'Explicit engine-controlled diagnostic GUI capture bound to the Shipping Metal package. Body/capsule/eye and actual menu context readbacks are validated. No macOS keyboard, pointer or foreground-input proof; original image review remains separate.' };
  if (restoration) {
    for (const live of restoration.liveProcessReports) {
      const originalBytes = await readFile(live.path);
      assert(sha(originalBytes) === live.originalSha256, 'Menu AX process report changed before snapshot');
      live.snapshotPath = resolve(session, 'source-menu-AX-' + live.name);
      await writeFile(live.snapshotPath, originalBytes, { flag: 'wx' });
      restoration.originalArtifacts[live.snapshotPath] = live.originalSha256;
    }
    await verifyRestoreSource(restoration);
    const { sourceBytes, ...binding } = restoration;
    suite.restoreSource = binding;
    await writeFile(resolve(session, 'source-menu-suite.json'), sourceBytes);
  }
  const cases = options.action === 'captures' ? HEIGHT_CASES : restoration ? [restoration.expected] : [{ id: 'pause-controls', ...(options.expectedHeight === null ? {} : {
    heightCm: options.expectedHeight, eyeHeightCm: options.expectedHeight - 11, halfHeightCm: options.expectedHeight / 2,
    mode: options.expectedHeight === 198 ? 0 : options.expectedHeight === 161 ? 1 : 2 }) }];
  for (const expected of cases) {
    await requireNativeIdle(); await checkPackage(config);
    if (restoration) await verifyRestoreSource(restoration);
    const evidence = resolve(session, expected.id); await mkdir(evidence);
    const userDirectory = restoration?.userDirectory ?? resolve(homedir(), 'Library/Containers/local.brezi.twin/Data/Library/Application Support/BreziTwin/QA',
      `avatar-height-${expected.id}-${randomUUID()}`);
    if (!restoration) { await mkdir(resolve(userDirectory, '..'), { recursive: true }); await mkdir(userDirectory); }
    // GUI launch helpers use exclusive fixed stream filenames. Give only those
    // streams a fresh leaf while the actual app reuses the original menu UserDir.
    const sandbox = restoration ? resolve(userDirectory, 'restore-streams-' + randomUUID()) : userDirectory;
    if (restoration) await mkdir(sandbox);
    const runtimeLogPath = resolve(userDirectory, restoration ? 'runtime-restore-' + randomUUID() + '.log' : 'runtime.log');
    const captureOptions = { context: options.action === 'menu' ? 'pause' : 'play',
      section: options.action === 'menu' ? 'controls' : null, view: 'interior',
      warmupFrames: options.warmupFrames, frames: options.frames, night: false, installed: false, label: null };
    // The existing gameplay UI capture owns a real walking entry. CaptureScene
    // intentionally suppresses ordinary auto-walking and cannot prove eye height.
    const args = [...interactiveArguments(captureOptions, userDirectory).map(arg => arg.startsWith('-abslog=') ? '-abslog=' + runtimeLogPath
      : arg === '-BreziOutput=retina' ? '-BreziOutput=4k' : arg), '-BreziFirstPerson', '-BreziAvatarHeightCaptureAutomation',
      ...(options.action === 'captures' ? [`-BreziAvatarHeight=${expected.heightCm}`] : []),
      ...(options.regression ? ['-BreziAvatarHeightRegression'] : [])];
    assert(!restoration || !args.some(arg => arg.startsWith('-BreziAvatarHeight=')), 'Restore must load the saved setting without a height override');
    const row = { id: expected.id, view: 'interior', evidence, sandbox, userDirectory, runtimeLogPath, expected,
      options: { ...captureOptions, guiLaunch: true, offscreen: false }, args, status: 'starting', startedAt: new Date().toISOString() };
    suite.cases.push(row); await save(resolve(session, 'suite.json'), suite); await save(resolve(evidence, 'launch.json'), row);
    console.log(JSON.stringify({ event: 'avatar-height-native-launch-ready', session, evidence, sandbox, userDirectory,
      action: options.action, heightCm: expected.heightCm ?? null, warmupFrames: options.warmupFrames, appPath: receipt.appPath }));
    try {
      const { outcome, log } = await executeGuiLaunch(launch, args, evidence, row, processObserver);
      row.outcome = outcome; row.guiNativeProcess = await validateGuiProcessEvidence(row, processObserver, launch);
      if (restoration) assert(outcome.pid !== restoration.originalNativeProcessId, 'Restore did not use a new native process');
      const runtimeLog = await readFile(runtimeLogPath).catch(error => { if (error.code === 'ENOENT') return Buffer.from(''); throw error; });
      await writeFile(resolve(evidence, 'runtime.log'), runtimeLog);
      row.entry = inspectLauncherExecution(launch, outcome, String(log) + '\n' + runtimeLog);
      assert(row.entry.errors.every(error => error === 'Engine initialization after app entry was not observed'), 'Native startup chain failed');
      const diagnostics = resolve(userDirectory, 'Saved/Diagnostics'), names = await readdir(diagnostics);
      const reports = names.filter(name => name.endsWith('.json')), images = names.filter(name => name.endsWith('.png'));
      if (!restoration) assert(reports.length === 1 && images.length === 1, 'Expected exactly one new native report and PNG');
      const matchingReports = [];
      for (const name of reports) {
        const path = await artifact(resolve(diagnostics, name), diagnostics), bytes = await readFile(path);
        if (JSON.parse(bytes).processId === outcome.pid) matchingReports.push({ path, bytes });
      }
      assert(matchingReports.length === 1, 'Expected exactly one runtime report from this new native PID');
      const originalReport = matchingReports[0].path, reportBytes = matchingReports[0].bytes;
      const runtime = JSON.parse(reportBytes), originalCapture = await artifact(runtime.screenshotPath, diagnostics);
      assert(images.includes(relative(diagnostics, originalCapture)), 'Native report does not bind an image in its diagnostics directory');
      if (restoration) assert(!(originalReport in restoration.originalArtifacts) && !(originalCapture in restoration.originalArtifacts), 'Restore replaced an original menu artifact');
      const png = await readFile(originalCapture);
      const image = inspectInteractiveRuntime(runtime, png, outcome, captureOptions, viewIds);
      const captureContext = inspectCaptureContext(runtime, captureOptions.context);
      const height = inspectHeightRuntime(runtime, Number.isFinite(expected.heightCm) ? expected : null, walking.provenance.sceneSha256);
      row.initializerReport = await inspectNativeInitializer(userDirectory, outcome, evidence);
      row.shutdownReport = await inspectNativeShutdown(userDirectory, outcome, evidence);
      if (options.regression) {
        const path = await artifact(resolve(diagnostics, 'AvatarHeight/regression.json'), diagnostics);
        const bytes = await readFile(path), report = JSON.parse(bytes), stat = await lstat(path);
        assert(report.processId === outcome.pid && report.status === 'passed'
          && Array.isArray(report.steps) && report.steps.length >= 6
          && report.steps.every(step => step.passed === true), 'Native Slate height regression did not pass in this process');
        assert(stat.mtimeMs >= Date.parse(outcome.startedAt) - 1000 && stat.mtimeMs <= Date.parse(outcome.endedAt) + 1000,
          'Native Slate regression report was not freshly written');
        const snapshotPath = resolve(evidence, 'AvatarHeight-regression.json');
        await writeFile(snapshotPath, bytes, { flag: 'wx' });
        row.slateRegression = { status: report.status, path, snapshotPath, sha256: sha(bytes), processId: report.processId,
          scope: 'Real Slate field/button callback integration in a native Shipping process; does not certify macOS physical keyboard input.' };
      }
      const preferenceFiles = await preferences(userDirectory);
      if (options.action === 'captures') assert(preferenceFiles.length === 0, 'Session CLI override wrote an avatar-height preference');
      else {
        assert(preferenceFiles.length <= 1, 'Multiple avatar-height preference files were written');
        if (preferenceFiles.length) {
          const preferenceBytes = await readFile(preferenceFiles[0]);
          await writeFile(resolve(evidence, 'BreziAvatarHeight.ini'), preferenceBytes);
          row.savedPreference = { originalPath: preferenceFiles[0], sha256: sha(preferenceBytes), evidencePath: resolve(evidence, 'BreziAvatarHeight.ini') };
          const preferenceText = preferenceBytes.toString('utf8');
          assert(Number(/^ModeV1=(\d+)\s*$/m.exec(preferenceText)?.[1]) === runtime.walking.avatar.heightMode, 'Saved mode differs from applied native mode');
          near(Number(/^CustomCmV1=([\d.]+)\s*$/m.exec(preferenceText)?.[1]), runtime.walking.avatar.customHeightCm, 'Saved custom height');
        }
      }
      const transitionLog = runtimeLog.toString('utf8');
      row.heightTransitions = [...transitionLog.matchAll(/BreziAvatarHeight mode=(\d+) bodyCm=([\d.]+) eyeCm=([\d.]+) halfCm=([\d.]+) customCm=([\d.]+) persisted=(\d) walking=(\d) feetDeltaCm=([-\d.]+)/g)]
        .map(match => ({ mode: Number(match[1]), heightCm: Number(match[2]), eyeHeightCm: Number(match[3]), halfHeightCm: Number(match[4]),
          customHeightCm: Number(match[5]), persisted: match[6] === '1', walking: match[7] === '1', feetDeltaCm: Number(match[8]) }));
      for (const change of row.heightTransitions) if (change.walking) near(change.feetDeltaCm, 0, 'Height-change foot preservation');
      await writeFile(resolve(evidence, 'runtime.json'), reportBytes); await writeFile(resolve(evidence, 'capture.png'), png);
      Object.assign(row, { status: 'avatar-height-native-capture-validated-awaiting-image-and-control-review', image, captureContext, height,
        originalReport, originalCapture, screenshotPath: resolve(evidence, 'capture.png'),
        runtimeReportSha256: sha(reportBytes), screenshotSha256: sha(png), runtimeLogSha256: sha(runtimeLog),
        walking: runtime.walking, renderSettings: runtime.renderSettings, cliOverridePersisted: options.action === 'captures' ? false : null });
      assert(await hashFile(originalReport) === row.runtimeReportSha256 && await hashFile(originalCapture) === row.screenshotSha256, 'Original native pixels/report changed while copied');
      await checkPackage(config);
      assert(await hashFile(receiptPath) === receiptSha256 && await hashFile(receipt.sourceMapPath) === receipt.sourceMapSha256
        && await hashFile(walkingPath) === sha(walkingBytes) && await hashFile(viewsPath) === sha(viewsBytes), 'Package/source binding changed during QA');
    } catch (error) { row.status = 'failed'; row.error = String(error.stack ?? error); }
    if (restoration) {
      try {
        await verifyRestoreSource(restoration);
        row.originalMenuArtifactsPreserved = true;
        row.savedPreferenceLoadedInNewProcess = row.status !== 'failed';
      } catch (error) {
        row.status = 'failed'; row.error = [row.error, String(error.stack ?? error)].filter(Boolean).join('\n');
      }
    }
    row.endedAt = new Date().toISOString(); await save(resolve(evidence, 'qa.json'), row); await save(resolve(session, 'suite.json'), suite);
    if (row.status === 'failed') break;
  }
  let passed = suite.cases.length === cases.length && suite.cases.every(row => row.status !== 'failed');
  try {
    if (passed && options.action === 'captures') {
      assert(new Set(suite.cases.map(row => row.screenshotSha256)).size === HEIGHT_CASES.length, 'Different heights rendered identical native PNGs');
      const first = suite.cases[0];
      for (const row of suite.cases.slice(1)) {
        for (let axis = 0; axis < 2; axis++) near(row.height.capsuleCenterCm[axis], first.height.capsuleCenterCm[axis], 'Static arrival capsule axis ' + axis);
        near(row.height.renderedEyeCm[2] - first.height.renderedEyeCm[2], row.height.eyeHeightCm - first.height.eyeHeightCm, 'Rendered eye altitude change');
      }
    }
  } catch (error) { passed = false; suite.error = String(error.stack ?? error); }
  suite.status = passed ? 'avatar-height-native-qa-validated-awaiting-image-and-control-review' : 'failed';
  suite.endedAt = new Date().toISOString(); await save(resolve(session, 'suite.json'), suite);
  console.log(JSON.stringify({ status: suite.status, suitePath: resolve(session, 'suite.json'),
    captures: suite.cases.map(row => ({ id: row.id, screenshotPath: row.screenshotPath, height: row.height, error: row.error })) }, null, 2));
  if (!passed) process.exitCode = 1;
  return suite;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values, positionals } = parseArgs({ options: {
    warmup: { type: 'string' }, frames: { type: 'string', default: '300' }, 'expected-height': { type: 'string' }, 'from-suite': { type: 'string' },
    regression: { type: 'boolean', default: false }
  }, allowPositionals: true });
  assert(positionals.length <= 1, 'Use captures | menu [--expected-height 183.5] | restore --from-suite /absolute/menu/suite.json');
  const action = positionals[0] ?? 'captures';
  await runHeightQA({ action, warmupFrames: Number(values.warmup ?? (action === 'menu' ? 3600 : 600)),
    frames: Number(values.frames), expectedHeight: values['expected-height'] === undefined ? null : Number(values['expected-height']),
    fromSuite: values['from-suite'] ?? null, regression: values.regression });
}
