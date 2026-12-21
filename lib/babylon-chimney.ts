import type { PointLight } from "@babylonjs/core/Lights/pointLight";
import type { Scene } from "@babylonjs/core/scene";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { K1, k1Masonry } from "./kylie-masonry";
import { kylieFootprint } from "./kylie-xtra";
import { MM_TO_M, sceneXM, sceneZM } from "./twin-render-frame";
import { ACTIVE_DESIGN, type TwinDesignSelection } from "./twin-design-selection";
import { LIVING_LAYOUTS } from "./twin-living-layouts";

export type ChimneyView = "stove" | "terrace" | "roof";

/** Only the dedicated comparison uses the current shell in the archive. */
export function chimneyMode(options:Partial<TwinDesignSelection> & {archive?:boolean;chimneyStudy?:boolean}) {
  if (options.archive || options.heatingLayout!==ACTIVE_DESIGN.heatingLayout ||
    options.livingLayout!==ACTIVE_DESIGN.livingLayout) return null;
  return options.chimneyStudy ? "comparison" : "masonry";
}

/** Test the destination, including the full plaster return to the window. */
export function blocksChimneyChange(x:number,z:number,masonry:boolean) {
  const dz=masonry ? K1.stoveTravel*MM_TO_M : 0;
  const overlaps=(x0:number,z0:number,x1:number,z1:number)=>
    Math.hypot(Math.max(0,x0-x,x-x1),Math.max(0,z0-z,z-z1))<.24;
  const {x0,y0,x1,y1}=kylieFootprint;
  const {shaft,finish,terrace}=K1;
  const rear=shaft.y-shaft.width/2;
  return overlaps(sceneXM(x0),sceneZM(y1)+dz,sceneXM(x1),sceneZM(y0)+dz) ||
    (masonry && overlaps((terrace.window-finish.width)*MM_TO_M,rear*MM_TO_M,
      terrace.window*MM_TO_M,(rear+finish.depth)*MM_TO_M));
}

const finishes:Record<string,[string,number,number]>={
  plaster:["#f2eee5",.87,0], iron:["#39383a",.61,.21], black:["#1f2021",.45,.34],
  graphite:["#45484b",.48,.29], zinc:["#737774",.51,.63], steel:["#a8a9a7",.38,.67],
};

/** Start on K1. The archived comparison can restore the straight outlet
 * without moving the camera, losing the fire or leaving a stale collider. */
export function createChimneyStudy(scene:Scene,castShadow:(mesh:Mesh)=>void,wall?:PBRMaterial){
  const vertical=scene.meshes.filter(m=>m.metadata?.entityId===LIVING_LAYOUTS.B.stove.flue.id ||
    ["Throat","Collar"].includes(m.metadata?.kyliePart));
  const stove=scene.meshes
    .filter(m=>m.metadata?.kyliePart && !vertical.includes(m))
    .map(mesh=>({mesh,z:mesh.position.z}));
  const light=scene.lights.find(l=>l.name.startsWith(LIVING_LAYOUTS.B.stove.id+" · FIRE-LIGHT")) as PointLight|undefined;
  const initialLightZ=light?.position.z??0;
  const materials=new Map<string,PBRMaterial>();
  if(wall)materials.set("plaster",wall);
  for(const mesh of [...vertical,...stove.map(part=>part.mesh)])mesh.metadata.liveChimney=true;
  const masonry:AbstractMesh[]=[],moving:Mesh[]=[];
  let showMasonry=false, open=false, fraction=0;
  const [hx,hy,hz]=K1.hatch.pivot;
  for(const [key,part] of Object.entries(k1Masonry())){
    const hinged=key==="Leaf" || key==="Latch";
    const mesh=new Mesh("K1 · "+part.label,scene);
    const data=new VertexData();
    const [dx,dy,dz]=hinged?[hx,hy,hz]:[0,0,0];
    const positions=part.vertices.flatMap(([x,y,z])=>
      [(x-dx)*MM_TO_M,(z-dz)*MM_TO_M,(y-dy)*MM_TO_M]);
    const normals:number[]=[];
    VertexData.ComputeNormals(positions,part.indices,normals);
    data.positions=positions;
    data.indices=part.indices;
    data.normals=normals;
    data.uvs=part.uvs.flat();
    data.applyToMesh(mesh);
    let material=materials.get(part.finish);
    if(!material){
      const [color,roughness,metallic]=finishes[part.finish];
      material=new PBRMaterial("K1 · "+part.finish,scene);
      material.albedoColor=Color3.FromHexString(color);
      material.roughness=roughness;
      material.metallic=metallic;
      materials.set(part.finish,material);
    }
    mesh.material=material;
    mesh.metadata={chimneyPart:key,liveChimney:true};
    mesh.isPickable=false;
    mesh.receiveShadows=true;
    mesh.checkCollisions=key==="Chase";
    mesh.setEnabled(false);
    if(hinged){
      mesh.position.set(hx*MM_TO_M,hz*MM_TO_M,hy*MM_TO_M);
      moving.push(mesh);
    }
    castShadow(mesh);
    masonry.push(mesh);
  }
  const rotate=()=>{
    // Native Z is Babylon Y. The outward swing is positive in this frame.
    for(const mesh of moving)
      mesh.rotation.y=-K1.hatch.swing*Math.PI/180*fraction*fraction*(3-2*fraction);
  };
  scene.onBeforeRenderObservable.add(()=>{
    if(!showMasonry || fraction===Number(open))return;
    const step=Math.min(60,scene.getEngine().getDeltaTime())/550;
    fraction=open?Math.min(1,fraction+step):Math.max(0,fraction-step);
    rotate();
  });
  const study={
    get masonry(){return showMasonry},
    get cleanoutOpen(){return open},
    sync(visible:boolean){
      for(const mesh of vertical)mesh.setEnabled(visible && !showMasonry);
      for(const mesh of masonry)mesh.setEnabled(visible && showMasonry);
    },
    select(useMasonry:boolean,doorOpen:boolean){
      if(showMasonry!==useMasonry){
        const dz=useMasonry ? K1.stoveTravel*MM_TO_M : 0;
        for(const {mesh,z} of stove){
          mesh.unfreezeWorldMatrix();
          mesh.position.z=z+dz;
          mesh.computeWorldMatrix(true);
        }
        if(light)light.position.z=initialLightZ+dz;
      }
      showMasonry=useMasonry;
      open=showMasonry && doorOpen;
      if(!showMasonry || typeof window==="undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches){
        fraction=Number(open);
        rotate();
      }
    },
  };
  study.select(true,false);
  study.sync(true);
  return study;
}
