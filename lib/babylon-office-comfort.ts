import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder.pure';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { armchair } from './office-comfort.json';
import { MM_TO_M as mm, sceneXM, sceneZM } from './twin-render-frame';

type Finish = (mesh:Mesh, material:PBRMaterial)=>void;
type Profile = (a:number,b:number,c:number)=>Vector3;
const prefix='OFFICE-CHAIR · ';
export const chairYaw = armchair.degreesSouthOfWest * Math.PI / 180;

// Local X runs from the seat front to the back. The two plan axes rotate
// about the same centre as the collision guard and the dimensioned drawing.
const local = (x:number,y:number,z:number) => new Vector3(x*mm,z*mm,-y*mm);
const rounded = (x:number,power:number) => Math.sign(x)*Math.abs(x)**(2/power);

/** A closed, rounded cushion. Superelliptic cross-sections share all their
 * vertices, including one at each pole, for smooth fabric around the edges. */
function cushion(scene:Scene,label:string,profile:Profile,power:number,thickness:number,welt?:number) {
  const mesh=new Mesh(prefix+label,scene);
  const positions:number[]=[], indices:number[]=[], uvs:number[]=[], normals:number[]=[];
  const sides=48, rows=24;
  const ring=(i:number,j:number)=>{
    const angle=Math.PI*2*i/sides;
    const elevation=(j/rows-.5)*Math.PI;
    const r=rounded(Math.cos(elevation),thickness);
    return profile(rounded(Math.cos(angle),power)*r,rounded(Math.sin(angle),power)*r,rounded(Math.sin(elevation),thickness));
  };
  const vertex=(p:Vector3)=>{
    positions.push(p.x,p.y,p.z);
    // Plan-to-side textile projection in metres, independent of cushion size.
    uvs.push(p.x-p.z*.72,p.y-p.z*.72);
  };
  vertex(profile(0,0,-1));
  for(let j=1;j<rows;j++)for(let i=0;i<sides;i++)vertex(ring(i,j));
  const last=positions.length/3;
  vertex(profile(0,0,1));
  for(let i=0;i<sides;i++){
    const next=(i+1)%sides;
    indices.push(0,1+i,1+next);
    for(let j=0;j<rows-2;j++){
      const a=1+j*sides+i, b=1+j*sides+next;
      indices.push(a,a+sides,b,b,a+sides,b+sides);
    }
    indices.push(last,last-sides+next,last-sides+i);
  }
  VertexData.ComputeNormals(positions,indices,normals);
  const data=new VertexData();
  data.positions=positions;data.normals=normals;data.indices=indices;data.uvs=uvs;
  data.applyToMesh(mesh);
  if(welt===undefined) return {mesh};
  const path=Array.from({length:sides+1},(_,i)=>ring(i%sides,welt));
  const piping=CreateTube(prefix+'lem · '+label,{path,radius:.0026,tessellation:8},scene);
  return {mesh,piping};
}

export function buildReadingChair(scene:Scene,anisotropy:number,finish:Finish) {
  const {centerXmm:x,centerYmm:y,widthMm:w,depthMm:d,heightMm:h,seatHeightMm:seat}=armchair;
  const place=(mesh:Mesh,material:PBRMaterial)=>{
    mesh.position.set(sceneXM(x),0,sceneZM(y));
    mesh.rotation.y=chairYaw;
    finish(mesh,material);
  };
  const texture=(file:string,repeat:number,gammaSpace=true)=>{
    const map=new Texture('/assets/textures/'+file+'.jpg',scene,false,false,Texture.TRILINEAR_SAMPLINGMODE);
    map.uScale=map.vScale=repeat;
    map.anisotropicFilteringLevel=anisotropy;
    map.gammaSpace=gammaSpace;
    return map;
  };
  const weave=texture('living-boucle-ecru-albedo',1.8);
  const relief=texture('boucle-taupe-normal',1.8,false);
  relief.level=.24;
  const fabric=(name:string,color:string)=>{
    const m=new PBRMaterial(prefix+name,scene);
    m.albedoTexture=weave;
    m.bumpTexture=relief;
    m.albedoColor=Color3.FromHexString(color).toLinearSpace();
    m.roughness=.94;m.metallic=0;
    m.sheen.isEnabled=true;m.sheen.intensity=.14;m.sheen.color=m.albedoColor;m.sheen.roughness=.9;
    return m;
  };
  const oat=fabric('ovsená buklé','#fff5e3');
  const seam=fabric('lemovanie','#dfcdb2');
  const olive=fabric('tlmená olivová','#aeb995');
  const oak=new PBRMaterial(prefix+'olejovaný dub',scene);
  oak.albedoTexture=texture('living-natural-oak-albedo',.8);
  oak.albedoColor=Color3.White();
  oak.roughness=.69;oak.metallic=0;

  // Slightly splayed, tapered feet. Shear the vertical axis so both cut ends
  // remain horizontal and the four contact patches sit exactly on the vinyl.
  for(const [i,[sx,sy]] of [[-1,-1],[-1,1],[1,-1],[1,1]].entries()){
    const foot=CreateCylinder(prefix+'dubová noha '+(i+1),{height:.18,diameterTop:.074,diameterBottom:.048,tessellation:24},scene);
    const v=foot.getVerticesData(VertexBuffer.PositionKind)!;
    const normals=foot.getVerticesData(VertexBuffer.NormalKind)!;
    for(let j=0;j<v.length;j+=3){
      const offset=(.09-v[j+1])*.18;
      v[j]+=sx*(d*.000316+offset);
      v[j+1]+=.09;
      v[j+2]+=sy*(w*.00033+offset);
      const n=Vector3.FromArray(normals,j);
      n.y+=.18*(sx*n.x+sy*n.z);
      n.normalize().toArray(normals,j);
    }
    foot.setVerticesData(VertexBuffer.PositionKind,v);
    foot.setVerticesData(VertexBuffer.NormalKind,normals);
    place(foot,oak);
  }
  const pad=(label:string,profile:Profile,power:number,thickness:number,welt?:number,material=oat)=>{
    const {mesh,piping}=cushion(scene,label,profile,power,thickness,welt);
    place(mesh,material);
    if(piping)place(piping,material===olive?olive:seam);
  };
  const half=d/2, arm=142, seatWidth=w-2*arm;
  pad('čalúnená základňa',(a,b,c)=>local(-8+(half-26)*a,(w/2-24)*b,223+77*c),5,4);
  pad('operadlo',(a,b,c)=>local(half-(1-c)*(125-43*b)-50*a*a,
    (w/2-25)*a,163+(h-163)*(1+b)/2-40*a*a),4,3);
  for(const [i,sign] of [-1,1].entries()){
    // The arms slope toward the front of the seat and sweep into the back.
    pad('podrúčka '+(i+1),(a,b,c)=>{
      const crown=644+85*a+24*a*a;
      const base=192+14*a;
      return local(-21+(half-44)*a,sign*(w-arm)/2+arm*b/2,base+(c+1)*(crown-base)/2);
    },4.1,3.8);
  }
  pad('sedák',(a,b,c)=>local(-100+(half-100)*a,(seatWidth/2+5)*b,seat-70+70*c),5.2,3.1,17);
  pad('chrbtový vankúš',(a,b,c)=>local(188+56*b+95*c-24*a*a,
    (seatWidth/2+9)*a,seat-52+(h-seat+25)*(1+b)/2-18*a*a),4.4,2.65,7);
  pad('bedrový vankúš',(a,b,c)=>local(54+23*b+71*c-17*a*a,
    209*a+8*b,seat+95+105*b-6*a),3.7,2.35,7,olive);
}
