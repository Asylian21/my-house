// R24→R25 fireplace revision and R25→R26 O11 correction. Distances are Unreal cm
// except for the shared profiles (plan mm, X/Z section, extruded along plan Y).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { require as loadTS } from 'tsx/cjs/api';

const root=resolve(import.meta.dirname,'../..');
const files=['lib/kylie-xtra.ts','lib/kylie-geometry.ts','lib/twin-render-frame.ts','lib/kylie-masonry.ts',
  'lib/living-gable.ts','lib/gable-window.ts','lib/twin-site.ts','lib/twin-active-house.ts','lib/twin-roof.ts',
  'lib/twin-living-layouts.ts','scripts/unreal/dom-gable-export.mjs'];
const pins=()=>Object.fromEntries(files.map(file=>[file,createHash('sha256').update(readFileSync(resolve(root,file))).digest('hex')]));
export const replacementMeshes=['Chase','Elbow','Trim','Plaster','LarchWest','LarchWedge','Pane','Bottom','Upright','Diagonal'];
export const windowMeshes=['Plaster','LarchWedge','Pane','Bottom','Upright','Diagonal'];
const dom=n=>'DOM_'+String(n).padStart(5,'0');

export function gableTargets(){
  const targets={};
  function add(names,action){
    for(const name of names){
      assert(!targets[name],name);
      targets[name]=action;
    }
  }
  // The R24 assets have baked world coordinates. Pin the far edge while
  // adjusting the other one, retaining the native section, bevel and shader.
  const stretch=(fixed,oldEdge,newEdge)=>{
    const sx=(newEdge-fixed)/(oldEdge-fixed);
    return {sx,dx:fixed*(1-sx)};
  };
  for(const name of ['Chase','Elbow','Trim'])add(['K1Part='+name],{mesh:name});
  for(const [id,west] of [[191,634],[192,584],[193,634]])add([dom(id)],stretch(west,684,699));
  add([dom(1557),'VU_Clipped_'+dom(1557)],stretch(634.3,684,699));
  add([dom(186),'VU_Rounded_'+dom(186)],{dx:15});
  add([dom(187)],{relabel:true}); // fixed east jamb, only the old size in its label changes
  for(const n of [188,189]) add([dom(n),'VU_Rounded_'+dom(n)],stretch(876.2,691.8,706.8));
  add([dom(190)],stretch(877,691,706));

  // Collision originals, shadow proxies and visible clipped surfaces must
  // share exactly the same new profile. No collision or material reclassification.
  for(const [id,mesh] of [[199,'Plaster'],[63,'LarchWest'],[61,'LarchWedge']])
    add([dom(id),'VU_Clipped_'+dom(id),'VU_SurfaceRoundtripR1_'+dom(id)],{mesh});
  add([dom(200),'VU_Clipped_'+dom(200)],{mesh:'Pane'});
  for(const [n,mesh] of ['Bottom','Upright','Diagonal'].entries())
    add([dom(201+n),'VU_Rounded_'+dom(201+n),'VU_Clipped_NATIVE_00'+(597+n)],{mesh});

  add([dom(1422),'PH_'+dom(1422)],stretch(954.1,894,884));
  add([dom(1423),dom(1424)],{...stretch(952.4,895.7,885.7),dy:-1.6});
  add(['COLL_8952a8da9687ac20618c'],stretch(1234.1,894,884));
  const tv='Dom | MEDIA-1422-';
  add([tv+'outside'],stretch(954.1,894,884));
  add([tv+'inside'],stretch(952.3,895.8,885.8));
  for(const n of [1,2,3]){
    add([tv+'1-'+n+'-0'],stretch(953.88,894.22,884.22));
    add([tv+'1-'+n+'-1'],{dx:-10}); // move hardware without stretching it
  }
  const table={dy:3.7};
  for(let n=1457;n<=1525;n++) add(n<=1519?[dom(n),'PH_'+dom(n)]:[dom(n)],table);
  for(let seat=1466;seat<=1511;seat+=9) for(const n of [seat,seat+7])
    add(['RU_'+dom(n),'VU_Seating_'+dom(n)],table);
  add(['VU_Clipped_DOM_01458','VU_Clipped_DOM_01459','COLL_c7cf003b41c7ac1c1886',
    'VU_DiningTurnedStoneware','Dom2 | Interior | Dining','AV-ROOM-1-03-emitter-1','AV-ROOM-1-03-emitter-2'],table);
  return targets;
}

