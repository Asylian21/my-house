import assert from 'node:assert/strict';
import test from 'node:test';
import { interactiveArguments, inspectInteractiveRuntime, parseInteractiveOptions, validateInteractiveOptions } from './visual-upgrade-interactive.mjs';

const options = { context: 'menu', section: null, view: 'interior', warmupFrames: 3600,
  frames: 300, night: false, installed: false, label: null };
const png = Buffer.alloc(24);
Buffer.from('89504e470d0a1a0a', 'hex').copy(png);
png.write('IHDR', 12, 'ascii'); png.writeUInt32BE(3200, 16); png.writeUInt32BE(1800, 20);
const outcome = { pid: 100, code: 0, signal: null, timedOut: false, truncated: false,
  startedAt: '2026-10-08T12:00:00Z', endedAt: '2026-10-08T12:02:00Z' };
const runtime = { status: 'capture-complete', processId: 100, rhi: 'Metal', buildConfiguration: 'Shipping',
  presentation: { initialized: true, outputSelectionValid: true, outputMode: '4k', targetMatchesOutputContract: true },
  walking: { successfulEntries: 1, worldContractValidated: true, avatar: { rigReady: true } },
  screenshotSaved: true, screenshotKind: 'fitted-slate-ui-capture-actual-window-pixels', screenshotPixels: [3200, 1800],
  recordedAtUtc: '2026-10-08T12:01:59Z', warmupFrames: 3600, requestedBenchmarkFrames: 300,
  frameInterval: { sampleCount: 300 }, activeView: 'room-1-10',
  renderSettings: Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['setting' + i, 1])),
  focusDuringBenchmark: { applicationForegroundSamples: 0, gameWindowActiveSamples: 0 } };

test('interactive argv owns fresh UserDir and actual Slate capture without diagnostic camera overrides', () => {
  const args = interactiveArguments(options, '/tmp/fresh-interactive');
  assert(args.includes('-BreziCaptureUI') && args.includes('-BreziRenderProfile=full'));
  assert.deepEqual(args.filter(arg => arg.startsWith('-BreziOutput=')), ['-BreziOutput=4k']);
  assert(args.includes('-BreziWarmupFrames=3600') && args.includes('-BreziBenchmarkFrames=300'));
  assert(args.includes('-UserDir=/tmp/fresh-interactive/') && args.includes('-abslog=/tmp/fresh-interactive/runtime.log'));
  assert(!args.some(arg => /RenderOffScreen|unattended|CaptureScene|WalkAudit|ExecCmds|BenchmarkUncapped/.test(arg)));
  assert(!args.some(arg => arg.startsWith('-BreziGameplayUI=')));
  const pause = interactiveArguments({ ...options, context: 'pause', section: 'controls', night: true }, '/tmp/fresh');
  assert(pause.includes('-BreziGameplayUI=pause') && pause.includes('-BreziMenuSection=controls') && pause.includes('-BreziNight'));
});
test('UI contexts, source viewpoint and bounded frame/label inputs reject invalid combinations', () => {
  for (const patch of [{ context: 'other' }, { section: 'controls' }, { context: 'play', view: 'street' },
    { warmupFrames: 0 }, { frames: 1 }, { label: '../escape' }, { view: 'interior -ExecCmds' }, { installed: 'true' }])
    assert.throws(() => validateInteractiveOptions({ ...options, ...patch }));
  assert.throws(() => interactiveArguments(options, 'relative/path'));
});

test('live weather CLI preserves plain play and distinguishes clear, zero strength and no override', () => {
  const plain = parseInteractiveOptions(['--context', 'play']).options;
  assert.deepEqual(interactiveArguments(plain, '/tmp/fresh'), interactiveArguments({ ...options, context: 'play' }, '/tmp/fresh'));
  const clear = parseInteractiveOptions(['--context', 'play', '--weather', '0', '--strength', '0',
    '--weather-panel', '--view', 'terrace', '--verify-only']);
  assert.equal(clear.verifyOnly, true);
  const args = interactiveArguments(clear.options, '/tmp/fresh');
  for (const arg of ['-BreziWeatherPanel', '-BreziWeather=0', '-BreziWeatherStrength=0', '-BreziGameplayUI=play', '-BreziView=terrace'])
    assert(args.includes(arg), arg);
  assert(!args.includes('-BreziWeatherPanelTest'));
  const strength = parseInteractiveOptions(['--context', 'play', '--view', 'firewood', '--strength', '.85']).options;
  assert.deepEqual(interactiveArguments(strength, '/tmp/fresh').filter(arg => arg.startsWith('-BreziWeather')),
    ['-BreziWeatherStrength=0.85']);
  for (const mode of [0, 1, 2, 3, 4, 5]) {
    const requested = parseInteractiveOptions(['--context', 'play', '--view', 'terrace', '--weather', String(mode),
      '--strength', '0.8', '--night']).options;
    const launch = interactiveArguments(requested, '/tmp/fresh');
    assert(launch.includes('-BreziNight') && launch.includes('-BreziView=terrace'));
    assert.deepEqual(launch.filter(arg => arg.startsWith('-BreziWeather')), [`-BreziWeather=${mode}`, '-BreziWeatherStrength=0.8']);
  }
});

