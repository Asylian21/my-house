// Export the same placed meshes used by the interactive web model. No browser or GPU.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Logger } from '@babylonjs/core/Misc/logger.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { require as loadTS } from 'tsx/cjs/api';

const root=resolve(import.meta.dirname,'../..');
const files=['lib/reading-corner.json','lib/babylon-office-comfort.ts','lib/twin-render-frame.ts',
  'scripts/unreal/dom-reading-export.mjs'];
const pins=()=>Object.fromEntries(files.map(file=>[file,
  createHash('sha256').update(readFileSync(resolve(root,file))).digest('hex')]));
const sourceHashes=pins();
const {buildReadingChair}=loadTS('../../lib/babylon-office-comfort.ts',import.meta.url);
const meshes=[];
Logger.LogLevels=Logger.NoneLogLevel;
const engine=new NullEngine();
const scene=new Scene(engine);
scene.useRightHandedSystem=true;
try {
  buildReadingChair(scene,1,(mesh,material)=>{
    const matrix=mesh.computeWorldMatrix(true);
    const position=mesh.getVerticesData('position'),uv=mesh.getVerticesData('uv');
    const indices=Array.from(mesh.getIndices());
    assert(position.length && uv?.length===position.length/3*2 && indices.length%3===0,mesh.name);
    const verticesCm=[],uvs=[];
    for(let i=0;i<position.length/3;i++){
      const {x,y,z}=Vector3.TransformCoordinates(Vector3.FromArray(position,3*i),matrix);
      verticesCm.push([100*x,100*z,100*y]);
      uvs.push([uv[i*2],uv[i*2+1]]);
    }
    // Swapping Babylon Y and Z reverses orientation. Keep UE's clockwise winding.
    const det=matrix.determinant();
    assert(Number.isFinite(det) && det!==0);
    if(det>0) for(let j=0;j<indices.length;j+=3)
      [indices[j+1],indices[j+2]]=[indices[j+2],indices[j+1]];
    meshes.push({name:mesh.name,material:material.name,verticesCm,uvs,indices});
  });
  assert.equal(meshes.length,scene.meshes.length,'Unregistered office mesh');
} finally {
  scene.dispose();
  engine.dispose();
}
assert.deepEqual(pins(),sourceHashes,'Reading corner changed while exporting');
const data=JSON.stringify({schemaVersion:1,sourceHashes,meshes})+'\n';
if(process.argv[2]) writeFileSync(process.argv[2],data);
else process.stdout.write(data);
