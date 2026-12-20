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
import { exhaust as mainExhaust } from './kitchen-air.json';
import { INTERIOR_ROOMS, KITCHEN_BEARING_WALL, type RectMm } from './twin-interior';
import { MM_TO_M as mm, sceneXM, sceneZM } from './twin-render-frame';

type Finish = (mesh: Mesh, material: PBRMaterial) => void;
const point = ([x,y,z]: number[]) => new Vector3(sceneXM(x), z*mm, sceneZM(y));
const utility = INTERIOR_ROOMS.find(room => room.id === 'ROOM-1-07')!;
export type Exhaust = typeof mainExhaust;
function airRoute(exhaust:Exhaust) {
  const [outlet, , across, turn, terminal] = exhaust.axisMm;
  const kitchenHeight = (y:number) => across[2] + (turn[2]-across[2])*(y-across[1])/(turn[1]-across[1]);
  const utilityHeight = (x:number) => turn[2] + (terminal[2]-turn[2])*(x-turn[0])/(terminal[0]-turn[0]);
  return {outlet,across,turn,terminal,kitchenHeight,utilityHeight};
}
const {outlet,across} = airRoute(mainExhaust);

/** Leave room for the elbows behind the removable cabinet fronts. */
export const exhaustChase = {
  x0:outlet[0]-mainExhaust.diameterMm/2-20, x1:across[0]+mainExhaust.diameterMm/2+20,
  y0:KITCHEN_BEARING_WALL.y1, y1:across[1]+mainExhaust.diameterMm/2+20,
  top:across[2]+mainExhaust.diameterMm/2+20,
};

export function carriesKitchenExhaust(x:number,y0:number,y1:number,z0:number,z1:number,exhaust=mainExhaust) {
  const {terminal}=airRoute(exhaust);
  return x===terminal[0] && y0<terminal[1] && y1>terminal[1] && z0<terminal[2] && z1>terminal[2];
}

/** Both wall sleeves allow for the small fall through the masonry and insulation. */
export function exhaustOpening(scene:Scene, name:string, r:RectMm, bottom:number, top:number, plane:'kitchen'|'east',exhaust=mainExhaust) {
  const {turn,kitchenHeight,utilityHeight}=airRoute(exhaust);
  const east=plane==='east';
  return wallWithCircularOpening(scene,name,r,bottom,top,plane,{
    along: east ? turn[1] : turn[0],
    elevation: east ? utilityHeight((r.x0+r.x1)/2) : kitchenHeight((r.y0+r.y1)/2),
    radius: exhaust.diameterMm/2+8,
  });
}

