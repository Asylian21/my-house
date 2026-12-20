import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { describe, expect, it } from 'vitest';
import { createFirewoodRack } from '../lib/babylon-firewood-rack';
import { createChoppingBlock } from '../lib/babylon-chopping-block';
import { CHOPPING_BLOCK, RETURN_RACK, WOODCOURT_FENCE } from '../lib/twin-active-site';
import { createSideGate } from '../lib/babylon-side-gate';
import { buildOpening, type OpeningBuildContext } from '../lib/babylon-openings';
import type { AnimatedDoorRegistration } from '../lib/babylon-doors';
import { SERVICE_CORE_REVISION } from '../lib/technical-design';
import { HOUSE, SIDE_ENTRY_APPROACH, ARCHIVED_SIDE_ENTRY_APPROACH } from '../lib/twin-active-house';
import { ARCHIVED_SITE_FENCE, FIREWOOD_RACK, ROAD_CONTEXT, SITE_FENCE, SIDE_GATE_LEAF, type Point2Mm } from '../lib/twin-active-site';
import { SCENE_CENTER_MM } from '../lib/twin-render-frame';
import { planItemsFor } from '../lib/plan-documentation';
import access from '../lib/side-access.json';

const equipment=planItemsFor('B','B-wall');
const gate=SITE_FENCE.sidePedestrianGate;
const rack=FIREWOOD_RACK;
const door=HOUSE.facades.east.openings.find(item=>item.id==='EAST-03')!;
const midY=door.startYmm+door.widthMm/2;
function vertices(mesh:AbstractMesh){
  const matrix=mesh.computeWorldMatrix(true);
  const v=mesh.getVerticesData('position')!;
  const points=[];
  for(let i=0;i<v.length;i+=3){
    const p=Vector3.TransformCoordinates(new Vector3(v[i],v[i+1],v[i+2]),matrix);
    points.push({x:SCENE_CENTER_MM.x+p.x*1000,y:SCENE_CENTER_MM.y-p.z*1000,z:p.y*1000});
  }
  return points;
}
function projection(p:Point2Mm,origin:Point2Mm,unit:Point2Mm){
  return (p.x-origin.x)*unit.x+(p.y-origin.y)*unit.y;
}
// A projected edge can clip a post even when all of its vertices lie
// outside. Check separating axes of both the post and the rotating leaf.
function clearance(points:Point2Mm[],post:Point2Mm,radians:number){
  const c=Math.cos(radians),s=Math.sin(radians);
  const axes=[rack.along,rack.inward].flatMap(a=>[a,{x:a.x*c-a.y*s,y:a.x*s+a.y*c}]);
  return Math.max(...axes.map(unit=>{
    const projected=points.map(p=>projection(p,post,unit));
    const radius=gate.postSizeMm/2*(Math.abs(unit.x*rack.along.x+unit.y*rack.along.y)+
      Math.abs(unit.x*rack.inward.x+unit.y*rack.inward.y));
    return Math.max(Math.min(...projected),-Math.max(...projected))-radius;
  }));
}

