import assert from 'node:assert/strict';
import test from 'node:test';
import { interactiveArguments, inspectInteractiveRuntime, validateInteractiveOptions } from './visual-upgrade-interactive.mjs';

const options = { context: 'menu', section: null, view: 'interior', warmupFrames: 3600,
  frames: 300, night: false, installed: false, label: null };
const png = Buffer.alloc(24);
Buffer.from('89504e470d0a1a0a', 'hex').copy(png);
png.write('IHDR', 12, 'ascii'); png.writeUInt32BE(3200, 16); png.writeUInt32BE(1800, 20);
const outcome = { pid: 100, code: 0, signal: null, timedOut: false, truncated: false,
  startedAt: '2026-10-08T12:00:00Z', endedAt: '2026-10-08T12:02:00Z' };
const runtime = { status: 'capture-complete', processId: 100, rhi: 'Metal', buildConfiguration: 'Shipping',
  screenshotSaved: true, screenshotKind: 'fitted-slate-ui-capture-actual-window-pixels', screenshotPixels: [3200, 1800],
  recordedAtUtc: '2026-10-08T12:01:59Z', warmupFrames: 3600, requestedBenchmarkFrames: 300,
  frameInterval: { sampleCount: 300 }, activeView: 'room-1-10',
  renderSettings: Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['setting' + i, 1])),
  focusDuringBenchmark: { applicationForegroundSamples: 0, gameWindowActiveSamples: 0 } };

test('interactive argv owns fresh UserDir and actual Slate capture without diagnostic camera overrides', () => {
  const args = interactiveArguments(options, '/tmp/fresh-interactive');
  assert(args.includes('-BreziCaptureUI') && args.includes('-BreziRenderProfile=full'));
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
