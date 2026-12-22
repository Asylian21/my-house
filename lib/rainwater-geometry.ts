import { Sheet } from './roof-metalwork';
import { type XYZ } from './roof-drainage';
import { buffer, drivewayDrain, filter, gardenBasin, gardenTank as tank, gardenTap, nodes, runs } from './rainwater-site';

// Plan millimetres. Pipe elevations in gravity runs refer to the underside.
// Build the same three-dimensional route and fittings for both renderers.
const up:XYZ=[0,0,1],down:XYZ=[0,0,-1];
const add=(a:XYZ,b:XYZ,f=1)=>a.map((v,i)=>v+b[i]*f) as XYZ;
const unit=(v:XYZ)=>v.map(x=>x/Math.hypot(...v)) as XYZ;
const cross=([a,b,c]:XYZ,[x,y,z]:XYZ):XYZ=>[b*z-c*y,c*x-a*z,a*y-b*x];
function barrel(m:Sheet,a:XYZ,b:XYZ,r:number,n=20,closed=true){
  const axis=unit(add(b,a,-1));
  const l=unit(cross(axis,Math.abs(axis[2])>.95?[0,1,0]:up)),h=cross(axis,l);
  const pts=Array.from({length:n},(_,i)=>{
    const t=i*Math.PI*2/n;
    return add(l.map(x=>x*r*Math.cos(t)) as XYZ,h,r*Math.sin(t));
  });
  const start=pts.map(p=>add(a,p)),end=pts.map(p=>add(b,p));
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    m.panel([start[i],start[j],end[j],end[i]],pts[i]);
  }
  if(closed){
    m.panel(start,axis.map(v=>-v) as XYZ);
    m.panel(end,axis);
  }
}
function vertical(m:Sheet,x:number,y:number,r:number,z:number,Z:number,n=40){
  barrel(m,[x,y,z],[x,y,Z],r,n);
}
function box(m:Sheet,x:number,y:number,z:number,X:number,Y:number,Z:number){
  const corners=(k:number):XYZ[]=>[[x,y,k],[X,y,k],[X,Y,k],[x,Y,k],[x,y,k]];
  m.strip(corners(z),corners(Z),[[0,-1,0],[1,0,0],[0,1,0],[-1,0,0]]);
  m.panel(corners(Z).slice(0,4),up);
  m.panel(corners(z).slice(0,4),down);
}
function covers(trim:Sheet,metal:Sheet,field:Sheet,deck:Sheet,x:number,y:number,r:number,z:number,overWood=false){
  // A dropped tray below the original lawn leaves the turf continuous.
  // Show just the dark rim and the two accessible lifting sockets.
  const turf=z===-10 || z===-8;
  if (turf){
    const circle=(d:number,h:number)=>Array.from({length:49},(_,i):XYZ=>
      [x+d*Math.cos(i*Math.PI/24),y+d*Math.sin(i*Math.PI/24),h]);
    const outer=circle(r+12,z+3),inner=circle(r-6,z+3);
    const radial=outer.slice(0,48).map(([a,b]):XYZ=>[a-x,b-y,0]);
    trim.strip(outer,circle(r+12,z-90),radial);
    trim.strip(inner,circle(r-6,z-90),radial.map(([a,b]):XYZ=>[-a,-b,0]));
    field.strip(outer,inner,radial.map(()=>up));
    vertical(trim,x,y,r,z-96,z-88);
  }else{
    vertical(trim,x,y,r+14,z-62,z-1);
    vertical(metal,x,y,r+8,z-13,z+1);
    vertical(trim,x,y,r+2,z-6,z+2);
    vertical(overWood?deck:field,x,y,r-5,z-5,z+4);
  }
  // Recessed paired lifting keys with contrasting rolled edges.
  for(const s of [-1,1]){
    const a=x+s*r*(turf?.90:.69);
    vertical(metal,a,y,12,turf?z-86:z+3,z+6,12);
    vertical(trim,a,y,7,z+5,z+7,12);
  }
}
export function serviceGrade(x:number,y:number) {
  if(y>=11200&&y<=13100&&x>=6440&&x<=21040 ||
    x>18040&&x<=21040&&y>13100&&y<22035)return 20;
  if(x>28490&&y>=3040&&y<9150)return -44;
  if(x>=6490&&x<=10690&&y<3000)return -14;
  return -10;
}

