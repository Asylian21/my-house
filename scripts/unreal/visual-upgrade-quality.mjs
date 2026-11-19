// Isolated Full recipe revision 6. Original donor and canonical sources are read-only.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { configuration, hashFile, inventory, requireNativeIdle, ROOT, verifyDonor } from './visual-upgrade.mjs';
import { inspectStartupEntry } from './startup-entry.mjs';

const exec = promisify(execFile);
const sha = value => createHash('sha256').update(value).digest('hex');
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
export const QUALITY_POLICY_FILE = 'BreziTwin/BreziRenderQualityPolicy.h';
export const QUALITY_CHANGED_CVARS = Object.freeze({ 'r.ScreenPercentage': 83, 'r.ScreenPercentage.MaxResolution': 1080,
  'r.Lumen.Reflections.DownsampleFactor': 1, 'r.Brezi.Lumen.ReflectionQuality': 1 });
const beforeRecipe = 'Settings{67, 100, 900, 0, 2, 3, 2, 3, 2, 2, 2, 1, .75f, 1, 1, 15000, 15000, 1, 1, true, true, true, false}';
const afterRecipe = 'Settings{83, 100, 1080, 0, 2, 3, 2, 3, 2, 2, 1, 1, 1, 1, 1, 15000, 15000, 1, 1, true, true, true, false}';
export function patchQualityPolicy(original) {
  const revision = 'inline constexpr int RecipeRevision = 5;';
  const recipe = ': Value == Profile::RealtimeFull ? ' + beforeRecipe;
  assert(original.split(revision).length === 2 && original.split(recipe).length === 2, 'Exact revision 5 Full donor policy required');
  const patched = original.replace(revision, 'inline constexpr int RecipeRevision = 6;')
    .replace(recipe, ': Value == Profile::RealtimeFull ? ' + afterRecipe);
  assert(patched !== original, 'Quality recipe patch is empty');
  return patched;
}
export async function verifyQualityCpu(config = configuration()) {
  const fixtureSource = resolve(ROOT, 'tests/unreal-render-quality-policy.cpp');
  const originalTest = await readFile(fixtureSource, 'utf8');
  const replacements = [
    ['#include "../unreal/BreziTwin/Source/BreziTwin/BreziRenderQualityPolicy.h"', '#include ' + JSON.stringify(resolve(config.project, 'Source', QUALITY_POLICY_FILE))],
    ['static_assert(RecipeRevision == 5);', 'static_assert(RecipeRevision == 6);'],
    ['(P == Profile::RealtimeFull ? Profile::Balanced : P)', '(P == Profile::RealtimeFull ? Profile::Unknown : P)'],
    ['Pair.ReflectionDownsample == (Cinematic ? 1 : 2)', 'Pair.ReflectionDownsample == ((Cinematic || P == Profile::RealtimeFull) ? 1 : 2)'],
    ['Full.ScreenPercentage == 67 && Full.RenderLines == 900', 'Full.ScreenPercentage == 83 && Full.RenderLines == 1080'],
    ['Full.ReflectionQuality == .75f', 'Full.ReflectionQuality == 1'],
    ['Full.ReflectionDownsample == 2', 'Full.ReflectionDownsample == 1'],
  ];
  let fixture = originalTest;
  for (const [before, after] of replacements) {
    assert(fixture.split(before).length === 2, 'Quality CPU fixture changed; inspect its exact expectation: ' + before);
    fixture = fixture.replace(before, after);
  }
  const directory = resolve(config.output, 'quality-policy-cpu'); await mkdir(directory, { recursive: true });
  const source = resolve(directory, 'revision-6-policy.cpp'); await writeFile(source, fixture);
  const cases = [];
  for (const optimized of [false, true]) {
    const binary = resolve(directory, optimized ? 'policy-optimized' : 'policy-debug');
    await exec('/usr/bin/xcrun', ['clang++', '-std=c++17', '-Wall', '-Wextra', '-Werror', ...(optimized ? ['-O2', '-DNDEBUG'] : []), source, '-o', binary]);
    const result = await exec(binary, []); assert(result.stdout.trim() === '176 render quality policy checks passed', 'Quality CPU policy checks are incomplete');
    cases.push({ optimized, binarySha256: await hashFile(binary), result: result.stdout.trim() });
  }
  const result = { status: 'visual-quality-revision-6-cpu-policy-validated', completedAt: new Date().toISOString(),
    sourceFixtureSha256: sha(originalTest), patchedFixtureSha256: sha(fixture), policySha256: await hashFile(resolve(config.project, 'Source', QUALITY_POLICY_FILE)),
    method: 'Maintained 176-assertion policy fixture with only the exact revision-6 recipe and legacy classification expectations adapted in this output.',
    cases, nativeRendererExecuted: false };
  await save(resolve(config.output, 'visual-quality-cpu.json'), result); return result;
}
export async function validateQualityAuthoring(config = configuration(), clone = null) {
  clone ??= await read(resolve(config.output, 'source-clone.json'));
  const deltaPath = resolve(config.output, 'visual-quality-source-delta.json'), delta = await read(deltaPath);
  assert(delta.status === 'visual-quality-scoped-source-delta-validated' && delta.project === config.project
    && delta.cloneReceiptSha256 === await hashFile(resolve(config.output, 'source-clone.json')), 'Quality source-delta clone binding differs');
  assert(delta.onlyChangedSource === QUALITY_POLICY_FILE && delta.recipeRevision === 6 && delta.originalRecipeRevision === 5, 'Unreviewed runtime source delta');
  const before = await readFile(resolve(clone.sourceProject, 'Source', QUALITY_POLICY_FILE), 'utf8');
  const after = patchQualityPolicy(before);
  assert(sha(before) === clone.sourceHashes.Source[QUALITY_POLICY_FILE] && delta.beforeSha256 === sha(before)
    && delta.afterSha256 === sha(after), 'Quality patch changed its declared original/expected bytes');
  assert(await hashFile(resolve(config.project, 'Source', QUALITY_POLICY_FILE)) === delta.afterSha256, 'Quality policy does not match the exact permitted patch');
  const expectedSourceHashes = { ...clone.sourceHashes.Source, [QUALITY_POLICY_FILE]: delta.afterSha256 };
  assert.deepEqual(await inventory(resolve(config.project, 'Source'), { authoring: true }), expectedSourceHashes, 'A runtime source outside the declared quality header changed');
  let compiledGame = null;
  try { await access(resolve(config.output, 'visual-quality-native-build.json')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return { deltaPath, delta, expectedSourceHashes, compiledGame }; }
  const native = await read(resolve(config.output, 'visual-quality-native-build.json'));
  assert(native.status === 'visual-quality-shipping-native-build-validated' && native.project === config.project
    && native.sourceDeltaSha256 === await hashFile(deltaPath), 'Compiled quality Game belongs to another source revision');
  const buildPath = resolve(config.output, 'model-game-build.json'), build = await read(buildPath);
  assert(await hashFile(buildPath) === native.buildReportSha256 && build.status === 'model-game-build-validated'
    && build.gameConfiguration === 'Shipping' && build.allActionsExecuted && build.project === config.project, 'Quality Shipping build proof changed');
  assert(build.targetReceiptSha256 === native.compiledGame.targetReceiptSha256
    && build.rawExecutableSha256 === native.compiledGame.rawExecutableSha256
    && build.appExecutableSha256 === native.compiledGame.appExecutableSha256, 'Compiled target/executable hash chain differs');
  assert(await hashFile(resolve(config.output, 'game-actions.json')) === native.graphSha256
    && build.graphSha256 === native.graphSha256, 'Native build graph changed');
  assert(await hashFile(resolve(ROOT, 'scripts/unreal/model-refresh-build.py')) === native.runnerSha256, 'Native build runner changed after compilation');
  const cpuPath = resolve(config.output, 'visual-quality-cpu.json'), cpu = await read(cpuPath);
  assert(await hashFile(cpuPath) === native.cpuPolicyReceiptSha256 && cpu.status === 'visual-quality-revision-6-cpu-policy-validated'
    && cpu.policySha256 === delta.afterSha256 && cpu.cases.length === 2
    && cpu.cases.every(row => row.result === '176 render quality policy checks passed'), 'Quality CPU policy proof changed or is incomplete');
  for (const phase of build.phases) {
    assert(phase.exitCode === 0 && !phase.error && Number.isInteger(phase.pid) && phase.pid > 0, 'A native Shipping phase failed');
    assert(await hashFile(phase.log) === phase.logSha256, 'Native compile/link/finalization log changed');
  }
  for (const [name, digest] of Object.entries(native.hostEvidenceHashes))
    assert(await hashFile(resolve(config.output, name)) === digest, 'Native quality host evidence changed: ' + name);
  assert.deepEqual(native.expectedSourceHashes, expectedSourceHashes, 'Compiled source inventory differs');
  compiledGame = native.compiledGame;
  return { deltaPath, delta, expectedSourceHashes, compiledGame, buildReceiptPath: resolve(config.output, 'visual-quality-native-build.json'),
    buildReceiptSha256: await hashFile(resolve(config.output, 'visual-quality-native-build.json')) };
}
export async function prepareQuality(config = configuration()) {
  await requireNativeIdle();
  for (const name of ['visual-quality-source-delta.json', 'visual-quality-native-build.json', 'visual-package.json']) {
    try { await access(resolve(config.output, name)); throw Error('Fresh quality phase required: ' + name); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const clone = await read(resolve(config.output, 'source-clone.json')); await verifyDonor(config, clone);
  assert.deepEqual(await inventory(resolve(config.project, 'Source'), { authoring: true }), clone.sourceHashes.Source, 'Isolated runtime source already changed');
  const policy = resolve(config.project, 'Source', QUALITY_POLICY_FILE), original = await readFile(policy, 'utf8'), patched = patchQualityPolicy(original);
  await writeFile(policy, patched);
  const delta = { schemaVersion: 1, status: 'visual-quality-scoped-source-delta-validated', preparedAt: new Date().toISOString(),
    project: config.project, sourceProject: clone.sourceProject, cloneReceiptSha256: await hashFile(resolve(config.output, 'source-clone.json')),
    onlyChangedSource: QUALITY_POLICY_FILE, beforeSha256: sha(original), afterSha256: sha(patched), originalRecipeRevision: 5, recipeRevision: 6,
    changes: { ScreenPercentage: [67, 83], RenderLines: [900, 1080], ReflectionDownsample: [2, 1], ReflectionQuality: [.75, 1] },
    fullBefore: beforeRecipe, fullAfter: afterRecipe, originalDonorPreserved: true,
    otherProfileRecipesAndRuntimeSourcesPreserved: true, completeSceneBudgetsPreserved: true,
    nativeCompilationRequired: true, nativeRuntimeVerified: false,
    scope: 'Only Full sampling and reflection budgets plus recipe revision changed. Complete scene, GI 2, glass, foliage, local shadows and every other setting remain exact.' };
  await save(resolve(config.output, 'visual-quality-source-delta.json'), delta);
  await validateQualityAuthoring(config, clone); await verifyDonor(config, clone);
  return delta;
}
async function run(config, command, args, name) {
  const startedAt = new Date().toISOString(); let log = '';
  const outcome = await new Promise((accept, reject) => {
    const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, BREZI_MODEL_OUTPUT: config.output }, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const stream of [child.stdout, child.stderr]) stream.on('data', value => { log += value; process.stdout.write(value); });
    child.once('error', reject); child.once('close', (code, signal) => accept({ pid: child.pid, code, signal }));
  });
  await writeFile(resolve(config.output, name), log);
  await save(resolve(config.output, name + '.json'), { command, args, startedAt, endedAt: new Date().toISOString(), ...outcome });
  assert(outcome.code === 0 && outcome.signal === null && !/\*\* BUILD FAILED \*\*|The following build commands failed:/i.test(log), 'Native quality phase failed: ' + name);
}
export async function buildQuality(config = configuration()) {
  await requireNativeIdle();
  const clone = await read(resolve(config.output, 'source-clone.json'));
  const quality = await validateQualityAuthoring(config, clone); await verifyDonor(config, clone);
  assert(!quality.compiledGame, 'This quality revision was already compiled');
  const contentBefore = await inventory(resolve(config.project, 'Content'), { authoring: true });
  for (const name of ['Config', 'Build']) assert.deepEqual(await inventory(resolve(config.project, name), { authoring: true }), clone.sourceHashes[name], 'Build input changed: ' + name);
  assert.deepEqual(await read(resolve(config.project, 'BreziTwin.uproject')), clone.destinationDescriptor, 'Editor plugin descriptor delta changed');
  const runnerSha256 = await hashFile(resolve(ROOT, 'scripts/unreal/model-refresh-build.py'));
  await verifyQualityCpu(config);
  await save(resolve(config.output, 'profile.json'), { gameConfiguration: 'Shipping' });
  const descriptor = resolve(config.project, 'BreziTwin.uproject');
  await run(config, resolve(config.engine, 'Engine/Build/BatchFiles/Mac/GenerateProjectFiles.sh'), ['-project=' + descriptor,
    '-game', '-platforms=Mac', '-DeployOnly', '-NoIntellisense', '-NoDotNet', '-IgnoreJunk', '-IncludeTempTargets',
    '-projectfileformat=XCode', '-automated', '-singletarget=BreziTwin'], 'visual-quality-project-files.log');
  await run(config, resolve(config.engine, 'Engine/Build/BatchFiles/Mac/Build.sh'), ['BreziTwin', 'Mac', 'Shipping', descriptor,
    '-WaitMutex', '-NoUBA', '-createstripflagfile', '-WriteOutdatedActions=' + resolve(config.output, 'game-actions.json')], 'visual-quality-graph.log');
  await run(config, 'python3', ['-B', 'scripts/unreal/model-refresh-build.py', '--output', config.output, '--engine', config.engine], 'visual-quality-build.log');
  const buildPath = resolve(config.output, 'model-game-build.json'), build = await read(buildPath);
  assert(build.status === 'model-game-build-validated' && build.gameConfiguration === 'Shipping' && build.allActionsExecuted, 'Complete Shipping Game compilation required');
  const target = await read(resolve(config.project, 'Binaries/Mac/BreziTwin-Mac-Shipping.target'));
  assert(target.TargetName === 'BreziTwin' && target.Configuration === 'Shipping' && target.Platform === 'Mac'
    && target.Architecture === 'arm64' && target.TargetType === 'Game', 'Compiled target identity differs');
  for (const [file, digest] of Object.entries(build.buildProductHashes)) {
    const name = relative(resolve(config.project, 'Binaries/Mac'), file);
    assert(name && !name.startsWith('..') && !isAbsolute(name), 'Compiled build product escapes the isolated native target');
    assert(await hashFile(file) === digest, 'Compiled Game build product changed before proof');
  }
  const app = resolve(config.project, 'Binaries/Mac/BreziTwin.app');
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
  const linkedEntry = inspectStartupEntry(await readFile(resolve(app, 'Contents/MacOS/BreziTwin')));
  assert(linkedEntry.codeSection.sha256 !== clone.nativeGame.linkedEntry.codeSection.sha256, 'Quality build did not change the linked Game code');
  assert.deepEqual(await inventory(resolve(config.project, 'Content'), { authoring: true }), contentBefore, 'Native quality compilation changed visual content');
  await validateQualityAuthoring(config, clone); await verifyDonor(config, clone);
  const hostEvidenceHashes = {};
  for (const name of ['visual-quality-project-files.log', 'visual-quality-graph.log', 'visual-quality-build.log']) {
    hostEvidenceHashes[name] = await hashFile(resolve(config.output, name));
    hostEvidenceHashes[name + '.json'] = await hashFile(resolve(config.output, name + '.json'));
  }
  const result = { schemaVersion: 1, status: 'visual-quality-shipping-native-build-validated', completedAt: new Date().toISOString(),
    project: config.project, sourceDeltaSha256: await hashFile(quality.deltaPath), recipeRevision: 6,
    buildReportSha256: await hashFile(buildPath), graphSha256: await hashFile(resolve(config.output, 'game-actions.json')), runnerSha256,
    cpuPolicyReceiptSha256: await hashFile(resolve(config.output, 'visual-quality-cpu.json')),
    expectedSourceHashes: quality.expectedSourceHashes, contentHashes: contentBefore, hostEvidenceHashes,
    compiledGame: { configuration: 'Shipping', rawExecutableSha256: build.rawExecutableSha256,
      targetReceiptSha256: build.targetReceiptSha256, appExecutableSha256: build.appExecutableSha256, linkedEntry },
    originalNativeGame: clone.nativeGame, originalDonorPreserved: true, nativeRuntimeVerified: false,
    scope: 'Every exported Shipping Game action executed and Xcode finalized; original custom startup entry retained. Exact scoped policy source and target/raw/app executable hashes pin compilation. Signing may later change signature bytes while the compiled code section remains pinned.' };
  await save(resolve(config.output, 'visual-quality-native-build.json'), result);
  await validateQualityAuthoring(config, clone); return result;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [action, ...extra] = process.argv.slice(2); assert(!extra.length, 'Use prepare | build | check');
  const result = action === 'prepare' ? await prepareQuality() : action === 'build' ? await buildQuality()
    : action === 'check' ? await validateQualityAuthoring() : null;
  assert(result, 'Use prepare | build | check');
  console.log(JSON.stringify({ status: result.status ?? (result.compiledGame ? 'visual-quality-native-authoring-validated' : 'visual-quality-source-authoring-validated'),
    project: configuration().project, recipeRevision: 6, nativeRuntimeVerified: false }, null, 2));
}
