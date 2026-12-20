// Convert the native corner study to Unreal centimetres with the engine's face order.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { require as loadTS } from 'tsx/cjs/api';

const root=resolve(import.meta.dirname,'../..');
const files=['lib/kylie-xtra.ts','lib/kylie-geometry.ts','lib/twin-render-frame.ts','lib/kylie-masonry.ts','scripts/unreal/dom-chimney-export.mjs'];
const pins=()=>Object.fromEntries(files.map(file=>[file,createHash('sha256').update(readFileSync(resolve(root,file))).digest('hex')]));
const sourceHashes=pins();
const {K1,k1Masonry}=loadTS('../../lib/kylie-masonry.ts',import.meta.url);
const meshes={};
for(const [part,{vertices,indices,uvs,finish,label}] of Object.entries(k1Masonry())){
  const verticesCm=vertices.map(row=>row.map(v=>v/10));
  assert.equal(uvs.length,verticesCm.length);
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=indices.slice(i,i+3).map(k=>verticesCm[k]);
    const [u,v,w]=b.map((x,j)=>x-a[j]),[r,s,t]=c.map((x,j)=>x-a[j]);
    assert(Math.hypot(v*t-w*s,w*r-u*t,u*s-v*r)>1e-8,part+' degenerate triangle '+i/3);
    // Native normals are computed with AC x AB.
    [indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
  }
  meshes[part]={verticesCm,indices,uvs,finish,label};
}
assert.deepEqual(pins(),sourceHashes);
const data=JSON.stringify({schemaVersion:1,sourceHashes,product:K1,meshes})+'\n';
if(process.argv[2]) writeFileSync(process.argv[2],data);
else process.stdout.write(data);
