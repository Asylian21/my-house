// Independent checks of a live -BreziHomeQA report. This does not claim
// subjective appearance or macOS hardware input from simulated commands.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const stableMap = (rows, label) => {
  const values = new Map(rows.map(row => [row.id, row]));
  assert.equal(values.size, rows.length, 'Duplicate ' + label);
  assert(rows.every(row => typeof row.id === 'string' && row.id.trim()), 'Unnamed ' + label);
  return values;
};

const roomsDonor = 'e05072a294dcde585d24f4fedfc0231a317a044a856978f696d3e7edca64f45c';
export const entranceDonor = '78d4b08dc7871b99e4b5f5e73e9e888558bc2281f083662d2fe5d304901dfb55';
export const turnDonor = '586c5f162a7d4420d3bb07c5d514aab22838a66029ab2f83000f30f42bd4d90e';
export const kylieDonor = 'f3522efe045fce921ef618160a060b61d29558692189e6c7707e8c0634bd363a';
export const chimneyDonor = '0cd42a1b1fe6036caae1ff6e8381f369396abf9578478597e853d0cb151d7ae0';
export const masonryDonor = 'bed8afa1861c0b81471694d60484e8a923e854918985c6c4d87f1b477c96cf52';
export const gableDonor = '32cf553725d47d0d9417a522cd35eed27a7572674cd81b96a3623c69c58206a7';
export const windowDonor = '812f08be0db254b02a58492a4973dc9ec3c5204c24d5d154c3be480ae6df2ae0';
export const drainageDonor = 'f9826ba092a40e6971b012f2c211320832c31501ce1ca952420f949ef7864110';
export const nookDonor = '38e07d9bece65925c86cdb1fb4094e3c4dd14c5494950877a66a9879dd2d87cb';
export const tuningDonor = 'e5783bcb81bea3d56482fc8a74003af04823801b87d1a6aecc133eb9bcbc1ffb';
export const joineryDonor = '76e5340c9d67e8f3119a0c8e2f91b598318c0f7928560c3b231da07e63443217';
export const extractDonor = '0e59beb74b3227b76b063b1f56072c97a0e99ff88acbef9265bd84363f4d5ac3';
export const atticDonor = '82c36c4e3c7db6685d859a67d336fff62d7f7361b04346a535b3f1b6430ba7b1';
export const gardenDonor = '93954498ba1d5fa4d87d20e7171b4491130fda4fb2f319fc7692f397f1513049';
export const salonDonor = 'f5086af87fbb2dc399f298bcdde3acf34268b00aa814c5100d17f01635612b61';
export const hasSalon = receipt => receipt?.baselinePackageReceiptSha256 === salonDonor;
export const hasGarden = receipt => hasSalon(receipt) || receipt?.baselinePackageReceiptSha256 === gardenDonor;
export const hasAttic = receipt => hasGarden(receipt) || receipt?.baselinePackageReceiptSha256 === atticDonor;
export const hasExtract = receipt => hasAttic(receipt) || receipt?.baselinePackageReceiptSha256 === extractDonor;
export const hasJoinery = receipt => hasExtract(receipt) || receipt?.baselinePackageReceiptSha256 === joineryDonor;
// R30 keeps the R29 renderer and the R28 reading nook.
export const hasRuntimeTuning = receipt => hasJoinery(receipt) || receipt?.baselinePackageReceiptSha256 === tuningDonor;
export const hasReadingNook = receipt => hasRuntimeTuning(receipt) || receipt?.baselinePackageReceiptSha256 === nookDonor;
export const hasRoofDrainage = receipt => hasReadingNook(receipt) || receipt?.baselinePackageReceiptSha256 === drainageDonor;
export const hasGableWindow = receipt => hasRoofDrainage(receipt) || receipt?.baselinePackageReceiptSha256 === windowDonor;
export const hasAlignedGable = receipt => hasGableWindow(receipt) || receipt?.baselinePackageReceiptSha256 === gableDonor;
export const hasMasonryDefault = receipt => hasAlignedGable(receipt) || receipt?.baselinePackageReceiptSha256 === masonryDonor;
export const hasChimney = receipt => hasMasonryDefault(receipt) || receipt?.baselinePackageReceiptSha256 === chimneyDonor;
export const hasKylie = receipt => hasChimney(receipt) || receipt?.baselinePackageReceiptSha256 === kylieDonor;
export const hasTurnedBoiler = receipt => hasKylie(receipt) || receipt?.baselinePackageReceiptSha256 === turnDonor;
export const hasNorthHinges = receipt => hasTurnedBoiler(receipt) || receipt?.baselinePackageReceiptSha256 === entranceDonor;
export const northGatePoint = [1573.04298,123.07438,102];
export const hasLargerBath = receipt => hasNorthHinges(receipt) || receipt?.baselinePackageReceiptSha256 === roomsDonor;
const readingChairDonors = new Set([
  roomsDonor, entranceDonor, turnDonor, kylieDonor, chimneyDonor, masonryDonor, gableDonor, windowDonor, drainageDonor, nookDonor, tuningDonor, joineryDonor, extractDonor, atticDonor, gardenDonor, salonDonor,
  'f7fac7e5b31040a9d238c805eedded97e172c8d3eb7c582378d29b5e19c606d4',
  '66c303476cf1308a9a16ca877416edaf827ba9fd20d34686996f50d9331f3adf',
  '013470b0429187523b5198aa73e92cbcf27e9acf594ffbe77e87b60f941f6925',
  'cea8117b29d0e993af266808b7f954b15641dc21b6236bd28934334d9a2817bc',
]);
export const inheritsReadingChair = receipt => readingChairDonors.has(receipt?.baselinePackageReceiptSha256);
export const expectedPoseCount = receipt => inheritsReadingChair(receipt) ? 27 : 26;
const poseKinds = new Set(['sit','lie','swim','ladder']);
const originalPoses = [
  'seat-entry','seat-office','seat-108','seat-109','seat-sofa-1','seat-sofa-2','lie-chaise',
  ...Array.from({length:6},(_,i)=>'dining-'+i),
  'lie-110-a','lie-110-b','lie-108-a','lie-108-b','lie-109-a','lie-109-b',
  'seat-terrace-1','seat-terrace-2','seat-lounge-1','seat-lounge-2','lie-lounge','pool-swim','shaft-ladder',
];

