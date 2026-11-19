// Build avatar-height controls over the latest installed scene in a fresh clone.
// Each phase is explicit. This runner never installs an app or changes selectors.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { access, cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { ROOT, hashFile, inventory, prepare as cloneInstalledProject,
  requireNativeIdle, verifyDonor } from './visual-upgrade.mjs';
import { inspectStartupEntry } from './startup-entry.mjs';
import { sealStartupEntry } from './startup-entry-package.mjs';
import { verifyPackage, verifyPackagedPayload } from './package-verify.mjs';
import { inspectCookLog } from './cook-log.mjs';

const exec = promisify(execFile);
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const inside = (parent, path) => { const name = relative(parent, path); return name && !name.startsWith('..') && !isAbsolute(name); };
const POLICY = 'BreziTwin/BreziRenderQualityPolicy.h';
const ENTRY = 'BreziTwin/BreziStartupEntry.cpp';
const AVATAR_SOURCE_FILES = Object.freeze(['BreziAvatarHeightPolicy.h', 'BreziPawnHeight.cpp',
  'BreziPawn.cpp', 'BreziPawn.h', 'BreziPawnAvatar.cpp', 'BreziPlayerController.cpp', 'BreziPlayerController.h',
  'BreziNativeAccessibility.mm', 'BreziAXInitializer.mm', 'BreziRuntimeDiagnostics.cpp']);
const launchArgs = ['-windowed', '-ResX=1920', '-ResY=1080', '-BreziOutput=retina',
  '-BreziRenderProfile=full', '-BreziView=interior', '-BreziGameplay'];

