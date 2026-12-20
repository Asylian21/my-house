import { describe, expect, it } from "vitest";
import { kylieGeometry, type StovePart } from "../lib/kylie-geometry";
import { KYLIE, kylieFootprint, kylieFront, kyliePlan } from "../lib/kylie-xtra";
import { LIVING_LAYOUTS } from "../lib/twin-living-layouts";

const parts = kylieGeometry();
const range = (part: StovePart, axis: number) => {
  const values = part.vertices.map(p => p[axis]);
  return [Math.min(...values), Math.max(...values)];
};

describe("Austroflamm Kylie Xtra 2.0 in the living room", () => {
  it("uses the current appliance envelope, diagonal orientation and separate glass hearth", () => {
    expect(KYLIE.article).toBe("077101");
    expect([0,1,2].map(n => range(parts.Guard,n))).toEqual([[-302,302],[0,406],[0,1401]]);
    expect(kylieFootprint).toEqual({ x0:21656, y0:18254, x1:22219, y1:18817 });
    expect(kyliePlan(0,406).x).toBeGreaterThan(KYLIE.axis.x);
    expect(kyliePlan(0,406).y).toBeLessThan(KYLIE.axis.y);
    expect(range(parts.Handle,0)[0]).toBeGreaterThan(range(parts.Rim,0)[1]);
    expect(range(parts.Hearth,2)).toEqual([-8,0]);
    expect(range(parts.Hearth,1)[1] - range(parts.Handle,1)[1]).toBeGreaterThan(800);
    expect(LIVING_LAYOUTS.A.stove.shape).not.toBe("KYLIE_XTRA");
  });

  it("meets the original stack without a bend or a gap above the new casing", () => {
    expect(kyliePlan(0,126)).toEqual({x:21853,y:18620});
    const { flue, centerMm } = LIVING_LAYOUTS.B.stove;
    expect(centerMm).toEqual(KYLIE.axis);
    expect([flue.outerDiameterMm,flue.startElevationMm,flue.terminationElevationMm]).toEqual([150,1550,6160]);
    const [base,top] = range(parts.Throat,2);
    expect(top + KYLIE.hearth.thickness).toBe(flue.startElevationMm);
    expect(range(parts.Collar,2)[0]).toBeLessThan(KYLIE.height);
    expect(base - KYLIE.height).toBe(15);
    for(const z of [base,top]){
      const ring = parts.Throat.vertices.filter(p=>p[2]===z);
      expect(ring.length).toBeGreaterThan(40);
      for(const [x,d] of ring) expect(Math.hypot(x,d-126)).toBeCloseTo(z===base?65:75,5);
    }
  });

  it("keeps the chamfered lining behind the curved face and the fire behind the pane", () => {
    for(const [x,d] of parts.Chamber.vertices){
      expect(d).toBeLessThan(kylieFront(x)-24);
      expect(Math.abs(x)).toBeLessThan(152 + d*150/341);
    }
    const [glassBack,glassFront] = range(parts.Glass,1);
    expect([glassBack,glassFront]).toEqual([400,404]);
    expect(range(parts.Rim,1)[1]).toBeGreaterThan(glassFront);
    for(const part of [parts.Flames,parts.Embers,parts.Logs]){
      expect(range(part,1)[1]).toBeLessThan(glassBack);
      expect(range(part,2)[1]).toBeLessThan(range(parts.Rim,2)[1]);
    }
  });

  it("provides complete indexed geometry for Babylon and native import", () => {
    expect(Object.keys(parts)).toHaveLength(24);
    for(const [name,part] of Object.entries(parts)){
      expect(part.uvs,name).toHaveLength(part.vertices.length);
      expect(part.indices.length,name).toBeGreaterThan(0);
      expect(part.indices.length%3,name).toBe(0);
      expect(part.indices.every(i=>i>=0 && i<part.vertices.length),name).toBe(true);
      expect([...part.vertices,...part.uvs].every(v=>v.every(Number.isFinite)),name).toBe(true);
      let minArea = Infinity;
      for(let i=0;i<part.indices.length;i+=3){
        const [a,b,c]=part.indices.slice(i,i+3).map(index=>part.vertices[index]);
        const [x,y,z]=b.map((v,k)=>v-a[k]), [u,v,w]=c.map((n,k)=>n-a[k]);
        minArea=Math.min(minArea, Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)/2);
      }
      expect(minArea,name).toBeGreaterThan(0);
    }
  });
});
