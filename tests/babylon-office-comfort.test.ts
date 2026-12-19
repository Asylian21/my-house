import { Ray } from '@babylonjs/core/Culling/ray';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, it } from 'vitest';
import { buildInterior, buildOfficeComfort, buildOfficeSkirting } from '../lib/babylon-interior';
import { TwinSceneController } from '../lib/babylon-scene';
import { cooling, formerOpening } from '../lib/office-comfort.json';
import { armchair, footstool } from '../lib/reading-corner.json';
import { swingHits } from './floor-plan-geometry';
import { INTERIOR_DOORS, INTERIOR_ROOMS, OFFICE_FITOUT } from '../lib/twin-interior';
import { SCENE_CENTER_MM, sceneXM, sceneZM } from '../lib/twin-render-frame';
import type { HeatingModelId } from '../lib/technical-design';

const room=INTERIOR_ROOMS.find(room=>room.id===OFFICE_FITOUT.roomId)!;
const identity=(mesh:AbstractMesh)=>mesh;
const chair='OFFICE-CHAIR · ', stool='OFFICE-FOOTSTOOL · ', split='OFFICE-AIR · ';
const skirts=room.number+' · soklová lišta východ';

function build(heatingLayout:HeatingModelId){
  const engine=new NullEngine(), scene=new Scene(engine);
  scene.useRightHandedSystem=true;
  const wall=new PBRMaterial('office test',scene);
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

function bounds(meshes:AbstractMesh[]){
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

describe('Office corner in the rendered house',()=>{
  it.each(['A','B','B-wall'] as const)('builds the matching facade, skirting and furniture in %s',layout=>{
    const {scene,dispose}=build(layout);
    try{
      const active=layout==='B-wall';
      const has=(id:string)=>scene.meshes.some(m=>m.name.includes(id));
      expect(has('FRONT-07')).toBe(true);
      expect(has(formerOpening.id)).toBe(!active);
      expect(has(chair)).toBe(active);
      expect(has(stool)).toBe(active);
      expect(has(split)).toBe(active);
      const east=scene.meshes.filter(m=>m.name.startsWith(skirts));
      // Both layers of the real wall must continue across the former sash.
      for(const y of [formerOpening.startYmm+10,cooling.centerYmm,formerOpening.startYmm+formerOpening.widthMm-10]){
        const ray=new Ray(new Vector3(sceneXM(cooling.wallXmm-50),1.6,sceneZM(y)),Vector3.Right(),.8);
        const wall=scene.multiPickWithRay(ray,m=>m.name.startsWith('Východná fasáda · úsek '))!;
        expect(wall).toHaveLength(active?2:0);
        const trims=east.filter(m=>bounds([m]).y0<y&&bounds([m]).y1>y);
        expect(trims).toHaveLength(active?1:0);
        if(active)expect(bounds(trims).x1).toBeCloseTo(cooling.wallXmm,1);
      }
    }finally{dispose();}
  });

  it('places the west-facing split clear of the cabinet, ceiling and armchair',()=>{
    const {scene,dispose}=build('B-wall');
    try{
      const meshes=scene.meshes.filter(m=>m.name.startsWith(split));
      const b=bounds(meshes);
      expect(b.x1).toBeCloseTo(cooling.wallXmm,1);
      expect(b.x1-b.x0).toBeCloseTo(cooling.depthMm,1);
      expect(b.y1-b.y0).toBeCloseTo(cooling.widthMm,1);
      expect((b.y0+b.y1)/2).toBeCloseTo(formerOpening.startYmm+formerOpening.widthMm/2,1);
      expect(b.bottom).toBeCloseTo(cooling.bottomMm,1);
      expect(room.clearHeightMm-b.top).toBeCloseTo(105,1);
      expect(b.y0-OFFICE_FITOUT.cabinet.footprintMm.y1).toBeCloseTo(348,1);
      expect(room.rectsMm[1].y1-b.y1).toBeGreaterThan(250);
      expect(bounds([scene.getMeshByName(split+'čelný kryt')!]).x0).toBeCloseTo(b.x0,1);
      expect(scene.getMeshByName(split+'telo')!.metadata.model).toBe(cooling.model);
      const upholstery=scene.meshes.filter(m=>m.name.startsWith(chair)&&m.isVisible);
      expect(bounds(upholstery).x1).toBeLessThan(b.x0);
      expect(meshes.every(m=>!m.checkCollisions)).toBe(true);
    }finally{dispose();}
  });

  it('keeps the angled wingback and matching footstool in separate guards outside the entry and printer',()=>{
    const {scene,dispose}=build('B-wall');
    try{
      const door=INTERIOR_DOORS.find(d=>d.id==='DOOR-102-104')!;
      const [c,f]=([[chair,armchair],[stool,footstool]] as const).map(([prefix,spec])=>{
        const furniture=scene.meshes.filter(m=>m.name.startsWith(prefix));
        const visible=furniture.filter(m=>m.isVisible);
        const guard=furniture.filter(m=>m.checkCollisions);
        expect(guard).toHaveLength(1);
        expect(guard[0].isVisible).toBe(false);
        expect(guard[0].metadata.walkCollisionOnly).toBe(true);
        expect(guard[0].rotation.y).toBeCloseTo(spec.degreesSouthOfWest*Math.PI/180,5);
        const box=bounds(guard);
        expect(swingHits(door,box)).toBe(false);
        expect((box.x0+box.x1)/2).toBeCloseTo(spec.centerXmm,1);
        expect((box.y0+box.y1)/2).toBeCloseTo(spec.centerYmm,1);
        const b=bounds(visible);
        expect(b.bottom).toBeCloseTo(0,1);
        expect(b.top).toBeCloseTo(spec.heightMm,1);
        expect(visible.filter(m=>m.name.startsWith(prefix+'drevená noha '))).toHaveLength(4);
        const local=visible.map(m=>m.getBoundingInfo().boundingBox);
        // The hand-shaped roll on each arm stays just inside the nominal box.
        for(const [axis,span] of [['x',spec.depthMm],['z',spec.widthMm]] as const){
          const min=1000*Math.min(...local.map(b=>b.minimum[axis]));
          const max=1000*Math.max(...local.map(b=>b.maximum[axis]));
          expect(Math.abs(min+span/2)).toBeLessThan(1);
          expect(Math.abs(max-span/2)).toBeLessThan(1);
        }
        return box;
      });
      expect(c.x0-OFFICE_FITOUT.chair.footprintMm.x1).toBeGreaterThan(950);
      expect(c.x0-OFFICE_FITOUT.clearEntryRectMm.x1).toBeGreaterThan(1000);
      expect(c.y0-OFFICE_FITOUT.cabinet.footprintMm.y1).toBeGreaterThan(150);
      expect(OFFICE_FITOUT.whiteboard.footprintMm.y0-c.y1).toBeGreaterThan(170);
      expect(c.x1).toBeLessThan(cooling.wallXmm-cooling.depthMm);
      expect(f.x0-OFFICE_FITOUT.clearEntryRectMm.x1).toBeGreaterThan(400);
      expect(f.y0-OFFICE_FITOUT.chair.footprintMm.y1).toBeGreaterThan(350);
      expect(f.x1).toBeLessThan(c.x0);
      const angle=armchair.degreesSouthOfWest*Math.PI/180;
      const dx=armchair.centerXmm-footstool.centerXmm, dy=armchair.centerYmm-footstool.centerYmm;
      expect(armchair.degreesSouthOfWest).toBe(footstool.degreesSouthOfWest);
      expect(Math.abs(dy*Math.cos(angle)-dx*Math.sin(angle))).toBeLessThan(1);
      expect(Math.hypot(dx,dy)-(armchair.depthMm+footstool.depthMm)/2).toBeCloseTo(199,0);
      expect(bounds([scene.getMeshByName(chair+'sedák')!]).top).toBeCloseTo(armchair.seatHeightMm,1);
      expect(scene.getMeshByName(chair+'sedák')!.material).toBe(scene.getMeshByName(stool+'sedák')!.material);
      expect(scene.getMeshByName(chair+'bedrový vankúš')).toBeNull();
      const stitches=scene.meshes.filter(m=>m.name.startsWith(chair+'prešitie · '));
      expect(stitches).toHaveLength(8);
      expect(bounds(stitches).top).toBeLessThan(700);
      for(const name of ['sedák','chrbtový vankúš','hlavová opierka','krídlo 1','krídlo 2','podrúčka 1','podrúčka 2']){
        const m=scene.getMeshByName(chair+name)!.material as PBRMaterial;
        expect(m.albedoTexture?.name).toContain('living-boucle-ecru-albedo');
        expect(m.bumpTexture?.name).toContain('boucle-taupe-normal');
      }
    }finally{dispose();}
  });

  it('matches the office-only extraction to the active house',()=>{
    const {scene,context,materials,dispose}=build('B-wall');
    try{
      const relevant=(m:AbstractMesh)=>[split,chair,stool,room.number+' · soklová lišta'].some(prefix=>m.name.startsWith(prefix));
      const original=scene.meshes.filter(relevant);
      const before=scene.meshes.length;
      buildOfficeComfort(context,materials);
      buildOfficeSkirting(context,materials);
      const extracted=scene.meshes.slice(before);
      const description=(m:AbstractMesh)=>{
        m.computeWorldMatrix(true);
        return {name:m.name,rect:bounds([m]),visible:m.isVisible};
      };
      expect(extracted.map(description)).toEqual(original.map(description));
    }finally{dispose();}
  });
});