export function verifyPoseInventory(items, receipt) {
  // Standalone reports predate the package-aware CLI. The relocated side
  // gate distinguishes them without inferring the contract from a pose count.
  const gate = items.get('SIDE-GATE')?.pointCm;
  const atGate = point => point.every((v,i)=>Math.abs(gate?.[i]-v)<.001);
  const recent = atGate([1572.76683,46.9654,102]);
  const earlier = atGate([1572.8394,66.9654,102]);
  const north = atGate(northGatePoint);
  const aligned = north || recent || earlier;
  if (receipt) {
    assert.equal(north,hasNorthHinges(receipt),'Unexpected R20 gate latch');
    assert.equal(recent,receipt.baselinePackageReceiptSha256===roomsDonor,'Unexpected R19 gate location');
  }
  const reading = receipt ? expectedPoseCount(receipt)===27 : aligned;
  assert.equal(aligned,reading,'Side gate does not match the pose inventory');
  if (reading) {
    const chair = items.get('seat-reading');
    assert.equal(chair?.kind,'sit','Missing reading chair');
    // The target extends 25 cm above the 45 cm cushion to cover the back.
    assert.deepEqual(chair.pointCm,[1156,515,70]);
  }
  const expected = [...originalPoses,...(reading ? ['seat-reading'] : [])].sort();
  assert.deepEqual([...items.values()].filter(r=>poseKinds.has(r.kind)).map(r=>r.id).sort(),expected);
  return expected;
}

