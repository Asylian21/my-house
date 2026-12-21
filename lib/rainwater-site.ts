/**
 * C/B/B, house frame in millimetres. Study of space and gravity paths, not a
 * setting-out drawing. IO 01 is the historical engineering basis. Its pool,
 * roof and infiltration provision do not describe the present house.
 */
import { edge, outlets, roof, type XYZ } from './roof-drainage';
import { SITE_SURFACES, UTILITY_ROUTES } from './twin-active-site';

export type XY = [number, number];
export type DrainKind = 'roof'|'filtered'|'overflow'|'drive'|'irrigation'|'lift';
export const gardenTank = {
  x:14950, y:21000, radius:1275, volume:8.5, height:2000,
  top:-1010, inlet:-1260, spill:-1360, lid:620, lidX:15500,
} as const;
export const buffer = {
  x0:8150, x1:12950, y0:19800, y1:22200, top:-1230, floor:-2730,
  reserve:14, lidX:8810, lidY:21000, lid:600,
} as const;
// Shallow *conditional* vegetated basin. No buried soak under the pool, no
// connection to foul sewers. Do not assign a guaranteed rate to the nearby trial pit.
export const gardenBasin = { x:5350, y:19200, rx:1850, ry:2460, depth:190 } as const;
export const greenhouse = {x0:448,x1:2600,y0:19268,y1:21900};
export const drivewayDrain = {
  x0:Math.min(...SITE_SURFACES.driveway.polygonMm.map(v=>v.x)),
  x1:Math.max(...SITE_SURFACES.driveway.polygonMm.map(v=>v.x)), y:500,
};
export const ground = -55;
export const dropBase = edge.turnZ-edge.outletFall;
export const filter = {x:17150, y:21000, diameter:800, out:-1230};
const nominalSlope = .01;
export const branchNames = {
  W:'Popri garáži', E:'Bočná fasáda', C:'Popri terase',
};
export type Branch = keyof typeof branchNames;
type Drop = typeof outlets[number];

// Station tuples [x, y, access cover]. The slotted driveway drain bypasses
// the irrigation tank. Branches join ONLY at their declared service nodes.
type Stop = [number,number,string?];
const stub=(i:number):Stop=>[outlets[i-1].endX,outlets[i-1].endY,outlets[i-1].id];
const F:Stop=[filter.x,filter.y,'F'];
const W:Stop=[9350,12300,'R3'];
const A:Stop=[19350,outlets[6].endY,'C1'];
const B:Stop=[19350,outlets[7].endY,'C2'];
const anIn:Stop=[gardenTank.x+gardenTank.radius,gardenTank.y];
const down=(stops:Stop[],initial:number,grade=nominalSlope)=>{
  let z=initial;
  return stops.map(([x,y],i):XYZ=>{
    if(i)z-=Math.hypot(x-stops[i-1][0],y-stops[i-1][1])*grade;
    return [x,y,z];
  });
};
const make = (name:string,kind:DrainKind,od:number,stops:Stop[],initial:number,grade=nominalSlope)=>({
  name,kind,od,points:down(stops,initial,grade),stops,
});
const west = make('W','roof',160,[stub(2),stub(1),[5500,1900],[4780,2620,'R1'],
  [4780,11550,'R2'],[5530,12300],W,[9350,18200,'R4'],[10250,19100],[15250,19100],F],-690);
const east = make('E','roof',160,[stub(3),[28400,1900],[29140,2640,'R5'],stub(4),
  stub(5),stub(6),[29140,22400,'R6'],[28400,23140],[19290,23140,'R7'],F],-690);
const court = make('C','roof',160,[stub(10),[19350,13090],A,B,[19350,19900,'C3'],[18250,21000],F],-840);
const branchLines = {W:west,E:east,C:court};
const takeoffs = [
  make('W9','roof',110,[stub(9),W],-680),
  make('C7','roof',110,[stub(7),A],-680),
  make('C8','roof',110,[stub(8),B],-680),
];
const outletFrom = (id:string)=>{
  for (const line of [...takeoffs,west,east,court]) {
    const index=line.stops.findIndex(s=>s[2]===id);
    if(index>=0)return {line,index};
  }
  throw Error('Missing drainage path '+id);
};
export const servicePoint = (id:string) => {
  const {line,index}=outletFrom(id);
  return line.points[index];
};
const toTank = make('F-AN','filtered',200,[F,anIn],filter.out,
  (filter.out-gardenTank.inlet)/(filter.x-anIn[0]));
const overflow = make('AN-RN','overflow',200,
  [[gardenTank.x-gardenTank.radius,gardenTank.y],[buffer.x1,gardenTank.y]],gardenTank.spill,.03);