test('weather CLI rejects malformed values and incompatible captures', () => {
  for (const args of [['--weather', ''], ['--weather', '1.2'], ['--weather=6'], ['--weather=-1'],
    ['--weather', '3 -ExecCmds'], ['--strength', ''], ['--strength', 'NaN'], ['--strength', 'Infinity'],
    ['--strength=-.01'], ['--strength', '1.1'], ['--weather-panel'], ['--weather-panel-test', '--context', 'pause'],
    ['--context', 'play', '--startup-test', '--weather-panel'], ['--context', 'play', '--startup-test', '--view', 'pool', '--weather', '2'],
    ['--context', 'pause', '--section', 'home', '--dashboard-test', '--weather', '2']])
    assert.throws(() => parseInteractiveOptions(args), args.join(' '));
  for (const patch of [{ weather: '1' }, { strength: '0' }, { weatherPanel: 1 }, { weatherPanelTest: 'false' }])
    assert.throws(() => validateInteractiveOptions({ ...options, context: 'play', ...patch }));
});

const weatherUI = { context: 'play', controlsOpen: false, applicationForeground: true, gameplayActive: true,
  hudCursor: false, weatherPanelOpen: false, hour: 23, atmosphere: { weatherMode: 3, weatherStrength: .800000012 } };
const captureWeather = (launch, gameplayUI, activeView = launch.view) => inspectInteractiveRuntime(
  { ...runtime, gameplayUI, activeView }, png, outcome, launch, new Set(['interior', 'terrace', 'firewood']));

test('unobstructed exterior weather captures require the requested live view, weather and night time', () => {
  const launch = parseInteractiveOptions(['--context', 'play', '--view', 'firewood', '--night',
    '--weather', '3', '--strength', '0.8']).options;
  const result = captureWeather(launch, weatherUI);
  assert.deepEqual(result.weather, { mode: 3, strength: .800000012, panelOpen: false });
  assert.equal(result.controlsAccepted, false);
  assert.throws(() => captureWeather(launch, weatherUI, 'interior'), /viewpoint/);
  for (const patch of [{ weatherPanelOpen: true }, { weatherPanelOpen: undefined }, { context: 'pause' },
    { gameplayActive: false }, { controlsOpen: true }, { applicationForeground: false }, { hudCursor: true },
    { hour: 16.5 }, { atmosphere: null }, { atmosphere: { weatherMode: 2, weatherStrength: .8 } },
    { atmosphere: { weatherMode: 3, weatherStrength: .79 } }, { atmosphere: { weatherMode: 3, weatherStrength: '0.8' } }])
    assert.throws(() => captureWeather(launch, { ...weatherUI, ...patch }));
});

test('live weather HUD checks layout, cursor and the optional Slate panel regression', () => {
  const panel = { ...weatherUI, weatherPanelOpen: true, hudCursor: true,
    weatherPanelWidth: 384, weatherPanelHeight: 228, weatherControlCount: 16 };
  const launch = parseInteractiveOptions(['--context', 'play', '--weather-panel']).options;
  assert.equal(captureWeather(launch, panel).weather.controls, 16);
  for (const patch of [{ weatherPanelOpen: false }, { hudCursor: false }, { weatherControlCount: 15 },
    { weatherPanelWidth: 200 }, { weatherPanelHeight: 120 }, { weatherPanelHeight: Infinity },
    { atmosphere: { weatherMode: 6, weatherStrength: .2 } }, { atmosphere: { weatherMode: 3, weatherStrength: 1.01 } }])
    assert.throws(() => captureWeather(launch, { ...panel, ...patch }));
  const testPanel = parseInteractiveOptions(['--context', 'play', '--view', 'terrace', '--weather-panel-test',
    '--weather', '3', '--strength', '.8', '--hour', '23']).options;
  const args = interactiveArguments(testPanel, '/tmp/fresh');
  assert(args.includes('-BreziWeatherPanel') && args.includes('-BreziWeatherPanelTest') && args.includes('-BreziHour=23.000000'));
  assert.throws(() => captureWeather(testPanel, panel), /regression/);
  assert.throws(() => captureWeather(testPanel, { ...panel, weatherPanelPassed: false }), /regression/);
  assert.equal(captureWeather(testPanel, { ...panel, weatherPanelPassed: true }).weather.slateRegressionPassed, true);
});