export function verifyReadingPose(report,heightCm) {
  assert.deepEqual(report.failures,[]);
  assert(report.passed && report.gameTicks>100);
  assert.deepEqual(report.poses.map(p=>p.homePoseId),['seat-reading','seat-office']);
  for (const pose of report.poses) {
    assert.equal(pose.homePose,'sit');
    assert(pose.homePoseAdjustedFrames>0 && pose.homePoseProgress===1 && !pose.homePoseReturning);
    assert.equal(report.poseScreenshots[pose.homePoseId],'pose-'+pose.homePoseId+'.png');
  }
  const r=report.reading;
  assert.equal(r.heightCm,heightCm);
  for (const key of ['beforeCm','afterCm','Hips','LeftLeg','RightLeg','LeftFoot','RightFoot','LeftToeBase','RightToeBase'])
    assert(r[key]?.length===3 && r[key].every(Number.isFinite),'Missing or invalid reading pose coordinates '+key);
  assert(Math.hypot(...r.beforeCm.map((v,i)=>v-r.afterCm[i]))<=1,'Did not stand up where the interaction started');
  // Measure both ankle joints in the rotated ottoman frame. The heels
  // rest at Z=41 cm, with a different ankle offset for each shoe.
  const yaw=168*Math.PI/180;
  for (const side of ['Left','Right']) {
    const [x,y,z]=r[side+'Foot'], [tx,ty,tz]=r[side+'ToeBase'];
    const dx=x-1071,dy=y-533.1;
    assert(Math.abs(dx*Math.cos(yaw)+dy*Math.sin(yaw))<=18);
    assert(Math.abs(dy*Math.cos(yaw)-dx*Math.sin(yaw))<=21);
    assert(Math.abs(z-41-(side==='Left'?9:8.4)*r.heightCm/166.4)<1);
    assert(tz>z+4 && (tx-x)*Math.cos(yaw)+(ty-y)*Math.sin(yaw)>0);
  }
  return r;
}

function verifyJoineryControls(items) {
  const check = (id, kind, parts, point) => {
    const row = items.get(id);
    assert(row?.available && !row.remote && row.kind === kind && row.parts === parts, 'Unexpected control '+id);
    assert(row.pointCm.every((value, i) => Math.abs(value-point[i]) < .001), 'Misaligned control '+id);
  };
  assert(!items.has('KITCHEN-OVEN-DRAWER-3'), 'Obsolete drawer overlaps the lowered oven');
  check('KITCHEN-OVEN', 'appliance', 4, [851,-85.5,111]);
  check('OVEN', 'oven', 0, [849,-83,116]);
  check('KITCHEN-MICROWAVE', 'appliance', 3, [866.7,-82.75,142.6]);
  check('KITCHEN-OVEN-UPPER', 'hinged', 2, [872.8,-82.35,167]);
  check('WC-TAP', 'faucet', 0, [947,71,102]);
  check('WC-FLUSH', 'flush', 0, [833.3,176,90]);
  for (const [col,y] of [39.1,98.8,158.5].entries()) {
    for (const [row,z] of [50.9,78.9].entries())
      check(`WC-VANITY-${col+1}-${row+1}`, 'slide', 2, [909.7,y,z]);
  }
}

