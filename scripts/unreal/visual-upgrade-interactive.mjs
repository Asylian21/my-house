// Actual LaunchServices UI session with original native capture and bound package.
// Manual warmup or explicit Slate regression. Neither counts as visual or FPS acceptance.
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
const hasWeatherRequest = options => Boolean(options.weatherPanel || options.weatherPanelTest
  || options.weather != null || options.strength != null);
const weatherMode = value => Number.isInteger(value) && value >= 0 && value <= 5;
const weatherStrength = value => Number.isFinite(value) && value >= 0 && value <= 1;
export function validateInteractiveOptions(options) {
  assert(['menu', 'play', 'pause'].includes(options.context), 'Use menu, play or pause UI context');
  assert(options.section === null || ['rooms', 'atmosphere', 'controls', 'home'].includes(options.section), 'Unknown menu section');
  assert(options.section === null || options.context === 'pause', 'Menu section requires pause context');
  assert(options.hour == null || (Number.isFinite(options.hour) && options.hour >= 0 && options.hour <= 24
    && !options.night), 'Use a single hour from 0 to 24 without --night');
  assert(options.dashboardTest === undefined || typeof options.dashboardTest === 'boolean', 'Invalid dashboard test flag');
  assert(!options.dashboardTest || (options.context === 'pause' && options.section === 'home'
    && options.hour == null && !options.night), 'Dashboard regression starts in pause/home with default daylight');
  assert(options.startupTest === undefined || typeof options.startupTest === 'boolean', 'Invalid startup test flag');
  assert(!options.startupTest || options.context === 'play', 'Third-person startup regression requires play context');
  assert(options.weather == null || weatherMode(options.weather), 'Use --weather with an integer from 0 to 5');
  assert(options.strength == null || weatherStrength(options.strength), 'Use --strength from 0 to 1');
  for (const key of ['weatherPanel', 'weatherPanelTest'])
    assert(options[key] === undefined || typeof options[key] === 'boolean', 'Invalid weather panel flag');
  const panel = options.weatherPanel || options.weatherPanelTest;
  assert(!panel || (options.context === 'play' && !options.startupTest), 'Live weather panel requires play context without --startup-test');
  assert(!options.dashboardTest || !hasWeatherRequest(options), 'Weather capture requires a separate run from the dashboard regression');
  assert(/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(options.view), 'Named source viewpoint required');
  const weatherView = options.context === 'play' && hasWeatherRequest(options) && !options.startupTest;
  assert(options.context === 'menu' || options.view === 'interior' || weatherView,
    'Gameplay UI starts its own interior walking entry unless a play weather capture names a viewpoint');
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
  // BreziCaptureUI requires a fixed 4K scene target. The fitted Slate window
  // and its screenshot still use the real display's available pixel size.
  return ['-windowed', '-ResX=1920', '-ResY=1080', '-nosplash', `-UserDir=${sandbox}/`, `-abslog=${sandbox}/runtime.log`,
    '-BreziOutput=4k', '-BreziRenderProfile=full', `-BreziView=${options.view}`,
    '-BreziCaptureUI', '-BreziExitAfterCapture', `-BreziWarmupFrames=${options.warmupFrames}`, `-BreziBenchmarkFrames=${options.frames}`,
    ...(options.night ? ['-BreziNight'] : []),
    ...(options.hour != null ? [`-BreziHour=${options.hour.toFixed(6)}`] : []),
    ...(options.weather != null ? [`-BreziWeather=${options.weather}`] : []),
    ...(options.strength != null ? [`-BreziWeatherStrength=${Number(options.strength.toFixed(6))}`] : []),
    ...(options.weatherPanel || options.weatherPanelTest ? ['-BreziWeatherPanel'] : []),
    ...(options.weatherPanelTest ? ['-BreziWeatherPanelTest'] : []),
    ...(options.dashboardTest ? ['-BreziDashboardTest'] : []),
    ...(options.context === 'menu' ? [] : [`-BreziGameplayUI=${options.context}`]),
    ...(options.section ? [`-BreziMenuSection=${options.section}`] : [])];
}
function inspectWeather(runtime, options) {
  const ui = runtime.gameplayUI;
  const sky = ui?.atmosphere;
  const panel = Boolean(options.weatherPanel || options.weatherPanelTest);
  assert.equal(runtime.activeView, options.view, 'Native weather capture used a different viewpoint');
  assert.equal(ui?.weatherPanelOpen, panel, 'Weather panel visibility differs');
  if (options.context === 'play') {
    assert(ui.context === 'play' && ui.applicationForeground === true && ui.gameplayActive === true
      && ui.controlsOpen === false && ui.hudCursor === panel, 'Expected live foreground weather HUD and matching cursor mode');
  }
  assert(weatherMode(sky?.weatherMode) && weatherStrength(sky?.weatherStrength), 'Native weather readback missing or out of range');
  if (options.weather != null) assert.equal(sky.weatherMode, options.weather, 'Native weather mode differs');
  if (options.strength != null) assert(Math.abs(sky.weatherStrength - options.strength) < 0.00001, 'Native weather strength differs');
  // Where the renderer supplies field diagnostics, catch a correctly set
  // slider paired with missing rain/snow assets or a stale particle field.
  const field = sky.precipitation;
  if (field != null) {
    const active = [2, 3, 5].includes(sky.weatherMode) && sky.weatherStrength > 0;
    assert(field.active === active && field.registered === active && field.collisionFree === true,
      'Native precipitation registration, visibility or collision differs');
    if (active) assert(field.mode === sky.weatherMode && weatherStrength(field.strength)
      && Math.abs(field.strength - sky.weatherStrength) < 0.00001, 'Native precipitation mode or intensity differs');
  }
  if (options.night) assert(Number.isFinite(ui.hour) && Math.abs(ui.hour - 23) < 0.001, 'Night capture must reach 23:00');
  if (panel) {
    assert(Number.isFinite(ui.weatherPanelWidth) && ui.weatherPanelWidth > 200
      && Number.isFinite(ui.weatherPanelHeight) && ui.weatherPanelHeight > 120
      && ui.weatherControlCount === 16, 'Live weather panel layout or controls incomplete');
    if (options.weatherPanelTest) assert.equal(ui.weatherPanelPassed, true,
      'Weather panel Slate regression failed or incomplete at ' + (ui.weatherPanelFailure || 'startup'));
  }
  return { mode: sky.weatherMode, strength: sky.weatherStrength, panelOpen: panel,
    ...(field != null ? { precipitationActive: field.active } : {}),
    ...(panel ? { width: ui.weatherPanelWidth, height: ui.weatherPanelHeight, controls: ui.weatherControlCount } : {}),
    ...(options.weatherPanelTest ? { slateRegressionPassed: true } : {}) };
}
function inspectDashboard(ui) {
  const steps = ui?.dashboardSteps ?? [];
  assert(ui?.dashboardPassed === true, 'Dashboard regression failed or incomplete at ' + (steps.at(-1)?.name ?? 'startup'));
  assert.deepEqual(steps.map(step => step.name), [
    'fresh-user-dir', 'hud', 'open-home', 'rooms', 'controls', 'atmosphere', 'golden-hour', 'slider', 'home',
    'room-filter', 'whole-house', 'lights', 'blinds', 'save', 'overwrite-confirmation', 'reset', 'load',
  ], 'Missing or reordered Slate dashboard actions');
  assert(steps.every((step, index) => step.passed === true && Number.isSafeInteger(step.frame)
    && step.frame >= 0 && (!index || step.frame >= steps[index - 1].frame)
    && step.paused === (step.name !== 'hud') && step.cursor === (step.name === 'hud')),
    'Invalid dashboard action, pause or cursor readback');
  const actions = Object.fromEntries(steps.map(step => [step.name, step]));
  assert(actions.hud.captureDuringMouseDown === true && actions.hud.cursorVisibleAndFree === true
    && actions['open-home'].captureDuringMouseDown === false, 'Cursor did not switch between scene and menu modes');
  assert(actions.rooms.section === 0 && actions.controls.section === 2 && actions.atmosphere.section === 1
    && actions.home.section === 3 && actions['golden-hour'].hour === 18.5 && actions.reset.hour === 16.5,
    'Dashboard tab, preset or reset state differs');
  assert(ui.context === 'pause' && ui.controlsOpen === true && ui.menuSection === 3 && ui.hudCursor === false
    && ui.navigationActive === false && ui.homeReady === true && ui.home?.ready === true && ui.lightingTransition === false,
    'Expected paused Môj dom panel with loaded equipment');
  const adjusted = 18.5 + 5 / 60;
  assert([actions.slider.hour, actions.save.hour, actions.load.hour, ui.hour, ui.requestedHour]
    .every(value => Number.isFinite(value) && Math.abs(value - adjusted) < 0.001), 'Scene did not retain the slider time');
  const devices = {};
  for (const kind of ['light', 'blind']) {
    const items = ui.home.items.filter(item => item.remote && item.kind === kind);
    assert(items.length > 0 && items.every(item => item.level === 1), 'Scene did not restore ' + kind);
    devices[kind] = items.length;
  }
  return { steps: steps.length, hour: ui.hour, devices, scope: 'Slate action callbacks and readback only' };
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
  const presentation = runtime.presentation;
  assert(presentation?.initialized === true && presentation.outputSelectionValid === true
    && presentation.outputMode === '4k' && presentation.targetMatchesOutputContract === true,
    'UI presentation unavailable: ' + (presentation?.outputSelectionError || 'expected initialized fixed 4K scene'));
  if (options.context !== 'menu') {
    const walking = runtime.walking;
    assert(walking?.successfulEntries > 0 && walking.worldContractValidated === true && walking.avatar?.rigReady === true,
      'Walking tour did not start: ' + (walking?.entryQueryStatus ?? 'missing diagnostics'));
    if (options.startupTest) {
      const { avatar, presentationCamera: camera } = walking;
      const ui = runtime.gameplayUI;
      assert(ui?.context === 'play' && ui.applicationForeground === true && ui.gameplayActive === true
        && ui.automationActive === false && ui.hudCursor === false && ui.controlsOpen === false,
        'Expected active foreground gameplay at capture, keep the Dom window focused');
      assert(walking.cameraMode === 'walking' && walking.navigationActive === true && avatar.thirdPersonRequested === true
        && avatar.visible === true && avatar.opacity > 0 && camera?.firstPersonFallback === false
        && camera.effectiveBoomCm >= 55 && camera.mouseLookEnabled === true, 'Expected visible third-person avatar on startup');
    }
  }
  assert(runtime.screenshotKind === 'fitted-slate-ui-capture-actual-window-pixels', 'Expected actual native Slate UI capture');
  assert(png.length >= 24 && png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
    && png.toString('ascii', 12, 16) === 'IHDR', 'Native UI image is not PNG');
  const pixels = [png.readUInt32BE(16), png.readUInt32BE(20)];
  assert(pixels.every(n => n > 0 && n <= 16384), 'Invalid UI pixel dimensions');
  assert.deepEqual(pixels, runtime.screenshotPixels, 'PNG differs from actual native UI pixels');
  assert(runtime.renderSettings && Object.keys(runtime.renderSettings).length > 10, 'Actual render setting readback missing');
  if (options.hour != null) {
    const hour = runtime.gameplayUI?.hour;
    const difference = Math.abs(hour - options.hour);
    assert(Number.isFinite(hour) && hour >= 0 && hour <= 24 && Math.min(difference, 24 - difference) < 0.001,
      'Native capture hour differs');
  }
  return { status: 'native-ui-capture-identity-and-pixels-validated-awaiting-control-review', pixels,
    activeView: runtime.activeView, screenshotKind: runtime.screenshotKind,
    ...(hasWeatherRequest(options) ? { weather: inspectWeather(runtime, options) } : {}),
    ...(options.dashboardTest ? { dashboard: inspectDashboard(runtime.gameplayUI) } : {}),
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
    await writeFile(resolve(evidence, 'runtime.json'), reportBytes);
    await writeFile(resolve(evidence, 'capture.png'), png);
    const result = inspectInteractiveRuntime(runtime, png, outcome, options, viewIds);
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
export function parseInteractiveOptions(args) {
  const { values } = parseArgs({ args, options: {
    context: { type: 'string', default: 'menu' }, section: { type: 'string' }, view: { type: 'string', default: 'interior' },
    warmup: { type: 'string', default: '3600' }, frames: { type: 'string', default: '300' }, label: { type: 'string' },
    night: { type: 'boolean', default: false }, installed: { type: 'boolean', default: false },
    hour: { type: 'string' }, 'dashboard-test': { type: 'boolean', default: false }, 'startup-test': { type: 'boolean', default: false },
    weather: { type: 'string' }, strength: { type: 'string' },
    'weather-panel': { type: 'boolean' }, 'weather-panel-test': { type: 'boolean' },
    'verify-only': { type: 'boolean', default: false }
  }, allowPositionals: false });
  const options = { context: values.context, section: values.section ?? null, view: values.view,
    warmupFrames: Number(values.warmup), frames: Number(values.frames), label: values.label ?? null,
    night: values.night, installed: values.installed, dashboardTest: values['dashboard-test'], startupTest: values['startup-test'],
    ...(values.weather !== undefined ? { weather: /^[0-5]$/.test(values.weather) ? Number(values.weather) : NaN } : {}),
    ...(values.strength !== undefined ? { strength: /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(values.strength) ? Number(values.strength) : NaN } : {}),
    ...(values['weather-panel'] ? { weatherPanel: true } : {}),
    ...(values['weather-panel-test'] ? { weatherPanelTest: true } : {}),
    hour: values.hour === undefined ? null : /^\d{1,2}(?:\.\d+)?$/.test(values.hour) ? Number(values.hour) : NaN };
  return { options: validateInteractiveOptions(options), verifyOnly: values['verify-only'] };
}
async function main() {
  const { options, verifyOnly } = parseInteractiveOptions(process.argv.slice(2));
  if (verifyOnly) console.log(JSON.stringify({ status: 'interactive-target-integrity-validated',
    appPath: (await checkPackage(configuration(), { installed: options.installed })).appPath,
    options, controlsAccepted: false, performanceAccepted: false }, null, 2));
  else await runInteractive(options);
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  main().catch(error => { console.error(error.stack ?? error); process.exitCode = 1; });