test('rain, storm and snow evidence verifies the live precipitation mesh when reported', () => {
  for (const [weather, strength] of [[0, 1], [1, .7], [2, .5], [3, 1], [4, .9], [5, .7], [5, 0]]) {
    const active = [2, 3, 5].includes(weather) && strength > 0;
    const launch = { ...options, context: 'play', view: 'terrace', weather, strength };
    const inspect = patch => captureWeather(launch, { ...weatherUI, atmosphere: {
      weatherMode: weather, weatherStrength: strength,
      precipitation: { active, registered: active, collisionFree: true, mode: weather, strength, ...patch },
    } });
    assert.equal(inspect({}).weather.precipitationActive, active);
    for (const patch of [{ active: !active }, { registered: !active }, { collisionFree: false }])
      assert.throws(() => inspect(patch), /precipitation/);
    if (active) {
      assert.throws(() => inspect({ mode: 0 }), /precipitation/);
      assert.throws(() => inspect({ strength: .01 }), /precipitation/);
    }
  }
});
test('actual native PID/Shipping/Metal/interval/UI PNG pixels guarded while GUI changes and unaccepted focus remain observable', () => {
  const result = inspectInteractiveRuntime(runtime, png, outcome, options, new Set(['interior', 'room-1-10']));
  assert.deepEqual(result.pixels, [3200, 1800]); assert.equal(result.activeView, 'room-1-10');
  for (const key of ['controlsAccepted', 'physicsAccepted', 'visualQualityAccepted', 'performanceAccepted']) assert.equal(result[key], false);
  for (const patch of [{ processId: 101 }, { buildConfiguration: 'Development' }, { rhi: 'Null' },
    { recordedAtUtc: '2026-10-07T00:00:00Z' }, { warmupFrames: 240 }, { requestedBenchmarkFrames: 240 },
    { activeView: 'not-in-source' }, { screenshotSaved: false }, { screenshotKind: 'current-scene-render-target-preserving-view-history' },
    { screenshotPixels: [1920, 1080] }, { renderSettings: {} }])
    assert.throws(() => inspectInteractiveRuntime({ ...runtime, ...patch }, png, outcome, options, new Set(['interior', 'room-1-10'])));
  const corrupted = Buffer.from(png); corrupted[0] = 0;
  assert.throws(() => inspectInteractiveRuntime(runtime, corrupted, outcome, options, new Set(['room-1-10'])));
  assert.throws(() => inspectInteractiveRuntime(runtime, png, { ...outcome, code: 7 }, options, new Set(['room-1-10'])));
});

test('UI capture rejects the Retina conflict, pending tour, and incomplete 4K scene target before checking pixels', () => {
  for (const context of ['play', 'pause']) {
    const launch = { ...options, context };
    const args = interactiveArguments(launch, '/tmp/fresh');
    assert.deepEqual(args.filter(arg => arg.startsWith('-BreziOutput=')), ['-BreziOutput=4k']);
    const inspect = patch => inspectInteractiveRuntime({ ...runtime, ...patch }, png, outcome, launch, new Set([runtime.activeView]));
    inspect({});
    const message = 'BreziOutput=retina conflicts with the fixed 4K capture request.';
    assert.throws(() => inspect({ presentation: { initialized: false, outputMode: 'invalid',
      outputSelectionValid: false, outputSelectionError: message } }), /BreziOutput=retina conflicts/);
    for (const patch of [{ outputMode: 'retina' }, { initialized: false }, { targetMatchesOutputContract: false }])
      assert.throws(() => inspect({ presentation: { ...runtime.presentation, ...patch } }), /presentation unavailable/);
    assert.throws(() => inspect({ walking: { successfulEntries: 0, entryQueryStatus: 'not-requested' } }), /not-requested/);
  }
});

test('optional third-person startup check needs genuine foreground play and a visible avatar', () => {
  const launch = { ...options, context: 'play', startupTest: true };
  const gameplayUI = { context: 'play', applicationForeground: true, gameplayActive: true, automationActive: false,
    hudCursor: false, controlsOpen: false };
  const walking = { ...runtime.walking, cameraMode: 'walking', navigationActive: true,
    avatar: { rigReady: true, thirdPersonRequested: true, visible: true, opacity: 1 },
    presentationCamera: { firstPersonFallback: false, effectiveBoomCm: 150, mouseLookEnabled: true } };
  const inspect = patch => inspectInteractiveRuntime({ ...runtime, walking, gameplayUI, ...patch },
    png, outcome, launch, new Set([runtime.activeView]));
  inspect({});
  assert.throws(() => validateInteractiveOptions({ ...launch, context: 'pause' }));
  for (const patch of [{ context: 'pause' }, { applicationForeground: false }, { automationActive: true }])
    assert.throws(() => inspect({ gameplayUI: { ...gameplayUI, ...patch } }), /foreground/);
  assert.throws(() => inspect({ walking: { ...walking, avatar: { ...walking.avatar, visible: false } } }), /third-person/);
  assert.throws(() => inspect({ walking: { ...walking, presentationCamera: { ...walking.presentationCamera,
    firstPersonFallback: true } } }), /third-person/);
});

