import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder.pure';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { armchair, footstool } from './reading-corner.json';
import { MM_TO_M as mm, sceneXM, sceneZM } from './twin-render-frame';

type Finish = (mesh:Mesh, material:PBRMaterial)=>void;
type Profile = (a:number,b:number,c:number)=>Vector3;
type Item = typeof armchair | typeof footstool;
const prefix='OFFICE-CHAIR · ';
const stoolPrefix='OFFICE-FOOTSTOOL · ';
export const furnitureYaw = (item:Item) => item.degreesSouthOfWest * Math.PI / 180;

// Local X runs from the seat front to the back. Both plan axes rotate about
// the same centre as the corresponding collision guard and measured drawing.
const local = (x:number,y:number,z:number) => new Vector3(x*mm,z*mm,-y*mm);
const smooth = (x:number) => {
  const t=Math.max(0,Math.min(1,x));
  return t*t*(3-2*t);
};

function surface(scene:Scene,name:string,points:Vector3[],indices:number[]) {
  const positions:number[]=[], uvs:number[]=[], normals:number[]=[];
  for(const p of points){
    positions.push(p.x,p.y,p.z);
    uvs.push(p.x-p.z*.72,p.y-p.z*.72);
  }
  VertexData.ComputeNormals(positions,indices,normals);
  const data=new VertexData();
  data.positions=positions;data.normals=normals;data.indices=indices;data.uvs=uvs;
  const mesh=new Mesh(name,scene);
  data.applyToMesh(mesh);
  return mesh;
}

// Project a circle onto a rounded rectangle. Radial sampling keeps points
// along the straight parts as well as the corners of each welted panel.
function section(angle:number,power:number) {
  const x=Math.cos(angle), y=Math.sin(angle);
  const scale=(Math.abs(x)**power+Math.abs(y)**power)**(-1/power);
  return [x*scale,y*scale];
}

function cushion(scene:Scene,name:string,profile:Profile,power:number,thickness:number,welt?:number) {
  const indices:number[]=[],points=[profile(0,0,-1)];
  const sides=56, rows=32;
  const ring=(i:number,j:number)=>{
    const [a,b]=section(Math.PI*2*i/sides,power);
    const [r,c]=section((j/rows-.5)*Math.PI,thickness);
    return profile(a*r,b*r,c);
  };
  for(let j=1;j<rows;j++)for(let i=0;i<sides;i++)points.push(ring(i,j));
  const last=points.length;
  points.push(profile(0,0,1));
  for(let i=0;i<sides;i++){
    const next=(i+1)%sides;
    indices.push(0,1+i,1+next);
    for(let j=0;j<rows-2;j++){
      const a=1+j*sides+i, b=1+j*sides+next;
      indices.push(a,a+sides,b,b,a+sides,b+sides);
    }
    indices.push(last,last-sides+next,last-sides+i);
  }
  const mesh=surface(scene,name,points,indices);
  const piping=welt===undefined?undefined:Array.from({length:sides+1},(_,i)=>ring(i%sides,welt));
  return {mesh,piping};
}

/** The lower panel has stitched furrows and a shallow crown in every diamond.
 * The two thread directions follow the same surface as the cloth. */
function quilt(scene:Scene,place:Finish,cloth:PBRMaterial,thread:PBRMaterial) {
  const halfWidth=250, low=armchair.seatHeightMm-25, high=low+265;
  const dx=165,dz=175;
  const front=(y:number,z:number)=>{
    const a=Math.sin(Math.PI*(y/dx+(z-low)/dz));
    const b=Math.sin(Math.PI*(y/dx-(z-low)/dz));
    return 93+(z-low)*.38+10*(y/halfWidth)**2-13*Math.abs(a*b)**.6;
  };
  const points:Vector3[]=[], indices:number[]=[];
  const cols=64, rows=36;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const y=halfWidth*(2*i/cols-1), z=low+(high-low)*j/rows;
    points.push(local(front(y,z),y,z));
    if(i===cols||j===rows)continue;
    const a=points.length-1, b=a+cols+1;
    indices.push(a,a+1,b,b,a+1,b+1);
  }
  // The perimeter tucks into the two wings, seat, and upper back cushion.
  place(surface(scene,prefix+'chrbtový vankúš',points,indices),cloth);
  for(const sign of [-1,1])for(let i=-3;i<=3;i++){
    const u=i*dx*sign;
    const start=Math.max(low,low+(-halfWidth-u)*dz/dx);
    const end=Math.min(high,low+(halfWidth-u)*dz/dx);
    if(end-start<15)continue;
    const path=Array.from({length:33},(_,j)=>{
      const z=start+(end-start)*j/32,y=sign*(u+(z-low)*dx/dz);
      return local(front(y,z)-1.8,y,z);
    });
    place(CreateTube(prefix+'prešitie · '+sign+' / '+i,{path,radius:.0015,tessellation:6},scene),thread);
  }
}

