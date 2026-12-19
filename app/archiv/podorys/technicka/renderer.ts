import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { buildCoreScene } from '@/lib/archive/technical-room-scene';
import { CORE_DOORS, type CameraView, type CoreStudy } from '@/lib/archive/technical-room-study';
import { sceneXM, sceneZM } from '@/lib/twin-render-frame';

const point = (x:number,y:number,height:number) => new Vector3(sceneXM(x),height,sceneZM(y));
export type StudyRenderer = ReturnType<typeof mountPreview>;

// One WebGL context per canvas. A different camera only changes the cut and lighting.
export function mountPreview(canvas: HTMLCanvasElement) {
  const engine = new Engine(canvas, true, { powerPreference:'low-power', preserveDrawingBuffer:true });
  engine.setHardwareScalingLevel(1/Math.min(window.devicePixelRatio || 1,1.6));
  let room: ReturnType<typeof createRoom> | undefined;
  const observer = new ResizeObserver(() => {
    engine.resize();
    room?.resize();
  });
  observer.observe(canvas);
  return {
    show(study: CoreStudy, view: CameraView, open: boolean) {
      if (room?.study !== study) {
        room?.dispose();
        room = createRoom(engine, canvas, study);
      }
      return room.setView(view,open);
    },
    dispose() {
      observer.disconnect();
      room?.dispose();
      engine.dispose();
    },
  };
}