test('daylight hours and dashboard regression require explicit independent captures', () => {
  for (const hour of [0, 6, 9.5, 18.5, 19.75, 23, 24]) {
    const launch = { ...options, hour };
    assert(interactiveArguments(launch, '/tmp/fresh').includes(`-BreziHour=${hour.toFixed(6)}`));
    const actual = { ...runtime, gameplayUI: { hour: hour % 24 } };
    inspectInteractiveRuntime(actual, png, outcome, launch, new Set([runtime.activeView]));
    assert.throws(() => inspectInteractiveRuntime(runtime, png, outcome, launch, new Set([runtime.activeView])));
    assert.throws(() => inspectInteractiveRuntime({ ...runtime, gameplayUI: { hour: hour + 48 } }, png, outcome,
      launch, new Set([runtime.activeView])));
    assert.throws(() => validateInteractiveOptions({ ...launch, night: true }));
  }
  for (const hour of ['6', -1, 25, Infinity, NaN]) assert.throws(() => validateInteractiveOptions({ ...options, hour }));
  const qa = { ...options, context: 'pause', section: 'home', dashboardTest: true };
  const args = interactiveArguments(qa, '/tmp/fresh');
  assert(args.includes('-BreziDashboardTest') && args.includes('-BreziMenuSection=home'));
  for (const patch of [{ section: 'rooms' }, { context: 'menu' }, { night: true }, { hour: 0 }, { dashboardTest: 'true' }])
    assert.throws(() => validateInteractiveOptions({ ...qa, ...patch }));
});

test('dashboard evidence binds real Slate steps to restored time, lights and blind levels', () => {
  const qa = { ...options, context: 'pause', section: 'home', dashboardTest: true };
  const hour = 18.5 + 5 / 60;
  const steps = ['fresh-user-dir', 'hud', 'open-home', 'rooms', 'controls', 'atmosphere', 'golden-hour', 'slider', 'home',
    'room-filter', 'whole-house', 'lights', 'blinds', 'save', 'overwrite-confirmation', 'reset', 'load'];
  const dashboardSteps = steps.map((name, frame) => ({
    name, frame, passed: true, paused: name !== 'hud', cursor: name === 'hud',
    captureDuringMouseDown: name === 'hud', cursorVisibleAndFree: true,
    section: ({ rooms: 0, controls: 2, atmosphere: 1, 'golden-hour': 1, slider: 1 })[name] ?? 3,
    hour: name === 'golden-hour' ? 18.5 : name === 'reset' || frame < 6 ? 16.5 : hour,
  }));
  const items = ['light', 'blind'].map(kind => ({ kind, remote: true, level: 1 }));
  const ui = { dashboardPassed: true, dashboardSteps, context: 'pause', menuSection: 3, controlsOpen: true,
    navigationActive: false, hudCursor: false, lightingTransition: false, hour, requestedHour: hour,
    homeReady: true, home: { ready: true, items } };
  const inspect = patch => inspectInteractiveRuntime({ ...runtime, gameplayUI: { ...ui, ...patch } },
    png, outcome, qa, new Set([runtime.activeView]));
  const result = inspect({});
  assert.equal(result.dashboard.steps, steps.length);
  assert.deepEqual(result.dashboard.devices, { light: 1, blind: 1 });
  assert.equal(result.controlsAccepted, false);
  for (const patch of [{ dashboardPassed: false }, { dashboardSteps: dashboardSteps.slice(1) },
    { dashboardSteps: dashboardSteps.map(step => step.name === 'hud' ? { ...step, cursor: false } : step) },
    { dashboardSteps: dashboardSteps.map(step => step.name === 'hud' ? { ...step, captureDuringMouseDown: false } : step) },
    { dashboardSteps: dashboardSteps.map(step => step.name === 'reset' ? { ...step, hour: 19 } : step) },
    { menuSection: 1 }, { controlsOpen: false }, { hour: 16.5 }, { requestedHour: 16.5 },
    { home: { ready: true, items: items.slice(1) } }, { home: { ready: true, items: [...items, { ...items[1], level: 0 }] } }])
    assert.throws(() => inspect(patch));
});