/** Authoritative chair and ottoman geometry, also read by the native exporter. */
export function buildReadingChair(scene:Scene,anisotropy:number,finish:Finish) {
  const texture=(file:string,repeat:number,gammaSpace=true)=>{
    const map=new Texture('/assets/textures/'+file+'.jpg',scene,false,false,Texture.TRILINEAR_SAMPLINGMODE);
    map.uScale=map.vScale=repeat;
    map.anisotropicFilteringLevel=anisotropy;
    map.gammaSpace=gammaSpace;
    return map;
  };
  const weave=texture('living-boucle-ecru-albedo',2.5);
  const relief=texture('boucle-taupe-normal',2.5,false);
  relief.level=.13;
  const fabric=(name:string,brightness:number)=>{
    const m=new PBRMaterial(prefix+name,scene);
    m.albedoTexture=weave;
    m.bumpTexture=relief;
    // Neutralise the scanned ecru weave to a cool, pale dove grey.
    m.albedoColor=new Color3(1,1.16,1.5).scale(brightness);
    m.roughness=.92;m.metallic=0;
    m.sheen.isEnabled=true;m.sheen.intensity=.12;m.sheen.color=Color3.White();m.sheen.roughness=.9;
    return m;
  };
  const cloth=fabric('látka',1);
  const seam=fabric('lem',.77);
  const thread=fabric('prešitie',.54);
  const oak=new PBRMaterial(prefix+'drevo',scene);
  oak.albedoTexture=texture('living-natural-oak-albedo',.8);
  oak.albedoColor=Color3.White();
  oak.roughness=.69;oak.metallic=0;

  const item=(spec:Item,id:string)=>{
    const {centerXmm:x,centerYmm:y,widthMm:w,depthMm:d}=spec;
    const place=(mesh:Mesh,material:PBRMaterial)=>{
      mesh.position.set(sceneXM(x),0,sceneZM(y));
      mesh.rotation.y=furnitureYaw(spec);
      finish(mesh,material);
    };
    const pad=(label:string,profile:Profile,power:number,thickness:number,welt?:number)=>{
      const {mesh,piping}=cushion(scene,id+label,profile,power,thickness,welt);
      place(mesh,cloth);
      if(piping)place(CreateTube(id+'lem · '+label,{path:piping,radius:.0021,tessellation:8},scene),seam);
    };
    // Square tapered feet with a curved waist and an outward sweep at floor level.
    const chair=spec===armchair;
    for(const [i,[sx,sy]] of [[-1,-1],[-1,1],[1,-1],[1,1]].entries()){
      const {mesh}=cushion(scene,id+'drevená noha '+(i+1),(a,b,c)=>{
        const t=(c+1)/2;
        const waist=14+17*t*t;
        const sweep=16*(1-t)-13*Math.sin(t*Math.PI);
        return local(sx*(d/2-(chair?109:71)+sweep)+a*waist,
          sy*(w/2-(chair?171:72)+sweep*.65)+b*waist,t*(chair?139:114));
      },7,10);
      place(mesh,oak);
    }
    return {place,pad};
  };

  const {pad,place}=item(armchair,prefix);
  const {widthMm:w,depthMm:d,heightMm:h,seatHeightMm:seat}=armchair;
  const half=d/2;
  pad('čalúnená základňa',(a,b,c)=>local(-27+(half-35)*a,325*b,211+99*c),9,7);
  pad('sedák',(a,b,c)=>local(-152+(half-152)*a,265*b,seat-76+76*c),6,4.5);
  // A reclining upholstered shell carries the lower quilted panel.
  pad('operadlo',(a,b,c)=>local(half-(1-c)*(139-32*b),271*a,
    117+(h-117)*(1+b)/2-12*a*a),7,5);
  pad('hlavová opierka',(a,b,c)=>local(273+44*b+82*c-25*a*a,259*a,
    679+(h-679)*(1+b)/2-12*a*a),6,4);
  for(const [i,sign] of [-1,1].entries()){
    // The upper return cups the head. The arms stay narrow at seat level,
    // then open into broad, rolled tops on each side.
    pad('krídlo '+(i+1),(a,b,c)=>local(171+215*a+40*c,sign*(284-31*a+8*c)+53*b,
      485+(h-485)*(c+1)/2-8*a*a),4,5,24);
    pad('podrúčka '+(i+1),(a,b,c)=>{
      const t=(b+1)/2;
      const outside=325+22*(1-smooth(t/.46))+(w/2-325)*smooth((t-.52)/.29);
      const inside=228+18*t;
      return local(-72+372*c,sign*(outside+inside)/2+a*(outside-inside)/2,114+549*t-12*c);
    },6,7,8);
  }
  quilt(scene,place,cloth,thread);

  const stool=item(footstool,stoolPrefix);
  const {depthMm:depth,widthMm:width,heightMm:height}=footstool;
  stool.pad('čalúnená základňa',(a,b,c)=>local((depth/2-7)*a,(width/2-7)*b,183+93*c),10,9);
  stool.pad('sedák',(a,b,c)=>local(depth*a/2,width*b/2,height-72+72*c),9,6,9);
}
