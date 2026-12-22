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
import { INTERIOR_ROOMS, KITCHEN_BEARING_WALL, type RectMm } from './twin-interior';
import { MM_TO_M as mm, sceneXM, sceneZM } from './twin-render-frame';

type Finish = (mesh: Mesh, material: PBRMaterial) => void;
const point = ([x,y,z]: number[]) => new Vector3(sceneXM(x), z*mm, sceneZM(y));
const utility = INTERIOR_ROOMS.find(room => room.id === 'ROOM-1-07')!;
export type Exhaust = typeof mainExhaust;
type Duct = Pick<Exhaust,'axisMm'|'diameterMm'|'bendRadiusMm'>;
type Terminal = Duct & Pick<Exhaust,'terminalWidthMm'|'terminalHeightMm'|'terminalDepthMm'>;
type Hole = {along:number; elevation:number; radius:number; slope?:number};
const fall = (a:number[],b:number[],axis:0|1) => (at:number) =>
  a[2]+(b[2]-a[2])*(at-a[axis])/(b[axis]-a[axis]);
const vertex = (x:number,y:number) => new Vector3(x*mm,0,y*mm);
const rectangle = (width:number,height:number) => [
  vertex(-width/2,-height/2),vertex(width/2,-height/2),
  vertex(width/2,height/2),vertex(-width/2,height/2),
];
const aperture = (x:number,y:number,rx:number,ry=rx) => Array.from({length:48},(_,i) => {
  const angle = -Math.PI*2*i/48;
  return vertex(x+rx*Math.cos(angle),y+ry*Math.sin(angle));
});

/** The bathroom has two ceiling panels. Drill only the one under its valve. */
export function ceilingExhaustOpening(scene:Scene,name:string,roomId:string,r:RectMm,ceiling:number,depth:number) {
  const branch=roomId==='ROOM-1-06'?sanitary.wc:roomId==='ROOM-1-05'?sanitary.bath:null;
  if(!branch) return null;
  const [x,y]=branch.axisMm[0];
  if(x<=r.x0||x>=r.x1||y<=r.y0||y>=r.y1) return null;
  const cx=(r.x0+r.x1)/2,cy=(r.y0+r.y1)/2;
  const shape=rectangle(r.x1-r.x0,r.y1-r.y0);
  const holes=[aperture(x-cx,cy-y,branch.diameterMm/2+6)];
  const mesh=ExtrudePolygon(name,{shape,holes,depth:depth*mm,sideOrientation:Mesh.DOUBLESIDE},scene,earcut);
  mesh.position.copyFrom(point([cx,cy,ceiling+depth]));
  return mesh;
}

function airRoute(exhaust:Exhaust) {
  // The R18 cabinet conceals an extra lateral elbow. Select the segment
  // actually crossing the kitchen wall, independently of the attic bends.
  const [outlet]=exhaust.axisMm;
  const i=exhaust.axisMm.findIndex(p=>p[1]<=KITCHEN_BEARING_WALL.y0);
  const across=exhaust.axisMm[i-1],behind=exhaust.axisMm[i];
  const [turn,terminal]=exhaust.axisMm.slice(-2);
  const slope=(behind[2]-across[2])/(behind[1]-across[1]);
  const kitchenHeight=fall(across,behind,1);
  const utilityHeight=fall(turn,terminal,0);
  return {outlet,across,turn,terminal,slope,kitchenHeight,utilityHeight};
}

/** Leave room for the elbows behind the removable cabinet fronts. */
export function exhaustChase(exhaust=mainExhaust) {
  const {outlet,across,slope,kitchenHeight}=airRoute(exhaust);
  const clearance=exhaust.diameterMm/2+20;
  const wallZ=kitchenHeight(KITCHEN_BEARING_WALL.y1);
  return {x0:outlet[0]-clearance, x1:across[0]+clearance,
    y0:KITCHEN_BEARING_WALL.y1, y1:across[1]+clearance,
    top:Math.max(across[2]+clearance,wallZ+clearance*Math.hypot(1,slope))};
}

export function carriesKitchenExhaust(x:number,y0:number,y1:number,z0:number,z1:number,exhaust=mainExhaust) {
  const {terminal}=airRoute(exhaust);
  return x===terminal[0] && y0<terminal[1] && y1>terminal[1] && z0<terminal[2] && z1>terminal[2];
}

/** Both wall sleeves allow for the small fall through the masonry and insulation. */
export function exhaustOpening(scene:Scene, name:string, r:RectMm, bottom:number, top:number, plane:'kitchen'|'east',exhaust=mainExhaust) {
  const {across,turn,slope,kitchenHeight,utilityHeight}=airRoute(exhaust);
  const east=plane==='east';
  return wallWithCircularOpenings(scene,name,r,bottom,top,plane,[{
    along: east ? turn[1] : across[0],
    slope: east ? 0 : slope,
    elevation: east ? utilityHeight((r.x0+r.x1)/2) : kitchenHeight((r.y0+r.y1)/2),
    radius: exhaust.diameterMm/2+8,
  }]);
}