// The linear grate at the gate stays in the built scene even when the circular
// inspection covers are put aside. Older exports used a single batch for both.
function grate(trim:Sheet,rims:Sheet){
  const {x0,x1,y}=drivewayDrain;
  box(trim,x0,y-70,-35,x1,y+70,-9);
  for(let i=x0+8;i<x1;i+=30)box(rims,i-6,y-72,-13,i+6,y+72,-6);
  for(const s of [-1,1])box(rims,x0,y+73*s-4,-23,x1,y+73*s+4,-5);
}

export function drivewayGrate(){
  const DriveSlot=new Sheet('Žľab pri vjazde','shadow');
  const DriveGrate=new Sheet('Rošt pri vjazde','fold');
  grate(DriveSlot,DriveGrate);
  return {DriveSlot,DriveGrate};
}

export const inspectionCovers = new Set(['Covers','DeckCovers','ManholeRims','Keyholes']);

export function siteMetalwork({separateGrate=false}={}){
  const network=new Sheet('Strešné zberače','shadow');
  const storage=new Sheet('Akumulácia a filter','metal');
  const reserve=new Sheet('Retenčný priestor','metal');
  const bypass=new Sheet('Prepad a samostatný vjazd','shadow');
  const pump=new Sheet('Tlakové vedenia','fold');
  const trim=new Sheet('Tiene poklopov a štrbiny','shadow');
  const rims=new Sheet('Rámy a úchyty','fold');
  const field=new Sheet('Poklopy v tráve','metal');
  const deck=new Sheet('Zapustené veká pod terasou','roof');
  for(const {points,od,kind} of runs){
    const pressure=kind==='lift'||kind==='irrigation';
    const target=pressure?pump:kind==='drive'||kind==='overflow'?bypass:network;
    const axis=points.map(([x,y,z]):XYZ=>[x,y,z+(pressure?0:od/2)]);
    axis.slice(1).forEach((b,i)=>{
      const a=axis[i],dir=unit(add(b,a,-1));
      barrel(target,a,b,od/2);
      if(!pressure)barrel(target,add(a,dir,od*.65),add(a,dir,od*1.1),od*.555,20,false);
    });
  }
  for(const {id,x,y,z,size} of nodes){
    const level=serviceGrade(x,y);
    const m=id==='F'?storage:id.startsWith('V')?bypass:network;
    vertical(m,x,y,size/2,z-118,level-95);
    for(let i=z+75;i<level-111;i+=125)vertical(m,x,y,size/2+9,i,i+16,28);
    // The trapdoors above the service sockets in the deck follow its grain.
    const inset=level===20;
    covers(trim,rims,field,deck,x,y,id==='F'?300:size/2,level,inset);
  }
  vertical(storage,tank.x,tank.y,tank.radius,tank.top-tank.height,tank.top,72);
  for(let n=0;n<9;n++){
    const z=tank.top-54-n*242;
    vertical(storage,tank.x,tank.y,tank.radius+12,z,z+22,72);
  }
  vertical(storage,tank.lidX,tank.y,tank.lid/2,tank.top-1,-96,48);
  covers(trim,rims,field,deck,tank.lidX,tank.y,tank.lid/2,-8);
  const b=buffer;
  box(reserve,b.x0,b.y0,b.floor,b.x1,b.y1,b.top);
  for(let i=1;i<8;i++){
    const x=b.x0+i*(b.x1-b.x0)/8;
    box(reserve,x-14,b.y0-10,b.floor+6,x+14,b.y1+10,b.top+8);
  }
  vertical(reserve,b.lidX,b.lidY,b.lid/2,b.top-1,-96);
  covers(trim,rims,field,deck,b.lidX,b.lidY,b.lid/2,-8);
  // Flush linear grate just inside the boundary, silt chamber on the left.
  const {x0,x1,y}=drivewayDrain;
  box(bypass,x0,y-76,-315,x1,y+76,-22);
  vertical(bypass,x0,y,76,-834,-260);
  if(!separateGrate)grate(trim,rims);
  covers(trim,rims,field,deck,...gardenTap,101,-9);
  vertical(pump,filter.x,filter.y,filter.diameter*.35,filter.out-220,filter.out-90);
  return {Network:network,Storage:storage,Retention:reserve,Bypass:bypass,Pump:pump,
    Covers:field,ManholeRims:rims,Keyholes:trim,DeckCovers:deck,...planting(),
    ...(separateGrate?drivewayGrate():{})};
}

