// Independent saved-scene checks for the R14 to R15 transition.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { contentChanges, hashFile, ROOT } from './visual-upgrade.mjs';
import { verifyHomeBindings } from './dom-home-qa.mjs';

const same = assert.deepEqual;
const read = async file => JSON.parse(await readFile(file));
const level = '/Game/Brezi/Maps/Brezi.Brezi:PersistentLevel.';
const actor = id => level+'StaticMeshActor_'+id;
const map = 'Brezi/Maps/Brezi.umap';
const folder = 'Brezi/VisualUpgrade/Dom2/Access/';
const lower = 'COLL_1ae127e9f1fef0c1bf17', upper = 'COLL_d35d193ddb56c700979f';
const gate = 'Dom 2 / DomGatePedestrian / ';
const panels = ['Wicket','WicketHardware','Collision'].map(name=>gate+name);
const side = [lower,upper,'DOM_00001','parcel_outer_raw_soil','DOM_00007','DOM_00008','verge_DOM_00007','verge_DOM_00008',
  'DOM_00051','DOM_00052','DOM_00053','DOM_00058','DOM_00059','DOM_01830','DOM_01832',
  'DOM_01834','DOM_01845','VU_Clipped_DOM_00051','VU_Clipped_DOM_00052',
  'VU_SurfaceRoundtripR1_DOM_00059','VU_Clipped_DOM_01830','VU_Clipped_DOM_01834','VU_Clipped_DOM_01845'];
const meshPath = name => folder+'Side/SM_'+name;
const rackMesh = '/Game/'+folder+'SM_ShortRack.SM_ShortRack';

export function verifyAccessDelta(clone,runtime,{editorImport=false}={}) {
  assert.equal(clone.packageReceiptSha256,'f7fac7e5b31040a9d238c805eedded97e172c8d3eb7c582378d29b5e19c606d4');
  assert(runtime?.delta,'The chair and gate require new native controls');
  const {delta,compiledGame} = runtime;
  assert.equal(delta.recipeRevision,clone.nativeQualityRecipeRevision);
  same(delta.expectedConfigHashes,clone.sourceHashes.Config);
  const changes = contentChanges(clone.sourceHashes.Source,delta.sourceHashes);
  assert(changes.every(row=>row.beforeSha256 && row.afterSha256),'Unexpected source addition or deletion');
  same(changes.map(r=>r.file),['HomeInventory.cpp','HomeQA.cpp','PawnAvatar.cpp','PawnPose.cpp',
    'PoseMesh.cpp','PoseMesh.h','WalkingTraversal.cpp'].map(file=>'BreziTwin/Brezi'+file));
  if (editorImport && !compiledGame) return;
  assert.equal(compiledGame?.configuration,'Shipping','Complete the access Shipping build');
  assert(compiledGame.linkedEntry.codeSection.sha256 && clone.nativeGame.linkedEntry.codeSection.sha256);
  assert.notEqual(compiledGame.linkedEntry.codeSection.sha256,clone.nativeGame.linkedEntry.codeSection.sha256);
}

function near(actual,expected,tolerance=.002) {
  assert.equal(actual.length,expected.length);
  for (const [i,v] of actual.entries())
    assert(Number.isFinite(v) && Math.abs(v-expected[i])<tolerance,actual+' differs from '+expected);
}

export function verifyAccessChanges(clone,changes) {
  const baseline = clone.sourceHashes.Content;
  assert.equal(baseline[map],'79ceadf89de540c5c5ec6a3d130b9d3c4fdd4685f8d76e8ddf9f7d06fc031c22');
  const edits = new Set([map,'Data/viewpoints.json','Data/walking.json','Data/hidden-collision.json']);
  const additions = new Set([folder+'SM_ShortRack.uasset', ...side.map(n=>meshPath(n)+'.uasset')]);
  for (const {file,beforeSha256,afterSha256} of changes) {
    assert(afterSha256 && (beforeSha256 ? edits : additions).delete(file), 'Unexpected access change: '+file);
    assert.equal(beforeSha256,baseline[file] ?? null);
  }
  same([...edits,...additions],[], 'Incomplete side approach or wood store');
}

