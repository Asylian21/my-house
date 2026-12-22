// Exercise the two room layouts in a packaged, isolated UE process. Game input
// goes through Unreal bindings. No native keyboard, pointer or timing claims.
import {checkPackage,configuration,hashFile} from './visual-upgrade.mjs';
import {expectedPoseCount,hasLargerBath,hasNorthHinges,hasTurnedBoiler,hasKylie,hasChimney,hasMasonryDefault,hasAlignedGable,hasGableWindow,hasReadingNook,hasJoinery,hasExtract,northGatePoint,verifyHomeBindings,verifyHomeFiles,verifyReadingPose} from './dom-home-qa.mjs';
import {assertGlassInventory} from './dom-performance-qa.mjs';
import {resolveAppLaunch} from './app-launch.mjs';
import {homedir} from 'node:os';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {cp,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {prepareWalkthrough} from './walkthrough-qa.mjs';
import {turnWalkClearance} from './dom-turn-validation.mjs';
const conf=configuration();
assert(process.env.DOM_VISUAL_OUTPUT, 'Select the isolated technical room build with DOM_VISUAL_OUTPUT');
const installed=process.argv[2]==='--installed';
const modes=process.argv.slice(installed?3:2);
const target=await checkPackage(conf,{installed});
const mainMasonry=hasMasonryDefault(target);
const masonryFireY=hasAlignedGable(target)?-729.6:-733.3;
const americanViews=new Set(['american','k1Wide','k1Angle','k1Roof']);
const chimneyStages=mainMasonry?[1,1,0,1,1]:[0,1,0,0,0];
const hasReadingChair=expectedPoseCount(target)===27;
const turned=hasTurnedBoiler(target);
const rooms=hasLargerBath(target);
const axis=rooms?85:105;
const boilerPoint=turned?[1145.1,233.4,137]:rooms?[1193.9,176.1,137]:[1205,197,137];
const cabinetPoint=rooms?[1203,243,87]:[1203,269,87];
const launch=await resolveAppLaunch(target.appPath);
assert.equal(launch.executableSha256,target.bundle.launch.executableSha256);
const expectedApp=installed?'/Applications/Dom.app':resolve(conf.output,'package/Mac/BreziTwin.app');
assert.equal(target.appPath,expectedApp);
assert.equal(launch.executable,resolve(expectedApp,'Contents/MacOS/BreziTwin'));
const read=async f=>JSON.parse(await readFile(f));
const bindings=verifyHomeBindings(await read(resolve(conf.output,'dom2-reloaded-witness.json')),await read(resolve(conf.project,'Content/Data/dom-fittings.json')));
if (hasJoinery(target)) assert.deepEqual(bindings,{fittings:147,tilt:15,moving:543,switches:15});
console.log(bindings);
const stamp='HomeQA-Boiler-'+randomUUID();
const evidence=resolve(conf.output,'qa',stamp);
const base=resolve(homedir(),'Library/Containers/local.brezi.twin/Data/Library/Application Support/BreziTwin/QA',stamp);
const verify=async (id,extra,view,layout)=>{
  const path=resolve(evidence,id), sandbox=resolve(base,id);
  // BreziTechnicalQA injects a K press at the room visit. Keep it off for
  // the separate crossing with the as-delivered heating layout throughout.
  const defaultWalk=id==='walkDefault';
  const reading=extra.includes('-BreziReadingQA');
  if(!defaultWalk && !reading) extra.push('-BreziTechnicalQA');
  await mkdir(path,{recursive:true});
  await mkdir(sandbox,{recursive:true});
  let fixture;
  const walk = id === 'walk' || defaultWalk;
  if (walk || reading || id==='controls') {
    // Keep the 50 ms upper bound per door animation update and the avatar's
    // clock aligned on a busy GPU. Only this test process reads this file.
    const config=resolve(sandbox,'Saved/Config/Mac');
    await mkdir(config,{recursive:true});
    await writeFile(resolve(config,'Engine.ini'),'[/Script/Engine.Engine]\nbUseFixedFrameRate=True\nFixedFrameRate=30.0\n[/Script/Engine.GameEngine]\nMaxDeltaTime=0.05\n');
    extra.push('-nosound','-sm5','-UseFixedTimeStep','-FPS=30');
  }
  if(walk){
    const planned=await prepareWalkthrough(conf.output,true);
    fixture=planned.fixture;
    const steps=fixture.steps.slice(0,14);
    assert.deepEqual(steps.filter(s=>s.kind==='door').map(s=>s.doorId),['DOOR-103-107','EAST-03']);
    assert.equal(steps.at(-1).portalId,'DOOR-103-107');
    fixture.steps=steps;
    fixture.requiredRegions=fixture.requiredRegions.filter(r=>steps.some(s=>s.regionId===r.id));
    fixture.portals=fixture.portals.filter(p=>steps.some(s=>s.doorId===p.id));
    const side=fixture.portals.find(p=>p.id==='EAST-03');
    const east=steps.find(s=>s.doorId===side.id);
    // Both door jambs leave a 73.8 cm captured leaf on the 90 cm rough opening.
    for (const point of [side.fromPointCm,side.toPointCm,east.targetCm,east.approachCm])
      assert(Math.abs(point[1]-axis)<.02,'EAST-03 approach is off centre');
    for (const bounds of [side.closedBoundsCm,east.closedBoundsCm]) {
      assert(Math.abs(bounds.min[1]-(axis-36.9))<.02 && Math.abs(bounds.max[1]-(axis+36.9))<.02,'Stale EAST-03 leaf');
    }
    fixture.counts={rooms:2,exteriorApproaches:1,doors:2,steps:steps.length};
    fixture.scope='Isolated continuous live crossing and return from the kitchen through 1.07 and EAST-03';
    await writeFile(resolve(path,'fixture.json'),JSON.stringify(fixture,null,2));
    await writeFile(resolve(sandbox,'fixture.json'),JSON.stringify(fixture,null,2));
    extra.push('-BreziWalkthrough='+resolve(sandbox,'fixture.json'),'-BreziTraversalExit','-BreziWalkthroughScreenshots');
  }
  const args=['-windowed',walk?'-ResX=1280':'-ResX=1920',walk?'-ResY=720':'-ResY=1080','-nosplash','-unattended','-RenderOffScreen','-UserDir='+sandbox+'/', '-abslog='+sandbox+'/runtime.log',...extra];
  const proc=promisify(execFile)(launch.executable,args,{maxBuffer:64*1024*1024,timeout:480000});
  const pid=proc.child.pid;
  console.log({id,path,pid});
  const result=await proc.catch(e=>e);
  const {stdout,stderr}=result;
  await writeFile(resolve(path,'native.log'),stdout+'\n'+stderr);
  await cp(resolve(sandbox,'Saved'),resolve(path,'Saved'),{recursive:true,errorOnExist:true,force:false});
  const info={pid,scope:'Isolated functional and visual checks only. No timing measurements.',app:target.appPath,executableSha256:launch.executableSha256,sourceMapSha256:target.sourceMapSha256,args,bindings};
  if(walk){
    const dir=resolve(path,'Saved/Diagnostics');
    const reports=(await readdir(dir)).filter(n=>n.startsWith('walkthrough-')&&n.endsWith('.json'));
    assert.equal(reports.length,1);
    const run=await read(resolve(dir,reports[0]));
    console.log(run.status,run.error,run.completedSteps,run.visitedRegions,run.openedDoors,run.inputOpenCount,run.inputCloseCount);
    assert.equal(run.status,'passed-continuous-walkthrough');
    assert.equal(run.processId,pid);
    assert.equal(run.completedSteps,fixture.steps.length);
    assert.equal(run.initialPlacements,1);
    assert.equal(run.inputOpenCount,4);
    assert.equal(run.inputCloseCount,2);
    assert(run.walking.worldContractValidated && run.walking.successfulEntries===1);
    assert.deepEqual(run.walking.worldContractErrors,[]);
    assert(run.path.length>200 && run.path.every(s=>s.grounded && fixture.allowedSupportObjectIds.includes(s.supportObjectId) && !s.unexpectedOverlap && s.eyeErrorCm<.501));
    assert.deepEqual([...run.visitedRegions].sort(),fixture.requiredRegions.map(v=>v.id).sort());
    assert.deepEqual([...run.openedDoors].sort(),fixture.portals.map(v=>v.id).sort());
    assert.deepEqual(run.screenshots.map(v=>v.regionId).sort(),[...run.visitedRegions].sort());
    assert.equal(run.screenshotPending,false);
    assert.equal(run.sceneSha256,fixture.sceneSha256);
    assert.equal(run.doors.ready,true);
    assert.deepEqual(run.doors.doors.map(d=>d.id).sort(),fixture.interactiveDoorInventory.map(d=>d.id).sort());
    assert.equal(run.doors.doors.filter(d=>d.architectural).length,16);
    assert.equal(run.automatedInputMode,'background-engine-bindings-without-os-capture');
    assert(run.automationStarted && !run.foregroundCaptureVerified);
    assert.equal(run.walking.cameraMode,'walking');
    assert.equal(run.walking.expectedEyeHeightCm,187);
    for (const [step,item] of fixture.steps.entries()) {
      if (item.kind !== 'move') continue;
      const last=run.path.findLast(s=>s.step===step).capsuleCenterCm;
      assert(Math.hypot(last[0]-item.targetCm[0],last[1]-item.targetCm[1])<5.6);
    }
    for(const door of ['DOOR-103-107','EAST-03']){
      for(const kind of ['closed-door-sweep','closed-door-blocked-input','E-first-open-state','E-closed-source-sweep','E-open-passage-clear'])
        assert(run.events.some(e=>e.kind===kind && e.doorId===door),door+' '+kind);
    }
    const last=run.path.at(-1).capsuleCenterCm,goal=fixture.steps.at(-1).targetCm;
    assert(Math.hypot(last[0]-goal[0],last[1]-goal[1])<5.6);
    info.walk={status:run.status,steps:run.completedSteps,samples:run.path.length,distanceCm:run.distanceCm,open:run.inputOpenCount,close:run.inputCloseCount};
    info.walk.maxDelta=Math.max(...run.path.map(v=>v.deltaSeconds));
    info.walk.minDelta=Math.min(...run.path.map(v=>v.deltaSeconds));
    const atDoor=run.path.filter(s=>s.step===8);
    assert(atDoor.some(s=>s.capsuleCenterCm[0]>1231),'Avatar must reach the side door reveal');
    // Check both transitions in the 60 cm strip, including the original layout on the K test.
    const {min,max}=fixture.portals.find(p=>p.id==='EAST-03').closedBoundsCm;
    const radius=run.walking.capsuleRadiusCm;
    assert.equal(radius,22);
    info.walk.capsuleRadiusCm=radius;
    if (turned) info.walk.equipmentClearanceCm=turnWalkClearance(run.path,radius);
    info.walk.crossings=[9,11].map(step=>{
      assert.equal(fixture.steps[step].portalId,'EAST-03');
      const crossing=run.path.filter(s=>s.step===step && s.capsuleCenterCm[0]>=min[0]-radius
        && s.capsuleCenterCm[0]<=max[0]+radius);
      assert(crossing.length>0,'Missing EAST-03 crossing on step '+step);
      const maxOffsetCm=Math.max(...crossing.map(s=>Math.abs(s.capsuleCenterCm[1]-(min[1]+max[1])/2)));
      assert(maxOffsetCm+radius<=30,'Walk left the 60 cm strip at EAST-03 on step '+step);
      // The design drawing uses the clear passage centre,
      // 48 mm away from the open leaf on its current hinge side.
      const clearAxisCm=axis+(hasNorthHinges(target)?4.8:-4.8);
      const maxClearOffsetCm=Math.max(...crossing.map(s=>Math.abs(s.capsuleCenterCm[1]-clearAxisCm)));
      assert(maxClearOffsetCm+radius<=30,'Walk left the 60 cm clear passage at EAST-03 on step '+step);
      return {step,samples:crossing.length,maxOffsetCm,clearAxisCm,maxClearOffsetCm};
    });
    if(defaultWalk){
      assert(!args.some(a=>a.startsWith('-BreziTechnical')));
      info.walk.entryImageSha256=await hashFile(resolve(dir,'region-ROOM-1-07.png'));
    }else{
      // The outside view retains the choice until the avatar comes back.
      assert(atDoor.every(s=>s.technicalPanelVisible && s.technicalLayout===1),
        'Approaching a closed side door must preserve the current layout');
      const expected=[[0,false,0],[5,true,0],[7,true,1],[8,true,1],[10,false,1],[11,true,0],[13,false,0]];
      info.walk.layouts=expected.map(([step,visible,layout])=>{
        const sample=run.path.findLast(s=>s.step===step);
        assert.equal(sample.technicalPanelVisible,visible,'panel on step '+step);
        assert.equal(sample.technicalLayout,layout,'layout on step '+step);
        return {step,visible,layout};
      });
    }
    console.log(info.walk);
  }else if(reading){
    const report=await read(resolve(path,'Saved/HomeQA.json'));
    info.reading=verifyReadingPose(report,Number(id.slice('reading'.length)));
    info.capture=resolve(path,'Saved',report.poseScreenshots['seat-reading']);
    const png=await readFile(info.capture);
    assert(png.length>10000 && png.readUInt32BE(16)===1920 && png.readUInt32BE(20)===1080);
    info.imageSha256=await hashFile(info.capture);
    console.log(info.reading);
  }else if(id!=='controls'){
    const dir=resolve(path,'Saved/Diagnostics');
    const reports=(await readdir(dir)).filter(n=>n.endsWith('.json'));
    assert.equal(reports.length,1);
    const r=await read(resolve(dir,reports[0]));
    assert.equal(r.processId,pid);
    assert.equal(r.rhi,'Metal');
    assert.equal(r.buildConfiguration,'Shipping');
    assert.equal(r.activeView,view);
    if (view==='living-gable' || view==='living-gable-wide' || view.startsWith('living-nook')) {
      assertGlassInventory(r,target);
      info.glazing=r.doubleGlass.filter(p=>p.sourceId==='DOM_00190' || p.sourceId==='DOM_00200');
      assert(info.glazing.every(p=>p.configured && p.ior===1.52),'Missing O8/O11 glass binding');
    }
    const ui=r.gameplayUI;
    info.ui=ui;
    const inside=['boiler','boiler-cabinet','room-1-07','core-service','core-air','hood-duct','hood-path'].includes(view);
    assert.equal(ui.technicalLayoutCount,2);
    assert.equal(ui.technicalInRoom,inside);
    assert.equal(ui.technicalPanelVisible,inside);
    assert.equal(ui.technicalLayout,layout);
    if(hasChimney(target)){
      const toggled=id==='k1Switch' || id==='k1Walk';
      const masonry=mainMasonry ? !toggled && !americanViews.has(id) : view.startsWith('living-plewa') || toggled;
      const nearby=['living-kylie','living-fire','living-plinth','living-k1-angle','living-plewa','living-plewa-angle','living-gable'].includes(view);
      assert.equal(ui.nearStove,nearby,view+' stove distance');
      assert.equal(ui.chimneyPanelVisible,nearby,view+' automatic chimney panel');
      assert.equal(ui.chimneyVariant,Number(masonry),view+' selected K1');
      assert.equal(ui.verticalFlueVisible,!masonry,view+' straight run');
      assert.equal(ui.masonryStackVisible,masonry,view+' masonry');
      if (id==='plewaDoorOpen') assert.equal(ui.cleanoutProbe,'opened','Approach, aim and open from the deck');
      if (id==='k1Walk') assert(r.walking.successfulEntries>0,'Approach the stove on foot');
      assert.equal(ui.cleanoutLevel,Number(id==='plewaDoorOpen'),view+' terrace door');
    }
    assert.equal(r.status,'capture-complete');
    assert(r.walking.worldContractValidated && r.screenshotSaved);
    assert.deepEqual(r.walking.worldContractErrors,[]);
    console.log(r.screenshotPixels,{inside,view,layout});
    if (extra.includes('-BreziCaptureUI')) assert(r.screenshotPixels.every(n=>n>0));
    else assert.deepEqual(r.screenshotPixels,[1920,1080]);
    info.capture=r.screenshotPath;
    info.imageSha256=await hashFile(r.screenshotPath);
  } else {
    const file=resolve(path,'Saved/HomeQA.json');
    info.home=await verifyHomeFiles(file,target);
    const report=await read(file);
    if(hasKylie(target)){
      const stove=report.stages.map(stage=>stage.items.find(item=>item.id==='STOVE'));
      assert(report.exercised.includes('STOVE') && stove[0].level===1);
      for(const [i,row] of stove.entries())
        assert.deepEqual(row.pointCm.map(cm=>Math.round(cm*1000)),
          [685500,hasChimney(target)&&chimneyStages[i]?masonryFireY*1000:-761800,74000]);
      assert(stove.some(row=>row.level===0),'Stove never switched off in controls run');
      assert.equal(stove.at(-1).level,stove.at(-2).level);
      info.stove=stove;
    }
    if(hasChimney(target)){
      const hatch=report.stages.map(stage=>stage.items.find(item=>item.id==='K1-CLEANOUT'));
      assert(report.exercised.includes('K1-CLEANOUT'));
      assert.deepEqual(report.stages.map(s=>s.chimneyVariant),chimneyStages);
      assert.deepEqual(report.stages.map(s=>s.verticalFlueVisible),chimneyStages.map(v=>!v));
      assert.deepEqual(report.stages.map(s=>s.masonryStackVisible),chimneyStages.map(Boolean));
      assert.deepEqual(hatch.map(s=>s.available),chimneyStages.map(Boolean));
      assert.deepEqual(hatch.map(s=>s.progress),[0,1,0,0,0]);
      assert.deepEqual(hatch.map(s=>s.level),[0,1,0,0,0]);
      for(const row of hatch){
        assert(row.kind==='hinged' && !row.remote && !row.blocked && row.parts===2);
        assert.deepEqual(row.pointCm,[663.6,-882.7,67]);
      }
      info.hatch=hatch;
    }
    const deviceCount=hasJoinery(target)?215:hasReadingNook(target)?209:hasChimney(target)?212:hasReadingChair?211:210;
    assert.equal(info.home.devices,deviceCount);
    const front = {'BLIND-FRONT-07':'blind','BLIND-FRONT-07-TILT':'tilt','CURTAIN-FRONT-07':'curtain'};
    for (const stage of report.stages) {
      assert.equal(stage.count,deviceCount);
      if (hasReadingNook(target)) {
        const media = stage.items.map(item => item.id).filter(id => /^MEDIA-142[25]-/.test(id));
        assert.deepEqual(media.sort(), ['MEDIA-1425-1-1','MEDIA-1425-1-2','MEDIA-1425-1-3'],
          'Only the right TV cabinet still has operating doors');
      }
      if (hasReadingChair) {
        const chair=stage.items.find(item=>item.id==='seat-reading');
        assert(chair?.available && !chair.remote && chair.kind==='sit');
        const gate=stage.items.find(item=>item.id==='SIDE-GATE');
        assert(gate?.available && gate.remote && gate.kind==='gate');
        assert(gate.pointCm.every((v,i)=>Math.abs(v-(hasNorthHinges(target)?northGatePoint:rooms?[1572.76683,46.9654,102]:[1572.8394,66.9654,102])[i])<.001));
      }
      assert(stage.items.every(item=>!item.id.includes('EAST-01') && !item.label.includes('EAST-01')));
      const retained=stage.items.filter(item=>item.id.includes('FRONT-07'));
      assert.deepEqual(Object.fromEntries(retained.map(item=>[item.id,item.kind])),front);
      assert(retained.every(item=>item.available && item.remote && !item.blocked));
    }
    assert([...report.exercised,...Object.keys(report.curtainTravel)].every(id=>!id.includes('EAST-01')));
    if (hasReadingChair) {
      assert(report.exercised.includes('SIDE-GATE'));
      const gate=report.stages.map(stage=>stage.items.find(item=>item.id==='SIDE-GATE'));
      assert.deepEqual(gate.map(item=>item.level),[0,1,1,0,0]);
      info.gate=gate;
    }
    for (const id of Object.keys(front)) assert(report.exercised.includes(id));
    if (modes.includes('showerFixture')) {
      const shower = report.stages.map(stage=>stage.items.find(item=>item.id==='SHOWER'));
      assert(report.exercised.includes('SHOWER'));
      assert.deepEqual(shower.map(item=>item.level),[0,0,0,1,1]);
      for (const item of shower) {
        assert(item.available && !item.blocked && !item.remote);
        assert(item.pointCm.every((value,i)=>Math.abs(value-[1182,rooms?301.3:327.3,106.75][i])<.001));
      }
      info.shower=shower;
    }
    info.technicalChecks=report.technicalChecks;
    assert.deepEqual(info.technicalChecks.map(c=>c.layout),[1,0,1,0,1,0]);
    assert.deepEqual(info.technicalChecks.map(c=>c.shutter),[1,0,0,0,0,0]);
    for (const c of info.technicalChecks) {
      assert(c.passed && c.walkingWorldValid && c.matchingSlats===18 && c.staleLeds===0);
      assert.equal(c.cabinetAvailable,c.layout===1);
      assert.equal(c.matchingCabinet,42);
      assert.equal(c.matchingBoxes,1);
      assert(Math.abs(c.shelfOrFlueMinYcm-(c.layout===1?10.8:turned?214.9:rooms?251.9:272.8))<.02);
      assert(Math.abs(c.shelfOrFlueMaxYcm-(rooms?(c.layout===1?35.8:turned?250.9:287.9):(c.layout===1?55.8:308.8)))<.02);
      assert.deepEqual(c.cabinetCm,cabinetPoint);
      assert.deepEqual(c.boilerCm,c.layout===1?(rooms?[1082,174,137]:[1075,200,137]):boilerPoint);
      assert.deepEqual(c.emitterCm,rooms ? (c.layout===1?[1082.2,174.5,137]:turned?[1144.9,232.9,137]:[1194.4,175.9,137])
        : (c.layout===1?[1075.2,200.5,137]:[1205.5,196.8,137]));
      if (turned) {
        const [x,y,z]=c.emitterCm;
        assert.equal(c.ledsCm.length,c.power?4:0);
        for (let i=0;i<c.ledsCm.length;i++) {
          const ref=[x,y+(c.layout?1:-1)*(1.8*i-2.7),z+.22*i];
          assert(c.ledsCm.some(p=>ref.every((v,k)=>Math.abs(p[k]-v)<.01)), 'Missing regulator LED '+i);
        }
      }
    }
    info.boiler=report.stages.map(s=>[s.stage,s.items.find(i=>i.id==='BOILER')]);
    assert(report.exercised.includes('BOILER'));
    const levels=info.boiler.map(([,row])=>row.level);
    assert.notEqual(levels[0],levels[3]);
    assert.equal(levels[4],levels[3]);
    const cabinet=report.stages.map(s=>s.items.find(i=>i.id==='TECH-STORE'));
    assert.deepEqual(cabinet.map(s=>s.available),[false,true,false,false,false]);
    assert.deepEqual(cabinet.map(s=>s.progress),[0,1,0,0,0]);
    assert(cabinet.every(s=>s.remote===false && !s.blocked));
    for (const s of cabinet) assert.deepEqual(s.pointCm,cabinetPoint);
    assert.deepEqual(info.boiler[0][1].pointCm,boilerPoint);
    assert(report.exercised.includes('TECH-STORE'));
    info.cabinet=cabinet;
    console.log(cabinet.map(s=>[s.pointCm,s.progress,s.blocked]));
  }
  if (result instanceof Error) throw result;
  await writeFile(resolve(path,'test.json'),JSON.stringify(info,null,2)+'\n');
  console.log(JSON.stringify({id,capture:info.capture,home:info.home,layouts:info.walk?.layouts}));
};
const options={
  ...hasExtract(target)?{
    hoodPath:['hood-path',0],sanitaryWC:['sanitary-wc',0],
    sanitaryBath:['sanitary-bath',0],exhaustEast:['exhaust-east',0],
  }:{},
  ...hasJoinery(target)?{
    ovens:['kitchen-ovens',0],ovensDetail:['kitchen-ovens-detail',0],
    vanity:['wc-vanity',0],vanityDetail:['wc-vanity-detail',0],
  }:{},
  ...hasReadingNook(target)?{
    nook:['living-nook',0],nookBooks:['living-nook-books',0],
    nookSofa:['living-nook-sofa',0],nookTerrace:['living-nook-terrace',0],
  }:{},
  ...hasGableWindow(target)?{gable:['living-gable',0],gableWide:['living-gable-wide',0]}:{},
  american:['living-kylie',0],
  k1Wide:['living-k1-wide',0],plewaWide:['living-plewa-wide',0],
  k1Walk:['living-k1-angle',0,true],
  k1Menu:['living-kylie',0,true],k1Switch:['living-kylie',0,true],plewa:['living-plewa',0],
  k1Angle:['living-k1-angle',0],plewaAngle:['living-plewa-angle',0],plinth:['living-plinth',0],
  plewaDoor:['living-plewa-cleanout',0],plewaDoorOpen:['living-plewa-cleanout',0],
  plewaTerrace:['living-plewa-terrace',0],k1Roof:['living-roof',0],plewaRoof:['living-plewa-roof',0],
  rainTank:['rain-tank',0],rainGarden:['rain-garden',0],roofInlet:['roof-inlet',0],
  roofRain:['roof-rain',0],roofEdge:['roof-edge',0],roofHip:['roof-hip',0],
  roofValley:['roof-valley',0],roofCourt:['roof-court',0],
  kylie:['living-kylie',0],fire:['living-fire',0],living:['room-1-03',0],
  woodcourt:['woodcourt',0],roof:['woodcourt-roof',0],axe:['chopping-block',0],privacy:['front-privacy',0],
  sideEntry:['side-entry',0],shortenedRack:['shortened-rack',0],
  showerFixture:['shower-fixture',0],
  officeComfort:['office-comfort',0],officeEast:['office-east',0],
  kitchenAir:['kitchen-air',0],hoodDuct:['hood-duct',0],hoodOutlet:['hood-outlet',0],
  service:['core-service',0],air:['core-air',0],originalService:['core-service',1],
  laundry:['core-laundry',0],wc:['core-wc',0],climate:['climate',0],
  row:['boiler',0],originalRow:['boiler',1],
  heatingWall:['room-1-07',0],
  new:['boiler',0,true],old:['boiler',1,true],
  entry:['room-1-07',0,true],originalEntry:['room-1-07',1,true],
  cabinet:['boiler-cabinet',0],shelf:['boiler-cabinet',1],
  facade:['boiler-facade',0],originalFacade:['boiler-facade',1],
  stack:['boiler-stack',0],originalStack:['boiler-stack',1],
};
for(const id of modes.length?modes:['new','old','walk','walkDefault','controls','cabinet','shelf','facade','originalFacade']){
  if(id==='walk'||id==='walkDefault') await verify(id,['-BreziRenderProfile=performance','-BreziOutput=retina']);
  else if(id==='reading161'||id==='reading198') await verify(id,
    ['-BreziGameplay','-BreziRenderProfile=balanced','-BreziHomeQA','-BreziReadingQA','-BreziAvatarHeight='+id.slice('reading'.length)]);
  else if(id==='controls'||id==='controlsWithPhotos') await verify('controls',
    ['-BreziGameplay','-BreziRenderProfile=performance','-BreziHomeQA',...id==='controlsWithPhotos'?['-BreziDevicePhotos']:[]]);
  else {
    assert(Object.hasOwn(options,id),'Unknown view: '+id);
    const [view,layout,ui]=options[id];
    await verify(id,[ui?'-BreziOutput=4k':'-BreziOutput=retina','-BreziView='+view,'-BreziRenderProfile=balanced',
      ui?'-BreziCaptureUI':'-BreziCaptureScene','-BreziExitAfterCapture','-BreziWalkAudit',
      '-BreziWarmupFrames=240','-BreziBenchmarkFrames=240',
      ...mainMasonry&&americanViews.has(id)?['-BreziAmerican']:[],
      ...id==='k1Walk'?['-BreziChimneyCycle','-BreziChimneyWalk']:[],
      ...id==='k1Switch'?['-BreziChimneyCycle']:[],...id==='plewaDoorOpen'?['-BreziCleanoutOpen']:[],...layout?['-BreziTechnicalLayout=1']:[]],view,layout);
  }
}
await checkPackage(conf,{installed});
console.log('Verified',evidence);
