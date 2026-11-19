import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePerformanceSourceFiles, performanceSourceSnapshot, patchPerformanceGameUserSettings } from '../scripts/unreal/performance-runtime-repair.mjs';

const before = '1'.repeat(64), after = '2'.repeat(64);

test('only explicitly named runtime sources enter the staged snapshot', () => {
  const original = { 'BreziTwin/BreziPawn.cpp': before, 'BreziTwin/BreziDoors.cpp': before };
  const result = performanceSourceSnapshot(original, ['BreziPawn.cpp'], { 'BreziTwin/BreziPawn.cpp': after });
  assert.deepEqual(result.expectedSourceHashes, { ...original, 'BreziTwin/BreziPawn.cpp': after });
  assert.deepEqual(result.changes, [{ file: 'Source/BreziTwin/BreziPawn.cpp', beforeSha256: before, afterSha256: after }]);
  assert.equal(original['BreziTwin/BreziPawn.cpp'], before);
});

test('new policy headers retain an explicit missing predecessor', () => {
  const result = performanceSourceSnapshot({}, ['BreziFrameBudgetPolicy.h'], { 'BreziTwin/BreziFrameBudgetPolicy.h': after });
  assert.equal(result.changes[0].beforeSha256, null);
  assert.equal(result.expectedSourceHashes['BreziTwin/BreziFrameBudgetPolicy.h'], after);
});

test('path escapes, configuration, undeclared sources and duplicate aliases fail', () => {
  for (const value of ['../Config/DefaultEngine.ini', '/tmp/BreziPawn.cpp', 'BreziTwin/../BreziPawn.cpp', 'BreziTwin.Build.cs'])
    assert.throws(() => normalizePerformanceSourceFiles([value]), /Only declared/);
  assert.throws(() => normalizePerformanceSourceFiles(['BreziPawn.cpp', 'BreziTwin/BreziPawn.cpp']), /Duplicate/);
  assert.throws(() => performanceSourceSnapshot({}, ['BreziPawn.cpp'], { 'BreziTwin/BreziPawn.cpp': after, 'BreziTwin/BreziDoors.cpp': after }), /exceeds/);
  assert.throws(() => performanceSourceSnapshot({}, ['BreziPawn.cpp'], { 'BreziTwin/BreziPawn.cpp': 'invalid' }), /SHA256/);
});

test('a revision must change code and source ordering is stable', () => {
  assert.throws(() => performanceSourceSnapshot({ 'BreziTwin/BreziPawn.cpp': before }, ['BreziPawn.cpp'], { 'BreziTwin/BreziPawn.cpp': before }), /No performance/);
  assert.deepEqual(normalizePerformanceSourceFiles(['BreziPawn.cpp', 'BreziDoors.cpp']), ['BreziTwin/BreziDoors.cpp', 'BreziTwin/BreziPawn.cpp']);
});

test('automatic default changes only its exact inherited key and preserves all display settings', () => {
  for (const newline of ['\n', '\r\n']) {
    const original = ['[/Script/Engine.GameUserSettings]', 'ResolutionSizeX=1920', 'ResolutionSizeY=1080', '',
      '[Brezi.RenderQuality]', 'ProfileV1=cinematic', '', '[Other]', 'ProfileV1=full', ''].join(newline);
    assert.equal(patchPerformanceGameUserSettings(original), original.replace('ProfileV1=cinematic', 'ProfileV1=automatic'));
  }
});

test('ambiguous or missing default profiles are rejected before staging', () => {
  for (const original of ['[Other]\nProfileV1=cinematic\n', '[Brezi.RenderQuality]\n',
    '[Brezi.RenderQuality]\nProfileV1=cinematic\nProfileV1=full\n',
    '[Brezi.RenderQuality]\nProfileV1=cinematic\n[Brezi.RenderQuality]\nProfileV1=full\n'])
    assert.throws(() => patchPerformanceGameUserSettings(original), /Exactly one/);
});
