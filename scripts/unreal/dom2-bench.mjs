// node scripts/unreal/dom2-bench.mjs plan|run|report --output output/unreal/<candidate>
// Use --cases walk-day,terrace-day --rounds 1 for a first pair. The default run
// resumes all 24 trials. --sm5 is a separate candidate compatibility measurement.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { crc32, inflateSync } from 'node:zlib';
import { configuration, hashFile } from './visual-upgrade.mjs';
import { nativeArguments, validateOptions, withVerifiedCaptureBatch } from './visual-upgrade-qa.mjs';
import { validateGuiProcessEvidence } from './visual-upgrade-gui-launch.mjs';
import { assertAutomaticReadback } from './adaptive-quality-qa.mjs';
import { assessTiming, assertGlassInventory } from './dom-performance-qa.mjs';
import { buildRealtimeWalkContract } from './realtime-walk-contract.mjs';
import { buildWalkthroughContract } from './walkthrough-contract.mjs';

const allCases = ['walk-day', 'terrace-day', 'walk-night', 'terrace-night'];
const sha = data => createHash('sha256').update(data).digest('hex');
const read = async file => JSON.parse(await readFile(file));
const ifMissing = error => { if (error.code !== 'ENOENT') throw error; };
const suiteStatus = 'visual-native-capture-suite-validated-awaiting-image-review';

export function parseBench(argv) {
  const [action, ...args] = argv;
  assert(['run', 'report', 'plan'].includes(action), 'Use plan | run | report --output output/unreal/<candidate>');
  const { values } = parseArgs({ args, options: {
    output: { type: 'string' }, profile: { type: 'string', default: 'performance' },
    cases: { type: 'string', default: allCases.join(',') }, pixels: { type: 'string', default: '2560x1440' },
    side: { type: 'string' }, sm5: { type: 'boolean', default: false }, prior: { type: 'string', multiple: true, default: [] },
    rounds: { type: 'string', default: '3' }, seconds: { type: 'string', default: '60' },
    warmup: { type: 'string', default: '300' }, 'max-runs': { type: 'string', default: '100' },
  } });
  const { profile, pixels, sm5 } = values, cases = values.cases.split(','), side = values.side ?? (sm5 ? 'after' : 'both');
  assert(new Set(cases).size === cases.length && cases.every(id => allCases.includes(id)), 'Invalid or duplicate cases');
  assert(['both', 'before', 'after'].includes(side) && (!sm5 || side === 'after'), 'SM5 is an after-only compatibility run');
  const output = values.output ?? process.env.DOM_VISUAL_OUTPUT;
  assert(output, 'Specify --output or DOM_VISUAL_OUTPUT');
  const rounds = Number(values.rounds), maxRuns = Number(values['max-runs']);
  assert(Number.isInteger(rounds) && rounds >= 1 && rounds <= 10 && Number.isInteger(maxRuns) && maxRuns > 0, 'Invalid round or launch count');
  const spec = { action, output: configuration({ DOM_VISUAL_OUTPUT: output }).output, profile, pixels, sm5, cases, side, rounds, maxRuns,
    seconds: Number(values.seconds), warmup: Number(values.warmup), prior: values.prior.map(file => resolve(file)) };
  captureOptions(spec, cases[0], side, spec.output);
  return spec;
}
export function captureOptions(spec, id, side, output) {
  const walk = id.startsWith('walk-'), fourK = spec.pixels === '3840x2160';
  return validateOptions({ views: [walk ? 'interior' : 'terrace'], ...(fourK ? {} : { pixels: spec.pixels }),
    profile: spec.profile, mode: fourK ? '4k' : 'retina', motion: walk ? 'walk' : 'orbit', night: id.endsWith('-night'),
    frames: 300, warmupFrames: spec.warmup, seconds: spec.seconds, geometry: walk ? resolve(output, 'geometry') : null,
    recipe: null, offscreen: false, guiLaunch: true, installed: side === 'before', ...(spec.sm5 ? { sm5: true } : {}) });
}