function checkRack(spec,rack,prior,after,boxes) {
  const {centerMm,along,widthMm,depthMm,heightMm,baseMm} = spec;
  const [x,y,z] = [(centerMm.x-15200)/10,(10800-centerMm.y)/10,baseMm/10];
  const yaw = Math.atan2(along.x,along.y);
  near(rack.centerCm,[x,y,0]);
  near(rack.sizeCm,[depthMm/10,widthMm/10,heightMm/10]);
  near([rack.yawDegrees],[yaw*180/Math.PI]);
  const dx = (along.y*depthMm-along.x*widthMm)/20, dy = (along.y*widthMm-along.x*depthMm)/20;
  const low = [x-dx,y-dy,z], high = [x+dx,y+dy,z+heightMm/10];
  assert.equal(rack.frameActor,actor(2068));
  assert.equal(rack.frameMesh,rackMesh);
  assert.equal(rack.triangles,5868);
  assert.equal(rack.body,actor(1500));
  for (const path of [rack.frameActor,rack.body]) {
    const [center,rotation,scale]=after[path].transform;
    const hull = path===rack.body;
    near(center,[x,y,hull ? z+heightMm/20 : 0]);
    near(rotation,[0,0,Math.sin(yaw/2),Math.cos(yaw/2)],.00001);
    near(scale,hull ? rack.sizeCm.map(d=>d/100) : [1,1,1],.00001);
    near(boxes[path].min,low);
    near(boxes[path].max,high);
    prior[path].transform = prior[path].components[0].transform = after[path].transform;
  }
  prior[rack.frameActor].components[0].mesh = rackMesh;
  const [blocker] = after[rack.body].components;
  assert(blocker.collision.includes('QUERY_ONLY') && blocker.pawnResponse.includes('ECR_BLOCK') && !blocker.visible);
  near([boxes[rack.frameActor].min[1]-boxes[actor(2081)].max[1]],[spec.chimneyGapMm/10]);
  near([boxes[rack.frameActor].max[1]],[730.416957]);
  same([rack.bays,rack.rowsDeep,rack.billets],[4,2,1083]);
  same(rack.instances.map(r=>r.count),[178,160,179,191,186,189]);
  for (const [i,{actor:path,count,sha256}] of rack.instances.entries()) {
    assert.equal(path,level+'BreziVegetationPatch_'+(2411+i));
    const [log] = prior[path].components;
    assert.equal(log.mesh.split('.').at(-1),'SM_SplitLog_0'+i);
    assert.notEqual(log.orderedInstanceTransformsSha256,sha256);
    assert.match(sha256,/^[a-f0-9]{64}$/);
    log.instanceCount=count;
    log.orderedInstanceTransformsSha256=sha256;
    assert(boxes[path].min.every((v,k)=>v>low[k]) && boxes[path].max.every((v,k)=>v<high[k]),'Logs exceed the rack');
  }
  return [rack.body,rack.frameActor,...rack.instances.map(row=>row.actor)];
}

function checkGate(entrance,prior,after,boxes) {
  const {physicalStartMm:start,physicalEndMm:end,leafWidthMm}=entrance;
  const [x,y] = [(start.x+end.x-30400)/20,(21600-start.y-end.y)/20];
  const yaw = Math.atan2(end.x-start.x,end.y-start.y);
  for (const [index,path] of [2059,2060,2061].map(actor).entries()) {
    assert.equal(after[path].label,panels[index]);
    const [position,rotation,scale]=after[path].transform;
    near(position,[x,y,80]);
    near(rotation,[0,0,Math.sin(yaw/2),Math.cos(yaw/2)],.00001);
    near(scale,prior[path].transform[2],.00001);
    if (index===2) near(scale,[entrance.leafDepthMm/1000,leafWidthMm/1000,entrance.leafHeightMm/1000]);
    prior[path].transform = prior[path].components[0].transform = after[path].transform;
  }
  const centerY = path => (boxes[path].min[1]+boxes[path].max[1])/2;
  near([centerY(actor(2061)),centerY(level+'brezi-twin_node_384')],[105,105]);
}

