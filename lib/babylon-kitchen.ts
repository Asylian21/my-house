import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import '@babylonjs/core/Materials/standardMaterial';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder.pure';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { InteriorBuildContext, InteriorMaterials } from './babylon-interior';
import { KITCHEN_DESIGN as d, KITCHEN_ISLAND as island, KITCHEN_RUN as k, type RectMm } from './twin-interior';
import stack from './kitchen-appliance-stack.json';
import { HOUSE } from './twin-active-house';
import { sceneXM as xM, sceneZM as zM } from './twin-render-frame';
import { KITCHEN_TASK_LIGHT } from './twin-interior-lighting';
import { createKitchenTaskLight, registerKitchenLightEmitter } from './babylon-interior-lighting';
import { buildKitchenPendant } from './babylon-kitchen-pendant';
import { exhaustChase } from './babylon-kitchen-air';

type Finish = (mesh:Mesh, material:PBRMaterial, options?:{
  collide?:boolean; shadow?:boolean; pickable?:boolean; cameraOccluder?:boolean;
})=>Mesh;
const rect=(x0:number,y0:number,x1:number,y1:number):RectMm=>({x0,y0,x1,y1});

/** C/B/B kitchen: a quiet cooking niche, two appliance towers and a working island.
 * Names are revision-specific so archived GLB joinery cannot cover the new fitout.
 */