function convert(part,{vertices,indices,uvs,finish,label}){
  const verticesCm=vertices.map(row=>row.map(v=>v/10));
  assert.equal(uvs.length,verticesCm.length);
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=indices.slice(i,i+3).map(k=>verticesCm[k]);
    const [u,v,w]=b.map((x,j)=>x-a[j]),[r,s,t]=c.map((x,j)=>x-a[j]);
    assert(Math.hypot(v*t-w*s,w*r-u*t,u*s-v*r)>1e-8,part+' degenerate triangle '+i/3);
    [indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]]; // UE normal AC × AB
  }
  return {verticesCm,indices,uvs,finish,label};
}

export function exportGable({windowOnly=false}={}){
  const sourceHashes=pins();
  const {K1,k1Masonry}=loadTS('../../lib/kylie-masonry.ts',import.meta.url);
  const {StovePart}=loadTS('../../lib/kylie-geometry.ts',import.meta.url);
  const {SCENE_CENTER_MM:center}=loadTS('../../lib/twin-render-frame.ts',import.meta.url);
  const {gableWindowProfiles,gableWindowProfilesR25}=loadTS('../../lib/gable-window.ts',import.meta.url);
  const profiles=windowOnly?gableWindowProfiles:gableWindowProfilesR25;
  const {LIVING_DINING_FITOUT_B:living}=loadTS('../../lib/twin-living-layouts.ts',import.meta.url);
  assert.deepEqual(living.dining.tableCenterMm,{x:22950,y:16363});
  assert.deepEqual(living.tvWall.rectMm,{x0:24040,y0:18598,x1:27541,y1:19035});
  const parts=windowOnly?{}:k1Masonry();
  const requested=windowOnly?windowMeshes:replacementMeshes;
  for(const [key,y0,y1,finish] of [
    ['plaster',19035,19535,'plaster'],['larchWest',19535,19591,'larch'],['larchWedge',19535,19591,'larch'],
    ['pane',19373,19397,'glass'],...['bottom','upright','diagonal'].map(key=>[key,19335,19435,'metal'])
  ]){
    const name=key[0].toUpperCase()+key.slice(1);
    if(!requested.includes(name))continue;
    const part=new StovePart(name,finish);
    const loop=[...profiles[key]];
    const area=loop.reduce((a,[x,z],i)=>{const [u,v]=loop[(i+1)%loop.length];return a+x*v-z*u;},0);
    assert(Math.abs(area)>1,name);
    if(area<0) loop.reverse();
    part.prism(loop,y0,y1,(x,z,y)=>[x-center.x,center.y-y,z]);
    // Keep the larch grain vertical on both gable sections.
    if(finish==='larch')part.uvs=part.vertices.map(([x,y,z])=>[(x+(y+8735)*.25)/2860,1-z/2440]);
    parts[name]=part;
  }
  const meshes=Object.fromEntries(requested.map(k=>[k,convert(k,parts[k])]));
  const targets=gableTargets();
  assert.deepEqual(pins(),sourceHashes);
  if(windowOnly){
    const selected=Object.entries(targets).filter(([,v])=>requested.includes(v.mesh));
    return {schemaVersion:2,sourceHashes,product:K1,meshes,targets:Object.fromEntries(selected)};
  }
  return {schemaVersion:1,sourceHashes,product:K1,meshes,targets};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2);
  const windowOnly=args.at(-1)==='--r26';
  if(windowOnly)args.pop();
  assert(args.length<2 && !args[0]?.startsWith('--'),'Expected [output.json] [--r26]');
  const data=JSON.stringify(exportGable({windowOnly}))+'\n';
  if(args[0]) writeFileSync(args[0],data);
  else process.stdout.write(data);
}
