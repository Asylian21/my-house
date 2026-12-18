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

function modern(performance) {
  const r = runtime();
  Object.assign(r.gameplayUI.automaticQuality, { active: !performance, performanceActive: performance,
    tier: performance ? 2 : 1, recipeRevision: 9, targetFps: 60, screenPercentage: 60,
    renderLines: 864, outputLines: performance ? 1440 : 0 });
  Object.assign(r.renderSettings, {
    'r.ScreenPercentage': 60, 'r.ScreenPercentage.MaxResolution': 864, 'r.Brezi.OutputLines': performance ? 1440 : 0,
    'sg.GlobalIlluminationQuality': 2, 'sg.ReflectionQuality': 2, 'sg.ShadowQuality': performance ? 1 : 2,
    'sg.FoliageQuality': performance ? 1 : 2, 'foliage.DensityScale': performance ? .35 : .75,
    'r.Brezi.DoubleGlass': Number(!performance), 'r.Brezi.LocalLightShadows': Number(!performance),
    'r.Brezi.Lumen.FinalGatherQuality': performance ? .5 : .75,
    'r.Brezi.Lumen.ReflectionQuality': performance ? .5 : .75, 'r.Lumen.Reflections.DownsampleFactor': 2,
    'r.Lumen.ScreenProbeGather.RadianceCache.NumProbesToTraceBudget': 100,
  });
  for (const panel of r.doubleGlass) panel.enabled = !performance;
  r.finalViewPostProcessSettings = { renderThreadAntiAliasing: {
    benchmarkRasterSamples: 300, antiAliasingMethodName: 'TSR',
    temporalOutputWidth: 2560, temporalOutputHeight: 1440,
    primaryViewRectPixels: { width: 1536, height: 864 },
    minimumPrimaryViewRectPixels: { width: 1280, height: 720 },
    maximumPrimaryViewRectPixels: { width: 1536, height: 864 },
  } };
  return r;
}

test('modern sampling requires renderer observations and distinct performance and auto budgets', () => {
  for (const mode of ['automatic', 'performance']) {
    const r = modern(mode === 'performance');
    assert.equal(assertAutomaticReadback(r, mode).targetFps, 60);
    assert.throws(() => assertAutomaticReadback(r, mode === 'performance' ? 'automatic' : 'performance'));
    for (const mutate of [state => { state.gameplayUI.automaticQuality.tier = 3; },
      state => { state.renderSettings['sg.ReflectionQuality'] = 1; },
      state => { state.doubleGlass.pop(); },
      state => { state.finalViewPostProcessSettings.renderThreadAntiAliasing.benchmarkRasterSamples = 0; },
      state => { state.finalViewPostProcessSettings.renderThreadAntiAliasing.primaryViewRectPixels.width = 3840; },
      state => { state.finalViewPostProcessSettings.renderThreadAntiAliasing.antiAliasingMethodName = 'TAA'; }]) {
      const bad = structuredClone(r);
      mutate(bad);
      assert.throws(() => assertAutomaticReadback(bad, mode));
    }
  }
});
