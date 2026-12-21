import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildLivingDiningFitout, buildLivingFireplace, buildVault, createInteriorMaterials, type InteriorBuildContext } from '../lib/babylon-interior';
import { matchingSource, sourceRestBounds } from '../lib/babylon-archviz';
import { INTERIOR_ROOMS, LIVING_DINING_FITOUT, type RectMm } from '../lib/twin-interior';
import { aperture, apertureR25, gableWindowProfiles, gableWindowProfilesR25 } from '../lib/gable-window';
import { ARCHIVED_LIVING_DINING_FITOUT_B, LIVING_LAYOUTS } from '../lib/twin-living-layouts';
import { sceneXM, sceneZM } from '../lib/twin-render-frame';
import { blocksChimneyChange, chimneyMode, createChimneyStudy } from '../lib/babylon-chimney';
import { K1 } from '../lib/kylie-masonry';
import { HOUSE } from '../lib/twin-active-house';
import { ACTIVE_DESIGN } from '../lib/twin-design-selection';
import { TwinSceneController } from '../lib/babylon-scene';

const buildContext=(scene:Scene):InteriorBuildContext=>{
  const material=(name:string)=>new PBRMaterial(name,scene);
  return {scene,anisotropy:1,
    wall:material('wall'),soffit:material('soffit'),glassFrame:material('frame'),
    chimneyMetal:material('metal'),timber:material('timber'),
    register:()=>{},realisticOnly:()=>{},castShadow:()=>{},
  };
};
/** Plan-mm bounds of a mesh after its world matrix is applied. */
const planBounds=(mesh:Scene['meshes'][number]):RectMm=>{
  mesh.computeWorldMatrix(true);
  const b=mesh.getBoundingInfo().boundingBox;
  return {x0:b.minimumWorld.x*1000+15200,x1:b.maximumWorld.x*1000+15200,y0:10800-b.maximumWorld.z*1000,y1:10800-b.minimumWorld.z*1000};
};
const within=(rect:RectMm,outer:RectMm,tolerance=1)=>rect.x0>=outer.x0-tolerance&&rect.x1<=outer.x1+tolerance&&rect.y0>=outer.y0-tolerance&&rect.y1<=outer.y1+tolerance;

it('limits the switch to the current chimney comparison and preserves earlier scenes',()=>{
  expect(chimneyMode(ACTIVE_DESIGN)).toBe('masonry');
  expect(chimneyMode({...ACTIVE_DESIGN,chimneyStudy:true})).toBe('comparison');
  expect(chimneyMode({...ACTIVE_DESIGN,archive:true})).toBeNull();
  expect(chimneyMode({...ACTIVE_DESIGN,heatingLayout:'A'})).toBeNull();
  expect(chimneyMode({...ACTIVE_DESIGN,livingLayout:'A'})).toBeNull();
  expect(chimneyMode({})).toBeNull();
  expect(blocksChimneyChange(6.7,-7,true)).toBe(true);
  expect(blocksChimneyChange(6.7,-7,false)).toBe(false);
  expect(blocksChimneyChange(6.6,-8.25,true)).toBe(true);
  expect(blocksChimneyChange(7.5,-7,true)).toBe(false);
});

it('allows terrace cleaning on the main walkthrough but only compares flues in the archive',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try {
    const straight=new Mesh('roof pipe',scene);
    straight.metadata={entityId:LIVING_LAYOUTS.B.stove.flue.id};
    const study=createChimneyStudy(scene,()=>{});
    const eyePosition={x:7.6,z:-6.9};
    const controller=Object.assign(Object.create(TwinSceneController.prototype),{
      chimneyStudy:study,chimneyMode:chimneyMode(ACTIVE_DESIGN),navigationMode:'walk',
      avatar:{eyePosition,invalidateDynamicCameraOccluders:()=>{}},
    });
    expect(controller.chimneyApproach()).toBeNull();
    expect(controller.compareChimney(false,false)).toBe(false);
    expect(straight.isEnabled()).toBe(false);
    Object.assign(eyePosition,{x:6.55,z:-9.75});
    expect(controller.chimneyApproach()).toBe('terrace');
    expect(controller.compareChimney(true,true)).toBe(true);
    expect(controller.cleanoutOpen).toBe(true);
    controller.chimneyMode=chimneyMode({...ACTIVE_DESIGN,chimneyStudy:true});
    Object.assign(eyePosition,{x:6.6,z:-8.05});
    expect(controller.chimneyApproach()).toBe('stove');
    expect(controller.compareChimney(false,false)).toBe(false);
    Object.assign(eyePosition,{x:7.6,z:-6.9});
    expect(controller.compareChimney(false,false)).toBe(true);
    expect(straight.isEnabled()).toBe(true);
    expect(controller.cleanoutOpen).toBe(false);
    Object.assign(eyePosition,{x:6.55,z:-9.75});
    expect(controller.chimneyApproach()).toBeNull();
  } finally { scene.dispose();engine.dispose(); }
});

