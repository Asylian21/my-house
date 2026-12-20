import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { CHOPPING_BLOCK } from './twin-active-site';
import { MM_TO_M, sceneXM, sceneZM } from './twin-render-frame';

const finishes = {
  bark: ['#583725', .98, 0], ridge: ['#775135', .96, 0], split: ['#362417', .98, 0],
  sapwood: ['#e5bf86', .87, 0], heart: ['#ca955e', .89, 0], grain: ['#ac7240', .9, 0],
  ash: ['#dfa059', .54, 0], grip: ['#a45929', .62, 0], iron: ['#394149', .44, .68],
  edge: ['#c4cbd0', .3, .8],
} as const;
type Finish = keyof typeof finishes;
const up = new Vector3(0,1,0);
const pt = (x:number,y:number,z:number) => new Vector3(x,y,z);
const mm = MM_TO_M;

// Millimetres in a local Y-up frame. The same batched meshes go to Unreal.
export function createChoppingBlock(scene: Scene) {
  const block = CHOPPING_BLOCK;
  const { centerMm, baseMm, diameterMm, heightMm:h, axeLengthMm, axeYawDeg, axeLiftDeg } = block;
  const buckets = new Map<Finish, {positions:number[]; indices:number[]}>();
  function face(id:Finish, pts:Vector3[], outward:Vector3) {
    const group = buckets.get(id) ?? {positions:[], indices:[]};
    buckets.set(id,group);
    const start = group.positions.length / 3;
    const [a,b,c]=pts;
    const flip = Vector3.Dot(Vector3.Cross(c.subtract(a),b.subtract(a)),outward)<0;
    for(const v of pts) group.positions.push(v.x*mm,v.y*mm,v.z*mm);
    for(let i=2;i<pts.length;i++) group.indices.push(start,start+i-(flip?0:1),start+i-(flip?1:0));
  }
  const tau = 2*Math.PI;
  const n = 88, radius=diameterMm/2;
  const perimeter = Array.from({length:n},(_,i)=>{
    const a=tau*i/n, r=radius-10+5*Math.sin(5*a)+4*Math.cos(3*a);
    const x=Math.cos(a), z=Math.sin(a);
    const bark = Math.sin(i*14)<-.4 ? -12 : 1+5*Math.sin(i*17);
    return {x,z,r,bark};
  });
  // Broken ridges, small flares at the roots and an irregular bark rim.
  const sides=[0,.18,.38,.54,.73,.87,1].map(t=>perimeter.map(({x,z,r,bark},i)=>{
    const d=r+bark+(1-t)**5*(9+8*Math.cos(i*.47)) - 4*Math.sin(t*i);
    const ripple=Math.sin(6*t+i*.7)*4;
    return pt(d*x+5*(t-1)-ripple*z,h*t,d*z+ripple*x);
  }));
  function join(a:Vector3[], b:Vector3[], finish:Finish|((i:number)=>Finish), normal:(i:number)=>Vector3) {
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      face(typeof finish==='string'?finish:finish(i),[a[i],a[j],b[j],b[i]],normal(i));
    }
  }
  for(let k=1;k<sides.length;k++) join(sides[k-1],sides[k],
    i=>perimeter[i].bark<0?'split':Math.sin(i*28+k*.71)>.3?'ridge':'bark', i=>pt(perimeter[i].x,0,perimeter[i].z));
  const pith=pt(-14,h,11);
  const cut=(s:number)=>perimeter.map(({x,z,r})=>Vector3.Lerp(pith,pt(x*(r-23),h,z*(r-23)),s));
  let outer=cut(1);
  join(sides[sides.length-1],outer,i=>i%3===0?'bark':'ridge',()=>up);
  for(const s of [.89,.78,.70,.58,.51,.38,.27,.15]){
    const band=cut(s),inner=cut(s-.014);
    join(outer,band,s>=.78?'sapwood':'heart',()=>up);
    join(band,inner,'grain',()=>up);
    outer=inner;
  }
  for(let i=0;i<n;i++)face('heart',[pith,outer[i],outer[(i+1)%n]],up);
  for(const [i,length] of [[6,.66],[18,.41],[29,.76],[45,.48],[61,.64]]){
    const at=(index:number,s:number)=>cut(s)[index].add(pt(0,.45,0));
    const a=at(i,1),b=at(i+1,(1+length)/2),c=at(i,length);
    face('split',[a,b,b.add(pt(4,0,5)),a.add(pt(7,0,8))],up);
    face('split',[b,c,b.add(pt(4,0,5))],up);
  }

  // The toe of the curved bevel bites into the end grain. Forged cheeks
  // taper into the eye and widen again at the flat poll.
  const tilt=axeLiftDeg*Math.PI/180, cos=Math.cos(tilt), sin=Math.sin(tilt);
  const axe=(along:number,above:number,z:number)=>pt(
    along*cos-above*sin, h+115+along*sin+above*cos, z);
  const sections=[
    [-137,78,1.4],[-109,72,8],[-102,69,9],[-65,42,16],[-24,32,23],
    [16,34,26],[28,22,23],[50,22,22],[54,18,19],
  ];
  const head=sections.map(([y,w,d],k)=>Array.from({length:16},(_,i)=>{
    const a=tau*i/16;
    const curve=(u:number)=>Math.sign(u)*Math.abs(u)**.44;
    const x=curve(Math.cos(a));
    // The cutting edge runs in the plane of the haft. A slight beard
    // extends toward the grip while the opposite toe is buried in the cut.
    return axe(w*x+(k<3?9:0),y+(k<3?11*x*x:0),d*curve(Math.sin(a)));
  }));
  for(let i=1;i<head.length;i++)join(head[i-1],head[i],i===1?'edge':'iron',j=>{
    const a=tau*(j+.5)/16;
    return pt(Math.cos(a)*cos,Math.cos(a)*sin,Math.sin(a));
  });
  face('edge',head[0],pt(sin,-cos,0));
  face('iron',head[head.length-1],pt(-sin,cos,0));

  // Oval ash haft with a palm swell, darker oiled heel and an exposed wedge.
  const stations=[
    [-40,0,15,10],[-36,0,19,13],[25,0,20,14],[68,1,22,15],[119,1,18,14],
    [230,-5,16,13],[355,-10,17,14],[417,-10,18,15],[488,-6,20,16],
    [536,0,21,17],[559,-3,27,19],[570,-5,23,16],
  ];
  const handle=stations.map(([x,y,ry,rz])=>Array.from({length:16},(_,i)=>{
    const a=tau*i/16;
    return axe(x*axeLengthMm/570,y+ry*Math.cos(a),rz*Math.sin(a));
  }));
  for(let i=1;i<handle.length;i++)join(handle[i-1],handle[i],i>7?'grip':'ash',j=>{
    const a=tau*(j+.5)/16;
    return pt(-sin*Math.cos(a),cos*Math.cos(a),Math.sin(a));
  });
  face('sapwood',handle[0],pt(-cos,-sin,0));
  face('heart',handle[handle.length-1],pt(cos,sin,0));
  face('iron',[-12,12].flatMap(y=>(y<0?[-2,2]:[2,-2]).map(z=>axe(-41,y,z))),pt(-cos,-sin,0));

  const parts=Array.from(buckets,([id,{positions,indices}])=>{
    const [color,roughness,metallic]=finishes[id];
    const mesh=new Mesh(block.label+' · '+id,scene);
    const data=new VertexData(), normals:number[]=[];
    VertexData.ComputeNormals(positions,indices,normals);
    data.positions=positions;
    data.indices=indices;
    data.normals=normals;
    data.applyToMesh(mesh);
    const mat=new PBRMaterial(mesh.name,scene);
    mat.albedoColor=Color3.FromHexString(color).toLinearSpace();
    mat.roughness=roughness;
    mat.metallic=metallic;
    mesh.material=mat;
    mesh.receiveShadows=true;
    mesh.position.set(sceneXM(centerMm.x),baseMm*mm,sceneZM(centerMm.y));
    mesh.rotation.y=axeYawDeg*Math.PI/180;
    return mesh;
  });
  const collider=CreateCylinder(block.label+' · kolízia',{diameter:diameterMm*mm,height:h*mm,tessellation:24},scene);
  collider.position.set(sceneXM(centerMm.x),(baseMm+h/2)*mm,sceneZM(centerMm.y));
  collider.isVisible=false;
  collider.isPickable=false;
  collider.checkCollisions=true;
  const reach=axeLengthMm*cos*mm, yaw=axeYawDeg*Math.PI/180;
  const handleCollider=CreateBox(block.label+' · porisko',{
    width:reach*.62,height:.25,depth:.06,
  },scene);
  handleCollider.rotation.y=yaw;
  handleCollider.position.set(sceneXM(centerMm.x)+reach*.7*Math.cos(yaw),
    (baseMm+h)*mm+.29,sceneZM(centerMm.y)-reach*.7*Math.sin(yaw));
  handleCollider.isVisible=false;
  handleCollider.isPickable=false;
  handleCollider.checkCollisions=true;
  return {parts,collider,handleCollider};
}
