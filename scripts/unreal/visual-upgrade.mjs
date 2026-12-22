// Fresh visual authoring and Shipping packaging, separate from historical acceptance.
// Reuse the installed native Game unless an explicitly pinned quality build exists.
import assert from 'node:assert/strict';
import { access, cp, lstat, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { atticDonor, drainageDonor, extractDonor, gardenDonor, nookDonor, salonDonor, windowDonor } from './dom-home-qa.mjs';
import { hashFile, verifyPackage, verifyPackagedPayload } from './package-verify.mjs';
import { sealStartupEntry } from './startup-entry-package.mjs';
import { inspectStartupEntry } from './startup-entry.mjs';
import { inspectCookLog } from './cook-log.mjs';

export const ROOT = resolve(import.meta.dirname, '../..');
const exec = promisify(execFile);
export { hashFile };
const sha = value => createHash('sha256').update(value).digest('hex');
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const save = async (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const same = (actual, expected, reason) => assert.deepEqual(actual, expected, reason);
const within = (parent, file) => { const name = relative(parent, file); return name && !name.startsWith('..') && !isAbsolute(name); };
const GEOMETRY_FILES = ['scene.json', 'walking.json', 'hidden-collision.json'];
const weatherImporter = script => script === resolve(import.meta.dirname, 'dom-weather-import.py');
const boilerImporter = script => script === resolve(import.meta.dirname, 'dom-boiler-import.py');
const coreImporter = script => script === resolve(import.meta.dirname, 'dom-core-import.py');
const dhwImporter = script => script === resolve(import.meta.dirname, 'dom-dhw-import.py');
const doorImporter = script => script === resolve(import.meta.dirname, 'dom-door-import.py');
const centeredImporter = script => script === resolve(import.meta.dirname, 'dom-centered-import.py');
const kitchenImporter = script => script === resolve(import.meta.dirname, 'dom-kitchen-import.py');
const officeImporter = script => script === resolve(import.meta.dirname, 'dom-office-import.py');
const readingImporter = script => script === resolve(import.meta.dirname, 'dom-reading-import.py');
const accessImporter = script => script === resolve(import.meta.dirname, 'dom-access-import.py');
const drainageImporter = script => script === resolve(import.meta.dirname, 'dom-drainage-import.py');
const nookImporter = script => script === resolve(import.meta.dirname, 'dom-nook-import.py');
const joineryImporter = script => script === resolve(import.meta.dirname, 'dom-joinery-import.py');
const extractImporter = script => script === resolve(import.meta.dirname, 'dom-extract-import.py');
const gardenImporter = script => script === resolve(import.meta.dirname, 'dom-garden-import.py');
const salonImporter = script => script === resolve(import.meta.dirname, 'dom-salon-import.py');
const atticImporter = script => script === resolve(import.meta.dirname, 'dom-attic-import.py');
const gableImporter = script => script === resolve(import.meta.dirname, 'dom-gable-import.py');
const windowImport = (script, clone) => gableImporter(script) && clone.packageReceiptSha256 === windowDonor;
const masonryImporter = script => script === resolve(import.meta.dirname, 'dom-masonry-import.py');
const chimneyImporter = script => script === resolve(import.meta.dirname, 'dom-chimney-import.py');
const kylieImporter = script => script === resolve(import.meta.dirname, 'dom-kylie-import.py');
const turnImporter = script => script === resolve(import.meta.dirname, 'dom-turn-import.py');
const entranceImporter = script => script === resolve(import.meta.dirname, 'dom-entrance-import.py');
const roomsImporter = script => script === resolve(import.meta.dirname, 'dom-rooms-import.py');
const pultImporter = script => script === resolve(import.meta.dirname, 'dom-pult-import.py');
const drevnikImporter = script => script === resolve(import.meta.dirname, 'dom-drevnik-import.py');
const woodcourtImporter = script => script === resolve(import.meta.dirname, 'dom-woodcourt-import.py');
const dom2Importer = script => gardenImporter(script) || joineryImporter(script) || gableImporter(script) || masonryImporter(script) || chimneyImporter(script) || kylieImporter(script) || turnImporter(script) || entranceImporter(script) || roomsImporter(script) || weatherImporter(script) || boilerImporter(script) || coreImporter(script) || dhwImporter(script) || doorImporter(script)
  || readingImporter(script) || accessImporter(script) || script === resolve(import.meta.dirname, 'dom2-import.py');
const workshopImporter = script => salonImporter(script) || atticImporter(script) || extractImporter(script) || nookImporter(script) || drainageImporter(script) || dom2Importer(script) || centeredImporter(script) || kitchenImporter(script) || officeImporter(script) || woodcourtImporter(script) || drevnikImporter(script)
  || pultImporter(script) || script === resolve(import.meta.dirname, 'interior-textiles-workshop-import.py');
const isolatedInteriorImporter = script => workshopImporter(script) || script === resolve(import.meta.dirname, 'interior-review-import.py');
export async function requireNativeIdle({ isolatedEditorProject } = {}) {
  const { stdout } = await exec('/bin/ps', ['-axo', 'pid=,comm='], { maxBuffer: 4 * 1024 * 1024 });
  const active = stdout.split('\n').flatMap(line => {
    const match = /^\s*(\d+)\s+(.+)$/.exec(line);
    return match && /^(BreziTwin|BreziStartupLauncher|UnrealEditor(?:-Cmd)?|ShaderCompileWorker)$/.test(basename(match[2].trim()))
      ? [{ pid: Number(match[1]), command: match[2].trim() }] : [];
  });
  if (isolatedEditorProject) {
    // A null-RHI import only writes its isolated project. Retail captures use
    // their own cooked bundle, and another commandlet can use another clone.
    for (const row of active.filter(row => basename(row.command).startsWith('UnrealEditor'))) {
      const result = await exec('/bin/ps', ['-p', String(row.pid), '-o', 'args=']).catch(error => {
        if (error.code === 1) return { stdout: '' };
        throw error;
      });
      assert(!result.stdout.includes(isolatedEditorProject), 'Another editor owns this project: ' + row.pid);
    }
    return;
  }
  assert(active.length === 0, 'Another native renderer/compiler is active: ' + JSON.stringify(active));
}
export function configuration(environment = process.env) {
  const output = resolve(ROOT, environment.DOM_VISUAL_OUTPUT ?? environment.BREZI_VISUAL_OUTPUT ?? 'output/unreal/visual-upgrade-20261008-r1');
  assert(within(resolve(ROOT, 'output/unreal'), output), 'Visual output must be a fresh workspace Unreal directory');
  return { output, project: resolve(output, 'Project/BreziTwin'), engine: resolve(environment.UNREAL_ENGINE_ROOT ?? '/Users/Shared/Epic Games/UE_5.8') };
}
// Finder rewrites directory metadata on navigation. Old authoring receipts
// include it; normalize both inventories without altering signed payloads.
export function authoredFiles(entries) {
  return Object.fromEntries(Object.entries(entries).filter(([name]) => basename(name) !== '.DS_Store'));
}
export async function inventory(directory, { authoring = false } = {}) {
  const rows = [];
  async function visit(path) {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const file = resolve(path, entry.name);
      assert(!entry.isSymbolicLink(), 'Symlink is not a measured source: ' + file);
      if (entry.isDirectory()) await visit(file);
      else if (entry.isFile()) {
        if (authoring && (entry.name === '.DS_Store' || file.includes('/FileOpenOrder/') || file.endsWith('.PackageVersionCounter'))) continue;
        rows.push([relative(directory, file), await hashFile(file)]);
      } else throw Error('Nonregular source: ' + file);
    }
  }
  assert((await lstat(directory)).isDirectory(), 'Expected directory: ' + directory);
  await visit(directory);
  return Object.fromEntries(rows.sort(([a], [b]) => a.localeCompare(b)));
}
function descriptorWithEditorPlugin(original) {
  const result = JSON.parse(JSON.stringify(original));
  const existing = result.Plugins.find(plugin => plugin.Name === 'GeometryScripting');
  const plugin = { Name: 'GeometryScripting', Enabled: true, TargetAllowList: ['Editor'] };
  if (existing) same(existing, plugin, 'Existing GeometryScripting plugin requires explicit inspection');
  else result.Plugins.push(plugin);
  return result;
}
export async function verifyDonor(config, clone) {
  assert(clone.status === 'latest-installed-project-cloned-validated' && clone.project === config.project, 'Wrong visual clone receipt');
  assert(await hashFile(clone.currentPath) === clone.currentSha256, 'Installed selector changed since clone');
  assert(await hashFile(clone.packageReceiptPath) === clone.packageReceiptSha256, 'Donor package receipt changed');
  assert(await hashFile(resolve(clone.sourceProject, 'BreziTwin.uproject')) === clone.descriptorSha256, 'Donor descriptor changed');
  for (const name of ['Source', 'Config', 'Build', 'Content'])
    same(await inventory(resolve(clone.sourceProject, name), { authoring: true }), authoredFiles(clone.sourceHashes[name]), 'Read-only donor changed: ' + name);
  if (clone.geometry) {
    for (const name of GEOMETRY_FILES) {
      assert(await hashFile(resolve(clone.geometry.sourceDirectory, name)) === clone.geometry.inputHashes[name], 'Source walk geometry changed: ' + name);
      assert(await hashFile(resolve(clone.geometry.directory, name)) === clone.geometry.inputHashes[name], 'Staged walk geometry changed: ' + name);
    }
  }
}
export async function stageGeometry(config = configuration(), preparedClone = null) {
  const clonePath = resolve(config.output, 'source-clone.json');
  const clone = preparedClone ?? await read(clonePath);
  const walking = await read(resolve(config.project, 'Content/Data/walking.json'));
  const expected = { 'scene.json': walking.provenance.sceneSha256,
    'walking.json': await hashFile(resolve(config.project, 'Content/Data/walking.json')),
    'hidden-collision.json': await hashFile(resolve(config.project, 'Content/Data/hidden-collision.json')) };
  const packageReceipts = [clone.packageReceiptPath], seenReceipts = new Set(), candidates = [];
  while (packageReceipts.length) {
    const receiptPath = resolve(packageReceipts.shift());
    if (seenReceipts.has(receiptPath)) continue;
    assert(within(resolve(ROOT, 'output/unreal'), receiptPath), 'Geometry provenance receipt escapes workspace output');
    seenReceipts.add(receiptPath); const receipt = await read(receiptPath);
    for (const project of [receipt.project, receipt.sourceProject, receipt.selection?.launchProject ? dirname(receipt.selection.launchProject) : null])
      if (project) candidates.push(resolve(project, '../../final-geometry'), resolve(project, '../../geometry'));
    if (receipt.baselinePackageReceiptPath) packageReceipts.push(receipt.baselinePackageReceiptPath);
  }
  let sourceDirectory;
  for (const candidate of [...new Set(candidates)]) {
    assert(within(resolve(ROOT, 'output/unreal'), candidate), 'Geometry directory escapes measured workspace ancestry');
    try { await access(resolve(candidate, 'scene.json')); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    for (const name of GEOMETRY_FILES)
      assert(await hashFile(resolve(candidate, name)) === expected[name], 'Ancestral geometry differs from the staged architectural contract: ' + name);
    sourceDirectory = candidate; break;
  }
  assert(sourceDirectory, 'No receipt-derived geometry ancestry matches all three staged walking inputs');
  const directory = resolve(config.output, 'geometry'); await mkdir(directory, { recursive: true });
  for (const name of GEOMETRY_FILES) {
    try { await access(resolve(directory, name)); assert(await hashFile(resolve(directory, name)) === expected[name], 'Existing geometry may not be overwritten: ' + name); }
    catch (error) { if (error.code !== 'ENOENT') throw error; await cp(resolve(sourceDirectory, name), resolve(directory, name)); }
  }
  clone.geometry = { status: 'receipt-ancestry-source-geometry-staged-validated', directory, sourceDirectory, inputHashes: expected,
    provenance: 'All three hashes match staged walking/hidden collision data and its source-scene provenance. Geometry is copied outside Unreal Content.' };
  if (!preparedClone) { await save(clonePath, clone); await verifyDonor(config, clone); }
  return clone.geometry;
}
export async function verifyRuntimeAuthoring(config, clone, {editorImport = false} = {}) {
  let quality = null;
  const performanceRevision = await access(resolve(config.output, 'performance-runtime-source-delta.json')).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
  const displayRevision = await access(resolve(config.output, 'display-runtime-source-delta.json')).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
  const interiorRevision = await access(resolve(config.output, 'interior-runtime-source-delta.json')).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
  const homeRevision = await access(resolve(config.output, 'dom2-runtime.json')).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
  if (homeRevision) {
    assert(!interiorRevision && !performanceRevision && !displayRevision, 'Conflicting runtime revisions');
    const { validateRuntime } = await import('./dom2-runtime.mjs');
    quality = await validateRuntime(config, clone);
  } else if (interiorRevision) {
    const { validateInteriorRuntime } = await import('./interior-review-runtime.mjs');
    quality = await validateInteriorRuntime(config, clone);
  } else if (performanceRevision) {
    const { validatePerformanceRuntime } = await import('./performance-runtime-repair.mjs');
    quality = await validatePerformanceRuntime(config, clone);
  } else if (displayRevision) {
    const { validateDisplayRuntime } = await import('./display-runtime-repair.mjs');
    quality = await validateDisplayRuntime(config, clone);
  } else if (await access(resolve(config.output, 'visual-quality-source-delta.json')).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; })) {
    const { validateQualityAuthoring } = await import('./visual-upgrade-quality.mjs');
    quality = await validateQualityAuthoring(config, clone);
  }
  if (!quality) same(await inventory(resolve(config.project, 'Source'), { authoring: true }), clone.sourceHashes.Source, 'Runtime authoring changed outside a declared quality phase');
  for (const name of ['Config', 'Build'])
    same(await inventory(resolve(config.project, name), { authoring: true }), name === 'Config' && quality?.expectedConfigHashes
      ? quality.expectedConfigHashes : clone.sourceHashes[name], 'Runtime/build authoring changed: ' + name);
  same(await read(resolve(config.project, 'BreziTwin.uproject')), clone.destinationDescriptor, 'Only the declared editor GeometryScripting plugin is allowed');
  // UBT temporarily removes the Game executable while building Shipping. The
  // commandlet loads the independently compiled editor module. Validate that
  // here and require the complete Game again at validation and packaging.
  if (editorImport && homeRevision) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    await verifyEditor(config);
    return {quality};
  }
  const nativeGame = quality?.compiledGame ?? clone.nativeGame;
  const target = await read(resolve(config.project, 'Binaries/Mac/BreziTwin-Mac-Shipping.target'));
  assert(target.TargetName === 'BreziTwin' && target.Configuration === 'Shipping' && target.Platform === 'Mac', 'Exact Shipping Game target required');
  assert(await hashFile(resolve(config.project, 'Binaries/Mac/BreziTwin-Mac-Shipping.target')) === nativeGame.targetReceiptSha256, 'Pinned Shipping target receipt changed');
  assert(await hashFile(resolve(config.project, 'Binaries/Mac/BreziTwin')) === nativeGame.rawExecutableSha256, 'Pinned raw Shipping Game changed');
  const native = inspectStartupEntry(await readFile(resolve(config.project, 'Binaries/Mac/BreziTwin.app/Contents/MacOS/BreziTwin')));
  same(native.codeSection, nativeGame.linkedEntry.codeSection, 'Pinned Shipping native code changed');
  return { nativeGame, quality, unchangedRuntimeSources: !quality, nativeGameReusedWithoutCompilation: !quality?.compiledGame };
}
async function verifyReusedRuntime(config, clone, runtime, script) {
  if (centeredImporter(script))
    assert.equal(clone.packageReceiptSha256, '24fe8e90d4161a7169a91ea380c8b08efd5034f3fadc5210466b9394606c14c4', 'Expected the R10 facade donor');
  else if (kitchenImporter(script))
    assert.equal(clone.packageReceiptSha256, 'a60f630416b9f75834cd3e3842adc01be2562be3b463bbaef028f63856747488', 'Expected the R11 centered donor');
  else if (officeImporter(script))
    assert.equal(clone.packageReceiptSha256, '4a4515b34ea657d71349c905e3c87ba969bfa20341e32e778ef211c5a862aa39', 'Expected the R12 kitchen donor');
  else if (pultImporter(script))
    assert.equal(clone.packageReceiptSha256, 'cea8117b29d0e993af266808b7f954b15641dc21b6236bd28934334d9a2817bc', 'Expected the R17 wood store donor');
  else if (drevnikImporter(script))
    assert.equal(clone.packageReceiptSha256, '013470b0429187523b5198aa73e92cbcf27e9acf594ffbe77e87b60f941f6925', 'Expected the R16 woodcourt donor');
  else if (woodcourtImporter(script))
    assert.equal(clone.packageReceiptSha256, '66c303476cf1308a9a16ca877416edaf827ba9fd20d34686996f50d9331f3adf', 'Expected the R15 side entrance donor');
  else if (salonImporter(script))
    assert.equal(clone.packageReceiptSha256, salonDonor, 'Expected the R33 garden donor');
  else if (atticImporter(script))
    assert.equal(clone.packageReceiptSha256, atticDonor, 'Expected the R31 ventilation donor');
  else if (extractImporter(script))
    assert.equal(clone.packageReceiptSha256, extractDonor, 'Expected the R30 kitchen and WC donor');
  else if (nookImporter(script))
    assert.equal(clone.packageReceiptSha256, nookDonor, 'Expected the R27 roof and rainwater donor');
  else if (drainageImporter(script))
    assert.equal(clone.packageReceiptSha256, drainageDonor, 'Expected the R26 upper window donor');
  else if (!windowImport(script, clone)) return;
  assert(clone.geometry && clone.nativeGame.configuration === 'Shipping', 'Donor geometry and Shipping Game required');
  assert(runtime.unchangedRuntimeSources && runtime.nativeGameReusedWithoutCompilation && !runtime.quality, 'Reuse the donor runtime');
  same(await inventory(resolve(ROOT, 'unreal/BreziTwin/Source'), {authoring:true}), clone.sourceHashes.Source, 'Donor runtime sources changed');
  const editor = 'Mac/libUnrealEditor-BreziTwin.dylib';
  assert.equal(await hashFile(resolve(config.project, 'Binaries', editor)), clone.sourceHashes.Binaries[editor], 'Donor editor module changed');
}
export function contentChanges(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort().filter(file => before[file] !== after[file])
    .map(file => ({ file, beforeSha256: before[file] ?? null, afterSha256: after[file] ?? null }));
}
export function assertAllowedChanges(changes) {
  assert(changes.length > 0, 'No visual changes were saved');
  assert(changes.some(row => row.file === 'Brezi/Maps/Brezi.umap'), 'Expected a saved visual map revision');
  for (const row of changes) {
    assert(row.afterSha256, 'Visual revision may not delete baseline content: ' + row.file);
    assert(row.file === 'Brezi/Maps/Brezi.umap' || row.file.startsWith('Brezi/VisualUpgrade/'), 'Protected baseline asset changed: ' + row.file);
  }
}
async function verifyGreenhouseView(config, clone, report, changes) {
  const file = 'Data/viewpoints.json';
  const recipeName = 'garden-greenhouse-view.json';
  const recipePath = resolve(import.meta.dirname, recipeName);
  const { arrival: view, relocation } = await read(recipePath);
  assert(report.pipelineFiles?.[recipeName] === await hashFile(recipePath), 'Greenhouse arrival recipe changed after import');
  assert(view.id === 'greenhouse' && view.label === 'Skleník' && view.walking === true, 'Expected a walking arrival for the greenhouse');
  const change = changes.find(row => row.file === file);
  assert(change?.beforeSha256 && change.afterSha256, 'The greenhouse must append an arrival to the existing camera list');
  const donor = await read(resolve(clone.sourceProject, 'Content', file));
  assert(donor.coordinateSystem === 'unreal-centimeters' && donor.views.every(row => row.id !== view.id), 'Duplicate greenhouse arrival');
  assert(relocation.id === 'exterior-garden', 'Only the garden overlook inside the new planting bed may move');
  same(Object.keys(relocation.to).sort(), ['eyeCm', 'targetCm'], 'Only the garden overlook position and look direction may move');
  const matches = donor.views.filter(row => row.id === relocation.id);
  assert(matches.length === 1, 'Expected one original garden overlook');
  const { eyeCm, targetCm } = matches[0];
  same({ eyeCm, targetCm }, relocation.from, 'Original garden overlook differs from the authored donor pose');
  const originalViews = donor.views.map(row => row.id === relocation.id ? { ...row, ...relocation.to } : row);
  const staged = await read(resolve(config.project, 'Content', file));
  same(staged, { ...donor, views: [...originalViews, view] }, 'Unexpected edits outside the two authored garden cameras');
  same(report.greenhouseViewpoint, { ...change, view, relocation }, 'Garden viewpoint declarations differ from measured files');
  return change;
}
async function verifyCornerView(config, clone, report, changes) {
  const file = 'Data/viewpoints.json';
  const recipeName = 'garden-corner-view.json';
  const recipe = resolve(import.meta.dirname, recipeName);
  const movement = await read(recipe);
  assert(report.pipelineFiles?.[recipeName] === await hashFile(recipe), 'Corner camera recipe changed after native authoring');
  assert(movement.id === 'greenhouse', 'The relocated glasshouse has a single existing walking destination');
  same(Object.keys(movement.to).sort(), ['eyeCm', 'horizontalFovDegrees', 'targetCm'], 'Only the greenhouse camera pose may change');
  const donor = await read(resolve(clone.sourceProject, 'Content', file));
  const matches = donor.views.filter(row => row.id === movement.id);
  assert(donor.coordinateSystem === 'unreal-centimeters' && matches.length === 1
    && matches[0].walking === true && matches[0].label === 'Skleník', 'Existing Skleník walking destination missing');
  const { eyeCm, horizontalFovDegrees, targetCm } = matches[0];
  same({ eyeCm, horizontalFovDegrees, targetCm }, movement.from, 'Donor greenhouse camera differs from the starting pose');
  const expected = donor.views.map(row => row.id === movement.id ? { ...row, ...movement.to } : row);
  const staged = await read(resolve(config.project, 'Content', file));
  same(staged, { ...donor, views: expected }, 'Only the existing greenhouse camera can follow the relocated building');
  const change = changes.find(row => row.file === file);
  assert(change?.beforeSha256 && change.afterSha256, 'The corner revision must relocate the greenhouse arrival');
  same(report.cornerViewpoint, { ...change, movement }, 'Measured camera files differ from the native import receipt');
  return change;
}
async function verifyGateWalking(config, clone, report, changes) {
  const file = 'Data/walking.json';
  const ids = ['DOM_01961', 'DOM_01962', 'DOM_01963', 'DOM_01964', 'DOM_01965'];
  const expected = await read(resolve(clone.sourceProject, 'Content', file));
  for (const key of ['walkSurfaces', 'staticBlockers']) {
    const rows = expected[key];
    const removed = rows.filter(row => ids.includes(row.objectId));
    same(removed.map(row => row.objectId).sort(), ids, 'Expected four pavers and the western planting bed');
    assert(expected.summary[key] === rows.length, 'Inconsistent donor walking summary');
    assert(removed.every(row => key === 'walkSurfaces'
      ? row.supportOffsetCm === 0 && row.dynamic === false
      : row.walkSurface === true && row.babylonCheckCollisions === false), 'Unexpected fixture collision role');
    expected[key] = rows.filter(row => !ids.includes(row.objectId));
    expected.summary[key] = expected[key].length;
  }
  same(await read(resolve(config.project, 'Content', file)), expected, 'Unrelated walking data changed');
  const change = changes.find(row => row.file === file);
  assert(change?.beforeSha256 && change.afterSha256, 'Native walking contract update is missing');
  same(report.gateWalking, { ...change, removedSourceIds: ids }, 'Walking report differs from native contract');
  for (const name of GEOMETRY_FILES) {
    const expectedHash = name === 'walking.json' ? change.afterSha256 : clone.geometry.inputHashes[name];
    assert(await hashFile(resolve(config.output, 'final-geometry', name)) === expectedHash, 'Final walking input differs: ' + name);
  }
  return change;
}
export async function verifyBoilerWalking(config, clone, change) {
  const file = 'Data/hidden-collision.json';
  assert(change?.file === file && change.beforeSha256 && change.afterSha256, 'Missing boiler collision revision');
  const expected = await read(resolve(clone.sourceProject, 'Content', file));
  // Independent check in Unreal cm. Pivot the boiler and burner around the
  // original rear face, moving only the hopper to the other side of the burner.
  const hulls = {
    COLL_2218509183f0a718e00e: [1005.1, 176.1, 1070.7, 224.9],
    COLL_8750659d5166d0369a36: [1070.7, 189.5, 1113.6, 211.5],
    COLL_f9a4e922db0463a5268d: [998.1, 233.5, 1059.5, 294.9],
  };
  const nativeBoundsCm = {};
  const rows = expected.objects.filter(row => Object.hasOwn(hulls, row.id));
  same(rows.map(row => row.id).sort(), Object.keys(hulls).sort(), 'Expected exactly the three Heating B hulls');
  for (const row of rows) {
    const { min, max } = row.nativeBoundsCm;
    same([min[0], min[1], max[0], max[1]].map(v => Number(v.toFixed(2))), hulls[row.id], 'Unexpected original boiler fitout');
    const offsetX = row.id === 'COLL_f9a4e922db0463a5268d' ? 1205.5 - 200.5 - 127.4 : 1205.5 - 200.5;
    const offsetY = 266.9 + 1005.1;
    row.nativeBoundsCm = {
      min: [offsetX + min[1], offsetY - max[0], min[2]],
      max: [offsetX + max[1], offsetY - min[0], max[2]],
    };
    nativeBoundsCm[row.id] = row.nativeBoundsCm;
  }
  const cabinet = expected.objects.find(row => row.id === 'COLL_f1510c924aa5d9c5b6e5');
  const shelf = expected.objects.find(row => row.id === 'COLL_eed95a569766f9b2f887');
  assert(cabinet?.sourceId.startsWith('TECHNICAL-STORAGE-COMPACT-RESERVE · STORAGE-CABINET · ') &&
    shelf?.sourceId.startsWith('TECHNICAL-SHELVING-B · OPEN-SHELVING · '), 'Unexpected original utility furniture');
  for (const point of Object.values(cabinet.nativeBoundsCm)) point[1] -= 221;
  nativeBoundsCm[cabinet.id] = cabinet.nativeBoundsCm;
  const sourceId = 'TECHNICAL-BOILER-B / EAST FLUE';
  const id = 'COLL_' + sha(sourceId).slice(0,20);
  Object.assign(shelf, { sourceMeshId:shelf.id, id, sourceId, sourceName:sourceId,
    sourceShapePolicy:'Transformed box for exterior stack, hatch and support',
    runtimeTags:['BreziHiddenCollision','BreziSourceObjectId='+id,'BreziSourceId='+sourceId] });
  for (const point of Object.values(shelf.nativeBoundsCm)) {
    point[0] = 1.5 * point[0] - 516;
    point[1] = .48 * point[1] + 267.616;
    point[2] = 1.03 * point[2] + 206;
  }
  nativeBoundsCm[id] = shelf.nativeBoundsCm;
  const rounded = box => [...box.min, ...box.max].map(n => Number(n.toFixed(2)));
  same(rounded(cabinet.nativeBoundsCm), [1203.9,11.9,-200,1230,83.9,400], 'Misplaced cabinet');
  same(rounded(shelf.nativeBoundsCm), [1284,272.8,0,1329,308.8,618], 'Misplaced exterior chimney');
  same(await read(resolve(config.project, 'Content', file)), expected, 'Unexpected changes to hidden collision data');
  for (const name of GEOMETRY_FILES) {
    const hash = name === 'hidden-collision.json' ? change.afterSha256 : clone.geometry.inputHashes[name];
    assert(await hashFile(resolve(config.output, 'final-geometry', name)) === hash, 'Final walking input differs: ' + name);
  }
  return { ...change, nativeBoundsCm };
}
async function verifyTechnicalLayouts(config, report) {
  const { counts, copies, default: initial } = report.technicalLayouts;
  assert.equal(initial, 'Wall');
  same(counts, { Unit: 50, Cabinet: 42, Proxy: 5, Old: 26, Wall: 9 });
  same(report.removedActors, {});
  const donor = await read(resolve(config.output, 'visual-baseline-witness.json'));
  const scene = await read(resolve(config.output, 'dom2-reloaded-witness.json'));
  const [heating, flue] = report.passes;
  const moved = Object.keys(heating.movedActors);
  const originals = Object.keys(donor).filter(path => {
    const { label } = donor[path];
    return label.startsWith('DOM_00822 · ') || label === 'Dom2 | Interior | Utility' ||
      (!label.startsWith('COLL_') && label.includes('TECHNICAL-SHELVING-B · OPEN-SHELVING'));
  });
  assert.equal(originals.length, 21);
  same(Object.keys(copies).map(p => donor[p].label).sort(),
    ['Amber','Enamel','Graphite','Instruments','Steel'].map(k => 'Heating B | ' + k));
  assert.equal(moved.length, 97);
  assert.equal(flue.addedActors.length, 4);
  same(report.addedActors, [...flue.addedActors, ...Object.values(copies)]);
  same(report.changedActors, [...moved, ...originals, ...Object.keys(copies)].sort());
  assert.equal(Object.keys(donor).length, report.verifiedOriginalActors);
  assert.equal(report.verifiedReloadedActors, report.verifiedOriginalActors + 9);
  assert.equal(Object.keys(scene).length, report.verifiedReloadedActors);
  same(Object.keys(scene).sort(), [...Object.keys(donor), ...report.addedActors].sort());

  const groups = Object.fromEntries(Object.keys(counts).map(role => [role, []]));
  for (const [path, row] of Object.entries(scene)) {
    const tags = row.tags.filter(tag => tag.startsWith('BreziTechMove='));
    if (!tags.length) continue;
    const role = tags[0].slice('BreziTechMove='.length);
    assert(tags.length === 1 && Object.hasOwn(groups, role), 'Invalid layout role on ' + path);
    groups[role].push(path);
    const [component] = row.components;
    assert(row.hidden === (role === 'Old' || role === 'Proxy') &&
      component.visible === (role !== 'Proxy') && component.hiddenInGame === (role === 'Proxy'),
      'Incorrect initial visibility on ' + path);
  }
  for (const [role, paths] of Object.entries(groups)) assert.equal(paths.length, counts[role], role);
  same(groups.Old.sort(), [...originals, ...Object.values(copies)].sort());
  same(groups.Wall.sort(), [...flue.addedActors, ...Object.keys(copies)].sort());
  same([...groups.Unit, ...groups.Cabinet, ...groups.Proxy].sort(), moved.sort());
  assert(groups.Cabinet.every(path => donor[path].label.includes('TECHNICAL-STORAGE-COMPACT-RESERVE')));
  assert(groups.Proxy.every(path => scene[path].tags.includes('BreziHiddenCollision')));
  for (const path of originals)
    same(scene[path], { ...donor[path], hidden: true, tags: [...donor[path].tags, 'BreziTechMove=Old'].sort() });
  for (const [source, copy] of Object.entries(copies)) {
    const [component] = donor[source].components;
    same(scene[copy].components, [{ ...component, path: copy + '.' + component.name }]);
  }
}
async function verifyBoilerContent(config, clone, changes, report) {
  const collision = changes.find(row => row.file === 'Data/hidden-collision.json');
  same(report.boilerWalking, await verifyBoilerWalking(config, clone, collision), 'Boiler walking report differs');
  const recipe = 'dom-boiler-views.json', views = 'Data/viewpoints.json', fittings = 'Data/dom-fittings.json';
  for (const file of ['dom_boiler_walking.py','dom_boiler_flue.py',recipe])
    assert(report.pipelineFiles[file], 'Missing boiler source pin: ' + file);
  const cabinetData = await read(resolve(clone.sourceProject,'Content',fittings));
  const cabinet = cabinetData.find(row => row.id === 'TECH-STORE');
  same(cabinet.point, [1203,269,87], 'Unexpected original cabinet');
  cabinet.point[1] = 48;
  assert(cabinet.parts.length === 18);
  for (const part of cabinet.parts) {
    same(part.pivot, [1204,269,175], 'Unexpected original shutter pivot');
    part.pivot[1] = 48;
  }
  same(await read(resolve(config.project,'Content',fittings)), cabinetData, 'Other controls must stay unchanged');
  assert(report.bindings.dataSha256 === await hashFile(resolve(config.project,'Content',fittings)));
  const cameras = await read(resolve(clone.sourceProject,'Content',views));
  const room = cameras.views.find(row => row.id === 'room-1-07');
  same(room.eyeCm,[1151,75,165],'Original room arrival changed');
  Object.assign(room,{targetCm:[1166,224,109],horizontalFovDegrees:100,
    source:'C/B/B 1.07 · east-wall heating, original walking position',
    presentation:{intent:'View of the side flue and hopper',roomId:'ROOM-1-07',eyeElevationMm:1650,targetElevationMm:1090}});
  const extra = await read(resolve(import.meta.dirname,recipe));
  same(extra.map(v=>v.id),['boiler','boiler-cabinet','boiler-facade','boiler-stack']);
  assert(extra.every(v => v.walking === false && !cameras.views.some(old => old.id === v.id)));
  cameras.views.push(...extra);
  same(await read(resolve(config.project,'Content',views)),cameras,'Other viewpoints must stay unchanged');
  if (report.technicalLayouts) {
    await verifyTechnicalLayouts(config, report);
  } else {
    // Historical east-wall-only authoring removed the old shelf, contents and riser.
    const removed = Object.values(report.removedActors);
    assert(removed.length === 21 && removed.filter(s=>s.includes('TECHNICAL-SHELVING-B')).length === 19 &&
      removed.includes('Dom2 | Interior | Utility') && removed.some(s=>s.startsWith('DOM_00822 · ')));
    assert(report.addedActors.length === 4 && report.verifiedReloadedActors === report.verifiedOriginalActors - 17);
  }
  const assets = changes.filter(row => row !== collision && ![views,fittings].includes(row.file));
  assertAllowedChanges(assets);
  assert(assets.every(row => row.file === 'Brezi/Maps/Brezi.umap' ||
    (!row.beforeSha256 && row.file.startsWith('Brezi/VisualUpgrade/Dom2/Boiler/'))), 'Unexpected boiler asset change');
}
async function interiorMenuViewpoints(config, clone) {
  const donor = await read(resolve(clone.sourceProject, 'Content/Data/viewpoints.json'));
  const overrides = await read(resolve(import.meta.dirname, 'interior-review-views.json'));
  const { applyInteriorReviewViews } = await import('./interior-review-views.mjs');
  const { addFirewoodView } = await import('./interior-review-firewood-view.mjs');
  const report = await read(resolve(config.output, 'visual-import-report.json'));
  const document = { ...donor, views: applyInteriorReviewViews(donor.views, overrides) };
  return addFirewoodView(document, report.firewood.hull);
}
async function interiorMenuRecipe() {
  const names = ['interior-review-views.json', 'interior-review-views.mjs', 'interior-review-firewood-view.mjs'];
  return Object.fromEntries(await Promise.all(names.map(async name => [name, await hashFile(resolve(import.meta.dirname, name))])));
}
async function stageInteriorMenu(config) {
  const clone = await read(resolve(config.output, 'source-clone.json'));
  const report = await read(resolve(config.output, 'visual-import-process.json'));
  assert(resolve(report.script) === resolve(import.meta.dirname, 'interior-review-import.py'), 'An authored interior is required to stage its menu');
  await verifyDonor(config, clone);
  const file = 'Data/viewpoints.json';
  const destination = resolve(config.project, 'Content', file);
  const receipt = resolve(config.output, 'interior-menu-staging.json');
  const previous = await read(receipt).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
  assert([clone.sourceHashes.Content[file], previous?.afterSha256].includes(await hashFile(destination)), 'Unrecognized candidate menu edit');
  for (const name of ['visual-package.json', 'package']) {
    await access(resolve(config.output, name)).then(() => { throw Error('A packaged candidate needs a fresh output for a new menu'); },
      error => { if (error.code !== 'ENOENT') throw error; });
  }
  const views = await interiorMenuViewpoints(config, clone);
  await save(destination, views);
  await save(receipt, { file, beforeSha256: clone.sourceHashes.Content[file], afterSha256: await hashFile(destination),
    recipeHashes: await interiorMenuRecipe() });
}
export async function validateContent(config = configuration()) {
  const clone = await read(resolve(config.output, 'source-clone.json'));
  await verifyDonor(config, clone); const runtime = await verifyRuntimeAuthoring(config, clone);
  if (runtime.quality?.delta.status === 'performance-runtime-scoped-source-delta-validated') {
    const after = await inventory(resolve(config.project, 'Content'), { authoring: true });
    same(after, clone.sourceHashes.Content, 'Performance-only revision must preserve every original scene asset');
    const result = { schemaVersion: 1, status: 'visual-authoring-preservation-validated', generatedAt: new Date().toISOString(),
      project: config.project, activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000,
      cloneReceiptSha256: await hashFile(resolve(config.output, 'source-clone.json')),
      importReportPath: null, importReportSha256: null, unchangedRuntimeSources: false,
      unchangedConfig: JSON.stringify(runtime.quality.expectedConfigHashes) === JSON.stringify(clone.sourceHashes.Config),
      protectedContentUnchanged: true, nativeGameReusedWithoutCompilation: false,
      runtimeSourceDelta: { path: runtime.quality.deltaPath, sha256: await hashFile(runtime.quality.deltaPath),
        onlyChangedSource: runtime.quality.delta.onlyChangedSource, recipeRevision: runtime.quality.delta.recipeRevision,
        nativeBuildReceiptPath: runtime.quality.buildReceiptPath ?? null, nativeBuildReceiptSha256: runtime.quality.buildReceiptSha256 ?? null },
      originalMapSha256: clone.sourceHashes.Content['Brezi/Maps/Brezi.umap'],
      sourceMapPath: resolve(config.project, 'Content/Brezi/Maps/Brezi.umap'), sourceMapSha256: after['Brezi/Maps/Brezi.umap'],
      changes: [], declaredChangedAssets: [], contentHashes: after,
      scope: 'Runtime-only performance revision. All scene, geometry, materials, collision, data and map files are byte-identical to the installed donor. No editor import or visual content change was performed.' };
    await save(resolve(config.output, 'visual-authoring-validation.json'), result);
    return result;
  }
  const reportPath = resolve(config.output, 'visual-import-report.json');
  const report = await read(reportPath);
  assert(report.status === 'visual-upgrade-import-validated' && report.savedReloaded === true
    && report.protectedGeometryCollisionAndPlacementPreserved === true, 'Native visual saved/reload/preservation report required');
  assert(Array.isArray(report.changedAssets) && report.changedAssets.length, 'Importer must declare its changed assets');
  const hostPath = resolve(config.output, 'visual-import.log.json'), host = await read(hostPath);
  assert(host.code === 0 && host.signal === null && report.nativeProcessId === host.pid, 'Visual report process identity differs');
  assert(Date.parse(report.generatedAt) >= Date.parse(host.startedAt) && Date.parse(report.generatedAt) <= Date.parse(host.endedAt), 'Visual report is outside its native process lifetime');
  const after = await inventory(resolve(config.project, 'Content'), { authoring: true });
  const changes = contentChanges(clone.sourceHashes.Content, after);
  same(report.baselineContentHashes, clone.sourceHashes.Content, 'Importer baseline content binding differs');
  assert(report.sourceMapSha256 === after['Brezi/Maps/Brezi.umap'], 'Importer map hash differs');
  const processReport = await read(resolve(config.output, 'visual-import-process.json'));
  assert(processReport.reportSha256 === await hashFile(reportPath) && processReport.processSha256 === await hashFile(hostPath)
    && processReport.logSha256 === await hashFile(resolve(config.output, 'visual-import.log')), 'Native import evidence changed');
  const script = resolve(processReport.script);
  assert(await hashFile(script) === processReport.scriptSha256, 'Importer source changed after native execution');
  const gardenView = script === resolve(import.meta.dirname, 'garden-greenhouse-import.py')
    ? await verifyGreenhouseView(config, clone, report, changes) : null;
  const cornerView = script === resolve(import.meta.dirname, 'garden-corner-import.py')
    ? await verifyCornerView(config, clone, report, changes) : null;
  const gateWalking = ['garden-gate-import.py', 'garden-gate-polish-import.py'].some(name => script === resolve(import.meta.dirname, name))
    ? await verifyGateWalking(config, clone, report, changes) : null;
  let roomView = null;
  if (isolatedInteriorImporter(script)) {
    for (const [name, digest] of Object.entries(report.pipelineFiles)) {
      assert(within(import.meta.dirname, resolve(import.meta.dirname, name))
        && await hashFile(resolve(import.meta.dirname, name)) === digest, 'Interior authoring changed after import: ' + name);
    }
  }
  if (script === resolve(import.meta.dirname, 'interior-review-import.py')) {
    same(await read(resolve(config.project, 'Content/Data/viewpoints.json')), await interiorMenuViewpoints(config, clone), 'Interior or firewood arrivals differ from their recipe');
    roomView = changes.find(row => row.file === 'Data/viewpoints.json');
    assert(roomView?.beforeSha256 && roomView.afterSha256, 'Interior viewpoint update missing');
    const staging = await read(resolve(config.output, 'interior-menu-staging.json'));
    same(staging, { ...roomView, recipeHashes: await interiorMenuRecipe() }, 'Menu staging evidence differs');
  }
  const nativeChanges = changes.filter(row => row !== roomView);
  same([...report.changedAssets].sort(), nativeChanges.map(row => row.file).sort(), 'Importer changed-asset declarations differ from independent file hashes');
  same(report.finalContentHashes, roomView ? { ...after, [roomView.file]: roomView.beforeSha256 } : after, 'Importer saved content hashes differ');
  const home = script === resolve(import.meta.dirname, 'dom2-import.py');
  await verifyReusedRuntime(config, clone, runtime, script);
  if (gardenImporter(script)) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    const { verifyGardenDelta, verifyGarden } = await import('./dom-garden-validation.mjs');
    verifyGardenDelta(clone, runtime.quality);
    await verifyEditor(config);
    same(await inventory(resolve(ROOT,'unreal/BreziTwin/Source'),{authoring:true}), runtime.quality.delta.sourceHashes,
      'Garden runtime changed after staging');
    assertAllowedChanges(changes);
    await verifyGarden(config, clone, changes, report);
  } else if (salonImporter(script)) {
    const { verifySalon } = await import('./dom-salon-validation.mjs');
    await verifySalon(config, clone, changes, report);
  } else if (atticImporter(script)) {
    const { verifyAttic } = await import('./dom-attic-validation.mjs');
    await verifyAttic(config, clone, changes, report);
  } else if (extractImporter(script)) {
    const { verifyExtract } = await import('./dom-extract-validation.mjs');
    await verifyExtract(config, clone, changes, report);
  } else if (joineryImporter(script)) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    const { verifyJoineryDelta, verifyJoinery } = await import('./dom-joinery-validation.mjs');
    verifyJoineryDelta(clone, runtime.quality);
    await verifyEditor(config);
    same(await inventory(resolve(ROOT,'unreal/BreziTwin/Source'),{authoring:true}), runtime.quality.delta.sourceHashes,
      'Joinery runtime changed after staging');
    await verifyJoinery(config, clone, changes, report);
  } else if (nookImporter(script)) {
    const { verifyNook } = await import('./dom-nook-validation.mjs');
    await verifyNook(config, clone, changes, report);
  } else if (drainageImporter(script)) {
    const { verifyDrainage } = await import('./dom-drainage-validation.mjs');
    await verifyDrainage(config, clone, changes, report);
  } else if (gableImporter(script)) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    const { verifyGableDelta, verifyGableContent } = await import('./dom-gable-validation.mjs');
    verifyGableDelta(clone, runtime.quality);
    if (!windowImport(script, clone)) {
      await verifyEditor(config);
      same(await inventory(resolve(ROOT,'unreal/BreziTwin/Source'),{authoring:true}),runtime.quality.delta.sourceHashes,
        'Gable controller sources changed after staging');
    }
    await verifyGableContent(config, clone, changes, report);
  } else if (masonryImporter(script)) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    const { verifyMasonryDelta, verifyMasonryContent } = await import('./dom-masonry-validation.mjs');
    verifyMasonryDelta(clone, runtime.quality);
    await verifyEditor(config);
    same(await inventory(resolve(ROOT,'unreal/BreziTwin/Source'),{authoring:true}),runtime.quality.delta.sourceHashes,
      'Masonry controller sources changed after staging');
    await verifyMasonryContent(config, clone, changes, report);
  } else if (chimneyImporter(script)) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    const { verifyChimneyDelta, verifyChimneyContent } = await import('./dom-chimney-validation.mjs');
    verifyChimneyDelta(clone, runtime.quality);
    await verifyEditor(config);
    same(await inventory(resolve(ROOT,'unreal/BreziTwin/Source'),{authoring:true}),runtime.quality.delta.sourceHashes,
      'Chimney controller sources changed after staging');
    await verifyChimneyContent(config, clone, changes, report);
  } else if (kylieImporter(script)) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    const { verifyKylieDelta, verifyKylieContent } = await import('./dom-kylie-validation.mjs');
    verifyKylieDelta(clone, runtime.quality);
    await verifyEditor(config);
    same(await inventory(resolve(ROOT,'unreal/BreziTwin/Source'),{authoring:true}),runtime.quality.delta.sourceHashes,
      'Stove controller sources changed after staging');
    await verifyKylieContent(config, clone, changes, report);
  } else if (turnImporter(script)) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    const { verifyTurnDelta, verifyTurnContent } = await import('./dom-turn-validation.mjs');
    verifyTurnDelta(clone, runtime.quality);
    await verifyEditor(config);
    same(await inventory(resolve(ROOT,'unreal/BreziTwin/Source'),{authoring:true}),runtime.quality.delta.sourceHashes,
      'Turn controller sources changed after staging');
    await verifyTurnContent(config, clone, changes, report);
  } else if (entranceImporter(script)) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    const { verifyEntranceDelta, verifyEntranceContent } = await import('./dom-entrance-validation.mjs');
    verifyEntranceDelta(clone, runtime.quality);
    await verifyEditor(config);
    same(await inventory(resolve(ROOT,'unreal/BreziTwin/Source'),{authoring:true}),runtime.quality.delta.sourceHashes,
      'Entrance controller sources changed after staging');
    await verifyEntranceContent(config, clone, changes, report);
  } else if (roomsImporter(script)) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    const { verifyRoomsDelta, verifyRoomsContent } = await import('./dom-rooms-validation.mjs');
    verifyRoomsDelta(clone, runtime.quality);
    await verifyEditor(config);
    same(await inventory(resolve(ROOT,'unreal/BreziTwin/Source'),{authoring:true}),runtime.quality.delta.sourceHashes,
      'Room controller sources changed after staging');
    await verifyRoomsContent(config, clone, changes, report);
  } else if (accessImporter(script)) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    const { verifyAccessDelta, verifyAccessContent } = await import('./dom-access-validation.mjs');
    verifyAccessDelta(clone, runtime.quality);
    await verifyEditor(config);
    same(await inventory(resolve(ROOT, 'unreal/BreziTwin/Source'), {authoring:true}), runtime.quality.delta.sourceHashes,
      'Gate and chair sources changed after staging');
    await verifyAccessContent(config, clone, changes, report);
  } else if (readingImporter(script)) {
    const { verifyEditor } = await import('./dom2-runtime.mjs');
    const { verifyReadingDelta, verifyReadingContent } = await import('./dom-reading-validation.mjs');
    verifyReadingDelta(clone, runtime.quality);
    await verifyEditor(config);
    same(await inventory(resolve(ROOT, 'unreal/BreziTwin/Source'), {authoring:true}), runtime.quality.delta.sourceHashes,
      'Shower runtime sources changed after staging');
    await verifyReadingContent(config, clone, changes, report);
  } else if (pultImporter(script)) {
    const { verifyPultContent } = await import('./dom-pult-validation.mjs');
    await verifyPultContent(config, clone, changes, report);
  } else if (drevnikImporter(script)) {
    const { verifyDrevnikContent } = await import('./dom-drevnik-validation.mjs');
    await verifyDrevnikContent(config, clone, changes, report);
  } else if (woodcourtImporter(script)) {
    const { verifyWoodcourtContent } = await import('./dom-woodcourt-validation.mjs');
    await verifyWoodcourtContent(config, clone, changes, report);
  } else if (officeImporter(script)) {
    const { verifyOfficeContent } = await import('./dom-office-validation.mjs');
    await verifyOfficeContent(config, clone, changes, report);
  } else if (kitchenImporter(script)) {
    const { verifyKitchenContent } = await import('./dom-kitchen-validation.mjs');
    await verifyKitchenContent(config, clone, changes, report);
  } else if (centeredImporter(script)) {
    assertAllowedChanges(changes);
    for (const {file, beforeSha256} of changes) {
      if (file === 'Brezi/Maps/Brezi.umap') assert(beforeSha256, 'Expected an existing R10 map');
      else assert(!beforeSha256 && file.startsWith('Brezi/VisualUpgrade/Dom2/Centered/') && file.endsWith('.uasset'),
        'Unexpected centered water heater asset: ' + file);
    }
    const { verifyCenteredContent } = await import('./dom-centered-validation.mjs');
    await verifyCenteredContent(config, clone, changes, report);
  } else if (doorImporter(script)) {
    const { verifyDoorRuntime, verifyDoorChanges } = await import('./dom2-runtime.mjs');
    const { verifyDoorContent } = await import('./dom-door-validation.mjs');
    await verifyDoorRuntime(config, clone, runtime.quality);
    verifyDoorChanges(clone, changes, {complete:true});
    await verifyDoorContent(config, clone, changes, report);
  } else if (dhwImporter(script)) {
    assertAllowedChanges(changes);
    const { verifyDhwContent } = await import('./dom-core-validation.mjs');
    await verifyDhwContent(config, changes, report);
  } else if (coreImporter(script)) {
    const { verifyCoreContent } = await import('./dom-core-validation.mjs');
    await verifyCoreContent(config, clone, changes, report);
  } else if (boilerImporter(script)) {
    await verifyBoilerContent(config, clone, changes, report);
  } else if (weatherImporter(script)) {
    const { validateWeatherContent } = await import('./dom2-runtime.mjs');
    await validateWeatherContent(config, clone, changes, report);
  } else if (home) {
    const { validateHomeContent } = await import('./dom2-runtime.mjs');
    await validateHomeContent(config, changes, report);
  } else assertAllowedChanges(changes.filter(row => row !== gardenView && row !== cornerView && row !== gateWalking && row !== roomView));
  const result = { schemaVersion: 1, status: 'visual-authoring-preservation-validated', generatedAt: new Date().toISOString(),
    project: config.project, activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000,
    cloneReceiptSha256: await hashFile(resolve(config.output, 'source-clone.json')),
    importReportPath: reportPath, importReportSha256: await hashFile(reportPath),
    importProcessSha256: await hashFile(resolve(config.output, 'visual-import-process.json')),
    unchangedRuntimeSources: runtime.unchangedRuntimeSources, unchangedConfig: !runtime.quality?.expectedConfigHashes ||
      !contentChanges(clone.sourceHashes.Config, runtime.quality.expectedConfigHashes).length, protectedContentUnchanged: true,
    nativeGameReusedWithoutCompilation: runtime.nativeGameReusedWithoutCompilation,
    runtimeSourceDelta: runtime.quality ? { path: runtime.quality.deltaPath, sha256: await hashFile(runtime.quality.deltaPath),
      onlyChangedSource: runtime.quality.delta.onlyChangedSource, recipeRevision: runtime.quality.delta.recipeRevision,
      nativeBuildReceiptPath: runtime.quality.buildReceiptPath ?? null, nativeBuildReceiptSha256: runtime.quality.buildReceiptSha256 ?? null } : null,
    originalMapSha256: clone.sourceHashes.Content['Brezi/Maps/Brezi.umap'],
    sourceMapPath: resolve(config.project, 'Content/Brezi/Maps/Brezi.umap'), sourceMapSha256: after['Brezi/Maps/Brezi.umap'],
    changes, declaredChangedAssets: roomView ? [...report.changedAssets, roomView.file] : report.changedAssets, contentHashes: after,
    scope: gardenImporter(script) ? 'Fullscreen entrance, reliable input, ambient score, detailed hearth, pool and garden with a graded terrace edge.'
      : salonImporter(script) ? 'Replace the seating and tables, fit their walking guard, retain the driveway grate and conceal the inspection covers.'
      : atticImporter(script) ? 'Conceal the extract ducts above the ceiling and fit flush white valves in the bathroom and WC.'
      : extractImporter(script) ? 'Reroute the kitchen hood and add independent bathroom and WC extraction to the east facade. Keep R30 controls and the walking shell.'
      : joineryImporter(script) ? 'Lower the kitchen oven, replace one drawer with a built-in microwave above it and fit a full-width guest vanity with a recentered WC.'
      : nookImporter(script) ? 'Build Čítanie+ with a raised O8 sill, linen window seat, illuminated oak bookcase and slatted gable. Preserve O11 and both K1 options.'
      : drainageImporter(script) ? 'Folded roof perimeter, recessed eaves with concealed drops, raised PV field and roof viewpoints. Preserve the walking and collision shell.'
      : windowImport(script, clone) ? 'Align the O11 diagonal with the living room vault while retaining both jambs, the base and the O8 opening.'
      : gableImporter(script) ? 'Align the plastered K1 and TV cabinet to the narrower fixed window. Keep both flue options, roof penetration and outdoor cleanout.'
      : masonryImporter(script) ? 'Set the masonry K1 as default and align its indoor plastered face with the window reveal. Retain the straight variant, roof, stove and terrace hatch.'
      : chimneyImporter(script) ? 'Keep Kylie Xtra with straight K1 active, replace the reflective hearth finish and compare a masonry stack with a hinged outdoor cleanout.'
      : kylieImporter(script) ? 'Replace the living room stove and its collision mesh with the tapered Kylie Xtra. Preserve the straight pipe, all roof components and the rest of the house.'
      : turnImporter(script) ? 'Face the boiler west towards the water heater, place the hopper to its north and the buffer by the kitchen, and connect straight through the wall to the relocated chimney.'
      : entranceImporter(script) ? 'Reverse the outside door and side wicket, align the paving and path, separate both AC units and their collision volumes.'
      : roomsImporter(script) ? 'Move EAST-03 and its approach, enlarge WC and bath, reconfigure heating, retire the ventilation unit and rack, and keep the independent hood outlet.'
      : pultImporter(script) ? 'Replace only the wood store canopy with a continuous L roof sloping towards both fences.'
      : drevnikImporter(script) ? 'Extend to the wicket, unite the two bays under a folded L roof and pave the woodcourt up to the gravel strip.'
      : woodcourtImporter(script) ? 'Solid right front fence, perpendicular firewood bay and chopping block with axe. Side approach, chimney gap and reading chair preserved.'
      : accessImporter(script) ? 'The side entrance and path align with the existing EAST-03 door. The wood store ends before the chimney bracket. The office chair gains a seated pose with the footstool.'
      : readingImporter(script) ? 'A wingback chair and footstool replace the office armchair. The shower fittings, control and water outlet move to the opposite wall. The office air conditioner, windows and doors stay unchanged.'
      : officeImporter(script) ? 'A solid wall replaces the EAST-01 office window. Its window, blind and curtain controls are removed. A split air conditioner and armchair are added. FRONT-07 and the R12 runtime stay unchanged.'
      : kitchenImporter(script) ? 'The hood duct enters the utility room through the partition, runs above the interior door and exits through the east wall above the condensers. The original return grille and its nine blades are hidden. A living room air conditioner and three camera views are added. All other R11 actors, controls, walking data and runtime are preserved.'
      : centeredImporter(script) ? 'The wall-mounted water heater moves 190 mm toward the kitchen to Y 9215 mm. Other equipment, walking data, viewpoints and the R10 runtime are unchanged.'
      : doorImporter(script) ? 'EAST-03 and both condensers move another 100 mm toward the kitchen. The boiler swaps places with the pellet hopper and sits by the facade. West-wall equipment and the accumulator stay in their R9 positions.'
      : dhwImporter(script) ? 'Wall-mounted DHW and its raised walking proxy. Other actors, controls, viewpoints and runtime are preserved.'
      : coreImporter(script) ? 'Straight +150 mm service partition, bathroom vanity and laundry, WC basin, heating row, DHW, ventilation, shelving and exterior AC pair. Includes the affected walking and interaction bindings.'
      : boilerImporter(script) ? 'Room 1.07 boiler, hopper, service cabinet and exterior stack. Five collision boxes, the shutter and related views follow the new layout. No other walking or fitting changes.'
      : weatherImporter(script) ? 'Weather, sky, firewood and condensers. Original viewpoints, doors, walking geometry and bindings preserved. Additional views appended.'
      : home ? 'Dom 2.0. Original source assets, walking geometry, door poses and viewpoints preserved. Map edits, new visual assets, interaction bindings, native runtime and Metal configuration are recorded separately.'
      : roomView ? 'Interior mesh, material and light changes were verified after reload. Six room menu headings and fields of view retain their original walking positions. The exterior firewood arrival follows the additive rack verified in the saved map.'
      : gateWalking ? 'The private lawn replaces four pavers and one planted bed. Their five walking supports and blockers were removed. The revised map and new gate assets include the turf, two wheel tracks and the street-side electrical cabinets.'
      : cornerView ? 'The greenhouse walking camera follows the building into the corner. Native camera IDs, their order, other destinations and sun settings are preserved. The scene revision is scoped to the saved map and visual content.'
      : gardenView ? 'The garden revision adds a greenhouse walking arrival and moves the existing garden overlook onto the lawn. All other camera settings, the original view order, the default and the sun are preserved. Original scene content outside the saved map and /Game/Brezi/VisualUpgrade is otherwise byte-identical.'
      : runtime.quality ? 'Original assets/collision/data remain byte-identical outside the saved map and /Game/Brezi/VisualUpgrade. Runtime/config sources differ only by the declared source snapshot. '
      + (runtime.quality.compiledGame ? 'Its complete Shipping compilation is pinned.' : 'The declared Shipping compilation is still pending.')
      : 'Original meshes, textures, materials, collision/data and native runtime remain byte-identical outside the saved map and /Game/Brezi/VisualUpgrade.' };
  await save(resolve(config.output, 'visual-authoring-validation.json'), result);
  return result;
}
async function run(config, command, args, logName, environment = {}) {
  const startedAt = new Date().toISOString();
  let log = '';
  const outcome = await new Promise((accept, reject) => {
    const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, ...environment }, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const stream of [child.stdout, child.stderr]) stream.on('data', bytes => { log += bytes; process.stdout.write(bytes); });
    child.once('error', reject); child.once('close', (code, signal) => accept({ pid: child.pid, code, signal }));
  });
  await writeFile(resolve(config.output, logName), log);
  await save(resolve(config.output, logName + '.json'), { command, args, startedAt, endedAt: new Date().toISOString(), ...outcome });
  assert(outcome.code === 0 && outcome.signal === null && !/\*\* BUILD FAILED \*\*|The following build commands failed:/i.test(log), 'Native phase failed: ' + logName);
  return log;
}
export async function prepare(config = configuration()) {
  for (const name of ['Project', 'source-clone.json', 'package', 'visual-package.json']) {
    try { await access(resolve(config.output, name)); throw Error('Fresh visual output required: ' + name); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const currentPath = resolve(ROOT, 'output/unreal/dom-app-current.json'), currentBytes = await readFile(currentPath), current = JSON.parse(currentBytes);
  assert(['dom-installed-native-visually-verified', 'dom-visual-upgrade-installed-native-verified', 'avatar-height-installed-native-verified'].includes(current.status) && current.activeDesign === 'C/B/B'
    && current.streetAndRightSetbackMm === 3000, 'Verified current Dom installation required');
  const packageBytes = await readFile(current.packageReceiptPath), receipt = JSON.parse(packageBytes);
  assert(sha(packageBytes) === current.packageReceiptSha256 && receipt.gameConfiguration === 'Shipping', 'Current installed package receipt differs');
  if (current.status === 'avatar-height-installed-native-verified') {
    const { verifyInstalledAvatarSelection } = await import('./avatar-height-install.mjs');
    await verifyInstalledAvatarSelection(ROOT, current, receipt, packageBytes);
  } else if (current.status === 'dom-visual-upgrade-installed-native-verified') {
    const { verifyInstalledVisualSelection } = await import('./visual-upgrade-promotion.mjs');
    await verifyInstalledVisualSelection(ROOT, current, receipt, packageBytes);
  } else assert(receipt.status === 'dom-final-exterior-standalone-package-validated', 'Historical installed package policy changed');
  await verifyPackagedPayload(current.appPath, receipt.bundle);
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', current.appPath]);
  const sourceProject = resolve(receipt.project);
  assert(within(resolve(ROOT, 'output/unreal'), sourceProject) && sourceProject !== config.project, 'Invalid installed donor project');
  const sourceHashes = {};
  await mkdir(config.project, { recursive: true });
  for (const name of ['Source', 'Config', 'Build', 'Content', 'Binaries']) {
    sourceHashes[name] = await inventory(resolve(sourceProject, name), { authoring: true });
    // Node 22's force-clone copy flag is ENOSYS on this Mac. Native cp -c
    // requests APFS clonefile and fails rather than silently making a full copy.
    await exec('/bin/cp', ['-cRp', resolve(sourceProject, name), resolve(config.project, name)]);
    same(await inventory(resolve(config.project, name), { authoring: true }), sourceHashes[name], 'APFS clone differs: ' + name);
  }
  const descriptorBytes = await readFile(resolve(sourceProject, 'BreziTwin.uproject'));
  const destinationDescriptor = descriptorWithEditorPlugin(JSON.parse(descriptorBytes));
  await save(resolve(config.project, 'BreziTwin.uproject'), destinationDescriptor);
  const rawExecutable = resolve(config.project, 'Binaries/Mac/BreziTwin');
  const clone = { schemaVersion: 1, status: 'latest-installed-project-cloned-validated', createdAt: new Date().toISOString(),
    project: config.project, engine: config.engine, sourceProject, currentPath, currentSha256: sha(currentBytes),
    packageReceiptPath: current.packageReceiptPath, packageReceiptSha256: sha(packageBytes), installedAppPath: current.appPath, sourceHashes,
    descriptorSha256: sha(descriptorBytes), destinationDescriptor,
    descriptorDelta: { onlyChange: 'Added built-in GeometryScripting editor-only plugin', plugin: { Name: 'GeometryScripting', Enabled: true, TargetAllowList: ['Editor'] } },
    activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000, cloneMethod: 'macOS cp -cRp APFS clonefile',
    nativeGame: { configuration: 'Shipping', rawExecutableSha256: await hashFile(rawExecutable),
      targetReceiptSha256: await hashFile(resolve(config.project, 'Binaries/Mac/BreziTwin-Mac-Shipping.target')),
      linkedEntry: inspectStartupEntry(await readFile(resolve(config.project, 'Binaries/Mac/BreziTwin.app/Contents/MacOS/BreziTwin'))) },
    nativeQualityRecipeRevision: Number(/inline constexpr int RecipeRevision = (\d+);/.exec(await readFile(resolve(config.project, 'Source/BreziTwin/BreziRenderQualityPolicy.h'), 'utf8'))?.[1]) || null,
    scope: 'Preserved latest installed walking defaults. Original authoring and selectors are read-only. New visuals require separate native import, cook and image review.' };
  await stageGeometry(config, clone);
  await save(resolve(config.output, 'source-clone.json'), clone);
  await verifyDonor(config, clone); await verifyRuntimeAuthoring(config, clone);
  console.log(JSON.stringify({ status: clone.status, output: config.output, project: config.project, sourceProject }, null, 2));
  return clone;
}
export async function importVisuals(config, scriptName, { auditOnly = false } = {}) {
  assert(scriptName, 'Specify a maintained repository Python importer');
  const script = resolve(ROOT, scriptName); assert(within(resolve(ROOT, 'scripts/unreal'), script) && script.endsWith('.py'), 'Importer must be a maintained scripts/unreal Python file');
  const clone = await read(resolve(config.output, 'source-clone.json'));
  await verifyDonor(config, clone);
  const runtime = await verifyRuntimeAuthoring(config, clone, {editorImport: dom2Importer(script)});
  await verifyReusedRuntime(config, clone, runtime, script);
  if (gardenImporter(script)) {
    assert.equal(clone.packageReceiptSha256, gardenDonor);
    const { verifyGardenDelta } = await import('./dom-garden-validation.mjs');
    verifyGardenDelta(clone, runtime.quality, {editorImport:true});
  } else if (joineryImporter(script)) {
    const { verifyJoineryDelta } = await import('./dom-joinery-validation.mjs');
    verifyJoineryDelta(clone, runtime.quality, {editorImport:true});
  } else if (gableImporter(script)) {
    const { verifyGableDelta } = await import('./dom-gable-validation.mjs');
    verifyGableDelta(clone, runtime.quality, {editorImport:true});
  } else if (masonryImporter(script)) {
    const { verifyMasonryDelta } = await import('./dom-masonry-validation.mjs');
    verifyMasonryDelta(clone, runtime.quality, {editorImport:true});
  } else if (chimneyImporter(script)) {
    const { verifyChimneyDelta } = await import('./dom-chimney-validation.mjs');
    verifyChimneyDelta(clone, runtime.quality, {editorImport:true});
  } else if (kylieImporter(script)) {
    const { verifyKylieDelta } = await import('./dom-kylie-validation.mjs');
    verifyKylieDelta(clone, runtime.quality, {editorImport:true});
  } else if (turnImporter(script)) {
    const { verifyTurnDelta } = await import('./dom-turn-validation.mjs');
    verifyTurnDelta(clone, runtime.quality, {editorImport:true});
  } else if (entranceImporter(script)) {
    const { verifyEntranceDelta } = await import('./dom-entrance-validation.mjs');
    verifyEntranceDelta(clone, runtime.quality, {editorImport:true});
  } else if (roomsImporter(script)) {
    const { roomsDonor, verifyRoomsDelta } = await import('./dom-rooms-validation.mjs');
    assert.equal(clone.packageReceiptSha256,roomsDonor,'Expected the R18 wood store donor');
    if (!auditOnly) verifyRoomsDelta(clone, runtime.quality, {editorImport:true});
  } else if (accessImporter(script)) {
    assert.equal(clone.packageReceiptSha256,'f7fac7e5b31040a9d238c805eedded97e172c8d3eb7c582378d29b5e19c606d4','Expected the R14 reading corner donor');
    if (!auditOnly) {
      const { verifyAccessDelta } = await import('./dom-access-validation.mjs');
      verifyAccessDelta(clone, runtime.quality, {editorImport:true});
    }
  } else if (readingImporter(script)) {
    const { readingDonor, verifyReadingDelta } = await import('./dom-reading-validation.mjs');
    assert.equal(clone.packageReceiptSha256,readingDonor,'Expected the R13 office donor');
    if (!auditOnly) verifyReadingDelta(clone, runtime.quality, {editorImport:true});
  }
  await requireNativeIdle(isolatedInteriorImporter(script)
    ? { isolatedEditorProject: resolve(config.project, 'BreziTwin.uproject') } : {});
  const scriptSha256 = await hashFile(script);
  if (!auditOnly && script === resolve(import.meta.dirname, 'interior-textiles-workshop-import.py')) {
    const audit = await read(resolve(config.output, 'visual-audit-process.json')).catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    }) ?? await importVisuals(config, scriptName, { auditOnly: true });
    assert(audit.status === 'visual-audit-only-content-preserved' && audit.script === script
      && audit.auditSha256 === await hashFile(resolve(config.output, 'visual-native-audit.json'))
      && audit.witnessSha256 === await hashFile(resolve(config.output, 'visual-baseline-witness.json')),
    'Workshop stages require the native audit and actor/component witness for their current donor');
    await run(config, 'python3', [resolve(import.meta.dirname, 'interior-textiles-curtain-material.py'), config.output],
      'workshop-curtain-material-preparation.log');
  }
  if (!auditOnly && script === resolve(import.meta.dirname, 'interior-review-import.py')) {
    const finishManifest = resolve(config.output, 'assets/interior-finishes/textures.json');
    const finishesPrepared = await access(finishManifest).then(() => true, error => {
      if (error.code === 'ENOENT') return false;
      throw error;
    });
    if (!finishesPrepared) {
      await run(config, 'uv', ['run', '--with', 'numpy', '--with', 'pillow',
        resolve(import.meta.dirname, 'interior-review-surfaces.py'), config.output], 'interior-surface-preparation.log');
    }
  }
  if (!auditOnly && salonImporter(script)) {
    await run(config, process.execPath, [resolve(import.meta.dirname, 'dom-salon-export.mjs'),
      resolve(config.output, 'salon.json')], 'salon-geometry.log');
  }
  if (!auditOnly && (drevnikImporter(script) || pultImporter(script) || roomsImporter(script) || entranceImporter(script))) {
    await run(config, process.execPath, [resolve(import.meta.dirname, 'dom-drevnik-export.mjs')],
      'drevnik-geometry.log', { DOM_VISUAL_OUTPUT: config.output });
  }
  if (!auditOnly && gardenImporter(script)) {
    await run(config, process.execPath, [resolve(import.meta.dirname, 'dom-ambient.mjs')], 'garden-score.log',
      { DOM_VISUAL_OUTPUT: config.output });
  }
  if (!auditOnly && nookImporter(script)) await access(resolve(config.output, 'nook.json'));
  if (!auditOnly && drainageImporter(script)) {
    await run(config, process.execPath, [resolve(import.meta.dirname, 'dom-drainage-export.mjs'), resolve(config.output,'drainage.json')], 'rainwater-geometry.log');
  }
  if (!auditOnly && (gableImporter(script) || masonryImporter(script) || chimneyImporter(script))) {
    const exporter = gableImporter(script) ? 'dom-gable-export.mjs' : 'dom-chimney-export.mjs';
    await run(config, process.execPath, [resolve(import.meta.dirname, exporter),resolve(config.output,'chimney.json'),
      ...(windowImport(script, clone) ? ['--r26'] : [])],
      'chimney-geometry.log');
  }
  if (!auditOnly && kylieImporter(script)) {
    await run(config, process.execPath, [resolve(import.meta.dirname, 'dom-kylie-export.mjs'),resolve(config.output,'kylie.json')],
      'kylie-geometry.log');
  }
  if (!auditOnly && woodcourtImporter(script)) {
    await run(config, process.execPath, [resolve(import.meta.dirname, 'dom-woodcourt-export.mjs')],
      'woodcourt-geometry.log', { DOM_VISUAL_OUTPUT: config.output });
  }
  if (!auditOnly && ['garden-firewood-import.py', 'interior-review-import.py'].includes(basename(script))) {
    await run(config, process.execPath, [resolve(import.meta.dirname, 'garden-firewood-export.mjs')],
      'firewood-geometry.log', { DOM_VISUAL_OUTPUT: config.output });
  }
  const logName = auditOnly ? 'visual-audit.log' : 'visual-import.log';
  await run(config, resolve(config.engine, 'Engine/Binaries/Mac/UnrealEditor-Cmd'),
    [resolve(config.project, 'BreziTwin.uproject'), '-run=pythonscript', '-script=' + script, '-unattended', '-nop4', '-nosplash', '-nullrhi'],
    logName, { DOM_VISUAL_OUTPUT: config.output, BREZI_VISUAL_OUTPUT: config.output, BREZI_MODEL_OUTPUT: config.output,
      DOM_VISUAL_AUDIT_ONLY: auditOnly ? '1' : '0' });
  if (auditOnly) {
    await verifyDonor(config, clone); await verifyRuntimeAuthoring(config, clone);
    same(await inventory(resolve(config.project, 'Content'), { authoring: true }), clone.sourceHashes.Content, 'Audit changed baseline Content');
    const result = { schemaVersion: 1, status: 'visual-audit-only-content-preserved', script, scriptSha256,
      auditSha256: await hashFile(resolve(config.output, 'visual-native-audit.json')),
      witnessSha256: await hashFile(resolve(config.output, 'visual-baseline-witness.json')),
      processSha256: await hashFile(resolve(config.output, logName + '.json')), logSha256: await hashFile(resolve(config.output, logName)) };
    await save(resolve(config.output, 'visual-audit-process.json'), result); return result;
  }
  await save(resolve(config.output, 'visual-import-process.json'), { schemaVersion: 1, script, scriptSha256,
    reportSha256: await hashFile(resolve(config.output, 'visual-import-report.json')),
    processSha256: await hashFile(resolve(config.output, 'visual-import.log.json')), logSha256: await hashFile(resolve(config.output, 'visual-import.log')) });
  if (script === resolve(import.meta.dirname, 'interior-review-import.py')) await stageInteriorMenu(config);
  return validateContent(config);
}
async function resumedCookEvidence(config, cookLogPath) {
  assert(within(config.output, cookLogPath), 'Retain the complete original UAT console inside the visual output');
  const raw = await readFile(cookLogPath);
  const log = raw.toString('utf8'), projectFile = resolve(config.project, 'BreziTwin.uproject');
  const cook = inspectCookLog(log);
  assert(cook.status === 'cook-log-validated' && log.includes('"' + projectFile + '" -run=Cook')
    && log.includes('-TargetPlatform=Mac') && /to run UnrealEditor-Cmd, ExitCode=0/.test(log), 'Real successful Mac cook for this project required');
  const base = resolve(config.project, 'Saved/Cooked/Mac');
  const store = (await read(resolve(base, 'ue.projectstore'))).zenserver;
  assert(store.oplogid === 'Mac' && log.includes("Zen oplog '" + store.projectid + "/Mac' created"), 'Cooked store and original log differ');
  assert(log.includes("Saving Zen filesystem manifest '" + resolve(base, 'BreziTwin/Metadata/zenfs.manifest') + "'"), 'Cooked manifest path differs');
  const cookedFiles = ['ue.projectstore', 'BreziTwin/Metadata/zenfs.manifest', 'BreziTwin/Metadata/CookMetadata.ucookmeta',
    'BreziTwin/Metadata/DevelopmentAssetRegistry.bin', 'BreziTwin/Metadata/ReferencedSet.txt'];
  const cookedHashes = Object.fromEntries(await Promise.all(cookedFiles.map(async file => [file, await hashFile(resolve(base, file))])));
  return { logPath: cookLogPath, logSha256: sha(raw), projectFile, cookedHashes };
}
export async function packageVisuals(config = configuration(), { resumeCookLog = null } = {}) {
  const importProcess = await read(resolve(config.output, 'visual-import-process.json')).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  await requireNativeIdle(isolatedInteriorImporter(importProcess?.script)
    ? { isolatedEditorProject: resolve(config.project, 'BreziTwin.uproject') } : {});
  let resume = null;
  if (resumeCookLog) {
    const path = resolve(resumeCookLog), originalValidation = resolve(dirname(path), 'pre-cook-authoring-validation.json');
    assert(within(config.output, path), 'The original cook log must be preserved inside the visual output');
    const currentValidation = resolve(config.output, 'visual-authoring-validation.json');
    let validationBytes;
    try { validationBytes = await readFile(originalValidation); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      validationBytes = await readFile(currentValidation);
    }
    const prior = JSON.parse(validationBytes);
    const cookMarker = resolve(config.project, 'Saved/Cooked/Mac/BreziTwin/Metadata/CookMetadata.ucookmeta');
    assert(prior.project === config.project && Date.parse(prior.generatedAt) <= (await lstat(cookMarker)).mtimeMs, 'Original pre-cook authoring evidence required');
    same(await inventory(resolve(config.project, 'Content'), { authoring: true }), prior.contentHashes, 'Authoring changed since original cook');
    try { await writeFile(originalValidation, validationBytes, { flag: 'wx' }); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      assert(await hashFile(originalValidation) === sha(validationBytes), 'Original cook authoring snapshot changed');
    }
    resume = { ...await resumedCookEvidence(config, path), originalValidation, originalValidationSha256: sha(validationBytes), sourceMapSha256: prior.sourceMapSha256 };
  }
  const validation = await validateContent(config);
  if (resume) assert(validation.sourceMapSha256 === resume.sourceMapSha256, 'Resumed cook uses different authored map');
  const clone = await read(resolve(config.output, 'source-clone.json'));
  const runtime = await verifyRuntimeAuthoring(config, clone);
  assert(!runtime.quality || runtime.quality.compiledGame, 'Declared quality revision requires its complete native Shipping build before cook/package');
  try { await access(resolve(config.output, 'package')); throw Error('Fresh package archive required; preserve earlier evidence in a new visual output'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const args = ['BuildCookRun', '-project=' + resolve(config.project, 'BreziTwin.uproject'), '-noP4', '-platform=Mac',
    '-clientconfig=Shipping', '-skipbuild', resume ? '-skipcook' : '-cook', '-stage', '-pak', '-package', '-archive', '-archivedirectory=' + resolve(config.output, 'package'),
    '-unattended', '-utf8output', '-xcodebuildoptions=-derivedDataPath "' + resolve(config.output, 'xcode-data') + '" UE_UBT_BINARY_SUBPATH=BreziTwin UE_MAC_EXECUTABLE_NAME=BreziTwin PRODUCT_NAME=BreziTwin EXECUTABLE_NAME=BreziTwin'];
  const logName = 'visual-package.log';
  if (workshopImporter(importProcess?.script)) {
    // The staging process reads the cook's Zen oplog after the cook commandlet exits.
    // Use Unreal's native sponsor API so the same local server survives through archive.
    await run(config, resolve(config.engine, 'Engine/Binaries/Mac/ZenLaunch'),
      [resolve(config.project, 'BreziTwin.uproject'), '-SponsorProcessID=' + process.pid], 'workshop-cook-cache.log');
  }
  const log = await run(config, resolve(config.engine, 'Engine/Build/BatchFiles/RunUAT.sh'), args, logName,
    { DOTNET_SYSTEM_NET_SOCKETS_INLINE_COMPLETIONS: '1' });
  if (resume) {
    const path = resolve(config.output, logName + '.json'), process = await read(path);
    assert(log.includes('STAGE COMMAND COMPLETED') && log.includes('ARCHIVE COMMAND COMPLETED') && log.includes('BUILD SUCCESSFUL'),
      'A complete successful native stage and archive are required');
    await save(path, { ...process, logSha256: await hashFile(resolve(config.output, logName)), resumedCook: resume });
  }
  const cook = inspectCookLog(resume ? await readFile(resume.logPath, 'utf8') : log);
  assert(cook.status === 'cook-log-validated', 'Material shader fallback or missing cook completion');
  await save(resolve(config.output, 'cook.json'), cook);
  let recover = false;
  if (isolatedInteriorImporter(importProcess?.script)) {
    try {
      await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', resolve(config.output, 'package/Mac/BreziTwin.app')]);
    } catch (error) {
      if (!String(error.stderr).includes('a sealed resource is missing or invalid')) throw error;
      recover = true;
    }
  }
  return finishVisuals(config, { recover });
}
// Read the release's own startup policy. A change to window mode must not
// change input preferences in the receipt. Older projects have no named speed.
export async function domStartupPolicy(project) {
  const source = name => readFile(resolve(project,'Source/BreziTwin',name),'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const [entry,navigation] = await Promise.all([source('BreziStartupEntry.cpp'), source('BreziNavigationPolicy.h')]);
  const fullscreen = /DomDefaults\[\]\s*=\s*\{\s*"-fullscreen"/.test(entry);
  const speed = navigation.match(/\bconstexpr\s+float\s+DefaultSensitivity\s*=\s*(\d+(?:\.\d+)?)f?\s*;/);
  if (navigation.includes('DefaultSensitivity')) assert(speed, 'Cannot read the default look sensitivity');
  return { fullscreen, defaultMouseSensitivity: speed ? Number(speed[1]) : null };
}

export async function finishVisuals(config = configuration(), { recover = false } = {}) {
  const validation = await validateContent(config), clone = await read(resolve(config.output, 'source-clone.json'));
  const archivedProcess = await read(resolve(config.output, 'visual-package.log.json'));
  assert(archivedProcess.code === 0 && archivedProcess.signal === null, 'Successful completed UAT archive required before finish');
  const stageLog = resolve(config.output, 'visual-package.log'), resumed = archivedProcess.resumedCook;
  if (resumed) {
    const { originalValidation, originalValidationSha256, sourceMapSha256, ...pinnedCook } = resumed;
    assert(archivedProcess.args.includes('-skipcook') && archivedProcess.logSha256 === await hashFile(stageLog), 'Resumed archive process or its stage log differs');
    assert(originalValidationSha256 === await hashFile(originalValidation) && sourceMapSha256 === validation.sourceMapSha256, 'Original cook authoring binding differs');
    same((await read(originalValidation)).contentHashes, validation.contentHashes, 'Cook source content hashes differ');
    same(await resumedCookEvidence(config, pinnedCook.logPath), pinnedCook, 'Original cook log or native output changed');
  }
  assert(inspectCookLog(await readFile(resumed?.logPath ?? stageLog, 'utf8')).status === 'cook-log-validated', 'Revalidated cook log has shader fallback or missing completion');
  same(await inventory(resolve(config.project, 'Content'), { authoring: true }), validation.contentHashes, 'Authored content changed during cook');
  await verifyDonor(config, clone); const runtime = await verifyRuntimeAuthoring(config, clone);
  assert(!runtime.quality || runtime.quality.compiledGame, 'Quality source changes have not been natively compiled');
  const appPath = resolve(config.output, 'package/Mac/BreziTwin.app');
  if (recover) {
    // UAT may reuse the executable under Binaries when it archives, even
    // though Xcode just signed the updated app in StagedBuilds. Use the fresh
    // signed stage when it is available and bind its store to this archive.
    const staged = resolve(config.project, 'Saved/StagedBuilds/Mac/BreziTwin.app');
    const pristine = await access(staged).then(() => staged, error => {
      if (error.code === 'ENOENT') return resolve(config.project, 'Binaries/Mac/BreziTwin.app');
      throw error;
    });
    await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', pristine]);
    const stores = 'Contents/UE/BreziTwin/Content/Paks';
    same(await inventory(resolve(pristine, stores)), await inventory(resolve(appPath, stores)), 'Signed stage cooked containers differ from the archive');
    const snapshot = resolve(config.output, 'package-history', 'before-signing-recovery-' + new Date().toISOString().replace(/[:.]/g, '-'));
    await mkdir(snapshot, { recursive: true });
    await rename(appPath, resolve(snapshot, 'BreziTwin.app'));
    for (const name of ['startup-seal', 'visual-package.json', 'candidate-current.json', 'VisualUpgradeSources.json']) {
      try { await access(resolve(config.output, name)); await rename(resolve(config.output, name), resolve(snapshot, name)); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    await exec('/bin/cp', ['-cRp', pristine, appPath]);
    await save(resolve(config.output, 'signing-recovery.json'), { schemaVersion: 1, status: 'uat-native-archive-restored-for-branding',
      restoredAt: new Date().toISOString(), preservedFailedArchive: snapshot, verifiedSource: pristine, appPath,
      cause: 'Recovered the UAT archive from a valid signed build product with identical cooked containers.',
      nativeRendererExecuted: false, sourceContentChanged: false, gameCodeChanged: false });
  }
  // Validate the intact UAT app and preserve its original entitlements BEFORE
  // removing the redundant nested build product covered by its resource seal.
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', appPath]);
  const donorReceipt = await read(clone.packageReceiptPath);
  const entitlements = resolve(config.output, 'branding-entitlements.plist');
  await writeFile(entitlements, (await exec('/usr/bin/codesign', ['--display', '--entitlements', '-', '--xml', appPath])).stdout);
  const nested = resolve(appPath, 'Contents/UE/BreziTwin/Binaries/Mac/BreziTwin.app');
  try {
    await access(nested); const retained = resolve(config.output, 'package-history', 'redundant-nested-build-product-' + Date.now(), 'BreziTwin.app');
    await mkdir(dirname(retained), { recursive: true }); await rename(nested, retained);
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const beforeNative = inspectStartupEntry(await readFile(resolve(appPath, 'Contents/MacOS/BreziTwin')));
  same(beforeNative.codeSection, runtime.nativeGame.linkedEntry.codeSection, 'UAT changed the pinned native executable code');
  for (const name of ['Dom.icns', 'AppIcon.icns', 'Assets.car']) {
    const source = resolve(clone.installedAppPath, 'Contents/Resources', name);
    assert(await hashFile(source) === donorReceipt.bundle.payloadHashes['Contents/Resources/' + name], 'Installed branding source changed');
    await cp(source, resolve(appPath, 'Contents/Resources', name));
  }
  const plist = resolve(appPath, 'Contents/Info.plist');
  for (const [key, value] of [['CFBundleName', 'Dom'], ['CFBundleDisplayName', 'Dom'], ['CFBundleIconFile', 'Dom.icns']])
    await exec('/usr/bin/plutil', ['-replace', key, '-string', value, plist]);
  const plistJson = JSON.parse((await exec('/usr/bin/plutil', ['-convert', 'json', '-o', '-', plist])).stdout);
  if (plistJson.CFBundleIconName !== undefined) await exec('/usr/bin/plutil', ['-remove', 'CFBundleIconName', plist]);
  await exec('/usr/bin/codesign', ['--force', '--sign', '-', '--preserve-metadata=identifier,requirements,flags,runtime', '--entitlements', entitlements, appPath]);
  const provenance = resolve(config.output, 'VisualUpgradeSources.json');
  await save(provenance, { schemaVersion: 1, activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000,
    baselinePackageReceiptSha256: clone.packageReceiptSha256, sourceMapSha256: validation.sourceMapSha256,
    importReportSha256: validation.importReportSha256, authoringValidationSha256: await hashFile(resolve(config.output, 'visual-authoring-validation.json')),
    declaredChanges: validation.changes, runtimeSourceDelta: validation.runtimeSourceDelta,
    visualQualityAccepted: false, nativeRuntimeQARequired: true });
  const additionalResources = [...donorReceipt.startupEntry.additionalResources.filter(resource => resource.relativePath !== 'Contents/Resources/VisualUpgradeSources.json'),
    { relativePath: 'Contents/Resources/VisualUpgradeSources.json', source: provenance, sha256: await hashFile(provenance) }];
  if (validation.importReportPath) {
    assert(await hashFile(validation.importReportPath) === validation.importReportSha256, 'Visual import attribution source changed');
    const { passes = [] } = await read(validation.importReportPath);
    const evergreenHedge = passes.find(stage => stage.boundary === 'FENCE-PHYSICAL-WEST')?.credit;
    const plantingCredits = passes.flatMap(stage => stage.gardenAssetCredit ? [stage.gardenAssetCredit] : []);
    if (evergreenHedge || plantingCredits.length) {
      const source = resolve(config.output, 'GardenAssetCredits.json');
      const relativePath = 'Contents/Resources/GardenAssetCredits.json';
      const vegetableFoliage = passes.find(stage => stage.foliageSurface)?.foliageSurface;
      const previous = additionalResources.findIndex(resource => resource.relativePath === relativePath);
      const credits = previous < 0 ? {} : await read(resolve(clone.installedAppPath, relativePath));
      if (evergreenHedge) credits.evergreenHedge = evergreenHedge;
      if (vegetableFoliage) credits.vegetableFoliage = vegetableFoliage;
      if (plantingCredits.length) credits.gardenPlanting = [...(credits.gardenPlanting ?? []), ...plantingCredits];
      await save(source, credits);
      const gardenResource = { relativePath, source, sha256: await hashFile(source) };
      if (previous === -1) additionalResources.push(gardenResource);
      else additionalResources[previous] = gardenResource;
    }
  }
  const startupEntry = await sealStartupEntry({ app: appPath, source: resolve(config.project, 'Source/BreziTwin/BreziStartupEntry.cpp'),
    output: resolve(config.output, 'startup-seal'), additionalResources });
  const bundle = await verifyPackage(appPath, config.engine);
  same(bundle.launch.linkedEntry.codeSection, runtime.nativeGame.linkedEntry.codeSection, 'Final signed package changed pinned Game code');
  await verifyDonor(config, clone);
  const receiptPath = resolve(config.output, 'visual-package.json');
  const defaultRenderProfile = runtime.quality?.delta.configPatch?.value === 'automatic'
    ? 'automatic' : donorReceipt.defaultRenderProfile ?? 'full';
  const {fullscreen,defaultMouseSensitivity} = await domStartupPolicy(config.project);
  const receipt = { schemaVersion: 1, status: 'visual-upgrade-standalone-package-validated', createdAt: new Date().toISOString(),
    appPath, project: config.project, engine: config.engine, activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000,
    gameConfiguration: 'Shipping', nativeGameReusedWithoutCompilation: runtime.nativeGameReusedWithoutCompilation,
    unchangedRuntimeSources: runtime.unchangedRuntimeSources, runtimeSourceDelta: validation.runtimeSourceDelta,
    nativeGame: runtime.nativeGame, recipeRevision: runtime.quality?.delta.recipeRevision ?? clone.nativeQualityRecipeRevision ?? null,
    defaultRenderProfile,
    ...(defaultMouseSensitivity !== null ? {defaultMouseSensitivity} : {}),
    launchArgs: [...(fullscreen ? ['-fullscreen'] : ['-windowed', '-ResX=1920', '-ResY=1080']), '-BreziOutput=retina',
      ...(defaultRenderProfile === 'automatic' ? [] : ['-BreziRenderProfile=' + defaultRenderProfile]),
      '-BreziView=interior', '-BreziGameplay'],
    baselinePackageReceiptPath: clone.packageReceiptPath,
    baselinePackageReceiptSha256: clone.packageReceiptSha256, baselineSourceMapSha256: validation.originalMapSha256,
    sourceMapPath: validation.sourceMapPath, sourceMapSha256: validation.sourceMapSha256,
    cloneReceiptSha256: await hashFile(resolve(config.output, 'source-clone.json')),
    authoringValidationSha256: await hashFile(resolve(config.output, 'visual-authoring-validation.json')),
    importReportPath: validation.importReportPath, importReportSha256: validation.importReportSha256,
    archiveProcessSha256: await hashFile(resolve(config.output, 'visual-package.log.json')), changes: validation.changes,
    startupEntry, bundle, runtimeVisualVerified: false, performanceAccepted: false, installed: false };
  await save(receiptPath, receipt);
  await save(resolve(config.output, 'candidate-current.json'), { schemaVersion: 1, status: 'visual-upgrade-candidate-pending-native-validation',
    appPath, packageReceiptPath: receiptPath, packageReceiptSha256: await hashFile(receiptPath),
    sourceMapSha256: receipt.sourceMapSha256, activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000 });
  console.log(JSON.stringify({ status: receipt.status, appPath, receiptPath }, null, 2));
  return receipt;
}
export async function checkPackage(config = configuration(), { installed = false } = {}) {
  const receiptPath = resolve(config.output, 'visual-package.json'), receipt = await read(receiptPath);
  assert(receipt.status === 'visual-upgrade-standalone-package-validated' && receipt.project === config.project, 'No visual package receipt');
  assert(receipt.sourceMapSha256 === await hashFile(receipt.sourceMapPath), 'Packaged visual source map changed');
  const candidate = await read(resolve(config.output, 'candidate-current.json'));
  assert(candidate.packageReceiptSha256 === await hashFile(receiptPath) && candidate.appPath === receipt.appPath, 'Candidate package binding changed');
  let appPath = receipt.appPath;
  if (installed) {
    const installation = await read(resolve(config.output, 'visual-installation.json'));
    assert(['dom-visual-upgrade-installed-awaiting-native-verification', 'dom-visual-upgrade-installed-native-verified'].includes(installation.status)
      && installation.appPath === '/Applications/Dom.app' && installation.packageReceiptPath === receiptPath
      && installation.packageReceiptSha256 === await hashFile(receiptPath) && installation.sourceMapSha256 === receipt.sourceMapSha256,
    'No exact local visual installation binding');
    appPath = installation.appPath;
  }
  await verifyPackagedPayload(appPath, receipt.bundle);
  const validationPath = resolve(config.output, 'visual-authoring-validation.json');
  assert(await hashFile(validationPath) === receipt.authoringValidationSha256, 'Authoring receipt changed since package validation');
  same(await inventory(resolve(config.project, 'Content'), { authoring: true }), authoredFiles((await read(validationPath)).contentHashes), 'Visual source assets changed since packaging');
  const clone = await read(resolve(config.output, 'source-clone.json')), runtime = await verifyRuntimeAuthoring(config, clone);
  assert(!runtime.quality || (receipt.runtimeSourceDelta?.sha256 === await hashFile(runtime.quality.deltaPath)
    && receipt.runtimeSourceDelta.nativeBuildReceiptSha256 === runtime.quality.buildReceiptSha256), 'Packaged quality compilation binding changed');
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', appPath]);
  return installed ? { ...receipt, archiveAppPath: receipt.appPath, appPath } : receipt;
}
async function main() {
  const [action, ...args] = process.argv.slice(2), config = configuration();
  if (action === 'prepare') await prepare(config);
  else if (action === 'room-cameras') { await stageInteriorMenu(config); await validateContent(config); }
  else if (action === 'geometry') console.log(JSON.stringify(await stageGeometry(config), null, 2));
  else if (action === 'import' || action === 'audit') {
    assert(args.length === 2 && args[0] === '--script', 'Use import --script scripts/unreal/visual-upgrade-import.py');
    const result = await importVisuals(config, args[1], { auditOnly: action === 'audit' });
    console.log(JSON.stringify(action === 'audit' ? result : { status: result.status, project: result.project,
      reportPath: resolve(config.output, 'visual-authoring-validation.json'), sourceMapSha256: result.sourceMapSha256, changedAssets: result.changes.length }, null, 2));
  } else if (action === 'validate') {
    const result = await validateContent(config);
    console.log(JSON.stringify({ status: result.status, reportPath: resolve(config.output, 'visual-authoring-validation.json'), sourceMapSha256: result.sourceMapSha256, changedAssets: result.changes.length }, null, 2));
  }
  else if (action === 'package') {
    assert(!args.length || (args.length === 2 && args[0] === '--resume-cook'), 'Use package [--resume-cook <complete-original-UAT-console>]');
    await packageVisuals(config, { resumeCookLog: args[1] });
  }
  else if (action === 'finish') { assert(!args.length || (args.length === 1 && args[0] === '--recover'), 'Use finish [--recover]'); await finishVisuals(config, { recover: args.includes('--recover') }); }
  else if (action === 'check') console.log(JSON.stringify({ status: 'visual-package-integrity-validated', appPath: (await checkPackage(config)).appPath }, null, 2));
  else throw Error('Use prepare | geometry | audit --script <maintained-python-importer> | import --script <maintained-python-importer> | validate | package | finish [--recover] | check');
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  // Quality validation imports this module's shared functions. Complete module
  // evaluation before that dynamic import, rather than creating a CLI TLA cycle.
  main().catch(error => { console.error(error.stack ?? error); process.exitCode = 1; });
}
