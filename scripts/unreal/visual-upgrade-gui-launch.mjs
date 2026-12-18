// LaunchServices opens the exact signed bundle; kqueue observes the actual Game.
// open -W's exit code is deliberately never substituted for the Game's exit code.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, resolve } from 'node:path';
import { promisify } from 'node:util';
import { hashFile, ROOT } from './visual-upgrade.mjs';

const exec = promisify(execFile);
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
export function guiLaunchArguments(appPath, args, stdoutPath, stderrPath) {
  assert(isAbsolute(appPath) && appPath.endsWith('.app') && isAbsolute(stdoutPath) && isAbsolute(stderrPath)
    && stdoutPath !== stderrPath && Array.isArray(args) && args.every(arg => typeof arg === 'string'), 'Exact app, arguments and distinct native stream paths required');
  return ['-n', '-W', '-a', appPath, '--stdout', stdoutPath, '--stderr', stderrPath, '--args', ...args];
}
export function nativePidFromEntry(log) {
  const matches = [...String(log).matchAll(/^BreziStartupEntry: pid=(\d+) phase=enter-engine forcedFlags=-LLM,-DetectHitchesWithLLM$/gm)];
  assert(matches.length <= 1, 'Multiple native entry processes were launched');
  if (!matches.length) return null;
  const pid = Number(matches[0][1]); assert(Number.isInteger(pid) && pid > 1, 'Invalid native entry PID'); return pid;
}
export function assertObservedNativeExit(rows, expectedPid) {
  assert(rows.length === 2 && rows[0].status === 'native-process-watch-attached' && rows[1].status === 'native-process-exit-observed', 'Incomplete native process observer proof');
  const [attached, exited] = rows;
  assert(attached.pid === expectedPid && exited.pid === expectedPid && attached.exactExecutablePathVerified === true,
    'Observed process identity differs from actual app entry');
  assert(Number.isInteger(attached.uid) && attached.uid >= 0 && Number.isInteger(attached.startSeconds) && attached.startSeconds > 0
    && Number.isInteger(attached.startMicroseconds) && attached.startMicroseconds >= 0 && attached.startMicroseconds < 1000000, 'Native birth identity is missing');
  assert(exited.kernelExitStatusObserved === true && Number.isInteger(exited.rawWaitStatus)
    && exited.rawWaitStatus >= 0 && exited.rawWaitStatus <= 65535 && typeof exited.timedOut === 'boolean', 'Kernel native exit proof is missing');
  const nativeSignal = exited.rawWaitStatus & 0x7f;
  assert(nativeSignal !== 0x7f && exited.code === (nativeSignal === 0 ? (exited.rawWaitStatus >>> 8) & 0xff : null)
    && exited.signalNumber === (nativeSignal === 0 ? null : nativeSignal), 'Decoded native exit status differs from kernel wait status');
  return exited;
}
export async function prepareProcessObserver(directory) {
  await mkdir(directory, { recursive: true });
  const source = resolve(ROOT, 'scripts/unreal/visual-upgrade-process-watch.c'), executable = resolve(directory, 'native-process-watch');
  const sourceSha256 = await hashFile(source);
  const args = ['clang', '-std=c17', '-O2', '-Wall', '-Wextra', '-Werror', '-arch', 'arm64', '-mmacosx-version-min=14.0', source, '-o', executable];
  const result = await exec('/usr/bin/xcrun', args);
  assert(await hashFile(source) === sourceSha256, 'Process observer source changed during compilation');
  const receipt = { status: 'native-exit-observer-compiled', source, sourceSha256, executable, executableSha256: await hashFile(executable),
    command: '/usr/bin/xcrun', args, stdout: result.stdout, stderr: result.stderr,
    scope: 'PID, exact libproc executable/birth identity and EVFILT_PROC NOTE_EXITSTATUS. No application registration, UI events or renderer operations.' };
  await save(resolve(directory, 'observer-build.json'), receipt); return receipt;
}
async function textFile(file) {
  try {
    const stat = await lstat(file); assert(stat.isFile() && !stat.isSymbolicLink() && stat.size <= 64 * 1024 * 1024, 'Native stream is not a bounded regular file');
    return await readFile(file, 'utf8');
  }
  catch (error) { if (error.code === 'ENOENT') return ''; throw error; }
}
function ownedProcess(command, args, name) {
  const child = spawn(command, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  const chunks = [], errors = []; let byteCount = 0, truncated = false;
  for (const [stream, target] of [[child.stdout, chunks], [child.stderr, errors]]) stream.on('data', chunk => {
    byteCount += chunk.length;
    if (byteCount <= 64 * 1024 * 1024) target.push(chunk); else { truncated = true; child.kill('SIGTERM'); }
  });
  const completed = new Promise((accept, reject) => {
    child.once('error', reject); child.once('close', (code, signal) => accept({ name, pid: child.pid, code, signal, truncated,
      stdout: Buffer.concat(chunks).toString('utf8'), stderr: Buffer.concat(errors).toString('utf8') }));
  });
  // Expose settled state without abandoning the completion promise.
  let settled = false; completed.finally(() => { settled = true; }).catch(() => {});
  return { child, completed, isSettled: () => settled };
}
async function completedWithin(process, milliseconds, label) {
  let timeout;
  try { return await Promise.race([process.completed, new Promise((accept, reject) => {
    timeout = setTimeout(() => reject(Error(label + ' did not finish after the native app exit')), milliseconds);
  })]); }
  finally { clearTimeout(timeout); }
}
const GUI_EVIDENCE_FILES = Object.freeze(['gui-launch.json', 'gui-process-observer.json', 'gui-open-process.json', 'gui-native.stdout.log', 'gui-native.stderr.log']);
export async function validateGuiProcessEvidence(row, observer, launch) {
  assert(row.options.guiLaunch === true && !row.options.offscreen && observer?.status === 'native-exit-observer-compiled', 'GUI native observer receipt required');
  assert(observer.source === resolve(ROOT, 'scripts/unreal/visual-upgrade-process-watch.c')
    && await hashFile(observer.source) === observer.sourceSha256 && await hashFile(observer.executable) === observer.executableSha256, 'GUI native observer provenance changed');
  assert.deepEqual(JSON.parse(await readFile(resolve(dirname(observer.executable), 'observer-build.json'), 'utf8')), observer, 'GUI observer build receipt changed');
  const outcome = row.outcome;
  assert.deepEqual(Object.keys(outcome.nativeGuiEvidenceHashes ?? {}).sort(), [...GUI_EVIDENCE_FILES].sort(), 'GUI native exit evidence is incomplete');
  for (const name of GUI_EVIDENCE_FILES) assert(await hashFile(resolve(row.evidence, name)) === outcome.nativeGuiEvidenceHashes[name], 'GUI native exit evidence bytes changed: ' + name);
  const request = JSON.parse(await readFile(resolve(row.evidence, 'gui-launch.json'), 'utf8'));
  const observed = JSON.parse(await readFile(resolve(row.evidence, 'gui-process-observer.json'), 'utf8'));
  const opened = JSON.parse(await readFile(resolve(row.evidence, 'gui-open-process.json'), 'utf8'));
  const appPath = resolve(dirname(launch.executable), '../..');
  assert(request.command === '/usr/bin/open' && request.appPath === appPath && request.executable === launch.executable
    && request.executableSha256 === launch.executableSha256 && request.startedAt === outcome.startedAt, 'GUI native app request differs from the package');
  assert(request.stdoutPath === resolve(row.sandbox, 'gui-native.stdout.log') && request.stderrPath === resolve(row.sandbox, 'gui-native.stderr.log'), 'GUI native streams escaped this sandbox');
  assert.deepEqual(request.args, guiLaunchArguments(appPath, row.args, request.stdoutPath, request.stderrPath), 'GUI native arguments differ');
  assert(opened.code === 0 && opened.signal === null && !opened.truncated && opened.pid === request.launcherPid
    && observed.code === 0 && observed.signal === null && !observed.truncated && observed.pid !== opened.pid, 'GUI opener/observer did not complete cleanly');
  const events = observed.stdout.trim().split('\n').map(line => JSON.parse(line)), exited = assertObservedNativeExit(events, outcome.pid);
  assert.deepEqual(outcome.nativeBirthIdentity, events[0], 'GUI native birth identity differs');
  assert.deepEqual(outcome.args, row.args, 'GUI outcome arguments differ');
  const birthMillis = events[0].startSeconds * 1000 + events[0].startMicroseconds / 1000;
  assert(birthMillis >= Date.parse(outcome.startedAt) - 1000 && birthMillis <= Date.parse(outcome.endedAt) + 1000, 'GUI native process birth is outside this launch');
  assert(outcome.launchMethod === 'macOS-LaunchServices-open-with-kernel-native-exit-status' && outcome.kernelExitStatusObserved === true
    && outcome.exactNativeExecutablePathVerified === true && outcome.launcherPid === opened.pid && outcome.launcherExitCode === opened.code
    && outcome.observerPid === observed.pid && outcome.pid !== opened.pid && outcome.pid !== observed.pid
    && outcome.rawNativeWaitStatus === exited.rawWaitStatus && outcome.code === exited.code && outcome.timedOut === exited.timedOut
    && outcome.signal === (exited.signalNumber === null ? null : 'SIG' + exited.signalNumber), 'GUI outcome replaced or changed the actual native process exit');
  const stdout = await textFile(resolve(row.evidence, 'gui-native.stdout.log')), stderr = await textFile(resolve(row.evidence, 'gui-native.stderr.log'));
  assert(nativePidFromEntry(stderr) === outcome.pid, 'GUI startup entry PID differs from kernel-observed native PID');
  assert(await textFile(resolve(row.evidence, 'process.log')) === stdout + '\n' + stderr, 'GUI native startup log bytes differ');
  return { status: 'gui-native-process-identity-and-kernel-exit-validated', pid: outcome.pid, launcherPid: opened.pid, observerPid: observed.pid };
}
export async function executeGuiLaunch(launch, args, evidence, row, observer) {
  assert(row.options.guiLaunch === true && !row.options.offscreen, 'LaunchServices QA requires explicit actual onscreen operation');
  assert(await hashFile(observer.source) === observer.sourceSha256 && await hashFile(observer.executable) === observer.executableSha256, 'Native process observer changed');
  const appPath = resolve(dirname(launch.executable), '../..'), stdoutPath = resolve(row.sandbox, 'gui-native.stdout.log'), stderrPath = resolve(row.sandbox, 'gui-native.stderr.log');
  await writeFile(stdoutPath, '', { flag: 'wx' }); await writeFile(stderrPath, '', { flag: 'wx' });
  const commandArgs = guiLaunchArguments(appPath, args, stdoutPath, stderrPath), startedAt = new Date().toISOString();
  const opener = ownedProcess('/usr/bin/open', commandArgs, 'LaunchServices-open-wait');
  const launchRequest = { status: 'gui-native-launch-requested', command: '/usr/bin/open', args: commandArgs, launcherPid: opener.child.pid,
    startedAt, appPath, executable: launch.executable, executableSha256: launch.executableSha256, stdoutPath, stderrPath };
  await save(resolve(evidence, 'gui-launch.json'), launchRequest);
  let pid = null, watcher = null;
  try {
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      pid = nativePidFromEntry(await textFile(stderrPath));
      if (pid) break;
      if (opener.isSettled()) throw Error('LaunchServices ended before a native startup-entry PID was observed');
      await new Promise(accept => setTimeout(accept, 100));
    }
    assert(pid, 'LaunchServices native startup-entry PID was not observed within 120 seconds');
    watcher = ownedProcess(observer.executable, [String(pid), await realpath(launch.executable), '600'], 'native-kqueue-process-observer');
    console.log(JSON.stringify({ event: 'native-gui-pid-observed-during-warmup', pid, launcherPid: opener.child.pid,
      appPath, view: row.view, warmupFrames: row.options.warmupFrames, evidence }));
    // Sample the same process-level metric on both builds, even if an older
    // runtime has no Unreal memory counters. Never sample after native exit.
    const residentKiB = [];
    let sampling = false;
    const timer = setInterval(async () => {
      if (sampling || watcher.isSettled()) return;
      sampling = true;
      try {
        const {stdout} = await exec('/bin/ps', ['-p',String(pid),'-o','rss='],{timeout:1000});
        const kib = Number(stdout);
        if (!watcher.isSettled() && Number.isSafeInteger(kib) && kib > 0) residentKiB.push(kib);
      } catch { /* Exit between observation and ps is normal. */ }
      finally { sampling = false; }
    }, 1000);
    const observed = await watcher.completed.finally(()=>clearInterval(timer));
    await save(resolve(evidence, 'gui-process-observer.json'), observed);
    assert(observed.code === 0 && observed.signal === null && !observed.truncated, 'Native kernel process observer failed');
    const events = observed.stdout.trim().split('\n').map(line => JSON.parse(line));
    const exited = assertObservedNativeExit(events, pid);
    const opened = await completedWithin(opener, 10000, 'LaunchServices wait'); await save(resolve(evidence, 'gui-open-process.json'), opened);
    assert(opened.code === 0 && opened.signal === null && !opened.truncated, 'LaunchServices open/wait failed');
    const nativeStdout = await textFile(stdoutPath), nativeStderr = await textFile(stderrPath);
    await writeFile(resolve(evidence, 'gui-native.stdout.log'), nativeStdout); await writeFile(resolve(evidence, 'gui-native.stderr.log'), nativeStderr);
    assert(nativePidFromEntry(nativeStderr) === pid, 'Native entry PID changed after process completion');
    const outcome = { pid, code: exited.code, signal: exited.signalNumber === null ? null : 'SIG' + exited.signalNumber,
      timedOut: exited.timedOut, truncated: false, startedAt, endedAt: new Date().toISOString(), args,
      launchMethod: 'macOS-LaunchServices-open-with-kernel-native-exit-status', launcherPid: opened.pid,
      launcherExitCode: opened.code, observerPid: observed.pid, kernelExitStatusObserved: true, residentKiB,
      exactNativeExecutablePathVerified: true, nativeBirthIdentity: events[0], rawNativeWaitStatus: exited.rawWaitStatus,
      nativeGuiEvidenceHashes: Object.fromEntries(await Promise.all(GUI_EVIDENCE_FILES.map(async name => [name, await hashFile(resolve(evidence, name))]))) };
    const log = Buffer.from(nativeStdout + '\n' + nativeStderr);
    await writeFile(resolve(evidence, 'process.log'), log); await save(resolve(evidence, 'process.json'), outcome);
    return { outcome, log };
  } catch (error) {
    // The observer owns identity-checked native timeout cleanup. Signalling it
    // asks it to terminate only the exact measured birth identity, never a name.
    if (watcher && !watcher.isSettled()) { watcher.child.kill('SIGTERM'); await watcher.completed; }
    if (!opener.isSettled()) opener.child.kill('SIGTERM');
    await save(resolve(evidence, 'gui-launch-failure.json'), { status: 'gui-native-launch-failed', reason: String(error.stack ?? error), pid,
      startedAt, endedAt: new Date().toISOString(), launcher: await opener.completed });
    throw error;
  }
}
