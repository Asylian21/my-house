import { Ray } from '@babylonjs/core/Culling/ray';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildCoreScene } from '../lib/archive/technical-room-scene';
import { CORE_DOORS, technicalRoomStudy } from '../lib/archive/technical-room-study';
import { buildKitchen, createInteriorMaterials } from '../lib/babylon-interior';
import { cooling, exhaust } from '../lib/archive/kitchen-air-r18.json';
import { buildKitchenExhaust, exhaustOpening } from '../lib/babylon-kitchen-air';
import { exhaust as mainExhaust } from '../lib/kitchen-air.json';
import { SERVICE_CORE_REVISION } from '../lib/technical-design';
import { KITCHEN_BEARING_WALL, KITCHEN_DESIGN } from '../lib/twin-interior';
import { SCENE_CENTER_MM, sceneXM, sceneZM } from '../lib/twin-render-frame';

const box=(mesh:AbstractMesh)=>{
  mesh.computeWorldMatrix(true);
  return mesh.getBoundingInfo().boundingBox;
};
const bounds=(meshes:AbstractMesh[])=>{
  const boxes=meshes.map(box);
  return {
    x0:SCENE_CENTER_MM.x+1000*Math.min(...boxes.map(b=>b.minimumWorld.x)),
    x1:SCENE_CENTER_MM.x+1000*Math.max(...boxes.map(b=>b.maximumWorld.x)),
    y0:SCENE_CENTER_MM.y-1000*Math.max(...boxes.map(b=>b.maximumWorld.z)),
    y1:SCENE_CENTER_MM.y-1000*Math.min(...boxes.map(b=>b.minimumWorld.z)),
    bottom:1000*Math.min(...boxes.map(b=>b.minimumWorld.y)),
    top:1000*Math.max(...boxes.map(b=>b.maximumWorld.y)),
  };
};

