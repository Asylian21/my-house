import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { verifyDevicePhotos, verifyHomeQA } from '../scripts/unreal/dom-home-qa.mjs';

const root = resolve(import.meta.dirname,'..');
const source = resolve(root,'unreal/BreziTwin/Source/BreziTwin');
const release = resolve(root,'output/unreal/interior-textiles-workshop-20261119');
const audit = resolve(release,'visual-native-audit.json');
const witness = resolve(release,'visual-baseline-witness.json');
const read = file => JSON.parse(readFileSync(file,'utf8'));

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

test('current equipment references unique C/B/B scene anchors', {skip:!existsSync(audit)||!existsSync(witness)}, () => {
  const meshes = read(audit).meshes;
  const actors = read(witness);
  const cpp = readFileSync(resolve(source,'BreziHomeInventory.cpp'),'utf8');
  const shift = read(resolve(root,'lib/technical-equipment.json')).partitionShiftMm/10;
  const shower = read(resolve(root,'lib/shower-column.json'));
  assert.equal(shift,15);
  const westOffsets = {'WC-TAP':shift,'BATH-TAP':shift/2,WASHER:shift,DRYER:shift};
  const matches = [...cpp.matchAll(/\{TEXT\("([A-Z-]+)"\), TEXT\("[^"]+"\), TEXT\("[^"]+"\), TEXT\("(\w+)"\), TEXT\("(DOM_\d+)"\), \{([^}]+)\}, \{([^}]+)\}/g)];
  const ids = new Set();
  for (const [,id,kind,tag,point,emitter] of matches) {
    assert(!ids.has(id),'Duplicate '+id);
    ids.add(id);
    const world = point.split(',').map(Number);
    // Map the facade-side boiler back to the original regulator anchor.
    // Account for the moved partition and the shorter vanity.
    const toOriginal = ([x,y,z], mouth=false) => {
      if (kind==='boiler') return [1005.1-(y-266.9),200.5+(x-1205.5),z];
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
    const anchor = toOriginal(world);
    if (kind==='boiler') {
      assert.equal(tag,'DOM_00793');
      const led = toOriginal(emitter.split(',').map(Number));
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
      const [x,y,z] = toOriginal(emitter.split(',').map(Number),true);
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