function bounds(points) {
  const values = [0,1,2].map(i=>points.map(p=>p[i]));
  return {min:values.map(v=>Math.min(...v)),max:values.map(v=>Math.max(...v))};
}

// Check continuous ground immediately along both edges of the paving.
// The old diagonal cut left sky visible in the gap between path and lawn.
export function checkTerrain(old,mesh) {
  same(mesh.faces,old.faces);
  for (const [i,p] of mesh.points.entries()) {
    const [x,y,z]=old.points[i];
    if (x<1283.75 || x>1600 || y< -400 || y>640) near(p,[x,y,z]);
    else {
      const lip = x>1510 && p[1]>=14.8 && p[1]<=195.2;
      const grade = -1.7-9.5*(x-1283.8)/(1899.186-1283.8);
      near([p[0],p[2]],[x,lip ? Math.min(z,grade) : z]);
      assert(Math.abs(p[1]-y)<42,'Terrain moved beyond the approach');
    }
  }
  for (const y of [14.9,195.1]) {
    const spans=[];
    for (const face of mesh.faces) {
      const points=face.map(i=>mesh.points[i]);
      const edges=[];
      for (let j=0;j<3;j++) {
        const [x0,y0]=points[j], [x1,y1]=points[(j+1)%3];
        if ((y0>y)!==(y1>y)) edges.push(x0+(x1-x0)*(y-y0)/(y1-y0));
      }
      if (edges.length===2) spans.push([Math.min(...edges),Math.max(...edges)]);
    }
    let end=1330;
    for (const [a,b] of spans.sort(([a],[b])=>a-b)) {
      if (a>end+.002) break;
      end=Math.max(end,b);
    }
    assert(end>1586,'Gap beside the path at X '+end+' cm, Y '+y+' cm');
  }
}

// A moved gate must not carry vegetation onto the new paving. Only roots
// in the path plus a 12 cm margin can be removed, in native index order.
export function verifyAccessGrass(prior,after,oldRoots,newRoots) {
  const changed=[];
  assert(Object.keys(newRoots).every(path=>Object.hasOwn(oldRoots,path)));
  for (const [path,roots] of Object.entries(oldRoots)) {
    const [before] = prior[path].components;
    const [current] = after[path].components;
    const keep=[];
    let removed=0;
    for (const [i,x,y,z] of roots) {
      assert(Number.isSafeInteger(i) && i>=0 && i<before.instanceCount);
      if (x>=1284 && x<=1900 && y>=3 && y<=207) removed++;
      else keep.push([i-removed,x,y,z]);
    }
    const retained = newRoots[path] ?? [];
    assert.equal(retained.length,keep.length);
    for (const [i,row] of keep.entries()) near(retained[i],row,.005);
    if (!removed) continue;
    assert(before.collision.includes('NO_COLLISION') && !before.navigation);
    assert.equal(current.instanceCount,before.instanceCount-removed);
    assert.notEqual(current.orderedInstanceTransformsSha256,before.orderedInstanceTransformsSha256);
    assert.match(current.orderedInstanceTransformsSha256,/^[a-f0-9]{64}$/);
    before.instanceCount = current.instanceCount;
    before.orderedInstanceTransformsSha256 = current.orderedInstanceTransformsSha256;
    changed.push(path);
  }
  assert(changed.length>0,'Expected to clear grass at the pedestrian entrance');
  return changed;
}

