import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { createUpholsteredBox } from './babylon-interior';
import { MM_TO_M as mm, sceneXM, sceneZM } from './twin-render-frame';

type Split = {
  model:string; bottomMm:number; widthMm:number; depthMm:number; heightMm:number;
} & ({centerXmm:number;wallYmm:number} | {centerYmm:number;wallXmm:number});

function finishMaterial(scene:Scene,name:string,color:string,roughness:number) {
  const material = new PBRMaterial(name,scene);
  material.albedoColor = Color3.FromHexString(color).toLinearSpace();
  material.roughness=roughness;
  material.metallic=0;
  return material;
}

/** A shallow wall split with a recessed intake, angled discharge and two vanes. */
export function buildWallSplit(scene:Scene, cooling:Split, prefix:string,
  finish:(mesh:Mesh, material:PBRMaterial)=>void, roundedBox:typeof createUpholsteredBox) {
  const {bottomMm:z,widthMm:w,depthMm:d,heightMm:h}=cooling;
  const east='wallXmm' in cooling;
  const x=east?cooling.wallXmm:cooling.centerXmm, y=east?cooling.centerYmm:cooling.wallYmm;
  const parts:{mesh:Mesh,material:PBRMaterial}[]=[];
  const white=finishMaterial(scene,'klimatizácia · matný porcelán','#fafaf8',.39);
  const grey=finishMaterial(scene,'klimatizácia · lem','#ccd1d0',.58);
  const dark=finishMaterial(scene,'klimatizácia · výustka','#303c42',.58);
  const part=(name:string,width:number,start:number,end:number,lo:number,hi:number,r:number,m:PBRMaterial)=>{
    const mesh=roundedBox(scene,prefix+' · '+name,{x0:x-width/2,x1:x+width/2,y0:y+start,y1:y+end},
      (hi-lo)*mm,(z+lo)*mm,r*mm);
    parts.push({mesh,material:m});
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
  // The office unit faces west. Rotate every part about the mounting line,
  // including the receiver, vanes and their existing local pitch.
  for(const {mesh,material} of parts) {
    if(east) {
      const offset=mesh.position.subtract(new Vector3(sceneXM(x),0,sceneZM(y)));
      mesh.position.set(sceneXM(x)+offset.z,offset.y,sceneZM(y)-offset.x);
      mesh.rotation.y=Math.PI/2;
    }
    finish(mesh,material);
  }
}