export function verifyHomeQA(report, receipt) {
  assert.deepEqual(report.failures, []);
  assert(report.passed && report.gameTicks > 500, 'Not enough real game frames');
  const stages = ['initial','moved','tilted','devices','reloaded'];
  assert.deepEqual(report.stages.map(stage => stage.stage), stages);
  let frame = 0;
  const [initial, moved, tilted, devices, reloaded] = report.stages.map(stage => {
    assert(stage.ready && stage.frame > frame, 'Missing/unordered frame at ' + stage.stage);
    frame = stage.frame;
    assert.deepEqual(stage.errors, []);
    const items = stableMap(stage.items,'interaction');
    assert.equal(stage.count, items.size);
    if (hasExtract(receipt)) assert.equal(items.size, 215, 'Ventilation revisions must keep every R30 control');
    for (const row of items.values()) {
      assert(row.pointCm?.length === 3 && row.pointCm.every(Number.isFinite), 'Invalid point for ' + row.id);
      assert(!row.blocked && Number.isFinite(row.level) && Number.isFinite(row.progress), 'Blocked or invalid ' + row.id);
    }
    if (hasJoinery(receipt)) verifyJoineryControls(items);
    assert.equal(stage.doors.doorCount,16+3);
    assert.equal(stage.doors.memberCount,84);
    assert.equal(stableMap(stage.doors.doors,'door').size,19);
    return items;
  });
  assert(report.stages[1].doors.doors.every(door => door.progress === 1), 'Existing door cycle did not reach open');
  assert(report.stages[3].doors.doors.every(door => door.id==='GARAGE-DOOR' || door.progress === 0),'Doors remain open');
  assert.equal(reloaded.get('GARAGE-DOOR').level,1);
  const kinds = new Set([...initial.values()].map(item => item.kind));
  for (const kind of ['light','blind','tilt','curtain','gate','garage','hinged','slide','appliance','window',
    'sit','lie','swim','ladder','tv','stove','pump','pool','boiler','flush','tub','faucet','shower','dryer',
    'washer','dishwasher','oven','hob','hood']) assert(kinds.has(kind), 'Unrepresented equipment ' + kind);
  const exercised = new Set(report.exercised);
  let moving = 0, lights = 0;
  const expected = verifyPoseInventory(initial,receipt);
  for (const [id,row] of initial) {
    if (poseKinds.has(row.kind)) continue;
    if (row.parts > 0) {
      ++moving;
      const excursion = id.startsWith('WARD-') ? report.wardrobeTravel[id] :
        row.kind==='curtain' && report.curtainTravel ? report.curtainTravel[id] : moved.get(id).progress;
      if (row.kind==='window' && report.curtainTravel && initial.has(id+'-TILT')) {
        const linked = 'CURTAIN-'+id.slice(4,id.lastIndexOf('-'));
        assert.equal(moved.get(linked)?.progress,0,'Fabric in the swing path '+linked);
        assert.equal(tilted.get(id).progress,0,'Tilt with open casement '+id);
      }
      assert.equal(excursion, 1-row.level, 'No full excursion of ' + id);
      assert.equal(devices.get(id).progress, row.level, 'Did not return ' + id);
    }
    if (row.kind === 'tilt') assert.equal(tilted.get(id).progress,1, 'Tilt ' + id);
    if (row.kind === 'light') {
      ++lights;
      assert.equal(devices.get(id).level,.375);
      assert.equal(reloaded.get(id).level,.375);
    }
    if (!['garage','tub'].includes(row.kind)) assert(exercised.has(id), 'Missing live exercise ' + id);
    if (row.kind !== 'flush') assert.equal(reloaded.get(id).level,devices.get(id).level,'Round trip '+id);
  }
  assert(moving>=20 && lights>=15, 'Incomplete fittings or lights');
  assert(devices.get('TUB').level>0 && devices.get('TUB').level<1, 'Bathtub did not fill over time');
  if (report.allPoses) {
    assert.deepEqual(report.poses.map(pose=>pose.homePoseId).sort(),expected);
    assert.deepEqual(Object.keys(report.poseScreenshots).sort(),expected);
    for (const id of expected) {
      assert(exercised.has(id),'Unverified pose '+id);
      assert(/^[a-z0-9-]+$/.test(id));
      assert.equal(report.poseScreenshots[id],'pose-'+id+'.png');
    }
  } else assert.deepEqual(report.poses.map(pose=>pose.homePose), ['sit','lie','swim','ladder']);
  for (const pose of report.poses) {
    assert.equal(initial.get(pose.homePoseId)?.kind,pose.homePose);
    assert.equal(pose.homePoseProgress,1);
    assert(pose.homePoseAdjustedFrames>0 && !pose.homePoseReturning, 'No evaluated rig for '+pose.homePose);
  }
  return {frames:report.gameTicks, devices:initial.size, moving, lights, doors:19, poses:report.poses.length};
}

