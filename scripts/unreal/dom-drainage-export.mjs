import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { require as load } from 'tsx/cjs/api';

const root=resolve(import.meta.dirname,'../..');
const files=['lib/rainwater-site.ts','lib/rainwater-geometry.ts','lib/twin-active-site.ts','lib/roof-metalwork.ts','lib/roof-drainage.ts','lib/twin-roof.ts','lib/twin-render-frame.ts',
  'lib/twin-active-house.ts','lib/twin-site.ts','scripts/unreal/dom-drainage-export.mjs'];
export function exportDrainage(){
  const {SCENE_CENTER_MM:center}=load('../../lib/twin-render-frame.ts',import.meta.url);
  const {roofMetalwork}=load('../../lib/roof-metalwork.ts',import.meta.url);
  const {edge,outlets,panelShiftZ,gutterLength}=load('../../lib/roof-drainage.ts',import.meta.url);
  const {siteMetalwork}=load('../../lib/rainwater-geometry.ts',import.meta.url);
  const {gardenTank,buffer,gravity,trace}=load('../../lib/rainwater-site.ts',import.meta.url);
  const meshes={};
  for(const [key,{vertices,indices,uvs,finish,label}] of Object.entries({...roofMetalwork(),...siteMetalwork()})){
    // Plan Y changes sign. This reflection already gives UE its clockwise winding.
    const verticesCm=vertices.map(([x,y,z])=>[(x-center.x)/10,(center.y-y)/10,z/10]);
    assert(verticesCm.length===uvs.length&&indices.length%3===0);
    for(let i=0;i<indices.length;i+=3){
      const [a,b,c]=indices.slice(i,i+3).map(j=>verticesCm[j]);
      const [x,y,z]=b.map((v,j)=>v-a[j]),[u,v,w]=c.map((v,j)=>v-a[j]);
      assert(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>1e-6,'Zero area '+key+' '+i/3);
    }
    meshes[key]={verticesCm,indices,uvs,finish,label};
  }
  const sources=Object.fromEntries(files.map(f=>[f,createHash('sha256').update(readFileSync(resolve(root,f))).digest('hex')]));
  const stations=outlets.map(o=>({id:o.id,x:o.x,y:o.y,pathMm:trace(o).points}));
  return {schemaVersion:2,sources,gutterLength,stations,gardenTank,buffer,gravity,
    solarMoveCm:[edge.panelShift/10,0,panelShiftZ/10],meshes};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const model=exportDrainage();
  writeFileSync(process.argv[2],JSON.stringify(model));
  console.log('Rainwater',model.gutterLength,'mm',model.stations.length,'outlets');
}
