// Build an offline comparison from native Metal captures. Originals are copied
// byte-for-byte, with a record of the two source packages and shots in each pair.
import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { expectedPoseCount, verifyHomeFiles } from './dom-home-qa.mjs';
import { configuration, hashFile } from './visual-upgrade.mjs';

const read = async file => JSON.parse(await readFile(file));
const { values } = parseArgs({options:{
  before:{type:'string',multiple:true},after:{type:'string',multiple:true},home:{type:'string'},
  cinematic:{type:'string',multiple:true}
}});
const {output,project}=configuration();
const published=resolve(output,'visual-package.json');
const release=await read(published);
const labels=await read(resolve(project,'Content/Data/viewpoints.json'));
const dest=resolve(output,'porovnanie');
const content=new Map(labels.views.map(({id,label})=>[id,{id,label}]));
await mkdir(dest,{recursive:true});
const photos=new Map();
for (const side of ['before','after','cinematic']) {
  const prior=side==='before';
  const cinema=side==='cinematic';
  const expected=prior?release.baselinePackageReceiptSha256:await hashFile(published);
  for (const file of values[side]??[]) {
    const suite=await read(file);
    const opts=suite.options;
    assert.equal(suite.status,'visual-native-capture-suite-validated-awaiting-image-review');
    assert.equal(suite.activeDesign,'C/B/B');
    assert.equal(suite.receiptSha256,expected);
    assert.equal(await hashFile(suite.receiptPath),expected);
    assert.equal(suite.sourceMapSha256,prior?release.baselineSourceMapSha256:release.sourceMapSha256);
    assert.deepEqual((await read(resolve((await read(suite.receiptPath)).project,'Content/Data/viewpoints.json'))).views,labels.views);
    assert(opts.motion==='static' && (cinema||!opts.night) && opts.offscreen && !opts.sm5);
    assert.equal(opts.profile,cinema?'cinematic':'performance');
    for(const row of suite.cases) {
      assert(content.has(row.view) && /^[a-z0-9-]+$/.test(row.view));
      assert.equal(row.status,'native-offscreen-capture-validated-diagnostic-only');
      assert.deepEqual(row.pixels,cinema?[1920,1080]:[2560,1440]);
      const runtimePath=resolve(row.evidence,'runtime.json');
      assert.equal(await hashFile(runtimePath),row.runtimeReportSha256);
      const runtime=await read(runtimePath);
      assert(runtime.processId===row.outcome.pid && runtime.activeView===row.view && runtime.rhi==='Metal'
        && runtime.shaderPlatform==='METAL_SM6' && runtime.buildConfiguration==='Shipping');
      assert.equal(runtime.lighting,opts.night?'night-study':'imported-daylight');
      assert(row.args.includes('-BreziRenderProfile='+opts.profile));
      const state=opts.night?'night':'day';
      const id=(cinema?'cinematic-'+state:side)+'-'+row.view;
      const png=id+'.png';
      const pair=content.get(row.view);
      if(cinema) assert(!photos.has(id),'Duplicate photo '+id);
      else assert(!pair[side],'Duplicate view '+row.view);
      assert.equal(await hashFile(row.screenshotPath),row.screenshotSha256);
      await copyFile(row.screenshotPath,resolve(dest,png));
      assert.equal(await hashFile(resolve(dest,png)),row.screenshotSha256);
      const evidence={png,sha256:row.screenshotSha256,package:expected,map:suite.sourceMapSha256};
      if(cinema) {
        const hour=runtime.gameplayUI.atmosphere.hour;
        assert(Number.isFinite(hour) && hour>=0 && hour<24);
        photos.set(id,{...evidence,id,hour,state:opts.night?'Noc':'Deň',
          caption:'Profil Fotoreal · '+(opts.night?'Nočné osvetlenie':'Popoludňajšie svetlo')});
      } else pair[side]=evidence;
    }
  }
}
const rows=[...content.values()];
assert(rows.length===33 && rows.every(r=>r.before&&r.after),'All 33 matching pairs required');