it('opens on the flush masonry chimney and swaps both ends, fire, guard and cleanout together',()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  try {
    const context=buildContext(scene);
    buildLivingFireplace(context,createInteriorMaterials(context),LIVING_LAYOUTS.B.stove);
    const body=scene.meshes.filter(m=>m.metadata?.kyliePart);
    const pipe=body.filter(m=>['Throat','Collar'].includes(m.metadata.kyliePart));
    const fixed=body.filter(m=>!pipe.includes(m));
    const sourceZ=fixed.map(m=>m.position.z);
    const light=scene.lights.find(l=>l.name.startsWith(LIVING_LAYOUTS.B.stove.id+' · FIRE-LIGHT'))!;
    const origin=light.getAbsolutePosition().z;
    expect(pipe).toHaveLength(2);
    expect(fixed.some(m=>m.metadata.kyliePart==='Guard' && m.checkCollisions)).toBe(true);
    const plaster=new PBRMaterial('wall',scene);
    const casters:string[]=[];
    const study=createChimneyStudy(scene,mesh=>casters.push(mesh.name),plaster);
    const stack=scene.meshes.filter(m=>m.metadata?.chimneyPart);
    const leaf=stack.find(m=>m.metadata.chimneyPart==='Leaf')!;
    const chase=stack.find(m=>m.metadata.chimneyPart==='Chase')!;
    expect(stack).toHaveLength(11);
    expect(study.masonry).toBe(true);
    expect(study.cleanoutOpen).toBe(false);
    expect(stack.every(m=>m.isEnabled() && casters.includes(m.name))).toBe(true);
    expect(pipe.every(m=>!m.isEnabled())).toBe(true);
    expect([...stack,...body].every(m=>m.metadata.liveChimney)).toBe(true);
    expect(chase.material).toBe(plaster);
    expect(chase.checkCollisions).toBe(true);
    const finish=planBounds(chase);
    expect(finish.x0).toBeCloseTo(21543,1);
    expect(finish.x1).toBeCloseTo(HOUSE.porches.wingEnd.glazing.startXmm,1);
    expect(finish.x1-finish.x0).toBeCloseTo(647,1);
    expect(finish.y0).toBeCloseTo(18598,1);
    expect(finish.y1).toBeCloseTo(19035,1);
    fixed.forEach((m,i)=>expect(m.position.z).toBeCloseTo(sourceZ[i]+K1.stoveTravel/1000,6));
    expect(light.getAbsolutePosition().z).toBeCloseTo(origin+K1.stoveTravel/1000,6);
    for (const alternate of [false,true,false,true,false]) {
      study.select(alternate,true);
      study.sync(true);
      expect(stack.every(m=>m.isEnabled()===alternate)).toBe(true);
      expect(pipe.every(m=>m.isEnabled()!==alternate)).toBe(true);
      const shift=alternate ? K1.stoveTravel/1000 : 0;
      fixed.forEach((m,i)=>expect(m.position.z).toBeCloseTo(sourceZ[i]+shift,6));
      expect(light.getAbsolutePosition().z).toBeCloseTo(origin+shift,6);
      expect(leaf.rotation.y).toBeCloseTo(alternate ? -K1.hatch.swing*Math.PI/180 : 0,6);
      expect(study.cleanoutOpen).toBe(alternate);
      study.sync(false);
      expect([...stack,...pipe].some(m=>m.isEnabled())).toBe(false);
    }
  } finally { scene.dispose();engine.dispose(); }
});

