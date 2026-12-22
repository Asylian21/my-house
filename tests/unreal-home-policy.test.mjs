import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { verifyDevicePhotos, verifyHomeQA, verifyPoseInventory, verifyReadingPose } from '../scripts/unreal/dom-home-qa.mjs';

const root = resolve(import.meta.dirname,'..');
const source = resolve(root,'unreal/BreziTwin/Source/BreziTwin');
const release = resolve(root,'output/unreal/interior-textiles-workshop-20261119');
const audit = resolve(release,'visual-native-audit.json');
const witness = resolve(release,'visual-baseline-witness.json');
const read = file => JSON.parse(readFileSync(file,'utf8'));
const {toilet,vanity} = read(resolve(root,'lib/guest-wc.json'));
const stack = read(resolve(root,'lib/kitchen-appliance-stack.json'));
const toiletX = (toilet.footprintMm.x0 + toilet.footprintMm.x1)/2;
const {tap,basin} = vanity;
const inventory = readFileSync(resolve(source,'BreziHomeInventory.cpp'),'utf8');
const effects = readFileSync(resolve(source,'BreziHomeEffects.cpp'),'utf8');
const equipment = [...inventory.matchAll(/\{TEXT\("([A-Z-]+)"\), TEXT\("[^"]+"\), TEXT\("[^"]+"\), TEXT\("(\w+)"\), TEXT\("(DOM_\d+)"\), \{([^}]+)\}, \{([^}]+)\}/g)]
  .map(([,id,kind,tag,point,emitter])=>({id,kind,tag,point:point.split(',').map(Number),emitter:emitter.split(',').map(Number)}));
const planMm = ([x,y,z]) => [15200 + 10*x,10800 - 10*y,10*z];