describe('EAST-03 side approach',()=>{
  it('closes only the front right bay, preserving the slatted left and the archive',()=>{
    const front=WOODCOURT_FENCE;
    expect(front.treatment).toBe('SOLID_ALUMINIUM');
    expect(front.pointsMm[0]).toEqual(SITE_FENCE.houseClosure.endMm);
    expect(front.pointsMm[1]).toEqual(SITE_FENCE.physicalFixedRuns.find(r=>r.id.endsWith('EAST-UPPER'))!.pointsMm[0]);
    expect(SITE_FENCE.physicalFixedRuns.find(r=>r.id.endsWith('FRONT-LEFT'))!.treatment).toBe('SLATTED_ALUMINIUM');
    expect(ARCHIVED_SITE_FENCE.physicalFixedRuns.find(r=>r.id===front.id)!.treatment).toBe('SLATTED_ALUMINIUM');
  });

  it('joins the single-row return at right angles and leaves the end bay accessible',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);
    try {
      const {frame,firewood,collider}=createFirewoodRack(scene,RETURN_RACK);
      const [a,,c]=RETURN_RACK.footprintMm;
      expect(a.y-WOODCOURT_FENCE.pointsMm[0].y-SITE_FENCE.visualProposal.curbDepthMm/2).toBe(20);
      expect(a.x-HOUSE.facades.east.faceXmm).toBe(140);
      expect(RETURN_RACK.bays).toBe(2);
      expect(RETURN_RACK.rows).toBe(1);
      const corner=rack.footprintMm[3];
      expect(corner.x-c.x).toBeGreaterThan(0);
      expect(corner.x-c.x).toBeLessThan(25);
      expect(c.y-corner.y).toBeGreaterThan(0);
      expect(c.y-corner.y).toBeLessThan(75);
      expect(collider.checkCollisions && !collider.isVisible).toBe(true);
      for (const mesh of [frame,...firewood,collider]) {
        expect(vertices(mesh).every(p=>p.x>=a.x-.01 && p.x<=c.x+.01 && p.y>=a.y-.01 && p.y<=c.y+.01
          && p.z>=rack.baseMm-.01 && p.z<=rack.baseMm+rack.heightMm+.01)).toBe(true);
      }
    } finally {scene.dispose();engine.dispose();}
  });

  it('buries the cutting edge in the block and leaves room to walk past the whole axe',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);
    try {
      const {parts,collider,handleCollider}=createChoppingBlock(scene);
      const {baseMm,heightMm,centerMm,diameterMm}=CHOPPING_BLOCK;
      const top=baseMm+heightMm;
      const edge=vertices(parts.find(p=>p.name.endsWith(' · edge'))!);
      expect(Math.min(...edge.map(p=>p.z))).toBeLessThan(top-10);
      expect(Math.max(...edge.map(p=>p.z))).toBeGreaterThan(top+10);
      expect(edge.every(p=>Math.hypot(p.x-centerMm.x,p.y-centerMm.y)<diameterMm/2)).toBe(true);
      expect([collider,handleCollider].every(p=>p.checkCollisions && !p.isVisible)).toBe(true);
      const points=[...parts,collider,handleCollider].flatMap(vertices);
      expect(Math.min(...points.map(p=>p.x))-HOUSE.facades.east.faceXmm).toBeGreaterThan(450);
      expect(Math.min(...points.map(p=>p.y))-RETURN_RACK.footprintMm[2].y).toBeGreaterThan(1050);
      expect(Math.min(...points.map(p=>projection(p,rack.centerMm,rack.inward)))-rack.depthMm/2).toBeGreaterThan(700);
    } finally {scene.dispose();engine.dispose();}
  });

  it('joins the straight path to the exact curb, boundary and 1200 mm gate without moving the house',()=>{
    expect(midY).toBe(9750);
    expect(access.axisYmm).toBe(midY);
    expect((gate.physicalStartMm.y+gate.physicalEndMm.y)/2).toBe(midY);
    expect(gate.clearWidthMm).toBe(1200);
    expect(gate.postSizeMm).toBe(SITE_FENCE.visualProposal.gatePostSizeMm);
    expect(gate.heightMm).toBe(SITE_FENCE.visualProposal.proposedHeightMm);
    const edges=[midY-900,midY+900];
    for(const ring of [SIDE_ENTRY_APPROACH.privatePolygonMm,SIDE_ENTRY_APPROACH.roadReservePolygonMm]){
      expect(new Set(ring.map(p=>p.y))).toEqual(new Set(edges));
    }
    for(const corner of [access.boundaryStartMm,access.boundaryEndMm]){
      expect(SIDE_ENTRY_APPROACH.privatePolygonMm).toContainEqual(corner);
      expect(SIDE_ENTRY_APPROACH.roadReservePolygonMm).toContainEqual(corner);
      expect(ROAD_CONTEXT.cornerReserveSurfacePolygonsMm.flat()).toContainEqual(corner);
    }
    const areas=SIDE_ENTRY_APPROACH.streetConnection;
    expect(areas.privateAreaM2+areas.roadReserveAreaM2).toBeCloseTo(SIDE_ENTRY_APPROACH.areaM2,8);
    const old=ARCHIVED_SITE_FENCE.sidePedestrianGate;
    expect((old.startMm.y+old.endMm.y)/2).toBe(10150);
    expect(ARCHIVED_SIDE_ENTRY_APPROACH.polygonMm.map(p=>p.y)).toEqual([11049,9250,9251,8851,10650,11050,11049]);
  });

  it('keeps the original street end, and clears the nearest part of the stack by 100 mm including the roof',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);
    scene.useRightHandedSystem=true;
    try{
      const {frame,firewood,collider}=createFirewoodRack(scene);
      const chimney=equipment.find(item=>item.id.endsWith('-CHIMNEY'))!;
      expect(chimney.rect.y0).toBe(7722);
      expect(rack).toMatchObject({heightMm:1600,depthMm:970,bays:4,chimneyGapMm:100});
      for(const mesh of [frame,collider]){
        const points=vertices(mesh);
        const ys=points.map(p=>p.y);
        expect(Math.min(...ys)).toBeCloseTo(3495.83,0);
        expect(chimney.rect.y0-Math.max(...ys)).toBeCloseTo(rack.chimneyGapMm,0);
        expect(Math.max(...points.map(p=>p.z))).toBeLessThanOrEqual(rack.baseMm+rack.heightMm+.01);
      }
      let inner=-Infinity,outer=Infinity;
      for(const mesh of firewood)for(const p of vertices(mesh)){
        const offset=projection(p,rack.centerMm,rack.inward);
        inner=Math.max(inner,offset);
        outer=Math.min(outer,offset);
        if(Math.abs(projection(p,rack.centerMm,rack.along))>=rack.widthMm/2)throw new Error('Log outside the end of the canopy');
      }
      expect(inner).toBeGreaterThan(420);
      expect(outer).toBeLessThan(-380);
      expect(Math.max(inner,-outer)).toBeLessThan(rack.depthMm/2);
    } finally {scene.dispose();engine.dispose();}
  });

  it('checks both moving leaves, handles, supports, approach and access to the condensers through their full sweeps',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);
    scene.useRightHandedSystem=true;
    try{
      const material=new PBRMaterial('side-door',scene);
      const identity=(mesh:AbstractMesh)=>mesh;
      const doors:AnimatedDoorRegistration[]=[];
      const context:OpeningBuildContext={scene,materials:new Proxy({} as OpeningBuildContext['materials'],{get:()=>material}),
        register:identity,realisticOnly:identity,castShadow:identity,appearance:identity,registerAnimatedDoor:d=>doors.push(d)};
      buildOpening(context,{name:door.id,axis:'X',faceMm:HOUSE.facades.east.faceXmm,centerMm:midY,widthMm:door.widthMm,
        heightMm:door.heightMm,sillMm:door.sillMm,outward:1,wallThicknessMm:530,kind:'door',frameMaterial:material,curtains:false,
        interaction:{id:door.id,label:'Technická',layout:SERVICE_CORE_REVISION.exteriorDoorRevision.layout}});
      const moving=scene.meshes.filter(m=>m.metadata?.doorId===door.id);
      expect(moving.length).toBeGreaterThan(1);
      const {body,handles,door:wicket,panel}=createSideGate(scene);
      const condensers=equipment.filter(item=>item.id.includes('OUTDOOR-AC'));
      expect(condensers).toHaveLength(2);
      const acX=Math.max(...condensers.map(i=>i.rect.x1)),acY=Math.min(...condensers.map(i=>i.rect.y0));
      let maxDoorX=-Infinity,maxDoorY=-Infinity,minGateX=Infinity,minGateY=Infinity,maxGateY=-Infinity;
      let postGap=Infinity;
      for(let step=0;step<=384;step++){
        const progress=step/384;
        doors[0].apply(progress,0);
        wicket.apply(progress,0);
        for(const m of moving)for(const p of vertices(m)){
          maxDoorX=Math.max(maxDoorX,p.x);
          maxDoorY=Math.max(maxDoorY,p.y);
        }
        for(const m of [...body,...handles]){
          const points=vertices(m);
          for(const p of points){
            minGateX=Math.min(minGateX,p.x);
            minGateY=Math.min(minGateY,p.y);
            maxGateY=Math.max(maxGateY,p.y);
          }
          const angle=progress*SIDE_GATE_LEAF.openingDeg*Math.PI/180;
          for(const post of gate.supportPostCentersMm)postGap=Math.min(postGap,clearance(points,post,angle));
        }
      }
      expect(postGap).toBeGreaterThan(0);
      expect(minGateY).toBeGreaterThan(midY-900);
      expect(maxGateY).toBeLessThan(midY+900);
      expect(minGateX-maxDoorX).toBeGreaterThan(900);
      expect(acY-maxDoorY).toBeGreaterThan(100);
      expect(minGateX-acX).toBeGreaterThan(1000);
      const open=vertices(panel);
      expect(Math.max(...open.map(p=>p.y))).toBeLessThan(midY-450);
      expect(Math.min(...open.map(p=>p.x))).toBeCloseTo(SIDE_GATE_LEAF.openEndMm.x,-1);
    } finally {scene.dispose();engine.dispose();}
  });
});
