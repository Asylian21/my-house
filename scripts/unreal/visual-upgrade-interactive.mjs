// Actual LaunchServices UI session with original native capture and bound package.
// A human/agent operates controls during warmup; this runner never invents UI or FPS acceptance.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { checkPackage, configuration, hashFile, requireNativeIdle } from './visual-upgrade.mjs';
import { inspectLauncherExecution, resolveAppLaunch } from './app-launch.mjs';
import { executeGuiLaunch, prepareProcessObserver, validateGuiProcessEvidence } from './visual-upgrade-gui-launch.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const within = (parent, file) => {
  const name = relative(parent, file);
  return name && name !== '..' && !name.startsWith('../') && !isAbsolute(name);
};
export function validateInteractiveOptions(options) {
  assert(['menu', 'play', 'pause'].includes(options.context), 'Use menu, play or pause UI context');
  assert(options.section === null || ['rooms', 'atmosphere', 'controls'].includes(options.section), 'Unknown menu section');
  assert(options.section === null || options.context === 'pause', 'Menu section requires pause context');
  assert(/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(options.view), 'Named source viewpoint required');
  assert(options.context === 'menu' || options.view === 'interior', 'Gameplay UI starts its own interior walking entry');
  assert(Number.isInteger(options.warmupFrames) && options.warmupFrames >= 240 && options.warmupFrames <= 36000,
    'Invalid interactive warmup frame count');
  assert(Number.isInteger(options.frames) && options.frames >= 240 && options.frames <= 36000, 'Invalid native sample count');
  assert(typeof options.night === 'boolean' && typeof options.installed === 'boolean', 'Explicit day/night and target required');
  assert(options.label === null || /^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(options.label), 'Invalid session label');
  return options;
}
export function interactiveArguments(options, sandbox) {
  validateInteractiveOptions(options);
  assert(isAbsolute(sandbox), 'Fresh absolute UserDir required');
  return ['-windowed', '-ResX=1920', '-ResY=1080', '-nosplash', `-UserDir=${sandbox}/`, `-abslog=${sandbox}/runtime.log`,
    '-BreziOutput=retina', '-BreziRenderProfile=full', `-BreziView=${options.view}`,
    '-BreziCaptureUI', '-BreziExitAfterCapture', `-BreziWarmupFrames=${options.warmupFrames}`, `-BreziBenchmarkFrames=${options.frames}`,
    ...(options.night ? ['-BreziNight'] : []),
    ...(options.context === 'menu' ? [] : [`-BreziGameplayUI=${options.context}`]),
    ...(options.section ? [`-BreziMenuSection=${options.section}`] : [])];
}
export function inspectInteractiveRuntime(runtime, png, outcome, options, viewIds) {
  validateInteractiveOptions(options);
  assert(outcome.code === 0 && outcome.signal === null && !outcome.timedOut && !outcome.truncated, 'Native UI process failed');
  assert(runtime.status === 'capture-complete' && runtime.rhi === 'Metal' && runtime.buildConfiguration === 'Shipping'
    && runtime.processId === outcome.pid && runtime.screenshotSaved === true, 'Native UI capture identity or renderer differs');
  assert(Number.isFinite(Date.parse(runtime.recordedAtUtc)) && Date.parse(runtime.recordedAtUtc) >= Date.parse(outcome.startedAt) - 1000
    && Date.parse(runtime.recordedAtUtc) <= Date.parse(outcome.endedAt) + 1000, 'Native UI report is stale');
  assert(runtime.warmupFrames === options.warmupFrames && runtime.requestedBenchmarkFrames === options.frames
    && runtime.frameInterval?.sampleCount === options.frames, 'Native UI launch frame counts differ');
  assert(viewIds.has(runtime.activeView), 'Final UI viewpoint is not in the packaged source');
  assert(runtime.screenshotKind === 'fitted-slate-ui-capture-actual-window-pixels', 'Expected actual native Slate UI capture');
  assert(png.length >= 24 && png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
    && png.toString('ascii', 12, 16) === 'IHDR', 'Native UI image is not PNG');
  const pixels = [png.readUInt32BE(16), png.readUInt32BE(20)];
  assert(pixels.every(n => n > 0 && n <= 16384), 'Invalid UI pixel dimensions');
  assert.deepEqual(pixels, runtime.screenshotPixels, 'PNG differs from actual native UI pixels');
  assert(runtime.renderSettings && Object.keys(runtime.renderSettings).length > 10, 'Actual render setting readback missing');
  return { status: 'native-ui-capture-identity-and-pixels-validated-awaiting-control-review', pixels,
    activeView: runtime.activeView, screenshotKind: runtime.screenshotKind,
    controlsAccepted: false, physicsAccepted: false, visualQualityAccepted: false, performanceAccepted: false,
    scope: 'Original Shipping Metal Slate UI pixels. Final context/view/settings can reflect manual interaction during warmup. Frame/focus data is retained without a performance acceptance claim.' };
}
async function regularFile(file, parent) {
  const path = resolve(file);
  assert(within(parent, path), 'Native artifact escaped fresh diagnostics');
  const stat = await lstat(path);
  assert(stat.isFile() && !stat.isSymbolicLink() && stat.size > 0, 'Expected a fresh regular native artifact');
  assert(await realpath(path) === path, 'Native artifact path contains a symlink');
  return path;
}
export async function runInteractive(options, config = configuration()) {
  validateInteractiveOptions(options);
  await requireNativeIdle();
  const checkTarget = () => checkPackage(config, { installed: options.installed });
  const receipt = await checkTarget(), receiptPath = resolve(config.output, 'visual-package.json');
  const receiptSha256 = await hashFile(receiptPath), sourceMapSha256 = await hashFile(receipt.sourceMapPath);
  const launch = await resolveAppLaunch(receipt.appPath);
  // The installed app and archive can have different absolute executable paths.
  const actualLaunch = { ...launch }, archiveLaunch = { ...receipt.bundle.launch };
  delete actualLaunch.executable;
  delete archiveLaunch.executable;
  assert.deepEqual(actualLaunch, archiveLaunch, 'UI target entry differs from validated candidate');
  const viewsPath = resolve(config.project, 'Content/Data/viewpoints.json');
  const viewsBytes = await readFile(viewsPath), viewpoints = JSON.parse(viewsBytes);
  const viewIds = new Set((viewpoints.views ?? viewpoints.viewpoints).map(row => row.id));
  assert(viewIds.has(options.view), 'Requested UI viewpoint is not packaged');
  const id = `${options.label ?? options.context}-${Date.now()}-${randomUUID()}`;
  const session = resolve(config.output, 'qa', 'interactive-' + id);
  await mkdir(session, { recursive: true });
  const evidence = resolve(session, 'native'); await mkdir(evidence);
  const sandbox = resolve(homedir(), 'Library/Containers/local.brezi.twin/Data/Library/Application Support/BreziTwin/QA',
    'visual-upgrade-interactive-' + id);
  // Unique leaf must not pre-exist: saved UI/render preferences cannot leak in.
  await mkdir(resolve(sandbox, '..'), { recursive: true }); await mkdir(sandbox);
  const processObserver = await prepareProcessObserver(resolve(session, 'process-observer'));
  const row = { view: options.view, evidence, sandbox, options: { ...options, guiLaunch: true, offscreen: false },
    args: interactiveArguments(options, sandbox), status: 'starting', startedAt: new Date().toISOString() };
  const suite = { schemaVersion: 1, status: 'running', session, startedAt: row.startedAt, receiptPath, receiptSha256,
    sourceMapPath: receipt.sourceMapPath, sourceMapSha256, appPath: receipt.appPath, options, processObserver, cases: [row],
    activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000,
    controlsAccepted: false, physicsAccepted: false, visualQualityAccepted: false, performanceAccepted: false,
    scope: 'Receipt-bound interactive GUI window, fresh UserDir, kernel-observed actual Game PID/exit, original native UI PNG. Independent control/physics/image review required.' };
  await save(resolve(session, 'suite.json'), suite); await save(resolve(evidence, 'launch.json'), row);
  console.log(JSON.stringify({ event: 'interactive-native-launch-ready', session, appPath: receipt.appPath, sandbox,
    context: options.context, warmupFrames: options.warmupFrames, args: row.args }));
  try {
    const { outcome, log } = await executeGuiLaunch(launch, row.args, evidence, row, processObserver);
    row.outcome = outcome;
    row.guiNativeProcess = await validateGuiProcessEvidence(row, processObserver, launch);
    const runtimeLogPath = resolve(sandbox, 'runtime.log');
    const runtimeLog = await readFile(runtimeLogPath).catch(error => {
      if (error.code === 'ENOENT') return Buffer.from(''); throw error;
    });
    await writeFile(resolve(evidence, 'runtime.log'), runtimeLog);
    row.entry = inspectLauncherExecution(launch, outcome, String(log) + '\n' + runtimeLog);
    assert(row.entry.errors.every(error => error === 'Engine initialization after app entry was not observed'), 'Native startup chain failed');
    const diagnostics = resolve(sandbox, 'Saved/Diagnostics');
    const names = await readdir(diagnostics);
    const reports = names.filter(name => name.endsWith('.json'));
    const images = names.filter(name => name.endsWith('.png'));
    assert(reports.length === 1 && images.length === 1, 'Expected one fresh native UI report and image');
    const originalReport = await regularFile(resolve(diagnostics, reports[0]), diagnostics);
    const reportBytes = await readFile(originalReport), runtime = JSON.parse(reportBytes);
    const originalCapture = await regularFile(runtime.screenshotPath, diagnostics);
    assert(originalCapture === resolve(diagnostics, images[0]), 'Native report does not bind the only fresh PNG');
    const png = await readFile(originalCapture);
    const result = inspectInteractiveRuntime(runtime, png, outcome, options, viewIds);
    await writeFile(resolve(evidence, 'runtime.json'), reportBytes);
    await writeFile(resolve(evidence, 'capture.png'), png);
    Object.assign(row, result, { originalReport, originalCapture, screenshotPath: resolve(evidence, 'capture.png'),
      runtimeReportSha256: sha(reportBytes), screenshotSha256: sha(png), runtimeLogSha256: sha(runtimeLog),
      settings: runtime.renderSettings, finalViewPostProcessSettings: runtime.finalViewPostProcessSettings,
      walking: runtime.walking, doors: runtime.doors, foreground: runtime.focusDuringBenchmark,
      actualRuntimeFramesRecordedWithoutPerformanceAcceptance: runtime.frameInterval });
    assert(await hashFile(originalReport) === row.runtimeReportSha256 && await hashFile(originalCapture) === row.screenshotSha256,
      'Original native UI artifacts changed while copied');
    await checkTarget();
    assert(await hashFile(receiptPath) === receiptSha256 && await hashFile(receipt.sourceMapPath) === sourceMapSha256
      && await hashFile(viewsPath) === sha(viewsBytes), 'Packaged source/receipt changed during UI session');
    suite.status = 'visual-interactive-native-capture-validated-awaiting-control-review';
  } catch (error) {
    row.status = suite.status = 'failed'; row.error = String(error.stack ?? error); process.exitCode = 1;
  }
  row.endedAt = suite.endedAt = new Date().toISOString();
  await save(resolve(evidence, 'qa.json'), row); await save(resolve(session, 'suite.json'), suite);
  console.log(JSON.stringify({ status: suite.status, suitePath: resolve(session, 'suite.json'), pid: row.outcome?.pid,
    screenshotPath: row.screenshotPath, controlsAccepted: false, physicsAccepted: false, performanceAccepted: false,
    error: row.error }, null, 2));
  return suite;
}
async function main() {
  const { values } = parseArgs({ options: {
    context: { type: 'string', default: 'menu' }, section: { type: 'string' }, view: { type: 'string', default: 'interior' },
    warmup: { type: 'string', default: '3600' }, frames: { type: 'string', default: '300' }, label: { type: 'string' },
    night: { type: 'boolean', default: false }, installed: { type: 'boolean', default: false },
    'verify-only': { type: 'boolean', default: false }
  }, allowPositionals: false });
  const options = { context: values.context, section: values.section ?? null, view: values.view,
    warmupFrames: Number(values.warmup), frames: Number(values.frames), label: values.label ?? null,
    night: values.night, installed: values.installed };
  validateInteractiveOptions(options);
  if (values['verify-only']) console.log(JSON.stringify({ status: 'interactive-target-integrity-validated',
    appPath: (await checkPackage(configuration(), { installed: options.installed })).appPath,
    options, controlsAccepted: false, performanceAccepted: false }, null, 2));
  else await runInteractive(options);
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  main().catch(error => { console.error(error.stack ?? error); process.exitCode = 1; });
