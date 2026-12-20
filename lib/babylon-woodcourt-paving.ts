import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { SITE_SURFACES, WOODCOURT_PAVING } from './twin-active-site';
import { MM_TO_M as mm, sceneXM, sceneZM } from './twin-render-frame';

// Large concrete units on a continuous bed. The 4 mm joints stop just below
// the faces so neither grass nor daylight can show between adjacent flags.
export function createWoodcourtPaving(scene:Scene) {
  const {x0,y0,x1,y1,topMm,columns,rows}=WOODCOURT_PAVING;
  const dx=(x1-x0)/columns,dy=(y1-y0)/rows;
  // Meet the sloping entrance at the walkable edge. Keep the rack's feet level.
  const approachX=SITE_SURFACES.sideEntryApproach.polygonMm.map(p=>p.x);
  const approachSpan=Math.max(...approachX)-Math.min(...approachX);
  function box(x:number,y:number,width:number,depth:number,top:number,h:number,graded:boolean) {
    const mesh=CreateBox('Drevník · betónová dlažba',{width:width*mm,depth:depth*mm,height:h*mm},scene);
    if(graded){
      const xyz=mesh.getVerticesData('position')!;
      for(let k=0;k<xyz.length;k+=3)if(xyz[k+2]<0){
        const edgeX=x+xyz[k]/mm;
        const pathTop=-15-95*(edgeX-Math.min(...approachX))/approachSpan;
        xyz[k+1]+=Math.max(0,pathTop-topMm)*mm;
      }
      mesh.setVerticesData('position',xyz);
      mesh.createNormals(false);
    }
    mesh.position.set(sceneXM(x),(top-h/2)*mm,sceneZM(y));
    return mesh;
  }
  const groups:Mesh[][]=[[],[],[],[]];
  for(let i=0;i<columns;i++) for(let j=0;j<rows;j++){
    const tone=1+((i*5+j*7+Math.floor(j/2))%3);
    // Use the same row for the bed and its inset slab. Dividing the run into
    // seven parts can put a computed edge just below the exact 2 mm inset.
    const graded=j===rows-1 && i<columns-1;
    groups[0].push(box(x0+dx*(i+.5),y0+dy*(j+.5),dx,dy,topMm-2,58,graded));
    groups[tone].push(box(x0+dx*(i+.5),y0+dy*(j+.5),dx-4,dy-4,topMm,4,graded));
  }
  return groups.map((group,i)=>{
    const mesh=group.length===1 ? group[0] : Mesh.MergeMeshes(group,true)!;
    mesh.name=i===0?'Drevník · škáry':'Drevník · betónová dlažba '+i;
    const finish=new PBRMaterial(mesh.name,scene);
    finish.albedoColor=Color3.FromHexString(['#817d75','#bcb7ad','#c1bbb1','#b9b5ad'][i]).toLinearSpace();
    finish.roughness=.91;
    finish.metallic=0;
    mesh.material=finish;
    mesh.receiveShadows=true;
    mesh.isPickable=false;
    return mesh;
  });
}
