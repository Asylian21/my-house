import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Quaternion, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.pure';
import { ExtrudePolygon } from '@babylonjs/core/Meshes/Builders/polygonBuilder.pure';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder.pure';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import earcut from 'earcut';
import { exhaust as mainExhaust, sanitary } from './kitchen-air.json';
import { INTERIOR_ROOMS, INTERIOR_WALLS, KITCHEN_BEARING_WALL, type RectMm } from './twin-interior';
import { MM_TO_M as mm, sceneXM, sceneZM } from './twin-render-frame';

type Finish = (mesh: Mesh, material: PBRMaterial) => void;
const point = ([x,y,z]: number[]) => new Vector3(sceneXM(x), z*mm, sceneZM(y));
const utility = INTERIOR_ROOMS.find(room => room.id === 'ROOM-1-07')!;
const bath = INTERIOR_ROOMS.find(room => room.id === 'ROOM-1-05')!;
const wcPartition = INTERIOR_WALLS.find(wall => wall.id === 'IW-BATH-105-NORTH')!;
export type Exhaust = typeof mainExhaust;
type Duct = Pick<Exhaust,'axisMm'|'diameterMm'>;
type Terminal = Duct & Pick<Exhaust,'terminalWidthMm'|'terminalHeightMm'|'terminalDepthMm'>;
type Hole = {along:number; elevation:number; radius:number};
const fall = (a:number[],b:number[],axis:0|1) => (at:number) =>
  a[2]+(b[2]-a[2])*(at-a[axis])/(b[axis]-a[axis]);

function airRoute(exhaust:Exhaust) {
  // The archived R18 run has an extra transverse elbow inside the joinery.
  const [outlet] = exhaust.axisMm;
  const [across, turn, terminal] = exhaust.axisMm.slice(-3);
  const kitchenHeight = fall(across,turn,1);
  const utilityHeight = fall(turn,terminal,0);
  return {outlet,across,turn,terminal,kitchenHeight,utilityHeight};
}

/** Leave room for the elbows behind the removable cabinet fronts. */
export function exhaustChase(exhaust=mainExhaust) {
  const {outlet,across}=airRoute(exhaust);
  const clearance=exhaust.diameterMm/2+20;
  return {x0:outlet[0]-clearance, x1:across[0]+clearance,
    y0:KITCHEN_BEARING_WALL.y1, y1:across[1]+clearance, top:across[2]+clearance};
}

export function carriesKitchenExhaust(x:number,y0:number,y1:number,z0:number,z1:number,exhaust=mainExhaust) {
  const {terminal}=airRoute(exhaust);
  return x===terminal[0] && y0<terminal[1] && y1>terminal[1] && z0<terminal[2] && z1>terminal[2];
}

/** Both wall sleeves allow for the small fall through the masonry and insulation. */
export function exhaustOpening(scene:Scene, name:string, r:RectMm, bottom:number, top:number, plane:'kitchen'|'east',exhaust=mainExhaust) {
  const {turn,kitchenHeight,utilityHeight}=airRoute(exhaust);
  const east=plane==='east';
  return wallWithCircularOpenings(scene,name,r,bottom,top,plane,[{
    along: east ? turn[1] : turn[0],
    elevation: east ? utilityHeight((r.x0+r.x1)/2) : kitchenHeight((r.y0+r.y1)/2),
    radius: exhaust.diameterMm/2+8,
  }]);
}

export function wcExhaustOpening(scene:Scene,name:string,rect:RectMm,top:number,wallId:string) {
  if(wallId!==wcPartition.id) return null;
  const [,start,end]=sanitary.wc.axisMm;
  return wallWithCircularOpenings(scene,name,rect,0,top,'kitchen',[{
    along:start[0], elevation:fall(start,end,1)((rect.y0+rect.y1)/2), radius:sanitary.wc.diameterMm/2+8,
  }]);
}

/** V1, V2 and the boiler outlet share one facade segment. Cut all three
 * bores in the same polygon so no other layer fills a neighbouring bore. */