// Illustrate the shallow planted discharge zone without carving the original
// terrain or changing collisions. Grading awaits an on-site infiltration test.
function planting(){
  const shingle=new Sheet('Kamenný vývar pri výtoku','metal');
  const blade=new Sheet('Trávy dažďového záhona','fold');
  const tip=new Sheet('Klasy okrasných tráv','fold');
  let seed=139;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const {x,y,rx,ry}=gardenBasin;
  for(let n=0;n<184;n++){
    const a=rand()*Math.PI*2,r=Math.sqrt(rand()),u=x+720*r*Math.cos(a)+210*Math.cos(3*r),v=y+570+980*r*Math.sin(a);
    const size=34+90*rand(),base=-52+rand()*20;
    const ring=(scale:number,z:number)=>Array.from({length:9},(_,i):XYZ=>[
      u+size*Math.cos(i*Math.PI/4+a)*scale,v+.82*size*Math.sin(i*Math.PI/4+a)*scale,z]);
    const row=ring(1,base),shoulder=ring(.78,base+size*.52),head=ring(.38,base+size*.74);
    shingle.strip(row,shoulder,row.slice(0,8).map(([X,Y]):XYZ=>[X-u,Y-v,10]));
    shingle.strip(shoulder,head,head.slice(0,8).map(()=>up));
    shingle.panel(head.slice(0,8),up);
  }
  for(let n=0;n<78;n++){
    const a=n*2.39996,r=.32+.53*rand(),height=190+230*rand()+82*Math.cos(3*a);
    const u=x+(rx-140)*r*Math.cos(a),v=y+(ry-180)*r*Math.sin(a);
    for(let i=0;i<22;i++){
      const b=2*Math.PI*rand(),c=Math.cos(b),s=Math.sin(b);
      const d=45+rand()*185,h=height*(.73+.46*rand()),w=4+rand()*8;
      const at=(t:number,k:number):XYZ=>[u+(d*(.17+.75*t*t))*c-k*s,v+(d*(.17+.75*t*t))*s+k*c,-62+h*(t*1.72-.93*t*t)];
      for(let j=0;j<3;j++){
        const t=j/3,end=(j+1)/3;
        const verts=[at(t,w*(1-.94*t)),at(t,-w*(1-.94*t)),at(end,-w*(1-.94*end)),at(end,w*(1-.94*end))];
        blade.panel(verts,up);
      }
      if(i%10===0){
        const stalk:XYZ=[u+d*c*.4,v+d*s*.4,h*1.08];
        barrel(blade,[u,v,-65],stalk,2.1,5,false);
        barrel(tip,stalk,add(stalk,[c*47,s*47,76+35*rand()]),5.5,6);
      }
    }
  }
  return {GardenStone:shingle,GardenGrass:blade,GardenHeads:tip};
}
