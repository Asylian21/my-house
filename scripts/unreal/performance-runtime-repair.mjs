// Stage an explicit runtime revision over an exact installed-scene clone and
// compile its complete Shipping Game. Historical projects stay read-only.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { configuration, hashFile, inventory, requireNativeIdle, ROOT, verifyDonor } from './visual-upgrade.mjs';
import { inspectStartupEntry } from './startup-entry.mjs';

const exec = promisify(execFile);
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const SCRIPT = resolve(ROOT, 'scripts/unreal/performance-runtime-repair.mjs');
export const PERFORMANCE_RUNTIME_DELTA = 'performance-runtime-source-delta.json';
export const PERFORMANCE_RUNTIME_BUILD = 'performance-runtime-native-build.json';
const POLICY = 'BreziTwin/BreziRenderQualityPolicy.h';
const DEFAULT_SETTINGS = 'DefaultGameUserSettings.ini';
const HOST_LOGS = ['performance-project-files.log', 'performance-graph.log', 'performance-build.log'];
const sha = value => createHash('sha256').update(value).digest('hex');

export function patchPerformanceGameUserSettings(original) {
  const newline = original.includes('\r\n') ? '\r\n' : '\n', lines = original.split(newline);
  assert(lines.every(line => !/[\r\n]/.test(line)), 'Mixed INI line endings require inspection');
  const sections = lines.flatMap((line, index) => line.trim() === '[Brezi.RenderQuality]' ? [index] : []);
  assert(sections.length === 1, 'Exactly one Brezi.RenderQuality section required');
  const start = sections[0], following = lines.findIndex((line, index) => index > start && /^\s*\[/.test(line));
  const end = following < 0 ? lines.length : following;
  const keys = lines.flatMap((line, index) => index > start && index < end && /^\s*ProfileV1\s*=/i.test(line) ? [index] : []);
  assert(keys.length === 1, 'Exactly one default ProfileV1 key required');
  lines[keys[0]] = lines[keys[0]].replace(/^(\s*ProfileV1\s*=).*$/i, '$1automatic');
  return lines.join(newline);
}

async function automaticDefaultPatch(clone) {
  const sourcePath = resolve(clone.sourceProject, 'Config', DEFAULT_SETTINGS), original = await readFile(sourcePath, 'utf8');
  assert(sha(original) === clone.sourceHashes.Config[DEFAULT_SETTINGS], 'Donor default settings differ');
  const patched = patchPerformanceGameUserSettings(original);
  return { patched, provenance: { file: 'Config/' + DEFAULT_SETTINGS, sourcePath, sourceSha256: sha(original),
    afterSha256: sha(patched), section: 'Brezi.RenderQuality', key: 'ProfileV1', value: 'automatic' } };
}

export function normalizePerformanceSourceFiles(files) {
  assert(Array.isArray(files) && files.length > 0, 'Declare the exact performance runtime source files');
  const normalized = files.map(file => {
    assert(typeof file === 'string', 'Source file names must be strings');
    const name = file.startsWith('BreziTwin/') ? file : 'BreziTwin/' + file;
    assert(/^BreziTwin\/Brezi[A-Za-z0-9]+\.(?:cpp|h)$/.test(name), 'Only declared BreziTwin runtime headers/sources are allowed: ' + file);
    return name;
  });
  assert(new Set(normalized).size === normalized.length, 'Duplicate performance source declaration');
  return normalized.sort();
}

export function performanceSourceSnapshot(original, declaredFiles, authoringSources) {
  const files = normalizePerformanceSourceFiles(declaredFiles);
  assert.deepEqual(Object.keys(authoringSources).sort(), files, 'Source snapshot exceeds its declaration');
  const expectedSourceHashes = { ...original }, changes = [];
  for (const file of files) {
    const digest = authoringSources[file];
    assert(/^[a-f0-9]{64}$/.test(digest), 'Source snapshot requires SHA256 hashes');
    expectedSourceHashes[file] = digest;
    if (original[file] !== digest) changes.push({ file: 'Source/' + file,
      beforeSha256: original[file] ?? null, afterSha256: digest });
  }
  assert(changes.length > 0, 'No performance runtime source changed');
  return { files, expectedSourceHashes, changes };
}

async function requireAbsent(config, names) {
  for (const name of names) {
    try { await access(resolve(config.output, name)); throw Error('Preserve existing evidence; use a fresh output: ' + name); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

async function preservedAuthoring(config, clone, expectedConfigHashes = clone.sourceHashes.Config) {
  for (const name of ['Config', 'Build'])
    assert.deepEqual(await inventory(resolve(config.project, name), { authoring: true }), name === 'Config' ? expectedConfigHashes : clone.sourceHashes[name], 'Protected authoring changed: ' + name);
  assert.deepEqual(await read(resolve(config.project, 'BreziTwin.uproject')), clone.destinationDescriptor, 'Cloned descriptor changed');
}

export async function preparePerformanceRuntime(config = configuration(), declaredFiles = [], { automaticDefault = false } = {}) {
  assert(typeof automaticDefault === 'boolean', 'Automatic default selection must be explicit');
  const files = normalizePerformanceSourceFiles(declaredFiles);
  await requireNativeIdle();
  await requireAbsent(config, [PERFORMANCE_RUNTIME_DELTA, PERFORMANCE_RUNTIME_BUILD, 'model-game-build.json',
    'visual-package.json', 'display-runtime-source-delta.json', 'visual-quality-source-delta.json']);
  const clone = await read(resolve(config.output, 'source-clone.json'));
  await verifyDonor(config, clone); await preservedAuthoring(config, clone);
  assert.deepEqual(await inventory(resolve(config.project, 'Source'), { authoring: true }), clone.sourceHashes.Source, 'Candidate runtime already changed');
  assert.deepEqual(await inventory(resolve(config.project, 'Content'), { authoring: true }), clone.sourceHashes.Content, 'Candidate scene already changed');
  const authoringSources = {};
  for (const file of files) authoringSources[file] = await hashFile(resolve(ROOT, 'unreal/BreziTwin/Source', file));
  const snapshot = performanceSourceSnapshot(clone.sourceHashes.Source, files, authoringSources);
  const configPatch = automaticDefault ? await automaticDefaultPatch(clone) : null;
  const expectedConfigHashes = { ...clone.sourceHashes.Config };
  for (const file of files) {
    const source = resolve(ROOT, 'unreal/BreziTwin/Source', file);
    assert(await hashFile(source) === authoringSources[file], 'Maintained source changed during staging: ' + file);
    await writeFile(resolve(config.project, 'Source', file), await readFile(source));
  }
  if (configPatch) {
    await writeFile(resolve(config.project, 'Config', DEFAULT_SETTINGS), configPatch.patched);
    expectedConfigHashes[DEFAULT_SETTINGS] = configPatch.provenance.afterSha256;
  }
  const policy = await readFile(resolve(config.project, 'Source', POLICY), 'utf8');
  const recipeRevision = Number(/inline constexpr int RecipeRevision = (\d+);/.exec(policy)?.[1]);
  assert(Number.isInteger(recipeRevision) && recipeRevision > 0, 'Staged native quality recipe revision missing');
  const delta = { schemaVersion: 1, status: 'performance-runtime-scoped-source-delta-validated', preparedAt: new Date().toISOString(),
    project: config.project, sourceProject: clone.sourceProject,
    cloneReceiptSha256: await hashFile(resolve(config.output, 'source-clone.json')),
    declaredSourceFiles: files, authoringSources, changes: snapshot.changes,
    expectedSourceHashes: snapshot.expectedSourceHashes, expectedConfigHashes, configPatch: configPatch?.provenance ?? null,
    onlyChangedSource: snapshot.changes.map(row => row.file), recipeRevision,
    preparationScriptSha256: await hashFile(SCRIPT), originalDonorPreserved: true,
    geometryMaterialsCollisionAndPlacementUnchanged: true, nativeCompilationRequired: true, nativeRuntimeVerified: false };
  await save(resolve(config.output, PERFORMANCE_RUNTIME_DELTA), delta);
  await validatePerformanceRuntime(config, clone); await verifyDonor(config, clone);
  return delta;
}

export async function validatePerformanceRuntime(config = configuration(), clone = null) {
  clone ??= await read(resolve(config.output, 'source-clone.json'));
  const deltaPath = resolve(config.output, PERFORMANCE_RUNTIME_DELTA), delta = await read(deltaPath);
  assert(delta.status === 'performance-runtime-scoped-source-delta-validated' && delta.project === config.project
    && delta.sourceProject === clone.sourceProject && delta.cloneReceiptSha256 === await hashFile(resolve(config.output, 'source-clone.json')),
  'Performance source snapshot binding differs');
  assert(delta.preparationScriptSha256 === await hashFile(SCRIPT), 'Performance staging/validation helper changed');
  const snapshot = performanceSourceSnapshot(clone.sourceHashes.Source, delta.declaredSourceFiles, delta.authoringSources);
  assert.deepEqual(delta.declaredSourceFiles, snapshot.files, 'Source declaration is not canonical');
  assert.deepEqual(delta.changes, snapshot.changes, 'Source changes exceed their declaration');
  assert.deepEqual(delta.onlyChangedSource, snapshot.changes.map(row => row.file), 'Declared change list differs');
  assert.deepEqual(delta.expectedSourceHashes, snapshot.expectedSourceHashes, 'Source snapshot contains undeclared changes');
  const configPatch = delta.configPatch ? await automaticDefaultPatch(clone) : null;
  assert.deepEqual(delta.configPatch, configPatch?.provenance ?? null, 'Only the exact donor ProfileV1 patch is allowed');
  const expectedConfigHashes = { ...clone.sourceHashes.Config,
    ...(configPatch ? { [DEFAULT_SETTINGS]: configPatch.provenance.afterSha256 } : {}) };
  assert.deepEqual(delta.expectedConfigHashes, expectedConfigHashes, 'Configuration snapshot includes an undeclared change');
  assert.deepEqual(await inventory(resolve(config.project, 'Source'), { authoring: true }), snapshot.expectedSourceHashes, 'Staged performance sources changed');
  for (const [file, digest] of Object.entries(delta.authoringSources))
    assert(await hashFile(resolve(ROOT, 'unreal/BreziTwin/Source', file)) === digest, 'Maintained source changed after staging: ' + file);
  await preservedAuthoring(config, clone, expectedConfigHashes);
  const policy = await readFile(resolve(config.project, 'Source', POLICY), 'utf8');
  assert(Number(/inline constexpr int RecipeRevision = (\d+);/.exec(policy)?.[1]) === delta.recipeRevision, 'Staged recipe revision differs');
  const buildReceiptPath = resolve(config.output, PERFORMANCE_RUNTIME_BUILD);
  try { await access(buildReceiptPath); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return { deltaPath, delta, compiledGame: null, expectedConfigHashes: delta.expectedConfigHashes }; }
  const native = await read(buildReceiptPath), buildPath = resolve(config.output, 'model-game-build.json'), build = await read(buildPath);
  assert(native.status === 'performance-runtime-shipping-native-build-validated' && native.project === config.project
    && native.sourceDeltaSha256 === await hashFile(deltaPath), 'Compiled performance Game source binding differs');
  assert(await hashFile(buildPath) === native.buildReportSha256 && build.status === 'model-game-build-validated'
    && build.allActionsExecuted && build.gameConfiguration === 'Shipping' && build.project === config.project, 'Complete native Shipping build required');
  assert.deepEqual(native.expectedSourceHashes, snapshot.expectedSourceHashes, 'Compiled source inventory differs');
  assert.deepEqual(native.expectedConfigHashes, expectedConfigHashes, 'Compiled configuration inventory differs');
  for (const [directory, hashes] of [['Source', snapshot.expectedSourceHashes], ['Config', expectedConfigHashes], ['Build', clone.sourceHashes.Build]])
    for (const [name, digest] of Object.entries(hashes))
      assert(build.sourcePins?.[resolve(config.project, directory, name)] === digest, 'Compilation did not pin authoring input: ' + name);
  assert(await hashFile(resolve(config.output, 'game-actions.json')) === native.graphSha256 && build.graphSha256 === native.graphSha256, 'Native action graph changed');
  assert(await hashFile(resolve(ROOT, 'scripts/unreal/model-refresh-build.py')) === native.runnerSha256, 'Native build runner changed');
  assert(Array.isArray(build.phases) && build.phases.length > 0, 'Native build phases missing');
  for (const phase of build.phases) {
    assert(phase.exitCode === 0 && !phase.error && Number.isInteger(phase.pid) && phase.pid > 0, 'A native Shipping phase failed');
    assert(await hashFile(phase.log) === phase.logSha256, 'Native phase log changed');
  }
  for (const name of HOST_LOGS) for (const suffix of ['', '.json'])
    assert(await hashFile(resolve(config.output, name + suffix)) === native.hostEvidenceHashes[name + suffix], 'Native host evidence changed');
  const compiledGame = native.compiledGame;
  assert(compiledGame.rawExecutableSha256 === build.rawExecutableSha256 && compiledGame.targetReceiptSha256 === build.targetReceiptSha256
    && compiledGame.appExecutableSha256 === build.appExecutableSha256, 'Native executable receipt chain differs');
  assert(await hashFile(resolve(config.project, 'Binaries/Mac/BreziTwin')) === compiledGame.rawExecutableSha256
    && await hashFile(resolve(config.project, 'Binaries/Mac/BreziTwin-Mac-Shipping.target')) === compiledGame.targetReceiptSha256, 'Compiled target/raw executable changed');
  const linkedEntry = inspectStartupEntry(await readFile(resolve(config.project, 'Binaries/Mac/BreziTwin.app/Contents/MacOS/BreziTwin')));
  assert.deepEqual(linkedEntry.codeSection, compiledGame.linkedEntry.codeSection, 'Compiled Game code changed');
  return { deltaPath, delta, compiledGame, expectedConfigHashes: delta.expectedConfigHashes,
    buildReceiptPath, buildReceiptSha256: await hashFile(buildReceiptPath) };
}

async function run(config, command, args, name) {
  const startedAt = new Date().toISOString(); let log = '';
  const outcome = await new Promise((accept, reject) => {
    const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, BREZI_MODEL_OUTPUT: config.output }, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const stream of [child.stdout, child.stderr]) stream.on('data', bytes => { log += bytes; process.stdout.write(bytes); });
    child.once('error', reject); child.once('close', (code, signal) => accept({ pid: child.pid, code, signal }));
  });
  await writeFile(resolve(config.output, name), log, { flag: 'wx' });
  await save(resolve(config.output, name + '.json'), { command, args, startedAt, endedAt: new Date().toISOString(), ...outcome });
  assert(outcome.code === 0 && outcome.signal === null && !/\*\* BUILD FAILED \*\*|The following build commands failed:/i.test(log), 'Native performance phase failed: ' + name);
}

export async function buildPerformanceRuntime(config = configuration()) {
  await requireNativeIdle();
  const clone = await read(resolve(config.output, 'source-clone.json'));
  const staged = await validatePerformanceRuntime(config, clone); await verifyDonor(config, clone);
  assert(!staged.compiledGame, 'This performance runtime is already compiled');
  await requireAbsent(config, ['model-game-build.json', 'profile.json', ...HOST_LOGS.flatMap(name => [name, name + '.json'])]);
  const contentBefore = await inventory(resolve(config.project, 'Content'), { authoring: true });
  await save(resolve(config.output, 'profile.json'), { gameConfiguration: 'Shipping' });
  const descriptor = resolve(config.project, 'BreziTwin.uproject');
  await run(config, resolve(config.engine, 'Engine/Build/BatchFiles/Mac/GenerateProjectFiles.sh'), ['-project=' + descriptor,
    '-game', '-platforms=Mac', '-DeployOnly', '-NoIntellisense', '-NoDotNet', '-IgnoreJunk', '-IncludeTempTargets',
    '-projectfileformat=XCode', '-automated', '-singletarget=BreziTwin'], HOST_LOGS[0]);
  await run(config, resolve(config.engine, 'Engine/Build/BatchFiles/Mac/Build.sh'), ['BreziTwin', 'Mac', 'Shipping', descriptor,
    '-WaitMutex', '-NoUBA', '-createstripflagfile', '-WriteOutdatedActions=' + resolve(config.output, 'game-actions.json')], HOST_LOGS[1]);
  const runnerSha256 = await hashFile(resolve(ROOT, 'scripts/unreal/model-refresh-build.py'));
  await run(config, 'python3', ['-B', 'scripts/unreal/model-refresh-build.py', '--output', config.output, '--engine', config.engine], HOST_LOGS[2]);
  const buildPath = resolve(config.output, 'model-game-build.json'), build = await read(buildPath);
  assert(build.status === 'model-game-build-validated' && build.gameConfiguration === 'Shipping' && build.allActionsExecuted, 'Complete native Shipping compilation required');
  const target = await read(resolve(config.project, 'Binaries/Mac/BreziTwin-Mac-Shipping.target'));
  assert(target.TargetName === 'BreziTwin' && target.Configuration === 'Shipping' && target.Platform === 'Mac'
    && target.Architecture === 'arm64' && target.TargetType === 'Game', 'Compiled target identity differs');
  for (const [file, digest] of Object.entries(build.buildProductHashes)) assert(await hashFile(file) === digest, 'Compiled build product changed');
  const app = resolve(config.project, 'Binaries/Mac/BreziTwin.app');
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
  const linkedEntry = inspectStartupEntry(await readFile(resolve(app, 'Contents/MacOS/BreziTwin')));
  assert(linkedEntry.codeSection.sha256 !== clone.nativeGame.linkedEntry.codeSection.sha256, 'Build reused original Game code');
  assert.deepEqual(await inventory(resolve(config.project, 'Content'), { authoring: true }), contentBefore, 'Native compilation changed scene content');
  await validatePerformanceRuntime(config, clone); await verifyDonor(config, clone);
  const hostEvidenceHashes = {};
  for (const name of HOST_LOGS) for (const suffix of ['', '.json']) hostEvidenceHashes[name + suffix] = await hashFile(resolve(config.output, name + suffix));
  const result = { schemaVersion: 1, status: 'performance-runtime-shipping-native-build-validated', completedAt: new Date().toISOString(),
    project: config.project, sourceDeltaSha256: await hashFile(staged.deltaPath), buildReportSha256: await hashFile(buildPath),
    graphSha256: await hashFile(resolve(config.output, 'game-actions.json')), runnerSha256,
    expectedSourceHashes: staged.delta.expectedSourceHashes, expectedConfigHashes: staged.delta.expectedConfigHashes,
    contentHashes: contentBefore, hostEvidenceHashes, recipeRevision: staged.delta.recipeRevision,
    compiledGame: { configuration: 'Shipping', rawExecutableSha256: build.rawExecutableSha256,
      targetReceiptSha256: build.targetReceiptSha256, appExecutableSha256: build.appExecutableSha256, linkedEntry },
    originalDonorPreserved: true, nativeRuntimeVerified: false, performanceAccepted: false };
  await save(resolve(config.output, PERFORMANCE_RUNTIME_BUILD), result);
  await validatePerformanceRuntime(config, clone); return result;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [action, ...extra] = process.argv.slice(2), automaticDefault = extra.includes('--automatic-default');
  const files = extra.filter(value => value !== '--automatic-default');
  assert(!automaticDefault || action === 'prepare', 'Only prepare accepts --automatic-default');
  assert(action === 'prepare' || files.length === 0, 'Only prepare accepts an explicit source-file list');
  const result = action === 'prepare' ? await preparePerformanceRuntime(configuration(), files, { automaticDefault })
    : action === 'build' ? await buildPerformanceRuntime() : action === 'check' ? await validatePerformanceRuntime() : null;
  assert(result, 'Use prepare <Brezi*.cpp|h...> | build | check');
  console.log(JSON.stringify({ status: result.status ?? (result.compiledGame ? 'performance-runtime-native-authoring-validated' : 'performance-runtime-source-authoring-validated'),
    project: configuration().project, nativeRuntimeVerified: false }, null, 2));
}
