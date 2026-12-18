import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

test('Adaptive performance and automatic quality preserve GI, reject pauses and hitches, and recover without rapid oscillation', {
  skip: process.platform !== 'darwin',
}, (t) => {
  const directory = mkdtempSync(resolve(tmpdir(), 'brezi-adaptive-quality-'));
  try {
    for (const optimized of [false, true]) {
      const binary = resolve(directory, optimized ? 'adaptive-optimized' : 'adaptive-debug');
      execFileSync('xcrun', ['clang++', '-std=c++17', '-Wall', '-Wextra', '-Werror',
        ...(optimized ? ['-O2', '-DNDEBUG'] : []),
        resolve(import.meta.dirname, 'unreal-adaptive-quality-policy.cpp'), '-o', binary], { timeout: 30000 });
      t.diagnostic(execFileSync(binary, [], { encoding: 'utf8', timeout: 5000 }).trim());
    }
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