const driveway = make('V','drive',125,[[drivewayDrain.x0,drivewayDrain.y],
  [4050,500,'V1'],[3290,1260],[3290,13600,'V2'],[4100,14410],[6810,14410],
  [7680,15280,'V3'],[7680,20530],[buffer.x0,21000]],-820,.02);
const gardenLift:XYZ[]=[
  [buffer.lidX,buffer.lidY,buffer.floor+85],[buffer.lidX,buffer.lidY,-615],
  [7340,21000,-615],[gardenBasin.x,19900,-580],[gardenBasin.x,19900,-64],
];
export const gardenTap:XY=[3020,18350];
const irrigation:XYZ[]=[
  [gardenTank.lidX,gardenTank.y,gardenTank.top-gardenTank.height+85],
  [gardenTank.lidX,gardenTank.y,-675],[gardenTank.lidX,18740,-675],
  [3300,18740,-675],[...gardenTap,-675],[...gardenTap,ground],
];
export type Run = { name:string;kind:DrainKind;od:number;points:XYZ[] };
export const gravity=[west,east,court,...takeoffs,toTank,overflow,driveway];
export const runs:Run[]=[...gravity,
  {name:'RN-Z',kind:'lift',od:50,points:gardenLift},
  {name:'AN-Z',kind:'irrigation',od:32,points:irrigation},
];
export const nodes=gravity.flatMap(line=>line.stops.flatMap((stop,i)=>{
  const id=stop[2];if(!id)return [];
  const [x,y,z]=line.points[i];
  const size=id==='F'?filter.diameter:id.startsWith('Z')?250:425;
  return [{id,x,y,z:id==='F'?filter.out:z,size}];
})).filter((a,i,all)=>all.findIndex(b=>b.id===a.id)===i);
export function distance(points:XYZ[]){
  return points.slice(1).reduce((n,[x,y],i)=>n+Math.hypot(x-points[i][0],y-points[i][1]),0);
}
export function trace(o:Drop){
  const {line,index}=outletFrom(o.id);
  const branch=line.name[0] as Branch;
  const trunk=branchLines[branch];
  const join=trunk.stops.findIndex(s=>s[2]===line.stops.at(-1)![2]);
  const start=line.points[index];
  const lead:XYZ[]=[[o.x,o.y,dropBase],[o.endX,o.endY,dropBase]];
  const points=[...lead,...line.points.slice(index),...(line===trunk?[]:trunk.points.slice(join)),...toTank.points];
  return {branch,points,metres:distance(points)/1000,depth:ground-start[2]};
}

// A crossing is a coordination point, not evidence that the services have vertical clearance.
export const crossings=UTILITY_ROUTES.filter(r=>r.id==='UTIL-WATER'||r.id==='UTIL-ELECTRICITY')
  .flatMap(r=>r.pointsMm.slice(1).flatMap(({x:X,y:Y},i)=>{
    const {x,y}=r.pointsMm[i];
    return gravity.flatMap(line=>line.points.slice(1).flatMap(([b,d],j)=>{
      const [a,c]=line.points[j];
      const den=(b-a)*(Y-y)-(d-c)*(X-x);
      if(Math.abs(den)<1e-7)return [];
      const t=((x-a)*(Y-y)-(y-c)*(X-x))/den;
      const u=((x-a)*(d-c)-(y-c)*(b-a))/den;
      return t>0&&t<1&&u>0&&u<1?[{name:r.id,x:a+t*(b-a),y:c+t*(d-c),line:line.name}]:[];
    }));
  }));

export const catchmentM2=roof.projectedAreaMm2/1e6;
// IO 01, March 2026, printed pp. 4–5. Keep the 48 m² driveway scenario
// separate from the current plan; 0.7 × 48 = 33.6, not the table's 31.2.
const series = [[5,14],[10,20.7],[15,24.4],[20,26.8],[30,30.1],[40,32.2],
  [60,35.2],[120,40.1],[240,45.5],[360,46.4],[480,47.2],[600,48],[720,48.8],
  [1080,51.3],[1440,52.2],[2880,66.6],[4320,71.8]] as const;
export function stormEnvelope(rateLps:number){
  return series.map(([minutes,rain])=>{
    const incoming=(catchmentM2+48*.7)*rain/1000;
    return {minutes,rain,incoming,stored:Math.max(0,incoming-rateLps*60*minutes/1000)};
  }).reduce((a,b)=>a.stored>=b.stored?a:b);
}
export const roomForRain = (depthMm:number,emptyM3:number) =>
  Math.max(0,catchmentM2*depthMm/1000-emptyM3);
