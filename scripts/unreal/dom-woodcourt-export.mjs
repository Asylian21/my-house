// Take the actual web meshes, including axe bevel, end grain and bark, into
// the editable UE map. Preserve the existing R15 log instances and their LODs.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { ROOT, hashFile } from './visual-upgrade.mjs';

assert(process.env.DOM_VISUAL_OUTPUT);
const out = resolve(process.env.DOM_VISUAL_OUTPUT,'assets/woodcourt');
const inputs = ['lib/side-access.json','lib/twin-active-site.ts','lib/twin-render-frame.ts',
  'lib/babylon-firewood-rack.ts','lib/babylon-chopping-block.ts','scripts/unreal/dom-woodcourt-export.mjs'];
const sources = Object.fromEntries(await Promise.all(inputs.map(async name=>[name,await hashFile(resolve(ROOT,name))])));
const engine = new NullEngine();
const server = await createServer({root:ROOT,configFile:false,appType:'custom',
  server:{middlewareMode:true,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
try {
  const {createChoppingBlock}=await server.ssrLoadModule('/lib/babylon-chopping-block.ts');
  const {createFirewoodRack}=await server.ssrLoadModule('/lib/babylon-firewood-rack.ts');
  const {RETURN_RACK,WOODCOURT_FENCE,SITE_FENCE}=await server.ssrLoadModule('/lib/twin-active-site.ts');
  const scene=new Scene(engine);
  const rack=createFirewoodRack(scene,RETURN_RACK), block=createChoppingBlock(scene);
  function extract(mesh) {
    const xyz=mesh.getVerticesData('position'), transform=mesh.computeWorldMatrix(true);
    const points=[];
    for (let i=0;i<xyz.length;i+=3) {
      const p=Vector3.TransformCoordinates(Vector3.FromArray(xyz,i),transform);
      points.push([100*p.x,100*p.z,100*p.y]);
    }
    const indices=mesh.getIndices(), faces=[];
    // Swapping Babylon Y and Z reverses triangle order.
    for(let i=0;i<indices.length;i+=3)faces.push([indices[i],indices[i+2],indices[i+1]]);
    const {albedoColor,roughness,metallic}=mesh.material;
    assert(points.length && faces.length && albedoColor);
    return {points,faces,color:[...albedoColor.asArray(),(Math.min(roughness,.96)+(metallic>.5?1:0))/2]};
  }
  const parts={ReturnFrame:[extract(rack.frame)],ReturnLogs:rack.firewood.map(extract),BlockAxe:block.parts.map(extract)};
  const fence={points:WOODCOURT_FENCE.pointsMm,style:SITE_FENCE.visualProposal,treatment:WOODCOURT_FENCE.treatment};
  await mkdir(out,{recursive:true});
  await writeFile(resolve(out,'model.json'),JSON.stringify({sources,parts,fence}));
  console.log(Object.fromEntries(Object.entries(parts).map(([k,parts])=>[k,parts.reduce((n,p)=>n+p.faces.length,0)])));
} finally {
  engine.dispose();
  await server.close();
}
