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
import { buildHouse } from './babylon-house-fixture';
import { exhaust as mainExhaust, sanitary } from '../lib/kitchen-air.json';
import { HEATING_MODELS, SERVICE_CORE_REVISION } from '../lib/technical-design';
import { INTERIOR_WALLS, KITCHEN_BEARING_WALL, KITCHEN_DESIGN } from '../lib/twin-interior';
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
    expect([...matches('WC-EXHAUST'),...matches('BATH-EXHAUST')]).toHaveLength(0);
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
      expect(archived.meshes.some(m=>/^(?:KITCHEN-AIR|(?:KITCHEN|WC|BATH)-EXHAUST) · /.test(m.name))).toBe(false);
    } finally { archived.dispose(); }
  });
});

describe('R31 · separate hood and sanitary exhausts on the C/B/B house',()=>{
  let model:ReturnType<typeof buildHouse>, scene:Scene;
  const matches=(prefix:string)=>scene.meshes.filter(m=>m.name.startsWith(prefix));
  const [hood,upper,turn,v1]=mainExhaust.axisMm;
  const {wc,bath,common}=sanitary;
  const [tee,v2]=common.axisMm;
  beforeAll(()=>{
    model=buildHouse('B-wall');
    scene=model.scene;
  });
  afterAll(()=>model.dispose());

  it('cuts the cabinet and two partitions only where the new ducts pass',()=>{
    const [x,y,z]=hood;
    const joinery=(m:AbstractMesh)=>m.name.startsWith('KITCHEN-RUN · horné skrinky');
    const chase=new Ray(new Vector3(sceneXM(x),z/1000,sceneZM(y)),Vector3.Up(),.49);
    expect(scene.pickWithRay(chase,joinery)?.hit).toBe(false);
    const wcWall=INTERIOR_WALLS.find(w=>w.id==='IW-BATH-105-NORTH')!.rectMm;
    for(const [id,wall,a,b,d] of [
      ['C-KITCHEN-BEARING-WALL',KITCHEN_BEARING_WALL,upper,turn,mainExhaust.diameterMm],
      ['IW-BATH-105-NORTH',wcWall,wc.axisMm[1],wc.axisMm[2],wc.diameterMm],
    ] as const){
      const elevation=a[2]+(b[2]-a[2])*((wall.y0+wall.y1)/2-a[1])/(b[1]-a[1]);
      const stone=(m:AbstractMesh)=>m.name.startsWith('Vnútorná stena '+id+' · ');
      for(const offset of [0,d/2,-d/2,d/2+12]){
        const ray=new Ray(new Vector3(sceneXM(a[0]+offset),elevation/1000,sceneZM(wall.y1+50)),Vector3.Forward(),.43);
        expect(scene.pickWithRay(ray,m=>stone(m)||joinery(m))?.hit,id+' offset '+offset).toBe(offset>d/2);
      }
    }
    const former=new Ray(new Vector3(sceneXM(25550),2.41,sceneZM(11062)),Vector3.Forward(),.43);
    expect(scene.pickWithRay(former,m=>m.name.startsWith('Vnútorná stena C-KITCHEN-BEARING-WALL'))?.hit).toBe(true);
    expect(matches('KITCHEN-EXHAUST · spojka ')).toHaveLength(4);
    expect(bounds(matches('KITCHEN-EXHAUST · odťah digestora')).bottom).toBeCloseTo(z,1);
  });

  it('keeps three distinct bores through every east wall layer and closes the old one',()=>{
    const {stack,diameterMm}=HEATING_MODELS['B-wall'].flue;
    const facade=matches('Východná fasáda · úsek ');
    const hitCount=(y:number,z:number)=>{
      const ray=new Ray(new Vector3(sceneXM(v1[0]-580),z/1000,sceneZM(y)),Vector3.Right(),.61);
      return facade.filter(m=>ray.intersectsMesh(m).hit).length;
    };
    for(const [y,z,d] of [[v1[1],v1[2],mainExhaust.diameterMm],[v2[1],v2[2],common.diameterMm],
      [stack.centerMm.y,stack.branchElevationMm,diameterMm]]){
      for(const offset of [0,-d/2,d/2]) expect(hitCount(y+offset,z)).toBe(0);
      for(const offset of [-d/2-12,d/2+12]) expect(hitCount(y+offset,z)).toBeGreaterThanOrEqual(2);
    }
    expect(hitCount(10546,2377)).toBeGreaterThanOrEqual(2);
  });

  it('terminates in two independent louvred hoods south of the entrance',()=>{
    const ends=[];
    for(const [prefix,spec,end] of [['KITCHEN-EXHAUST',mainExhaust,v1],['BATH-EXHAUST',common,v2]] as const){
      const terminal=bounds(matches(prefix).filter(m=>m.name.includes('výduchu')));
      expect(matches(prefix+' · lamela výduchu ')).toHaveLength(7);
      expect(terminal.x0).toBeCloseTo(end[0],1);
      expect(terminal.x1-terminal.x0).toBeCloseTo(spec.terminalDepthMm,1);
      expect(terminal.y0).toBeCloseTo(end[1]-spec.terminalWidthMm/2,1);
      expect(terminal.y1).toBeCloseTo(end[1]+spec.terminalWidthMm/2,1);
      expect(terminal.y1).toBeLessThan(SERVICE_CORE_REVISION.exteriorDoor.startYmm);
      expect(terminal.bottom).toBeCloseTo(end[2]-spec.terminalHeightMm/2,1);
      ends.push(terminal);
    }
    expect(ends[0].y0-ends[1].y1).toBeCloseTo(230,1);
    expect(matches('WC-EXHAUST').some(m=>m.name.includes('výduchu'))).toBe(false);
  });

  it('suspends two intake valves, the common tee and a single downstream inline fan',()=>{
    for(const [prefix,branch] of [['WC-EXHAUST',wc],['BATH-EXHAUST',bath]] as const){
      const [x,y,z]=branch.axisMm[0];
      const face=bounds(matches(prefix+' · nasávací tanier'));
      expect((face.x0+face.x1)/2).toBeCloseTo(x,1);
      expect((face.y0+face.y1)/2).toBeCloseTo(y,1);
      expect(face.bottom).toBeCloseTo(z,1);
      expect(matches(prefix+' · nasávacia štrbina')).toHaveLength(1);
      expect(branch.axisMm.at(-1)).toEqual(tee);
    }
    const fans=matches('BATH-EXHAUST · potrubný ventilátor');
    expect(fans).toHaveLength(1);
    const fan=bounds(fans);
    expect((fan.x0+fan.x1)/2).toBeCloseTo(common.fanCenterXmm,1);
    expect(fan.y1-fan.y0).toBeCloseTo(common.fanDiameterMm,1);
    expect(fan.x0).toBeGreaterThan(bounds(matches('BATH-EXHAUST · odbočka T')).x1);
    expect(fan.top).toBeLessThan(2600);
    for(const prefix of ['KITCHEN-EXHAUST','WC-EXHAUST','BATH-EXHAUST']){
      expect(bounds(matches(prefix+' · záves ')).top).toBeCloseTo(2600,1);
    }
    const kitchen=bounds(matches('KITCHEN-EXHAUST · odťah digestora'));
    expect(kitchen.y0).toBeGreaterThan(SERVICE_CORE_REVISION.technicalSouthMm);
    expect(kitchen.y0).toBeGreaterThan(bounds(matches('BATH-EXHAUST')).y1);
    expect(kitchen.x0).toBeGreaterThan(bounds(matches('WC-EXHAUST · rozeta')).x1);
  });
});
