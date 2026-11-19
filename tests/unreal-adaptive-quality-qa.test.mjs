import test from 'node:test';
import assert from 'node:assert/strict';
import { assertAutomaticReadback } from '../scripts/unreal/adaptive-quality-qa.mjs';

function runtime() {
  return { gameplayUI: { automaticQuality: { active: true, screenPercentage: 68, renderLines: 916,
    outputLines: 0, changes: 3, smoothedFrameMs: 31 } },
  renderSettings: { 'foliage.DensityScale': 1, 'sg.FoliageQuality': 3, 'r.Brezi.DoubleGlass': 1,
    'r.Brezi.LocalLightShadows': 1, 'r.Brezi.DetailLighting': 0, 'r.ScreenPercentage': 68,
    'r.ScreenPercentage.MaxResolution': 916, 'r.Brezi.OutputLines': 0, 'r.TSR.History.ScreenPercentage': 100,
    'r.AntiAliasingMethod': 4, 'r.DynamicRes.OperationMode': 0, 'r.SecondaryScreenPercentage.GameViewport': 100 },
  doubleGlass: Array.from({ length: 19 }, () => ({ configured: true, enabled: true, ior: 1.52 })),
  detailLightingState: [{ managedDetail: true, authoredFlagsCaptured: true, instanceCount: 1,
    qualityEnabled: false, castShadow: false, authoredCastShadow: false,
    visibleInRayTracing: false, authoredVisibleInRayTracing: false,
    affectDistanceFieldLighting: false, authoredAffectDistanceFieldLighting: false }],
  presentation: { outputMode: 'retina', targetMatchesOutputContract: true, sceneFillsWindowClient: true, targetMatchesDrawable: true } };
}

test('actual dynamic sampling matches the full-scene and native drawable contract', () => {
  assert.equal(assertAutomaticReadback(runtime()).changes, 3);
  const fallback = runtime();
  fallback.gameplayUI.automaticQuality.outputLines = 1080;
  fallback.renderSettings['r.Brezi.OutputLines'] = 1080;
  assert.equal(assertAutomaticReadback(fallback).outputLines, 1080);
});
test('inactive adaptation, stale renderer settings and cropped output fail', () => {
  for (const mutate of [r => { r.gameplayUI.automaticQuality.active = false; },
    r => { r.renderSettings['r.ScreenPercentage'] = 83; },
    r => { r.gameplayUI.automaticQuality.renderLines = 900; },
    r => { r.presentation.targetMatchesDrawable = false; },
    r => { r.renderSettings['foliage.DensityScale'] = .35; }]) {
    const r = runtime(); mutate(r); assert.throws(() => assertAutomaticReadback(r));
  }
});