test('native reach, selection, movement, reversals and dimmer policy', t => {
  const dir = mkdtempSync(resolve(tmpdir(),'dom-home-policy-'));
  const binary = resolve(dir,'home');
  try {
    for (const flags of [['-O0'], ['-O2','-DNDEBUG']]) {
      execFileSync('c++',['-std=c++17','-Wall','-Wextra','-Werror',...flags,
        resolve(import.meta.dirname,'unreal-home-policy.cpp'),'-o',binary],{timeout:30000});
      t.diagnostic(execFileSync(binary,[],{timeout:5000,encoding:'utf8'}).trim());
    }
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('guest WC controls and water effects follow the basin, spout and cistern', () => {
  const faucet = equipment.find(item=>item.id==='WC-TAP');
  assert.deepEqual([faucet.kind,faucet.tag],['faucet','DOM_00902']);
  const [controlX,controlY,controlZ] = planMm(faucet.point);
  assert(controlX>=tap.x-20 && controlX<=tap.x && controlY===tap.y && controlZ===tap.spoutZ+10);
  assert.deepEqual(planMm(faucet.emitter),[tap.outletX,tap.y,tap.spoutZ]);
  assert(tap.outletX>basin.x0 && tap.outletX<basin.x1 && tap.y>basin.y0 && tap.y<basin.y1);
  const [,floor] = effects.match(/if \(Id == TEXT\("WC-TAP"\)\) return ([\d.]+)f/);
  assert(Number(floor)*10>=basin.z0 && Number(floor)*10<=basin.z0+5, 'Water misses the bowl floor');

  const flush = equipment.find(item=>item.id==='WC-FLUSH');
  const {concealedCisternRectMm:cistern,footprintMm:bowl} = toilet;
  assert.deepEqual([flush.kind,flush.tag],['flush','DOM_00891']);
  assert.equal(toiletX,(cistern.x0+cistern.x1)/2);
  assert.deepEqual(planMm(flush.point),[toiletX,cistern.y1+8,900]);
  const [x,y,z] = planMm(flush.emitter);
  assert.equal(x,toiletX);
  assert(y>cistern.y1 && y<bowl.y1 && z===toilet.seatElevationMm+10);
  const [,waterY,waterZ] = effects.match(/Item\.Origin = P\.X > 0\. \? FVector\(P\.X,([\d.]+),([\d.]+)\)/);
  const [,surfaceY,surfaceZ] = planMm([0,Number(waterY),Number(waterZ)]);
  assert(surfaceY>cistern.y1 && surfaceY<bowl.y1 && surfaceZ>0 && surfaceZ<toilet.seatElevationMm);
});

test('oven controls stay on the upper fascia and the glow follows the lowered oven', () => {
  const device = equipment.find(item=>item.id==='OVEN');
  assert.deepEqual([device.kind,device.tag],['oven','DOM_00661']);
  const {oven,centerXmm,frontYmm} = stack;
  for (const [x,y,z] of [planMm(device.point),planMm(device.emitter)]) {
    assert(Math.abs(x-centerXmm)<=1 && y>=frontYmm && y<=frontYmm+15);
    assert(z>=oven.bottomMm+oven.heightMm-100 && z<=oven.bottomMm+oven.heightMm);
  }
  const [,offset] = effects.match(/K == TEXT\("oven"\)[^}]+Glow\(Item, P \+ FVector\(([-.\d,]+)\), Flame/);
  const [x,y,z] = planMm(offset.split(',').map((v,i)=>device.emitter[i]+Number(v)));
  assert(Math.abs(x-centerXmm)<=1 && y>frontYmm && y<frontYmm+100);
  assert(Math.abs(z-(oven.bottomMm+oven.heightMm/2))<10, 'Oven glow detached from the door');
});

test('current equipment references unique C/B/B scene anchors', {skip:!existsSync(audit)||!existsSync(witness)}, () => {
  const meshes = read(audit).meshes;
  const actors = read(witness);
  const shift = read(resolve(root,'lib/technical-equipment.json')).partitionShiftMm/10;
  const shower = read(resolve(root,'lib/shower-column.json'));
  assert.equal(shift,-7);
  const westOffsets = {'BATH-TAP':shift/2,WASHER:shift,DRYER:shift};
  const ids = new Set();
  for (const {id,kind,tag,point,emitter} of equipment) {
    assert(!ids.has(id),'Duplicate '+id);
    ids.add(id);
    // Map the facade-side boiler back to the original regulator anchor.
    // Account for the moved partition and the longer vanity.
    const toOriginal = ([x,y,z], mouth=false) => {
      // Rebase on the November oven bottom, tap outlet and flush plate centre.
      if (id==='OVEN') return [x,y,z+(850-stack.oven.bottomMm)/10];
      if (id==='WC-FLUSH') return [x+(23733-toiletX)/10,y,z];
      if (id==='WC-TAP') return [x+(24490-tap.outletX)/10,y+(tap.y-10245)/10,z+(1024-tap.spoutZ)/10];
      if (kind==='boiler') return [2220.1-x,433.4-y,z];
      if (kind==='shower') {
        // The control and spray nozzle share a half-turn, each around its own centre.
        const newX = (shower.centerXmm-15200)/10;
        const newY = (10800-(mouth ? shower.headYmm : shower.mixerYmm))/10;
        const newZ = (mouth ? shower.headZmm : shower.mixerZmm)/10;
        assert.equal(tag,'DOM_00923');
        assert.deepEqual([x,y],[newX,newY]);
        return [1182+newX-x,(mouth ? 382 : 412.3)+newY-y,(mouth ? 203.5 : 106.75)+z-newZ];
      }
      return [x+(westOffsets[id]??0),y,z];
    };
    const anchor = toOriginal(point);
    if (kind==='boiler') {
      assert.equal(tag,'DOM_00793');
      const led = toOriginal(emitter);
      assert(Math.hypot(led[0]-1075.2115,led[1]-200.5,led[2]-137.1)<.15, 'Detached boiler LEDs');
    }
    const candidates = meshes.filter(m=>actors[m.actor]?.tags?.includes(tag));
    assert(candidates.some(m=>{
      const c = actors[m.actor].components.find(c=>c.path===m.component);
      const [translation,rotation,scale]=c.transform;
      assert.deepEqual(rotation,[0,0,0,1],id+' rotated unexpectedly');
      return anchor.every((coord,k)=> coord >= m.localBounds.min[k]*scale[k]+translation[k]-8 &&
        coord <= m.localBounds.max[k]*scale[k]+translation[k]+8);
    }), 'No scene anchor for '+id+' / '+tag);
    if (kind==='faucet' || kind==='shower') {
      const [x,y,z] = toOriginal(emitter,true);
      // The visible rain disk is a separate component above its wall mixer.
      const mouth = kind==='shower' ? 'DOM_00922' : tag;
      const part = meshes.find(m=>actors[m.actor]?.tags?.includes(mouth));
      const {min,max} = part.localBounds;
      assert([x,y,z].every((v,k)=>v>=min[k]-.01 && v<=max[k]+.01), 'Detached jet '+id);
      if (kind==='shower') {
        assert(Math.abs(z-min[2])<.15 && Math.abs(2*x-min[0]-max[0])<.1 && Math.abs(2*y-min[1]-max[1])<.1);
      } else if (id==='KITCHEN-TAP') {
        // The arched tube ends at 118 cm, 21.5 cm ahead of the vertical 24 mm pipe.
        assert(Math.abs(x-(min[0]+max[0])/2)<.1 && Math.abs(y-(min[1]+1.2+21.5))<.1);
        assert(z>=118 && z<=118.6,'Stream disconnected from curved nozzle');
      } else assert(z-min[2]<.6,'Jet not at the underside of '+id);
    }
  }
  assert.equal(ids.size,21);
  const old = read(resolve(release,'Project/BreziTwin/Content/Data/doors.json'));
  assert(old.doors.every(d=>!ids.has(d.id)));
});

test('reading chair requires both evaluated feet on the ottoman and a return to the same standing position',()=>{
  const poses=['seat-reading','seat-office'].map(homePoseId=>({
    homePoseId,homePose:'sit',homePoseProgress:1,homePoseAdjustedFrames:75,homePoseReturning:false,
  }));
  const reading={
    heightCm:161,beforeCm:[1108,597,82.65],afterCm:[1108,597,82.65],Hips:[1153,516,60],
    LeftLeg:[1122,531,59],RightLeg:[1118,514,59],LeftFoot:[1079,542,49.7],RightFoot:[1075,521,49.1],
    LeftToeBase:[1068,545,60],RightToeBase:[1063,523,60],
  };
  const report={reading,poses,passed:true,failures:[],gameTicks:331,
    poseScreenshots:Object.fromEntries(poses.map(p=>[p.homePoseId,'pose-'+p.homePoseId+'.png']))};
  assert.equal(verifyReadingPose(report,161),reading);
  assert.throws(()=>verifyReadingPose(report,198));
  for (const change of [{LeftFoot:[1130,542,49.7]},{RightFoot:[1075,521,33]},
    {LeftToeBase:[1068,545,49]},{RightToeBase:[1100,523,60]},{afterCm:[1112,597,82.65]}])
    assert.throws(()=>verifyReadingPose({...report,reading:{...reading,...change}},161));
  assert.throws(()=>verifyReadingPose({...report,poses:poses.slice(0,1)},161));
});

test('the reading chair is additional to the 26 prior poses and has a dedicated target',()=>{
  const old = {baselinePackageReceiptSha256:'65b8fc988b33f6791ca54b023bd9b5b7e97a0347e7bfd81590ee38ae61587799'};
  const canopy = {baselinePackageReceiptSha256:'cea8117b29d0e993af266808b7f954b15641dc21b6236bd28934334d9a2817bc'};
  const access = {baselinePackageReceiptSha256:'f7fac7e5b31040a9d238c805eedded97e172c8d3eb7c582378d29b5e19c606d4'};
  const names = ['seat-entry','seat-office','seat-108','seat-109','seat-sofa-1','seat-sofa-2','lie-chaise',
    'dining-0','dining-1','dining-2','dining-3','dining-4','dining-5','lie-110-a','lie-110-b',
    'lie-108-a','lie-108-b','lie-109-a','lie-109-b','seat-terrace-1','seat-terrace-2','seat-lounge-1',
    'seat-lounge-2','lie-lounge','pool-swim','shaft-ladder'];
  const items = new Map(names.map(id=>[id,{id,kind:'sit'}]));
  items.set('SIDE-GATE',{id:'SIDE-GATE',kind:'gate',pointCm:[1572.7,27,102]});
  assert.equal(verifyPoseInventory(items,old).length,26);
  assert.throws(()=>verifyPoseInventory(items,canopy));
  assert.throws(()=>verifyPoseInventory(items,access));
  items.get('SIDE-GATE').pointCm=[1572.8394,66.9654,102];
  assert.throws(()=>verifyPoseInventory(items));
  items.set('seat-reading',{id:'seat-reading',kind:'sit',pointCm:[1156,515,70]});
  assert.equal(verifyPoseInventory(items,access).length,27);
  assert.equal(verifyPoseInventory(items,canopy).length,27);
  const largerBath = {baselinePackageReceiptSha256:'e05072a294dcde585d24f4fedfc0231a317a044a856978f696d3e7edca64f45c'};
  assert.throws(()=>verifyPoseInventory(items,largerBath));
  const gate = items.get('SIDE-GATE'), previous = gate.pointCm;
  gate.pointCm = [1572.76683,46.9654,102];
  assert.equal(verifyPoseInventory(items,largerBath).length,27);
  assert.equal(verifyPoseInventory(items).length,27);
  assert.throws(()=>verifyPoseInventory(items,access));
  assert.throws(()=>verifyPoseInventory(items,old));
  const north = {baselinePackageReceiptSha256:'78d4b08dc7871b99e4b5f5e73e9e888558bc2281f083662d2fe5d304901dfb55'};
  assert.throws(()=>verifyPoseInventory(items,north));
  gate.pointCm = [1573.04298,123.07438,102];
  assert.equal(verifyPoseInventory(items,north).length,27);
  assert.throws(()=>verifyPoseInventory(items,largerBath));
  gate.pointCm = previous;
  assert.throws(()=>verifyPoseInventory(items,old));
  items.get('seat-reading').pointCm[2]=45;
  assert.throws(()=>verifyPoseInventory(items,access));
  items.get('seat-reading').pointCm[2]=70;
  items.delete('seat-office');
  assert.throws(()=>verifyPoseInventory(items,access));
});

test('QA verifier rejects partial, failed and synthetic empty runs',()=>{
  assert.throws(()=>verifyHomeQA({passed:true,failures:[],gameTicks:4}));
  assert.throws(()=>verifyHomeQA({passed:true,failures:['bad binding'],gameTicks:1900}));
  assert.throws(()=>verifyHomeQA({passed:true,failures:[],gameTicks:1900,stages:[]}));
});

test('equipment photos require a complete dedicated run and unique frame IDs',async()=>{
  const normal = {passed:true,failures:[],devicePhotos:false};
  await assert.rejects(verifyDevicePhotos('',normal),/BreziDevicePhotos/);
  const shot = {id:'oven-open'};
  const partial = {...normal,devicePhotos:true,deviceShots:[shot]};
  await assert.rejects(verifyDevicePhotos('',partial),{code:'ERR_ASSERTION'});
  await assert.rejects(verifyDevicePhotos('',{...partial,deviceShots:[shot,shot]}),/Duplicate device shot/);
});
