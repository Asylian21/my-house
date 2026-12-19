import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.pure';
import { ExtrudePolygon } from '@babylonjs/core/Meshes/Builders/polygonBuilder.pure';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder.pure';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import earcut from 'earcut';
import type { createUpholsteredBox } from './babylon-interior';
import { cooling, exhaust } from './kitchen-air.json';
import { INTERIOR_ROOMS, KITCHEN_BEARING_WALL, type RectMm } from './twin-interior';
import { MM_TO_M as mm, sceneXM, sceneZM } from './twin-render-frame';

type Finish = (mesh: Mesh, material: PBRMaterial) => void;
const point = ([x,y,z]: number[]) => new Vector3(sceneXM(x), z*mm, sceneZM(y));
const utility = INTERIOR_ROOMS.find(room => room.id === 'ROOM-1-07')!;
const [outlet, , across, turn, terminal] = exhaust.axisMm;
const kitchenHeight = (y:number) => across[2] + (turn[2]-across[2])*(y-across[1])/(turn[1]-across[1]);
const utilityHeight = (x:number) => turn[2] + (terminal[2]-turn[2])*(x-turn[0])/(terminal[0]-turn[0]);

/** Leave room for the elbows behind the removable cabinet fronts. */
export const exhaustChase = {
  x0:outlet[0]-exhaust.diameterMm/2-20, x1:across[0]+exhaust.diameterMm/2+20,
  y0:KITCHEN_BEARING_WALL.y1, y1:across[1]+exhaust.diameterMm/2+20,
  top:across[2]+exhaust.diameterMm/2+20,
};

export function carriesKitchenExhaust(x:number,y0:number,y1:number,z0:number,z1:number) {
  return x===terminal[0] && y0<terminal[1] && y1>terminal[1] && z0<terminal[2] && z1>terminal[2];
}

/** Both wall sleeves allow for the small fall through the masonry and insulation. */
export function exhaustOpening(scene:Scene, name:string, r:RectMm, bottom:number, top:number, plane:'kitchen'|'east') {
  const east=plane==='east';
  const width=east?r.y1-r.y0:r.x1-r.x0, height=top-bottom;
  const centerX=(r.x0+r.x1)/2, centerY=(r.y0+r.y1)/2;
  const dx=east?turn[1]-centerY:turn[0]-centerX;
  const dy=(east?utilityHeight(centerX):kitchenHeight(centerY))-(bottom+top)/2;
  const radius = exhaust.diameterMm/2+8;
  const vertex = (x:number,y:number) => new Vector3(x*mm,0,y*mm);
  const shape = [vertex(-width/2,-height/2),vertex(width/2,-height/2),
    vertex(width/2,height/2), vertex(-width/2,height/2)];
  const hole = Array.from({length:48},(_,i) => {
    const angle = -Math.PI*2*i/48;
    return vertex(dx+radius*Math.cos(angle),dy+radius*Math.sin(angle));
  });
  const depth = east ? r.x1-r.x0 : r.y1-r.y0;
  const mesh = ExtrudePolygon(name, {shape, holes:[hole], depth:depth*mm, sideOrientation:Mesh.DOUBLESIDE}, scene, earcut);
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
function ductPath() {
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

export function buildKitchenExhaust(scene:Scene, finish:Finish) {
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
  const {path,joints}=ductPath();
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

/** A shallow wall split with a recessed intake, angled discharge and two vanes. */
export function buildKitchenCooling(scene:Scene,finish:Finish,roundedBox:typeof createUpholsteredBox) {
  const {centerXmm:x,wallYmm:y,bottomMm:z,widthMm:w,depthMm:d,heightMm:h}=cooling;
  const white=finishMaterial(scene,'klimatizácia · matný porcelán','#fafaf8',.39);
  const grey=finishMaterial(scene,'klimatizácia · lem','#ccd1d0',.58);
  const dark=finishMaterial(scene,'klimatizácia · výustka','#303c42',.58);
  const part=(name:string,width:number,start:number,end:number,lo:number,hi:number,r:number,m:PBRMaterial)=>{
    const mesh=roundedBox(scene,'KITCHEN-AIR · '+name,{x0:x-width/2,x1:x+width/2,y0:y+start,y1:y+end},
      (hi-lo)*mm,(z+lo)*mm,r*mm);
    finish(mesh,m);
    return mesh;
  };
  const back=d*.43,front=d*.89,rise=h*.214;
  part('montážna doska',w-20,0,13,10,h-10,6,grey);
  const body=part('telo',w,7,d-7,0,h-4,13,white);
  body.metadata={model:cooling.model};
  const vertices=body.getVerticesData(VertexBuffer.PositionKind)!;
  const normals=body.getVerticesData(VertexBuffer.NormalKind)!;
  const slope=rise/(front-back);
  for(let i=0;i<vertices.length;i+=3){
    const depth=d/2-vertices[i+2]/mm;
    if(depth>back && vertices[i+1]<0){
      vertices[i+1]+=(depth-back)*slope*mm;
      const normal=new Vector3(normals[i],normals[i+1],normals[i+2]+slope*normals[i+1]).normalize();
      normal.toArray(normals,i);
    }
  }
  body.setVerticesData(VertexBuffer.PositionKind,vertices);
  body.setVerticesData(VertexBuffer.NormalKind,normals);
  part('štrbina pod čelom',w-6,d-9,d-4,rise+13,h-6,2,grey);
  part('čelný kryt',w,d-5,d,rise+16,h,2,white);
  part('nasávanie',w-60,24,d-41,h-5,h-3,1,dark);
  for(let i=0;i<9;i++){
    const start=23+i*(d-65)/8;
    part('mriežka '+(i+1),w-54,start,start+2,h-4,h-1,1,white);
  }
  const slot=part('výduch',w-46,back+14,front,0,8,2,dark);
  slot.rotation.x=Math.atan(slope);
  slot.scaling.z=1/Math.cos(slot.rotation.x);
  slot.position.y+=(rise/2+7*slope-8)*mm;
  for(const [i,t] of [.35,.76].entries()){
    const start=back+t*(front-back)-10;
    const vane=part('lamela '+(i+1),w-54,start,start+20,rise*t-10,rise*t-7,1,grey);
    vane.rotation.x=slot.rotation.x-.25;
  }
  part('infračervený prijímač',55,d-4,d-1,rise+9,rise+16,1,dark).position.x+=(w/2-67)*mm;
}
