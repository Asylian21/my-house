import { StovePart } from "./kylie-geometry";
import { LIVING_GABLE } from "./living-gable";
import { KYLIE } from "./kylie-xtra";
import { SCENE_CENTER_MM } from "./twin-render-frame";

// Room coordinates, in millimetres. Keep the 400 mm system on its original
// axis. Independent room-side finishes meet the TV front and window reveal.
const rear=SCENE_CENTER_MM.y-LIVING_GABLE.wallY, widthMm=400, shaftX=6543;
const windowX=LIVING_GABLE.westJambX-SCENE_CENTER_MM.x;
const finishWidth=windowX-(shaftX-widthMm/2);
const originalY=SCENE_CENTER_MM.y-KYLIE.axis.y;
const face=rear+LIVING_GABLE.depth;
const axisY=face+300;

export const K1 = {
  system: "PLEWA M.KE 16",
  source: "https://www.plewa.de/wp-content/uploads/2023/04/Produktdatenblatt_M.KE_2023-Web.pdf",
  shaft: { x: shaftX, y: rear+widthMm/2, width: widthMm, liner: 160, top: 6160 },
  finish: { width: finishWidth, depth: LIVING_GABLE.depth, extension: finishWidth-widthMm },
  stoveTravel: axisY-originalY,
  stove: {
    x: KYLIE.axis.x-SCENE_CENTER_MM.x, y: axisY,
    z: KYLIE.height+KYLIE.hearth.thickness, bore: KYLIE.outlet.diameter,
  },
  elbow: { radius: 130, height: 1740 },
  terrace: { face: -8771, window: windowX },
  hatch: { x: shaftX, height: 670, width: 240, length: 330, pivot: [6423,-8823,670], swing: -98 },
} as const;

type V = [number,number,number];
type Profile = [number,number][];
const {shaft,stove,elbow,terrace,hatch} = K1;
const {x,y,width} = shaft;
const half = width/2;
const tau=2*Math.PI;
const profile = (cx:number,cy:number,w:number,h:number,b:number):Profile => {
  const l=cx-w/2,r=cx+w/2,d=cy-h/2,t=cy+h/2;
  return [[l+b,d],[r-b,d],[r,d+b],[r,t-b],[r-b,t],[l+b,t],[l,t-b],[l,d+b]];
};
const round = (cx:number,cy:number,r:number,n=48):Profile =>
  Array.from({length:n},(_,i)=>[cx+r*Math.cos(i*tau/n),cy+r*Math.sin(i*tau/n)]);
const front = (part:StovePart,path:Profile,y0:number,y1:number,holes:Profile[]=[]) =>
  part.prism(path,-y1,-y0,(x,z,d)=>[x,-d,z],holes);

function flue(pipe:StovePart,trim:StovePart){
  const length=Math.hypot(x-stove.x,y-stove.y);
  const ax=(x-stove.x)/length,ay=(y-stove.y)/length;
  const {radius:r,height:z}=elbow;
  const bore=stove.bore/2;
  const meet=(face-stove.y)/ay;
  // Sweep one continuous centreline from the top socket to the riser.
  // 't' rotates the section from a vertical run to a horizontal one.
  const ring=(d:number,h:number,t:number,radius=bore):V[] =>
    round(0,0,radius,64).map(([a,b])=>[
      stove.x+ax*d-ay*a-ax*b*Math.cos(t),
      stove.y+ay*d+ax*a-ay*b*Math.cos(t),
      h+b*Math.sin(t),
    ]);
  const run=[ring(0,stove.z+8,0)];
  for(let i=0;i<=24;i++){
    const t=i*Math.PI/48;
    run.push(ring(r*(1-Math.cos(t)),z-r+r*Math.sin(t),t));
  }
  run.push(ring(meet+23,z,Math.PI/2));
  for(let i=1;i<run.length;i++)pipe.band(run[i-1],run[i]);
  trim.prism(round(stove.x,stove.y,83),stove.z-1,stove.z+16);
  trim.prism(round(stove.x,stove.y,68),stove.z+16,stove.z+34);
  trim.prism(round(stove.x,stove.y,bore+1.6),z-r-3,z-r+1);
  trim.band(ring(r+5,z,Math.PI/2,bore+1.6),ring(r+9,z,Math.PI/2,bore+1.6));
  const port=stove.x+ax*meet;
  front(trim,round(port,z,96),face-1,face+6);
  front(trim,round(port,z,82),face+5,face+16);
  // A shallow rolled edge catches the light on the wall plate.
  pipe.band(round(port,z,95).map(([px,h])=>[px,face+6,h]),
            round(port,z,89).map(([px,h])=>[px,face+9,h]));
}