/** Drill each facade layer for the outlets falling inside its own span. */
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
  const shape = rectangle(width,height);
  const holes = bores.map(({along,elevation,radius,slope=0})=>{
    const dx=along-(east?centerY:centerX);
    const dy=elevation-(bottom+top)/2;
    return aperture(dx,dy,radius,radius*Math.hypot(1,slope));
  });
  const depth = east ? r.x1-r.x0 : r.y1-r.y0;
  const faceUV = tileM ? Array.from({length:3},()=>new Vector4(0,0,width*mm/tileM,height*mm/tileM)) : undefined;
  const mesh = ExtrudePolygon(name, {shape, holes, depth:depth*mm, faceUV, sideOrientation:Mesh.DOUBLESIDE}, scene, earcut);
  // The tilted sleeve rises through the thickness of the bearing wall.
  // Local Y is extrusion depth (0 at the kitchen, -depth in the utility).
  // Move only the elliptical rim vertices, keeping all wall corners plumb.
  const slope=bores[0].slope;
  if(slope){
    const positions=mesh.getVerticesData('position')!;
    for(let i=0;i<positions.length;i+=3){
      if(Math.abs(positions[i])<(width/2-1)*mm) positions[i+2]+=(positions[i+1]+depth*mm/2)*slope;
    }
    mesh.setVerticesData('position',positions);
  }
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
function ductPath(exhaust:Duct) {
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
  const pipe=(label:string,duct:Duct,material:PBRMaterial,joint='spojka ')=>{
    const {path,joints}=ductPath(duct);
    const tube=CreateTube(name+label,{path,radius:diameter*mm/2,tessellation:48,
      sideOrientation:Mesh.DOUBLESIDE},scene);
    tube.metadata={diameterMm:diameter,bendRadiusMm:duct.bendRadiusMm};
    finish(tube,material);
    for(const [i,{center,dir}] of joints.entries()) band(joint+(i+1),center,dir,3.5,15,trim);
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
  const {outlet,turn,terminal,kitchenHeight,utilityHeight}=airRoute(exhaust);
  const zinc=finishMaterial(scene,'odsávač · pozinkovaný plech','#c4ced0',.38,.35);
  const trim=finishMaterial(scene,'odsávač · tmavší lem','#73848a',.43,.32);
  const dark=finishMaterial(scene,'odsávač · antracit','#353d41',.54,.22);
  const parts=ductParts(scene,finish,'KITCHEN-EXHAUST',exhaust.diameterMm,trim);
  const tube=parts.pipe('odťah digestora',exhaust,zinc);
  tube.metadata.model=exhaust.model;
  parts.band('hrdlo odsávača',point([outlet[0],outlet[1],outlet[2]+16]),Vector3.Up(),8,32,trim);

  // Only the archived utility study has exposed pipework and hangers.
  if(terminal[2]<utility.clearHeightMm) {
    for(const [side,y] of [['kuchyňa',KITCHEN_BEARING_WALL.y1],['technická',KITCHEN_BEARING_WALL.y0]] as const) {
      parts.rosette(side,[turn[0],y,kitchenHeight(y)]);
    }
    const wallX=utility.rectsMm[0].x1;
    parts.rosette('obvodová stena',[wallX,turn[1],utilityHeight(wallX)],true);
    for(const [i,t] of [.23,.83].entries()) {
      const x=turn[0]+t*(wallX-turn[0]);
      parts.hanger(i+1,[x,turn[1],utilityHeight(x)],Vector3.Right(),utility.clearHeightMm);
    }
  }
  parts.hood(exhaust,dark);
}

/** Only the slim valve faces show below the finished plasterboard. The
 * collection tee, inline fan and both changes of level are in the attic. */
export function buildSanitaryExhaust(scene:Scene,finish:Finish) {
  const {wc,bath:shower,common}=sanitary;
  const enamel=finishMaterial(scene,'odťah V2 · matný biely lak','#f6f5f1',.84);
  // Match the white plasterboard under the same downward-facing lighting.
  enamel.environmentIntensity=.35;
  enamel.emissiveColor=Color3.FromHexString('#94938f');
  const trim=finishMaterial(scene,'odťah V2 · objímky','#c4c6c5',.53,.22);
  const dark=finishMaterial(scene,'odťah V2 · antracit','#353d41',.54,.22);
  const intake=(prefix:string,branch:typeof wc,label:string)=>{
    const parts=ductParts(scene,finish,prefix,branch.diameterMm,trim);
    parts.pipe(label,branch,trim);
    const [x,y,z]=branch.axisMm[0];
    const rim=(branch.valveDiameterMm-branch.diameterMm)/2;
    const valve=(name:string,top:number,bottom:number,inset:number,m:PBRMaterial)=>
      parts.band(name,point([x,y,z-(top+bottom)/2]),Vector3.Up(),rim-inset,bottom-top,m,true);
    valve('príruba nasávania',0,2,0,enamel);
    valve('nasávacia štrbina',2,4,7,dark);
    const face=valve('nasávací tanier',4,branch.valveDepthMm,14,enamel);
    face.metadata={...face.metadata,flowM3h:branch.flowM3h,diameterMm:branch.diameterMm};
  };
  intake('WC-EXHAUST',wc,'odťah WC');
  intake('BATH-EXHAUST',shower,'odťah kúpeľne');

  const line=ductParts(scene,finish,'BATH-EXHAUST',common.diameterMm,trim);
  line.pipe('spoločné potrubie',common,trim,'spojka zberača ');
  const [tee,end]=common.axisMm;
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
  line.hood(common,dark);
}