describe('R18 archived kitchen air systems',()=>{
  let engine:NullEngine, scene:Scene, model:ReturnType<typeof buildCoreScene>;
  const study=technicalRoomStudy('wider');
  const matches=(prefix:string)=>scene.meshes.filter(m=>m.name.startsWith(prefix));
  const [hood,,cross,turn,grille]=exhaust.axisMm;
  beforeAll(()=>{
    engine=new NullEngine();
    scene=new Scene(engine);
    scene.useRightHandedSystem=true;
    model=buildCoreScene(scene,study);
    model.setCutaway(false);
    model.setAirView('kitchen');
    scene.meshes.forEach(box);
  });
  afterAll(()=>{scene.dispose();engine.dispose();});

  it('fits the actual split case above the door, below the vault and clear of the upper fronts',()=>{
    const split=bounds(matches('KITCHEN-AIR · '));
    expect(split.x1-split.x0).toBeCloseTo(cooling.widthMm,1);
    expect(split.y0).toBeCloseTo(cooling.wallYmm,1);
    expect(split.y1-split.y0).toBeCloseTo(cooling.depthMm,1);
    expect(split.top-split.bottom).toBeCloseTo(cooling.heightMm,1);
    expect(split.bottom-CORE_DOORS.kitchen.heightMm).toBeCloseTo(520,1);
    expect(split.x0-bounds(matches('KITCHEN-RUN · horné skrinky · nadstavba')).x1).toBeCloseTo(81,1);
    for(const x of [split.x0,split.x1]){
      const ray = new Ray(new Vector3(sceneXM(x),split.top/1000,sceneZM(split.y1)),Vector3.Up(),3);
      const hit=scene.pickWithRay(ray,m=>m.name.startsWith('1.03 · šikmý SDK podhľad'));
      expect(hit?.hit).toBe(true);
      expect(hit!.distance).toBeGreaterThan(.03);
    }
  });

  it('passes through real openings in the cabinet, kitchen wall and east facade',()=>{
    const pipe=scene.getMeshByName('KITCHEN-EXHAUST · odťah digestora')!;
    const b=bounds([pipe]);
    expect(b.bottom).toBeCloseTo(hood[2],1);
    expect(b.x0).toBeCloseTo(hood[0]-exhaust.diameterMm/2,1);
    // The outlet end is normal to the falling duct, approaching one millimetre
    // past the wall on the upper side of its 150 mm cross section.
    expect(Math.abs(b.x1-grille[0])).toBeLessThan(1);
    expect(b.top).toBeLessThan(2600);
    expect(matches('KITCHEN-EXHAUST · spojka ')).toHaveLength(6);
    expect(bounds(matches('KITCHEN-EXHAUST · telo odsávača')).top).toBeCloseTo(b.bottom,1);
    expect(bounds(matches('KITCHEN-EXHAUST · rozeta · technická')).x0-
      bounds(scene.meshes.filter(m=>m.name.includes('HRV · hrdlo'))).x1).toBeGreaterThan(240);
    const stone=(m:AbstractMesh)=>m.name.startsWith('Stena nad rezom')||m.name.startsWith('KITCHEN-RUN · horné skrinky');
    const y=KITCHEN_BEARING_WALL.y1;
    const z=cross[2]+(turn[2]-cross[2])*(y-cross[1])/(turn[1]-cross[1]);
    for(const offset of [0,-73,73,91]){
      const kitchenRay=new Ray(new Vector3(sceneXM(cross[0]+offset),z/1000,sceneZM(y+90)),new Vector3(0,0,1),.43);
      const eastRay=new Ray(new Vector3(sceneXM(grille[0]-580),grille[2]/1000,sceneZM(grille[1]+offset)),Vector3.Right(),.61);
      for(const ray of [kitchenRay,eastRay])expect(scene.pickWithRay(ray,stone)?.hit).toBe(offset===91);
    }
    const chase=new Ray(new Vector3(sceneXM(hood[0]),hood[2]/1000,sceneZM(hood[1])),Vector3.Up(),.49);
    expect(scene.pickWithRay(chase,stone)?.hit).toBe(false);
  });

  it('shows the full horizontal grille above both outdoor units and beside the side door',()=>{
    const end=bounds(scene.meshes.filter(m=>m.name.startsWith('KITCHEN-EXHAUST · ')&&m.name.includes('výduchu')));
    expect(end.x0).toBeCloseTo(grille[0],1);
    expect(end.x1-end.x0).toBeCloseTo(exhaust.terminalDepthMm,1);
    expect(end.y1-end.y0).toBeCloseTo(exhaust.terminalWidthMm,1);
    expect(end.top-end.bottom).toBeCloseTo(exhaust.terminalHeightMm,1);
    expect(end.y0-study.entry.door.startYmm-study.entry.door.widthMm).toBeCloseTo(130,1);
    const units=scene.meshes.filter(m=>m.name.includes('OUTDOOR-AC-')&&m.name.endsWith('plášť'));
    expect(units).toHaveLength(2);
    const guard=scene.meshes.find(m=>m.name.includes('OUTDOOR-AC · navigačný obrys'))!;
    expect(end.bottom-bounds([guard]).top).toBeCloseTo(561,1);
    expect(bounds(units).top).toBeLessThan(bounds([guard]).top);
    expect(matches('KITCHEN-EXHAUST · lamela výduchu ')).toHaveLength(7);
  });

  it('lifts the cabinet top for the duct view only, then restores the kitchen',()=>{
    const top=matches('KITCHEN-RUN · horné skrinky · nadstavba');
    const pipe=scene.getMeshByName('KITCHEN-EXHAUST · odťah digestora')!;
    const ac=scene.getMeshByName('KITCHEN-AIR · telo')!;
    for(const view of ['duct','overview','kitchen'] as const) {
      model.setCutaway(view!=='kitchen');
      model.setExterior(view==='kitchen');
      model.setAirView(view);
      expect(pipe.isEnabled()).toBe(view!=='overview');
      expect(ac.isEnabled()).toBe(view==='kitchen');
      for(const panel of top)expect(panel.isEnabled()).toBe(view==='kitchen');
    }
  });

  it.each(['A','B'] as const)('keeps the previous grille in archive %s',heatingLayout=>{
    const archived=new Scene(engine);
    try {
      const wall=new PBRMaterial('wall',archived);
      const identity=(mesh:AbstractMesh)=>mesh;
      const ctx={scene:archived,anisotropy:1,heatingLayout,wall,soffit:wall,glassFrame:wall,chimneyMetal:wall,
        timber:wall,register:identity,realisticOnly:identity,castShadow:identity};
      buildKitchen(ctx,createInteriorMaterials(ctx));
      const grille=archived.getMeshByName('KITCHEN-RUN · odsávač · horná vratná mriežka')!;
      expect(bounds([grille]).bottom).toBeCloseTo(KITCHEN_DESIGN.upperExtension.topMm,1);
      expect(archived.getMeshByName('KITCHEN-RUN · odsávač · servisná obálka')!.metadata.ventilation)
        .toBe('recirculation-with-top-return');
      expect(archived.meshes.some(m=>/^KITCHEN-(AIR|EXHAUST) · /.test(m.name))).toBe(false);
    } finally { archived.dispose(); }
  });
});

it('takes the independent R19 hood duct all the way through the narrow pier beside the moved door',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try {
    const {exteriorDoor:door}=SERVICE_CORE_REVISION;
    const [x,y,z]=mainExhaust.axisMm.at(-1)!;
    const jamb=door.startYmm+door.widthMm;
    const east=exhaustOpening(scene,'east',{x0:27510,x1:x,y0:jamb,y1:KITCHEN_BEARING_WALL.y0},0,2600,'east');
    east.computeWorldMatrix(true);
    buildKitchenExhaust(scene,(mesh,material)=>{mesh.material=material;});
    for(const offset of [-91,-73,0,73,91]){
      const ray=new Ray(new Vector3(sceneXM(x-580),z/1000,sceneZM(y+offset)),Vector3.Right(),.61);
      expect(scene.pickWithRay(ray,m=>m===east)?.hit).toBe(Math.abs(offset)>83);
    }
    const duct=scene.getMeshByName('KITCHEN-EXHAUST · odťah digestora')!;
    expect(Math.abs(bounds([duct]).x1-x)).toBeLessThan(1);
    const grille=bounds(scene.meshes.filter(m=>m.name.includes('výduchu')));
    expect(grille.y0-jamb).toBeCloseTo(26,1);
    expect(grille.y1).toBeLessThan(KITCHEN_BEARING_WALL.y0);
    expect(grille.bottom).toBeCloseTo(z-mainExhaust.terminalHeightMm/2,1);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