function tower(body:StovePart,stack:StovePart,apron:StovePart,crown:StovePart,vent:StovePart){
  const roof=(px:number)=>3125+(px-5840)*.697;
  const upper=shaft.top-135;
  // A single plaster face continues to the reveal, including the rear
  // corner. A bevel or a projecting skirting there would leave a notch.
  const left=x-half, right=terrace.window;
  const plaster:Profile=[[left,rear],[right,rear],[right,face-5],[right-5,face],[left,face]];
  body.prism(plaster,0,1,(px,py,t)=>[px,py,t*(roof(px)-60)]);
  stack.prism(profile(x,y,width,width,3),0,1,(px,py,t)=>[px,py,t?upper:roof(px)-64]);
  // The ceramic liner and cap are centred on the riser, clear of the solar array.
  const skirt=(a:number,z:number):V[]=>
    profile(x,y,a,a,4).map(([px,py])=>[px,py,roof(px)+z]);
  const bands=[skirt(560,4),skirt(560,14),skirt(442,18),skirt(424,46),
    skirt(424,157),skirt(416,167),skirt(401,167)];
  for(let i=1;i<bands.length;i++)apron.band(bands[i-1],bands[i]);
  for(let h=3850;h<upper;h+=310)apron.prism(profile(x,y,404,404,4),h,h+5);
  const outlet=profile(x,y,shaft.liner,shaft.liner,18);
  apron.prism(profile(x,y,426,426,3),upper-45,upper+5);
  crown.prism(profile(x,y,520,520,6),upper-9,upper+13,undefined,[outlet]);
  apron.prism(profile(x,y,494,494,6),upper+13,upper+20,undefined,[outlet]);
  vent.prism(profile(x,y,210,210,23),upper+20,shaft.top,undefined,[outlet]);
  crown.prism(profile(x,y,218,218,24),shaft.top-23,shaft.top,undefined,[outlet]);
  for(const a of [-1,1]) for(const b of [-1,1])
    crown.box(x+167*a,y+167*b,upper+90,16,16,145);
  const cap=profile(x,y,478,478,4);
  apron.prism(cap,shaft.top+24,shaft.top+35);
  apron.band(cap.map(([x,y])=>[x,y,shaft.top+35]),
    profile(x,y,220,220,3).map(([x,y])=>[x,y,shaft.top+58]));
  apron.prism(profile(x,y,220,220,3),shaft.top+56,shaft.top+59);
}

function cleanout(frame:StovePart,seat:StovePart,leaf:StovePart,latch:StovePart){
  const {x:cx,height:z,width:w,length:h}=hatch;
  const panel=(width:number,height:number,b=4)=>profile(cx,z,width,height,b);
  // Outer weather seal, fixed jamb and a second closed inner inspection cap.
  // The cladding ends at -8771. The hinge opens into negative Y.
  front(frame,panel(294,386),terrace.face-12,terrace.face+3);
  front(seat,panel(282,374),-8791,-8783,[panel(245,337)]);
  front(frame,panel(256,351),-8806,-8787,[panel(225,316)]);
  front(seat,panel(201,254,13),-8793,-8782);
  front(frame,panel(172,223,10),-8798,-8792);
  seat.box(cx,-8803,z,79,10,19);
  frame.box(cx,-8792,z+191,301,43,9);
  for(const dz of [-171,171]) for(const dx of [-130,130])
    front(frame,round(cx+dx,z+dz,4,12),-8794,-8790);
  // Only these two pieces pivot. The seam around the powder coated door,
  // the hinges and the quarter-turn latch remain legible across the terrace.
  front(leaf,panel(w,h),-8818,-8807);
  front(leaf,panel(w-12,h-12),-8821,-8817,[panel(w-17,h-17)]);
  front(leaf,panel(w-30,h-30),-8819,-8818);
  for(const side of [-1,1]){
    const hz=z+side*113;
    leaf.box(cx-112,-8820,hz,22,6,42);
    frame.box(cx-131,-8801,hz,16,23,50);
    latch.prism(round(hatch.pivot[0],hatch.pivot[1],5,20),hz-23,hz+23);
    for(const d of [-1,1]) front(latch,round(cx-106,hz+13*d,2.25,12),-8825,-8822);
  }
  front(latch,round(cx+91,z,14),-8825,-8818);
  front(leaf,round(cx+91,z,9),-8827,-8824);
  front(latch,round(cx+91,z,6,4),-8832,-8827);
  latch.box(cx+91,-8836,z-10,7,9,31);
}

export function k1Masonry(){
  const p={
    Chase:new StovePart("Omietnutý komín pri okne","plaster"),
    Elbow:new StovePart("Dymovod Ø130 s oblúkom","iron"),
    Trim:new StovePart("Manžety a rozeta","black"),
    Stack:new StovePart("Nadstrešný plášť","graphite"),
    Apron:new StovePart("Oplechovanie a strieška","black"),
    Crown:new StovePart("Krycia doska a obruba","steel"),
    Vent:new StovePart("Ústie komína","iron"),
    Frame:new StovePart("Zárubňa čistiaceho otvoru","black"),
    Seat:new StovePart("Vnútorný uzáver a lem","zinc"),
    Leaf:new StovePart("Čistiace dvierka z terasy","graphite"),
    Latch:new StovePart("Závesy a západka","steel"),
  };
  flue(p.Elbow,p.Trim);
  tower(p.Chase,p.Stack,p.Apron,p.Crown,p.Vent);
  cleanout(p.Frame,p.Seat,p.Leaf,p.Latch);
  return p;
}
