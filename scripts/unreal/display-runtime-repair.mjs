// Scope runtime/config changes over the verified installed scene; compile in an
// isolated project, retaining original code, content and installation receipts.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { access, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { configuration, hashFile, inventory, requireNativeIdle, ROOT, verifyDonor } from './visual-upgrade.mjs';
import { inspectStartupEntry } from './startup-entry.mjs';

const exec = promisify(execFile);
const sha = value => createHash('sha256').update(value).digest('hex');
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const SCRIPT = resolve(ROOT, 'scripts/unreal/display-runtime-repair.mjs');
export const DISPLAY_RUNTIME_FILES = Object.freeze([
  'BreziGameViewportClient.cpp', 'BreziGameViewportClient.h', 'BreziGameEngine.cpp',
  'BreziGameEngine.h', 'BreziOutputPolicy.h', 'BreziPawn.cpp', 'BreziViewportAutomation.cpp',
  'BreziRuntimeDiagnostics.cpp',
]);
const DELTA = 'display-runtime-source-delta.json', BUILD = 'display-runtime-native-build.json';

export function patchDisplayGameConfig(original) {
  const newline = original.includes('\r\n') ? '\r\n' : '\n', lines = original.split(newline);
  assert(lines.every(line => !/[\r\n]/.test(line)), 'Mixed INI line endings require explicit inspection');
  const sections = lines.flatMap((line, index) => line.trim() === '[/Script/EngineSettings.GeneralProjectSettings]' ? [index] : []);
  assert(sections.length === 1, 'Exactly one GeneralProjectSettings section required');
  const start = sections[0], following = lines.findIndex((line, index) => index > start && /^\s*\[/.test(line));
  const end = following < 0 ? lines.length : following;
  const keys = lines.flatMap((line, index) => index > start && index < end
    && /^\s*bShouldWindowPreserveAspectRatio\s*=/i.test(line) ? [index] : []);
  assert(keys.length <= 1, 'Duplicate aspect-ratio settings require explicit inspection');
  if (keys.length) lines[keys[0]] = 'bShouldWindowPreserveAspectRatio=False';
  else {
    let insert = end;
    while (insert > start + 1 && lines[insert - 1].trim() === '') --insert;
    lines.splice(insert, 0, 'bShouldWindowPreserveAspectRatio=False');
  }
  return lines.join(newline);
}

async function displayConfigPatch(config, clone) {
  const sourcePath = resolve(clone.sourceProject, 'Config/DefaultGame.ini'), original = await readFile(sourcePath, 'utf8');
  assert(sha(original) === clone.sourceHashes.Config['DefaultGame.ini'], 'Donor configuration differs from clone receipt');
  const patched = patchDisplayGameConfig(original);
  return { patched, provenance: { file: 'Config/DefaultGame.ini', sourcePath, sourceSha256: sha(original),
    afterSha256: sha(patched), section: '/Script/EngineSettings.GeneralProjectSettings',
    key: 'bShouldWindowPreserveAspectRatio', value: 'False' } };
}

export async function prepareDisplayRuntime(config = configuration()) {
  await requireNativeIdle();
  await access(resolve(config.output, DELTA)).then(() => { throw Error('Preserve this source snapshot; use a fresh output'); }, error => {
    if (error.code !== 'ENOENT') throw error;
  });
  const clone = await read(resolve(config.output, 'source-clone.json'));
  await verifyDonor(config, clone);
  for (const name of ['Source', 'Config'])
    assert.deepEqual(await inventory(resolve(config.project, name), { authoring: true }), clone.sourceHashes[name], 'Candidate authoring already changed: ' + name);
  const sources = DISPLAY_RUNTIME_FILES.map(name => ['Source', 'BreziTwin/' + name]);
  const expected = { Source: { ...clone.sourceHashes.Source }, Config: { ...clone.sourceHashes.Config } }, authoringSources = {}, changes = [];
  for (const [directory, name] of sources) {
    const source = resolve(ROOT, 'unreal/BreziTwin', directory, name), digest = await hashFile(source);
    await cp(source, resolve(config.project, directory, name));
    expected[directory][name] = digest; authoringSources[source] = digest;
    if (digest !== clone.sourceHashes[directory][name]) changes.push({ file: directory + '/' + name,
      beforeSha256: clone.sourceHashes[directory][name], afterSha256: digest });
  }
  const configPatch = await displayConfigPatch(config, clone);
  await writeFile(resolve(config.project, 'Config/DefaultGame.ini'), configPatch.patched);
  expected.Config['DefaultGame.ini'] = configPatch.provenance.afterSha256;
  if (configPatch.provenance.afterSha256 !== clone.sourceHashes.Config['DefaultGame.ini'])
    changes.push({ file: 'Config/DefaultGame.ini', beforeSha256: clone.sourceHashes.Config['DefaultGame.ini'],
      afterSha256: configPatch.provenance.afterSha256 });
  assert(changes.length >= 3, 'Expected scoped display/camera/config changes');
  // The source snapshot includes any already-installed walking changes exactly.
  // Fail on unexpected changes rather than reverting a newer installed feature.
  const candidatePawn = await readFile(resolve(config.project, 'Source/BreziTwin/BreziPawn.cpp'), 'utf8');
  assert(candidatePawn.includes('MaintainYFOV'), 'Adaptive camera must preserve vertical framing');
  const delta = { schemaVersion: 1, status: 'display-runtime-scoped-source-delta-validated', preparedAt: new Date().toISOString(),
    project: config.project, cloneReceiptSha256: await hashFile(resolve(config.output, 'source-clone.json')),
    expectedSourceHashes: expected.Source, expectedConfigHashes: expected.Config, authoringSources, changes,
    configPatch: configPatch.provenance, preparationScriptSha256: await hashFile(SCRIPT),
    onlyChangedSource: changes.map(row => row.file), recipeRevision: clone.nativeQualityRecipeRevision,
    adaptiveOutput: 'Complete client area; vertical field of view preserved; explicit 4K capture retains 16:9.',
    nativeFullscreenCrashCauseProven: false, originalDonorPreserved: true, nativeCompilationRequired: true };
  await save(resolve(config.output, DELTA), delta);
  await validateDisplayRuntime(config, clone); return delta;
}

export async function validateDisplayRuntime(config = configuration(), clone = null) {
  clone ??= await read(resolve(config.output, 'source-clone.json'));
  const deltaPath = resolve(config.output, DELTA), delta = await read(deltaPath);
  assert(delta.status === 'display-runtime-scoped-source-delta-validated' && delta.project === config.project
    && delta.cloneReceiptSha256 === await hashFile(resolve(config.output, 'source-clone.json')), 'Display source snapshot binding differs');
  assert(delta.preparationScriptSha256 === await hashFile(SCRIPT), 'Display preparation/validation script changed');
  const configPatch = await displayConfigPatch(config, clone);
  assert.deepEqual(delta.configPatch, configPatch.provenance, 'Display configuration must be the exact single-key donor patch');
  const allowed = new Set([...DISPLAY_RUNTIME_FILES.map(name => 'Source/BreziTwin/' + name), 'Config/DefaultGame.ini']);
  assert(delta.changes.length > 0 && delta.changes.every(row => allowed.has(row.file)), 'Display revision exceeded its declared scope');
  const expectedSourceHashes = { ...clone.sourceHashes.Source }, expectedConfigHashes = { ...clone.sourceHashes.Config };
  for (const change of delta.changes) {
    const separator = change.file.indexOf('/'), directory = change.file.slice(0, separator), name = change.file.slice(separator + 1);
    assert(change.beforeSha256 === clone.sourceHashes[directory][name], 'Display source predecessor differs');
    (directory === 'Source' ? expectedSourceHashes : expectedConfigHashes)[name] = change.afterSha256;
    if (directory === 'Source')
      assert(delta.authoringSources[resolve(ROOT, 'unreal/BreziTwin', change.file)] === change.afterSha256, 'Display source attribution differs');
    else assert(change.afterSha256 === configPatch.provenance.afterSha256, 'Display configuration patch attribution differs');
  }
  assert.deepEqual(delta.expectedSourceHashes, expectedSourceHashes, 'Source snapshot includes an undeclared change');
  assert.deepEqual(delta.expectedConfigHashes, expectedConfigHashes, 'Configuration snapshot includes an undeclared change');
  assert(delta.expectedConfigHashes['DefaultGame.ini'] === configPatch.provenance.afterSha256, 'Declared display setting differs from donor patch');
  assert.deepEqual(Object.keys(delta.authoringSources).sort(), DISPLAY_RUNTIME_FILES.map(name => resolve(ROOT, 'unreal/BreziTwin/Source/BreziTwin', name)).sort(),
    'Display authoring source set differs');
  assert.deepEqual(await inventory(resolve(config.project, 'Source'), { authoring: true }), delta.expectedSourceHashes, 'Staged display runtime sources changed');
  assert.deepEqual(await inventory(resolve(config.project, 'Config'), { authoring: true }), delta.expectedConfigHashes, 'Staged display configuration changed');
  for (const [source, digest] of Object.entries(delta.authoringSources))
    assert(await hashFile(source) === digest, 'Maintained display source changed after staging: ' + source);
  assert(delta.expectedSourceHashes['BreziTwin/BreziRenderQualityPolicy.h'] === clone.sourceHashes.Source['BreziTwin/BreziRenderQualityPolicy.h'], 'Installed quality recipe changed');
  let compiledGame = null;
  try { await access(resolve(config.output, BUILD)); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return { deltaPath, delta, compiledGame, expectedConfigHashes: delta.expectedConfigHashes }; }
  const native = await read(resolve(config.output, BUILD)), buildPath = resolve(config.output, 'model-game-build.json'), build = await read(buildPath);
  assert(native.status === 'display-runtime-shipping-native-build-validated' && native.project === config.project
    && native.sourceDeltaSha256 === await hashFile(deltaPath), 'Compiled display Game source binding differs');
  assert(await hashFile(buildPath) === native.buildReportSha256 && build.status === 'model-game-build-validated'
    && build.allActionsExecuted && build.gameConfiguration === 'Shipping' && build.project === config.project, 'Complete Shipping build required');
  assert.deepEqual(native.expectedSourceHashes, delta.expectedSourceHashes, 'Compiled display source inventory differs');
  assert.deepEqual(native.expectedConfigHashes, delta.expectedConfigHashes, 'Compiled display configuration inventory differs');
  for (const [directory, hashes] of [['Source', delta.expectedSourceHashes], ['Config', delta.expectedConfigHashes]])
    for (const [name, digest] of Object.entries(hashes))
      assert(build.sourcePins?.[resolve(config.project, directory, name)] === digest, 'Native compilation did not pin display authoring input: ' + name);
  assert(await hashFile(resolve(config.output, 'game-actions.json')) === build.graphSha256, 'Native build graph changed');
  assert(await hashFile(resolve(ROOT, 'scripts/unreal/model-refresh-build.py')) === native.runnerSha256, 'Native build runner changed');
  for (const phase of build.phases) {
    assert(phase.exitCode === 0 && !phase.error && phase.pid > 0, 'Native build phase failed');
    assert(await hashFile(phase.log) === phase.logSha256, 'Native build phase log changed');
  }
  for (const [name, digest] of Object.entries(native.hostEvidenceHashes))
    assert(await hashFile(resolve(config.output, name)) === digest, 'Native build host evidence changed: ' + name);
  compiledGame = native.compiledGame;
  assert(compiledGame.rawExecutableSha256 === build.rawExecutableSha256 && compiledGame.targetReceiptSha256 === build.targetReceiptSha256
    && compiledGame.appExecutableSha256 === build.appExecutableSha256, 'Native code receipt chain differs');
  return { deltaPath, delta, compiledGame, expectedConfigHashes: delta.expectedConfigHashes,
    buildReceiptPath: resolve(config.output, BUILD), buildReceiptSha256: await hashFile(resolve(config.output, BUILD)) };
}

// One-time repair of the initial whole-canonical-INI staging attempt. Retain its
// bytes and receipt before replacing only the declared donor configuration key.
export async function correctStagedDisplayConfig(config = configuration()) {
  await requireNativeIdle();
  for (const name of [BUILD, 'model-game-build.json', 'visual-package.json']) {
    try { await access(resolve(config.output, name)); throw Error('Configuration correction must precede native compilation'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const clone = await read(resolve(config.output, 'source-clone.json')); await verifyDonor(config, clone);
  const deltaPath = resolve(config.output, DELTA), previousDelta = await readFile(deltaPath), delta = JSON.parse(previousDelta);
  assert(delta.status === 'display-runtime-scoped-source-delta-validated' && delta.project === config.project
    && delta.cloneReceiptSha256 === await hashFile(resolve(config.output, 'source-clone.json')), 'Previous staging clone binding differs');
  assert.deepEqual(await inventory(resolve(config.project, 'Source'), { authoring: true }), delta.expectedSourceHashes, 'Previous staged source changed');
  assert.deepEqual(await inventory(resolve(config.project, 'Config'), { authoring: true }), delta.expectedConfigHashes, 'Previous staged config changed');
  for (const [source, digest] of Object.entries(delta.authoringSources))
    assert(await hashFile(source) === digest, 'Previous authoring source changed: ' + source);
  const configPath = resolve(config.project, 'Config/DefaultGame.ini'), previousConfig = await readFile(configPath);
  const history = resolve(config.output, 'phase-history/config-staging-correction'); await mkdir(history, { recursive: true });
  await writeFile(resolve(history, DELTA), previousDelta, { flag: 'wx' });
  await writeFile(resolve(history, 'DefaultGame.ini'), previousConfig, { flag: 'wx' });
  const configPatch = await displayConfigPatch(config, clone);
  await writeFile(configPath, configPatch.patched);
  delta.expectedConfigHashes = { ...clone.sourceHashes.Config, 'DefaultGame.ini': configPatch.provenance.afterSha256 };
  delta.changes = delta.changes.filter(row => row.file !== 'Config/DefaultGame.ini');
  if (configPatch.provenance.afterSha256 !== clone.sourceHashes.Config['DefaultGame.ini'])
    delta.changes.push({ file: 'Config/DefaultGame.ini', beforeSha256: clone.sourceHashes.Config['DefaultGame.ini'],
      afterSha256: configPatch.provenance.afterSha256 });
  delete delta.authoringSources[resolve(ROOT, 'unreal/BreziTwin/Config/DefaultGame.ini')];
  delta.onlyChangedSource = delta.changes.map(row => row.file);
  delta.configPatch = configPatch.provenance;
  delta.preparationScriptSha256 = await hashFile(SCRIPT);
  delta.stagingCorrection = { correctedAt: new Date().toISOString(), history,
    previousDeltaSha256: sha(previousDelta), previousConfigSha256: sha(previousConfig),
    reason: 'Preserve installed Shipping packaging, Avatar cook scope and caustics configuration; change only window aspect-ratio preservation.' };
  await save(deltaPath, delta); await validateDisplayRuntime(config, clone); return delta;
}

async function run(config, command, args, name) {
  const startedAt = new Date().toISOString(); let log = '';
  const outcome = await new Promise((accept, reject) => {
    const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, BREZI_MODEL_OUTPUT: config.output }, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const stream of [child.stdout, child.stderr]) stream.on('data', bytes => { log += bytes; process.stdout.write(bytes); });
    child.once('error', reject); child.once('close', (code, signal) => accept({ pid: child.pid, code, signal }));
  });
  await writeFile(resolve(config.output, name), log);
  await save(resolve(config.output, name + '.json'), { command, args, startedAt, endedAt: new Date().toISOString(), ...outcome });
  assert(outcome.code === 0 && outcome.signal === null && !/\*\* BUILD FAILED \*\*|The following build commands failed:/i.test(log), 'Native display phase failed: ' + name);
}

export async function buildDisplayRuntime(config = configuration()) {
  await requireNativeIdle();
  const clone = await read(resolve(config.output, 'source-clone.json'));
  const staged = await validateDisplayRuntime(config, clone); await verifyDonor(config, clone);
  assert(!staged.compiledGame, 'Display runtime was already compiled');
  const contentBefore = await inventory(resolve(config.project, 'Content'), { authoring: true });
  await save(resolve(config.output, 'profile.json'), { gameConfiguration: 'Shipping' });
  const descriptor = resolve(config.project, 'BreziTwin.uproject');
  await run(config, resolve(config.engine, 'Engine/Build/BatchFiles/Mac/GenerateProjectFiles.sh'), ['-project=' + descriptor,
    '-game', '-platforms=Mac', '-DeployOnly', '-NoIntellisense', '-NoDotNet', '-IgnoreJunk', '-IncludeTempTargets',
    '-projectfileformat=XCode', '-automated', '-singletarget=BreziTwin'], 'display-project-files.log');
  await run(config, resolve(config.engine, 'Engine/Build/BatchFiles/Mac/Build.sh'), ['BreziTwin', 'Mac', 'Shipping', descriptor,
    '-WaitMutex', '-NoUBA', '-createstripflagfile', '-WriteOutdatedActions=' + resolve(config.output, 'game-actions.json')], 'display-graph.log');
  const runnerSha256 = await hashFile(resolve(ROOT, 'scripts/unreal/model-refresh-build.py'));
  await run(config, 'python3', ['-B', 'scripts/unreal/model-refresh-build.py', '--output', config.output, '--engine', config.engine], 'display-build.log');
  const buildPath = resolve(config.output, 'model-game-build.json'), build = await read(buildPath);
  assert(build.status === 'model-game-build-validated' && build.gameConfiguration === 'Shipping' && build.allActionsExecuted, 'Complete native Shipping build required');
  const app = resolve(config.project, 'Binaries/Mac/BreziTwin.app');
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
  const linkedEntry = inspectStartupEntry(await readFile(resolve(app, 'Contents/MacOS/BreziTwin')));
  assert(linkedEntry.codeSection.sha256 !== clone.nativeGame.linkedEntry.codeSection.sha256, 'Native build reused old Game code');
  assert.deepEqual(await inventory(resolve(config.project, 'Content'), { authoring: true }), contentBefore, 'Native compilation changed scene content');
  const hostEvidenceHashes = {};
  for (const name of ['display-project-files.log', 'display-graph.log', 'display-build.log'])
    for (const suffix of ['', '.json']) hostEvidenceHashes[name + suffix] = await hashFile(resolve(config.output, name + suffix));
  const result = { schemaVersion: 1, status: 'display-runtime-shipping-native-build-validated', completedAt: new Date().toISOString(),
    project: config.project, sourceDeltaSha256: await hashFile(staged.deltaPath), buildReportSha256: await hashFile(buildPath), runnerSha256,
    expectedSourceHashes: staged.delta.expectedSourceHashes, expectedConfigHashes: staged.delta.expectedConfigHashes,
    hostEvidenceHashes, compiledGame: { configuration: 'Shipping', rawExecutableSha256: build.rawExecutableSha256,
      targetReceiptSha256: build.targetReceiptSha256, appExecutableSha256: build.appExecutableSha256, linkedEntry },
    nativeRuntimeVerified: false, fullscreenCrashCauseProven: false };
  await save(resolve(config.output, BUILD), result);
  await validateDisplayRuntime(config, clone); return result;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [action, ...extra] = process.argv.slice(2); assert(!extra.length, 'Use prepare | build | check | correct-config');
  const result = action === 'prepare' ? await prepareDisplayRuntime() : action === 'build' ? await buildDisplayRuntime()
    : action === 'check' ? await validateDisplayRuntime() : action === 'correct-config' ? await correctStagedDisplayConfig() : null;
  assert(result, 'Use prepare | build | check | correct-config');
  console.log(JSON.stringify({ status: result.status ?? 'display-runtime-authoring-validated', project: configuration().project }, null, 2));
}
