/** Active C/B/B. Plan X/Y/Z in mm, not a hydraulic sizing calculation. */
import { HOUSE } from './twin-active-house';
import { deriveJoinedRoofGeometry, deriveJoinedRoofRenderPlan, type RoofFaceId, type RoofPointMm } from './twin-roof';

export const roof = deriveJoinedRoofGeometry();
const p = roof.parameters;
const {minXmm: west, maxXmm: east, frontEaveYmm: south, gardenEaveYmm: garden,
  wingInnerEaveXmm: court, wingEndYmm: north, eavesElevationMm: eave} = p;
const ratio = (p.wingRidgeXmm-court)/(p.mainRidgeYmm-south);
export const edge = {
  // Common elevations, with unequal pitches. Every fold shares the actual hip/valley joint.
  cut: 260, lip: 44, bedEnd: 156, face: -24, fall: .003,
  apronZ: eave-105, crownZ: eave+132, lipZ: eave+125, invertZ: eave+39,
  spillZ: eave+96, spillHeight: 20, spillWidth: 204,
  cutZ: eave+260*(p.ridgeElevationMm-eave)/(p.mainRidgeYmm-south),
  // Step out over the strip footing, then drop in a sealed service box.
  // Grade, frost cover, plinth waterproofing and the sleeve need site verification.
  pipeWidth: 80, pipeDepth: 70, pipeAxis: 91, turnZ: -220, stub: 1100, outletFall: 12,
  panelShift: 225,
} as const;
export type XYZ = [number,number,number];
export type Eave = {
  face: RoofFaceId; title: string; from: number; to: number; scale: number;
  startMitre: number; endMitre: number; stations: number[]; first: number;
  point: (along:number, inward:number, z:number)=>XYZ;
};
export const eaves: Eave[] = [
  {face:'MAIN_FRONT',title:'Ulica',from:west,to:east,scale:1,startMitre:0,endMitre:-ratio,
    stations:[10570,14900,23520],first:1,point:(a,d,z)=>[a,south+d,z]},
  {face:'WING_OUTER',title:'Bočná fasáda',from:south,to:north,scale:ratio,startMitre:1,endMitre:0,
    stations:[5320,13320,18160],first:4,point:(a,d,z)=>[east-d,a,z]},
  {face:'WING_INNER',title:'Pri terase',from:garden,to:north,scale:ratio,startMitre:-1,endMitre:0,
    stations:[14540,18080],first:7,point:(a,d,z)=>[court+d,a,z]},
  {face:'MAIN_GARDEN',title:'Záhrada',from:west,to:court,scale:1,startMitre:0,endMitre:ratio,
    stations:[11260,20140],first:9,point:(a,d,z)=>[a,garden-d,z]},
];
export const gutterLength = eaves.reduce((n,r)=>n+r.to-r.from,0);
export const outlets = eaves.flatMap(run=>run.stations.map((station,i)=>{
  const [x,y] = run.point(station,edge.pipeAxis,0);
  const [endX,endY] = run.point(station,-edge.stub,edge.turnZ);
  return {id:'Z'+String(run.first+i).padStart(2,'0'),run,station,x,y,endX,endY};
}));

/** Bound the gutter ends by the *same* mitre line even on the unequal pitches. */
export function at(run:Eave, a:number, depth:number,z:number): XYZ {
  const offset=a===run.from?run.startMitre:a===run.to?run.endMitre:0;
  return run.point(a+offset*depth,depth*run.scale,z);
}
export function divides(run:Eave) {
  return [run.from,...run.stations.slice(1).map((s,i)=>(s+run.stations[i])/2),run.to];
}
/** Shared high points at the two mitres. A steeper tail clears the boarded P04 soffit. */
export function invert(run:Eave, a:number){
  const stops=divides(run);
  const i=run.stations.findIndex((_,j)=>a<=stops[j+1]);
  if(i<0||a<run.from)throw Error('Station outside gutter');
  const low=run.stations[i];
  const high=a<low?stops[i]:stops[i+1];
  const commonRise=high===run.from&&run.startMitre||high===run.to&&run.endMitre;
  const rise=commonRise?14:Math.abs(high-low)*edge.fall;
  const terrace=HOUSE.porches.wingEnd.glazingFaceYmm;
  const lift=run.scale<1?32*Math.min(1,Math.max(0,(a-terrace+500)/475)):0;
  return edge.invertZ+rise*Math.abs(a-low)/Math.abs(high-low)+lift;
}
export function breaks(run:Eave){
  const terrace=HOUSE.porches.wingEnd.glazingFaceYmm;
  return [...divides(run),...run.stations,...(run.scale<1?[terrace-500,terrace-25]:[])].sort((a,b)=>a-b);
}
export const panelShiftZ = edge.panelShift*(p.ridgeElevationMm-eave)/(p.wingRidgeXmm-court);
export const solar = {...HOUSE.photovoltaics,firstModuleCenterMm:{
  ...HOUSE.photovoltaics.firstModuleCenterMm,x:HOUSE.photovoltaics.firstModuleCenterMm.x+edge.panelShift,
}};
export const roofPlan = deriveJoinedRoofRenderPlan(roof);
export const lerpPoint=(a:RoofPointMm,b:RoofPointMm,h:number):RoofPointMm=>{
  const t=(h-a.elevationMm)/(b.elevationMm-a.elevationMm);
  return {xMm:a.xMm+(b.xMm-a.xMm)*t,yMm:a.yMm+(b.yMm-a.yMm)*t,elevationMm:h};
};
/** Cut the weather skin at a constant height. Structural limits and the original walk shell stay put. */
export function trimLine(a:RoofPointMm,b:RoofPointMm){
  const h=edge.cutZ;
  if(Math.max(a.elevationMm,b.elevationMm)<=h)return null;
  return [a.elevationMm<h?lerpPoint(a,b,h):a,b.elevationMm<h?lerpPoint(b,a,h):b] as const;
}
export const skins = roofPlan.topFaces.map(face=>({
  face:face.faceId,vertices:face.vertices.map((v,i,vs)=>{
    if(v.elevationMm>eave)return v;
    const high=vs[(i+1)%4].elevationMm>eave?vs[(i+1)%4]:vs[(i+3)%4];
    return {...v,...lerpPoint(v,high,edge.cutZ)};
  })
}));
export const seams=roofPlan.seamSegments.flatMap(s=>{
  const ends=trimLine(s.start,s.end);
  return ends?[{...s,start:ends[0],end:ends[1]}]:[];
});