export function eastWallOpening(scene:Scene,name:string,r:RectMm,bottom:number,top:number,flue:Hole,tileM?:number) {
  const holes=[mainExhaust,sanitary.common].map(duct=>{
    const [start,end]=duct.axisMm.slice(-2);
    return {along:end[1],elevation:fall(start,end,0)((r.x0+r.x1)/2),radius:duct.diameterMm/2+8};
  });
  holes.push(flue);
  const inside=holes.filter(h=>h.along>r.y0 && h.along<r.y1 && h.elevation>bottom && h.elevation<top);
  return inside.length ? wallWithCircularOpenings(scene,name,r,bottom,top,'east',inside,tileM) : null;
}

/** Reuse the same vertical section for every layer of a wall penetration. */
function wallWithCircularOpenings(scene:Scene, name:string, r:RectMm, bottom:number, top:number, plane:'kitchen'|'east',
  bores:Hole[], tileM?:number) {
  const east=plane==='east';
  const width=east?r.y1-r.y0:r.x1-r.x0, height=top-bottom;
  const centerX=(r.x0+r.x1)/2, centerY=(r.y0+r.y1)/2;
  const vertex = (x:number,y:number) => new Vector3(x*mm,0,y*mm);
  const shape = [vertex(-width/2,-height/2),vertex(width/2,-height/2),
    vertex(width/2,height/2), vertex(-width/2,height/2)];
  const holes = bores.map(({along,elevation,radius})=>{
    const dx=along-(east?centerY:centerX);
    const dy=elevation-(bottom+top)/2;
    return Array.from({length:48},(_,i) => {
      const angle = -Math.PI*2*i/48;
      return vertex(dx+radius*Math.cos(angle),dy+radius*Math.sin(angle));
    });
  });
  const depth = east ? r.x1-r.x0 : r.y1-r.y0;
  const faceUV = tileM ? Array.from({length:3},()=>new Vector4(0,0,width*mm/tileM,height*mm/tileM)) : undefined;
  const mesh = ExtrudePolygon(name, {shape, holes, depth:depth*mm, faceUV, sideOrientation:Mesh.DOUBLESIDE}, scene, earcut);
  mesh.rotationQuaternion=Quaternion.RotationYawPitchRoll(east?Math.PI/2:0,-Math.PI/2,0);
  mesh.position.set(sceneXM(east?r.x0:centerX), (top+bottom)*mm/2, sceneZM(east?centerY:r.y1));
  return mesh;
}

function finishMaterial(scene:Scene,name:string,color:string,roughness:number,metallic=0) {
  const material = new PBRMaterial(name,scene);
  material.albedoColor = Color3.FromHexString(color).toLinearSpace();
  material.roughness=roughness;
  material.metallic=metallic;
  return material;
}

/** Tangent circular bends in 3D preserve both the nominal radius and the
 * fall of the straight sections between the specified axis intersections. */
function ductPath(exhaust:Duct & {bendRadiusMm?:number}) {
  const axis=exhaust.axisMm.map(point);
  const radius=(exhaust.bendRadiusMm??0)*mm;
  const path=[axis[0]], joints: {center:Vector3,dir:Vector3}[]=[];
  for (let i=1;i<axis.length-1;i++) {
    const a=axis[i].subtract(axis[i-1]).normalize(), b=axis[i+1].subtract(axis[i]).normalize();
    const angle=Math.acos(Vector3.Dot(a,b));
    const normal=b.subtract(a.scale(Math.cos(angle))).normalize();
    const start=axis[i].subtract(a.scale(radius*Math.tan(angle/2)));
    for(let j=0;j<=16;j++) {
      const theta=angle*j/16;
      const center=start.add(a.scale(radius*Math.sin(theta))).add(normal.scale(radius*(1-Math.cos(theta))));
      path.push(center);
      if (j===0 || j===16) joints.push({center,dir:j===0?a:b});
    }
  }
  path.push(axis[axis.length-1]);
  return {path,joints};
}