function checkSide(spec,prior,panelBefore,panelAfter) {
  same(Object.keys(panelAfter).sort(),Object.keys(panelBefore).sort());
  const paths = [];
  for (const [name,old] of Object.entries(panelBefore)) {
    const mesh = panelAfter[name];
    const path = old.actor;
    if (!side.includes(name)) {
      same(mesh,old);
      if (panels.includes(name)) paths.push(path);
      continue;
    }
    paths.push(path);
    const file = '/Game/'+meshPath(name)+'.SM_'+name;
    same([mesh.actor,mesh.asset,mesh.levels],[path,file,1]);
    assert.equal(prior[path].components[0].mesh,old.asset);
    prior[path].components[0].mesh = file;
    assert.equal(mesh.faces.length,old.faces.length);
    assert.equal(mesh.points.length,old.points.length);
    assert.notDeepEqual(mesh.points,old.points);
    assert(mesh.points.every(p=>p.length===3 && p.every(Number.isFinite)));
    const road = name.endsWith('DOM_00058') || name.endsWith('DOM_00059');
    if (name==='DOM_00001' || name==='parcel_outer_raw_soil') {
      checkTerrain(old,mesh);
    } else if (road) {
      const face=(spec.doorFaceXmm-15200)/10;
      const roadX=(spec.curb.gateStart.x-15200)/10;
      for (const [x,y,z] of mesh.points) {
        const end=y<105 ? 'End' : 'Start';
        near([y],[end==='End' ? 15 : 195]);
        const mid=(spec['boundary'+end+'Mm'].x-15200)/10;
        const far=(spec.curb['gate'+end].x-15200)/10;
        near([x],[x<1300 ? face : x>1800 ? far : mid]);
        near([z],[z< -11.5 ? -12 : -1.5-9.5*(x-face)/(roadX-face)]);
      }
      if (name==='DOM_00058') {
        let area=0;
        for (const face of mesh.faces) {
          const [[x1,y1],[x2,y2],[x3,y3]]=face.map(i=>mesh.points[i]);
          const signed=((x2-x1)*(y3-y1)-(x3-x1)*(y2-y1))/2;
          assert(signed<0,'Invalid walk surface winding');
          area-=signed;
        }
        near([area],[180*((spec.curb.gateStart.x+spec.curb.gateEnd.x)/20-1520-face)],.1);
      }
    } else {
      same(mesh.faces,old.faces);
      for (const [i,point] of mesh.points.entries()) {
        const [x,y,z]=old.points[i];
        near([point[2]],[z]);
        if (name.includes('018') || [lower,upper].includes(name)) {
          if (x<1550 || y<=-8 || y>=138) near(point,[x,y,z]);
          else near(point,[x+.15,y+39.964,z],.05);
        } else if (name.includes('00007') || name.includes('00008')) {
          if (y>=780 || y<=-1369.7) near(point,[x,y,z]);
          else assert(point[1]>=y-.001 && point[1]<=y+40.001);
        } else if (x<1880 || y< -76 || y>206) near(point,[x,y,z]);
        else near([point[1]],[y+40]);
      }
    }
  }
  assert.equal(paths.length,side.length+panels.length);
  near([bounds(panelAfter[lower].points).max[1],bounds(panelAfter[upper].points).min[1]],[45,165],.026);
  return paths.sort();
}

async function checkData(config,clone,pass,report,after,panels,boxes) {
  const donor = file=>read(resolve(clone.sourceProject,'Content/Data',file));
  const file = name=>resolve(config.project,'Content/Data',name);
  const views = await donor('viewpoints.json');
  same(pass.views.map(v=>v.id),['side-entry','shortened-rack']);
  for (const view of pass.views) {
    assert(!views.views.some(v=>v.id===view.id) && view.label && view.walking===false);
    assert(view.horizontalFovDegrees>0 && view.horizontalFovDegrees<180);
    assert([view.eyeCm,view.targetCm].every(p=>p.length===3 && p.every(Number.isFinite)));
    assert.notDeepEqual(view.eyeCm,view.targetCm);
    views.views.push(view);
  }
  near([pass.views[0].eyeCm[1],pass.views[0].targetCm[1]],[105,105]);
  same(await read(file('viewpoints.json')),views);
  same(verifyHomeBindings(after,await read(file('dom-fittings.json'))),{fittings:144,tilt:15,moving:537,switches:15});
  same(report.bindings,{verifiedActors:537,verifiedSwitches:15,dataSha256:clone.sourceHashes.Content['Data/dom-fittings.json']});
  for (const [name,groups,ids,key] of [
    ['walking.json',['walkSurfaces','staticBlockers'],['DOM_00007','DOM_00008','DOM_00058'],'objectId'],
    ['hidden-collision.json',['objects'],[lower,upper],'id'],
  ]) {
    const expected=await donor(name), actual=await read(file(name));
    for (const group of groups) for (const id of ids) {
      const original=expected[group].find(v=>v[key]===id);
      const next=actual[group].find(v=>v[key]===id);
      const frame=bounds(panels[id].points);
      for (const side of ['min','max']) {
        near(next.nativeBoundsCm[side],frame[side]);
        near(boxes[panels[id].actor][side],frame[side]);
      }
      original.nativeBoundsCm=next.nativeBoundsCm;
    }
    same(actual,expected,'Unexpected change to '+name);
  }
  for (const name of ['scene.json','walking.json','hidden-collision.json']) {
    const source = name==='scene.json' ? resolve(config.output,'geometry',name) : file(name);
    assert.equal(await hashFile(resolve(config.output,'final-geometry',name)),await hashFile(source));
  }
}

