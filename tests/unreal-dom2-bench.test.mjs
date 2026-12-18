import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { buildReport, captureOptions, edgeContrast, motionMetrics, parseBench, schedule } from '../scripts/unreal/dom2-bench.mjs';
import { batchFingerprint, nativeArguments } from '../scripts/unreal/visual-upgrade-qa.mjs';

const bench = (...args) => parseBench(['plan', '--output', 'output/unreal/bench-fixture', ...args]);
const options = captureOptions(bench(), 'terrace-night', 'after', '/candidate');
const counter = { status: 'measured', meanMs: 20, p50Ms: 18, p95Ms: 24, p99Ms: 29, maxMs: 45, sampleCount: 3000 };
const motion = () => ({
  realtimeOrbit: { measurementCompleted: true, sourceViewId: 'terrace', engineClockModifiedByStudy: false, requestedSeconds: 60,
    elapsedWallSeconds: 60, movingCameraSamples: 3000, cameraSamples: 3000, cameraTravelCm: 2000, periodSeconds: 12, yawAmplitudeDegrees: 8 },
  frameInterval: { ...counter }, cpuGameThreadActive: counter, gpuFrameFromRHITimer: { ...counter },
  focusDuringBenchmark: { sampleCount: 3000, applicationForegroundSamples: 3000, gameWindowActiveSamples: 3000, applicationForegroundThroughoutBenchmark: true },
  renderSettings: { 'r.VSync': 0, 't.MaxFPS': 0, 'r.DynamicRes.OperationMode': 0, 'r.SecondaryScreenPercentage.GameViewport': 100,
    'r.ScreenPercentage': 50, 'r.ScreenPercentage.MaxResolution': 720, 'r.Brezi.OutputLines': 1440 },
  finalViewPostProcessSettings: { renderThreadAntiAliasing: { antiAliasingMethodName: 'TSR' }, temporalOutputWidth: 2560, temporalOutputHeight: 1440 },
});
test('default plan alternates the order per round and preserves profile, output, movement and lighting', () => {
  const spec = bench(), tasks = schedule(spec, []);
  assert.equal(tasks.length, 24);
  assert.deepEqual(tasks.filter(row => row.id === 'walk-day').map(row => row.side), ['before','after','after','before','before','after']);
  const walk = captureOptions(spec, 'walk-day', 'before', '/donor');
  assert(walk.installed && walk.guiLaunch && !walk.offscreen && walk.motion === 'walk' && !walk.night);
  assert.equal(walk.geometry, '/donor/geometry');
  assert.deepEqual(walk.views, ['interior']);
  assert(options.night && options.motion === 'orbit' && !options.installed && options.profile === 'performance');
  assert(nativeArguments(options, 'terrace', '/sandbox').includes('-ResX=2560'));
  assert(nativeArguments(options, 'terrace', '/sandbox').includes('-BreziBenchmarkSeconds=60'));
  assert(!nativeArguments(options, 'terrace', '/sandbox').includes('-sm5'));
});
test('full Retina uses the display, fitted window and 4K scene keep windowed mode', () => {
  const target = pixels => captureOptions(bench('--pixels',pixels), 'terrace-day', 'after', '/candidate');
  const args = opts => nativeArguments(opts, 'terrace', '/sandbox').slice(0,3);
  const full = target('3456x2234');
  assert.deepEqual(args(full), ['-fullscreen','-ResX=3456','-ResY=2234']);
  assert.deepEqual(args({...full,offscreen:true,guiLaunch:false}), ['-windowed','-ResX=3456','-ResY=2234']);
  assert.deepEqual(args(target('2940x1900')), ['-windowed','-ResX=2940','-ResY=1900']);
  assert.deepEqual(args(target('3840x2160')), ['-windowed','-ResX=1920','-ResY=1080']);
});
test('SM5 forces an independent after-only target, with intentional display and duration overrides', () => {
  const spec = bench('--sm5', '--profile', 'automatic', '--pixels', '1920x1080', '--cases', 'walk-day', '--rounds', '1');
  const tasks = schedule(spec, []);
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].side, 'after');
  const args = nativeArguments(captureOptions(spec, 'walk-day', 'after', '/candidate'), 'interior', '/sandbox', '/route');
  for (const expected of ['-sm5', '-ResX=1920', '-ResY=1080', '-BreziRenderProfile=automatic']) assert(args.includes(expected));
  assert.equal(captureOptions(bench('--pixels','3840x2160'), 'terrace-day', 'after', '/x').mode, '4k');
  for (const invalid of [['--side', 'both', '--sm5'], ['--cases', 'walk-day,walk-day'], ['--rounds', '0'], ['--pixels', '0x0'], ['--seconds', '5']])
    assert.throws(() => bench(...invalid));
});
test('no FPS acceptance for offscreen, unfocused, short or changed camera movement', () => {
  assert.throws(() => motionMetrics(motion(), { ...options, offscreen: true }));
  assert.throws(() => motionMetrics(motion(), { ...options, guiLaunch: false }));
  for (const change of [r => r.focusDuringBenchmark.gameWindowActiveSamples--, r => r.realtimeOrbit.cameraTravelCm = 0,
    r => r.realtimeOrbit.elapsedWallSeconds = 58, r => r.realtimeOrbit.periodSeconds = 15, r => r.renderSettings['r.VSync'] = 1]) {
    const runtime = motion(); change(runtime);
    assert.throws(() => motionMetrics(runtime, options));
  }
});
test('implausible GPU counters cannot contaminate wall-time, CPU or 1% lows', () => {
  const runtime = motion();
  runtime.gpuFrameFromRHITimer.maxMs = 89478;
  const legacy = motionMetrics(runtime, options);
  assert.equal(legacy.gpuFrame, null);
  assert.equal(legacy.gpuIntegrity, 'unreliable-timestamp-outlier');
  assert.equal(legacy.cpuGame.meanMs, 20);
  assert.equal(legacy.cpuRender, null);
  assert.equal(legacy.fps, 50);
  assert.equal(legacy.onePercentLowFps, null);
  assert.equal(legacy.raster.primary, null);
  assert.deepEqual(legacy.raster.temporal, [2560, 1440]);
  runtime.gpuFrameFromRHITimer.maxMs = 5000;
  assert.equal(motionMetrics(runtime, options).gpuFrame, null);
  runtime.frameInterval.slowestOnePercentFrames = 30;
  runtime.frameInterval.onePercentLowFps = 30;
  assert.equal(motionMetrics(runtime, options).onePercentLowFps, 30);
  runtime.frameInterval.slowestOnePercentFrames = 29;
  assert.throws(() => motionMetrics(runtime, options));
});
test('summaries resume by native time, deduplicate trials, use matched pairs only and keep missing GPU or old fields explicit', () => {
  const spec = bench('--cases', 'terrace-night');
  const trial = (side, key, fps) => ({ ...motionMetrics(motion(), options), fps, side, id: 'terrace-night', runtimeSha256: String(key),
    startedAt: new Date(key * 1000).toISOString(), platform: { gpu: 'M5 Pro' } });
  const first = trial('before', 1, 50);
  const rows = [trial('before', 3, 70), first, first, trial('after', 2, 60), trial('after', 5, 65), trial('before', 7, 100)];
  rows[0].gpuFrame = null;
  const report = buildReport(spec, rows);
  const entry = report.cases['terrace-night'];
  assert.equal(entry.before.count, 3);
  assert.equal(entry.before.fps, 70);
  assert.equal(entry.before.gpuValidRuns, 2);
  assert.equal(entry.before.onePercentLowFps, null);
  assert.equal(entry.pairs, 2);
  assert.equal(entry.paired.before.fps, 60);
  assert.equal(entry.paired.after.fps, 62.5);
  assert.deepEqual(report.remaining, [{ id: 'terrace-night', round: 3, side: 'after' }]);
  assert.equal(report.trials[0].runtimeSha256, '1');
  rows[0].platform.gpu = 'M1';
  assert.throws(() => buildReport(spec, rows), /Platform differs/);
});
test('edge metric handles flat, sharp and filtered PNGs and rejects changed bytes', () => {
  const chunk = (type, payload) => {
    const bytes = Buffer.alloc(payload.length + 12);
    bytes.writeUInt32BE(payload.length); bytes.write(type, 4); payload.copy(bytes, 8);
    bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
    return bytes;
  };
  const make = row => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR',Buffer.from('00000002000000020802000000', 'hex')),
    chunk('IDAT',deflateSync(Buffer.from(row))), chunk('IEND',Buffer.alloc(0))]);
  const flat = make([0,44,44,44,44,44,44,4,0,0,0,0,0,0]);
  assert.equal(edgeContrast(flat,[2,2]), 0);
  const contrast = make([1,0,0,0,255,255,255,2,0,0,0,0,0,0]);
  assert(Math.abs(edgeContrast(contrast,[2,2]) - 127.5) < .001);
  contrast[22] ^= 1;
  assert.throws(() => edgeContrast(contrast,[2,2]));
});
test('batch metadata detects changes without a new name or size and rejects links', async t => {
  const root = await mkdtemp(resolve(tmpdir(), 'dom-batch-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = resolve(root, 'a');
  await writeFile(file, 'abc');
  const original = batchFingerprint([root]);
  assert.equal(batchFingerprint([root]), original);
  await writeFile(file, 'xyz');
  const changed = batchFingerprint([root]);
  assert.notEqual(changed, original);
  await rename(file, resolve(root, 'b'));
  assert.notEqual(batchFingerprint([root]), changed);
  await symlink('b', file);
  assert.throws(() => batchFingerprint([root]), /link/);
});