// Validate the reload witness rather than trusting authoring-stage counts.
export function verifyHomeBindings(witness, fittings) {
  const sources = new Map();
  for (const actor of Object.values(witness)) {
    for (const tag of actor.tags) {
      if (!/^(BreziFitting=|BreziSwitch=|DomGate|DomGreenhouseDoor)/.test(tag)) continue;
      const list = sources.get(tag) ?? [];
      list.push(actor);
      sources.set(tag,list);
    }
  }
  const moving = new Set(), switches = new Set();
  const ids = stableMap(fittings,'fitting');
  let tilt = 0;
  for (const [id,row] of ids) {
    if (row.kind === 'switch') {
      assert.equal(sources.get('BreziSwitch='+id)?.length,1,'Missing switch '+id);
      switches.add(id);
      continue;
    }
    assert(row.parts.length>0, 'Empty assembly '+id);
    let collision = false;
    for (const part of row.parts) {
      const bound = sources.get(part.tag) ?? [];
      assert.equal(bound.length,1,'Missing or ambiguous '+part.tag);
      assert(!moving.has(part.tag),'Duplicate moving part '+part.tag);
      moving.add(part.tag);
      const component = bound[0].components.filter(c=>c.class==='/Script/Engine.StaticMeshComponent');
      assert.equal(component.length,1,'Wrong component count for '+part.tag);
      const [mesh] = component;
      const blocks = !mesh.collision.includes('NO_COLLISION') && mesh.pawnResponse.includes('ECR_BLOCK');
      collision ||= blocks;
      assert(mesh.mobility.includes('MOVABLE') || (row.kind==='window' && blocks),'Fixed part '+part.tag);
      for (const name of ['axis','tiltAxis','handleAxis']) if (part[name])
        assert(Math.abs(Math.hypot(...part[name])-1)<.0001, 'Unnormalized axis '+part.tag);
    }
    if (row.parts.some(p=>p.tiltAngle)) ++tilt;
    // Compressing the tambour into the header leaves the cabinet body in place.
    const rollsIntoHeader = row.kind==='slide' && row.parts.every(p=>p.scale?.[2]<1 && !p.move && !p.angle);
    if (!rollsIntoHeader && !['curtain','blind'].includes(row.kind)) assert(collision,'No blocker on '+id);
  }
  assert.equal(switches.size,15);
  assert.equal([...sources.keys()].filter(k=>k.startsWith('BreziFitting=')).length,moving.size);
  for (const gate of ['DomGateTrack0','DomGateTrack1','DomGateTrack2','DomGatePedestrian','DomGreenhouseDoor']) {
    const actors = sources.get(gate) ?? [];
    const meshes = actors.flatMap(a=>a.components.filter(c=>c.class==='/Script/Engine.StaticMeshComponent'));
    assert(meshes.length>1 && meshes.every(c=>c.mobility.includes('MOVABLE')),'Fixed or missing gate '+gate);
    assert.equal(meshes.filter(c=>!c.collision.includes('NO_COLLISION') && c.pawnResponse.includes('ECR_BLOCK')).length,1,'Gate blocker '+gate);
  }
  return {fittings:ids.size, tilt, moving:moving.size, switches:switches.size};
}

export async function verifyHomeFiles(path, receipt) {
  const report = JSON.parse(await readFile(path,'utf8'));
  const summary = verifyHomeQA(report,receipt);
  if (report.allPoses) {
    const images = await verifyPngFiles(path,Object.values(report.poseScreenshots));
    summary.screenshots = images.size;
  }
  if (report.devicePhotos) summary.devicePhotos = (await verifyDevicePhotos(path,report)).count;
  return summary;
}

