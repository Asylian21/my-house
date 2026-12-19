import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { expect, it } from 'vitest';
import { buildBathroomFitout, createInteriorMaterials } from '../lib/babylon-interior';
import { BATHROOM_FITOUT, INTERIOR_WALLS } from '../lib/twin-interior';
import { SCENE_CENTER_MM } from '../lib/twin-render-frame';
import column from '../lib/shower-column.json';

it('connects both shower inlets and the overhead spray to the tiled utility partition',()=>{
  const engine=new NullEngine(), scene=new Scene(engine);
  try {
    scene.useRightHandedSystem=true;
    const wall=new PBRMaterial('test',scene);
    const identity=(mesh:AbstractMesh)=>mesh;
    const context={scene,anisotropy:1,wall,soffit:wall,glassFrame:wall,chimneyMetal:wall,timber:wall,
      register:identity,realisticOnly:identity,castShadow:identity,heatingLayout:'B-wall' as const};
    buildBathroomFitout(context,createInteriorMaterials(context));
    const part=(name:string)=>{
      const mesh=scene.getMeshByName(`${BATHROOM_FITOUT.id} · WALK-IN-1250 · ${name}`)!;
      mesh.computeWorldMatrix(true);
      const {minimumWorld:lo,maximumWorld:hi}=mesh.getBoundingInfo().boundingBox;
      return {x:SCENE_CENTER_MM.x+500*(lo.x+hi.x),y0:SCENE_CENTER_MM.y-1000*hi.z,
        y1:SCENE_CENTER_MM.y-1000*lo.z,bottom:1000*lo.y,top:1000*hi.y};
    };
    const partition=INTERIOR_WALLS.find(w=>w.id===column.wallId)!.rectMm;
    expect([partition.y0,partition.y1]).toEqual([7601,7741]);
    const mixer=part('čierna termostatická batéria');
    const riser=part('matne čierna sprchová tyč');
    const arm=part('rameno hlavovej sprchy');
    const neck=part('spoj hlavice s ramenom');
    const head=part('čierna hlavová sprcha 240');
    for(const [index,name] of ['prívod vody 1','prívod vody 2','horný úchyt tyče'].entries()){
      const pipe=part(name), plate=part('rozeta · '+name);
      expect(plate.y1).toBeCloseTo(partition.y0-column.tileThicknessMm,2);
      expect(plate.y0).toBeCloseTo(pipe.y1,2);
      expect(plate.x).toBeCloseTo(pipe.x,2);
      expect(pipe.x).toBeCloseTo(mixer.x+[-75,75,0][index],2);
      expect(pipe.y0).toBeCloseTo(index<2?mixer.y1:column.riserYmm,2);
    }
    expect(riser.bottom).toBeCloseTo(mixer.top,2);
    expect(riser.top).toBeCloseTo((arm.bottom+arm.top)/2,2);
    expect(neck.top).toBeCloseTo(riser.top,2);
    expect(neck.bottom).toBeCloseTo(head.top,2);
    expect(head.y1).toBeLessThan(riser.y0);
    expect(head.y0).toBeGreaterThan(BATHROOM_FITOUT.shower.glassPanelMm.y1);
    expect(head.y1).toBeLessThan(BATHROOM_FITOUT.shower.footprintMm.y1);
  } finally { scene.dispose(); engine.dispose(); }
});
