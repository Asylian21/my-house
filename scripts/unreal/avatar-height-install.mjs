// Explicit installation only. Importing validates nothing and changes no files.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, open, readFile, readdir, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { checkPackage, configuration } from './avatar-height-package.mjs';
import { hashFile, requireNativeIdle, ROOT } from './visual-upgrade.mjs';
import { verifyPackagedPayload } from './package-verify.mjs';

export const AVATAR_INSTALLED_STATUS = 'avatar-height-installed-native-verified';
const exec = promisify(execFile);
const sha = value => createHash('sha256').update(value).digest('hex');
const encode = value => JSON.stringify(value, null, 2) + '\n';
const inside = (parent, file) => { const name = relative(parent, file); return !!name && !name.startsWith('..') && !isAbsolute(name); };
async function absent(file) {
  try { await access(file); throw Error('Preserve the existing installation artifact: ' + file); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
async function atomicWrite(file, value) {
  const temporary = file + '.avatar-' + randomUUID();
  try { await writeFile(temporary, value, { flag: 'wx' }); await rename(temporary, file); }
  finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
}
async function verifyApp(appPath, bundle) {
  await verifyPackagedPayload(appPath, bundle);
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', appPath]);
}
async function historicalSelectors(root) {
  const directory = resolve(root, 'output/unreal'), result = {};
  for (const name of (await readdir(directory)).sort())
    if (name.endsWith('-current.json') && name !== 'dom-app-current.json')
      result[name] = await hashFile(resolve(directory, name));
  return result;
}
async function verifyReview(output, receipt, packageReceiptSha256, reviewPath, expectedSha256) {
  assert(resolve(reviewPath) === resolve(output, 'native-review.json'), 'Use this candidate output native-review.json');
  assert(inside(await realpath(output), await realpath(reviewPath)), 'Native review escaped the candidate output');
  const reviewBytes = await readFile(reviewPath), review = JSON.parse(reviewBytes);
  if (expectedSha256) assert(sha(reviewBytes) === expectedSha256, 'Reviewed native evidence changed');
  assert(review.status === 'avatar-height-native-reviewed' && review.packageReceiptSha256 === packageReceiptSha256
    && review.sourceMapSha256 === receipt.sourceMapSha256, 'Native review does not approve this exact package/map');
  assert(review.activeDesign === 'C/B/B' && review.streetAndRightSetbackMm === 3000, 'Native review changed design/placement');
  assert(review.nativeControlsPassed === true && review.nativeHeightCapturesPassed === true
    && review.originalPixelsReviewed === true, 'Actual native controls, height captures and original image review are required');
  assert(review.userAcceptedCurrentVisualResult === undefined, 'Agent native review cannot claim user visual acceptance');
  assert(Array.isArray(review.evidence) && review.evidence.length > 0, 'Native review must identify its evidence files');
  const seen = new Set(), physicalOutput = await realpath(output);
  for (const reference of review.evidence) {
    assert(typeof reference?.path === 'string' && /^[a-f0-9]{64}$/.test(reference.sha256), 'Invalid native evidence reference');
    const file = resolve(ROOT, reference.path);
    assert(inside(output, file) && inside(physicalOutput, await realpath(file)), 'Native evidence escaped the candidate output');
    assert(file !== resolve(reviewPath) && !seen.has(file), 'Duplicate or self-referencing native evidence');
    seen.add(file);
    assert(await hashFile(file) === reference.sha256, 'Native evidence bytes changed: ' + file);
  }
  return { review, sha256: sha(reviewBytes) };
}

// Installed verification deliberately does not call checkPackage: its donor
// guard refers to the previous selector that this installation has replaced.
export async function verifyInstalledAvatarSelection(root, installed, receipt, bytes) {
  assert(resolve(root) === ROOT && installed.status === AVATAR_INSTALLED_STATUS
    && receipt.status === 'avatar-height-standalone-package-validated', 'Wrong installed avatar receipt policy');
  const output = resolve(receipt.project, '../..');
  assert(inside(resolve(root, 'output/unreal'), output) && receipt.project === resolve(output, 'Project/BreziTwin')
    && installed.packageReceiptPath === resolve(output, 'avatar-package.json')
    && receipt.appPath === resolve(output, 'package/Mac/BreziTwin.app'), 'Installed avatar receipt escaped its candidate output');
  assert(installed.appPath === '/Applications/Dom.app' && installed.activeDesign === 'C/B/B'
    && receipt.activeDesign === 'C/B/B' && installed.streetAndRightSetbackMm === 3000
    && receipt.streetAndRightSetbackMm === 3000, 'Installed avatar target/design differs');
  assert(sha(bytes) === installed.packageReceiptSha256 && installed.sourceMapSha256 === receipt.sourceMapSha256
    && installed.sourceMapPath === receipt.sourceMapPath, 'Installed avatar package/map binding differs');
  assert(receipt.sourceMapPath === resolve(receipt.project, 'Content/Brezi/Maps/Brezi.umap')
    && await hashFile(receipt.sourceMapPath) === receipt.sourceMapSha256, 'Avatar source map changed');
  assert(installed.codeSectionSha256 === receipt.nativeGame.linkedEntry.codeSection.sha256
    && receipt.bundle.launch.linkedEntry.codeSection.sha256 === installed.codeSectionSha256, 'Installed avatar code binding differs');
  assert(/^[a-f0-9]{64}$/.test(installed.nativeReviewSha256), 'Installed native review hash is required');
  assert(installed.performanceAccepted === false && installed.userAcceptedCurrentVisualResult === undefined,
    'Avatar installation must keep performance and user acceptance outside this review');
  await verifyReview(output, receipt, installed.packageReceiptSha256, installed.nativeReviewPath, installed.nativeReviewSha256);
  await verifyApp(installed.appPath, receipt.bundle);
  return { status: 'installed-avatar-selection-native-evidence-validated', performanceAccepted: false };
}

export async function install(config = configuration()) {
  assert(inside(resolve(ROOT, 'output/unreal'), config.output)
    && config.project === resolve(config.output, 'Project/BreziTwin'), 'Use an isolated avatar candidate output');
  const selectorPath = resolve(ROOT, 'output/unreal/dom-app-current.json');
  // Share the existing install lock with visual promotion; never steal a lock.
  const lockPath = resolve(ROOT, 'output/unreal/.dom-visual-installation.lock');
  const lock = await open(lockPath, 'wx');
  try {
    await lock.writeFile(encode({ pid: process.pid, output: config.output, kind: 'avatar-height', createdAt: new Date().toISOString() }));
    await requireNativeIdle();
    const receipt = await checkPackage(config), receiptPath = resolve(config.output, 'avatar-package.json');
    const receiptBytes = await readFile(receiptPath), packageReceiptSha256 = sha(receiptBytes);
    assert.deepEqual(JSON.parse(receiptBytes), receipt, 'Candidate receipt changed during verification');
    const nativeReviewPath = resolve(config.output, 'native-review.json');
    const review = await verifyReview(config.output, receipt, packageReceiptSha256, nativeReviewPath);
    const originalBytes = await readFile(selectorPath), previous = JSON.parse(originalBytes);
    assert(previous.appPath === '/Applications/Dom.app' && previous.activeDesign === 'C/B/B'
      && previous.streetAndRightSetbackMm === 3000
      && ['dom-installed-native-visually-verified', 'dom-visual-upgrade-installed-native-verified', AVATAR_INSTALLED_STATUS].includes(previous.status),
    'Unexpected or unverified existing Dom installation');
    const previousBytes = await readFile(previous.packageReceiptPath);
    assert(sha(previousBytes) === previous.packageReceiptSha256, 'Previous installed package receipt changed');
    const previousReceipt = JSON.parse(previousBytes);
    await verifyApp(previous.appPath, previousReceipt.bundle);
    const preservedSelectorHashes = await historicalSelectors(ROOT);
    const stagedAppPath = '/Applications/Dom-avatar-staging-' + randomUUID() + '.app';
    const rollbackPath = resolve(config.output, 'installation-rollback/Dom.app');
    const retiredCandidatePath = resolve(config.output, 'installation-rollback/avatar-candidate.app');
    const previousSelectorPath = resolve(config.output, 'installation-rollback/current-selection.json');
    const installationPath = resolve(config.output, 'avatar-installation.json');
    for (const file of [stagedAppPath, rollbackPath, retiredCandidatePath, previousSelectorPath, installationPath]) await absent(file);
    await mkdir(dirname(rollbackPath), { recursive: true });
    await exec('/bin/cp', ['-cRp', receipt.appPath, stagedAppPath]);
    await verifyApp(stagedAppPath, receipt.bundle);
    await writeFile(previousSelectorPath, originalBytes, { flag: 'wx' });
    const installation = { schemaVersion: 1, status: AVATAR_INSTALLED_STATUS, installedAt: new Date().toISOString(),
      appPath: '/Applications/Dom.app', appName: 'Dom', activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000,
      packageReceiptPath: receiptPath, packageReceiptSha256, sourceMapPath: receipt.sourceMapPath, sourceMapSha256: receipt.sourceMapSha256,
      codeSectionSha256: receipt.nativeGame.linkedEntry.codeSection.sha256, nativeReviewPath, nativeReviewSha256: review.sha256,
      codeSignature: 'deep-strict-valid', fileCount: receipt.bundle.fileCount, duplicatePackageCopyRetained: true,
      rollbackPath, stagedAppPath, previousSelectorPath, previousSelectorSha256: sha(originalBytes),
      previousPackageReceiptPath: previous.packageReceiptPath, previousPackageReceiptSha256: previous.packageReceiptSha256,
      preservedSelectorHashes, performanceAccepted: false, historicalUserAcceptanceReused: false,
      renderProfile: 'full', renderProfileLabel: 'Plný model', defaultView: 'interior', defaultNavigation: 'walking',
      defaultMouseSensitivity: 1.2, globalSelectorsWritten: true };
    const unchanged = async () => {
      assert(sha(await readFile(selectorPath)) === sha(originalBytes), 'Current selector changed during installation');
      assert.deepEqual(await historicalSelectors(ROOT), preservedSelectorHashes, 'Historical selectors changed during installation');
    };
    await unchanged(); await requireNativeIdle();
    await verifyReview(config.output, receipt, packageReceiptSha256, nativeReviewPath, review.sha256);
    assert(await hashFile(receiptPath) === packageReceiptSha256, 'Candidate receipt changed before replacement');
    let previousMoved = false, candidateMoved = false, published = false;
    const finalBytes = encode(installation);
    await writeFile(installationPath, encode({ ...installation, status: 'avatar-height-installation-prepared', globalSelectorsWritten: false }), { flag: 'wx' });
    try {
      await rename('/Applications/Dom.app', rollbackPath); previousMoved = true;
      await rename(stagedAppPath, '/Applications/Dom.app'); candidateMoved = true;
      await verifyInstalledAvatarSelection(ROOT, installation, receipt, receiptBytes);
      await unchanged(); await requireNativeIdle();
      await atomicWrite(installationPath, finalBytes);
      await atomicWrite(selectorPath, finalBytes); published = true;
      return installation;
    } catch (error) {
      if (candidateMoved) await rename('/Applications/Dom.app', retiredCandidatePath);
      if (previousMoved) await rename(rollbackPath, '/Applications/Dom.app');
      await verifyApp('/Applications/Dom.app', previousReceipt.bundle);
      if (published) {
        assert(sha(await readFile(selectorPath)) === sha(finalBytes), 'Another operation replaced the selector; preserve it for manual recovery');
        await atomicWrite(selectorPath, originalBytes);
      }
      await atomicWrite(installationPath, encode({ ...installation, status: 'avatar-height-installation-failed-original-restored',
        globalSelectorsWritten: false, restoredAt: new Date().toISOString(), error: String(error.stack ?? error) }));
      throw error;
    }
  } finally { await lock.close(); await unlink(lockPath); }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  assert(process.argv.length === 3 && process.argv[2] === 'install', 'Use install with DOM_AVATAR_OUTPUT selecting the reviewed candidate');
  console.log(JSON.stringify(await install(), null, 2));
}
