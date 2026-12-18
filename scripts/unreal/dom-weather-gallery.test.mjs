import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { collectPhotos, gallerySections, renderGallery } from './dom-weather-gallery.mjs';

const shot = { view:'terrace', mode:2, time:'16:30', pixels:[2560,1440], profile:'full',
  camera:'terrace', recorded:'2026-12-12T15:00:00Z', night:false, interactive:false, percent:20 };

test('rain toggle compares distinct intensities with identical camera, clock, profile and resolution', () => {
  const high = { ...shot, percent:90 };
  const rain = photos => gallerySections(photos).find(group => group.id === 'rain');
  for (const variant of [shot, { ...high, profile:'balanced' }, { ...high, time:'23:00' },
    { ...high, camera:'other' }, { ...high, pixels:[1920,1080] }, { ...high, interactive:true }])
    assert.equal(rain([shot, variant]), undefined);
  const variants = [shot, high, { ...high, percent:55 }, { ...high, profile:'cinematic', pixels:[3840,2160] }];
  assert.deepEqual(rain(variants).photos, [shot, high]);
  const captures = Array.from({length:6}, (_, i) => ({...shot, mode:5-i}));
  const night = { ...shot, mode:0, night:true, time:'23:00' };
  const groups = gallerySections([...captures, night, shot, { ...night, interactive:true }]);
  assert.deepEqual(groups[0].photos.map(p => p.mode), [0,1,2,3,4,5,0]);
  assert.equal(groups[1].id, 'panel');
  assert.match(renderGallery([]), /overené zábery/);
  const html = renderGallery(gallerySections([{ ...shot, label:'</script><script>unexpected()' }]));
  assert(!html.includes('</script><script>unexpected()'));
});

test('release and native report hashes bind the original local PNG, stale and failed suites are ignored', async t => {
  const root = await realpath(await mkdtemp(resolve(tmpdir(), 'dom-weather-test-')));
  t.after(() => rm(root,{ recursive:true, force:true }));
  const hash = data => createHash('sha256').update(data).digest('hex');
  const data = resolve(root, 'Project/BreziTwin/Content/Data');
  const session = resolve(root,'qa/native-witness');
  const evidence = resolve(session,'capture');
  await mkdir(data,{recursive:true});
  await mkdir(evidence,{recursive:true});
  await writeFile(resolve(data,'viewpoints.json'), JSON.stringify({ views:[{id:'terrace', label:'Terasa'}] }));
  const receiptPath = resolve(root,'visual-package.json');
  const release = JSON.stringify({ status:'visual-upgrade-standalone-package-validated', gameConfiguration:'Shipping',
    activeDesign:'C/B/B', streetAndRightSetbackMm:3000, sourceMapSha256:'map' });
  await writeFile(receiptPath, release);
  const runtime = JSON.stringify({ status:'capture-complete', screenshotSaved:true, rhi:'Metal', processId:42,
    buildConfiguration:'Shipping', screenshotKind:'current-scene-render-target-preserving-view-history',
    activeView:'terrace', gameplayUI:{ atmosphere:{ hour:16.5, weatherMode:2, weatherStrength:0.2 } },
    screenshotPixels:shot.pixels, walking:{ presentationCamera:{ eyeCm:[0,0,1], forward:[0,1,0], authoredHorizontalFovDegrees:82 } } });
  const report = resolve(evidence,'runtime.json');
  await writeFile(report,runtime);
  const screenshotPath = resolve(evidence,'capture.png');
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000a00000005a0','hex');
  await writeFile(screenshotPath,png);
  const row = { evidence, screenshotPath, view:'terrace', outcome:{pid:42}, status:'native-offscreen-capture-validated-diagnostic-only',
    pixels:shot.pixels, options:{motion:'static',weather:2,strength:.2}, runtimeReportSha256:hash(runtime), screenshotSha256:hash(png) };
  const suite = { session, receiptPath, receiptSha256:hash(release), sourceMapSha256:'map', activeDesign:'C/B/B',
    streetAndRightSetbackMm:3000, cases:[row], status:'visual-native-capture-suite-validated-awaiting-image-review' };
  const save = patch => writeFile(resolve(session,'suite.json'),JSON.stringify({...suite,...patch}));
  for (const patch of [{status:'failed'},{receiptSha256:'old'},{cases:[{...row,status:'failed'}]}]) {
    await save(patch);
    assert.deepEqual(await collectPhotos(root),[]);
  }
  await save({});
  const photos = await collectPhotos(root);
  assert.equal(photos[0].src,'../qa/native-witness/capture/capture.png');
  assert.equal(photos[0].percent,20);
  assert(!renderGallery(gallerySections(photos)).includes(root));
  await writeFile(report,runtime+' ');
  await assert.rejects(collectPhotos(root),/hash differs/);
  await writeFile(report,runtime);
  await writeFile(screenshotPath, Buffer.concat([png,Buffer.from('modified')]));
  await assert.rejects(collectPhotos(root),/hash differs/);
});
