import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { buildBathroomFitout, buildInterior, buildLivingDiningFitout, buildLivingFireplace, buildLivingSkirting, buildOfficeComfort, buildOfficeSkirting, buildTechnicalHeatingFitout, buildWcFitout } from '../../lib/babylon-interior';
import { HEATING_MODELS, type HeatingModelId } from '../../lib/technical-design';
import { ARCHIVED_LIVING_DINING_FITOUT_B, LIVING_LAYOUTS, type LivingLayoutId } from '../../lib/twin-living-layouts';
import { SCENE_CENTER_MM } from '../../lib/twin-render-frame';
import { TwinSceneController } from '../../lib/babylon-scene';
import { buildKitchenDesign } from '../../lib/babylon-kitchen';
import { createChimneyStudy } from '../../lib/babylon-chimney';
import { K1 } from '../../lib/kylie-masonry';
import { K1_PLAN } from '../../lib/kylie-plan';
import { buildGarageSuperbVehicle } from '../../lib/babylon-garage-vehicle';
import { GARAGE_VEHICLE } from '../../lib/twin-garage';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure';
import { HOUSE } from '../../lib/twin-active-house';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import air from '../../lib/kitchen-air.json';

// One selectable plan footprint per branch. Using a convex hull here would
// fill the free space under each turn and falsely cover the doors.
function overhead(index:number,name:string,points:number[][],z0:number,z1:number,color:string) {
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  return {id:`mesh-${index}`,name,source:'interior',heatingLayout:'B-wall' as const,
    rect:{x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys)},
    z0,z1,polygon:points.map(([u,v])=>`${u},${-v}`).join(' '),color};
}

function kitchenAirProjections(index:number) {
  const {cooling:ac,exhaust}=air;
  const [[x,hy,hz]]=exhaust.axisMm, [wall,y,z]=exhaust.axisMm.at(-1)!;
  const high=Math.max(...exhaust.axisMm.map(p=>p[2]));
  const end=wall+exhaust.terminalDepthMm, w=exhaust.terminalWidthMm/2;
  const r=exhaust.diameterMm/2, left=ac.centerXmm-ac.widthMm/2, right=left+ac.widthMm;
  const back=ac.wallYmm, front=back+ac.depthMm;
  return [
    overhead(index,`KITCHEN-AIR · ${ac.model}`,[[left,back],[right,back],[right,front],[left,front]],
      ac.bottomMm,ac.bottomMm+ac.heightMm,'#DFE9EE'),
    overhead(index+1,`KITCHEN-EXHAUST · V1 · Digestor ${exhaust.model} · trasa na povale Ø${exhaust.diameterMm}`,
      [[x-r,hy+r],[x-r,y-r],[wall,y-r],[wall,y-w],[end,y-w],[end,y+w],[wall,y+w],[wall,y+r],[x+r,y+r],[x+r,hy+r]],
      hz,Math.max(high+r,z+exhaust.terminalHeightMm/2),'#ACCCC7'),
  ];
}

// Both V2 branches head towards lower Y. Join the projected duct sides to
// the larger visible valve rim, keeping the cardinal points for dimensioning.
function ceilingValve(branch:typeof air.sanitary.wc) {
  const [[x,y]]=branch.axisMm;
  const radius=branch.valveDiameterMm/2;
  const throat=Math.acos(branch.diameterMm/branch.valveDiameterMm);
  const angles=[-throat,-throat/2,...Array.from({length:17},(_,i)=>i*Math.PI/16),Math.PI+throat/2,Math.PI+throat];
  return angles.map(a=>[x+radius*Math.cos(a),y+radius*Math.sin(a)].map(v=>Math.round(v*100)/100));
}