it('retains the R25 import section while pitching the new O11 head with the ceiling',()=>{
  expect(apertureR25).toMatchObject({x0:22190,x1:24040,baseMm:3050});
  expect(apertureR25.apexMm).toBeCloseTo(4469.64964965,7);
  expect(aperture).toMatchObject({x0:22190,x1:24040,baseMm:3050});
  expect(aperture.apexMm).toBeCloseTo(4346.29629630,7);
  expect(gableWindowProfiles.larchEast).toEqual(gableWindowProfilesR25.larchEast);
  expect(gableWindowProfiles.larchWest).toEqual(gableWindowProfilesR25.larchWest);
  for (const [a,b] of [
    gableWindowProfiles.diagonal,
    gableWindowProfiles.diagonal.slice(2),
    gableWindowProfiles.larchWedge,
    [gableWindowProfiles.pane[0],gableWindowProfiles.pane[2]],
  ]) expect((b[1]-a[1])/(b[0]-a[0])).toBeCloseTo(2100/2997,10);
});

it.each([['B-wall',22190,24040],['B',22040,24140]] as const)(
  'aligns the O8 and O11 joinery and the TV tower on the %s shell',(heatingLayout,west,eastTower)=>{
    const engine=new NullEngine(),scene=new Scene(engine);
    scene.useRightHandedSystem=true;
    try {
      const context=buildContext(scene);
      const materials=new Proxy({},{get:()=>context.wall});
      const shell=Object.assign(Object.create(TwinSceneController.prototype),{
        scene,heatingLayout,materials,realisticMaterials:materials,
        register:context.register,realisticOnly:context.realisticOnly,castShadow:context.castShadow,
        larchFor:()=>context.wall,appearance:()=>{},
      });
      shell.buildPorchCurtainWall();
      const archived=heatingLayout==='B';
      expect(shell.wingEnd.glazing.startXmm).toBe(west);
      const fitout=archived ? ARCHIVED_LIVING_DINING_FITOUT_B : LIVING_LAYOUTS.B.fitout;
      buildLivingDiningFitout(context,createInteriorMaterials(context),{...LIVING_LAYOUTS.B,fitout});
      const mesh=(label:string)=>scene.meshes.find(m=>m.name.includes(label))!;
      const jambs=scene.meshes.filter(m=>m.name.includes('Krytá terasa · pevné presklenie') && m.name.includes(' · rám ')).map(planBounds);
      expect(jambs).toHaveLength(4);
      expect(Math.min(...jambs.map(r=>r.x0))).toBeCloseTo(west,1);
      expect(Math.max(...jambs.map(r=>r.x1))).toBeCloseTo(24040,1);
      expect(planBounds(mesh('murovaný pilier pri rohu')).x1).toBeCloseTo(west,1);
      const bottom=planBounds(mesh('svetlík · spodný priečnik'));
      expect(bottom.x0).toBeCloseTo(west,1);
      expect(bottom.x1).toBeCloseTo(24040,1);
      const tower=planBounds(mesh('vysoká bezúchytková skriňa pri presklení terasy'));
      expect(tower.x0).toBeCloseTo(eastTower,1);
      expect(tower.x1).toBeCloseTo(24741,1);
      expect(tower.y0).toBeCloseTo(18598,1);
      expect(tower.y1).toBeCloseTo(19035,1);
      const light=scene.lights.find(l=>l.name.startsWith('LIVING-103-DINING'))!;
      expect(light.getAbsolutePosition().z).toBeCloseTo(sceneZM(archived?16400:16363),5);
      if (archived) return;
      const rake=planBounds(mesh('svetlík · šikmý rám'));
      expect(rake.x0).toBeCloseTo(west,1);
      expect(rake.x1).toBeCloseTo(24040,1);
      buildVault(context,createInteriorMaterials(context),INTERIOR_ROOMS.find(room=>room.number==='1.03')!);
      scene.meshes.forEach(m=>m.computeWorldMatrix(true));
      // Cast against the actual inclined slab and rail. Its 40 mm thickness
      // puts the visible ceiling slightly below the nominal datum.
      for (const x of [22240,23115,23990]) {
        const ceiling=scene.pickWithRay(
          new Ray(new Vector3(sceneXM(x),2,sceneZM(18000)),new Vector3(0,1,0)),
          m=>m.name.includes('šikmý SDK podhľad západ'))!.pickedPoint!;
        const rail=scene.pickWithRay(
          new Ray(new Vector3(sceneXM(x),5,sceneZM(19385)),new Vector3(0,-1,0)),
          m=>m.name.includes('svetlík · šikmý rám'))!.pickedPoint!;
        expect((ceiling.y-rail.y)*1000).toBeCloseTo(148.932,2);
      }
      // Check physical front faces, not just bounding boxes. The two dark
      // joints stay inside the flush front and plaster fills the strip
      // between the diagonal and the sloped ceiling without covering glass.
      const hit=(x:number,height:number,name:string)=>scene.pickWithRay(
        new Ray(new Vector3(sceneXM(x),height,sceneZM(18000)),new Vector3(0,0,-1)),
        m=>m.name.includes(name))?.pickedPoint?.z;
      expect(hit(24200,.85,'pri presklení terasy')).toBeCloseTo(sceneZM(18598),5);
      expect(hit(24200,.865,'pri presklení terasy')).toBeCloseTo(sceneZM(18600),5);
      expect(hit(24200,1.725,'pri presklení terasy')).toBeCloseTo(sceneZM(18600),5);
      expect(hit(23115,3.8,'štít nad vencom')).toBeCloseTo(sceneZM(19035),5);
      expect(hit(23115,3.6,'štít nad vencom')).toBeUndefined();
    } finally { scene.dispose();engine.dispose(); }
  });

