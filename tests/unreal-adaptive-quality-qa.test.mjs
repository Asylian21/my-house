import test from 'node:test';
import assert from 'node:assert/strict';
import { assertAutomaticReadback } from '../scripts/unreal/adaptive-quality-qa.mjs';
import { assertFullSceneReadback, assertGlassInventory } from '../scripts/unreal/dom-performance-qa.mjs';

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
    tier: performance ? 2 : 1, recipeRevision: 10, targetFps: 60, screenPercentage: 60,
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

test('only the office revision removes EAST-01, with the other 18 pane identities preserved', () => {
  const receipt = {
    baselinePackageReceiptSha256:'4a4515b34ea657d71349c905e3c87ba969bfa20341e32e778ef211c5a862aa39',
    changes:[{file:'Data/dom-fittings.json',afterSha256:'f758c47775d647ff14c660a6ab473574540f556bbca93408379f7ee0f680904d'}],
  };
  const ids = [178,190,200,221,239,258,265,281,291,307,312,328,335,353,371,398,416,434,439];
  const reading = {
    baselinePackageReceiptSha256:'65b8fc988b33f6791ca54b023bd9b5b7e97a0347e7bfd81590ee38ae61587799',
    changes:[{file:'Data/viewpoints.json'}],
  };
  const canopy = {...reading,baselinePackageReceiptSha256:'cea8117b29d0e993af266808b7f954b15641dc21b6236bd28934334d9a2817bc'};
  const access = {...reading,baselinePackageReceiptSha256:'f7fac7e5b31040a9d238c805eedded97e172c8d3eb7c582378d29b5e19c606d4'};
  const rooms = {
    baselinePackageReceiptSha256:'e05072a294dcde585d24f4fedfc0231a317a044a856978f696d3e7edca64f45c',
    changes:[{file:'Data/dom-fittings.json',beforeSha256:receipt.changes[0].afterSha256,
      afterSha256:'c1287095ec4d8bfbfd2b1a780c2666cbcdff9a9f9e1b9e0009287b88aae651e0'}],
  };
  const gable = {
    baselinePackageReceiptSha256:'32cf553725d47d0d9417a522cd35eed27a7572674cd81b96a3623c69c58206a7',
    changes:[{file:'Data/dom-fittings.json',beforeSha256:rooms.changes[0].afterSha256,
      afterSha256:'2877746e57578a3e7c8876faaf1f813a39fa27aed434c8199a8e0894cdbdef49'}],
  };
  const window = {
    baselinePackageReceiptSha256:'812f08be0db254b02a58492a4973dc9ec3c5204c24d5d154c3be480ae6df2ae0',
    changes:[{file:'Data/viewpoints.json'},{file:'Data/walking.json'}],
  };
  const tuning = { baselinePackageReceiptSha256:'e5783bcb81bea3d56482fc8a74003af04823801b87d1a6aecc133eb9bcbc1ffb', changes:[] };
  for (const profile of ['automatic','performance','full','balanced']) {
    const r = profile==='full' ? runtime() : modern(profile==='performance');
    const check = (sample,source) => {
      if (profile==='full') return assertFullSceneReadback(sample,source);
      if (profile==='balanced') return assertGlassInventory(sample,source);
      return assertAutomaticReadback(sample,profile,source);
    };
    r.doubleGlass.forEach((pane,i)=>{ pane.sourceId='DOM_00'+ids[i]; });
    check(r);
    assert.throws(()=>check(r,receipt));
    assert.throws(()=>check(r,reading));
    assert.throws(()=>check(r,access));
    assert.throws(()=>check(r,window));
    r.doubleGlass = r.doubleGlass.filter(pane=>pane.sourceId!=='DOM_00353').reverse();
    check(r,receipt);
    check(r,reading);
    check(r,access);
    check(r,canopy);
    check(r,rooms);
    check(r,gable);
    check(r,window);
    assert.throws(()=>check(r,{...window,changes:gable.changes}),/R26 retains/);
    check(r,tuning);
    assert.throws(()=>check(r,{...tuning,changes:gable.changes}),/R29 must keep/);
    for (const id of ['DOM_00190','DOM_00200']) {
      const bad = structuredClone(r);
      bad.doubleGlass.find(p=>p.sourceId===id).sourceId='DOM_00178';
      assert.throws(()=>check(bad,window));
    }
    assert.throws(()=>check(r,{...gable,changes:[]}));
    assert.throws(()=>check(r,{...gable,changes:rooms.changes}));
    assert.throws(()=>check(r,{...gable,changes:[...gable.changes,...gable.changes]}));
    assert.throws(()=>check(r,{...rooms,changes:[]}));
    assert.throws(()=>check(r,{...rooms,changes:receipt.changes}));
    assert.throws(()=>check(r,{...canopy,changes:receipt.changes}));
    assert.throws(()=>check(r,{...reading,changes:receipt.changes}));
    assert.throws(()=>check(r,{...access,changes:receipt.changes}));
    assert.throws(()=>check(r));
    assert.throws(()=>check(r,{...receipt,changes:[]}));
    assert.throws(()=>check(r,{...receipt,baselinePackageReceiptSha256:'other'}));
    for (const id of ['DOM_00353',r.doubleGlass[1].sourceId,'unexpected']) {
      const bad = structuredClone(r);
      bad.doubleGlass[0].sourceId = id;
      assert.throws(()=>check(bad,receipt));
      assert.throws(()=>check(bad,reading));
      assert.throws(()=>check(bad,access));
      assert.throws(()=>check(bad,rooms));
      assert.throws(()=>check(bad,gable));
    }
  }
});
