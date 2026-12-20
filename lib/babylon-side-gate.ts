import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure';
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { hingedDoorActorDisplacement, hingedDoorSweepIsClear, type AnimatedDoorRegistration } from './babylon-doors';
import { SIDE_GATE_LEAF, SITE_FENCE, rotateSideGatePoint, type Point2Mm } from './twin-active-site';
import { sceneXM, sceneZM, MM_TO_M as mm } from './twin-render-frame';

const world=(p:Point2Mm)=>({x:sceneXM(p.x),z:sceneZM(p.y)});

/** Separate the moving metalwork from the two fixed supports. Gate-local
 * X runs from hinge to latch. Offset the leaf back to the fence axis. */
export function createSideGate(scene:Scene) {
  const {startMm,endMm,hingeMm,widthMm:w,openingDeg,swingSign}=SIDE_GATE_LEAF;
  const {id,leafHeightMm:h,leafBottomMm:bottom,leafDepthMm:d,hingeInsetMm:inset}=SITE_FENCE.sidePedestrianGate;
  const pivot=world(hingeMm),tip=world(endMm);
  const angle=Math.atan2(endMm.y-startMm.y,endMm.x-startMm.x);
  const travel=swingSign*openingDeg*Math.PI/180;
  const hinge=new TransformNode('Bočná bránka · záves',scene);
  hinge.position.set(pivot.x,0,pivot.z);
  hinge.rotation.y=angle;
  const body:Mesh[]=[],handles:Mesh[]=[];
  function part(mesh:Mesh,x:number,z:number,offset:number,metal=false){
    mesh.parent=hinge;
    mesh.position.set(x*mm,z*mm,(swingSign*inset+offset)*mm);
    mesh.metadata={entityId:id,doorId:id,doorMotion:'HINGED',dynamicCameraOccluder:true};
    mesh.receiveShadows=true;
    (metal?handles:body).push(mesh);
    return mesh;
  }
  const panel=part(CreateBox('Bočná bránka · plná výplň RAL 7016',
    {width:w*mm,height:h*mm,depth:d*mm},scene),w/2,bottom+h/2,0);
  panel.checkCollisions=true;
  // Shallow inset lines on both faces continue the finish of the side fence.
  for(const side of [-1,1]){
    for(const z of [bottom+53,bottom+h-53]){
      part(CreateBox('Bočná bránka · rám',{width:w*mm,height:.012,depth:.004},scene),w/2,z,side*(d/2+2));
    }
    const handleX=w/2+380;
    part(CreateCylinder('Bočná bránka · nerezové madlo',{diameter:.026,height:.3,tessellation:24},scene),handleX,1020,side*69,true);
    for(const z of [900,1140]){
      const stud=part(CreateCylinder('Bočná bránka · úchyt',{diameter:.0172,height:.043,tessellation:16},scene),handleX,z,side*47.5,true);
      stud.rotation.x=Math.PI/2;
    }
  }
  const target=(progress:number)=>world(rotateSideGatePoint({
    x:(startMm.x+endMm.x)/2,y:(startMm.y+endMm.y)/2,
  },progress*openingDeg));
  const door:AnimatedDoorRegistration={
    id,label:'Bočná bránka pri technickej miestnosti',kind:'HINGED',
    interactionPoint:target(0),interactionPointAt:target,
    apply(progress){
      hinge.rotation.y=angle+travel*progress;
      hinge.computeWorldMatrix(true);
      for(const mesh of hinge.getChildMeshes())mesh.computeWorldMatrix(true);
    },
    canOpen:(actor,p=0)=>hingedDoorSweepIsClear(actor,pivot,tip,travel,d*mm,p,1),
    canClose:(actor,p=1)=>hingedDoorSweepIsClear(actor,pivot,tip,travel,d*mm,p,0),
    actorDisplacement:(actor,p)=>hingedDoorActorDisplacement(actor,pivot,tip,travel,p,d*mm),
  };
  return {body,handles,door,panel};
}