function ductParts(scene:Scene,finish:Finish,prefix:string,diameter:number,trim:PBRMaterial) {
  const name=prefix+' · ';
  const band=(label:string,center:Vector3,dir:Vector3,thickness:number,depth:number,m:PBRMaterial,closed=false)=>{
    const offset=dir.scale(depth*mm/2);
    const mesh=CreateTube(name+label,{path:[center.subtract(offset),center.add(offset)],
      radius:(diameter/2+thickness)*mm,tessellation:48,sideOrientation:Mesh.DOUBLESIDE,
      cap:closed?Mesh.CAP_ALL:Mesh.NO_CAP},scene);
    finish(mesh,m);
    return mesh;
  };
  const box=(label:string,center:number[],width:number,depth:number,height:number,m:PBRMaterial)=>{
    const mesh=CreateBox(name+label,{width:width*mm,depth:depth*mm,height:height*mm},scene);
    mesh.position.copyFrom(point(center));
    finish(mesh,m);
  };
  const pipe=(label:string,duct:Duct & {bendRadiusMm?:number},material:PBRMaterial)=>{
    const {path,joints}=ductPath(duct);
    const tube=CreateTube(name+label,{path,radius:diameter*mm/2,tessellation:48,
      sideOrientation:Mesh.DOUBLESIDE},scene);
    tube.metadata={diameterMm:diameter,bendRadiusMm:duct.bendRadiusMm};
    finish(tube,material);
    for(const [i,{center,dir}] of joints.entries()) band('spojka '+(i+1),center,dir,3.5,15,trim);
    return tube;
  };
  const rosette=(label:string,center:number[],east=false)=>{
    const mesh=CreateTorus(name+'rozeta · '+label,{diameter:(diameter+25)*mm,thickness:.027,tessellation:40},scene);
    mesh.position.copyFrom(point(center));
    if(east) mesh.rotation.z=Math.PI/2;
    else mesh.rotation.x=Math.PI/2;
    finish(mesh,trim);
  };
  const hanger=(id:number,center:number[],dir:Vector3,ceiling:number)=>{
    const [x,y,z]=center, base=z+diameter/2;
    band('objímka '+id,point(center),dir,4,20,trim);
    box('záves '+id,[x,y,(base+ceiling)/2],10,10,ceiling-base,trim);
  };
  const hood=(duct:Terminal,dark:PBRMaterial)=>{
    const [x,y,z]=duct.axisMm.at(-1)!;
    const {terminalWidthMm:w,terminalHeightMm:h,terminalDepthMm:d}=duct;
    for(const sign of [-1,1]) {
      const end=y+sign*(w/2-9);
      box('rám výduchu '+sign,[x+9,end,z],18,18,h,dark);
      box('bočnica výduchu '+sign,[x+d*.4,end,z],d*.8,6,h-32,dark);
      box('príruba výduchu '+sign,[x+9,y,z+sign*(h/2-9)],18,w-36,18,dark);
    }
    box('strieška výduchu',[x+d/2,y,z+h/2-5],d,w,10,dark);
    box('spodná hrana výduchu',[x+d*.4,y,z-h/2+14],d*.8,w-12,7,dark);
    for(let i=0;i<7;i++) {
      box('lamela výduchu '+(i+1),[x+d*.47,y,z+(i-3)*(h-60)/6],d*.62,w-24,5,dark);
    }
  };
  return {band,pipe,rosette,hanger,hood};
}

export function buildKitchenExhaust(scene:Scene, finish:Finish,exhaust=mainExhaust) {
  const {outlet,turn,kitchenHeight,utilityHeight}=airRoute(exhaust);
  const zinc=finishMaterial(scene,'odsávač · pozinkovaný plech','#c4ced0',.38,.35);
  const trim=finishMaterial(scene,'odsávač · tmavší lem','#73848a',.43,.32);
  const dark=finishMaterial(scene,'odsávač · antracit','#353d41',.54,.22);
  const parts=ductParts(scene,finish,'KITCHEN-EXHAUST',exhaust.diameterMm,trim);
  const tube=parts.pipe('odťah digestora',exhaust,zinc);
  tube.metadata.model=exhaust.model;
  parts.band('hrdlo odsávača',point([outlet[0],outlet[1],outlet[2]+16]),Vector3.Up(),8,32,trim);

  for (const [side,y] of [['kuchyňa',KITCHEN_BEARING_WALL.y1],['technická',KITCHEN_BEARING_WALL.y0]] as const) {
    parts.rosette(side,[turn[0],y,kitchenHeight(y)]);
  }
  const wallX=utility.rectsMm[0].x1;
  parts.rosette('obvodová stena',[wallX,turn[1],utilityHeight(wallX)],true);
  for(const [i,t] of [.23,.83].entries()) {
    const x=turn[0]+t*(wallX-turn[0]);
    parts.hanger(i+1,[x,turn[1],utilityHeight(x)],Vector3.Right(),utility.clearHeightMm);
    const length=KITCHEN_BEARING_WALL.y0-turn[1];
    if(length>1000){
      const y=turn[1]+t*length;
      parts.hanger(i+3,[turn[0],y,kitchenHeight(y)],Vector3.Forward(),utility.clearHeightMm);
    }
  }
  parts.hood(exhaust,dark);
}