function sanitaryProjections(index:number) {
  const {wc,bath,common}=air.sanitary;
  const [[wx,,wz],[,,wcTop]]=wc.axisMm;
  const [[,,bz],[,,bathTop]]=bath.axisMm;
  const [[x,y,z],[fanRunEnd,,fanRunZ]]=common.axisMm, [wall,,out]=common.axisMm.at(-1)!;
  const a=wc.diameterMm/2, b=bath.diameterMm/2, r=common.diameterMm/2;
  const end=wall+common.terminalDepthMm, w=common.terminalWidthMm/2;
  const l=common.fanCenterXmm-common.fanLengthMm/2, h=l+common.fanLengthMm, f=common.fanDiameterMm/2;
  const fanTop=z+(fanRunZ-z)*(l-x)/(fanRunEnd-x)+f;
  return [
    overhead(index,`WC-EXHAUST · V2 · Stropný ventil WC Ø${wc.valveDiameterMm} · vetva Ø${wc.diameterMm}`,
      [[wx-a,y-a],[x,y-a],[x,y+a],[wx+a,y+a],...ceilingValve(wc)],
      wz-wc.valveDepthMm,wcTop+a,'#E3E9EF'),
    overhead(index+1,`BATH-EXHAUST · V2 · Stropný ventil kúpeľne Ø${bath.valveDiameterMm} · vetva Ø${bath.diameterMm} · spoločný odťah Ø${common.diameterMm}`,
      [[x-b,y-r],[l,y-r],[l,y-f],[h,y-f],[h,y-r],[wall,y-r],[wall,y-w],
        [end,y-w],[end,y+w],[wall,y+w],[wall,y+r],[h,y+r],[h,y+f],[l,y+f],[l,y+r],[x+b,y+r],...ceilingValve(bath)],
      bz-bath.valveDepthMm,Math.round(Math.max(bathTop+b,fanTop,out+common.terminalHeightMm/2)*100)/100,'#E3E9EF'),
  ];
}

/** Interior meshes that belong to a living-room layout rather than to the shared model. */
export const LIVING_LAYOUT_MESH=/^(LIVING-103-(TV-WALL|SOFA-L|DINING)|FIREPLACE-STOVE)/;

/** Convex orthographic silhouette. Dimensions retain the unrounded world bounds. */
export function hull(points: number[][]): number[][] {
  const sorted = [...new Map(points.map(p => [p.join(','), p])).values()].sort((a,b) => a[0]-b[0] || a[1]-b[1]);
  if (sorted.length < 3) return sorted;
  const cross = (a:number[], b:number[], c:number[]) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const half = (list:number[][]) => { const out:number[][]=[]; for(const p of list) { while(out.length>1 && cross(out[out.length-2],out[out.length-1],p)<=0) out.pop(); out.push(p); } out.pop(); return out; };
  return [...half(sorted), ...half([...sorted].reverse())];
}

/** Same-winding projected triangles form a nonzero-filled union, preserving concave bends. */
export function triangleSilhouette(projected:readonly number[][],indices:readonly number[]):string {
  const paths:string[]=[];
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=[projected[indices[i]],projected[indices[i+1]],projected[indices[i+2]]];
    const cross=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    if(Math.abs(cross)<1)continue;
    const points=cross>0?[a,b,c]:[a,c,b];
    paths.push(`M${points.map(p=>p.join(',')).join('L')}Z`);
  }
  return paths.join('');
}

