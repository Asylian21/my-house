import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { describe, expect, it } from 'vitest';
import { createWoodcourtRack } from '../lib/babylon-firewood-rack';
import { createWoodcourtPaving } from '../lib/babylon-woodcourt-paving';
import { createChoppingBlock } from '../lib/babylon-chopping-block';
import { CHOPPING_BLOCK, RETURN_RACK, WOODCOURT_FENCE, WOODCOURT_PAVING, WOODCOURT_ROOF_MM } from '../lib/twin-active-site';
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
  const {along}=gate,inward={x:-along.y,y:along.x};
  const axes=[along,inward].flatMap(a=>[a,{x:a.x*c-a.y*s,y:a.x*s+a.y*c}]);
  return Math.max(...axes.map(unit=>{
    const projected=points.map(p=>projection(p,post,unit));
    const radius=gate.postSizeMm/2*(Math.abs(unit.x*along.x+unit.y*along.y)+
      Math.abs(unit.x*inward.x+unit.y*inward.y));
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

  it('joins both frames at the inside corner and keeps the full 450 mm gravel strip clear',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);
    try {
      const {long, short}=createWoodcourtRack(scene);
      const [a,b,c]=RETURN_RACK.footprintMm;
      expect(a.y-WOODCOURT_FENCE.pointsMm[0].y-SITE_FENCE.visualProposal.curbDepthMm/2).toBe(20);
      expect(a.x-HOUSE.facades.east.faceXmm).toBe(450);
      expect(RETURN_RACK).toMatchObject({widthMm:1450,depthMm:485,bays:2,rows:1});
      expect(rack).toMatchObject({widthMm:5870,heightMm:1600,depthMm:970,bays:6,rows:2});
      expect(b).toEqual(rack.footprintMm[3]);
      expect(c.x).toBe(rack.footprintMm[2].x);
      expect(Math.max(...vertices(short.frame).map(p=>p.x))).toBeCloseTo(c.x,2);
      expect(Math.min(...vertices(long.frame).map(p=>p.x))).toBeCloseTo(c.x,2);
      for (const [arm,model] of [[long,rack],[short,RETURN_RACK]] as const) {
        expect(arm.collider.checkCollisions && !arm.collider.isVisible).toBe(true);
        const {centerMm,depthMm,widthMm,baseMm,heightMm,along}=model;
        const inward={x:-along.y,y:along.x};
        for (const mesh of [arm.frame,...arm.firewood,arm.collider]) {
          expect(vertices(mesh).every(p=>Math.abs(projection(p,centerMm,along))<=widthMm/2+.01 &&
            Math.abs(projection(p,centerMm,inward))<=depthMm/2+.01 &&
            p.z>=baseMm-.01 && p.z<=baseMm+heightMm+.01)).toBe(true);
        }
      }
      const offsets=long.firewood.flatMap(m=>vertices(m).map(p=>projection(p,rack.centerMm,rack.inward)));
      expect(offsets.some(d=>d>420)).toBe(true);
      expect(offsets.some(d=>d< -380)).toBe(true);
    } finally {scene.dispose();engine.dispose();}
  });

  it('sheds water to each fence with no centre ridge or gap at the diagonal fold',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);
    scene.useRightHandedSystem=true;
    try {
      const {roof}=createWoodcourtRack(scene);
      const points=vertices(roof),indices=roof.getIndices()!;
      const [west,east,,end,corner]=WOODCOURT_ROOF_MM;
      expect(west).toEqual({x:28490,y:3080});
      expect(east).toEqual({x:30910,y:3080});
      expect(end).toEqual({x:29940,y:8950});
      expect(corner).toEqual({x:29940,y:3565});
      expect(points.every(p=>p.x>=west.x-.01 && p.x<=east.x+.01 && p.y>=west.y-.01 && p.y<=end.y+.01
        && (p.x>=corner.x-.01 || p.y<=corner.y+.01))).toBe(true);
      expect(rack.roofDropMm).toBe(75);
      const low=rack.baseMm+rack.heightMm-10-rack.roofDropMm;
      const high=low+rack.roofDropMm;
      expect(Math.max(...points.map(p=>p.z))).toBeLessThanOrEqual(rack.baseMm+rack.heightMm);
      // Verify every top triangle against its fence, independently of tessellation.
      const towardsSide=(p:typeof points[number])=>low+(east.x-p.x)*rack.roofDropMm/rack.depthMm;
      const towardsFront=(p:typeof points[number])=>low+(p.y-west.y)*rack.roofDropMm/RETURN_RACK.depthMm;
      const near=(a:number,b:number)=>Math.abs(a-b)<.01;
      let area=0, folds=0;
      const faces=[0,0];
      for(let i=0;i<indices.length;i+=3){
        const triangle=[points[indices[i]],points[indices[i+1]],points[indices[i+2]]];
        const [a,b,c]=triangle;
        const projected=((c.x-a.x)*(b.y-a.y)-(b.x-a.x)*(c.y-a.y))/2;
        if(projected<=0)continue;
        // Narrow raised seams follow the same fall, within 9 mm of the sheet.
        const offsets=triangle.map(p=>p.z-Math.min(towardsSide(p),towardsFront(p)));
        if(offsets.every(d=>near(d,9)))continue;
        expect(offsets.every(d=>near(d,0))).toBe(true);
        const plane=[towardsSide,towardsFront].findIndex(f=>triangle.every(p=>near(f(p),p.z)));
        expect(plane).toBeGreaterThanOrEqual(0);
        faces[plane]++;
        area+=projected;
        if(triangle.some(p=>near(p.x,east.x)&&near(p.y,east.y)&&near(p.z,low)) &&
           triangle.some(p=>near(p.x,corner.x)&&near(p.y,corner.y)&&near(p.z,high)))folds++;
      }
      expect(faces).toEqual([2,2]);
      expect(folds).toBe(2);
      expect(area).toBeCloseTo(rack.widthMm*rack.depthMm+RETURN_RACK.widthMm*RETURN_RACK.depthMm,0);
    } finally {scene.dispose();engine.dispose();}
  });

  it('paves the entire work area up to the side path with a continuous bed below the joints',()=>{
    const engine=new NullEngine(),scene=new Scene(engine);
    try {
      const [bed,...slabs]=createWoodcourtPaving(scene);
      const {x0,y0,x1,y1,topMm,columns,rows}=WOODCOURT_PAVING;
      expect([x0,y0,x1,y1,topMm]).toEqual([28490,3040,30960,8850,-45]);
      expect(x0).toBe(RETURN_RACK.footprintMm[0].x);
      expect(y1).toBe(Math.min(...SIDE_ENTRY_APPROACH.privatePolygonMm.map(p=>p.y)));
      const base=vertices(bed),pavers=slabs.flatMap(vertices);
      const [,outer,inner]=rack.footprintMm;
      // The final 100 mm below the gate-end feet continues past the slab grid.
      const extension=base.filter(p=>p.y>y1+.01);
      expect(extension.length).toBeGreaterThan(0);
      expect(extension.every(p=>Math.abs(p.y-outer.y)<.01 && p.x>=inner.x-.01 && p.x<=x1+.01)).toBe(true);
      expect(Math.max(...extension.map(p=>p.z))).toBeCloseTo(topMm,2);
      const grid=base.filter(p=>p.y<=y1+.01);
      for (const [points,inset] of [[grid,0],[pavers,2]] as const) {
        const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
        expect(Math.min(...xs)).toBeCloseTo(x0+inset,2);
        expect(Math.max(...xs)).toBeCloseTo(x1-inset,2);
        expect(Math.min(...ys)).toBeCloseTo(y0+inset,2);
        expect(Math.max(...ys)).toBeCloseTo(y1-inset,2);
        // Only the walking edge rises slightly to meet the sloped entrance path.
        const level=points.filter(p=>p.y<y1-3);
        expect(Math.max(...level.map(p=>p.z))).toBeCloseTo(topMm-2+inset,2);
      }
      expect(Math.max(...pavers.filter(p=>p.x>=inner.x).map(p=>p.z))).toBeCloseTo(topMm,2);
      expect(Math.max(...pavers.filter(p=>p.x<inner.x).map(p=>p.z))).toBeGreaterThan(topMm);
      const corners=new Set(pavers.map(p=>[Math.round(p.x),Math.round(p.y)].join(',')));
      expect(corners.size).toBe(columns*rows*4);
      for(const fixture of [rack,RETURN_RACK,CHOPPING_BLOCK])expect(fixture.baseMm).toBe(topMm);
      const {centerMm,diameterMm}=CHOPPING_BLOCK;
      expect(Math.min(centerMm.x-x0,x1-centerMm.x,centerMm.y-y0,y1-centerMm.y)).toBeGreaterThan(diameterMm/2);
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
      let postGap=Infinity,nearestX=Infinity,frameMinY=Infinity,handleMinY=Infinity;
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
            if(p.y<minGateY){minGateY=p.y;nearestX=p.x;}
            if(handles.includes(m))handleMinY=Math.min(handleMinY,p.y);
            else frameMinY=Math.min(frameMinY,p.y);
            maxGateY=Math.max(maxGateY,p.y);
          }
          const angle=progress*SIDE_GATE_LEAF.openingDeg*Math.PI/180;
          for(const post of gate.supportPostCentersMm)postGap=Math.min(postGap,clearance(points,post,angle));
        }
      }
      expect(postGap).toBeGreaterThan(0);
      // The handle with the lowest Y is directly over the end span. Its
      // separation along Y is the minimum plan distance to the rack envelope.
      const [,outer,inner]=rack.footprintMm;
      expect(nearestX).toBeGreaterThan(inner.x);
      expect(nearestX).toBeLessThan(outer.x);
      expect(minGateY).toBe(handleMinY);
      expect(minGateY-inner.y).toBeCloseTo(49.43,1);
      expect(frameMinY-inner.y).toBeGreaterThan(78);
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