// Oldest valid observations always fill the earliest slots. No ranking by speed.
export function schedule(spec, observations) {
  const seen = new Set(), slots = [];
  const sorted = observations.toSorted((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .filter(row => !seen.has(row.runtimeSha256) && seen.add(row.runtimeSha256));
  for (let round = 1; round <= spec.rounds; ++round) {
    const order = round % 2 ? ['before', 'after'] : ['after', 'before'];
    for (const id of spec.cases) for (const side of order) {
      if (spec.side !== 'both' && spec.side !== side) continue;
      const observation = sorted.filter(row => row.id === id && row.side === side)[round - 1];
      slots.push({ round, id, side, observation });
    }
  }
  return slots;
}

// Decode only 8-bit RGB(A) native captures. This measures edge contrast in the
// unmodified final image. Scene, lighting, pose, noise and sharpening affect it.
export function edgeContrast(png, [width, height]) {
  assert(png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' && png.toString('ascii', 12, 16) === 'IHDR');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height], 'Capture size differs');
  assert(width > 1 && height > 1 && width <= 4096 && height <= 2400 && png[24] === 8 && [2, 6].includes(png[25])
    && png[26] === 0 && png[27] === 0 && png[28] === 0, 'Unsupported PNG');
  const channels = png[25] === 6 ? 4 : 3, stride = width * channels, data = [];
  let end = false;
  for (let pos = 8; pos < png.length;) {
    const size = png.readUInt32BE(pos), type = png.toString('ascii', pos + 4, pos + 8);
    assert(pos + size + 12 <= png.length && crc32(png.subarray(pos + 4, pos + 8 + size)) === png.readUInt32BE(pos + 8 + size), 'Corrupt PNG chunk');
    if (type === 'IDAT') data.push(png.subarray(pos + 8, pos + 8 + size));
    pos += 12 + size;
    if (type === 'IEND') { end = size === 0 && pos === png.length; break; }
  }
  assert(end && data.length, 'Missing PNG data or ending');
  const length = (stride + 1) * height, pixels = inflateSync(Buffer.concat(data), { maxOutputLength: length });
  assert.equal(pixels.length, length);
  const above = new Float64Array(width);
  let total = 0;
  for (let y = 0; y < height; ++y) {
    const offset = y * (stride + 1) + 1, filter = pixels[offset - 1];
    assert(filter <= 4, 'Invalid PNG filter');
    for (let i = offset; i < offset + stride && filter !== 0; ++i) {
      const left = i < offset + channels ? 0 : pixels[i - channels], top = y ? pixels[i - stride - 1] : 0;
      const corner = y && i >= offset + channels ? pixels[i - stride - 1 - channels] : 0;
      if (filter === 4) {
        const a = Math.abs(top - corner), b = Math.abs(left - corner), c = Math.abs(left + top - 2 * corner);
        pixels[i] += a <= b && a <= c ? left : b <= c ? top : corner;
      } else pixels[i] += filter === 1 ? left : filter === 2 ? top : (left + top) >> 1;
    }
    let previous = 0;
    for (let x = 0, i = offset; x < width; ++x, i += channels) {
      const luma = .2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2];
      if (x) total += Math.abs(luma - previous);
      if (y) total += Math.abs(luma - above[x]);
      previous = above[x] = luma;
    }
  }
  return total / (height * (width - 1) + width * (height - 1));
}

function measured(counter) {
  return counter?.status === 'measured' && Number.isInteger(counter.sampleCount) && counter.sampleCount > 0
    && ['meanMs', 'p50Ms', 'p95Ms', 'p99Ms', 'maxMs'].every(key => Number.isFinite(counter[key]) && counter[key] > 0)
    && counter.p50Ms <= counter.p95Ms && counter.p95Ms <= counter.p99Ms && counter.p99Ms <= counter.maxMs && counter.meanMs <= counter.maxMs;
}
export function motionMetrics(runtime, options) {
  const timing = assessTiming(runtime, options);
  assert(options.guiLaunch && !options.offscreen && timing.eligibleForPerformanceAcceptance, 'Only fully focused onscreen motion is comparable');
  const frame = runtime.frameInterval, gpu = runtime.gpuFrameFromRHITimer;
  const motion = options.motion === 'walk' ? runtime.realtimeWalk : runtime.realtimeOrbit;
  assert(measured(frame) && motion.requestedSeconds === options.seconds && motion.sourceViewId === options.views[0]
    && motion.elapsedWallSeconds >= options.seconds && Math.abs(timing.sampledWallSeconds - motion.elapsedWallSeconds) <= .25
    && timing.sampledWallSeconds <= options.seconds + 1, 'Motion source, duration or timing differs');
  if (options.motion === 'orbit') assert(!runtime.realtimeWalk && motion.periodSeconds === 12 && motion.yawAmplitudeDegrees === 8);
  const gpuValid = timing.gpuIntegrity === 'measured' && measured(gpu)
    && gpu.maxMs <= Math.max(250, frame.maxMs * 3) && gpu.meanMs <= 2 * frame.meanMs
    && gpu.p95Ms <= 3 * frame.p99Ms && gpu.sampleCount >= frame.sampleCount * .95;
  const low = frame.onePercentLowFps ?? null;
  if (low !== null) assert(Number.isFinite(low) && low > 0 && low <= timing.fps + .001
    && frame.slowestOnePercentFrames === Math.ceil(frame.sampleCount / 100), 'Invalid 1% low');
  const aa = runtime.finalViewPostProcessSettings.renderThreadAntiAliasing, pp = runtime.finalViewPostProcessSettings;
  const settings = runtime.renderSettings, focus = runtime.focusDuringBenchmark;
  assert(aa.antiAliasingMethodName === 'TSR' && settings['r.VSync'] === 0 && settings['t.MaxFPS'] === 0
    && settings['r.DynamicRes.OperationMode'] === 0 && settings['r.SecondaryScreenPercentage.GameViewport'] === 100, 'Unexpected rendering overrides');
  return {
    fps: timing.fps, sampledWallSeconds: timing.sampledWallSeconds, frame, onePercentLowFps: low,
    cpuGame: measured(runtime.cpuGameThreadActive) ? runtime.cpuGameThreadActive : null,
    cpuRender: measured(runtime.cpuRenderThreadActive) ? runtime.cpuRenderThreadActive : null,
    gpuFrame: gpuValid ? gpu : null, gpuIntegrity: gpuValid ? 'measured' : timing.gpuIntegrity === 'measured' ? 'implausible-or-incomplete' : timing.gpuIntegrity,
    focus: { measured: focus.sampleCount, foreground: focus.applicationForegroundSamples, active: focus.gameWindowActiveSamples, keyboard: focus.sceneViewportKeyboardFocusSamples },
    motion: { cameraSamples: motion.cameraSamples, movingSamples: motion.movingCameraSamples, travelCm: motion.pathDistanceCm ?? motion.cameraTravelCm, roundTrips: motion.roundTrips },
    peakProcessPhysicalBytes: runtime.peakProcessPhysicalBytes ?? null,
    raster: { primary: aa.primaryViewRectPixels ?? null, min: aa.minimumPrimaryViewRectPixels ?? null, max: aa.maximumPrimaryViewRectPixels ?? null,
      observations: aa.benchmarkRasterSamples ?? null, temporal: [aa.temporalOutputWidth ?? pp.temporalOutputWidth, aa.temporalOutputHeight ?? pp.temporalOutputHeight],
      finalScreenPercent: settings['r.ScreenPercentage'], lineCap: settings['r.ScreenPercentage.MaxResolution'], outputCap: settings['r.Brezi.OutputLines'] },
  };
}

async function targets(spec) {
  const config = output => configuration({ ...process.env, DOM_VISUAL_OUTPUT: output });
  const cloneFile = resolve(spec.output, 'source-clone.json'), clone = await read(cloneFile);
  assert(clone.status === 'latest-installed-project-cloned-validated' && clone.project === config(spec.output).project
    && clone.activeDesign === 'C/B/B' && clone.streetAndRightSetbackMm === 3000 && clone.installedAppPath === '/Applications/Dom.app');
  const results = {};
  for (const side of ['before', 'after']) {
    const installed = side === 'before';
    const cfg = config(installed ? dirname(clone.packageReceiptPath) : spec.output);
    cfg.evidenceOutput = installed ? resolve(spec.output, 'before') : spec.output;
    const receiptPath = resolve(cfg.output, 'visual-package.json');
    const bytes = await readFile(receiptPath).catch(ifMissing);
    if (!bytes && !installed && (spec.action !== 'run' || spec.side === 'before')) continue;
    assert(bytes, 'Package unavailable for ' + side);
    const receipt = JSON.parse(bytes), receiptSha256 = sha(bytes);
    assert(receipt.status === 'visual-upgrade-standalone-package-validated' && receipt.gameConfiguration === 'Shipping'
      && receipt.project === cfg.project && receipt.activeDesign === 'C/B/B' && receipt.streetAndRightSetbackMm === 3000);
    if (installed) assert(receiptPath === clone.packageReceiptPath && receiptSha256 === clone.packageReceiptSha256 && receipt.project === clone.sourceProject);
    else assert(receipt.baselinePackageReceiptPath === clone.packageReceiptPath && receipt.baselinePackageReceiptSha256 === clone.packageReceiptSha256
      && receipt.cloneReceiptSha256 === await hashFile(cloneFile), 'Candidate is not bound to this installed baseline');
    assert.equal((await read(resolve(cfg.output, 'candidate-current.json'))).packageReceiptSha256, receiptSha256);
    const views = await read(resolve(cfg.project, 'Content/Data/viewpoints.json'));
    const cameras = {};
    for (const view of ['interior', 'terrace']) {
      const { eyeCm, targetCm, horizontalFovDegrees } = (views.views ?? views.viewpoints).find(row => row.id === view);
      cameras[view] = { eyeCm, targetCm, horizontalFovDegrees };
    }
    const inputs = await Promise.all(['scene.json', 'walking.json', 'hidden-collision.json'].map(file => readFile(resolve(cfg.output, 'geometry', file))));
    const [scene, walking, collision] = inputs.map(bytes => JSON.parse(bytes));
    const route = buildRealtimeWalkContract(buildWalkthroughContract(scene, walking, collision, { sceneSha256: sha(inputs[0]) }), inputs);
    if (!installed) {
      assert.deepEqual(cameras, results.before.cameras, 'Viewpoints differ from the installed version');
      assert.deepEqual(route, results.before.route, 'Walk route or architecture changed');
    }
    results[side] = { cfg, receiptPath, receipt, receiptSha256, appPath: installed ? clone.installedAppPath : receipt.appPath, cameras, route };
  }
  return results;
}

export async function inspectSuite(file, spec, bindings) {
  const data = await readFile(file), suite = JSON.parse(data), opts = suite.options;
  const side = opts.installed ? 'before' : 'after';
  const id = (opts.motion === 'walk' ? 'walk-' : 'terrace-') + (opts.night ? 'night' : 'day');
  const target = bindings[side];
  if (!target || suite.receiptSha256 !== target.receiptSha256 || (spec.side !== 'both' && spec.side !== side)
    || !spec.cases.includes(id) || !['walk', 'orbit'].includes(opts.motion) || opts.profile !== spec.profile
    || !!opts.sm5 !== spec.sm5 || opts.seconds !== spec.seconds || opts.warmupFrames !== spec.warmup
    || (opts.mode === '4k' ? '3840x2160' : opts.pixels ?? '1920x1080') !== spec.pixels) return null;
  const expected = captureOptions(spec, id, side, target.cfg.output);
  if (opts.views.length !== 1 || opts.views[0] !== expected.views[0]) return null;
  const { receipt, receiptSha256, appPath } = target;
  assert(suite.status === suiteStatus && suite.session === dirname(file) && suite.cases.length === 1 && !suite.recipeBinding
    && suite.receiptPath === target.receiptPath && suite.appPath === appPath && suite.activeDesign === 'C/B/B' && suite.streetAndRightSetbackMm === 3000
    && suite.sourceMapPath === receipt.sourceMapPath && suite.sourceMapSha256 === receipt.sourceMapSha256, 'Invalid suite or package provenance');
  const row = suite.cases[0], evidence = row.evidence, view = expected.views[0];
  assert(row.status === 'native-capture-and-focused-timing-validated' && row.focused && row.eligibleForPerformanceAcceptance
    && row.view === view && dirname(evidence) === suite.session && !row.recipeBinding && !opts.offscreen && opts.guiLaunch, 'No valid onscreen trial');
  assert.deepEqual(row.options, opts);
  assert.deepEqual(row, await read(resolve(evidence, 'qa.json')));
  const routePath = opts.motion === 'walk' ? resolve(row.sandbox, 'walk-route.json') : null;
  if (routePath) {
    assert.deepEqual(row.route, target.route);
    assert.deepEqual(await read(resolve(evidence, 'walk-route.json')), row.route);
  }
  assert.deepEqual(row.args, nativeArguments(expected, view, row.sandbox, routePath), 'Launch arguments differ');
  const outcome = await read(resolve(evidence, 'process.json'));
  assert.deepEqual(row.outcome, outcome);
  assert(outcome.code === 0 && outcome.signal === null && !outcome.timedOut && !outcome.truncated);
  const launch = receipt.bundle.launch;
  assert.deepEqual(row.guiNativeProcess, await validateGuiProcessEvidence(row, suite.processObserver,
    { ...launch, executable: resolve(appPath, launch.entryFile) }));
  const bytes = await readFile(resolve(evidence, 'runtime.json')), runtime = JSON.parse(bytes);
  const runtimeSha256 = sha(bytes), pixels = spec.pixels.split('x').map(Number);
  assert(runtimeSha256 === row.runtimeReportSha256 && runtime.processId === outcome.pid && runtime.status === 'capture-complete'
    && runtime.activeView === view && runtime.buildConfiguration === 'Shipping' && runtime.warmupFrames === spec.warmup
    && runtime.lighting === (expected.night ? 'night-study' : 'imported-daylight') && runtime.screenshotSaved
    && runtime.screenshotKind === 'current-scene-render-target-preserving-view-history' && runtime.presentation.outputMode === expected.mode
    && runtime.presentation.targetMatchesOutputContract && runtime.presentation.sceneFillsWindowClient
    && (expected.mode === '4k' || runtime.presentation.targetMatchesDrawable)
    && runtime.viewportChangedDuringBenchmark === false && runtime.sceneTargetMatchesViewportThroughoutBenchmark && runtime.separateSceneRenderTargetThroughoutBenchmark
    && runtime.walking.worldContractValidated && !runtime.walking.worldContractErrors.length && runtime.walking.sceneSha256 === target.route.sceneSha256
    && Date.parse(runtime.recordedAtUtc) >= Date.parse(outcome.startedAt) - 1000 && Date.parse(runtime.recordedAtUtc) <= Date.parse(outcome.endedAt) + 1000,
  'Runtime identity, output or scene differs');
  assert(runtime.rhi === 'Metal' && runtime.shaderPlatform === (spec.sm5 ? 'METAL_SM5' : 'METAL_SM6'), 'Metal shader platform differs');
  assert.deepEqual(runtime.screenshotPixels, pixels);
  assert.deepEqual(runtime.frameInterval, row.frame);
  assert.deepEqual(runtime.renderSettings, row.settings);
  const adaptive = spec.profile === 'automatic' || (spec.profile === 'performance' && receipt.recipeRevision >= 9);
  const controller = adaptive ? assertAutomaticReadback(runtime, spec.profile, receipt) : null;
  if (!adaptive && receipt.recipeRevision >= 9) assertGlassInventory(runtime, receipt);
  const metrics = motionMetrics(runtime, expected);
  const screenshot = resolve(evidence, 'capture.png'), png = await readFile(screenshot);
  assert(row.screenshotPath === screenshot && sha(png) === row.screenshotSha256);
  return { side, id, startedAt: outcome.startedAt, endedAt: outcome.endedAt, pid: outcome.pid,
    platform: { cpu: runtime.cpu, gpu: runtime.gpu, os: runtime.os, rhi: runtime.rhi, shaderPlatform: runtime.shaderPlatform },
    suite: file, suiteSha256: sha(data), receiptSha256, runtimeSha256, screenshot, screenshotSha256: row.screenshotSha256,
    ...metrics, controller, edgeContrast: edgeContrast(png, pixels),
    sampledPeakRssMiB: outcome.residentKiB?.length ? Math.max(...outcome.residentKiB)/1024 : null };
}

async function resume(spec, bindings) {
  const files = new Set(spec.prior), observations = [], excluded = [];
  for (const dir of ['before/qa', 'qa', 'after/qa']) {
    const root = resolve(spec.output, dir);
    for (const name of await readdir(root).catch(ifMissing) ?? [])
      if (name.startsWith('native-')) files.add(resolve(root, name, 'suite.json'));
  }
  for (const file of files) {
    try {
      const row = await inspectSuite(file, spec, bindings);
      if (row) observations.push(row);
      else assert(!spec.prior.includes(file), 'Explicit --prior does not match this benchmark');
    } catch (error) {
      if (spec.prior.includes(file)) throw error;
      excluded.push({ file, reason: error.message.slice(0, 400) });
    }
  }
  return { observations, excluded };
}

function median(values) {
  if (!values.length || values.some(value => !Number.isFinite(value))) return null;
  const sorted = values.toSorted((a, b) => a - b);
  return (sorted[Math.floor((values.length - 1) / 2)] + sorted[Math.floor(values.length / 2)]) / 2;
}
function summarize(rows) {
  const mid = get => median(rows.map(get));
  const gpu = rows.filter(row => row.gpuFrame);
  return { count: rows.length, fps: mid(r => r.fps), p50Ms: mid(r => r.frame.p50Ms), p95Ms: mid(r => r.frame.p95Ms), p99Ms: mid(r => r.frame.p99Ms),
    onePercentLowFps: mid(r => r.onePercentLowFps), over50Ms: mid(r => r.frame.over50Ms), over100Ms: mid(r => r.frame.over100Ms),
    cpuGameMeanMs: mid(r => r.cpuGame?.meanMs), cpuRenderMeanMs: mid(r => r.cpuRender?.meanMs),
    gpuValidRuns: gpu.length, gpuMeanMs: median(gpu.map(row => row.gpuFrame.meanMs)), peakMiB: mid(r => r.peakProcessPhysicalBytes ? r.peakProcessPhysicalBytes / 1048576 : null),
    sampledPeakRssMiB: mid(r=>r.sampledPeakRssMiB), rssValidRuns: rows.filter(r=>Number.isFinite(r.sampledPeakRssMiB)).length,
    primaryLines: mid(r => r.raster.primary?.height), minPrimaryLines: mid(r => r.raster.min?.height),
    maxPrimaryLines: mid(r => r.raster.max?.height), primaryLineCap: mid(r => r.raster.lineCap),
    finalScreenPercent: mid(r => r.raster.finalScreenPercent),
    temporalLines: mid(r => r.raster.temporal[1]), edgeContrast: mid(r => r.edgeContrast) };
}
export function buildReport(spec, observations, excluded = []) {
  const slots = schedule(spec, observations);
  const completed = slots.filter(row => row.observation);
  const remaining = slots.filter(row => !row.observation).map(({ round, id, side }) => ({ round, id, side }));
  const cases = {};
  const platform = completed[0]?.observation.platform;
  for (const { observation } of completed) assert.deepEqual(observation.platform, platform, 'Platform differs across measurements');
  for (const id of spec.cases) {
    const rows = side => completed.filter(row => row.id === id && row.side === side).map(row => row.observation);
    const before = rows('before'), after = rows('after'), pairs = Math.min(before.length, after.length);
    const beforeMatched = summarize(before.slice(0, pairs)), afterMatched = summarize(after.slice(0, pairs));
    cases[id] = { before: summarize(before), after: summarize(after), pairs,
      paired: pairs ? { before: beforeMatched, after: afterMatched,
        medianFpsChangePercent: (afterMatched.fps / beforeMatched.fps - 1) * 100,
        p95MsChange: afterMatched.p95Ms - beforeMatched.p95Ms, p99MsChange: afterMatched.p99Ms - beforeMatched.p99Ms } : null };
  }
  return { schemaVersion: 1, status: remaining.length ? 'partial' : 'complete', generated: new Date().toISOString(),
    profile: spec.profile, pixels: spec.pixels, seconds: spec.seconds, warmup: spec.warmup, side: spec.side, sm5: spec.sm5, rounds: spec.rounds,
    platform, cases, remaining, excluded, eligible: observations.length, trials: completed.map(({ round, observation }) => ({ round, ...observation })),
    method: { aggregation: 'Earliest distinct focused observations for each side. Equal trial weights. Paired changes use equal numbers on both sides.',
      low: '1000 / mean of the slowest ceil(frame count / 100) engine frame intervals in ms. Null when unavailable.',
      gpu: 'Independent RHI distribution. Require >=95% samples. Exclude impossible duration, max > max(250 ms, 3 * wall max), mean > 2 * wall mean, or p95 > 3 * wall p99.',
      raster: 'Measured final primary view, benchmark min/max. Legacy cap is a setting only. Edge contrast is mean absolute neighboring 8-bit luma difference in the original final PNG.' },
    visualQualityAccepted: false, performanceAccepted: false };
}
const fmt = value => Number.isFinite(value) ? Number(value.toFixed(2)).toString() : '—';
function markdown(report) {
  const p = report.platform;
  const lines = [
    '# Dom 2.0 – meranie pri pohybe', '',
    [report.profile, report.pixels, report.seconds + ' s', report.warmup + ' snímok na zahriatie', p?.gpu, p?.rhi, p?.shaderPlatform].filter(Boolean).join(' · '), '',
    'Dokončených meraní ' + report.trials.length + ', zostáva ' + report.remaining.length + '. Pri porovnaní sa používajú len dokončené páry.', '',
    '| Scéna | Páry | FPS pred | FPS po | Zmena FPS % | p95 pred (ms) | p95 po | p99 pred (ms) | p99 po |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
  ];
  for (const [id, { pairs, paired }] of Object.entries(report.cases)) {
    if (!paired) continue;
    const { before: b, after: a } = paired;
    lines.push('| ' + id + ' | ' + [pairs, b.fps, a.fps, paired.medianFpsChangePercent, b.p95Ms, a.p95Ms, b.p99Ms, a.p99Ms].map(fmt).join(' | ') + ' |');
  }
  lines.push('', '## Mediány zo všetkých dokončených meraní', '',
    '| Scéna | Verzia | n | FPS | p95 (ms) | p99 (ms) | 1 % low FPS | CPU hra (ms) | CPU render (ms) | GPU (ms) | Platné GPU | Raster (riadky) | TSR výstup (riadky) | Kontrast hrán | RSS (MiB) | Platné RSS |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const [id, entry] of Object.entries(report.cases)) for (const side of ['before', 'after']) {
    const r = entry[side];
    if (!r.count) continue;
    lines.push('| ' + id + ' | ' + (side === 'before' ? 'pred' : 'po') + ' | ' +
      [r.count, r.fps, r.p95Ms, r.p99Ms, r.onePercentLowFps, r.cpuGameMeanMs, r.cpuRenderMeanMs, r.gpuMeanMs,
        r.gpuValidRuns, r.primaryLines, r.temporalLines, r.edgeContrast,r.sampledPeakRssMiB,r.rssValidRuns].map(fmt).join(' | ') + ' |');
  }
  lines.push('', 'RSS je medián najvyššej rezidentnej pamäte procesu pri vzorkovaní každú sekundu vrátane štartu. Platné RSS uvádza počet meraní s týmto údajom.',
    '', 'FPS počítame z priemerného intervalu medzi snímkami enginu pri nepretržite aktívnom okne. Skutočné obnovovanie displeja sa nemeralo. Každý pokus má rovnakú váhu. Percentily sú mediány percentilov jednotlivých pokusov.',
    '', 'Hodnota 1 % low používa priemerný čas najpomalšieho percenta snímok. Pomlčka znamená chýbajúce alebo nespoľahlivé údaje. CPU a GPU sú samostatné rozdelenia aktívnych časov. Pri GPU sa vynechávajú neúplné a časovo nepravdepodobné merania.',
    '', 'Raster je počet riadkov pozorovaný pri poslednom odčítaní. Kontrast hrán meria priemerný absolútny rozdiel jasu susedných pixelov poslednej snímky v rozsahu 0 až 255. Ovplyvní ho aj obsah, svetlo, šum a poloha kamery. Vizuálnu ostrosť treba posúdiť na záberoch.',
    '', '## Pôvodné snímky a dôkazy', '');
  for (const r of report.trials.toSorted((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)))
    lines.push('- ' + r.startedAt + ' · ' + r.id + ' · ' + r.side + ' ' + r.round + ' · ' + fmt(r.fps) + ' FPS · [záber](' + r.screenshot + ') · [záznam](' + r.suite + ')');
  return lines.join('\n') + '\n';
}
async function publish(report, spec) {
  const dir = resolve(spec.output, 'performance');
  await mkdir(dir, { recursive: true });
  const stem = [spec.profile, spec.pixels, spec.seconds + 's', spec.warmup + 'w', spec.rounds + 'r', spec.sm5 ? 'sm5' : 'sm6', spec.side, ...spec.cases].join('-');
  const path = resolve(dir, stem);
  for (const [ext, contents] of [['.json', JSON.stringify(report, null, 2) + '\n'], ['.md', markdown(report)]]) {
    const temp = path + '-' + randomUUID() + '.tmp';
    await writeFile(temp, contents, { flag: 'wx' });
    await rename(temp, path + ext);
  }
  return path + '.json';
}
async function main() {
  const spec = parseBench(process.argv.slice(2)), bindings = await targets(spec);
  const { observations, excluded } = await resume(spec, bindings);
  const initial = buildReport(spec, observations, excluded);
  let report = initial;
  if (spec.action === 'run' && initial.remaining.length) {
    await withVerifiedCaptureBatch(async capture => {
      for (const task of initial.remaining.slice(0, spec.maxRuns)) {
        const { side, id } = task, { cfg } = bindings[side];
        console.log(JSON.stringify({ event: 'starting-motion-trial', ...task }));
        const suite = await capture(captureOptions(spec, id, side, cfg.output), cfg);
        assert.equal(suite.status, suiteStatus, 'Capture failed, resolve cause and resume with the same command');
        const result = await inspectSuite(resolve(suite.session, 'suite.json'), spec, bindings);
        assert(result, 'Just-recorded trial does not match the requested benchmark');
        observations.push(result);
        report = buildReport(spec, observations, excluded);
      }
    });
  }
  const output = spec.action === 'plan' ? null : await publish(report, spec);
  const { trials, ...summary } = report;
  console.log(JSON.stringify({ output, completed: trials.length, ...summary }, null, 2));
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await main();