export function extractPlanGeometry(terraceGlb?:Uint8Array) {
  const engine = new NullEngine({renderWidth:128,renderHeight:128,textureSize:128,deterministicLockstep:false,lockstepMaxSteps:1});
  const scene = new Scene(engine);
  scene.useRightHandedSystem=true;
  const material = new PBRMaterial('documentation-context', scene);
  try {
    // Reuse the real facade/porch builders without creating a browser engine or
    // mutating the live model. Material-only hooks do not change geometry.
    const shell = Object.create(TwinSceneController.prototype);
    const identity=(mesh:AbstractMesh)=>mesh;
    Object.assign(shell,{scene,heatingLayout:'B',materials:new Proxy({}, {get:()=>material}),realisticMaterials:new Proxy({}, {get:()=>material}),
      register:identity,realisticOnly:identity,castShadow:identity,larchFor:()=>material,
      appearance:(mesh:AbstractMesh,_technical:unknown,realistic:PBRMaterial)=>{mesh.material=realistic;return mesh;},
      doors:{register:()=>{}},renderQuality:{anisotropy:1},garageDoorPanels:[]});
    shell.buildRealisticHouseShell();
    shell.buildInteractiveGarageDoor();
    const shellNames=new Set(scene.meshes);
    shell.buildGardenFurniture();
    // The live ArchViz terrace asset replaces these fallback garden chairs.
    for(const mesh of [...scene.meshes])if(/^(Záhradné kreslo|Operadlo záhradného kresla|Noha kresla)/.test(mesh.name))mesh.dispose();
    const interiorContext={scene,anisotropy:1,wall:material,soffit:material,glassFrame:material,chimneyMetal:material,timber:material,
      register:(mesh:AbstractMesh)=>mesh, realisticOnly:(mesh:AbstractMesh)=>mesh, castShadow:(mesh:AbstractMesh)=>mesh};
    const materials=buildInterior(interiorContext);
    // Living-room variants: the default interior carries layout A. Variant B is
    // built by the same builders from its own data so both can be documented;
    // everything else in the model is shared.
    const layoutOf=new Map<AbstractMesh,LivingLayoutId>();
    for(const mesh of scene.meshes)if(LIVING_LAYOUT_MESH.test(mesh.name))layoutOf.set(mesh,'A');
    const sharedMeshes=new Set(scene.meshes);
    buildLivingFireplace(interiorContext,materials,LIVING_LAYOUTS.B.stove);
    buildLivingDiningFitout(interiorContext,materials,{...LIVING_LAYOUTS.B,fitout:ARCHIVED_LIVING_DINING_FITOUT_B});
    for(const mesh of scene.meshes)if(!sharedMeshes.has(mesh))layoutOf.set(mesh,'B');
    const heatingOf=new Map<AbstractMesh,HeatingModelId>();
    for(const mesh of scene.meshes)if(mesh.name.startsWith('TECHNICAL'))heatingOf.set(mesh,'A');
    const beforeHeatingB=new Set(scene.meshes);
    buildTechnicalHeatingFitout(interiorContext,materials,HEATING_MODELS.B);
    for(const mesh of scene.meshes)if(!beforeHeatingB.has(mesh))heatingOf.set(mesh,'B');
    const vehicle=buildGarageSuperbVehicle(scene,{register:identity,realisticOnly:identity,castShadow:identity});
    vehicle.root.position.set((GARAGE_VEHICLE.route.parkedMm.x-SCENE_CENTER_MM.x)/1000,-GARAGE_VEHICLE.wheelGroundOffsetM,(SCENE_CENTER_MM.y-GARAGE_VEHICLE.route.parkedMm.y)/1000);
    vehicle.root.rotation.y=Math.PI/2;
    if(terraceGlb){
      // Decode the real static furniture vertices without loading textures.
      // Both glTF and the live scene use the same right-handed Y-up frame.
      const data=new DataView(terraceGlb.buffer,terraceGlb.byteOffset,terraceGlb.byteLength),jsonSize=data.getUint32(12,true);
      const gltf=JSON.parse(new TextDecoder().decode(terraceGlb.subarray(20,20+jsonSize)));
      const binaryStart=28+jsonSize;
      for(const node of gltf.nodes){
        if(node.mesh===undefined)continue;
        const transform=node.matrix?Matrix.FromArray(node.matrix):Matrix.Compose(Vector3.FromArray(node.scale??[1,1,1]),Quaternion.FromArray(node.rotation??[0,0,0,1]),Vector3.FromArray(node.translation??[0,0,0]));
        for(const primitive of gltf.meshes[node.mesh].primitives){
          const accessor=gltf.accessors[primitive.attributes.POSITION],buffer=gltf.bufferViews[accessor.bufferView];
          if(accessor.componentType!==5126||accessor.type!=='VEC3')throw new Error('Unsupported terrace position accessor');
          const offset=binaryStart+(buffer.byteOffset??0)+(accessor.byteOffset??0),stride=buffer.byteStride??12,positions:number[]=[];
          for(let i=0;i<accessor.count;i++){
            const p=Vector3.TransformCoordinates(new Vector3(data.getFloat32(offset+i*stride,true),data.getFloat32(offset+i*stride+4,true),data.getFloat32(offset+i*stride+8,true)),transform);
            positions.push(p.x,p.y,p.z);
          }
          const mesh=new Mesh(node.name.endsWith('_table')?'Terasový stôl z 3D':`Terasová stolička ${node.name.endsWith('01')?'1':'2'}`,scene);
          mesh.setVerticesData('position',positions);mesh.material=material;
        }
      }
    }
    const stoveB=LIVING_LAYOUTS.B.stove;
    const flues=[...HOUSE.flues.map(flue=>({id:flue.id,centerMm:flue.centerMm,outerDiameterMm:flue.outerDiameterMm,baseElevationMm:flue.baseElevationMm,terminationElevationMm:flue.terminationElevationMm,layout:flue.id===LIVING_LAYOUTS.A.stove.flue.id?'A' as const:undefined})),
      {id:stoveB.flue.id,centerMm:stoveB.centerMm,outerDiameterMm:stoveB.flue.outerDiameterMm,baseElevationMm:stoveB.flue.startElevationMm,terminationElevationMm:stoveB.flue.terminationElevationMm,layout:'B' as const}];
    for(const flue of flues){
      const pipe=CreateCylinder(`${flue.id} · zvislý dymovod`,{height:(flue.terminationElevationMm-flue.baseElevationMm)/1000,diameter:flue.outerDiameterMm/1000,tessellation:48},scene);
      pipe.position.set((flue.centerMm.x-SCENE_CENTER_MM.x)/1000,(flue.baseElevationMm+flue.terminationElevationMm)/2000,(SCENE_CENTER_MM.y-flue.centerMm.y)/1000);
      if(flue.layout)layoutOf.set(pipe,flue.layout);
    }
    // Append the current installation last to keep component ids of archived plans stable.
    const beforeWall=scene.meshes.length;
    buildTechnicalHeatingFitout(interiorContext,materials,HEATING_MODELS['B-wall']);
    const activeContext={...interiorContext,heatingLayout:'B-wall' as const};
    buildOfficeComfort(activeContext,materials);
    buildOfficeSkirting(activeContext,materials);
    // Keep the original shell (and its stable ids) for the archived studies.
    // In the current model one continuous east wall replaces the four
    // jamb/sill/head segments and the sash in front of the office.
    const beforeShell=scene.meshes.length;
    shell.heatingLayout='B-wall';
    shell.buildRealisticHouseShell();
    const officeWall=scene.meshes.slice(beforeShell).filter(mesh=>mesh.name.startsWith('Východná fasáda · úsek 1 · '));
    if(officeWall.length!==2)throw new Error('Expected masonry and insulation for the east office wall');
    const gable=scene.meshes.slice(beforeShell).filter(mesh=>
      /^Krytá terasa · (pevné presklenie|murovaný pilier pri rohu|štít nad vencom)|^Štítový trojuholníkový svetlík/.test(mesh.name));
    for(const mesh of [...officeWall,...gable])shellNames.add(mesh);
    // Keep the walk-in, drain, screen and fittings selectable as one assembly.
    // Older studies relocate this assembly by its original id and coordinates.
    const beforeBathroom=scene.meshes.length;
    buildBathroomFitout(activeContext,materials);
    const shower=scene.meshes.slice(beforeBathroom).filter(mesh=>mesh.name.includes(' · WALK-IN-1250 · '));
    // R25 changes the window-side cabinet and the dining set. Append the
    // R34 upholstered pieces separately so older mesh numbers stay stable.
    const beforeLiving=scene.meshes.length;
    buildLivingDiningFitout(activeContext,materials,LIVING_LAYOUTS.B);
    const revisedLiving=scene.meshes.slice(beforeLiving).filter(mesh=>/^LIVING-103-(TV-WALL|DINING)/.test(mesh.name));
    const salon=scene.meshes.slice(beforeLiving).filter(mesh=>mesh.metadata?.salonPart);
    for(const mesh of revisedLiving)layoutOf.set(mesh,'B');
    const beforeSkirting=scene.meshes.length;
    buildLivingSkirting(activeContext,materials);
    const revised=new Set([...gable,...revisedLiving,...scene.meshes.slice(beforeSkirting)]);
    for(const mesh of scene.meshes.slice(beforeWall))heatingOf.set(mesh,'B-wall');
    const visible=(mesh:AbstractMesh)=>
      mesh.isVisible && mesh.visibility>0 && !mesh.metadata?.walkCollisionOnly && !mesh.metadata?.navigationGuard && !mesh.metadata?.insideFirebox &&
      !/^OFFICE-(?:CHAIR|FOOTSTOOL) · (?:lem|prešitie) · /.test(mesh.name) && mesh.getTotalVertices()>0;
    const project=(mesh:AbstractMesh,index:number)=>{
      const matrix = mesh.computeWorldMatrix(true);
      const vertices=mesh.getVerticesData('position') ?? [];
      const projected:number[][]=[];
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
      for(let i=0;i<vertices.length;i+=3) {
        const p=Vector3.TransformCoordinates(new Vector3(vertices[i],vertices[i+1],vertices[i+2]),matrix);
        const x=p.x*1000+SCENE_CENTER_MM.x, y=SCENE_CENTER_MM.y-p.z*1000, z=p.y*1000;
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);z0=Math.min(z0,z);z1=Math.max(z1,z);
        projected.push([Math.round(x),Math.round(-y)]);
      }
      const round=(n:number)=>Math.round(n*100)/100||0;
      const surface=mesh.material as PBRMaterial|null;
      const layout=layoutOf.get(mesh), heatingLayout=heatingOf.get(mesh);
      const silhouettePath=mesh.metadata?.planProjection==='TRIANGLE_SILHOUETTE'
        ?triangleSilhouette(projected,Array.from(mesh.getIndices()??[])):undefined;
      const name=revised.has(mesh)?mesh.name.replace(/ · R25$/,''):mesh.name;
      return {id:`mesh-${index}`,name,source:shellNames.has(mesh)?'shell':'interior',rect:{x0:round(x0),y0:round(y0),x1:round(x1),y1:round(y1)},z0:round(z0),z1:round(z1),
        polygon:hull(projected).map(p=>p.join(',')).join(' '),...(silhouettePath?{silhouettePath}:{}),color:surface?.albedoColor?.toHexString() ?? '#c9cbd0',...(layout?{layout}:{}),...(heatingLayout?{heatingLayout}:{}),...(revised.has(mesh)?{revision:'R25'}:{})};
    };
    const meshes = [...scene.meshes.slice(0,beforeShell),...officeWall,...shower].filter(visible).map(project);
    meshes.push(...kitchenAirProjections(meshes.length));
    // Keep every archived component id. Re-project the moved body and
    // hearth directly from the masonry scene, excluding the straight pipe.
    createChimneyStudy(scene,()=>{});
    for(const mesh of scene.meshes){
      const key=mesh.metadata?.chimneyPart;
      if(!mesh.metadata?.kyliePart&&!['Elbow','Frame','Seat','Leaf','Latch'].includes(key))continue;
      if(!mesh.isEnabled()||!visible(mesh))continue;
      layoutOf.set(mesh,'B');
      heatingOf.set(mesh,'B-wall');
      const part=project(mesh,meshes.length);
      if(key)part.name=`K1 · ${key} · ${mesh.name.split(' · ').at(-1)}`;
      meshes.push(part);
    }
    // A horizontal section shows the finished reveal and the ceramic
    // opening, not the footprint of the wider roof flashing or skirting.
    for(const [name,rect,color] of [
      ['K1 · Chase · Omietnuté teleso pri okne',K1_PLAN.finish,'#59616a'],
      ['K1 · Liner · Prieduch',K1_PLAN.liner,'#fff'],
    ] as const){
      const {x0,y0,x1,y1}=rect;
      meshes.push({id:`mesh-${meshes.length}`,name,source:'interior',layout:'B',heatingLayout:'B-wall',
        rect,z0:0,z1:K1.shaft.top,polygon:`${x0},${-y0} ${x1},${-y0} ${x1},${-y1} ${x0},${-y1}`,color});
    }
    for(const mesh of revised)if(visible(mesh))meshes.push(project(mesh,meshes.length));
    // Keep the 850 mm oven in the archive and append only the replacement tower.
    const activeFixturesStart=scene.meshes.length;
    buildKitchenDesign(activeContext,materials,(mesh,material)=>{
      mesh.material=material;
      return mesh;
    },'tower');
    buildWcFitout(activeContext,materials);
    for(const mesh of scene.meshes.slice(activeFixturesStart))if(visible(mesh)){
      heatingOf.set(mesh,'B-wall');
      meshes.push(project(mesh,meshes.length));
    }
    // Append V2 so previously issued mesh numbers remain stable.
    meshes.push(...sanitaryProjections(meshes.length));
    // No convex hull around both legs, bindings or tassels. Project the
    // visible top of each piece with the same plan-axis conversion as R25.
    for (const mesh of salon) {
      if (!/^(Body[01]|Frame|ArmWest|ArmEast|Seat[012]|Back[012]|Linen|Velvet|Kidney|Throw|Travertine|Tray|Inlay|Binding|Book|Cup|Coaster)$/.test(mesh.metadata.salonPart))continue;
      layoutOf.set(mesh,'B');
      const part=project(mesh,meshes.length);
      meshes.push({...part,color:mesh.metadata.planColor,revision:'R34'});
    }
    return {revision:4,projection:'World-space orthographic silhouettes in mm at rest, including schematic overhead services. Living-room pieces carry `layout` A or B. Model-specific pieces carry `heatingLayout` A, B (archive) or B-wall (active). Use planItemsFor to exclude superseded openings, walls and fittings.',meshes};
  } finally { scene.dispose(); engine.dispose(); }
}