function createRoom(engine: Engine, canvas: HTMLCanvasElement, study: CoreStudy) {
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  scene.imageProcessingConfiguration.exposure = 1.04;
  scene.clearColor = Color4.FromHexString('#f0f3f2ff');
  scene.skipPointerMovePicking = true;

  const orbit = new ArcRotateCamera('Nadhľad', Math.PI/2+.11, .38, 17, point(25300,8830,.65), scene);
  orbit.minZ=.025;
  orbit.lowerBetaLimit=.03;
  orbit.upperBetaLimit=1.28;
  orbit.lowerRadiusLimit=5;
  orbit.upperRadiusLimit=30;
  orbit.wheelDeltaPercentage=.045;
  orbit.panningSensibility=0;
  orbit.fov=.41;
  const eye = new FreeCamera('Výška očí', Vector3.Zero(),scene);
  eye.minZ=.035;
  const ambient = new HemisphericLight('Rozptýlené svetlo', new Vector3(.3,1,.2), scene);
  ambient.groundColor=Color3.FromHexString('#bfb7ab');
  const sun = new DirectionalLight('Svetlo zhora',new Vector3(-.25,-1,.3),scene);
  sun.position=point(26600,10600,7);
  sun.intensity=1.12;
  const lamp = new SpotLight('Stropné svetlo',point(26030,9640,2.52),Vector3.Down(),2.69,.55,scene);
  lamp.diffuse=Color3.FromHexString('#fff2db');
  lamp.range=4.2;
  const model = buildCoreScene(scene,study);
  const shadows = [sun,lamp].map((light,i) => {
    light.shadowMinZ = .1;
    light.shadowMaxZ = i===0 ? 14 : 4.2;
    const generator = new ShadowGenerator(1024,light);
    generator.usePercentageCloserFiltering=true;
    generator.bias=.00015;
    generator.normalBias=.012;
    return generator;
  });

  // Keep the last frame on screen while the user is reading the dimensions.
  let dirty = true, current: CameraView = 'overview';
  const render = () => {
    if (!dirty && !(current === 'overview' &&
        (orbit.inertialAlphaOffset || orbit.inertialBetaOffset || orbit.inertialRadiusOffset))) return;
    dirty = false;
    scene.render();
  };
  scene.onPointerObservable.add(() => { dirty = true; });
  scene.onKeyboardObservable.add(() => { dirty = true; });
  // Look past the round tank from the corner by the side entrance, including
  // the floor below the heater and duct height even in the narrower studies.
  const serviceView = study.equipment
    ? { pose:[point(study.equipment.ventilation.footprintMm.x1+1990,10450,.92),point(25000,9310,1.28),point(26030,9650,2.52)], fov:1.30, fill:.78 }
    : { pose:[point(26960,9300,1.37),point(25160,9940,1.21),point(25750,9620,2.52)], fov:1.4, fill:.52 };
  const fieldOfView = {
    overview:orbit.fov, entry:1.23, passage:1.38, service:serviceView.fov, duct:.85, kitchen:.98, climate:1.01, bath:1.28, wc:1.28,
  };
  const air = study.view==='wider'&&!study.bay;
  const resize = () => {
    const aspect = engine.getRenderWidth()/engine.getRenderHeight();
    orbit.radius=Math.max(16.2,17.4/aspect);
    const span=current==='climate' ? (air ? .7 : .8) : current==='duct' ? .68 : current==='kitchen' ? .72 : 1;
    eye.fov=Math.max(fieldOfView[current],2*Math.atan(span/aspect));
    dirty = true;
  };
  const setView=async (view: CameraView, open: boolean)=>{
    current=view;
    const overhead=view==='overview';
    const cutaway=overhead || view==='duct';
    const entrance=view==='entry' || view==='passage';
    model.setCutaway(cutaway);
    model.setExterior(view==='climate' || view==='passage' || view==='kitchen');
    model.setAirView(view==='duct'||view==='kitchen'||view==='overview'?view:null);
    model.setOpen(open && view==='bath' ? view : null);
    scene.activeCamera=overhead?orbit:eye;
    for (const door of model.doors) {
      if (door.id===CORE_DOORS.kitchen.id) door.apply(entrance?1:0,0);
      if (door.id===study.entry.door.id) door.apply(view==='passage'?1:0,0);
      if (door.id===CORE_DOORS.wc.id) door.apply(view==='wc'?1:0,0);
    }
    sun.setEnabled(cutaway || view==='climate');
    lamp.setEnabled(!cutaway);
    ambient.intensity=cutaway ? .67 : entrance ? .69 : view==='service' ? serviceView.fill : view==='kitchen' ? .74 : .52;
    orbit.detachControl();
    if (overhead) {
      orbit.attachControl(canvas, false);
    } else {
      const {axisY, moveMm}=study.entry;
      const poses = {
        entry:[point(26481,10640,1.58),point(26185,8320,.90),point(26030,9640,2.52)],
        passage:[point(25950,10450,1.60),point(27280,axisY-398,1.20),point(26500,axisY+150,2.52)],
        service:serviceView.pose,
        duct:[point(27020,8640,5.1),point(26250,10600,1.89),point(26030,9640,2.52)],
        kitchen:[point(26710,13200,1.86),point(26260,11012,2.08),point(25800,12550,3.35)],
        climate:[point(air?30700:30440,9410+moveMm,1.38),point(28150,9960+moveMm,air?1.24:1.06),point(29500,10000+moveMm,2.52)],
        bath:[point(23610,6680,1.49),point(23667,8470,1.14),point(23760,7480,2.52)],
        wc:[point(22760,10201,1.56),point(23940,9660,.95),point(23680,9800,2.52)],
      };
      const [position,target,light]=poses[view];
      eye.position.copyFrom(position);
      eye.setTarget(target);
      lamp.position.copyFrom(light);
      lamp.direction=view==='kitchen'?point(26481,11012,2.4).subtract(light).normalize():Vector3.Down();
      lamp.intensity=entrance?4.2:view==='service'?3.6:view==='kitchen'?6:2.6;
    }
    const map = shadows[cutaway || view==='climate'?0:1].getShadowMap()!;
    map.renderList = scene.meshes.filter(mesh => mesh.isEnabled() && mesh.isVisible && mesh.visibility>0 &&
      !/Strop|Podlaha|navigačný obrys/.test(mesh.name));
    resize();
    // A switchover between the two light types can trigger shader compilation.
    scene.render();
    await scene.whenReadyAsync();
    if (scene.isDisposed || current!==view) return;
    scene.render();
    engine.runRenderLoop(render);
  };
  return {
    study, resize, setView,
    dispose() {
      engine.stopRenderLoop(render);
      scene.dispose();
    },
  };
}
