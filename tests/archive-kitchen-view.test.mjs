import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Scene } from '@babylonjs/core/scene.js';
import { createServer } from 'vite';
import { archivedKitchenViewCorrection, correctArchivedKitchenView } from '../scripts/archive-kitchen-view-correction.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const source=path=>readFile(resolve(root,path),'utf8');
const meshBounds=mesh=>{
  mesh.computeWorldMatrix(true);
  const b=mesh.getBoundingInfo().boundingBox;
  return {x0:b.minimumWorld.x*1000+15200,x1:b.maximumWorld.x*1000+15200,
    y0:10800-b.maximumWorld.z*1000,y1:10800-b.minimumWorld.z*1000};
};

test('archived kitchen views touch their own walls and retain the original layouts and snapshot bytes',async t=>{
  const server=await createServer({root,configFile:false,plugins:[archivedKitchenViewCorrection()],
    cacheDir:'node_modules/.vite-archive-kitchen-test',server:{middlewareMode:true},appType:'custom'});
  t.after(()=>server.close());
  const helper=await server.ssrLoadModule('/lib/kitchen-wall-alignment.ts');

  for(const version of ['v1','v2'])await t.test(`${version}: real back worktop, fridge and collision carcass meet the wall`,async()=>{
    const model=await server.ssrLoadModule(`/versions/${version}/lib/twin-interior.ts`);
    const {buildInterior}=await server.ssrLoadModule(`/versions/${version}/lib/babylon-interior.ts`);
    const wall=model.INTERIOR_WALLS.find(w=>w.id==='IW-KITCHEN-BACK').rectMm;
    const kitchen=model.KITCHEN_RUN;
    assert.equal(kitchen.rectMm.y0,wall.y1);
    assert.equal(kitchen.fridgeUnitRectMm.y0,wall.y1);
    assert.equal(kitchen.rectMm.y1-kitchen.rectMm.y0,601);
    assert.equal(kitchen.peninsulaRectMm.y0,12544);
    assert.equal(kitchen.peninsulaRectMm.x1,27541);
    assert.equal(kitchen.eastReturnRectMm.y0,11550);

    const engine=new NullEngine();
    const scene=new Scene(engine);
    try{
      const material=name=>new PBRMaterial(name,scene);
      buildInterior({scene,anisotropy:1,wall:material('wall'),soffit:material('soffit'),glassFrame:material('frame'),
        chimneyMetal:material('metal'),timber:material('timber'),register:mesh=>mesh,realisticOnly:mesh=>mesh,castShadow:mesh=>mesh});
      for(const name of ['KITCHEN-RUN · pracovná doska z tmavého kremeňa','KITCHEN-RUN · FRIDGE-600 · vstavaná chladnička s mrazničkou',
        'KITCHEN-RUN · spodné skrinky zadnej linky 2300 mm']){
        const mesh=scene.getMeshByName(name);
        assert(mesh,`Missing historical kitchen mesh: ${name}`);
        assert(Math.abs(meshBounds(mesh).y0-wall.y1)<.01,`${name} leaves a rear gap`);
        if(name.includes('spodné skrinky'))assert.equal(mesh.checkCollisions,true);
      }
    }finally{scene.dispose();engine.dispose();}
  });

  await t.test('all current and v2 study kitchens meet the actual wall without overlaps',async()=>{
    for(const prefix of ['lib','versions/v2/lib']){
      const concept=await server.ssrLoadModule(`/${prefix}/floor-plan-concept.ts`);
      const experiment=await server.ssrLoadModule(`/${prefix}/floor-plan-experiment.ts`);
      const models=[...['private','nested','wardrobe','vestibule'].map(layout=>concept.createConcept({...concept.DEFAULT_CONCEPT,layout})),
        concept.createConcept(concept.DEFAULT_CONCEPT,true),experiment.createExperiment(experiment.DEFAULT_EXPERIMENT)];
      for(const model of models){
        const r=helper.studyKitchenRunRect(model.walls);
        assert.equal(r.y0,helper.kitchenBackWallFaceMm(model.walls));
        assert.equal(r.y1-r.y0,600);
        assert.equal(r.x1-r.x0,2450);
        for(const wall of model.walls)assert(!(r.x0<wall.rectMm.x1&&r.x1>wall.rectMm.x0&&r.y0<wall.rectMm.y1&&r.y1>wall.rectMm.y0),
          `${prefix} kitchen intersects ${wall.id}`);
      }
    }
  });

  await t.test('frozen sources keep their original digests and the adapter only targets their kitchen views',async()=>{
    for(const version of ['v1','v2']){
      const snapshot=JSON.parse(await source(`versions/${version}/snapshot.json`));
      const files=snapshot.files.filter(file=>/\/lib\/(?:twin|babylon)-interior\.ts$/.test(file.destination)||/\/app\/koncept-2d\/(?:standard|experiment)-studio\.tsx$/.test(file.destination));
      for(const file of files){
        const text=await source(file.destination);
        const restored=version==='v1'?text.replaceAll('@/versions/v1/','@/').replaceAll('/v1-assets/','/assets/'):
          [...snapshot.replacements].reverse().reduce((value,[from,to])=>value.replaceAll(to,from),text);
        assert.equal(createHash('sha256').update(restored).digest('hex'),file.sha256,file.destination);
        const transformed=correctArchivedKitchenView(text,resolve(root,file.destination));
        assert(transformed,`Adapter did not recognize ${file.destination}`);
        assert.equal(correctArchivedKitchenView(transformed,resolve(root,file.destination)+'?rsc'),null,
          `A second transform must not move ${file.destination} again`);
        if(file.destination.endsWith('.tsx')){
          assert(transformed.startsWith("'use client';"));
          assert(transformed.includes('data-kitchen-back="wall-aligned"'));
        }
      }
    }
    assert.equal(correctArchivedKitchenView('unchanged',resolve(root,'lib/twin-interior.ts')),null);
    assert.equal(correctArchivedKitchenView('unchanged',resolve(root,'versions/v1/lib/twin-site.ts')),null);
  });
});