const expectedDevices = new Map([
  ['oven-closed', [14, {'KITCHEN-OVEN':0}]],
  ['oven-open', [14, {'KITCHEN-OVEN':1}]],
  ['storage', [14, {'KITCHEN-FRIDGE':1,'KITCHEN-COOK-1-2':1,'KITCHEN-HOOD-1':1}]],
  ['dishwasher-closed', [14, {'KITCHEN-DISHWASHER':0}]],
  ['dishwasher-open', [14, {'KITCHEN-DISHWASHER':1,'KITCHEN-ISLAND-747-3':1}]],
  ['faucet', [14, {'KITCHEN-TAP':1}]],
  ['shower', [14, {SHOWER:1,'ROOM-1-05':1}]],
  ['bath', [14, {'TUB-TAP':1,'ROOM-1-11':1}]],
  ['shutter-up', [14, {'BLIND-EAST-04':0}]],
  ['shutter-down', [14, {'BLIND-EAST-04':1,'BLIND-EAST-04-TILT':.75}]],
  ['curtain', [14, {'CURTAIN-EAST-04':1}]],
  ['gate-closed', [16, {'GARDEN-GATE':0}]],
  ['gate-open', [16, {'GARDEN-GATE':1}]],
  ['side-gate', [16, {'SIDE-GATE':1}]],
  ['greenhouse', [16, {GREENHOUSE:1}]],
  ['living-dawn', [6.25, {TV:1,STOVE:1}]],
  ['living-dusk', [19.5, {TV:1,STOVE:1}]],
  ['living-night', [23, {TV:1,STOVE:1}]],
  ['tv', [23, {TV:.5}]],
  ['fire', [23, {STOVE:1}]],
  ['terrace-night', [23, {'EXT-TERRACE':1,'EXT-POOL':1,'POOL-JETS':1}]],
]);

export async function verifyDevicePhotos(path, report) {
  report ??= JSON.parse(await readFile(path,'utf8'));
  assert(report.devicePhotos && report.passed, 'Requires a successful -BreziHomeQA -BreziDevicePhotos run');
  assert.deepEqual(report.failures,[]);
  const shots = stableMap(report.deviceShots,'device shot');
  assert.deepEqual([...shots.keys()],[...expectedDevices.keys()]);
  const hasProgrammes = report.deviceShots.some(shot=>'tvChannel' in shot || 'tvLabel' in shot);
  let frame = report.stages.at(-1).frame;
  for (const [id, [hour, expected]] of expectedDevices) {
    const shot = shots.get(id);
    assert.equal(shot.file,'device-'+id+'.png');
    assert(shot.frame>frame && shot.frame<report.gameTicks && shot.settledFrames>=8, 'Stale '+id);
    frame = shot.frame;
    for (const vector of [shot.eyeCm,shot.forward]) assert(vector?.length===3 && vector.every(Number.isFinite));
    assert(Math.abs(Math.hypot(...shot.forward)-1)<1e-5 && shot.fov>20 && shot.fov<110,'Lens '+id);
    assert.equal(shot.atmosphere.hour,hour,'Clock '+id);
    assert.equal(shot.atmosphere.inTransition,false);
    assert.equal(Object.keys(shot.atmosphere.circuits).length,15);
    for (const [key, level] of Object.entries(expected)) {
      assert.equal(shot.observed[key],level,'Wrong '+key+' at '+id);
      if (key.startsWith('ROOM-') || key.startsWith('EXT-'))
        assert.equal(shot.atmosphere.circuits[key].effective,level,'Light '+key);
      if (['SHOWER','KITCHEN-TAP','TUB-TAP','POOL-JETS'].includes(key))
        assert(shot.effects.active[key]?.meshes>0,'Missing animated water '+id);
      if (['TV','STOVE'].includes(key))
        assert(shot.effects.active[key]?.lit,'Missing light '+key);
      if (key==='TV' && hasProgrammes) {
        assert.equal(shot.tvChannel,level===1 ? 1 : 2);
        assert.equal(shot.tvLabel,level===1 ? 'Príroda' : 'Umenie');
      }
    }
  }
  assert.equal(shots.get('living-night').atmosphere.nightAlpha,1);
  const images = await verifyPngFiles(path,[...shots.values()].map(s=>s.file),true);
  const differences = {};
  for (const [from,to] of [
    ['oven-closed','oven-open'],['dishwasher-closed','dishwasher-open'],
    ['shutter-up','shutter-down'],['shutter-down','curtain'],['gate-closed','gate-open'],
    ['living-dawn','living-dusk'],['living-dusk','living-night'],
  ]) {
    const a=shots.get(from), b=shots.get(to);
    for (const key of ['eyeCm','forward','fov']) assert.deepEqual(a[key],b[key],'Camera moved '+to);
    const x=images.get(a.file),y=images.get(b.file);
    assert.equal(x.length,y.length);
    let changed = 0;
    for (let k=0;k<x.length;k++) if (Math.abs(x[k]-y[k])>12) changed++;
    differences[to] = changed / x.length;
    assert(differences[to]>.002,'Near-identical paired views at '+to);
  }
  return {count:shots.size,differences};
}

