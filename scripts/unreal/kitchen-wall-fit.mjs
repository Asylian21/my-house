// Source-bound kitchen geometry revision over the latest installed native scene.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { access, cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { configuration, hashFile, inventory, verifyDonor, verifyRuntimeAuthoring, requireNativeIdle, ROOT } from './visual-upgrade.mjs';
import { verifyPackage } from './package-verify.mjs';
import { inspectStartupEntry } from './startup-entry.mjs';
import { sealStartupEntry } from './startup-entry-package.mjs';
import { inspectCookLog } from './cook-log.mjs';

const exec = promisify(execFile);
const read = async p => JSON.parse(await readFile(p, 'utf8'));
const save = (p, v) => writeFile(p, JSON.stringify(v, null, 2) + '\n');
const DATA = ['walking.json', 'hidden-collision.json', 'interior-lighting.json', 'doors.json'];
const close = (a, b, t = .025) => Math.abs(a - b) < t;
function auditCoverage(plan, audit) {
  const ids = new Set([...plan.objects, ...plan.hiddenCollision].map(r => r.id));
  return audit.meshes.flatMap(row => {
    const md = row.metadata;
    let id = md.source_object_id, kind = 'source';
    if (!ids.has(id)) { id = md.photoreal_source_id; kind = 'photoreal'; }
    if (!ids.has(id)) { id = md.BreziSourceCollisionId; kind = 'collision'; }
    if (!ids.has(id) && /^VU_Rounded_DOM_\d{5}$/.test(row.label)) { id = row.label.slice('VU_Rounded_'.length); kind = 'rounded'; }
    return ids.has(id) ? [{ id, kind, component: row.component, actor: row.actor, mesh: row.mesh, visible: row.visible }] : [];
  });
}
export function nativeBounds(bounds) {
  return { min: [bounds.min[0] / 10, -bounds.max[1] / 10, bounds.min[2] / 10],
    max: [bounds.max[0] / 10, -bounds.min[1] / 10, bounds.max[2] / 10] };
}
export function affineRow(id, name, beforeCm, afterCm) {
  for (const key of ['min', 'max']) for (const axis of [0, 2])
    assert(close(beforeCm[key][axis], afterCm[key][axis]), 'Kitchen X/Z envelope changed: ' + id);
  const depth = beforeCm.max[1] - beforeCm.min[1], targetDepth = afterCm.max[1] - afterCm.min[1];
  assert(depth > 0 && targetDepth > 0, 'Degenerate source kitchen depth');
  const y = targetDepth / depth;
  return { id, name, beforeCm, afterCm, scale: [1, y, 1], translationCm: [0, afterCm.min[1] - y * beforeCm.min[1], 0] };
}
export function buildPlan(before, after, beforeHidden, afterHidden) {
  assert.deepEqual(before.activeDesign, { variant: 'C', heatingLayout: 'B', livingLayout: 'B' }, 'Only the C/B/B source may be revised');
  for (const key of ['activeDesign', 'layoutId', 'units', 'axes', 'coordinateSystem', 'sceneCenterMm', 'housePlacement'])
    assert.deepEqual(before[key], after[key], 'Architectural selection/frame/placement changed: ' + key);
  assert(before.housePlacement.streetSetbackMm === 3000 && before.housePlacement.eastSetbackMm === 3000,
    'Expected the established 3000 mm street/right placement');
  assert(before.objects.length === after.objects.length, 'Source object census changed');
  const current = new Map(after.objects.map(r => [r.id, r])), objects = [];
  for (const original of before.objects) {
    const next = current.get(original.id);
    assert(next && next.name === original.name && next.triangles === original.triangles, 'Source identity/topology changed: ' + original.id);
    const changed = ['min', 'max'].some(key => original.boundsMm[key].some((v, i) => !close(v, next.boundsMm[key][i])));
    if (!changed) continue;
    assert(original.name.startsWith('KITCHEN-RUN · '), 'Unrelated architecture moved: ' + original.name);
    assert(!/ostrovč|ISLAND-LIGHT|drez|batéria|DISHWASHER/.test(original.name), 'Island moved: ' + original.name);
    const east = original.name.includes('L-RETURN-EAST');
    if (!east) for (const key of ['min', 'max'])
      assert(close(next.boundsMm[key][1] - original.boundsMm[key][1], -97), 'Rear run requires exactly -97 mm: ' + original.id);
    objects.push(affineRow(original.id, original.name, nativeBounds(original.boundsMm), nativeBounds(next.boundsMm)));
  }
  assert(objects.length === 97, 'Expected 86 rear pieces and 11 east-return pieces');
  const nextHidden = new Map(afterHidden.objects.map(r => [r.id, r]));
  assert(beforeHidden.objects.length === nextHidden.size, 'Hidden collision census changed');
  const hiddenCollision = [];
  for (const original of beforeHidden.objects) {
    const next = nextHidden.get(original.id);
    assert(next && original.sourceId === next.sourceId, 'Hidden collision identity changed');
    if (JSON.stringify(original.nativeBoundsCm) === JSON.stringify(next.nativeBoundsCm)) continue;
    const changed = ['min', 'max'].some(k => original.nativeBoundsCm[k].some((v, i) => !close(v, next.nativeBoundsCm[k][i])));
    if (!changed) continue;
    assert(original.sourceId === 'KITCHEN-RUN · L-RETURN-EAST · hladký navigačný obrys', 'Unrelated collision changed');
    hiddenCollision.push(affineRow(original.id, original.sourceId, original.nativeBoundsCm, next.nativeBoundsCm));
  }
  assert(hiddenCollision.length === 1, 'One return collision guard must extend');
  return { schemaVersion: 1, status: 'kitchen-source-transform-plan-validated', objects, hiddenCollision,
    workingLight: { sourceId: 'INT-KITCHEN-TASK-01', translationCm: [0, 9.7, 0] },
    rearShiftMm: -97, rearWallGapMm: 0, workAisleMm: 1247, islandUnchanged: true,
    allNonKitchenSourceBoundsUnchanged: true, activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000 };
}
async function run(config, command, args, logName) {
  await requireNativeIdle(); const startedAt = new Date().toISOString(); let log = '';
  const outcome = await new Promise((accept, reject) => {
    const c = spawn(command, args, { cwd: ROOT, env: { ...process.env, DOM_VISUAL_OUTPUT: config.output }, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const stream of [c.stdout, c.stderr]) stream.on('data', b => { log += b; });
    c.once('error', reject); c.once('close', (code, signal) => accept({ pid: c.pid, code, signal }));
  });
  await writeFile(resolve(config.output, logName), log);
  await save(resolve(config.output, logName + '.json'), { command, args, startedAt, endedAt: new Date().toISOString(), ...outcome });
  assert(outcome.code === 0 && outcome.signal === null, 'Native phase failed; inspect ' + logName);
  return log;
}
export async function preparePlan(config = configuration(), exportDirectory) {
  const clone = await read(resolve(config.output, 'source-clone.json')); await verifyDonor(config, clone);
  const source = resolve(ROOT, exportDirectory), validation = await read(resolve(source, 'validation.json'));
  assert(validation.status === 'geometry-validated' && Object.values(validation.files).every(r => !r.errors && !r.warnings), 'Validated current Babylon export required');
  const plan = buildPlan(await read(resolve(config.output, 'geometry/scene.json')), await read(resolve(source, 'scene.json')),
    await read(resolve(config.output, 'geometry/hidden-collision.json')), await read(resolve(source, 'hidden-collision.json')));
  plan.sourceExport = source; plan.sourceExportSceneSha256 = await hashFile(resolve(source, 'scene.json'));
  plan.baselineSceneSha256 = await hashFile(resolve(config.output, 'geometry/scene.json'));
  plan.baselineNativeMapSha256 = clone.sourceHashes.Content['Brezi/Maps/Brezi.umap'];
  const audit = await read(resolve(config.output, 'visual-native-audit.json'));
  plan.expectedNativeComponents = auditCoverage(plan, audit);
  assert.deepEqual(Object.fromEntries(['source', 'photoreal', 'rounded', 'collision'].map(kind =>
    [kind, plan.expectedNativeComponents.filter(r => r.kind === kind).length])), { source: 97, photoreal: 22, rounded: 13, collision: 1 },
  'Current installed kitchen render/collision census changed; inspect it before a new recipe');
  plan.data = Object.fromEntries(await Promise.all(DATA.map(async name => [name, await hashFile(resolve(source, name))])));
  await save(resolve(config.output, 'kitchen-wall-fit-plan.json'), plan); return plan;
}
export async function importKitchen(config = configuration()) {
  const clone = await read(resolve(config.output, 'source-clone.json')); await verifyDonor(config, clone); await verifyRuntimeAuthoring(config, clone);
  const script = resolve(ROOT, 'scripts/unreal/kitchen-wall-fit-import.py');
  await run(config, resolve(config.engine, 'Engine/Binaries/Mac/UnrealEditor-Cmd'), [resolve(config.project, 'BreziTwin.uproject'),
    '-run=pythonscript', '-script=' + script, '-unattended', '-nop4', '-nosplash', '-nullrhi'], 'kitchen-native-import.log');
  const plan = await read(resolve(config.output, 'kitchen-wall-fit-plan.json'));
  for (const name of DATA) {
    const source = resolve(plan.sourceExport, name); assert(await hashFile(source) === plan.data[name], 'Source data changed');
    await cp(source, resolve(config.project, 'Content/Data', name));
  }
  await stageCurrentGeometry(config);
  await save(resolve(config.output, 'kitchen-import-process.json'), { script, scriptSha256: await hashFile(script),
    reportSha256: await hashFile(resolve(config.output, 'kitchen-wall-fit-native-report.json')),
    processSha256: await hashFile(resolve(config.output, 'kitchen-native-import.log.json')) });
  return validate(config);
}
export async function stageCurrentGeometry(config = configuration()) {
  const clone = await read(resolve(config.output, 'source-clone.json'));
  if (clone.revisedGeometry) return clone.revisedGeometry;
  const plan = await read(resolve(config.output, 'kitchen-wall-fit-plan.json'));
  const report = await read(resolve(config.output, 'kitchen-wall-fit-native-report.json'));
  assert(report.status === 'kitchen-wall-fit-native-import-validated' && report.planSha256 === await hashFile(resolve(config.output, 'kitchen-wall-fit-plan.json')), 'Successful source-bound native import required');
  // Keep the original measured donor contract for verifyDonor, while exposing
  // the revised source geometry at the standard ancestry location for a later
  // current-app clone. Both snapshots retain their original hashes.
  const baselineDirectory = resolve(config.output, 'baseline-geometry');
  await rename(resolve(config.output, 'geometry'), baselineDirectory);
  clone.geometry.directory = baselineDirectory;
  await mkdir(resolve(config.output, 'geometry'));
  for (const name of ['scene.json', 'walking.json', 'hidden-collision.json'])
    await cp(resolve(plan.sourceExport, name), resolve(config.output, 'geometry', name));
  clone.revisedGeometry = { directory: resolve(config.output, 'geometry'), sourceExport: plan.sourceExport,
    sceneSha256: plan.sourceExportSceneSha256, sourcePlanSha256: await hashFile(resolve(config.output, 'kitchen-wall-fit-plan.json')) };
  await save(resolve(config.output, 'source-clone.json'), clone);
  return clone.revisedGeometry;
}
export async function validate(config = configuration()) {
  const clone = await read(resolve(config.output, 'source-clone.json')); await verifyDonor(config, clone); await verifyRuntimeAuthoring(config, clone);
  const plan = await read(resolve(config.output, 'kitchen-wall-fit-plan.json'));
  const report = await read(resolve(config.output, 'kitchen-wall-fit-native-report.json'));
  const host = await read(resolve(config.output, 'kitchen-native-import.log.json'));
  assert(report.status === 'kitchen-wall-fit-native-import-validated' && report.savedReloaded && report.nativeProcessId === host.pid && host.code === 0, 'Native saved/reload readback required');
  assert(report.planSha256 === await hashFile(resolve(config.output, 'kitchen-wall-fit-plan.json')), 'Native plan binding changed');
  const baseline = await read(resolve(clone.geometry.directory, 'scene.json'));
  const source = await read(resolve(plan.sourceExport, 'scene.json'));
  const rebuilt = buildPlan(baseline, source, await read(resolve(clone.geometry.directory, 'hidden-collision.json')),
    await read(resolve(plan.sourceExport, 'hidden-collision.json')));
  assert.deepEqual(rebuilt.objects, plan.objects, 'Source geometry plan changed');
  assert.deepEqual(rebuilt.hiddenCollision, plan.hiddenCollision, 'Hidden collision plan changed');
  const expectedCoverage = auditCoverage(plan, await read(resolve(config.output, 'visual-native-audit.json')));
  const census = Object.fromEntries(['source', 'photoreal', 'rounded', 'collision'].map(kind => [kind, expectedCoverage.filter(r => r.kind === kind).length]));
  assert.deepEqual(census, { source: 97, photoreal: 22, rounded: 13, collision: 1 }, 'Current donor render/collision census changed');
  const identity = r => ({ id: r.id, kind: r.kind, component: r.component, actor: r.actor, mesh: r.mesh });
  const ordered = rows => rows.map(identity).sort((a, b) => a.component.localeCompare(b.component));
  assert.deepEqual(ordered(report.modifiedComponents), ordered(expectedCoverage), 'Native import omitted or added a render/collision layer');
  const current = await inventory(resolve(config.project, 'Content'), { authoring: true });
  assert.deepEqual(Object.keys(current), Object.keys(clone.sourceHashes.Content), 'Native asset inventory changed');
  const changes = Object.keys(current).filter(p => current[p] !== clone.sourceHashes.Content[p]).map(file => ({ file, beforeSha256: clone.sourceHashes.Content[file], afterSha256: current[file] }));
  assert.deepEqual(changes.map(r => r.file).sort(), ['Brezi/Maps/Brezi.umap', ...DATA.map(n => 'Data/' + n)].sort(), 'Only map and declared source data may change');
  for (const name of DATA) assert(current['Data/' + name] === plan.data[name], 'Packaged source data differs');
  assert(current['Brezi/Maps/Brezi.umap'] === report.sourceMapSha256, 'Saved native map changed');
  const result = { schemaVersion: 1, status: 'kitchen-wall-fit-authoring-validated', project: config.project,
    sourceMapPath: resolve(config.project, 'Content/Brezi/Maps/Brezi.umap'), sourceMapSha256: report.sourceMapSha256,
    originalMapSha256: plan.baselineNativeMapSha256, activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000,
    changes, contentHashes: current, declaredKitchenTransforms: report.modifiedComponents.length,
    importReportPath: resolve(config.output, 'kitchen-wall-fit-native-report.json'), importReportSha256: await hashFile(resolve(config.output, 'kitchen-wall-fit-native-report.json')),
    planSha256: report.planSha256, allOriginalMeshMaterialTextureAssetsByteIdentical: true, nativeGameReusedWithoutCompilation: true,
    collisionGeometryUpdatedFromSource: true, islandAndOtherInteriorPreserved: true };
  // Existing generic package/QA readers pin this file by bytes and Content
  // inventory; its explicit status records a geometry change, not visual-only work.
  await save(resolve(config.output, 'visual-authoring-validation.json'), result); return result;
}
export async function packageKitchen(config = configuration()) {
  const validation = await validate(config), clone = await read(resolve(config.output, 'source-clone.json'));
  const runtime = await verifyRuntimeAuthoring(config, clone);
  await access(resolve(config.output, 'package')).then(() => { throw Error('Fresh package required'); }, e => { if (e.code !== 'ENOENT') throw e; });
  const args = ['BuildCookRun', '-project=' + resolve(config.project, 'BreziTwin.uproject'), '-noP4', '-platform=Mac', '-clientconfig=Shipping',
    '-skipbuild', '-cook', '-stage', '-pak', '-package', '-archive', '-archivedirectory=' + resolve(config.output, 'package'), '-unattended', '-utf8output',
    '-xcodebuildoptions=-derivedDataPath "' + resolve(config.output, 'xcode-data') + '" UE_UBT_BINARY_SUBPATH=BreziTwin UE_MAC_EXECUTABLE_NAME=BreziTwin PRODUCT_NAME=BreziTwin EXECUTABLE_NAME=BreziTwin'];
  const log = await run(config, resolve(config.engine, 'Engine/Build/BatchFiles/RunUAT.sh'), args, 'visual-package.log');
  const cook = inspectCookLog(log); assert(cook.status === 'cook-log-validated', 'Cook validation failed'); await save(resolve(config.output, 'cook.json'), cook);
  await validate(config);
  const appPath = resolve(config.output, 'package/Mac/BreziTwin.app');
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', appPath]);
  const entitlements = resolve(config.output, 'branding-entitlements.plist');
  await writeFile(entitlements, (await exec('/usr/bin/codesign', ['--display', '--entitlements', '-', '--xml', appPath])).stdout);
  const nested = resolve(appPath, 'Contents/UE/BreziTwin/Binaries/Mac/BreziTwin.app');
  if (await access(nested).then(() => true, () => false)) {
    const retained = resolve(config.output, 'package-history/redundant-nested-build-product/BreziTwin.app'); await mkdir(dirname(retained), { recursive: true }); await rename(nested, retained);
  }
  assert.deepEqual(inspectStartupEntry(await readFile(resolve(appPath, 'Contents/MacOS/BreziTwin'))).codeSection, runtime.nativeGame.linkedEntry.codeSection, 'Cook changed r7 native code');
  const donor = await read(clone.packageReceiptPath);
  for (const name of ['Dom.icns', 'AppIcon.icns', 'Assets.car']) {
    const source = resolve(clone.installedAppPath, 'Contents/Resources', name); assert(await hashFile(source) === donor.bundle.payloadHashes['Contents/Resources/' + name], 'Branding changed');
    await cp(source, resolve(appPath, 'Contents/Resources', name));
  }
  const plist = resolve(appPath, 'Contents/Info.plist');
  for (const [k, v] of [['CFBundleName', 'Dom'], ['CFBundleDisplayName', 'Dom'], ['CFBundleIconFile', 'Dom.icns']]) await exec('/usr/bin/plutil', ['-replace', k, '-string', v, plist]);
  const p = JSON.parse((await exec('/usr/bin/plutil', ['-convert', 'json', '-o', '-', plist])).stdout);
  if (p.CFBundleIconName !== undefined) await exec('/usr/bin/plutil', ['-remove', 'CFBundleIconName', plist]);
  await exec('/usr/bin/codesign', ['--force', '--sign', '-', '--preserve-metadata=identifier,requirements,flags,runtime', '--entitlements', entitlements, appPath]);
  const provenance = resolve(config.output, 'KitchenWallFitSources.json'); await save(provenance, validation);
  const additionalResources = [...donor.startupEntry.additionalResources,
    { relativePath: 'Contents/Resources/KitchenWallFitSources.json', source: provenance, sha256: await hashFile(provenance) }];
  const startupEntry = await sealStartupEntry({ app: appPath, source: resolve(config.project, 'Source/BreziTwin/BreziStartupEntry.cpp'), output: resolve(config.output, 'startup-seal'), additionalResources });
  const bundle = await verifyPackage(appPath, config.engine); assert.deepEqual(bundle.launch.linkedEntry.codeSection, runtime.nativeGame.linkedEntry.codeSection, 'Signing changed native code');
  const receipt = { schemaVersion: 1, status: 'visual-upgrade-standalone-package-validated', changeKind: 'source-bound-kitchen-wall-fit', createdAt: new Date().toISOString(),
    appPath, project: config.project, engine: config.engine, gameConfiguration: 'Shipping', activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000,
    nativeGameReusedWithoutCompilation: true, unchangedRuntimeSources: true, runtimeSourceDelta: null, nativeGame: runtime.nativeGame, recipeRevision: clone.nativeQualityRecipeRevision,
    baselinePackageReceiptPath: clone.packageReceiptPath, baselinePackageReceiptSha256: clone.packageReceiptSha256,
    baselineSourceMapSha256: validation.originalMapSha256, sourceMapPath: validation.sourceMapPath, sourceMapSha256: validation.sourceMapSha256,
    cloneReceiptSha256: await hashFile(resolve(config.output, 'source-clone.json')), authoringValidationSha256: await hashFile(resolve(config.output, 'visual-authoring-validation.json')),
    importReportPath: validation.importReportPath, importReportSha256: validation.importReportSha256, archiveProcessSha256: await hashFile(resolve(config.output, 'visual-package.log.json')),
    changes: validation.changes, startupEntry, bundle, runtimeVisualVerified: false, performanceAccepted: false, installed: false,
    launchArgs: ['-windowed', '-ResX=1920', '-ResY=1080', '-BreziOutput=retina', '-BreziRenderProfile=full', '-BreziView=interior', '-BreziGameplay'] };
  const receiptPath = resolve(config.output, 'visual-package.json'); await save(receiptPath, receipt);
  await save(resolve(config.output, 'candidate-current.json'), { schemaVersion: 1, status: 'visual-upgrade-candidate-pending-native-validation', appPath,
    packageReceiptPath: receiptPath, packageReceiptSha256: await hashFile(receiptPath), sourceMapSha256: receipt.sourceMapSha256, activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000 });
  return receipt;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [action, source] = process.argv.slice(2), config = configuration();
  let result;
  if (action === 'plan') result = await preparePlan(config, source);
  else if (action === 'import') result = await importKitchen(config);
  else if (action === 'stage-current-geometry') result = await stageCurrentGeometry(config);
  else if (action === 'validate') result = await validate(config);
  else if (action === 'package') result = await packageKitchen(config);
  else throw Error('Use plan <validated-source-export>, import, validate, package');
  console.log(JSON.stringify({ status: result.status, output: config.output, appPath: result.appPath, changedObjects: result.objects?.length, sourceMapSha256: result.sourceMapSha256 }, null, 2));
}
