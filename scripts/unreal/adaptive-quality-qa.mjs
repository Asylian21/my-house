import assert from 'node:assert/strict';
import { assertFullSceneReadback, assertGlassInventory } from './dom-performance-qa.mjs';

function assertAdaptiveEffects(runtime, performance, state, receipt) {
  const values = runtime.renderSettings;
  assert.equal(state.active, !performance, 'Automatic ownership differs from the requested mode');
  assert.equal(state.performanceActive, performance, 'Performance ownership differs from the requested mode');
  const tier = state.tier;
  assert(Number.isInteger(tier) && tier >= (performance ? 2 : 0) && tier <= 3, 'Unexpected adaptive effects tier');
  assert([30, 40, 60].includes(state.targetFps), 'Unexpected frame budget for an uncapped benchmark');
  const enhanced = tier <= 1;
  const quality = [1, .75, .5, .375][tier];
  for (const [name, expected] of Object.entries({
    'sg.GlobalIlluminationQuality': 2, 'sg.ReflectionQuality': 2,
    'sg.ShadowQuality': performance ? 1 : 2, 'sg.FoliageQuality': performance ? 1 : 2,
    'foliage.DensityScale': performance ? .35 : .75,
    'r.Brezi.DoubleGlass': Number(enhanced), 'r.Brezi.LocalLightShadows': Number(enhanced),
    'r.Brezi.DetailLighting': 0, 'r.Brezi.Lumen.FinalGatherQuality': quality,
    'r.Brezi.Lumen.ReflectionQuality': quality, 'r.Lumen.Reflections.DownsampleFactor': tier === 0 ? 1 : 2,
    'r.Lumen.ScreenProbeGather.RadianceCache.NumProbesToTraceBudget': tier === 3 ? 64 : 100,
  })) assert(Number.isFinite(values[name]) && Math.abs(values[name] - expected) < .0001, 'Unexpected adaptive budget ' + name);
  assertGlassInventory(runtime, receipt);
  assert(runtime.doubleGlass.every(panel => panel.configured && panel.enabled === enhanced && panel.ior === 1.52),
    'Glass readback differs from current tier');
  const render = runtime.finalViewPostProcessSettings?.renderThreadAntiAliasing;
  assert.equal(render?.antiAliasingMethodName, 'TSR', 'Renderer did not use TSR');
  assert(render.benchmarkRasterSamples > 0, 'Missing native raster observation');
  for (const axis of ['width', 'height']) {
    const temporal = axis === 'width' ? render.temporalOutputWidth : render.temporalOutputHeight;
    const raster = render.primaryViewRectPixels?.[axis];
    assert(Number.isInteger(temporal) && Number.isInteger(raster) && raster > 0 && raster <= temporal + 4,
      'Unexpected primary raster or temporal output ' + axis);
    const minimum = render.minimumPrimaryViewRectPixels?.[axis], maximum = render.maximumPrimaryViewRectPixels?.[axis];
    assert(minimum > 0 && maximum >= minimum, 'Missing or invalid benchmark raster range');
  }
}

// Receipt-bound historical builds have the original full-scene, sampling-only controller.
export function assertAutomaticReadback(runtime, profile = 'automatic', receipt) {
  assert(['automatic', 'performance'].includes(profile), 'Expected an adaptive render profile');
  const state = runtime.gameplayUI?.automaticQuality;
  const adaptive = [9, 10].includes(state?.recipeRevision);
  const performance = profile === 'performance';
  if (adaptive) assertAdaptiveEffects(runtime, performance, state, receipt);
  else {
    assert(!performance && (state?.recipeRevision ?? 8) <= 8, 'Unsupported adaptive quality revision');
    assertFullSceneReadback(runtime, receipt);
    assert.equal(state?.active, true, 'Automatic controller is not active');
  }
  assert(Number.isInteger(state.screenPercentage) && state.screenPercentage >= 50 && state.screenPercentage <= (adaptive && !performance ? 100 : 83),
    'Automatic primary sampling escaped its quality bounds');
  const lines = adaptive ? Math.round(1440 * state.screenPercentage / 100) : Math.round(720 + 360 * (state.screenPercentage - 50) / 33);
  assert.equal(state.renderLines, lines, 'Automatic sampling and render cap disagree');
  assert((performance ? [1080, 1440] : [0, 1080, 1440]).includes(state.outputLines), 'Unexpected temporal output cap');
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