// Keep the pair manifest and CLI backwards compatible. The optional gallery
// groups native states by subject. The first section has a fixed camera so the
// reader can switch between morning, evening and night without losing context.
const sections = [
  ['Obývačka od rána do noci', [
    ['living-dawn','Ráno','Ranné svetlo cez presklený štít.'],
    ['living-dusk','Večer','Zapadajúce slnko za záhradou.'],
    ['living-night','Noc','V obývačke svieti televízor s programom Príroda.']]],
  ['Vstavaná rúra', [
    ['oven-closed','Zatvorená','Sklenené dvierka v zostave pri varnej doske.'],
    ['oven-open','Otvorená','Po otvorení sú prístupné rošty rúry.']]],
  ['Umývačka riadu', [
    ['dishwasher-closed','Zatvorená','Umývačka za dubovým čelom na kraji ostrovčeka.'],
    ['dishwasher-open','Otvorená','Sklopené dvierka umývačky a vysunutá susedná zásuvka.']]],
  ['Kuchynské skrinky', [
    ['storage','Otvorené skrinky','Pohľad do hornej skrinky, zásuvky aj chladničky.']]],
  ['Tienenie okna', [
    ['shutter-up','Bez tienenia','Vytiahnutá žalúzia s rozhrnutou záclonou.'],
    ['shutter-down','Žalúzia','Spustená žalúzia s naklopenými lamelami.'],
    ['curtain','Záclona','Zatiahnutá záclona pred žalúziou.']]],
  ['Voda v dome', [
    ['faucet','Drez','Prúd vody z batérie na kuchynskom ostrovčeku.'],
    ['shower','Sprcha','Voda z hlavovej sprchy v kúpeľni s práčovňou.'],
    ['bath','Vaňa','Napúšťanie vane v kúpeľni pri spálni.']]],
  ['Vstupy do záhrady', [
    ['gate-closed','Zavreté','Posuvná brána vedľa garáže.'],
    ['gate-open','Otvorené','Otvorený vjazd pozdĺž domu.'],
    ['side-gate','Bránka','Otvorená bránka pre peších.']]],
  ['Skleník', [
    ['greenhouse','Otvorené dvere','Za otvorenými dverami vedie ulička medzi záhonmi.']]],
  ['Večer v dome', [
    ['tv','Televízor','Program Umenie na televízore v obývačke.'],
    ['fire','Kachle','Oheň za sklom kachlí pri jedálenskom stole.'],
    ['terrace-night','Terasa','Nočné osvetlenie terasy a bazéna so zapnutými tryskami.']]],
  ['Sedenie', [
    ['seat-office','Pracovňa','Pohľad na pracovný stôl z priestoru za stoličkou.'],
    ...(expectedPoseCount(release)===27 ? [['seat-reading','Ušiak v pracovni','Oddych s nohami na podnožke.']] : []),
    ['dining-0','Jedáleň','Sedenie pri jedálenskom stole.'],
    ['seat-sofa-1','Pohovka','Sedenie na pohovke pri kuchynskom ostrovčeku.']]],
  ['Oddych', [
    ['lie-chaise','Ležadlo','Ležanie na predĺženej časti pohovky.'],
    ['lie-110-a','Posteľ','Oddych v spálni s výhľadom na bazén.']]],
  ['Pri bazéne', [
    ['pool-swim','Plávanie','Postava počas plávania v bazéne.'],
    ['shaft-ladder','Rebrík','Zostup po rebríku do technickej šachty bazéna.']]],
];

async function homeGallery(path) {
  const saved=dirname(path);
  const runPath=resolve(saved,'../run.json');
  const run=await read(runPath);
  assert.equal(path,resolve(run.evidence,'Saved/HomeQA.json'),'Wrong HomeQA evidence directory');
  assert(run.exited && run.pid>0 && run.endedAt,'Incomplete HomeQA run');
  assert.equal(run.packageReceiptSha256,await hashFile(published),'HomeQA package mismatch');
  assert.equal(run.sourceMapSha256,release.sourceMapSha256,'HomeQA map mismatch');
  assert.equal(run.launch.executableSha256,release.bundle.launch.executableSha256,'HomeQA executable mismatch');
  assert.equal(run.reportSha256,await hashFile(path),'HomeQA report changed');
  const summary=await verifyHomeFiles(path,release);
  assert.deepEqual(run.summary,summary,'HomeQA run summary mismatch');
  assert(summary.poses===expectedPoseCount(release) && summary.screenshots===summary.poses && summary.devicePhotos===21,
    'Gallery needs a complete HomeQA run with --devices --all');
  const report=await read(path);
  const deviceShots=new Map(report.deviceShots.map(s=>[s.id,s]));
  const used=new Set();
  const groups=[];
  for(const [label,items] of sections) {
    const shots=[];
    for (const [id,state,caption] of items) {
      assert(!used.has(id),'Duplicate example '+id);
      used.add(id);
      const device=deviceShots.get(id);
      const png=device?.file??report.poseScreenshots[id];
      assert.equal(png,(device?'device-':'pose-')+id+'.png');
      const source=resolve(saved,png);
      const header=await readFile(source);
      assert.deepEqual([header.readUInt32BE(16),header.readUInt32BE(20)],[1920,1080]);
      const sha256=await hashFile(source);
      await copyFile(source,resolve(dest,png));
      assert.equal(await hashFile(resolve(dest,png)),sha256,'Changed gallery copy '+png);
      shots.push({id,state,caption,png,sha256,hour:device?.atmosphere.hour??null});
    }
    groups.push({label,shots});
  }
  assert([...deviceShots.keys()].every(id=>used.has(id)),'Missing device photo');
  return {package:run.packageReceiptSha256,map:run.sourceMapSha256,run:await hashFile(runPath),
    report:run.reportSha256,groups};
}

const home=values.home===undefined?null:await homeGallery(resolve(values.home));
if(home) await writeFile(resolve(dest,'ovladanie.json'),JSON.stringify(home,null,2)+'\n');
const cinematic=rows.map(({id,label})=>({label,shots:['day','night'].map(state=>
  photos.get('cinematic-'+state+'-'+id)).filter(Boolean)})).filter(group=>group.shots.length);
if(cinematic.length) await writeFile(resolve(dest,'fotoreal.json'),JSON.stringify(cinematic,null,2)+'\n');
await writeFile(resolve(dest,'snimky.json'),JSON.stringify(rows,null,2)+'\n');
const template=await readFile(new URL('dom2-gallery.html',import.meta.url),'utf8');
const page=resolve(dest,'index.html');
const embedded=data=>JSON.stringify(data).replaceAll('<','\\u003c');
await writeFile(page,template.replace('/*PAIRS*/',()=>embedded(rows))
  .replace('/*CINEMA*/',()=>embedded(cinematic))
  .replace('/*HOME*/',()=>embedded(home?.groups??[])));
console.log(page);
