// Same-camera weather study from a single verified Mac build. The offscreen
// captures are for visual review only. Use focused orbit for frame timing.
import assert from 'node:assert/strict';
import { withVerifiedCaptureBatch } from './visual-upgrade-qa.mjs';

await withVerifiedCaptureBatch(async capture => {
  const scene = async (views, weather, strength, overrides = {}) => {
    const suite = await capture({
      views, weather, strength, mode:'retina', pixels:'1920x1080', profile:'balanced',
      motion:'static', seconds:20, warmupFrames:240, frames:240, offscreen:true,
      guiLaunch:false, installed:false, sm5:false, night:false, ...overrides
    });
    assert.notEqual(suite.status,'failed',suite.cases.at(-1)?.error);
  };
  await scene(['night-sky','terrace','street'],0,.65,{night:true});
  await scene(['climate','wood-store','firewood','terrace','interior','street'],0,.65);
  await scene(['terrace'],1,.85);
  await scene(['terrace'],2,.2);
  await scene(['terrace','room-1-03'],2,.9);
  await scene(['terrace'],3,.95);
  await scene(['terrace'],4,.8);
  await scene(['terrace'],5,.85);
  await scene(['night-sky'],0,.65,{sm5:true,night:true});
  await scene(['terrace'],5,.85,{sm5:true});
});
