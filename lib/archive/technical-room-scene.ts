import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  buildBathroomFitout, buildDoor, buildKitchen, buildTechnicalHeatingFitout, buildVault, buildWcFitout,
  createInteriorMaterials, createUpholsteredBox, texturedBox, type InteriorBuildContext,
} from '../babylon-interior';
import { exhaust } from './kitchen-air-r18.json';
import { carriesKitchenExhaust, exhaustOpening } from '../babylon-kitchen-air';
import { buildOpening, type OpeningBuildContext } from '../babylon-openings';
import type { AnimatedDoorRegistration } from '../babylon-doors';
import { rect } from '../floor-plan-concept';
import { INTERIOR_ROOMS, INTERIOR_WALL_HEIGHT_MM, KITCHEN_BEARING_WALL, KITCHEN_BEARING_WALL_EAST, type RectMm } from '../twin-interior';
import { SERVICE_CORE_REVISION } from '../technical-design';
import { HOUSE } from '../twin-active-house';
import { sceneXM, sceneZM } from '../twin-render-frame';
import { CORE_DOORS, CORE_FIXED_WALLS, SHOWER_WINDOW, type CoreStudy } from './technical-room-study';

/** The study uses the same fixtures, door pivots and coordinates as the house. */
export function buildCoreScene(scene: Scene, study: CoreStudy) {
  const fullHeight: AbstractMesh[] = [], cutEdges: AbstractMesh[] = [];
  const doors: AnimatedDoorRegistration[] = [];
  const finish = (name: string, tint: string, roughness = .7) => {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.FromHexString(tint);
    m.roughness = roughness;
    m.metallic = 0;
    return m;
  };
  const lime = finish('vápenná biela', '#f4f1ea');
  const charcoal = finish('antracit', '#32424b', .46);
  const keep = (mesh: AbstractMesh) => mesh;
  const context: InteriorBuildContext = {
    scene, anisotropy: 2, wall: lime, soffit: lime, glassFrame: charcoal, chimneyMetal: charcoal, timber: lime,
    register: keep, castShadow: keep, realisticOnly: keep, registerAnimatedDoor: door => doors.push(door),
  };
  const m = createInteriorMaterials(context);
  const box = (name: string, r: RectMm, lo: number, hi: number, material: PBRMaterial) => {
    const mesh = texturedBox(scene, name, { x:(r.x0+r.x1)/2, y:(r.y0+r.y1)/2 }, r.x1-r.x0, r.y1-r.y0,
      (hi-lo)/1000, lo/1000, 1.2);
    mesh.material = material;
    mesh.receiveShadows = true;
    return mesh;
  };
  const { technical: t, bathroom, toilet, heating } = study;
  const air = study.view === 'wider' && !study.bay;
  const facade = heating.flue.stack.facadeXmm;
  const ductCut: AbstractMesh[]=[];
  const lowered: AbstractMesh[]=[];
  for (const [i, floor] of [t, ...bathroom, toilet].entries()) {
    box('Podlaha '+i, floor, -80, 0, i === 0 ? m.epoxy : m.tile);
    fullHeight.push(box('Strop '+i, floor, 2600, 2650, m.ceiling));
  }
  if (study.bay) {
    box('Podlaha vo výklenku',study.bay,-80,0,m.epoxy);
    fullHeight.push(box('Strop nad výklenkom',study.bay,2600,2650,m.ceiling));
  }
  const walls = [...CORE_FIXED_WALLS, ...study.walls].map(w=>w.rectMm).concat(study.entry.facadeWalls);
  for (const [i,r] of walls.entries()) {
    box('Stena '+i, r, -80, 700, lime);
    const east = r.x1===facade && carriesKitchenExhaust(facade,r.y0,r.y1,700,2600,exhaust);
    if(air && (east || r.x1===KITCHEN_BEARING_WALL.x1 && r.y0===KITCHEN_BEARING_WALL.y0)) {
      const mesh=exhaustOpening(scene,'Stena nad rezom '+i,r,700,2600,east?'east':'kitchen',exhaust);
      mesh.material=lime;
      mesh.receiveShadows=true;
      fullHeight.push(mesh);
    }else{
      fullHeight.push(box('Stena nad rezom '+i, r, 700, 2600, lime));
    }
    const edge=box('Rez '+i, r, 700, 714, charcoal);
    cutEdges.push(edge);
    if(air && (r.y0===KITCHEN_BEARING_WALL.y0 || r.x1===facade && r.y0>=t.y0)) {
      lowered.push(edge);
      ductCut.push(box('Stena pod odťahom '+i,r,700,2210,lime),box('Rez pod odťahom '+i,r,2210,2224,charcoal));
    }
  }
  const o = study.entry.door, w = SHOWER_WINDOW;
  const k = CORE_DOORS.kitchen;
  box('Prah do kuchyne', rect(k.startMm, k.wallSpanMm[0], k.startMm+k.widthMm, k.wallSpanMm[1]), -80, 0, m.epoxy);
  box('Vonkajší prah', rect(t.x1, o.startYmm, facade, o.startYmm+o.widthMm), -80, 0, m.epoxy);
  for (const door of [CORE_DOORS.wc, CORE_DOORS.bathroom])
    box('Prah '+door.id, rect(door.wallSpanMm[0], door.startMm, door.wallSpanMm[1], door.startMm+door.widthMm), -80, 0, m.tile);
  const glazing = rect(bathroom[1].x1, w.startYmm, facade, w.startYmm + w.widthMm);
  box('Parapet sprchy', glazing, -80, 700, lime);
  fullHeight.push(box('Parapet nad rezom', glazing, 700, w.sillMm, lime));
  fullHeight.push(box('Nadpražie okna', glazing, w.sillMm+w.heightMm, 2600, lime));
  fullHeight.push(box('Nadpražie dverí', rect(t.x1, o.startYmm, facade, o.startYmm+o.widthMm), o.heightMm, 2600, lime));
  const before = scene.meshes.length;
  for (const door of [CORE_DOORS.kitchen, CORE_DOORS.wc, CORE_DOORS.bathroom]) buildDoor(context, m, door);
  const openings: OpeningBuildContext = {
    ...context, appearance: (mesh, _technical, realistic) => { mesh.material = realistic; return mesh; },
    materials: { glass:m.showerGlass, technicalGlass:m.showerGlass, sillInterior:lime, sillExterior:charcoal,
      handle:m.steel, doorLeaf:charcoal, curtain:lime, track:charcoal },
  };
  for (const opening of [o,w]) {
    const door = opening === o;
    buildOpening(openings, {
      name: opening.id, axis:'X', faceMm:facade, centerMm:opening.startYmm+opening.widthMm/2,
      widthMm:opening.widthMm, heightMm:opening.heightMm, sillMm:opening.sillMm, outward:1,
      wallThicknessMm:facade-(door?t.x1:bathroom[1].x1), kind:door?'door':'window', frameMaterial:charcoal, curtains:false,
      ...(door ? { interaction: { id:o.id, label:'Vstup zvonka', layout:SERVICE_CORE_REVISION.exteriorDoorRevision.layout } } : {}),
    });
  }
  fullHeight.push(...scene.meshes.slice(before));
  const inspectionDoors=scene.meshes.slice(before).filter(mesh=>
    mesh.name.startsWith(o.id)||mesh.name.startsWith(k.label)&&!mesh.name.endsWith('preklad'));
  if(air){
    ductCut.push(box('Preklad pod odťahom',rect(k.startMm,k.wallSpanMm[0],k.startMm+k.widthMm,k.wallSpanMm[1]),k.heightMm,2210,lime),
      box('Rez nad kuchynskými dverami',rect(k.startMm,k.wallSpanMm[0],k.startMm+k.widthMm,k.wallSpanMm[1]),2210,2224,charcoal));
    fullHeight.push(box('Fasáda nad podhľadom',rect(t.x1,t.y0,facade,k.wallSpanMm[1]),2600,INTERIOR_WALL_HEIGHT_MM,lime));
  }
  // Continue the eastern wall past the study cut for the outdoor view only.
  const exteriorStart=scene.meshes.length;
  const window=HOUSE.facades.east.openings.find(item=>item.id==='EAST-04')!;
  const end=window.startYmm+window.widthMm;
  const kitchenFace=air?KITCHEN_BEARING_WALL_EAST.x1:t.x1;
  const wall=(from:number,to:number,bottom=-80,top=air?INTERIOR_WALL_HEIGHT_MM:2600)=>
    box('Fasáda kuchyne',rect(kitchenFace,from,facade,to),bottom,top,lime);
  wall(k.wallSpanMm[1],window.startYmm);
  wall(window.startYmm,end,-80,window.sillMm);
  wall(window.startYmm,end,window.sillMm+window.heightMm);
  wall(end,end+2000);
  buildOpening(openings,{
    name:window.id, axis:'X', faceMm:facade, centerMm:window.startYmm+window.widthMm/2,
    widthMm:window.widthMm, heightMm:window.heightMm, sillMm:window.sillMm, outward:1,
    wallThicknessMm:facade-kitchenFace, kind:'window', frameMaterial:charcoal, curtains:false,
  });
  const paving=box('Podlaha pri fasáde',rect(facade,4000,facade+3200,end+2000),-140,-80,finish('Dlažba pri dome','#b8b7b0'));
  const exterior=scene.meshes.slice(exteriorStart);
  const setExterior=(enabled:boolean)=>exterior.forEach(mesh=>mesh.setEnabled(enabled));
  setExterior(false);

  // Keep the kitchen outside the usual study crop. In the overhead inspection
  // only the top cabinet row is lifted off, exposing the actual duct chase.
  const kitchenStart=scene.meshes.length;
  if(air){
    box('Podlaha kuchyne',rect(KITCHEN_BEARING_WALL.x0,k.wallSpanMm[1],kitchenFace,end+2000),-80,0,m.vinyl);
    for (const r of [KITCHEN_BEARING_WALL,KITCHEN_BEARING_WALL_EAST])
      box('Nosná stena nad podhľadom',r,2600,INTERIOR_WALL_HEIGHT_MM,lime);
    buildVault(context,m,INTERIOR_ROOMS.find(room=>room.id==='ROOM-1-03')!);
  }
  const kitchenShell=scene.meshes.slice(kitchenStart);
  const backdrop=finish('Jemná omietka kuchyne','#bab8b4',.92);
  const kitchenWall=scene.meshes.filter(mesh=>mesh.material===lime||mesh.material===m.plaster)
    .map(mesh=>({mesh,material:mesh.material}));
  const startFitout=scene.meshes.length;
  if(air)buildKitchen({...context,heatingLayout:'B-wall',kitchenExhaust:exhaust},m);
  const fitout=scene.meshes.slice(startFitout);
  for(const mesh of fitout)if(mesh.name.startsWith('KITCHEN-EXHAUST · lamela výduchu'))mesh.material=charcoal;
  const setAirView=(view:'duct'|'kitchen'|'overview'|null)=>{
    for (const {mesh,material} of kitchenWall) mesh.material=view==='kitchen'?backdrop:material;
    for (const mesh of ductCut) mesh.setEnabled(view==='duct');
    if(view==='duct'){
      for (const mesh of inspectionDoors) mesh.setEnabled(true);
      for (const mesh of lowered) mesh.setEnabled(false);
      paving.setEnabled(true);
    }
    for(const mesh of kitchenShell)mesh.setEnabled(view==='kitchen'||view==='duct'&&mesh.name==='Podlaha kuchyne');
    for(const mesh of fitout) {
      const exhaust=mesh.name.startsWith('KITCHEN-EXHAUST · ');
      const lift=mesh.metadata?.kitchenPart==='upper-extension'||mesh.name.includes('ISLAND-LIGHT')||mesh.name.startsWith('KITCHEN-AIR · ');
      mesh.setEnabled(view!=='overview'&&(exhaust||view==='kitchen'||view==='duct'&&!lift));
    }
  };
  setAirView(null);
  buildTechnicalHeatingFitout(context, m, heating);
  buildWcFitout(context, m, study.wcFitout);
  buildBathroomFitout(context, m, study.bathFitout);

  // The house shows the front glass with closed doors. This close-up also
  // exposes the stationary drum opening and gasket when the door swings out.
  const run = study.bathFitout.builtIn;
  for (const {footprintMm:r,door} of run.appliances) {
    const diameter=(door.diameterMm-85)/1000;
    const drum = CreateCylinder('Otvor bubna',{diameter,height:.002,tessellation:48},scene);
    drum.rotation.x=Math.PI/2;
    drum.position.set(sceneXM((r.x0+r.x1)/2),door.centerElevationMm/1000,sceneZM(run.footprintMm.y0-18));
    drum.material=m.blackGlass;
    const gasket=CreateTorus('Tesnenie bubna',{diameter,thickness:.033,tessellation:48},scene);
    gasket.rotation.x=Math.PI/2;
    gasket.position.copyFrom(drum.position);
    gasket.material=charcoal;
  }
  // Two slim shelves stay within the depth of the existing basin. Keep the trap
  // accessible from the front and leave the floor below entirely clear.
  if (study.wcShift) {
    const sink = study.wcFitout.basin.footprintMm;
    const {x1:x,y0,y1}=sink;
    box('Dubová polica pod umývadlom',rect(x-308,y0,x,y1),342,368,m.kitchenFront);
    box('Dubový lem pod umývadlom',rect(x-308,y0,x-218,y1),674,700,m.kitchenFront);
    for (const y of [y0,y1-210]) box('Výrez na sifón',rect(x-218,y,x,y+210),674,700,m.kitchenFront);
    for (const y of [y0,y1-19]) box('Bočnica pod umývadlom',rect(x-308,y,x,y+19),368,674,m.kitchenFront);
    for (const [i,mat] of [m.bedroomLinen,m.childSage,m.bedroomLinen].entries()) {
      const towel = createUpholsteredBox(scene,'Zložený uterák',rect(x-285,y0+42,x-54,y0+214),.062,.368+i*.062,.018);
      towel.material=mat;
      towel.receiveShadows=true;
    }
    const cap=scene.meshes.find(mesh=>mesh.name.endsWith('WALL-HUNG-WC · horná doska modulu'));
    if (cap) cap.material=m.kitchenFront;
    fullHeight.push(box('Osvetlenie zrkadla',rect(x-35,y0+64,x-16,y1-64),1760,1773,m.warmLight));
  }

  // The cut removes the roof and the part of the flue well above the ceiling.
  // Show the actual branch height and external diameter down to the mounting plate.
  const stack = heating.flue.stack;
  for (const mesh of scene.meshes) {
    if (mesh.name.includes(' · CHIMNEY · ') && (mesh.name.endsWith('čierny plášť') || mesh.position.y > 2600/1000))
      fullHeight.push(mesh);
    if (/horná skrinka nad zrkadlom|vetraná horná skrinka|súvislá horná línia|odvetrávacia štrbina|zapustené LED nad spotrebičmi|HYDRAULIC-RESERVE|SAFETY-GROUP/.test(mesh.name))
      fullHeight.push(mesh);
  }
  const shaft = scene.meshes.find(mesh=>mesh.name.endsWith('CHIMNEY · čierny plášť'))!;
  const cutStack = shaft.clone('Rez vonkajšieho komína', null)!;
  const height = 2600-stack.baseElevationMm;
  cutStack.scaling.y *= height/(stack.topElevationMm-120-stack.baseElevationMm);
  cutStack.position.y = (stack.baseElevationMm+height/2)/1000;
  cutEdges.push(cutStack);

  return {
    doors,
    setAirView,
    setExterior,
    setOpen(part: 'bath' | null) {
      for (const d of doors) if (d.subject==='APPLIANCE_DOOR') d.apply(part==='bath'?1:0,0);
    },
    setCutaway(cutaway:boolean) {
      for (const mesh of fullHeight) mesh.setEnabled(!cutaway);
      for (const mesh of cutEdges) mesh.setEnabled(cutaway);
    },
  };
}