describe('tailored living-room sofa',()=>{
  let engine:NullEngine, scene:Scene;
  beforeAll(()=>{
    engine=new NullEngine();scene=new Scene(engine);
    const context=buildContext(scene);
    buildLivingDiningFitout(context,createInteriorMaterials(context));
  });
  afterAll(()=>{scene.dispose();engine.dispose();});

  it('has flat seats, softened edges and upholstery entirely inside the original sofa envelope',()=>{
    const parts=scene.meshes.filter(mesh=>mesh.name.includes('SOFA-L · TAILORED'));
    const seats=parts.filter(mesh=>mesh.name.includes('sedák'));
    expect(seats).toHaveLength(4);
    for(const seat of seats){
      const positions=seat.getVerticesData('position')!,normals=seat.getVerticesData('normal')!;
      const flatTop=[];
      for(let i=0;i<positions.length;i+=3)if(normals[i+1]>.999)flatTop.push([positions[i],positions[i+2]]);
      const b=seat.getBoundingInfo().boundingBox;
      // A real planar sitting surface covers most of each cushion, unlike a capsule.
      for(const [axis,dimension] of [[0,b.extendSize.x*2],[1,b.extendSize.z*2]] as const){
        const coords=flatTop.map(p=>p[axis]);
        expect(Math.max(...coords)-Math.min(...coords)).toBeGreaterThan(dimension*.85);
      }
      seat.computeWorldMatrix(true);
      expect(seat.getBoundingInfo().boundingBox.maximumWorld.y).toBeCloseTo(LIVING_DINING_FITOUT.sofa.seatHeightMm/1000,4);
      expect((seat.material as PBRMaterial).roughness).toBe(.99);
    }
    const {mainRectMm:main,chaiseRectMm:chaise}=LIVING_DINING_FITOUT.sofa;
    for(const part of parts){
      part.computeWorldMatrix(true);
      const b=part.getBoundingInfo().boundingBox;
      expect(b.minimumWorld.x,part.name).toBeGreaterThanOrEqual(sceneXM(chaise.x0)-.001);
      expect(b.maximumWorld.x,part.name).toBeLessThanOrEqual(sceneXM(main.x1)+.001);
      expect(b.minimumWorld.z,part.name).toBeGreaterThanOrEqual(sceneZM(main.y1)-.001);
      expect(b.maximumWorld.z,part.name).toBeLessThanOrEqual(sceneZM(main.y0)+.001);
      expect(part.checkCollisions).toBe(false);
      expect(part.isPickable).toBe(true);
    }
    const guards=scene.meshes.filter(m=>m.name.startsWith('LIVING-103-SOFA-L')&&m.metadata?.walkCollisionOnly);
    expect(guards).toHaveLength(3); // Two sofa volumes and the separate coffee-table envelope.
    expect(guards.every(m=>m.checkCollisions&&!m.isVisible)).toBe(true);
  });

  it('rejects the shipped capsule upholstery without losing the still-valid rug and table exports',()=>{
    const sources=scene.meshes.map(mesh=>({mesh,...sourceRestBounds(mesh)}));
    const obsolete:string[]=[];
    const retained:string[]=[];
    for(const file of ['01','02','03','04']){
      const bytes=readFileSync(new URL(`../public/assets/archviz/dom-interior-${file}.glb`,import.meta.url));
      const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString()) as {
        nodes:{extras?:{source_name?:string;source_id?:string;source_bounds_mm?:string}}[];
      };
      for(const {extras} of gltf.nodes){
        const name=extras?.source_name;
        if(!name?.startsWith('LIVING-103-SOFA-L'))continue;
        if(/vankúš|podrúčka|chrbtové jadro|skrytá nízka báza/.test(name)){
          expect(matchingSource(sources,extras!),name).toBeNull();
          obsolete.push(name);
        }else if(/koberec|oválny konferenčný stolík/.test(name)){
          expect(matchingSource(sources,extras!),name).not.toBeNull();
          retained.push(name);
        }
      }
    }
    expect(obsolete.length).toBeGreaterThanOrEqual(10);
    expect(retained).toHaveLength(3);
  });
});