// Decode standard 8-bit RGB(A) scanlines and sample luminance on a 4px grid.
// Compare pixel changes between locked views independently of compression.
function samples(raw,width,height,channels) {
  const row=width*channels+1;
  const result = new Uint8Array(Math.ceil(width/4)*Math.ceil(height/4));
  let i=0, min=255, max=0;
  for (let y=0;y<height;y++) {
    const offset=y*row, filter=raw[offset];
    for (let p=offset+1;filter && p<offset+row;p++) {
      const left = p>offset+channels ? raw[p-channels] : 0;
      const above = y>0 ? raw[p-row] : 0;
      const corner = y>0 && p>offset+channels ? raw[p-row-channels] : 0;
      if (filter===1) raw[p]+=left;
      else if (filter===2) raw[p]+=above;
      else if (filter===3) raw[p]+=(left+above)>>1;
      else {
        const a=Math.abs(above-corner), b=Math.abs(left-corner), c=Math.abs(left+above-2*corner);
        raw[p]+=a<=b && a<=c ? left : b<=c ? above : corner;
      }
    }
    if (y%4) continue;
    for (let p=offset+1; p<offset+row; p+=4*channels) {
      const brightness=(raw[p]*3 + raw[p+1]*6 + raw[p+2])/10;
      min=Math.min(min,brightness); max=Math.max(max,brightness);
      result[i++]=brightness;
    }
  }
  assert(max-min>16, 'Blank viewport');
  return result;
}

async function verifyPngFiles(path,files,readPixels=false) {
  const images = new Map();
  const seen = new Set();
  for (const file of files) {
    const bytes = await readFile(resolve(dirname(path),file));
    assert(bytes.length>128 && bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a','Invalid PNG '+file);
    assert(bytes.subarray(12,16).toString('ascii')==='IHDR');
    const width=bytes.readUInt32BE(16), height=bytes.readUInt32BE(20);
    const channels=bytes[25]===6 ? 4 : bytes[25]===2 ? 3 : 0;
    assert(width>0 && height>0 && width<=8192 && height<=8192 && bytes[24]===8 && channels>0 && bytes[28]===0);
    const idat=[];
    let ended=false;
    for (let at=8; at+12<=bytes.length;) {
      const n=bytes.readUInt32BE(at);
      assert(at+12+n<=bytes.length,'Truncated PNG '+file);
      const kind=bytes.subarray(at+4,at+8).toString('ascii');
      if (kind==='IDAT') idat.push(bytes.subarray(at+8,at+8+n));
      if (kind==='IEND') ended=at+12===bytes.length && !n;
      at+=n+12;
    }
    assert(ended && idat.length,'Incomplete PNG '+file);
    const row=width*channels+1;
    const raw=inflateSync(Buffer.concat(idat),{maxOutputLength:row*height});
    assert.equal(raw.length,row*height);
    for (let y=0;y<height;y++) assert(raw[y*row]<=4,'PNG filter '+file);
    const digest=createHash('sha256').update(raw).digest('hex');
    assert(!seen.has(digest),'Repeated viewport frame '+file);
    seen.add(digest);
    images.set(file,readPixels ? samples(raw,width,height,channels) : digest);
  }
  return images;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  assert(process.argv[2], 'Usage: node scripts/unreal/dom-home-qa.mjs /path/to/Saved/HomeQA.json [--devices]');
  const check = process.argv.includes('--devices') ? verifyDevicePhotos : verifyHomeFiles;
  console.log(await check(resolve(process.argv[2])));
}