export function configuration(environment = process.env) {
  const output = resolve(ROOT, environment.DOM_AVATAR_OUTPUT ?? 'output/unreal/avatar-height-20261017-r1');
  assert(inside(resolve(ROOT, 'output/unreal'), output), 'Use a fresh isolated output/unreal directory');
  return { output, project: resolve(output, 'Project/BreziTwin'),
    engine: resolve(environment.UNREAL_ENGINE_ROOT ?? '/Users/Shared/Epic Games/UE_5.8') };
}
async function absent(file) {
  try { await access(file); throw Error('Preserve existing phase evidence before proceeding: ' + file); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
async function run(config, command, args, name) {
  const startedAt = new Date().toISOString(); let log = '';
  const outcome = await new Promise((accept, reject) => {
    const child = spawn(command, args, { cwd: ROOT, env: { ...process.env,
      DOM_APP_OUTPUT: config.output, BREZI_MODEL_OUTPUT: config.output,
      DOTNET_SYSTEM_NET_SOCKETS_INLINE_COMPLETIONS: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const stream of [child.stdout, child.stderr]) stream.on('data', bytes => { log += bytes; process.stdout.write(bytes); });
    child.once('error', reject);
    child.once('close', (code, signal) => accept({ pid: child.pid, code, signal }));
  });
  await writeFile(resolve(config.output, name), log);
  await save(resolve(config.output, name + '.json'), { command, args, startedAt, endedAt: new Date().toISOString(), ...outcome });
  assert(outcome.code === 0 && outcome.signal === null && !/\*\* BUILD FAILED \*\*|The following build commands failed:/i.test(log),
    'Native phase failed; inspect ' + resolve(config.output, name));
  return log;
}

export async function verifyPrepared(config = configuration()) {
  const clone = await read(resolve(config.output, 'source-clone.json'));
  await verifyDonor(config, clone);
  const delta = await read(resolve(config.output, 'avatar-source-delta.json'));
  assert(delta.project === config.project && delta.cloneReceiptSha256 === await hashFile(resolve(config.output, 'source-clone.json')),
    'Avatar source snapshot belongs to another clone');
  assert.deepEqual(await inventory(resolve(config.project, 'Source'), { authoring: true }), delta.expectedSourceHashes,
    'Staged runtime source differs from its declared snapshot');
  for (const [name, digest] of Object.entries(delta.authoringSources))
    assert(await hashFile(name) === digest, 'Maintained source changed after prepare; create a fresh candidate: ' + name);
  for (const name of ['Config', 'Build', 'Content'])
    assert.deepEqual(await inventory(resolve(config.project, name), { authoring: true }), clone.sourceHashes[name],
      'Installed scene/build authoring changed: ' + name);
  assert.deepEqual(await read(resolve(config.project, 'BreziTwin.uproject')), clone.destinationDescriptor, 'Project descriptor changed');
  assert(delta.expectedSourceHashes[POLICY] === clone.sourceHashes.Source[POLICY], 'Installed render recipe must be preserved');
  return { clone, delta };
}

export async function prepare(config = configuration()) {
  await requireNativeIdle();
  await absent(resolve(config.output, 'avatar-source-delta.json'));
  // This receipt-aware path reads dom-app-current.json, validates its installed
  // payload/signature, and uses macOS cp -cRp clonefile (Node FICLONE is ENOSYS
  // on this workstation). It never falls back to the superseded exterior.
  const clone = await cloneInstalledProject(config);
  const canonical = resolve(ROOT, 'unreal/BreziTwin/Source');
  const expectedSourceHashes = { ...clone.sourceHashes.Source }, authoringSources = {};
  for (const filename of AVATAR_SOURCE_FILES) {
    const name = 'BreziTwin/' + filename, digest = await hashFile(resolve(canonical, name));
    // Sync only the declared avatar files. Preserve the newer installed recipe
    // and every other donor file, regardless of unrelated canonical changes.
    const source = resolve(canonical, name), destination = resolve(config.project, 'Source', name);
    await mkdir(dirname(destination), { recursive: true }); await cp(source, destination);
    expectedSourceHashes[name] = digest; authoringSources[source] = digest;
  }
  const domEntry = resolve(ROOT, 'scripts/unreal/dom-startup-entry.cpp');
  expectedSourceHashes[ENTRY] = await hashFile(domEntry);
  authoringSources[domEntry] = expectedSourceHashes[ENTRY];
  await cp(domEntry, resolve(config.project, 'Source', ENTRY));
  const changes = Object.keys(expectedSourceHashes).filter(name => expectedSourceHashes[name] !== clone.sourceHashes.Source[name])
    .sort().map(name => ({ file: name, beforeSha256: clone.sourceHashes.Source[name] ?? null, afterSha256: expectedSourceHashes[name] }));
  assert(changes.length, 'No avatar/runtime source change was staged');
  const delta = { schemaVersion: 1, status: 'avatar-height-runtime-source-staged', preparedAt: new Date().toISOString(),
    project: config.project, sourceProject: clone.sourceProject, cloneReceiptSha256: await hashFile(resolve(config.output, 'source-clone.json')),
    expectedSourceHashes, authoringSources, changes,
    preservedInstalledRenderPolicy: { file: POLICY, sha256: clone.sourceHashes.Source[POLICY], recipeRevision: clone.nativeQualityRecipeRevision },
    startupDefaults: launchArgs, contentAndConfigPreserved: true, originalDonorPreserved: true, nativeCompilationRequired: true };
  await save(resolve(config.output, 'avatar-source-delta.json'), delta);
  await save(resolve(config.output, 'profile.json'), { gameConfiguration: 'Shipping' });
  await verifyPrepared(config); return delta;
}

async function verifyBuild(config, { products = true } = {}) {
  const prepared = await verifyPrepared(config);
  const proof = await read(resolve(config.output, 'avatar-native-build.json'));
  const reportPath = resolve(config.output, 'model-game-build.json'), report = await read(reportPath);
  assert(proof.project === config.project && proof.sourceDeltaSha256 === await hashFile(resolve(config.output, 'avatar-source-delta.json')),
    'Native build belongs to another source snapshot');
  assert(await hashFile(reportPath) === proof.buildReportSha256 && report.status === 'model-game-build-validated'
    && report.project === config.project && report.gameConfiguration === 'Shipping' && report.allActionsExecuted, 'Complete Shipping build required');
  assert(await hashFile(resolve(ROOT, 'scripts/unreal/model-refresh-build.py')) === proof.runnerSha256, 'Build runner changed');
  assert(await hashFile(resolve(config.output, 'game-actions.json')) === report.graphSha256, 'Build graph changed');
  const fixturePath = resolve(config.output, 'startup-default-fixture/receipt.json');
  const fixture = await read(fixturePath);
  assert(await hashFile(fixturePath) === proof.startupFixtureReceiptSha256
    && fixture.status === 'dom-native-startup-default-fixture-passed'
    && fixture.cases.length === 12 && fixture.cases.every(row => row.status === 'passed'), 'Native startup fixture is incomplete or changed');
  for (const phase of report.phases) {
    assert(phase.exitCode === 0 && !phase.error && Number.isInteger(phase.pid) && phase.pid > 0, 'A native build phase failed');
    assert(await hashFile(phase.log) === phase.logSha256, 'Native phase log changed');
  }
  for (const [name, digest] of Object.entries(proof.hostEvidenceHashes))
    assert(await hashFile(resolve(config.output, name)) === digest, 'Native host evidence changed: ' + name);
  if (products) for (const [file, digest] of Object.entries(report.buildProductHashes)) {
    assert(inside(resolve(config.project, 'Binaries/Mac'), file), 'Native build product escapes isolated project');
    assert(await hashFile(file) === digest, 'Native build product changed: ' + file);
  }
  return { ...prepared, proof, report };
}

export async function build(config = configuration()) {
  await requireNativeIdle(); await verifyPrepared(config);
  await absent(resolve(config.output, 'avatar-native-build.json'));
  const descriptor = resolve(config.project, 'BreziTwin.uproject');
  await run(config, resolve(config.engine, 'Engine/Build/BatchFiles/Mac/GenerateProjectFiles.sh'), ['-project=' + descriptor,
    '-game', '-platforms=Mac', '-DeployOnly', '-NoIntellisense', '-NoDotNet', '-IgnoreJunk', '-IncludeTempTargets',
    '-projectfileformat=XCode', '-automated', '-singletarget=BreziTwin'], 'avatar-project-files.log');
  await run(config, resolve(config.engine, 'Engine/Build/BatchFiles/Mac/Build.sh'), ['BreziTwin', 'Mac', 'Shipping', descriptor,
    '-WaitMutex', '-NoUBA', '-createstripflagfile', '-WriteOutdatedActions=' + resolve(config.output, 'game-actions.json')], 'avatar-graph.log');
  const runnerSha256 = await hashFile(resolve(ROOT, 'scripts/unreal/model-refresh-build.py'));
  await run(config, 'python3', ['-B', 'scripts/unreal/model-refresh-build.py', '--output', config.output, '--engine', config.engine], 'avatar-build.log');
  await run(config, process.execPath, ['tests/unreal-dom-startup-native.mjs'], 'startup-fixture.log');
  const report = await read(resolve(config.output, 'model-game-build.json'));
  assert(report.status === 'model-game-build-validated' && report.gameConfiguration === 'Shipping' && report.allActionsExecuted,
    'Native Shipping actions did not complete');
  const target = await read(resolve(config.project, 'Binaries/Mac/BreziTwin-Mac-Shipping.target'));
  assert(target.TargetName === 'BreziTwin' && target.Platform === 'Mac' && target.Configuration === 'Shipping'
    && target.TargetType === 'Game' && target.Architecture === 'arm64', 'Native Game identity differs');
  const app = resolve(config.project, 'Binaries/Mac/BreziTwin.app');
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
  const linkedEntry = inspectStartupEntry(await readFile(resolve(app, 'Contents/MacOS/BreziTwin')));
  const { clone } = await verifyPrepared(config);
  assert(linkedEntry.codeSection.sha256 !== clone.nativeGame.linkedEntry.codeSection.sha256, 'Native build reused the old Game code');
  const hostEvidenceHashes = {};
  for (const name of ['avatar-project-files.log', 'avatar-graph.log', 'avatar-build.log', 'startup-fixture.log'])
    for (const suffix of ['', '.json']) hostEvidenceHashes[name + suffix] = await hashFile(resolve(config.output, name + suffix));
  const proof = { schemaVersion: 1, status: 'avatar-height-shipping-native-build-validated', completedAt: new Date().toISOString(),
    project: config.project, sourceDeltaSha256: await hashFile(resolve(config.output, 'avatar-source-delta.json')),
    buildReportSha256: await hashFile(resolve(config.output, 'model-game-build.json')), runnerSha256, hostEvidenceHashes,
    startupFixtureReceiptSha256: await hashFile(resolve(config.output, 'startup-default-fixture/receipt.json')),
    compiledGame: { configuration: 'Shipping', rawExecutableSha256: report.rawExecutableSha256,
      targetReceiptSha256: report.targetReceiptSha256, appExecutableSha256: report.appExecutableSha256, linkedEntry },
    authoredContentPreserved: true, nativeRuntimeVerified: false };
  await save(resolve(config.output, 'avatar-native-build.json'), proof);
  await verifyBuild(config); return proof;
}

export async function packageApp(config = configuration()) {
  await requireNativeIdle(); await verifyBuild(config);
  await absent(resolve(config.output, 'package'));
  const args = ['BuildCookRun', '-project=' + resolve(config.project, 'BreziTwin.uproject'), '-noP4', '-platform=Mac',
    '-clientconfig=Shipping', '-skipbuild', '-cook', '-stage', '-pak', '-package', '-archive',
    '-archivedirectory=' + resolve(config.output, 'package'), '-unattended', '-utf8output',
    '-xcodebuildoptions=-derivedDataPath "' + resolve(config.output, 'xcode-data') + '"'
      + ' UE_UBT_BINARY_SUBPATH=BreziTwin UE_MAC_EXECUTABLE_NAME=BreziTwin PRODUCT_NAME=BreziTwin EXECUTABLE_NAME=BreziTwin'];
  const log = await run(config, resolve(config.engine, 'Engine/Build/BatchFiles/RunUAT.sh'), args, 'avatar-package.log');
  const cook = inspectCookLog(log); assert(cook.status === 'cook-log-validated', 'Cook did not pass shader/completion validation');
  await save(resolve(config.output, 'cook.json'), cook);
  await verifyPrepared(config); return cook;
}

export async function finish(config = configuration()) {
  const { clone, delta, proof } = await verifyBuild(config, { products: false });
  await absent(resolve(config.output, 'avatar-package.json'));
  await absent(resolve(config.output, 'startup-seal'));
  const archived = await read(resolve(config.output, 'avatar-package.log.json'));
  assert(archived.code === 0 && archived.signal === null
    && inspectCookLog(await readFile(resolve(config.output, 'avatar-package.log'), 'utf8')).status === 'cook-log-validated', 'Successful completed UAT archive required');
  const appPath = resolve(config.output, 'package/Mac/BreziTwin.app');
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', appPath]);
  const linked = inspectStartupEntry(await readFile(resolve(appPath, 'Contents/MacOS/BreziTwin')));
  assert.deepEqual(linked.codeSection, proof.compiledGame.linkedEntry.codeSection, 'UAT changed compiled Game code');
  const entitlements = resolve(config.output, 'branding-entitlements.plist');
  await writeFile(entitlements, (await exec('/usr/bin/codesign', ['--display', '--entitlements', '-', '--xml', appPath])).stdout);
  const pristine = resolve(config.output, 'package-history/pre-branding/BreziTwin.app');
  await absent(pristine); await mkdir(dirname(pristine), { recursive: true });
  await exec('/bin/cp', ['-cRp', appPath, pristine]);
  const nested = resolve(appPath, 'Contents/UE/BreziTwin/Binaries/Mac/BreziTwin.app');
  try {
    await access(nested); const retained = resolve(config.output, 'package-history/redundant-nested-build-product/BreziTwin.app');
    await mkdir(dirname(retained), { recursive: true }); await rename(nested, retained);
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const donorReceipt = await read(clone.packageReceiptPath);
  for (const name of ['Dom.icns', 'AppIcon.icns', 'Assets.car']) {
    const source = resolve(clone.installedAppPath, 'Contents/Resources', name);
    assert(await hashFile(source) === donorReceipt.bundle.payloadHashes['Contents/Resources/' + name], 'Installed branding changed');
    await cp(source, resolve(appPath, 'Contents/Resources', name));
  }
  const plist = resolve(appPath, 'Contents/Info.plist');
  for (const [key, value] of [['CFBundleName', 'Dom'], ['CFBundleDisplayName', 'Dom'], ['CFBundleIconFile', 'Dom.icns']])
    await exec('/usr/bin/plutil', ['-replace', key, '-string', value, plist]);
  const plistJson = JSON.parse((await exec('/usr/bin/plutil', ['-convert', 'json', '-o', '-', plist])).stdout);
  if (plistJson.CFBundleIconName !== undefined) await exec('/usr/bin/plutil', ['-remove', 'CFBundleIconName', plist]);
  await exec('/usr/bin/codesign', ['--force', '--sign', '-', '--preserve-metadata=identifier,requirements,flags,runtime', '--entitlements', entitlements, appPath]);
  const provenance = resolve(config.output, 'AvatarHeightSources.json');
  await save(provenance, { schemaVersion: 1, activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000,
    baselinePackageReceiptPath: clone.packageReceiptPath, baselinePackageReceiptSha256: clone.packageReceiptSha256,
    sourceMapSha256: clone.sourceHashes.Content['Brezi/Maps/Brezi.umap'],
    sourceDeltaSha256: await hashFile(resolve(config.output, 'avatar-source-delta.json')),
    nativeBuildReceiptSha256: await hashFile(resolve(config.output, 'avatar-native-build.json')),
    sourceChanges: delta.changes, preservedInstalledRenderPolicy: delta.preservedInstalledRenderPolicy,
    authoredContentPreserved: true, nativeRuntimeQARequired: true });
  const additionalResources = [];
  for (const resource of donorReceipt.startupEntry.additionalResources) {
    const source = resolve(clone.installedAppPath, resource.relativePath);
    assert(await hashFile(source) === resource.sha256, 'Installed source attribution changed: ' + resource.relativePath);
    additionalResources.push({ relativePath: resource.relativePath, source, sha256: resource.sha256 });
  }
  additionalResources.push({ relativePath: 'Contents/Resources/AvatarHeightSources.json', source: provenance, sha256: await hashFile(provenance) });
  const startupEntry = await sealStartupEntry({ app: appPath, source: resolve(config.project, 'Source', ENTRY),
    output: resolve(config.output, 'startup-seal'), additionalResources });
  const bundle = await verifyPackage(appPath, config.engine);
  assert.deepEqual(bundle.launch.linkedEntry.codeSection, proof.compiledGame.linkedEntry.codeSection, 'Sealing changed compiled Game code');
  await verifyPrepared(config);
  const receipt = { schemaVersion: 1, status: 'avatar-height-standalone-package-validated', createdAt: new Date().toISOString(),
    appPath, project: config.project, sourceProject: clone.sourceProject, engine: config.engine, gameConfiguration: 'Shipping',
    activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000, appName: 'Dom', recipeRevision: clone.nativeQualityRecipeRevision, launchArgs,
    baselinePackageReceiptPath: clone.packageReceiptPath, baselinePackageReceiptSha256: clone.packageReceiptSha256,
    sourceMapPath: resolve(config.project, 'Content/Brezi/Maps/Brezi.umap'), sourceMapSha256: clone.sourceHashes.Content['Brezi/Maps/Brezi.umap'],
    cloneReceiptSha256: await hashFile(resolve(config.output, 'source-clone.json')),
    sourceDeltaSha256: await hashFile(resolve(config.output, 'avatar-source-delta.json')),
    nativeBuildReceiptSha256: await hashFile(resolve(config.output, 'avatar-native-build.json')),
    archiveProcessSha256: await hashFile(resolve(config.output, 'avatar-package.log.json')),
    authoredContentPreserved: true, sceneConfigurationPreserved: true, sourceDifferences: delta.changes,
    preservedInstalledRenderPolicy: delta.preservedInstalledRenderPolicy, nativeGame: proof.compiledGame,
    startupEntry, bundle, runtimeVisualVerified: false, performanceAccepted: false, installed: false };
  const receiptPath = resolve(config.output, 'avatar-package.json'); await save(receiptPath, receipt);
  await save(resolve(config.output, 'candidate-current.json'), { schemaVersion: 1, status: 'avatar-height-candidate-pending-native-validation',
    appPath, packageReceiptPath: receiptPath, packageReceiptSha256: await hashFile(receiptPath),
    sourceMapSha256: receipt.sourceMapSha256, activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000 });
  return receipt;
}

export async function checkPackage(config = configuration()) {
  await verifyBuild(config, { products: false });
  const receiptPath = resolve(config.output, 'avatar-package.json'), receipt = await read(receiptPath);
  const candidate = await read(resolve(config.output, 'candidate-current.json'));
  assert(receipt.status === 'avatar-height-standalone-package-validated' && receipt.project === config.project
    && candidate.packageReceiptSha256 === await hashFile(receiptPath) && candidate.appPath === receipt.appPath, 'Candidate receipt binding differs');
  assert(await hashFile(receipt.sourceMapPath) === receipt.sourceMapSha256, 'Candidate map changed');
  await verifyPackagedPayload(receipt.appPath, receipt.bundle);
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', receipt.appPath]);
  return receipt;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [action, ...extra] = process.argv.slice(2); assert(!extra.length, 'Use prepare | build | package | finish | check');
  const config = configuration();
  const result = action === 'prepare' ? await prepare(config) : action === 'build' ? await build(config)
    : action === 'package' ? await packageApp(config) : action === 'finish' ? await finish(config)
      : action === 'check' ? await checkPackage(config) : null;
  assert(result, 'Use prepare | build | package | finish | check');
  console.log(JSON.stringify({ status: result.status, output: config.output, project: config.project,
    appPath: result.appPath ?? null, installed: false }, null, 2));
}
