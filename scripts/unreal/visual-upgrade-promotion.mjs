// Separate visual-upgrade acceptance policy. Importing never mutates or launches.
// Installation clones the validated archive and retains a recoverable old app.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { verifyPackagedPayload } from './package-verify.mjs';
import { assessTiming } from './dom-performance-qa.mjs';
import { checkPackage, configuration, hashFile, requireNativeIdle, ROOT } from './visual-upgrade.mjs';
import { validateGuiProcessEvidence } from './visual-upgrade-gui-launch.mjs';

export const VISUAL_INSTALLED_STATUS = 'dom-visual-upgrade-installed-native-verified';
export const VISUAL_PENDING_STATUS = 'dom-visual-upgrade-installed-awaiting-native-verification';
const VISUAL_INSTALLING_STATUS = 'dom-visual-upgrade-installation-in-progress';
export const VISUAL_NATIVE_ACCEPTANCE_STATUS = 'visual-upgrade-candidate-native-accepted';
const exec = promisify(execFile);
const sha = value => createHash('sha256').update(value).digest('hex');
const inside = (parent, file) => { const name = relative(parent, file); return name && !name.startsWith('..') && !isAbsolute(name); };
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const bytes = value => JSON.stringify(value, null, 2) + '\n';
async function exists(file) {
  try { await access(file); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}
async function absent(file) {
  try { await access(file); throw Error('Refusing to replace an existing installation artifact: ' + file); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
async function atomicWrite(file, value) {
  const temporary = file + '.visual-' + randomUUID();
  try { await writeFile(temporary, value, { flag: 'wx' }); await rename(temporary, file); }
  finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
}
async function exclusive(config, action) {
  const lockPath = resolve(ROOT, 'output/unreal/.dom-visual-installation.lock');
  let lock;
  try { lock = await open(lockPath, 'wx'); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const lockSha256 = await hashFile(lockPath), previous = await read(lockPath);
    assert(Number.isInteger(previous.pid) && previous.pid > 0, 'Existing installation lock has no valid owner');
    let running = true;
    try { process.kill(previous.pid, 0); }
    catch (error) { if (error.code === 'ESRCH') running = false; else throw error; }
    assert(!running, 'Another installation operation is active with PID ' + previous.pid);
    assert(await hashFile(lockPath) === lockSha256, 'Installation lock changed during recovery');
    await rename(lockPath, resolve(config.output, 'interrupted-installation-lock-' + randomUUID() + '.json'));
    lock = await open(lockPath, 'wx');
  }
  try { await lock.writeFile(bytes({ pid: process.pid, output: config.output, createdAt: new Date().toISOString() })); return await action(); }
  finally { await lock.close(); await unlink(lockPath); }
}
async function verifyApp(appPath, bundle) {
  await verifyPackagedPayload(appPath, bundle);
  await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', appPath]);
}
async function preservedSelectorHashes() {
  const result = {};
  for (const name of ['exterior-final-current.json', 'model-refresh-current.json']) {
    const file = resolve(ROOT, 'output/unreal', name);
    try { result[file] = await hashFile(file); }
    catch (error) { if (error.code !== 'ENOENT') throw error; result[file] = null; }
  }
  return result;
}
async function assertSelectorsUnchanged(plan) {
  assert(await hashFile(plan.currentSelectorPath) === plan.currentSelectorSha256, 'Existing Dom selector changed during installation');
  assert.deepEqual(await preservedSelectorHashes(), plan.preservedSelectorHashes, 'Historical/model-refresh selectors changed during installation');
}

export function assertNativeVisualReview(review, receipt, packageReceiptSha256) {
  assert(review.status === VISUAL_NATIVE_ACCEPTANCE_STATUS, 'No native visual-upgrade acceptance report');
  assert(review.reviewAuthority === 'agent-reviewed-within-user-authorized-visual-upgrade', 'Visual upgrade must retain its actual acceptance authority');
  assert(review.packageReceiptSha256 === packageReceiptSha256 && review.sourceMapSha256 === receipt.sourceMapSha256, 'Review does not approve this exact package/map');
  assert(review.activeDesign === 'C/B/B' && review.streetAndRightSetbackMm === 3000, 'Review changed architectural selection/placement');
  assert(review.nativeVisualReviewPassed === true && review.nativeStartupAndControlsPassed === true, 'Actual native visual/startup/control acceptance is incomplete');
  assert(review.nativeImagePixelsEdited === false, 'Native acceptance requires original unedited image pixels');
  assert(review.userAcceptedCurrentVisualResult === undefined, 'New agent review cannot claim historical user visual acceptance');
  assert(Array.isArray(review.nativeCaptureSuites) && review.nativeCaptureSuites.length > 0, 'Receipt-bound native capture suites required');
  assert(review.imageReview && review.interactiveReview, 'Image inspection and interactive native review evidence required');
  assert(typeof review.performanceAccepted === 'boolean', 'Performance evidence must have an explicit separate acceptance state');
}
async function boundJson(reference, output, label) {
  assert(reference && typeof reference.path === 'string' && /^[a-f0-9]{64}$/.test(reference.sha256), 'Invalid ' + label + ' reference');
  const file = resolve(ROOT, reference.path); assert(inside(output, file), label + ' must be inside this visual output');
  assert(await hashFile(file) === reference.sha256, label + ' bytes changed');
  return read(file);
}
export async function validateNativeVisualReview(receipt, packageReceiptSha256, reviewPath, output) {
  assert(inside(output, resolve(reviewPath)), 'Native candidate review escaped this visual output');
  const review = await read(reviewPath); assertNativeVisualReview(review, receipt, packageReceiptSha256);
  const captures = [], seen = new Set(); let focusedMotionEvidence = false;
  for (const reference of review.nativeCaptureSuites) {
    const suite = await boundJson(reference, output, 'Native capture suite');
    assert(suite.status === 'visual-native-capture-suite-validated-awaiting-image-review'
      && suite.receiptSha256 === packageReceiptSha256 && suite.sourceMapSha256 === receipt.sourceMapSha256, 'Capture suite belongs to another package or incomplete run');
    assert(suite.cases.length === suite.options.views.length && suite.cases.length > 0, 'Native suite coverage is incomplete');
    for (const row of suite.cases) {
      assert(['native-capture-and-focused-timing-validated', 'native-offscreen-capture-validated-diagnostic-only'].includes(row.status), 'Rejected native capture cannot be promoted');
      assert(row.outcome.code === 0 && row.outcome.signal === null && !row.outcome.timedOut && !row.outcome.truncated, 'Native capture process did not exit cleanly');
      assert(inside(output, resolve(row.evidence)) && inside(resolve(row.evidence), resolve(row.screenshotPath)), 'Native capture evidence escaped this output');
      assert(row.screenshotSha256 === await hashFile(row.screenshotPath), 'Reviewed image bytes changed');
      assert(row.runtimeReportSha256 === await hashFile(resolve(row.evidence, 'runtime.json')), 'Reviewed native runtime bytes changed');
      const runtime = await read(resolve(row.evidence, 'runtime.json'));
      const process = await read(resolve(row.evidence, 'process.json'));
      assert.deepEqual(row.outcome, process, 'Native capture process evidence differs');
      if (suite.options.guiLaunch || row.options.guiLaunch) {
        assert(suite.options.guiLaunch === true && row.options.guiLaunch === true, 'GUI launch selection differs within the suite');
        assert(inside(output, resolve(suite.session)) && inside(suite.session, suite.processObserver?.executable ?? ''), 'GUI native observer escaped the suite');
        const launch = { ...receipt.bundle.launch, executable: resolve(suite.appPath, receipt.bundle.launch.entryFile) };
        assert.deepEqual(row.guiNativeProcess, await validateGuiProcessEvidence(row, suite.processObserver, launch), 'GUI native process validation differs');
      } else assert(!row.outcome.launchMethod && !row.outcome.nativeGuiEvidenceHashes, 'Unselected GUI native process proof');
      assert(runtime.processId === row.outcome.pid && runtime.status === 'capture-complete' && runtime.rhi === 'Metal'
        && runtime.buildConfiguration === 'Shipping', 'Native runtime process/renderer identity differs');
      assert(Date.parse(runtime.recordedAtUtc) >= Date.parse(process.startedAt) - 1000
        && Date.parse(runtime.recordedAtUtc) <= Date.parse(process.endedAt) + 1000, 'Native runtime report is stale');
      const timing = assessTiming(runtime, { offscreen: !!row.options.offscreen, motion: row.options.motion });
      assert(row.focused === timing.focused && row.eligibleForPerformanceAcceptance === timing.eligibleForPerformanceAcceptance, 'Recorded timing acceptance differs from actual native focus/motion evidence');
      const key = row.screenshotSha256; if (!seen.has(key)) { seen.add(key); captures.push({ view: row.view, sha256: key }); }
      if (row.options.motion !== 'static' && row.eligibleForPerformanceAcceptance === true && row.focused === true) focusedMotionEvidence = true;
    }
  }
  const views = new Set(captures.map(row => row.view));
  assert(views.has('interior') && views.has('street') && views.has('terrace'), 'Visual promotion requires interior, street and terrace coverage');
  const imageReview = await boundJson(review.imageReview, output, 'Independent image review');
  assert(imageReview.packageReceiptSha256 === packageReceiptSha256 && imageReview.sourceMapSha256 === receipt.sourceMapSha256
    && imageReview.nativeVisualReviewPassed === true && imageReview.nativeImagePixelsEdited === false, 'Independent image review binding or visual result differs');
  assert(Array.isArray(imageReview.reviewedCaptureHashes), 'Image review must identify the exact inspected native images');
  for (const capture of captures) assert(imageReview.reviewedCaptureHashes.includes(capture.sha256), 'An original native capture has not been visually reviewed');
  const interactive = await boundJson(review.interactiveReview, output, 'Native interactive review');
  assert(interactive.packageReceiptSha256 === packageReceiptSha256 && interactive.sourceMapSha256 === receipt.sourceMapSha256
    && interactive.nativeStartupAndControlsPassed === true, 'Native interactive review lacks exact candidate/startup/control proof');
  assert([receipt.appPath, receipt.archiveAppPath, '/Applications/Dom.app'].includes(interactive.appPath), 'Interactive review observed an unrelated application');
  if (review.performanceAccepted) assert(focusedMotionEvidence, 'Performance acceptance requires a focused onscreen moving-camera suite');
  return { review, reviewPath, reviewSha256: await hashFile(reviewPath), captures, focusedMotionEvidence,
    authority: review.reviewAuthority, historicalUserAcceptanceReused: false };
}
export async function buildInstallationPlan(reviewPath, config = configuration()) {
  await absent(resolve(config.output, 'visual-installation.json'));
  const receipt = await checkPackage(config), receiptPath = resolve(config.output, 'visual-package.json');
  const packageReceiptSha256 = await hashFile(receiptPath);
  const acceptance = await validateNativeVisualReview(receipt, packageReceiptSha256, resolve(ROOT, reviewPath), config.output);
  assert(inside(config.output, acceptance.reviewPath), 'Candidate native review must be inside this visual output');
  const currentPath = resolve(ROOT, 'output/unreal/dom-app-current.json'), currentBytes = await readFile(currentPath), current = JSON.parse(currentBytes);
  assert(current.appPath === '/Applications/Dom.app' && ['dom-installed-native-visually-verified', VISUAL_INSTALLED_STATUS, 'avatar-height-installed-native-verified'].includes(current.status)
    && current.activeDesign === 'C/B/B' && current.streetAndRightSetbackMm === 3000, 'Unexpected or unverified existing Dom installation');
  const previousPackageBytes = await readFile(current.packageReceiptPath);
  assert(sha(previousPackageBytes) === current.packageReceiptSha256, 'Current installed receipt changed');
  if (current.status === 'avatar-height-installed-native-verified') {
    const { verifyInstalledAvatarSelection } = await import('./avatar-height-install.mjs');
    await verifyInstalledAvatarSelection(ROOT, current, JSON.parse(previousPackageBytes), previousPackageBytes);
  }
  const plan = { schemaVersion: 1, status: 'visual-upgrade-installation-plan-validated', generatedAt: new Date().toISOString(),
    sourceAppPath: receipt.appPath, destinationAppPath: '/Applications/Dom.app',
    stagedAppPath: resolve(config.output, 'installation-pending/Dom.app'),
    rollbackPath: resolve(config.output, 'installation-rollback/Dom.app'),
    retiredCandidatePath: resolve(config.output, 'installation-rollback/visual-candidate.app'),
    preserveCurrentSelectorPath: resolve(config.output, 'installation-rollback/current-selection.json'),
    currentSelectorPath: currentPath, currentSelectorSha256: sha(currentBytes),
    previousPackageReceiptPath: current.packageReceiptPath, previousPackageReceiptSha256: current.packageReceiptSha256,
    preservedSelectorHashes: await preservedSelectorHashes(),
    packageReceiptPath: receiptPath, packageReceiptSha256, sourceMapPath: receipt.sourceMapPath, sourceMapSha256: receipt.sourceMapSha256,
    nativeReviewPath: acceptance.reviewPath, nativeReviewSha256: acceptance.reviewSha256,
    expectedFinalInstalledStatus: VISUAL_INSTALLED_STATUS, requiredInstalledNativeReviewStatus: 'visual-upgrade-installed-native-accepted',
    approvalAuthority: acceptance.authority, performanceAccepted: acceptance.review.performanceAccepted,
    originalExteriorSelectorMustRemainUnchanged: true, historicalUserAcceptanceReused: false,
    plannedSequence: [
      'Require idle native app and reverify current/candidate payloads and deep-strict signatures.',
      'APFS-clone the candidate into installation-pending; retain the validated archive unchanged.',
      'Preserve current selector bytes and write a recoverable journal before renaming current Dom.app into rollback.',
      'Move the verified clone into /Applications/Dom.app and validate identical complete payload and signature.',
      'Write a local pending installation receipt; do not promote global selectors yet.',
      'Verify the actual installed app startup and controls with this exact package/map binding.',
      'Atomically publish the new separate visual installed status and native review references; preserve old exterior selection.',
      'On a mutation failure restore the original application and selector bytes from rollback.'
    ], installed: false, globalSelectorsWritten: false };
  await writeFile(resolve(config.output, 'visual-installation-plan.json'), JSON.stringify(plan, null, 2) + '\n');
  return plan;
}
export function assertInstalledNativeReview(review, receipt, packageReceiptSha256) {
  assert(review.status === 'visual-upgrade-installed-native-accepted' && review.appPath === '/Applications/Dom.app'
    && review.packageReceiptSha256 === packageReceiptSha256 && review.sourceMapSha256 === receipt.sourceMapSha256,
  'Actual installed native review must bind this exact application/package/map');
  assert(review.nativeStartupAndControlsPassed === true && Number.isInteger(review.nativeProcessId) && review.nativeProcessId > 0,
    'Actual installed process/startup/control acceptance is missing');
  assert(review.reviewAuthority === 'agent-reviewed-within-user-authorized-visual-upgrade'
    && review.userAcceptedCurrentVisualResult === undefined, 'Installed review must retain its actual review authority');
  assert(review.activeDesign === 'C/B/B' && review.streetAndRightSetbackMm === 3000, 'Installed design/placement review differs');
  assert(Number.isFinite(Date.parse(review.observedAt)), 'Installed native observation time required');
}
export async function installVisualCandidate(reviewPath, config = configuration()) {
  return exclusive(config, async () => {
    await requireNativeIdle();
    const plan = await buildInstallationPlan(reviewPath, config);
    const receipt = await checkPackage(config);
    const originalBytes = await readFile(plan.currentSelectorPath);
    const previous = await read(plan.previousPackageReceiptPath);
    assert(await hashFile(plan.previousPackageReceiptPath) === plan.previousPackageReceiptSha256, 'Old installed package receipt changed');
    await verifyApp(plan.destinationAppPath, previous.bundle);
    for (const file of [plan.rollbackPath, plan.stagedAppPath, plan.retiredCandidatePath, plan.preserveCurrentSelectorPath,
      resolve(config.output, 'visual-installation.json')]) await absent(file);
    await mkdir(dirname(plan.stagedAppPath), { recursive: true });
    await mkdir(dirname(plan.rollbackPath), { recursive: true });
    await exec('/bin/cp', ['-cRp', plan.sourceAppPath, plan.stagedAppPath]);
    await verifyApp(plan.stagedAppPath, receipt.bundle);
    await writeFile(plan.preserveCurrentSelectorPath, originalBytes, { flag: 'wx' });
    await assertSelectorsUnchanged(plan); await requireNativeIdle();
    const installationPath = resolve(config.output, 'visual-installation.json');
    const installation = { schemaVersion: 1, status: VISUAL_INSTALLING_STATUS, phase: 'replacement-prepared', installedAt: new Date().toISOString(),
      appPath: plan.destinationAppPath, appName: 'Dom', activeDesign: 'C/B/B', streetAndRightSetbackMm: 3000,
      packageReceiptPath: plan.packageReceiptPath, packageReceiptSha256: plan.packageReceiptSha256,
      sourceMapPath: plan.sourceMapPath, sourceMapSha256: plan.sourceMapSha256,
      nativeReviewPath: plan.nativeReviewPath, nativeReviewSha256: plan.nativeReviewSha256,
      reviewAuthority: plan.approvalAuthority, performanceAccepted: plan.performanceAccepted,
      codeSignature: 'deep-strict-valid', duplicatePackageCopyRetained: true, globalSelectorsWritten: false,
      installationPlanPath: resolve(config.output, 'visual-installation-plan.json'),
      installationPlanSha256: await hashFile(resolve(config.output, 'visual-installation-plan.json')),
      rollbackPath: plan.rollbackPath, previousPackageReceiptSha256: plan.previousPackageReceiptSha256,
      scope: 'Candidate archive retained. Actual installed native acceptance is required before publishing the separate installed status.' };
    // Journal before either rename; rollback infers interrupted progress from the
    // measured app locations rather than relying on the last checkpoint alone.
    await writeFile(installationPath, bytes(installation), { flag: 'wx' });
    let previousMoved = false, candidateMoved = false;
    try {
      await rename(plan.destinationAppPath, plan.rollbackPath); previousMoved = true;
      installation.phase = 'original-retained'; await atomicWrite(installationPath, bytes(installation));
      await rename(plan.stagedAppPath, plan.destinationAppPath); candidateMoved = true;
      installation.phase = 'candidate-installed'; await atomicWrite(installationPath, bytes(installation));
      await verifyApp(plan.destinationAppPath, receipt.bundle);
      await assertSelectorsUnchanged(plan);
      installation.status = VISUAL_PENDING_STATUS; installation.phase = 'installed-payload-validated';
      await atomicWrite(installationPath, bytes(installation));
      return installation;
    } catch (error) {
      if (candidateMoved) await rename(plan.destinationAppPath, plan.retiredCandidatePath);
      if (previousMoved) await rename(plan.rollbackPath, plan.destinationAppPath);
      await verifyApp(plan.destinationAppPath, previous.bundle);
      await assertSelectorsUnchanged(plan);
      await atomicWrite(installationPath, bytes({ ...installation, status: 'visual-installation-failed-original-restored',
        restoredAt: new Date().toISOString(), reason: String(error.stack ?? error) }));
      await writeFile(resolve(config.output, 'visual-installation-failure.json'), bytes({ status: 'visual-installation-failed-original-restored',
        recordedAt: new Date().toISOString(), reason: String(error.stack ?? error), plan }));
      throw error;
    }
  });
}
export async function promoteInstalledVisual(installedReviewPath, config = configuration()) {
  return exclusive(config, async () => {
    await requireNativeIdle();
    const installationPath = resolve(config.output, 'visual-installation.json'), installation = await read(installationPath);
    assert(installation.status === VISUAL_PENDING_STATUS, 'Only a pending installed candidate may be promoted');
    const plan = await read(installation.installationPlanPath);
    assert(await hashFile(installation.installationPlanPath) === installation.installationPlanSha256, 'Installation plan changed');
    await assertSelectorsUnchanged(plan);
    const receipt = await checkPackage(config, { installed: true });
    const nativeReview = await validateNativeVisualReview(receipt, installation.packageReceiptSha256, installation.nativeReviewPath, config.output);
    assert(nativeReview.reviewSha256 === installation.nativeReviewSha256, 'Candidate native acceptance changed');
    const reviewPath = resolve(ROOT, installedReviewPath); assert(inside(config.output, reviewPath), 'Installed review must stay inside this output');
    const review = await read(reviewPath); assertInstalledNativeReview(review, receipt, installation.packageReceiptSha256);
    assert(Date.parse(review.observedAt) >= Date.parse(installation.installedAt), 'Installed observation predates this actual installation');
    const final = { ...installation, status: VISUAL_INSTALLED_STATUS, verifiedAt: new Date().toISOString(), globalSelectorsWritten: true,
      renderProfile: receipt.defaultRenderProfile ?? 'full', renderProfileLabel: receipt.defaultRenderProfile === 'automatic' ? 'Automaticky' : 'Plný model',
      defaultView: 'interior', defaultNavigation: 'walking', defaultMouseSensitivity: receipt.defaultMouseSensitivity ?? 1.2,
      installedNativeReviewPath: reviewPath, installedNativeReviewSha256: await hashFile(reviewPath),
      historicalUserAcceptanceReused: false, fileCount: receipt.bundle.fileCount,
      scope: 'Actual agent native visual and installed startup/control review within the authorized visual-upgrade goal. Historical user acceptance remains on its unchanged selector.' };
    await verifyInstalledVisualSelection(ROOT, final, receipt, await readFile(final.packageReceiptPath));
    await assertSelectorsUnchanged(plan); await requireNativeIdle();
    const selectionBytes = bytes(final);
    await atomicWrite(plan.currentSelectorPath, selectionBytes);
    try { await atomicWrite(installationPath, selectionBytes); }
    catch (error) { await atomicWrite(plan.currentSelectorPath, await readFile(plan.preserveCurrentSelectorPath)); throw error; }
    return final;
  });
}
export async function rollbackVisualInstallation(config = configuration()) {
  return exclusive(config, async () => {
    await requireNativeIdle();
    const installationPath = resolve(config.output, 'visual-installation.json'), installation = await read(installationPath);
    assert([VISUAL_INSTALLING_STATUS, VISUAL_PENDING_STATUS, VISUAL_INSTALLED_STATUS].includes(installation.status), 'No interrupted, pending or promoted visual installation to restore');
    const plan = await read(installation.installationPlanPath);
    assert(await hashFile(installation.installationPlanPath) === installation.installationPlanSha256, 'Installation plan changed');
    const currentBytes = await readFile(plan.currentSelectorPath), current = JSON.parse(currentBytes);
    const ownPromoted = current.status === VISUAL_INSTALLED_STATUS && current.packageReceiptSha256 === installation.packageReceiptSha256
      && current.packageReceiptPath === installation.packageReceiptPath && current.sourceMapSha256 === installation.sourceMapSha256
      && current.installedAt === installation.installedAt && current.nativeReviewSha256 === installation.nativeReviewSha256;
    assert(sha(currentBytes) === plan.currentSelectorSha256 || ownPromoted,
      'Another operation changed the global selector; rollback will not overwrite it');
    assert.deepEqual(await preservedSelectorHashes(), plan.preservedSelectorHashes, 'Historical selectors changed since installation');
    const originalBytes = await readFile(plan.preserveCurrentSelectorPath);
    assert(sha(originalBytes) === plan.currentSelectorSha256, 'Original selector backup changed');
    const previous = await read(plan.previousPackageReceiptPath);
    assert(await hashFile(plan.previousPackageReceiptPath) === plan.previousPackageReceiptSha256, 'Original package receipt changed');
    if (await exists(plan.rollbackPath)) {
      await verifyApp(plan.rollbackPath, previous.bundle);
      const receipt = await checkPackage(config); // Unchanged archive is retained.
      const destinationExists = await exists(plan.destinationAppPath);
      if (destinationExists) {
        await verifyApp(plan.destinationAppPath, receipt.bundle);
        await absent(plan.retiredCandidatePath);
        await rename(plan.destinationAppPath, plan.retiredCandidatePath);
      }
      try { await rename(plan.rollbackPath, plan.destinationAppPath); }
      catch (error) { if (destinationExists) await rename(plan.retiredCandidatePath, plan.destinationAppPath); throw error; }
    }
    await verifyApp(plan.destinationAppPath, previous.bundle);
    await atomicWrite(plan.currentSelectorPath, originalBytes);
    const result = { ...installation, status: 'visual-installation-rolled-back-original-restored', restoredAt: new Date().toISOString(),
      retiredCandidatePath: plan.retiredCandidatePath, restoredSelectorSha256: sha(originalBytes), globalSelectorsWritten: false };
    await atomicWrite(installationPath, bytes(result)); return result;
  });
}
// Called only for the new status; historical final-exterior guards stay separate.
export async function verifyInstalledVisualSelection(root, installed, packaged, packageBytes) {
  assert(installed.status === VISUAL_INSTALLED_STATUS && packaged.status === 'visual-upgrade-standalone-package-validated', 'Wrong installed visual receipt policy');
  assert(installed.appPath === '/Applications/Dom.app' && installed.activeDesign === 'C/B/B'
    && installed.streetAndRightSetbackMm === 3000, 'Installed visual target/design differs');
  const packageReceiptSha256 = sha(packageBytes);
  assert(packageReceiptSha256 === installed.packageReceiptSha256 && packaged.sourceMapSha256 === installed.sourceMapSha256, 'Installed visual package/map binding differs');
  const output = resolve(packaged.project, '../..');
  assert(root === ROOT && inside(resolve(root, 'output/unreal'), output)
    && installed.packageReceiptPath === resolve(output, 'visual-package.json'), 'Installed visual receipt escaped its measured output');
  assert(packaged.sourceMapPath === resolve(packaged.project, 'Content/Brezi/Maps/Brezi.umap')
    && await hashFile(packaged.sourceMapPath) === packaged.sourceMapSha256, 'Current visual source map changed');
  assert(await hashFile(installed.nativeReviewPath) === installed.nativeReviewSha256, 'Candidate native review changed');
  const acceptance = await validateNativeVisualReview(packaged, packageReceiptSha256, installed.nativeReviewPath, output);
  const installedNative = await boundJson({ path: installed.installedNativeReviewPath, sha256: installed.installedNativeReviewSha256 }, output, 'Installed native review');
  assertInstalledNativeReview(installedNative, packaged, packageReceiptSha256);
  assert(Date.parse(installedNative.observedAt) >= Date.parse(installed.installedAt), 'Installed native observation is stale');
  await checkPackage({ output, project: packaged.project, engine: packaged.engine }, { installed: true });
  assert(installed.userAcceptedCurrentVisualResult === undefined, 'Installed visual status may not invent user visual acceptance');
  return { status: 'installed-visual-selection-native-evidence-validated', authority: acceptance.authority,
    performanceAccepted: acceptance.review.performanceAccepted, historicalUserAcceptanceReused: false };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [action, reviewPath, ...extra] = process.argv.slice(2);
  assert(!extra.length && ['plan', 'install', 'promote', 'rollback'].includes(action)
    && (action === 'rollback' ? !reviewPath : !!reviewPath), 'Use plan|install <candidate-review.json> | promote <installed-review.json> | rollback');
  const result = action === 'plan' ? await buildInstallationPlan(reviewPath) : action === 'install' ? await installVisualCandidate(reviewPath)
    : action === 'promote' ? await promoteInstalledVisual(reviewPath) : await rollbackVisualInstallation();
  console.log(JSON.stringify(result, null, 2));
}
