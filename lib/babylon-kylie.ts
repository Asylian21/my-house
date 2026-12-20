import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { kylieGeometry } from './kylie-geometry';
import { KYLIE, kyliePlan } from './kylie-xtra';
import { sceneXM, sceneZM, MM_TO_M } from './twin-render-frame';
import type { CornerStove } from './twin-interior-baseline';

// Three different flame profiles packed into the same phase intervals as
// the native flame atlas. No image download or per-frame CPU texture update.
function fireTexture(scene:Scene){
  const n=128, bytes=new Uint8Array(6*n*n*4);
  for(let i=0;i<3;i++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n, v=y/n, index=(y*6*n+2*i*n+x)*4;
    let heat=0;
    for(let j=0;j<7;j++){
      const phase=i*37+j*4.73;
      const t=v/(.72+.24*Math.cos(phase));
      if(t>=1)continue;
      const drift=.055*Math.sin(t*7+phase)+.032*Math.sin(t*14.2+phase)+.008*Math.sin(t*38-phase);
      const dx=(u-(.2+.1*j+drift))/(.094*(1-t*t)+.002);
      heat+=Math.exp(-dx*dx)*Math.min(1,(1-t)*5)*(.62+.26*Math.cos(t*7.5+phase));
    }
    const a=Math.min(1,heat*1.7)*Math.min(1,v*16);
    bytes.set([255,Math.min(240,62+heat*135),Math.min(160,6+heat**2*53),a*255],index);
  }
  const texture=RawTexture.CreateRGBATexture(bytes,n*6,n,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);
  texture.name='Kylie · oheň';
  texture.hasAlpha=true;
  return texture;
}

function finishes(scene:Scene){
  function surface(key:string,hex:string,roughness:number,metallic=0){
    const material=new PBRMaterial('real-interior-kylie-'+key,scene);
    material.albedoColor=Color3.FromHexString(hex).toLinearSpace();
    material.roughness=roughness;
    material.metallic=metallic;
    return material;
  }
  function glass(key:string,alpha:number){
    const m=surface(key,'#57605f',.09);
    m.alpha=alpha;
    m.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHABLEND;
    m.useSpecularOverAlpha=true;
    m.indexOfRefraction=1.48;
    m.environmentIntensity=.48;
    return m;
  }
  const floorGlass=glass('floor-glass',.105);
  // A broad, soft reflection keeps the floor below the plate legible.
  floorGlass.roughness=.32;
  floorGlass.useRadianceOverAlpha=false;
  floorGlass.useSpecularOverAlpha=false;
  const oak=surface('oak','#fed6a5',.51);
  oak.albedoTexture=new Texture('/assets/textures/oak-veneer-albedo.jpg',scene,false,false);
  const flame=surface('fire','#ffffff',.9);
  flame.albedoTexture=fireTexture(scene);
  flame.useAlphaFromAlbedoTexture=true;
  flame.emissiveTexture=flame.albedoTexture;
  flame.emissiveColor.set(3.2,2.1,1.1);
  flame.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHABLEND;
  flame.disableLighting=true;
  flame.backFaceCulling=false;
  const chamber=surface('lining','#47332e',.86);
  chamber.emissiveColor.set(.067,.016,.004);
  const coal=surface('coals','#bb3d09',.94);
  coal.emissiveColor.set(1.7,.16,.01);
  const char=surface('logs','#532112',.93);
  char.emissiveColor.set(.041,.009,.002);
  char.albedoTexture=new Texture('/assets/textures/oak-veneer-albedo.jpg',scene,false,false);
  return new Map(Object.entries({
    iron:surface('iron','#61605e',.54,.22), cast:surface('cast','#454546',.49,.32),
    edge:surface('steel','#292a2b',.4,.4), dark:surface('seams','#151618',.63,.18),
    invisible:surface('guard','#000000',1), glass:glass('fireplace-glass',.17),
    clear:floorGlass, oak, flame, chamber, coal, char,
  }));
}

export function buildKylie(scene:Scene,stove:CornerStove,
  finish:(mesh:Mesh,material:PBRMaterial,guard:boolean,shadow:boolean)=>void){
  const materials=finishes(scene);
  const fireSurfaces:Mesh[]=[];
  for(const [key,part] of Object.entries(kylieGeometry())){
    const guard=key==='Guard';
    const name=key==='Hearth'?'FIREPLACE-HEARTH':stove.id;
    const mesh=new Mesh(name+' · '+key.toUpperCase()+' · '+part.label,scene);
    const data=new VertexData();
    const xyz=part.vertices.flatMap(([x,d,h])=>{
      const pos=kyliePlan(x,d);
      return [sceneXM(pos.x),(h+KYLIE.hearth.thickness)*MM_TO_M,sceneZM(pos.y)];
    });
    const normals:number[]=[];
    VertexData.ComputeNormals(xyz,part.indices,normals);
    data.positions=xyz;
    data.normals=normals;
    data.indices=part.indices;
    data.uvs=part.uvs.flat();
    if(key==='Flames'){
      data.uvs=part.uvs.flatMap(([u,v])=>[(u%6)/6,v]);
      mesh.alphaIndex=1;
    }
    if(key==='Glass')mesh.alphaIndex=2;
    data.applyToMesh(mesh);
    mesh.metadata={designSourceId:stove.sourceId,fireplaceShape:stove.shape,kyliePart:key,
      planProjection:key==='Lid'?'TRIANGLE_SILHOUETTE':undefined,
      insideFirebox:['Chamber','Logs','Embers','Flames'].includes(key),walkCollisionOnly:guard};
    const material=materials.get(part.finish);
    if(!material)throw new Error('Unspecified stove finish '+part.finish);
    finish(mesh,material,guard,!guard&&!['Glass','Flames','Hearth'].includes(key));
    if(guard)mesh.isVisible=false;
    if(['Chamber','Grate','Logs','Rim','Lower','Handle','Dial'].includes(key))fireSurfaces.push(mesh);
  }
  const at=kyliePlan(0,650);
  const light=new PointLight(stove.id+' · FIRE-LIGHT · teplé svetlo ohniska',
    new Vector3(sceneXM(at.x),.69,sceneZM(at.y)),scene);
  light.diffuse=Color3.FromHexString('#ff984b');
  // Keep the fire spill local. Vinyl and the glass floor plate would
  // otherwise reflect the point emitter as a bright white disc.
  light.includedOnlyMeshes=fireSurfaces;
  light.specular=Color3.Black();
  light.intensity=.42;
  light.range=2.65;
}