export function buildKitchenDesign(context:InteriorBuildContext, materials:InteriorMaterials, finish:Finish, scope:'kitchen'|'tower'='kitchen'){
  const scene=context.scene;
  function material(name:string,color:string,roughness:number,texture?:string){
    const m=new PBRMaterial(`Kitchen 2026 · ${name}`,scene);
    m.albedoColor=Color3.FromHexString(color).toLinearSpace();m.roughness=roughness;m.metallic=0;
    if(texture){
      m.albedoTexture=new Texture(`/assets/textures/${texture}.jpg`,scene,false,false);
      m.albedoTexture.gammaSpace=true;
      (m.albedoTexture as Texture).anisotropicFilteringLevel=context.anisotropy;
    }
    return m;
  }
  const oak=material('prírodný dub','#e5d8c7',.64,'kitchen/living-natural-oak-albedo');
  // Same CC0 scanned veneer family as the native ArchViz detail layer, scaled
  // to its measured 1.83 m repeat. Vertical grain follows the real cabinet UVs.
  const oakTexture=oak.albedoTexture as Texture;
  oakTexture.uScale=oakTexture.vScale=1/1.83;
  const oakNormal=new Texture('/assets/textures/kitchen/living-natural-oak-normal.jpg',scene,false,false);
  oakNormal.gammaSpace=false;oakNormal.uScale=oakNormal.vScale=1/1.83;
  oakNormal.level=.18;oakNormal.anisotropicFilteringLevel=context.anisotropy;
  oak.bumpTexture=oakNormal;oak.metallicF0Factor=.55;oak.enableSpecularAntiAliasing=true;
  const stone=material('čierny kameň · saténový povrch','#777875',.42,'stone-dark-albedo');
  stone.environmentIntensity=.5;
  const shadow=material('zapustené profily','#36332d',.64);
  const metal=material('kartáčovaná oceľ','#adb1ae',.38);metal.metallic=.9;
  const glass=material('spotrebiče grafit','#16191a',.2);glass.clearCoat.isEnabled=true;
  glass.environmentIntensity=.3;
  const emitter=material('pracovné svetlo','#fff2d8',.65);
  function rawBox(name:string,r:RectMm,bottom:number,height:number){
    const w=(r.x1-r.x0)/1000,depth=(r.y1-r.y0)/1000,h=height/1000;
    const mesh=CreateBox(`KITCHEN-RUN · ${name}`,{width:w,depth,height:h},scene);
    // CreateBox rotates the side-face UV bases. Project in world metres so all
    // upright panels have vertical grain, continuous across drawers/upper rows.
    const positions=mesh.getVerticesData(VertexBuffer.PositionKind)!;
    const normals=mesh.getVerticesData(VertexBuffer.NormalKind)!,uv:number[]=[];
    for(let i=0;i<positions.length;i+=3){
      const x=(r.x0+r.x1)/2000+positions[i],y=(r.y0+r.y1)/2000-positions[i+2];
      const elevation=(bottom+height/2)/1000+positions[i+1];
      if(Math.abs(normals[i+1])>.5)uv.push(x,y);
      else uv.push(Math.abs(normals[i])>.5?y:x,elevation);
    }
    mesh.setVerticesData(VertexBuffer.UVKind,uv);
    mesh.position.set(xM((r.x0+r.x1)/2),(bottom+height/2)/1000,zM((r.y0+r.y1)/2));
    return mesh;
  }
  function box(name:string,r:RectMm,bottom:number,height:number,m:PBRMaterial,collide=false){
    return finish(rawBox(name,r,bottom,height),m,{collide,shadow:true,pickable:true});
  }
  // Four pieces merged into one real opening. Keep both the sink bowl and the
  // hood plenum clear of solid joinery. An optional top closes a service chase.
  function recessed(name:string,r:RectMm,hole:RectMm,bottom:number,height:number,openingHeight=height,rearHeight=height){
    const rear=rect(hole.x0,r.y0,hole.x1,hole.y0);
    const pieces=[rect(r.x0,r.y0,hole.x0,r.y1),rect(hole.x1,r.y0,r.x1,r.y1),
      rear,rect(hole.x0,hole.y1,hole.x1,r.y1)]
      .filter(p=>p.x1>p.x0&&p.y1>p.y0).map(p=>rawBox(name,p,bottom,p===rear?rearHeight:height));
    if(openingHeight<height)pieces.push(rawBox(name,hole,bottom+openingHeight,height-openingHeight));
    const mesh=Mesh.MergeMeshes(pieces,true,true)!;mesh.name=`KITCHEN-RUN · ${name}`;
    return mesh;
  }
  function perforated(name:string,r:RectMm,hole:RectMm,bottom:number,height:number,m:PBRMaterial){
    const mesh=recessed(name,r,hole,bottom,height);
    mesh.metadata={planProjection:'TRIANGLE_SILHOUETTE'};
    return finish(mesh,m,{shadow:true,pickable:true});
  }
  function guard(name:string,r:RectMm){
    const mesh=box(name,r,-2000,6000,shadow,true);mesh.isVisible=false;
    mesh.metadata={...mesh.metadata,walkCollisionOnly:true,revisionSourceId:d.id};
  }
  function front(name:string,x0:number,x1:number,y:number,facing:1|-1,drawers:boolean,m:PBRMaterial){
    box(name,rect(x0+2,y-10,x1-2,y+10),120,740,m);
    // Recessed finger rail and two deep drawer divisions; no projecting handles.
    for(const z of drawers?[370,620,850]:[850]){
      box(`${name} · zapustený úchop ${z}`,rect(x0+4,y+facing*11-2,x1-4,y+facing*11+2),z,7,shadow);
    }
  }
  const run=k.rectMm,back=d.backWorktopRectMm;
  // One 2250 mm datum ties the oak appliance pair to the shallow cooking niche.
  for(const [tag,r] of [['FRIDGE-600',k.fridgeUnitRectMm],['OVEN-TOWER',d.ovenTowerRectMm]] as const){
    if(scope==='tower'&&tag==='FRIDGE-600')continue;
    const body=rect(r.x0,r.y0,r.x1,r.y1-12);
    if(tag==='OVEN-TOWER'&&context.heatingLayout==='B-wall'){
      // Open the housing behind both appliances. The backs stop short of the wall.
      const recess=rect(r.x0+18,r.y0+35,r.x1-18,body.y1);
      const carcass=recessed(`${tag} · dubový blok 2026`,body,recess,100,stack.towerHeightMm-100,stack.upperDoorMm[0]-100);
      finish(carcass,oak,{collide:true,shadow:true,pickable:true});
    }else box(`${tag} · dubový blok 2026`,body,100,2150,oak,true);
    box(`${tag} · zapustený sokel 2026`,rect(r.x0+25,r.y0+25,r.x1-25,r.y1-55),0,100,shadow);
    box(`${tag} · horná ventilačná medzera`,rect(r.x0+25,r.y0+35,r.x1-25,r.y1-45),2245,5,shadow);
    box(`${tag} · čelná škára 2026`,rect(r.x1-3,r.y1-11,r.x1,r.y1+2),120,2125,shadow);
  }
  if(scope==='kitchen'){
    const f=k.fridgeUnitRectMm;
    box('FRIDGE-600 · delenie mrazničky 2026',rect(f.x0+3,f.y1-11,f.x1-3,f.y1+2),720,4,shadow);
    box('FRIDGE-600 · zvislý zapustený profil 2026',rect(f.x1-24,f.y1-13,f.x1-12,f.y1+2),980,830,shadow);
    box('FRIDGE-600 · vetranie sokla 2026',rect(f.x0+60,f.y1-52,f.x1-60,f.y1-48),32,35,shadow);
  }
  const oven=d.ovenTowerRectMm;
  if(context.heatingLayout==='B-wall'){
    // One 600 mm bay, from the two deep drawers to the shallow overhead cupboard.
    const {frontYmm:y,upperDoorMm:[bottom,top],microwave:mw}=stack;
    const inset=rect(oven.x0+3,y-14,oven.x1-3,y);
    box('OVEN-TOWER · horné dvierka 2026',inset,bottom,top-bottom,oak);
    box('OVEN-TOWER · deliaca škára nad mikrovlnkou',rect(inset.x0,y-12,inset.x1,y-2),mw.bottomMm+mw.heightMm,bottom-mw.bottomMm-mw.heightMm,shadow);
    for(const [index,[z,end]] of stack.drawerFrontsMm.entries()){
      box(`OVEN-TOWER · spodná zásuvka ${index+1}`,inset,z,end-z,oak);
      box(`OVEN-TOWER · zapustený úchop ${index+1}`,rect(inset.x0,y-13,inset.x1,y-4),end,(stack.drawerFrontsMm[index+1]?.[0]??d.oven.bottomMm)-end,shadow);
    }
    const frontY=y+10;
    const ovenTop=d.oven.bottomMm+d.oven.heightMm;
    box('OVEN-TOWER · škára medzi spotrebičmi',rect(inset.x0,y-16,inset.x1,y-4),ovenTop,mw.bottomMm-ovenTop,shadow);
    const fascia=(tag:string,name:string,a:typeof d.oven)=>{
      const x0=k.ovenCenterXmm-a.widthMm/2,x1=x0+a.widthMm;
      box(`${tag} · vstavané telo`,rect(oven.x0+20,frontY-a.depthMm,oven.x1-20,frontY-16),a.bottomMm,a.heightMm,shadow);
      box(`${tag} · ${name}`,rect(x0,frontY-16,x1,frontY),a.bottomMm,a.heightMm,glass);
      // Keep the glass details and the slim stainless accents on distinct planes.
      return (part:string,x:number,z:number,width:number,height:number,m:PBRMaterial,from=0,to=2)=>
        box(`${tag} · ${part}`,rect(x0+x,frontY+from,x0+x+width,frontY+to),a.bottomMm+z,height,m);
    };
    const bake=fascia('OVEN-ELEVATED','rúra so zasúvacím krídlom',d.oven);
    bake('vnútorné sklo 2026',42,50,512,370,materials.blackGlass);
    bake('štrbina pod displejom',0,493,d.oven.widthMm,4,shadow);
    bake('kontrolný displej',220,515,156,35,materials.blackGlass);
    for(const x of [67,518])bake('úchyt madla',x,470,11,18,metal,0,8);
    bake('madlo rúry 2026',55,470,486,18,metal,8,26);
    const heat=fascia('MICROWAVE','vstavaná mikrovlnka',mw);
    const panel=mw.widthMm-mw.controlWidthMm;
    heat('priezor dvierok',(mw.doorWidthMm-mw.glassWidthMm)/2,(mw.heightMm-mw.glassHeightMm)/2,mw.glassWidthMm,mw.glassHeightMm,materials.blackGlass);
    heat('zapustený úchop',mw.doorWidthMm-18,1,17,mw.heightMm-2,materials.blackGlass);
    heat('škára pri paneli',mw.doorWidthMm,0,panel-mw.doorWidthMm,mw.heightMm,materials.blackGlass);
    const center=panel+mw.controlWidthMm/2;
    heat('dotykový panel',center-39,292,78,40,materials.blackGlass);
    heat('otváranie dvierok',center-20,48,40,4,metal);
    for(const [part,radius,z,depth,surface] of [['lem',28.2,1.5,3,metal],['volič',26.6,5.75,5.5,glass]] as const){
      const knob=CreateCylinder(`KITCHEN-RUN · MICROWAVE · ${part}`,{diameter:radius/500,height:depth/1000,tessellation:40},scene);
      knob.rotation.x=Math.PI/2;
      knob.position.set(xM(k.ovenCenterXmm+center-mw.widthMm/2),(mw.bottomMm+222)/1000,zM(frontY+z));
      finish(knob,surface,{shadow:true,pickable:true});
    }
    // Merge the small illuminated strokes so the display costs one draw call.
    const display=material('jantárový displej','#f2ca89',.4);
    display.emissiveColor=new Color3(.65,.39,.18);
    bake('indikátor displeja',266,530,64,3,display,2,3);
    const strokes:Mesh[]=[];
    function stroke(x:number,z:number,w:number,h:number,offset=2){
      const cx=k.ovenCenterXmm+center-mw.widthMm/2+x;
      strokes.push(rawBox('znak',rect(cx-w/2,frontY+offset,cx+w/2,frontY+offset+.5),mw.bottomMm+z-h/2,h));
    }
    for(const x of [-22.5,3.8,22.5]){
      for(const sign of [-1,1]){
        stroke(x,312+sign*11.2,11,1.5);
        stroke(x+sign*6.2,312,1.5,21);
      }
    }
    for(const sign of [-1,1]){
      stroke(-9.4,312+sign*5.3,2,2);
      stroke(sign*20.3,162,12,1.6,0);
    }
    stroke(20.3,162,1.6,12,0);
    stroke(0,241,1.6,8,8.5);
    const indicators=Mesh.MergeMeshes(strokes,true,true)!;
    indicators.name='KITCHEN-RUN · MICROWAVE · displej a voľba času';
    finish(indicators,display,{pickable:true});
  }else{
    // Archived kitchen keeps the high oven and three original drawer splits.
    box('OVEN-TOWER · horné dvierka 2026',rect(oven.x0+3,oven.y1-10,oven.x1-3,oven.y1+2),1460,787,oak);
    box('OVEN-TOWER · deliaca škára nad rúrou',rect(oven.x0+3,oven.y1,oven.x1-3,oven.y1+3),1452,5,shadow);
    for(const z of [360,610,827])box('OVEN-TOWER · spodná zásuvka',rect(oven.x0+3,oven.y1,oven.x1-3,oven.y1+3),z,5,shadow);
    const ovenFront=rect(k.ovenCenterXmm-d.oven.widthMm/2,oven.y1-4,k.ovenCenterXmm+d.oven.widthMm/2,oven.y1+12);
    box('OVEN-ELEVATED · rúra so zasúvacím krídlom',ovenFront,850,d.oven.heightMm,glass);
    box('OVEN-ELEVATED · kontrolný displej',rect(ovenFront.x0+220,oven.y1+13,ovenFront.x1-220,oven.y1+15),1365,35,materials.blackGlass);
    box('OVEN-ELEVATED · madlo rúry 2026',rect(ovenFront.x0+55,oven.y1+20,ovenFront.x1-55,oven.y1+38),1320,18,metal);
    box('OVEN-ELEVATED · vnútorné sklo 2026',rect(ovenFront.x0+42,oven.y1+13,ovenFront.x1-42,oven.y1+15),900,370,materials.blackGlass);
  }
  if(scope==='tower')return;
  box('nika · spodné korpusy 2026',rect(back.x0,run.y0,run.x1,run.y1-12),100,750,oak,true);
  box('nika · sokel 2026',rect(back.x0+30,run.y0,run.x1-30,run.y1-60),0,100,shadow);
  for(let i=0;i<d.backModules.length-1;i++)front(`nika · zásuvky ${i+1}`,d.backModules[i],d.backModules[i+1],run.y1-3,1,true,oak);
  box('nika · tieňová škára pod kameňom',rect(back.x0+4,run.y0+4,run.x1-4,run.y1-8),860,20,shadow);
  box('nika · minerálna pracovná doska',back,880,20,stone);
  box('nika · súvislý minerálny obklad',rect(back.x0,run.y0,run.x1,run.y0+12),900,700,stone);
  const extraction=context.heatingLayout==='B-wall';
  const concealed=extraction&&!context.kitchenExhaust;
  const hoodY=(d.hobRectMm.y0+d.hobRectMm.y1)/2,hoodHalfDepth=d.hood.depthMm/2;
  const canopy=rect(k.extractorCenterXmm-440,hoodY-hoodHalfDepth,k.extractorCenterXmm+440,hoodY+hoodHalfDepth);
  const nicheName='horné skrinky · matná nika 2026', niche=rect(back.x0,run.y0,run.x1,run.y0+k.upperCabinets.depthMm);
  // The concealed elbow starts inside the niche. Back the hood up to its
  // outlet, leaving the rear void open above that level for the 45° rise.
  const hoodBack=concealed?d.hood.bottomMm+d.hood.bodyHeightMm-1600:650;
  finish(extraction?recessed(nicheName,niche,canopy,1600,650,650,hoodBack):rawBox(nicheName,niche,1600,650),
    oak,{shadow:true,pickable:true,cameraOccluder:true});
  for(const x of d.backModules.slice(1,-1))box('horné skrinky · modulová škára 2026',rect(x-2,run.y0+k.upperCabinets.depthMm-1,x+2,run.y0+k.upperCabinets.depthMm+2),1603,644,shadow);
  // Full-depth overhead units end flush with the cooking niche, keeping the
  // utility doorway and the wall over the east sideboard visually open.
  // Individual 22 mm fronts leave real 4 mm recessed joints, not painted lines.
  const upper=d.upperExtension,ur=upper.rectMm,frontY=ur.y1;
  const chaseMm=exhaustChase(context.kitchenExhaust);
  if(concealed){
    // Close the 8 mm reveal from behind, including oblique views from the island.
    const joint={...niche,y1:niche.y1-16};
    finish(recessed('horné skrinky · pozadie škáry nad digestorom',joint,chaseMm,
      k.upperCabinets.topMm,upper.bottomMm-k.upperCabinets.topMm),shadow,{shadow:true});
  }
  const upperPart=(name:string,r:RectMm,bottom:number,height:number,m:PBRMaterial,chase=false)=>{
    const label=`horné skrinky · ${name}`;
    const mesh=chase&&extraction
      ? finish(recessed(label,r,chaseMm,bottom,height,chaseMm.top-bottom),m,{shadow:true,pickable:true})
      : box(label,r,bottom,height,m);
    mesh.metadata={...mesh.metadata,revisionSourceId:upper.revisionSourceId,
      kitchenPart:'upper-extension'};
    return mesh;
  };
  upperPart('nadstavba · zapustený korpus',rect(ur.x0,ur.y0,ur.x1,frontY-upper.frontThicknessMm-3),upper.bottomMm,upper.topMm-upper.bottomMm,oak,true);
  upperPart('nadstavba · tmavé pozadie škár',rect(ur.x0+2,frontY-26,ur.x1-2,frontY-24),upper.bottomMm+2,upper.topMm-upper.bottomMm-4,shadow);
  for(let i=0;i<upper.moduleEdgesMm.length-1;i++){
    const x0=upper.moduleEdgesMm[i]+upper.revealMm/2,x1=upper.moduleEdgesMm[i+1]-upper.revealMm/2;
    upperPart(`nadstavba · dubové čelo ${i+1}`,rect(x0,frontY-upper.frontThicknessMm,x1,frontY),upper.bottomMm,upper.topMm-upper.bottomMm,oak);
  }
  // The 880 mm canopy sits inside the 990 mm centre module.
  const filter=rect(canopy.x0+24,canopy.y0+20,canopy.x1-24,canopy.y1-32),hoodBottom=d.hood.bottomMm;
  perforated('odsávač · integrovaná spodná kazeta',canopy,filter,hoodBottom,d.hood.canopyHeightMm,metal);
  box('odsávač · grafitové čelo 2026',rect(canopy.x0+2,canopy.y1+.5,canopy.x1-2,canopy.y1+3),hoodBottom+7,65,glass);
  // Filters sit above a genuinely open underside, with recessed dark plenum
  // behind the slats; the original solid cabinet cannot cover their visible face.
  box('odsávač · filtre',filter,hoodBottom+30,3,shadow);
  for(let i=0;i<12;i++){
    const y=filter.y0+8+i*(filter.y1-filter.y0-16)/11;
    box(`odsávač · lamela filtra ${i+1}`,rect(filter.x0+4,y,filter.x1-4,y+5),hoodBottom+5,3,metal);
  }
  box('odsávač · stredová priečka filtrov',rect(k.extractorCenterXmm-5,filter.y0,k.extractorCenterXmm+5,filter.y1),hoodBottom+4,4,metal);
  for(let i=0;i<3;i++)box(`odsávač · ovládanie ${i+1}`,rect(canopy.x1-108+i*26,canopy.y1+3.5,canopy.x1-96+i*26,canopy.y1+4.5),hoodBottom+35,3,metal);
  // Store the hidden appliance envelope for fit/coordination, not plan clutter.
  const hoodEnvelope=rawBox('odsávač · servisná obálka',canopy,hoodBottom,d.hood.bodyHeightMm);
  hoodEnvelope.isVisible=false;hoodEnvelope.isPickable=false;
  hoodEnvelope.metadata={coordinationOnly:true,ductDiameterMm:d.hood.ductDiameterMm,
    ventilation:context.kitchenExhaust?'extraction-through-utility-wall':d.hood.ventilation};
  if(extraction){
    const body=rawBox('odsávač · telo',canopy,hoodBottom+d.hood.canopyHeightMm,d.hood.bodyHeightMm-d.hood.canopyHeightMm);
    body.name='KITCHEN-EXHAUST · telo odsávača';
    finish(body,metal,{shadow:true});
  }else{
    const vent=rect(k.extractorCenterXmm-300,run.y0+60,k.extractorCenterXmm+300,run.y0+270);
    box('odsávač · horná vratná mriežka',vent,upper.topMm,3,shadow);
    for(let i=0;i<9;i++)box(`odsávač · lamela vratnej mriežky ${i+1}`,rect(vent.x0+6,vent.y0+8+i*23,vent.x1-6,vent.y0+14+i*23),upper.topMm+3,2,metal);
    hoodEnvelope.metadata={...hoodEnvelope.metadata,ventilation:'recirculation-with-top-return',returnElevationMm:upper.topMm};
    const duct=rawBox('odsávač · rezervovaná zvislá vzduchová trasa',rect(k.extractorCenterXmm-75,run.y0+90,k.extractorCenterXmm+75,run.y0+240),hoodBottom+d.hood.bodyHeightMm,upper.topMm-hoodBottom-d.hood.bodyHeightMm);
    duct.isVisible=false;duct.isPickable=false;duct.metadata={coordinationOnly:true,ductDiameterMm:d.hood.ductDiameterMm};
  }
  box('varná doska · indukcia 800',d.hobRectMm,900,5,glass);
  for(const dx of [-230,230])for(const dy of [-110,110]){
    const cx=k.hobCenterXmm+dx,cy=(d.hobRectMm.y0+d.hobRectMm.y1)/2+dy;
    box('varná doska · označenie zóny',rect(cx-10,cy-1,cx+10,cy+1),905,1,metal);
    box('varná doska · označenie zóny',rect(cx-1,cy-10,cx+1,cy+10),905,1,metal);
  }
  const led=KITCHEN_TASK_LIGHT.geometry,p=led.bodyCenterPlanMm,sz=led.dimensionsMm;
  const ledMesh=box('LED lišta pod skrinkami',rect(p[0]-sz[0]/2,p[1]-sz[1]/2,p[0]+sz[0]/2,p[1]+sz[1]/2),p[2]-sz[2]/2,sz[2],emitter);
  ledMesh.metadata={interiorLightId:KITCHEN_TASK_LIGHT.id};
  createKitchenTaskLight(scene);registerKitchenLightEmitter(scene,KITCHEN_TASK_LIGHT.id,emitter);
  buildKitchenPendant({scene,finish:(mesh,m)=>finish(mesh,m,{shadow:true})});

  // Full-depth island with a true undermount sink and closed living-side storage.
  const pen=k.peninsulaRectMm,top=island.worktopRectMm,sink=d.sinkBowlRectMm;
  const body=rect(pen.x0,pen.y0,pen.x1,d.livingStorageRectMm.y1);
  box('ostrovček · zapustený sokel 2026',rect(body.x0+65,body.y0+65,body.x1-65,body.y1-65),0,100,shadow);
  box('ostrovček · dubový základ 2026',body,100,550,oak,true);
  perforated('ostrovček · korpus okolo výrezu',body,sink,650,210,oak);
  perforated('ostrovček · tieňová škára pod kameňom',rect(body.x0+5,body.y0+5,body.x1-5,body.y1-5),sink,860,20,shadow);
  const topMesh=perforated('pracovná doska ostrovčeka · minerálny povrch',top,sink,880,20,stone);
  topMesh.metadata={...topMesh.metadata,revisionSourceId:d.id};
  for(const [index,cabinet] of d.islandModules.entries()){
    const tag=cabinet.kind==='dishwasher'?'DISHWASHER':'ostrovček';
    const label=cabinet.kind==='dishwasher'?'umývačka':cabinet.kind==='sink-waste'?'drezová skrinka s triedením odpadu':'zásuvková skrinka';
    front(`${tag} · ${label} ${index+1}`,cabinet.x0,cabinet.x1,pen.y0+3,-1,cabinet.kind==='drawers',oak);
  }
  // Three broad, flush fronts give the living-room elevation a calm rhythm.
  const storage=d.livingStorageRectMm;
  for(let i=0;i<3;i++){
    const x0=storage.x0+i*(storage.x1-storage.x0)/3,x1=storage.x0+(i+1)*(storage.x1-storage.x0)/3;
    front(`ostrovček · plytké úložisko ${i+1}`,x0,x1,storage.y1-3,1,false,oak);
  }
  guard('navigačný obrys ostrovčeka',top);
  // Steel basin: bottom, four walls and a visible drain, 200 mm below the top.
  box('drez · zapustené dno 600',sink,700,3,metal);
  for(const r of [rect(sink.x0-2,sink.y0,sink.x0+2,sink.y1),rect(sink.x1-2,sink.y0,sink.x1+2,sink.y1),
    rect(sink.x0,sink.y0-2,sink.x1,sink.y0+2),rect(sink.x0,sink.y1-2,sink.x1,sink.y1+2)])box('drez · nerezová stena',r,700,198,metal);
  const drain=CreateCylinder('KITCHEN-RUN · drez · sitko',{diameter:.07,height:.003,tessellation:32},scene);
  drain.position.set(xM(k.sinkCenterXmm),.705,zM((sink.y0+sink.y1)/2));finish(drain,shadow);
  const tapY=sink.y1+75,tapX=k.sinkCenterXmm;
  const path=[new Vector3(xM(tapX),.9,zM(tapY)),new Vector3(xM(tapX),1.18,zM(tapY)),
    new Vector3(xM(tapX),1.22,zM(tapY-35)),new Vector3(xM(tapX),1.22,zM(tapY-180)),new Vector3(xM(tapX),1.18,zM(tapY-215))];
  const tap=CreateTube('KITCHEN-RUN · batéria · subtilná oceľ',{path,radius:.012,tessellation:16,cap:Mesh.CAP_ALL},scene);finish(tap,metal,{shadow:true});
  box('batéria · páčka',rect(tapX+22,tapY-5,tapX+30,tapY+5),920,85,metal);

  // Full right-hand sideboard: identical thin stone, quiet fronts, daylight worktop.
  const r=d.eastStorageRectMm,rt=island.eastReturnWorktopRectMm;
  box('L-RETURN-EAST · dubové korpusy 2026',r,100,760,oak,true);
  box('L-RETURN-EAST · sokel 2026',rect(r.x0+65,r.y0+40,r.x1,rt.y1-60),0,100,shadow);
  box('L-RETURN-EAST · tieňová škára pod kameňom',rect(r.x0+4,r.y0+4,r.x1-4,r.y1-4),860,20,shadow);
  box('L-RETURN-EAST · minerálna doska pri okne',rt,880,20,stone);
  const eastWindow=HOUSE.facades.east.openings.find(o=>o.id==='EAST-04')!;
  box('L-RETURN-EAST · obklad pri stene 2026',rect(r.x1-12,r.y0+10,r.x1,eastWindow.startYmm-20),900,180,stone);
  const frontLength=rt.y1-20-r.y0;
  for(let i=0;i<3;i++){
    const y0=r.y0+i*frontLength/3,y1=r.y0+(i+1)*frontLength/3;
    box(`L-RETURN-EAST · dvierka ${i+1}`,rect(r.x0-2,y0+2,r.x0+18,y1-2),120,740,oak);
    box(`L-RETURN-EAST · zapustený profil ${i+1}`,rect(r.x0-4,y0+4,r.x0,y1-4),850,7,shadow);
  }
  guard('L-RETURN-EAST · hladký navigačný obrys',rt);
}
