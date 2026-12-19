// Receipt-bound native QA for new visual candidates; never rewrites old acceptance.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { checkPackage, configuration, hashFile, requireNativeIdle, ROOT } from './visual-upgrade.mjs';
import { resolveAppLaunch, inspectLauncherExecution } from './app-launch.mjs';
import { assessTiming, assertFullSceneReadback, assertGlassInventory, validateStudyRecipe, assertRecipeReadback } from './dom-performance-qa.mjs';
import { prepareRealtimeWalk } from './realtime-walk-contract.mjs';
import { QUALITY_CHANGED_CVARS } from './visual-upgrade-quality.mjs';
import { executeGuiLaunch, prepareProcessObserver, validateGuiProcessEvidence } from './visual-upgrade-gui-launch.mjs';
import { assertAutomaticReadback } from './adaptive-quality-qa.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const within = (parent, file) => { const name = relative(parent, file); return name && !name.startsWith('..') && !isAbsolute(name); };

export function validateOptions(options) {
  assert(options.sm5 === undefined || typeof options.sm5 === 'boolean', 'Invalid SM5 option');
  if (options.pixels !== undefined) assert(options.mode === 'retina' &&
    ['1920x1080', '2560x1440', '2940x1900', '3456x2234'].includes(options.pixels), 'Unexpected Retina target');
  assert(options.views.length && options.views.every(view => /^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(view)), 'Named source viewpoints required');
  assert(new Set(options.views).size === options.views.length, 'Views must be distinct');
  assert(['automatic', 'full', 'cinematic', 'native', 'balanced', 'performance', 'full-study'].includes(options.profile), 'Unknown render profile');
  assert(options.recipe ? options.profile === 'full-study' : options.profile !== 'full-study', 'A sandbox recipe requires the explicit full-study label');
  assert(['retina', '4k'].includes(options.mode), 'Use retina or 4k output');
  assert(['static', 'orbit', 'walk'].includes(options.motion), 'Use static, orbit or walk motion');
  for (const field of ['warmupFrames', 'frames']) assert(Number.isInteger(options[field]) && options[field] >= 240 && options[field] <= 36000, 'Invalid native frame count');
  assert(Number.isFinite(options.seconds) && options.seconds >= 10 && options.seconds <= 120, 'Motion duration must be 10–120 seconds');
  assert(options.motion !== 'walk' || (options.geometry && options.views.every(view => view === 'interior')), 'Walk needs exact geometry inputs and the interior viewpoint');
  assert(!options.guiLaunch || !options.offscreen, 'GUI launch and offscreen capture are mutually exclusive');
  if (options.weather != null || options.strength != null) {
    assert(options.motion==='static' && !options.recipe, 'Weather study requires a static named profile');
    assert(Number.isInteger(options.weather) && options.weather>=0 && options.weather<=5, 'Weather must be 0..5');
    assert(Number.isFinite(options.strength) && options.strength>=0 && options.strength<=1, 'Intensity must be 0..1');
  }
  return options;
}
export function nativeArguments(options, view, sandbox, route = null) {
  validateOptions(options);
  const [width, height] = (options.pixels ?? '1920x1080').split('x');
  // A normal Mac window fits the available work area, which excludes the
  // menu bar, Dock and application margins. Only the full display needs a Space.
  const fullDisplay = !options.offscreen && options.pixels === '3456x2234';
  return [fullDisplay ? '-fullscreen' : '-windowed', '-ResX=' + width, '-ResY=' + height, '-nosplash', `-UserDir=${sandbox}/`, `-abslog=${sandbox}/runtime.log`,
    `-BreziOutput=${options.mode}`, `-BreziView=${view}`, ...(options.recipe ? [] : [`-BreziRenderProfile=${options.profile}`]),
    '-BreziCaptureScene', '-BreziExitAfterCapture', '-BreziBenchmarkUncapped', '-BreziWalkAudit',
    ...(options.sm5 ? ['-sm5'] : []),
    `-BreziWarmupFrames=${options.warmupFrames}`, `-BreziBenchmarkFrames=${options.frames}`,
    ...(options.night ? ['-BreziNight'] : []),
    ...(options.weather != null ? ['-BreziWeather='+options.weather, '-BreziWeatherStrength='+options.strength] : []),
    ...(options.motion === 'orbit' ? ['-BreziRealtimeOrbit', `-BreziBenchmarkSeconds=${options.seconds}`] : []),
    ...(options.motion === 'walk' ? ['-BreziRealtimeWalk', `-BreziRealtimeWalkRoute=${route}`, `-BreziBenchmarkSeconds=${options.seconds}`] : []),
    ...(options.offscreen ? ['-RenderOffScreen', '-unattended'] : [])];
}
async function execute(launch, args, evidence, row) {
  const buffers = [];
  let bytes = 0, truncated = false, timedOut = false;
  const startedAt = new Date().toISOString();
  const outcome = await new Promise((accept, reject) => {
    const child = spawn(launch.executable, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let killTimer;
    const stop = () => { child.kill('SIGTERM'); killTimer ??= setTimeout(() => child.kill('SIGKILL'), 10000); };
    const timeout = setTimeout(() => { timedOut = true; stop(); }, 600000);
    for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => {
      bytes += chunk.length;
      if (bytes <= 64 * 1024 * 1024) buffers.push(chunk); else { truncated = true; stop(); }
    });
    child.once('error', error => { clearTimeout(timeout); clearTimeout(killTimer); reject(error); });
    child.once('spawn', () => console.log(JSON.stringify({ event: 'native-pid-activate-during-warmup', pid: child.pid,
      view: row.view, appPath: launch.executable, warmupFrames: row.options.warmupFrames, offscreen: row.options.offscreen, evidence })));
    child.once('close', (code, signal) => {
      clearTimeout(timeout); clearTimeout(killTimer);
      accept({ pid: child.pid, code, signal, timedOut, truncated, startedAt, endedAt: new Date().toISOString(), args });
    });
  });
  const log = Buffer.concat(buffers);
  await writeFile(resolve(evidence, 'process.log'), log);
  await save(resolve(evidence, 'process.json'), outcome);
  return { outcome, log };
}
// A batch never trusts persisted cache records. Check every byte and code signature
// at both ends and detect replaced files, in-place changes or additions on every
// launch. Exclude Saved, Intermediate and evidence directories which receive writes.
export function batchFingerprint(paths) {
  const hash = createHash('sha256');
  function visit(path) {
    const stat = lstatSync(path, { bigint: true });
    assert(stat.isFile() || stat.isDirectory(), 'Unexpected special file or link: ' + path);
    hash.update(JSON.stringify([path, ...[stat.dev, stat.ino, stat.mode, stat.size, stat.mtimeNs, stat.ctimeNs].map(String)]));
    if (stat.isDirectory()) for (const child of readdirSync(path).sort()) visit(resolve(path, child));
  }
  for (const path of paths) visit(path);
  return hash.digest('hex');
}
function targetFingerprint(config, installed) {
  const receipt = JSON.parse(readFileSync(resolve(config.output, 'visual-package.json')));
  const app = installed ? '/Applications/Dom.app' : receipt.appPath;
  assert(installed || within(config.output, app), 'Archive outside the candidate output');
  const receipts = readdirSync(config.output).filter(name =>
    /^(visual-package|candidate-current|source-clone|visual-authoring-validation|visual-quality-source-delta|.*-runtime-source-delta|dom2-runtime|dom2-build|model-game-build)\.json$/.test(name)
    || (installed && name === 'visual-installation.json')).sort();
  const proofs = [];
  if (receipts.includes('dom2-build.json')) {
    const build = JSON.parse(readFileSync(resolve(config.output, 'dom2-build.json')));
    const model = JSON.parse(readFileSync(resolve(config.output, 'model-game-build.json')));
    proofs.push(model.graph, ...[...build.phases, ...model.phases].map(phase => phase.log));
    assert(proofs.every(file => within(config.output, file)), 'Build proof escaped candidate');
  }
  return batchFingerprint([app, ...proofs, ...receipts.map(name => resolve(config.output, name)),
    ...['Source', 'Config', 'Build', 'Content', 'Binaries', 'BreziTwin.uproject'].map(name => resolve(config.project, name))]);
}
export async function withVerifiedCaptureBatch(run) {
  const targets = new Map();
  let closed = false;
  async function capture(options, config = configuration()) {
    assert(!closed, 'Closed native batch');
    validateOptions(options);
    const installed = !!options.installed;
    const key = JSON.stringify([config.output, config.project, config.engine, installed]);
    if (!targets.has(key)) {
      const fingerprint = targetFingerprint(config, installed);
      const receipt = await checkPackage(config, { installed });
      targets.set(key, { config, installed, fingerprint, receipt, sessions: [] });
    }
    const target = targets.get(key);
    const suite = await executeSuite(options, config, () => {
      assert(!closed && targetFingerprint(config, installed) === target.fingerprint, 'Package changed during batch');
      return target.receipt;
    });
    if (suite.status !== 'failed') target.sessions.push(suite.session);
    return suite;
  }
  // Preserve the capture failure as well as any later integrity failures.
  const failures = [];
  let result;
  try { result = await run(capture); }
  catch (error) { failures.push(error); }
  closed = true;
  async function verifyTargets() {
    for (const { config, installed, fingerprint, receipt, sessions } of targets.values()) {
      try {
        assert.deepEqual(await checkPackage(config, { installed }), receipt, 'Package receipt changed during batch');
        assert.equal(targetFingerprint(config, installed), fingerprint, 'Package changed during batch');
      } catch (error) {
        failures.push(error);
        // A later CLI resume must not accept a session from a failed batch.
        for (const session of sessions) {
          try {
            const file = resolve(session, 'suite.json');
            const suite = JSON.parse(await readFile(file));
            await save(file, { ...suite, status: 'failed', batchError: String(error.message) });
          } catch (writeError) { failures.push(writeError); }
        }
      }
    }
  }
  await verifyTargets();
  if (failures.length === 1) throw failures[0];
  if (failures.length) throw new AggregateError(failures, 'Native batch integrity failed');
  return result;
}
export function captureSuite(options, config = configuration()) {
  return executeSuite(options, config, () => checkPackage(config, { installed: !!options.installed }));
}
async function executeSuite(options, config, checkTarget) {
  validateOptions(options);
  const recipePath = options.recipe ? resolve(ROOT, options.recipe) : null;
  const recipeBytes = recipePath ? await readFile(recipePath) : null;
  const recipe = recipeBytes ? validateStudyRecipe(JSON.parse(recipeBytes)) : null;
  const recipeBinding = recipe ? { path: recipePath, sha256: sha(recipeBytes), cvars: recipe,
    method: 'Complete ordered numeric recipe in fresh Saved/Config/Mac/Engine.ini. No named profile or ExecCmds argument. Every requested value and composed Lumen budget is read back natively.' } : null;
  const receipt = await checkTarget(), receiptPath = resolve(config.output, 'visual-package.json'), receiptSha256 = await hashFile(receiptPath);
  const launch = await resolveAppLaunch(receipt.appPath);
  const actualLaunch = { ...launch }, archivedLaunch = { ...receipt.bundle.launch };
  delete actualLaunch.executable; delete archivedLaunch.executable;
  assert.deepEqual(actualLaunch, archivedLaunch, 'Installed/candidate native entry differs from the validated archive');
  const viewsBytes = await readFile(resolve(config.project, 'Content/Data/viewpoints.json'));
  const walkingBytes = await readFile(resolve(config.project, 'Content/Data/walking.json'));
  const viewpoints = JSON.parse(viewsBytes), walking = JSON.parse(walkingBytes);
  const viewIds = new Set((viewpoints.views ?? viewpoints.viewpoints).map(view => view.id));
  for (const view of options.views) assert(viewIds.has(view), 'Viewpoint is not staged in this candidate: ' + view);
  const destination = config.evidenceOutput ?? config.output;
  assert(within(resolve(ROOT, 'output/unreal'), destination));
  const session = resolve(destination, 'qa', `native-${Date.now()}-${randomUUID()}`);
  await mkdir(session, { recursive: true });
  const processObserver = options.guiLaunch ? await prepareProcessObserver(resolve(session, 'process-observer')) : null;
  if (recipeBytes) await writeFile(resolve(session, 'recipe-input.json'), recipeBytes);
  const suite = { schemaVersion: 1, status: 'running', startedAt: new Date().toISOString(), session,
    receiptPath, receiptSha256, appPath: receipt.appPath, sourceMapPath: receipt.sourceMapPath, sourceMapSha256: receipt.sourceMapSha256,
    activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000, options, recipeBinding, processObserver, cases: [],
    visualQualityAccepted: false, fullPhotorealismAccepted: false,
    scope: 'Actual receipt-bound Shipping Metal images. Offscreen timings are diagnostic only; onscreen measurements require complete foreground focus. Original pixels remain unedited; independent image review is required.' };
  for (const view of options.views) {
    await requireNativeIdle(); await checkTarget();
    const id = `${view}-${options.night ? 'night' : 'day'}-${options.profile}-${options.motion}-${randomUUID()}`;
    const evidence = resolve(session, id); await mkdir(evidence);
    const sandbox = resolve(homedir(), 'Library/Containers/local.brezi.twin/Data/Library/Application Support/BreziTwin/QA', 'visual-upgrade-' + id);
    await mkdir(sandbox, { recursive: true });
    if (recipe) {
      const configDirectory = resolve(sandbox, 'Saved/Config/Mac'); await mkdir(configDirectory, { recursive: true });
      const ini = ['[ConsoleVariables]', ...Object.entries(recipe).map(([name, value]) => `${name}=${value}`), ''].join('\n');
      await writeFile(resolve(configDirectory, 'Engine.ini'), ini); await writeFile(resolve(evidence, 'requested-Engine.ini'), ini);
    }
    const row = { view, evidence, sandbox, options, recipeBinding, status: 'starting', startedAt: new Date().toISOString() };
    suite.cases.push(row); await save(resolve(session, 'suite.json'), suite);
    let routePath = null;
    if (options.motion === 'walk') {
      routePath = resolve(sandbox, 'walk-route.json'); row.route = await prepareRealtimeWalk(resolve(ROOT, options.geometry), routePath);
      assert(row.route.inputHashes['scene.json'] === walking.provenance.sceneSha256, 'Walk geometry differs from the packaged architectural scene');
      assert(row.route.inputHashes['walking.json'] === sha(walkingBytes), 'Walk contract differs from staged candidate data');
      assert(row.route.inputHashes['hidden-collision.json'] === await hashFile(resolve(config.project, 'Content/Data/hidden-collision.json')), 'Walk collision inputs differ');
      await writeFile(resolve(evidence, 'walk-route.json'), await readFile(routePath));
    }
    row.args = nativeArguments(options, view, sandbox, routePath); await save(resolve(evidence, 'launch.json'), row);
    try {
      const { outcome, log } = options.guiLaunch ? await executeGuiLaunch(launch, row.args, evidence, row, processObserver)
        : await execute(launch, row.args, evidence, row); row.outcome = outcome;
      if (options.guiLaunch) row.guiNativeProcess = await validateGuiProcessEvidence(row, processObserver, launch);
      assert(outcome.code === 0 && outcome.signal === null && !outcome.timedOut && !outcome.truncated, 'Native process did not exit cleanly');
      const runtimeLog = await readFile(resolve(sandbox, 'runtime.log')).catch(error => { if (error.code === 'ENOENT') return Buffer.from(''); throw error; });
      await writeFile(resolve(evidence, 'runtime.log'), runtimeLog);
      const entry = inspectLauncherExecution(launch, outcome, String(log) + '\n' + runtimeLog);
      if (options.guiLaunch) Object.assign(entry, { pidObservation: 'startup-marker-and-kernel-native-process-observer',
        scope: 'LaunchServices app entry and optional same-PID self-exec match the exact kernel-observed native executable and birth identity. Shipping runtime PID and initialized renderer are verified separately below.' });
      assert(entry.errors.every(error => error === 'Engine initialization after app entry was not observed'), 'Native startup PID/entry chain failed');
      const diagnostics = resolve(sandbox, 'Saved/Diagnostics'), reports = (await readdir(diagnostics)).filter(name => name.endsWith('.json'));
      assert(reports.length === 1, 'Expected one fresh native runtime report');
      const originalReport = resolve(diagnostics, reports[0]), reportBytes = await readFile(originalReport), runtime = JSON.parse(reportBytes);
      assert(runtime.status === 'capture-complete' && runtime.processId === outcome.pid && runtime.rhi === 'Metal'
        && runtime.buildConfiguration === 'Shipping' && runtime.activeView === view && runtime.screenshotSaved, 'Native identity, renderer or capture differs');
      if (options.sm5) assert.equal(runtime.shaderPlatform, 'METAL_SM5', 'Forced SM5 did not run on Metal SM5');
      assert(Date.parse(runtime.recordedAtUtc) >= Date.parse(outcome.startedAt) - 1000
        && Date.parse(runtime.recordedAtUtc) <= Date.parse(outcome.endedAt) + 1000, 'Stale native report');
      assert(runtime.warmupFrames === options.warmupFrames, 'Warmup count differs');
      if (options.weather != null) {
        const sky=runtime.gameplayUI?.atmosphere;
        assert.equal(sky?.weatherMode,options.weather,'Weather mode did not reach the running scene');
        assert(Math.abs(sky.weatherStrength-options.strength)<1e-5,'Weather intensity did not reach the running scene');
        assert.equal(sky.hour,options.night?23:16.5,'Time of day changed during weather capture');
        assert(sky.skyBound && sky.fogBound, 'Unbound sky or fog');
        const field=sky.precipitation;
        const expected=[2,3,5].includes(options.weather) && options.strength>0;
        assert.equal(field?.active,expected,'Missing or stale precipitation');
        assert(field.collisionFree && field.meshComponents === Number(expected));
        if (expected) {
          assert.equal(field.mode,options.weather);
          assert(Math.abs(field.strength-options.strength)<1e-5);
        }
        if (options.night && options.weather===0) assert(sky.stars>0,'Missing stars');
      }
      if (options.motion === 'static') assert(runtime.requestedBenchmarkFrames === options.frames && runtime.frameInterval.sampleCount === options.frames, 'Benchmark sample count differs');
      else assert((runtime.realtimeWalk ?? runtime.realtimeOrbit)?.requestedSeconds === options.seconds, 'Realtime motion duration differs');
      assert(runtime.walking.worldContractValidated === true && runtime.walking.worldContractErrors.length === 0
        && runtime.walking.sceneSha256 === walking.provenance.sceneSha256, 'Architectural walking world differs');
      const pixels = options.mode === '4k' ? [3840, 2160] : (options.pixels ?? '1920x1080').split('x').map(Number);
      assert.deepEqual(runtime.screenshotPixels, pixels, 'Scene target differs');
      assert.equal(runtime.screenshotKind, 'current-scene-render-target-preserving-view-history');
      assert(within(diagnostics, resolve(runtime.screenshotPath)), 'Image escaped this native invocation');
      const png = await readFile(runtime.screenshotPath);
      assert(png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 'Native image is not PNG');
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], pixels, 'PNG dimensions differ');
      await writeFile(resolve(evidence, 'runtime.json'), reportBytes); await writeFile(resolve(evidence, 'capture.png'), png);
      row.screenshotPath = resolve(evidence, 'capture.png');
      const timing = assessTiming(runtime, { offscreen: !!options.offscreen, motion: options.motion });
      if (!options.offscreen) assert(timing.focused, 'Frame-time result lacks complete application/window focus');
      assert.equal(runtime.renderSettings['r.VSync'], 0); assert.equal(runtime.renderSettings['t.MaxFPS'], 0);
      assert.equal(runtime.renderSettings['r.AntiAliasingMethod'], 4);
      assert.equal(runtime.renderSettings['r.DynamicRes.OperationMode'], 0);
      assert.equal(runtime.renderSettings['r.SecondaryScreenPercentage.GameViewport'], 100);
      if (recipe) assertRecipeReadback(runtime, recipe);
      if (options.profile === 'automatic' || (options.profile === 'performance' && receipt.recipeRevision >= 9)) {
        row.automaticQuality = assertAutomaticReadback(runtime, options.profile, receipt);
      } else if (options.profile === 'full') {
        assertFullSceneReadback(runtime, receipt);
        if (receipt.recipeRevision === 6) assertRecipeReadback(runtime, QUALITY_CHANGED_CVARS);
      } else if (receipt.recipeRevision >= 9) assertGlassInventory(runtime, receipt);
      Object.assign(row, timing, { status: options.offscreen ? 'native-offscreen-capture-validated-diagnostic-only' : 'native-capture-and-focused-timing-validated', entry, pixels, originalReport,
        rhi: runtime.rhi, shaderPlatform: runtime.shaderPlatform,
        originalCapture: runtime.screenshotPath, runtimeReportSha256: sha(reportBytes), screenshotSha256: sha(png),
        frame: runtime.frameInterval, settings: runtime.renderSettings, postprocess: runtime.finalViewPostProcessSettings,
        foreground: runtime.focusDuringBenchmark, screenshotPath: resolve(evidence, 'capture.png'), visualQualityAccepted: false });
      await checkTarget(); assert.equal(await hashFile(receiptPath), receiptSha256, 'Package receipt changed during capture');
      if (recipePath) assert.equal(await hashFile(recipePath), recipeBinding.sha256, 'Sandbox recipe input changed during capture');
    } catch (error) { row.status = 'failed'; row.error = String(error.stack ?? error); }
    row.endedAt = new Date().toISOString(); await save(resolve(evidence, 'qa.json'), row); await save(resolve(session, 'suite.json'), suite);
    if (row.status === 'failed') break;
  }
  suite.status = suite.cases.length === options.views.length && suite.cases.every(row => ['native-capture-and-focused-timing-validated', 'native-offscreen-capture-validated-diagnostic-only'].includes(row.status))
    ? 'visual-native-capture-suite-validated-awaiting-image-review' : 'failed';
  suite.endedAt = new Date().toISOString(); await save(resolve(session, 'suite.json'), suite);
  console.log(JSON.stringify({ status: suite.status, suitePath: resolve(session, 'suite.json'), captures: suite.cases.map(row => ({ view: row.view, path: row.screenshotPath, rhi: row.rhi, shaderPlatform: row.shaderPlatform, fps: row.fps, error: row.error })) }, null, 2));
  if (suite.status === 'failed') process.exitCode = 1;
  return suite;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: { pixels: {type: 'string'}, views: { type: 'string', default: 'interior,street,terrace,pool' },
    weather: { type: 'string' }, strength: { type: 'string' },
    sm5: { type: 'boolean' }, batch: { type: 'boolean' },
    profile: { type: 'string', default: 'full' }, mode: { type: 'string', default: 'retina' }, motion: { type: 'string', default: 'static' },
    night: { type: 'boolean', default: false }, frames: { type: 'string', default: '300' }, warmup: { type: 'string', default: '1200' },
    seconds: { type: 'string', default: '20' }, geometry: { type: 'string' }, recipe: { type: 'string' }, offscreen: { type: 'boolean', default: false }, 'gui-launch': { type: 'boolean', default: false }, installed: { type: 'boolean', default: false }, 'verify-only': { type: 'boolean', default: false } }, allowPositionals: false });
  if (values['verify-only']) console.log(JSON.stringify({ status: 'visual-target-integrity-validated', appPath: (await checkPackage(configuration(), { installed: values.installed })).appPath }, null, 2));
  else {
    const run = capture => capture({ views: values.views.split(','), pixels: values.pixels, sm5: values.sm5, profile: values.recipe ? 'full-study' : values.profile, mode: values.mode, motion: values.motion, night: values.night,
    ...(values.weather!==undefined||values.strength!==undefined ? { weather:Number(values.weather || NaN),strength:Number(values.strength || NaN) } : {}),
    frames: Number(values.frames), warmupFrames: Number(values.warmup), seconds: Number(values.seconds), geometry: values.geometry ?? null, recipe: values.recipe ?? null, offscreen: values.offscreen, guiLaunch: values['gui-launch'], installed: values.installed },
    {...configuration(), evidenceOutput: process.env.DOM_QA_OUTPUT && resolve(process.env.DOM_QA_OUTPUT)});
    await (values.batch ? withVerifiedCaptureBatch(run) : run(captureSuite));
  }
}
