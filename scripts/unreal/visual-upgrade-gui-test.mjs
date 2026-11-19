// CPU-only native process fixture: no app, LaunchServices, editor or renderer.
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify, parseArgs } from 'node:util';
import { assertObservedNativeExit, guiLaunchArguments, nativePidFromEntry, prepareProcessObserver } from './visual-upgrade-gui-launch.mjs';
import { hashFile, ROOT } from './visual-upgrade.mjs';
import { nativeArguments, validateOptions } from './visual-upgrade-qa.mjs';

const execute = promisify(execFile);
const directory = await mkdtemp(join(tmpdir(), 'dom-gui-process-cpu-'));
const targets = new Set(), observers = new Set(), cases = [];
function processChild(executable, args, owner) {
  const child = spawn(executable, args, { stdio: ['ignore', 'pipe', 'pipe'] }); owner.add(child);
  let stdout = '', stderr = '';
  const attached = new Promise((accept, reject) => {
    child.stdout.on('data', bytes => { stdout += bytes; if (stdout.includes('\n')) accept(JSON.parse(stdout.split('\n')[0])); });
    child.once('error', reject); child.once('close', code => { if (!stdout.includes('\n')) reject(Error('Observer exited before attach: ' + code + ' ' + stderr)); });
  });
  attached.catch(() => {});
  child.stderr.on('data', bytes => { stderr += bytes; });
  const completed = new Promise((accept, reject) => {
    child.once('error', reject); child.once('close', (code, signal) => { owner.delete(child); accept({ code, signal, stdout, stderr }); });
  });
  return { child, attached, completed };
}
try {
  assert.equal(process.platform, 'darwin', 'The native process observer fixture requires macOS');
  const source = join(directory, 'target.c'), binary = join(directory, 'cpu-target');
  await writeFile(source, '#include <stdlib.h>\n#include <unistd.h>\nint main(int argc,char **argv){if(argc!=3)return 64;sleep((unsigned)atoi(argv[1]));return atoi(argv[2]);}\n');
  await execute('/usr/bin/xcrun', ['clang', '-std=c17', '-O2', '-Wall', '-Wextra', '-Werror', source, '-o', binary]);
  const canonicalBinary = await realpath(binary);
  const observer = await prepareProcessObserver(join(directory, 'observer'));
  const targetSourceSha256 = await hashFile(source), targetExecutableSha256 = await hashFile(binary);
  async function measuredCase(name, exitCode, action, timeout = '5') {
    const target = processChild(binary, [action ? '20' : '2', String(exitCode)], targets);
    const measured = processChild(observer.executable, [String(target.child.pid), canonicalBinary, timeout], observers);
    const attached = await measured.attached;
    assert.equal(attached.pid, target.child.pid);
    if (action === 'signal-target') target.child.kill('SIGTERM');
    if (action === 'interrupt-observer') measured.child.kill('SIGTERM');
    const result = await measured.completed;
    assert.equal(result.code, 0); assert.equal(result.signal, null);
    const rows = result.stdout.trim().split('\n').map(line => JSON.parse(line));
    const exited = assertObservedNativeExit(rows, target.child.pid), original = await target.completed;
    assert.equal(exited.code, action ? null : exitCode);
    assert.equal(exited.signalNumber, action ? 15 : null);
    assert.equal(exited.timedOut, action === 'timeout' || action === 'interrupt-observer');
    assert.deepEqual({ code: original.code, signal: original.signal }, action ? { code: null, signal: 'SIGTERM' } : { code: exitCode, signal: null });
    cases.push({ name, status: 'passed', actualNativeExit: exited, actualParentObservedExit: { code: original.code, signal: original.signal } });
    return rows;
  }
  const success = await measuredCase('native-sibling-exit-zero', 0);
  await measuredCase('native-sibling-exit-seven', 7);
  await measuredCase('native-sibling-signal-exit', 0, 'signal-target');
  await measuredCase('native-identity-checked-timeout-cleanup', 0, 'timeout', '1');
  await measuredCase('observer-interrupt-cleans-only-observed-native-birth', 0, 'interrupt-observer');
  const mismatchedTarget = processChild(binary, ['20', '0'], targets);
  const rejected = processChild(observer.executable, [String(mismatchedTarget.child.pid), canonicalBinary + '.wrong', '1'], observers);
  assert.equal((await rejected.completed).code, 65);
  assert.equal(mismatchedTarget.child.killed, false); process.kill(mismatchedTarget.child.pid, 0);
  mismatchedTarget.child.kill('SIGTERM'); await mismatchedTarget.completed;
  cases.push({ name: 'wrong-executable-rejected-without-signalling-target', status: 'passed' });
  for (const mutation of [rows => { rows[0].pid++; }, rows => { rows[0].exactExecutablePathVerified = false; }, rows => { rows[1].kernelExitStatusObserved = false; },
    rows => { rows[1].rawWaitStatus = 1792; }, rows => { rows[1].signalNumber = 15; }, rows => { rows[0].startMicroseconds = 1000000; }]) {
    const changed = structuredClone(success); mutation(changed); assert.throws(() => assertObservedNativeExit(changed, success[0].pid));
  }
  cases.push({ name: 'six-mutated-native-exit-proofs-rejected', status: 'passed' });
  const entry = 'BreziStartupEntry: pid=4321 phase=enter-engine forcedFlags=-LLM,-DetectHitchesWithLLM';
  assert.equal(nativePidFromEntry(entry), 4321); assert.equal(nativePidFromEntry(''), null); assert.throws(() => nativePidFromEntry(entry + '\n' + entry));
  assert.deepEqual(guiLaunchArguments('/candidate/Dom.app', ['-BreziView=interior'], '/a', '/b'), ['-n', '-W', '-a', '/candidate/Dom.app', '--stdout', '/a', '--stderr', '/b', '--args', '-BreziView=interior']);
  const options = { views: ['interior'], profile: 'full', mode: 'retina', motion: 'orbit', warmupFrames: 1200, frames: 300, seconds: 20, guiLaunch: true, offscreen: false };
  assert.throws(() => validateOptions({ ...options, offscreen: true }));
  assert(!nativeArguments(options, 'interior', '/sandbox').includes('-RenderOffScreen'));
  cases.push({ name: 'unique-entry-exact-foreground-open-and-onscreen-only-options', status: 'passed' });
  const proof = { status: 'gui-launch-kernel-process-cpu-fixtures-validated', observedAt: new Date().toISOString(), nativeGameRendererStarted: false, guiApplicationStarted: false,
    processObserverSource: observer.source, processObserverSourceSha256: observer.sourceSha256, processObserverExecutableSha256: observer.executableSha256,
    fixtureSourceSha256: targetSourceSha256, fixtureExecutableSha256: targetExecutableSha256, cases,
    scope: 'Real sibling Mach-O processes demonstrate exact executable/uid/birth identity, non-parent kernel exit status, signal/timeout cleanup and negative guards. Does not establish GUI launch, application focus, Metal rendering, visuals or FPS.' };
  const { values } = parseArgs({ options: { output: { type: 'string' } }, allowPositionals: false });
  if (values.output) await writeFile(resolve(ROOT, values.output), JSON.stringify(proof, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify(proof, null, 2));
} finally {
  for (const child of observers) child.kill('SIGTERM');
  for (const child of targets) child.kill('SIGTERM');
  await rm(directory, { recursive: true, force: true });
}