describe('living layout B built from the same builders',()=>{
  let engine:NullEngine, sceneA:Scene, sceneB:Scene;
  beforeAll(()=>{
    engine=new NullEngine();
    for(const [layout,make] of [['A',(s:Scene)=>{sceneA=s;}],['B',(s:Scene)=>{sceneB=s;}]] as const){
      const scene=new Scene(engine);make(scene);
      const context=buildContext(scene),materials=createInteriorMaterials(context);
      buildLivingFireplace(context,materials,LIVING_LAYOUTS[layout].stove);
      buildLivingDiningFitout(context,materials,LIVING_LAYOUTS[layout]);
    }
  });
  afterAll(()=>{sceneA.dispose();sceneB.dispose();engine.dispose();});

  it('keeps the dining and TV pieces and fits the new stove within its own envelope',()=>{
    // Chair rows S/N (A) correspond to W/E (B): kitchen or wall side first.
    const names=(scene:Scene)=>scene.meshes.filter(m=>!m.name.startsWith('FIREPLACE-')).map(m=>m.name.replace(/pri krbe|pri presklení terasy/,'tower-0').replace(/pri zadnom okne|pri východnej stene/,'tower-1').replace(/DINING-CHAIR-[SW](\d)/,'CHAIR-ROW0-$1').replace(/DINING-CHAIR-[NE](\d)/,'CHAIR-ROW1-$1')).sort();
    expect(names(sceneB)).toEqual(names(sceneA));
    expect(sceneA.meshes.filter(m=>m.name.startsWith('FIREPLACE-'))).toHaveLength(19);
    const stoveB=sceneB.meshes.filter(m=>m.name.startsWith('FIREPLACE-'));
    expect(stoveB).toHaveLength(24);
    expect(stoveB.filter(m=>m.checkCollisions).map(m=>m.metadata.kyliePart)).toEqual(['Guard']);
    expect(stoveB.every(m=>m.metadata.fireplaceShape==='KYLIE_XTRA')).toBe(true);
    expect(stoveB.find(m=>m.metadata.kyliePart==='Hearth')!.isVisible).toBe(true);
    const B=LIVING_LAYOUTS.B, {sofa,tvWall,dining}=B.fitout;
    const visible=sceneB.meshes.filter(m=>m.isVisible&&!m.metadata?.walkCollisionOnly&&!m.metadata?.navigationGuard);
    const sofaEnvelope:RectMm={x0:Math.min(sofa.mainRectMm.x0,sofa.chaiseRectMm.x0),x1:Math.max(sofa.mainRectMm.x1,sofa.chaiseRectMm.x1),y0:sofa.mainRectMm.y0,y1:Math.max(sofa.mainRectMm.y1,sofa.chaiseRectMm.y1)};
    for(const part of visible.filter(m=>m.name.includes('SOFA-L · TAILORED')))expect(within(planBounds(part),sofaEnvelope),part.name).toBe(true);
    // The TV wall faces south: its carcass sits on the gable and only the screen, console and soundbar protrude into the room.
    for(const part of visible.filter(m=>m.name.startsWith('LIVING-103-TV-WALL'))){
      const bounds=planBounds(part);
      expect(within(bounds,{...tvWall.rectMm,y0:tvWall.rectMm.y0-120}),part.name).toBe(true);
      if(/skriňa/.test(part.name))expect(bounds.y0,part.name).toBeGreaterThanOrEqual(tvWall.rectMm.y0-1);
    }
    // The six-seat dining table runs north–south with three chairs on each long side and two pendants on its axis.
    const top=visible.find(m=>m.name.endsWith('klasický dubový stôl · doska'))!;
    const topBounds=planBounds(top);
    expect(topBounds.x1-topBounds.x0).toBeCloseTo(dining.tableDepthMm,0);
    expect(topBounds.y1-topBounds.y0).toBeCloseTo(dining.tableLengthMm,0);
    const seats=visible.filter(m=>/DINING-CHAIR-.. · klasický čalúnený sedák$/.test(m.name));
    expect(seats).toHaveLength(6);
    for(const seat of seats){
      const bounds=planBounds(seat);
      expect(bounds.y0).toBeGreaterThan(topBounds.y0);expect(bounds.y1).toBeLessThan(topBounds.y1);
      expect(Math.min(topBounds.x1,bounds.x1)-Math.max(topBounds.x0,bounds.x0),seat.name).toBeCloseTo(330,0);
    }
    const shades=visible.filter(m=>/závesné svietidlo \d · klasické tienidlo$/.test(m.name)).map(planBounds);
    expect(shades).toHaveLength(2);
    for(const shade of shades)expect((shade.x0+shade.x1)/2).toBeCloseTo(dining.tableCenterMm.x,0);
    expect(Math.abs((shades[0].y0+shades[0].y1)/2-(shades[1].y0+shades[1].y1)/2)).toBeCloseTo(dining.tableLengthMm/2,0);
    const shadesA=sceneA.meshes.filter(m=>/závesné svietidlo \d · klasické tienidlo$/.test(m.name)).map(planBounds);
    expect(shadesA).toHaveLength(2);
    expect(Math.abs((shadesA[0].x0+shadesA[0].x1)/2-(shadesA[1].x0+shadesA[1].x1)/2)).toBeCloseTo(LIVING_LAYOUTS.A.fitout.dining.tableLengthMm/2,0);
    // Both layouts face the room. Kylie has a flat pane and the archive keeps its curved one.
    const glass=planBounds(visible.find(m=>m.name.startsWith(B.stove.id)&&m.metadata?.kyliePart==='Glass')!);
    expect((glass.x0+glass.x1)/2).toBeGreaterThan(B.stove.centerMm.x+60);
    expect((glass.y0+glass.y1)/2).toBeLessThan(B.stove.centerMm.y-60);
    const glassA=planBounds(sceneA.meshes.find(m=>m.name.startsWith(LIVING_LAYOUTS.A.stove.id)&&m.name.includes('CURVED-GLASS'))!);
    expect((glassA.x0+glassA.x1)/2).toBeGreaterThan(LIVING_LAYOUTS.A.stove.centerMm.x+60);
    expect(Math.abs((glassA.y0+glassA.y1)/2-LIVING_LAYOUTS.A.stove.centerMm.y)).toBeLessThan(30); // arc tessellation only
    for(const part of visible.filter(m=>m.name.startsWith(B.stove.id)&&!/FLUE|dymovod|svetlo|light/i.test(m.name))){
      const bounds=planBounds(part);
      expect(within(bounds,{x0:B.stove.footprintMm.x0-40,x1:B.stove.footprintMm.x1+100,y0:B.stove.footprintMm.y0-100,y1:B.stove.footprintMm.y1+40}),part.name).toBe(true);
    }
    for(const table of visible.filter(m=>/oválny konferenčný stolík/.test(m.name)))expect(within(planBounds(table),B.rugRectMm),table.name).toBe(true);
  });
});