/** Two suspended intake valves and a single fan downstream of their tee.
 * Everything in this system follows V2, including its own exterior louvres. */
export function buildSanitaryExhaust(scene:Scene,finish:Finish) {
  const {wc,bath:shower,common}=sanitary;
  const enamel=finishMaterial(scene,'odťah V2 · matný biely lak','#ecece8',.72,.05);
  const trim=finishMaterial(scene,'odťah V2 · objímky','#c4c6c5',.53,.22);
  const dark=finishMaterial(scene,'odťah V2 · antracit','#353d41',.54,.22);
  const intake=(prefix:string,branch:typeof wc,label:string)=>{
    const parts=ductParts(scene,finish,prefix,branch.diameterMm,trim);
    parts.pipe(label,branch,enamel);
    const [x,y,z]=branch.axisMm[0];
    const valve=(name:string,offset:number,rim:number,height:number,m:PBRMaterial)=>
      parts.band(name,point([x,y,z+offset]),Vector3.Up(),rim,height,m,true);
    valve('príruba nasávania',15,24,8,enamel);
    valve('nasávacia štrbina',9,14,6,dark);
    const face=valve('nasávací tanier',3,2,6,enamel);
    face.metadata={...face.metadata,flowM3h:branch.flowM3h,diameterMm:branch.diameterMm};
    return parts;
  };

  const toilet=intake('WC-EXHAUST',wc,'odťah WC');
  const [,start,corner]=wc.axisMm;
  const wcHeight=fall(start,corner,1);
  for(const [side,y] of [['WC',wcPartition.rectMm.y1],['kúpeľňa',wcPartition.rectMm.y0]] as const){
    toilet.rosette(side,[start[0],y,wcHeight(y)]);
  }
  const wcSupportY=(corner[1]+wcPartition.rectMm.y0)/2;
  toilet.hanger(1,[start[0],wcSupportY,wcHeight(wcSupportY)],Vector3.Forward(),bath.clearHeightMm);
  const [tee,end]=common.axisMm, wcSupportX=(tee[0]+corner[0])/2;
  toilet.hanger(2,[wcSupportX,tee[1],fall(corner,tee,0)(wcSupportX)],Vector3.Right(),bath.clearHeightMm);

  const wet=intake('BATH-EXHAUST',shower,'odťah kúpeľne');
  const [,showerTurn]=shower.axisMm, supportY=(tee[1]+showerTurn[1])/2;
  wet.hanger(1,[tee[0],supportY,fall(showerTurn,tee,1)(supportY)],Vector3.Forward(),bath.clearHeightMm);

  const line=ductParts(scene,finish,'BATH-EXHAUST',common.diameterMm,trim);
  line.pipe('spoločné potrubie',common,enamel);
  const height=fall(tee,end,0);
  const center=(x:number)=>[x,tee[1],height(x)];
  const dir=point(end).subtract(point(tee)).normalize();
  line.band('odbočka T',point(tee),dir,3,226,enamel,true);
  const {fanCenterXmm:x,fanDiameterMm:d,fanLengthMm:l}=common;
  const fan=line.band('potrubný ventilátor',point(center(x)),dir,(d-common.diameterMm)/2,l,enamel,true);
  fan.metadata={...fan.metadata,diameterMm:d,lengthMm:l,flowM3h:wc.flowM3h+shower.flowM3h};
  for(const sign of [-1,1]) {
    const clampX=x+sign*(l/2+24);
    line.band('príruba ventilátora '+sign,point(center(clampX)),dir,9,38,trim,true);
  }
  const wallX=utility.rectsMm[0].x1;
  for(const [i,t] of [.22,.82].entries()) {
    line.hanger(i+2,center(x+t*(wallX-x)),dir,bath.clearHeightMm);
  }
  line.rosette('obvodová stena',center(wallX),true);
  line.hood(common,dark);
}
