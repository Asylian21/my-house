import { describe, expect, it } from "vitest";
import { K1, k1Masonry } from "../lib/kylie-masonry";
import { HOUSE } from "../lib/twin-active-house";
import { KYLIE, kylieFootprint, kyliePlan } from "../lib/kylie-xtra";
import { kylieGeometry, type StovePart } from "../lib/kylie-geometry";
import { diningChairSeatRectMm, diningTableRectMm, LIVING_DINING_FITOUT_B } from "../lib/twin-living-layouts";
import { SCENE_CENTER_MM } from "../lib/twin-render-frame";

const kit=k1Masonry();
const bounds=(part:StovePart,axis:number)=>{
  const values=part.vertices.map(p=>p[axis]);
  return [Math.min(...values),Math.max(...values)];
};

describe("K1 comparison at the living-room pier",()=>{
  it("fits the existing appliance and turns a circular top outlet into the plastered chase",()=>{
    expect(K1.stove).toEqual({x:6653,y:-7498,z:KYLIE.height+KYLIE.hearth.thickness,bore:130});
    const {x,y,z,bore}=K1.stove;
    const ring=kit.Elbow.vertices.slice(0,128).filter((_,i)=>!(i%2));
    expect(ring).toHaveLength(64);
    for(const [a,b,h] of ring){
      expect(Math.hypot(a-x,b-y)).toBeCloseTo(bore/2,6);
      expect(h).toEqual(z+8);
    }
    const [left,right]=bounds(kit.Chase,0);
    expect(left).toEqual(6343);
    expect(right).toBe(HOUSE.porches.wingEnd.glazing.startXmm-SCENE_CENTER_MM.x);
    expect(right-left).toBe(647);
    expect(K1.finish).toEqual({width:647,depth:437,extension:247});
    const jamb=kit.Chase.vertices.filter(([px])=>px===right);
    for(const py of [-8235,-7803]){
      const corner=jamb.filter(([,v])=>v===py);
      expect(corner.some(([, ,z])=>z===0)).toBe(true);
      expect(corner.some(([, ,z])=>z>3050)).toBe(true);
    }
    expect(K1.hatch.x).toBe(6543);
    expect(K1.shaft.x+K1.shaft.width/2+K1.finish.extension).toBe(right);
    const front=K1.shaft.y-K1.shaft.width/2+K1.finish.depth;
    expect(bounds(kit.Chase,1)[1]).toBe(front);
    expect(SCENE_CENTER_MM.y-front).toBe(LIVING_DINING_FITOUT_B.tvWall.rectMm.y0);
    expect(bounds(kit.Chase,1)[0]).toBe(-8235);
    expect(K1.shaft.liner).toBe(160);
    expect(K1.stoveTravel).toBe(322);
    expect(front+8235).toBe(437);
    expect(SCENE_CENTER_MM.y-kylieFootprint.y1+K1.stoveTravel-front).toBeGreaterThan(100);
    expect(bounds(kit.Elbow,1)[0]).toBeLessThan(front);
    expect(bounds(kit.Elbow,2)[1]).toBeGreaterThan(K1.elbow.height+bore/2);
    expect(bounds(kit.Trim,2)[0]).toBeLessThanOrEqual(z);
  });

  it("measures the visible door rim against the dining table and the six tucked seats",()=>{
    const {dining}=LIVING_DINING_FITOUT_B;
    const rim=kylieGeometry().Rim.vertices.map(([x,d])=>kyliePlan(x,d));
    const distance=({x0,x1,y0,y1}:ReturnType<typeof diningTableRectMm>)=>
      Math.min(...rim.map(({x,y})=>Math.hypot(
        Math.max(0,x0-x,x-x1),Math.max(0,y0-y+K1.stoveTravel,y-K1.stoveTravel-y1)
      )));
    expect(distance(diningTableRectMm(dining))).toBeCloseTo(823.64,1);
    expect(dining.chairs).toHaveLength(6);
    const seats=dining.chairs.map(chair=>distance(diningChairSeatRectMm(dining,chair)));
    expect(Math.min(...seats)).toBeGreaterThan(800);
    expect(Math.round(Math.min(...seats)/10)).toBe(82);
  });

  it("keeps the roof flashing around the riser and away from the adjacent PV array",()=>{
    expect(bounds(kit.Stack,0)).toEqual([6343,6743]);
    expect(bounds(kit.Stack,1)).toEqual([-8235,-7835]);
    expect(bounds(kit.Stack,2)[0]).toBeLessThanOrEqual(bounds(kit.Chase,2)[1]);
    expect(bounds(kit.Apron,1)[1]).toBeLessThan(-7629);
    expect(bounds(kit.Vent,2)[1]).toBe(KYLIE.pipe.end);
    expect(bounds(kit.Apron,2)[1]).toBeGreaterThan(K1.shaft.top);
  });

  it("opens the whole inspection door out toward the terrace and clear of the glazing",()=>{
    const [hx,hy,hz]=K1.hatch.pivot;
    expect(hz).toBe(K1.hatch.height);
    expect(K1.hatch.x).toBe(K1.shaft.x);
    expect(bounds(kit.Frame,1)[0]).toBeLessThan(K1.terrace.face);
    expect(bounds(kit.Frame,1)[1]).toBeGreaterThan(K1.terrace.face);
    expect(bounds(kit.Leaf,2)).toEqual([505,835]);
    for(let n=0;n<=49;n++){
      const a=n/49*K1.hatch.swing*Math.PI/180;
      const points=[...kit.Leaf.vertices,...kit.Latch.vertices].map(([x,y])=>[
        hx+(x-hx)*Math.cos(a)-(y-hy)*Math.sin(a),hy+(x-hx)*Math.sin(a)+(y-hy)*Math.cos(a),
      ]);
      expect(Math.max(...points.map(p=>p[0]))).toBeLessThan(K1.terrace.window);
      expect(Math.max(...points.map(p=>p[1]))).toBeLessThan(K1.terrace.face);
      if(n===49)expect(Math.min(...points.map(p=>p[1]))).toBeLessThan(hy-230);
    }
  });

  it("exports complete indexed meshes with finite positions, UVs and non-zero triangle area",()=>{
    expect(Object.keys(kit)).toHaveLength(11);
    for(const {vertices,indices,uvs} of Object.values(kit)){
      expect(vertices.length).toBe(uvs.length);
      expect(vertices.flat().every(Number.isFinite) && uvs.flat().every(Number.isFinite)).toBe(true);
      expect(indices.length%3).toBe(0);
      let min=Infinity;
      for(let i=0;i<indices.length;i+=3){
        const [a,b,c]=indices.slice(i,i+3).map(k=>vertices[k]);
        const [u,v,w]=b.map((x,j)=>x-a[j]),[r,s,t]=c.map((x,j)=>x-a[j]);
        min=Math.min(min,Math.hypot(v*t-w*s,w*r-u*t,u*s-v*r));
      }
      expect(min).toBeGreaterThan(1e-6);
    }
  });
});
