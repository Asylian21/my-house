// Export joined roof, frames, short-arm stock and hardscape in UE centimetres.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { ROOT, hashFile } from './visual-upgrade.mjs';

assert(process.env.DOM_VISUAL_OUTPUT);
const out = resolve(process.env.DOM_VISUAL_OUTPUT,'assets/drevnik');
const inputs = ['lib/side-access.json','lib/twin-active-site.ts','lib/twin-render-frame.ts',
  'lib/babylon-firewood-rack.ts','lib/twin-roof.ts','lib/babylon-woodcourt-paving.ts','scripts/unreal/dom-drevnik-export.mjs'];
const sources = Object.fromEntries(await Promise.all(inputs.map(async name=>[name,await hashFile(resolve(ROOT,name))])));
const engine = new NullEngine();
const server = await createServer({root:ROOT,configFile:false,appType:'custom',
  server:{middlewareMode:true,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
try {
  const {createWoodcourtPaving}=await server.ssrLoadModule('/lib/babylon-woodcourt-paving.ts');
  const {createWoodcourtRack}=await server.ssrLoadModule('/lib/babylon-firewood-rack.ts');
  const scene=new Scene(engine);
  const {long,short,roof}=createWoodcourtRack(scene);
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
  const parts={Frame:[extract(long.frame)],Roof:[extract(roof)],ReturnFrame:[extract(short.frame)],
    ReturnLogs:short.firewood.map(extract),Paving:createWoodcourtPaving(scene).map(extract)};
  await mkdir(out,{recursive:true});
  await writeFile(resolve(out,'model.json'),JSON.stringify({sources,parts}));
  console.log(Object.fromEntries(Object.entries(parts).map(([k,parts])=>[k,parts.reduce((n,p)=>n+p.faces.length,0)])));
} finally {
  engine.dispose();
  await server.close();
}