export async function verifyAccessContent(config,clone,changes,report) {
  verifyAccessChanges(clone,changes);
  const source = resolve(ROOT,'lib/side-access.json');
  const spec = await read(source);
  assert.equal(report.productSha256,await hashFile(source));
  assert.equal(report.productSha256,'dcd9d6b51d293a883922abfb15909ff8a3fbb78dbe75d59f6b73e894c88eabff');
  for (const name of ['dom-access-import.py','dom_access_wood.py','dom_woodpile.py','dom_side_approach.py',
    'dom_fittings.py','dom_fittings_geometry.py','visual-upgrade-import.py','performance-optimize.py',
    'garden-gate-clear.py','garden-corner-layout.py'])
    assert.equal(report.pipelineFiles[name], await hashFile(resolve(import.meta.dirname,name)),'Unpinned input: '+name);
  same(report.passes.map(p=>p.kind),['side-access']);
  const [pass]=report.passes;
  const [before,after,priorBoxes,boxes,priorSide,afterSide,oldRoots,newRoots] = await Promise.all([
    'visual-baseline-witness.json','dom2-reloaded-witness.json','door-before.json','door-after.json',
    'side-before.json','side-after.json','side-grass-before.json','side-grass-after.json'].map(async name=>{
    const file = resolve(config.output,name);
    assert.equal(await hashFile(file),report.witnesses[name]);
    return read(file);
  }));
  assert.equal(report.witnesses['visual-baseline-witness.json'],'7dde11dd4786c4427e36e3445a209369056c64aa0d5eb5569188dc505aa395da');
  assert.equal(report.witnesses['side-before.json'],'acc48e769341baa95cb820c3bffd43fd8f8a1ee439c612cc6118edc7455177a7');
  assert.equal(report.witnesses['side-grass-before.json'],'595a39aba38554de5fd152d288baf19eba494ae904f78f407058f069297d6266');
  same([Object.keys(before).length,Object.keys(after).length,report.verifiedOriginalActors,report.verifiedReloadedActors],
    [6828,6826,6828,6826]);
  const removed=[actor(2069),actor(2070)];
  same(report.removedActors,Object.fromEntries(removed.map(path=>[path,before[path].label])));
  same(report.addedActors,[]);
  for (const path of removed) { delete before[path]; delete priorBoxes[path]; }
  const rackChanges = checkRack(spec.firewoodRack,pass.rack,before,after,boxes);
  checkGate(spec.gate,before,after,boxes);
  const grass = verifyAccessGrass(before,after,oldRoots,newRoots);
  assert.equal(grass.length,7);
  const total = roots=>Object.values(roots).reduce((sum,rows)=>sum+rows.length,0);
  assert.equal(total(oldRoots)-total(newRoots),53);
  same(pass.approach,[...checkSide(spec,before,priorSide,afterSide),...grass].sort());
  same(report.changedActors,[...rackChanges,...pass.approach].sort());
  for (const path of report.changedActors) {
    if (Object.hasOwn(boxes,path)) priorBoxes[path]=boxes[path];
    else delete priorBoxes[path];
  }
  same(boxes,priorBoxes,'Unexpected unrelated change to bounds');
  for (const [path,actor] of Object.entries(before)) same(after[path],actor,'Unexpected actor change: '+path);
  await checkData(config,clone,pass,report,after,afterSide,boxes);
}
