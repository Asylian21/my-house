import assert from 'node:assert/strict';
import { assertFullSceneReadback } from './dom-performance-qa.mjs';

// Dynamic sampling is verified separately from the fixed manual recipes.
export function assertAutomaticReadback(runtime) {
  assertFullSceneReadback(runtime);
  const state = runtime.gameplayUI?.automaticQuality;
  assert.equal(state?.active, true, 'Automatic controller is not active');
  assert(Number.isInteger(state.screenPercentage) && state.screenPercentage >= 50 && state.screenPercentage <= 83,
    'Automatic primary sampling escaped its quality bounds');
  const lines = Math.round(720 + 360 * (state.screenPercentage - 50) / 33);
  assert.equal(state.renderLines, lines, 'Automatic sampling and render cap disagree');
  assert([0, 1080, 1440].includes(state.outputLines), 'Unexpected temporal output cap');
  assert(Number.isInteger(state.changes) && state.changes >= 0, 'Missing adaptive transition count');
  assert(Number.isFinite(state.smoothedFrameMs) && state.smoothedFrameMs >= 0, 'Missing finite wall-time feedback');
  for (const [name, value] of Object.entries({ 'r.ScreenPercentage': state.screenPercentage,
    'r.ScreenPercentage.MaxResolution': lines, 'r.Brezi.OutputLines': state.outputLines,
    'r.TSR.History.ScreenPercentage': 100, 'r.AntiAliasingMethod': 4,
    'r.DynamicRes.OperationMode': 0, 'r.SecondaryScreenPercentage.GameViewport': 100 }))
    assert.equal(runtime.renderSettings[name], value, 'Automatic actual renderer readback differs: ' + name);
  assert.equal(runtime.presentation?.sceneFillsWindowClient, true, 'Adaptive scene must fill the native window');
  assert.equal(runtime.presentation?.targetMatchesOutputContract, true, 'Adaptive sampling must preserve the selected output');
  if (runtime.presentation?.outputMode === 'retina')
    assert.equal(runtime.presentation?.targetMatchesDrawable, true, 'Adaptive sampling must preserve the native drawable');
  return state;
}
