import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { TwinSceneController } from '../lib/babylon-scene';
import type { HeatingModelId } from '../lib/technical-design';
import { expect } from 'vitest';
import { buildInterior } from '../lib/babylon-interior';
import { SCENE_CENTER_MM } from '../lib/twin-render-frame';

const identity=(mesh:AbstractMesh)=>mesh;

export function buildHouse(heatingLayout:HeatingModelId){
  const engine=new NullEngine(), scene=new Scene(engine);
  scene.useRightHandedSystem=true;
  const wall=new PBRMaterial('house test',scene);
  const context={scene,anisotropy:1,wall,soffit:wall,glassFrame:wall,chimneyMetal:wall,timber:wall,
    register:identity,realisticOnly:identity,castShadow:identity,heatingLayout,livingLayout:'B' as const};
  const materials=buildInterior(context);
  const shell=Object.assign(Object.create(TwinSceneController.prototype),context,{
    materials:new Proxy({},{get:()=>wall}),realisticMaterials:new Proxy({},{get:()=>wall}),
    appearance:identity,larchFor:()=>wall,doors:{register:()=>{}},renderQuality:{anisotropy:1},
  });
  shell.buildRealisticHouseShell();
  for(const mesh of scene.meshes) mesh.computeWorldMatrix(true);
  return {scene,context,materials,dispose:()=>{scene.dispose();engine.dispose();}};
}

export function bounds(meshes:AbstractMesh[]){
  expect(meshes.length).toBeGreaterThan(0);
  const boxes=meshes.map(m=>m.getBoundingInfo().boundingBox);
  return {
    x0:SCENE_CENTER_MM.x+1000*Math.min(...boxes.map(b=>b.minimumWorld.x)),
    x1:SCENE_CENTER_MM.x+1000*Math.max(...boxes.map(b=>b.maximumWorld.x)),
    y0:SCENE_CENTER_MM.y-1000*Math.max(...boxes.map(b=>b.maximumWorld.z)),
    y1:SCENE_CENTER_MM.y-1000*Math.min(...boxes.map(b=>b.minimumWorld.z)),
    bottom:1000*Math.min(...boxes.map(b=>b.minimumWorld.y)),
    top:1000*Math.max(...boxes.map(b=>b.maximumWorld.y)),
  };
}
