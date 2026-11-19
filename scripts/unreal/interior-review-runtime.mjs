// Stage a measured, fully compiled Shipping runtime on the matching visual project.
import assert from 'node:assert/strict';
import { copyFile, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { basename, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { configuration, hashFile, inventory } from './visual-upgrade.mjs';
import { inspectStartupEntry } from './startup-entry.mjs';

const receiptName = 'interior-runtime-source-delta.json';
const qualitySources = ['BreziRenderQuality.cpp', 'BreziRenderQualityPolicy.h', 'BreziRuntimeDiagnostics.cpp'];
const allowed = new Set(['BreziPawn.cpp', 'BreziPawnAvatar.cpp', ...qualitySources]);
const json = async path => JSON.parse(await readFile(path, 'utf8'));

async function copyAtomically(from, to) {
  const temporary = to + '.interior-staging';
  await copyFile(from, temporary);
  await rename(temporary, to);
}

async function sourceChanges(clone, build) {
  const compiled = await inventory(resolve(build.project, 'Source'), { authoring: true });
  assert.deepEqual(Object.keys(compiled).sort(), Object.keys(clone.sourceHashes.Source).sort());
  const changes = Object.keys(compiled).filter(file => compiled[file] !== clone.sourceHashes.Source[file]);
  assert(changes.length > 0 && changes.every(file => file === 'BreziTwin/' + basename(file) && allowed.has(basename(file))));
  for (const [folder, hashes] of Object.entries({ Source: compiled, Config: clone.sourceHashes.Config, Build: clone.sourceHashes.Build })) {
    for (const [name, digest] of Object.entries(hashes)) {
      assert.equal(build.sourcePins[resolve(build.project, folder, name)], digest, 'Build source mismatch in ' + name);
    }
  }
  assert.deepEqual(await json(resolve(build.project, 'BreziTwin.uproject')), clone.destinationDescriptor);
  return { compiled, changes };
}

export async function stageInteriorRuntime(config, buildPath) {
  const clone = await json(resolve(config.output, 'source-clone.json'));
  const sealed = await stat(resolve(config.output, 'visual-package.json')).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (sealed) {
    const result = await validateInteriorRuntime(config, clone);
    assert.equal(result.buildReceiptSha256, await hashFile(buildPath), 'Use a fresh project for a different packaged runtime');
    return result;
  }
  const build = await json(buildPath);
  assert.equal(config.project, clone.project);
  assert.notEqual(resolve(build.project), resolve(config.project));
  assert(build.status === 'model-game-build-validated' && build.gameConfiguration === 'Shipping' && build.allActionsExecuted);
  const { compiled, changes } = await sourceChanges(clone, build);
  for (const phase of build.phases) {
    assert.equal(phase.exitCode, 0);
    assert.equal(await hashFile(phase.log), phase.logSha256);
  }
  assert.equal(await hashFile(build.graph), build.graphSha256);
  const target = await json(build.targetReceipt);
  assert(target.Platform === 'Mac' && target.Architecture === 'arm64' && target.Configuration === 'Shipping');
  const products = { ...build.buildProductHashes, [build.targetReceipt]: build.targetReceiptSha256 };
  const binaries = resolve(build.project, 'Binaries/Mac');
  for (const [path, digest] of Object.entries(products)) {
    assert(path.startsWith(binaries + '/'), 'Unexpected native build product');
    assert.equal(await hashFile(path), digest);
  }
  assert.equal(products[build.rawExecutable], build.rawExecutableSha256);
  assert.equal(products[build.appExecutable], build.appExecutableSha256);
  for (const file of changes.filter(file => qualitySources.includes(basename(file)))) {
    const maintained = resolve(import.meta.dirname, '../../unreal/BreziTwin/Source', file);
    assert.equal(compiled[file], await hashFile(maintained), 'Compiled quality profile differs from ' + file);
  }
  const receipt = resolve(config.output, receiptName);
  const prior = await json(receipt).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (prior) await verifyRecordedBuild(config, clone, prior);
  const stagedSources = await inventory(resolve(config.project, 'Source'), { authoring: true });
  assert.deepEqual(Object.keys(stagedSources).sort(), Object.keys(compiled).sort());
  for (const [file, digest] of Object.entries(stagedSources)) {
    const known = [clone.sourceHashes.Source[file], prior?.sourceHashes[file], compiled[file]];
    assert(known.includes(digest), 'Concurrent source edit in ' + file);
  }
  for (const file of changes) await copyAtomically(resolve(build.project, 'Source', file), resolve(config.project, 'Source', file));
  for (const path of Object.keys(products)) await copyAtomically(path, resolve(config.project, 'Binaries/Mac', relative(binaries, path)));

  const policy = await readFile(resolve(build.project, 'Source/BreziTwin/BreziRenderQualityPolicy.h'), 'utf8');
  const delta = { status: 'interior-runtime-compiled', project: config.project, sourceProject: clone.sourceProject,
    onlyChangedSource: changes.map(file => 'Source/' + file), sourceHashes: compiled, recipeRevision: Number(/RecipeRevision = (\d+)/.exec(policy)[1]),
    buildReceiptPath: buildPath, buildReceiptSha256: await hashFile(buildPath), cloneReceiptSha256: await hashFile(resolve(config.output, 'source-clone.json')),
    compiledGame: { configuration: 'Shipping', rawExecutableSha256: build.rawExecutableSha256, targetReceiptSha256: build.targetReceiptSha256,
      appExecutableSha256: build.appExecutableSha256, linkedEntry: inspectStartupEntry(await readFile(build.appExecutable)) } };
  await writeFile(receipt + '.tmp', JSON.stringify(delta, null, 2) + '\n');
  await rename(receipt + '.tmp', receipt);
  return validateInteriorRuntime(config, clone);
}

async function verifyRecordedBuild(config, clone, delta) {
  assert(delta.project === config.project && delta.sourceProject === clone.sourceProject);
  assert.equal(delta.cloneReceiptSha256, await hashFile(resolve(config.output, 'source-clone.json')));
  assert.equal(delta.buildReceiptSha256, await hashFile(delta.buildReceiptPath));
  const build = await json(delta.buildReceiptPath);
  const { compiled, changes } = await sourceChanges(clone, build);
  assert.deepEqual(delta.onlyChangedSource, changes.map(file => 'Source/' + file));
  assert.deepEqual(compiled, delta.sourceHashes);
  assert.equal(build.rawExecutableSha256, delta.compiledGame.rawExecutableSha256);
  assert.equal(build.targetReceiptSha256, delta.compiledGame.targetReceiptSha256);
}

export async function validateInteriorRuntime(config, clone) {
  const deltaPath = resolve(config.output, receiptName);
  const delta = await json(deltaPath);
  await verifyRecordedBuild(config, clone, delta);
  assert.deepEqual(await inventory(resolve(config.project, 'Source'), { authoring: true }), delta.sourceHashes);
  return { delta, deltaPath, compiledGame: delta.compiledGame, buildReceiptPath: delta.buildReceiptPath, buildReceiptSha256: delta.buildReceiptSha256 };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = await stageInteriorRuntime(configuration(), resolve(process.argv[2]));
  console.log(result.delta.onlyChangedSource.join('\n'));
}
