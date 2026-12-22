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
import { INTERIOR_WALL_HEIGHT_MM, KITCHEN_BEARING_WALL, KITCHEN_DESIGN } from '../lib/twin-interior';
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
    expect(scene.getMeshByName('KITCHEN-RUN · odsávač · servisná obálka')!.metadata.ventilation)
      .toBe('extraction-through-utility-wall');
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

describe('R32 · concealed attic exhausts on the C/B/B house',()=>{
  let model:ReturnType<typeof buildHouse>, scene:Scene;
  const matches=(prefix:string)=>scene.meshes.filter(m=>m.name.startsWith(prefix));
  const [hood,upper]=mainExhaust.axisMm;
  const v1=mainExhaust.axisMm.at(-1)!;
  const {wc,bath,common}=sanitary;
  const [tee]=common.axisMm;
  const v2=common.axisMm.at(-1)!;
  beforeAll(()=>{
    model=buildHouse('B-wall');
    scene=model.scene;
  });
  afterAll(()=>model.dispose());

  it('covers V1 up to the oblique wall bore and closes the old horizontal holes',()=>{
    const [x,y,z]=hood;
    const joinery=(m:AbstractMesh)=>m.name.startsWith('KITCHEN-RUN · horné skrinky');
    const stone=(m:AbstractMesh)=>m.name.startsWith('Vnútorná stena C-KITCHEN-BEARING-WALL · ');
    const chase=new Ray(new Vector3(sceneXM(x),z/1000,sceneZM(y)),Vector3.Up(),.49);
    expect(scene.pickWithRay(chase,joinery)?.hit).toBe(false);
    const radius=mainExhaust.diameterMm/2;
    const direction=new Vector3(0,1,1).normalize();
    for(let i=0;i<24;i++){
      const angle=Math.PI*i/12;
      for(const offset of [radius,radius+12]){
        const shift=offset*Math.sin(angle)/Math.SQRT2;
        const origin=new Vector3(sceneXM(x+offset*Math.cos(angle)),(upper[2]+shift)/1000,sceneZM(y+shift));
        const ray=new Ray(origin,direction,1);
        expect(scene.pickWithRay(ray,stone)?.hit,'wall '+i+' / '+offset).toBe(offset>radius);
        if(offset===radius) expect(scene.pickWithRay(ray,joinery)?.hit,'cabinet '+i).toBe(false);
      }
    }
    for(const [oldX,oldZ] of [[25550,2410],[x,2445]]){
      const former=new Ray(new Vector3(sceneXM(oldX),oldZ/1000,sceneZM(11062)),Vector3.Forward(),.43);
      expect(scene.pickWithRay(former,stone)?.hit).toBe(true);
    }
    expect(matches('KITCHEN-EXHAUST · spojka ')).toHaveLength(10);
    expect(bounds(matches('KITCHEN-EXHAUST · odťah digestora')).bottom).toBeCloseTo(z,1);
    // Even the small reveal under the extra row is closed from the island.
    for(const height of [2100,2254,2450,2630]){
      const ray=new Ray(new Vector3(sceneXM(x),height/1000,sceneZM(12500)),Vector3.Forward(),1.7);
      const hit=scene.pickWithRay(ray,m=>joinery(m)||m.name.startsWith('KITCHEN-EXHAUST'));
      expect(hit?.pickedMesh?.name).toMatch(/^KITCHEN-RUN · horné skrinky/);
    }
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
    for(const [y,z] of [[10546,2377],[8120,2386],[7650,2426]])expect(hitCount(y,z)).toBeGreaterThanOrEqual(2);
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
    expect(ends[0].y0-ends[1].y1).toBeCloseTo(1180,1);
    expect(matches('WC-EXHAUST').some(m=>m.name.includes('výduchu'))).toBe(false);
  });

  it('fits a white 8 mm valve and a single recessed shadow seam into each ceiling',()=>{
    for(const [prefix,branch,room] of [['WC-EXHAUST',wc,'1.06'],['BATH-EXHAUST',bath,'1.05']] as const){
      const [x,y,z]=branch.axisMm[0];
      const face=bounds(matches(prefix+' · nasávací tanier'));
      const flange=bounds(matches(prefix+' · príruba nasávania'));
      expect((face.x0+face.x1)/2).toBeCloseTo(x,1);
      expect((face.y0+face.y1)/2).toBeCloseTo(y,1);
      expect(face.bottom).toBeCloseTo(z-branch.valveDepthMm,1);
      expect(flange.top).toBeCloseTo(z,1);
      expect(flange.x1-flange.x0).toBeCloseTo(branch.valveDiameterMm,1);
      const ceiling=(m:AbstractMesh)=>m.name.startsWith(room)&&m.name.includes('SDK podhľad');
      for(const offset of [0,branch.diameterMm/2,branch.diameterMm/2+9]){
        const ray=new Ray(new Vector3(sceneXM(x+offset),2.1,sceneZM(y)),Vector3.Up(),.54);
        expect(scene.pickWithRay(ray,ceiling)?.hit).toBe(offset>branch.diameterMm/2);
      }
      const r=branch.valveDiameterMm/2;
      for(const [offset,label] of [[0,'nasávací tanier'],[r-10,'nasávacia štrbina'],[r-4,'príruba nasávania']] as const){
        const ray=new Ray(new Vector3(sceneXM(x+offset),2.1,sceneZM(y)),Vector3.Up(),.54);
        const first=scene.pickWithRay(ray,m=>m.name.startsWith(prefix)||ceiling(m));
        expect(first?.pickedMesh?.name).toBe(prefix+' · '+label);
      }
      expect(branch.axisMm.at(-1)).toEqual(tee);
    }
  });

  it('keeps both risers, tee and downstream fan above the rooms and clears the acoustic partition',()=>{
    const fans=matches('BATH-EXHAUST · potrubný ventilátor');
    expect(fans).toHaveLength(1);
    const fan=bounds(fans);
    expect((fan.x0+fan.x1)/2).toBeCloseTo(common.fanCenterXmm,1);
    expect(fan.y1-fan.y0).toBeCloseTo(common.fanDiameterMm,1);
    expect(fan.x0).toBeGreaterThan(bounds(matches('BATH-EXHAUST · odbočka T')).x1);
    expect(fan.bottom).toBeGreaterThan(INTERIOR_WALL_HEIGHT_MM);
    expect(bounds(matches('BATH-EXHAUST · spoločné potrubie')).bottom).toBeGreaterThan(2630);
    for(const prefix of ['KITCHEN-EXHAUST','WC-EXHAUST','BATH-EXHAUST']){
      const system=matches(prefix);
      expect(system.filter(m=>/ · (záves|rozeta|objímka) /.test(m.name))).toHaveLength(0);
      if(prefix!=='KITCHEN-EXHAUST'){
        const visible=system.filter(m=>bounds([m]).bottom<2599.9);
        expect(visible.map(m=>m.name.split(' · ')[1]).sort()).toEqual(['nasávací tanier','nasávacia štrbina','príruba nasávania'].sort());
      }
    }
    const office=matches('Vnútorná stena IW-STUDY-NORTH · ');
    const wcWall=matches('Vnútorná stena IW-BATH-105-NORTH · ');
    const showerWall=matches('Vnútorná stena IW-BATH-105-SOUTH-E · ');
    expect(office).toHaveLength(5);
    for(const [x,zone,duct] of [
      [wc.axisMm[0][0],office,'WC-EXHAUST · odťah WC'],
      [bath.axisMm[0][0],office,'BATH-EXHAUST · odťah kúpeľne'],
      [wc.axisMm[0][0],wcWall,'WC-EXHAUST · odťah WC'],
      [hood[0],showerWall,'KITCHEN-EXHAUST · odťah digestora'],
    ] as const){
      const {y0,y1,top}=bounds(zone);
      const ray=new Ray(new Vector3(sceneXM(x),2.48,sceneZM(y1+10)),Vector3.Forward(),(y1-y0+20)/1000);
      expect(zone.every(m=>ray.intersectsMesh(m).hit)).toBe(true);
      for(const y of [y0,(y0+y1)/2,y1]){
        const roofRay=new Ray(new Vector3(sceneXM(x),2.6,sceneZM(y)),Vector3.Up(),1);
        const pipe=scene.pickWithRay(roofRay,m=>m.name===duct);
        expect(pipe?.hit,duct).toBe(true);
        expect(pipe!.pickedPoint!.y*1000).toBeGreaterThan(top);
      }
    }
    const active=matches('KITCHEN-EXHAUST · odťah digestora')[0];
    const pos=active.getVerticesData('position')!;
    const point=new Vector3();
    for(let i=0;i<pos.length;i+=3){
      Vector3.TransformCoordinatesFromFloatsToRef(pos[i],pos[i+1],pos[i+2],active.getWorldMatrix(),point);
      const y=SCENE_CENTER_MM.y-point.z*1000;
      if(y<KITCHEN_BEARING_WALL.y0) expect(point.y).toBeGreaterThan(2.63);
      if(y>KITCHEN_BEARING_WALL.y1) expect(point.y).toBeLessThan(KITCHEN_DESIGN.upperExtension.topMm/1000);
    }
  });
});