/** Reuse the same vertical section for every layer of a wall penetration. */
export function wallWithCircularOpening(scene:Scene, name:string, r:RectMm, bottom:number, top:number, plane:'kitchen'|'east',
  holeMm:{along:number; elevation:number; radius:number}, tileM?:number) {
  const east=plane==='east';
  const width=east?r.y1-r.y0:r.x1-r.x0, height=top-bottom;
  const centerX=(r.x0+r.x1)/2, centerY=(r.y0+r.y1)/2;
  const dx=holeMm.along-(east?centerY:centerX);
  const dy=holeMm.elevation-(bottom+top)/2;
  const radius=holeMm.radius;
  const vertex = (x:number,y:number) => new Vector3(x*mm,0,y*mm);
  const shape = [vertex(-width/2,-height/2),vertex(width/2,-height/2),
    vertex(width/2,height/2), vertex(-width/2,height/2)];
  const hole = Array.from({length:48},(_,i) => {
    const angle = -Math.PI*2*i/48;
    return vertex(dx+radius*Math.cos(angle),dy+radius*Math.sin(angle));
  });
  const depth = east ? r.x1-r.x0 : r.y1-r.y0;
  const faceUV = tileM ? Array.from({length:3},()=>new Vector4(0,0,width*mm/tileM,height*mm/tileM)) : undefined;
  const mesh = ExtrudePolygon(name, {shape, holes:[hole], depth:depth*mm, faceUV, sideOrientation:Mesh.DOUBLESIDE}, scene, earcut);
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
function ductPath(exhaust:Exhaust) {
  const axis=exhaust.axisMm.map(point);
  const radius=exhaust.bendRadiusMm*mm;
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

export function buildKitchenExhaust(scene:Scene, finish:Finish,exhaust=mainExhaust) {
  const {turn,terminal,kitchenHeight,utilityHeight}=airRoute(exhaust);
  const zinc=finishMaterial(scene,'odsávač · pozinkovaný plech','#c4ced0',.38,.35);
  const trim=finishMaterial(scene,'odsávač · tmavší lem','#73848a',.43,.32);
  const dark=finishMaterial(scene,'odsávač · antracit','#353d41',.54,.22);
  const name='KITCHEN-EXHAUST · ';
  const diameter=exhaust.diameterMm;
  const band=(label:string,center:Vector3,dir:Vector3,thickness:number,depth:number,m:PBRMaterial)=>{
    const offset=dir.scale(depth*mm/2);
    const mesh=CreateTube(name+label,{path:[center.subtract(offset),center.add(offset)],
      radius:(diameter/2+thickness)*mm,tessellation:48,sideOrientation:Mesh.DOUBLESIDE},scene);
    finish(mesh,m);
  };
  const box=(label:string,center:number[],width:number,depth:number,height:number,m:PBRMaterial)=>{
    const mesh=CreateBox(name+label,{width:width*mm,depth:depth*mm,height:height*mm},scene);
    mesh.position.copyFrom(point(center));
    finish(mesh,m);
    return mesh;
  };
  const {path,joints}=ductPath(exhaust);
  const tube=CreateTube(name+'odťah digestora',{path,radius:diameter*mm/2,tessellation:48,
    sideOrientation:Mesh.DOUBLESIDE},scene);
  tube.metadata={model:exhaust.model,diameterMm:diameter,bendRadiusMm:exhaust.bendRadiusMm};
  finish(tube,zinc);
  for (const [i,{center,dir}] of joints.entries()) band('spojka '+(i+1),center,dir,3.5,15,trim);
  band('hrdlo odsávača',point([outlet[0],outlet[1],outlet[2]+16]),Vector3.Up(),8,32,trim);

  const rosette=(label:string,center:number[],east=false)=>{
    const mesh=CreateTorus(name+'rozeta · '+label,{diameter:(diameter+25)*mm,thickness:.027,tessellation:40},scene);
    mesh.position.copyFrom(point(center));
    if(east) mesh.rotation.z=Math.PI/2;
    else mesh.rotation.x=Math.PI/2;
    finish(mesh,trim);
  };
  for (const [side,y] of [['kuchyňa',KITCHEN_BEARING_WALL.y1],['technická',KITCHEN_BEARING_WALL.y0]] as const) {
    rosette(side,[turn[0],y,kitchenHeight(y)]);
  }
  const wallX=utility.rectsMm[0].x1;
  rosette('obvodová stena',[wallX,turn[1],utilityHeight(wallX)],true);
  for(const [i,t] of [.23,.83].entries()) {
    const x=turn[0]+t*(wallX-turn[0]), z=utilityHeight(x);
    const base=z+diameter/2;
    band('objímka '+(i+1),point([x,turn[1],z]),Vector3.Right(),4,20,trim);
    box('záves '+(i+1),[x,turn[1],(base+utility.clearHeightMm)/2],10,10,utility.clearHeightMm-base,trim);
  }

  // Weather hood on the east wall. A continuous upper visor and short side
  // returns leave a horizontal outlet over the two separate condenser units.
  const [x,y,z]=terminal;
  const {terminalWidthMm:w,terminalHeightMm:h,terminalDepthMm:d}=exhaust;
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
}
