import earcut from 'earcut';
import { KYLIE, kylieFront, kylieProfile, type LocalPoint } from './kylie-xtra';

// Local right, distance forward from the back panel, height above the oak base.
// Clockwise on the stove front, counter-clockwise on horizontal top faces.
type V = [number,number,number];
type Profile = LocalPoint[];
type MapPoint = (x:number,y:number,n:number)=>V;
const horizontal:MapPoint = (x,d,h)=>[x,d,h];
const vertical:MapPoint = (x,z,n)=>[x,-n,z];
const rect = (x0:number,y0:number,x1:number,y1:number):Profile =>
  [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];

function rounded(x:number,y:number,w:number,h:number,r:number,n=12):Profile {
  const loop:Profile=[];
  for(let k=0;k<4;k++){
    const cx=x+(k===0||k===3?1:-1)*(w/2-r);
    const cy=y+(k<2?1:-1)*(h/2-r);
    for(let i=0;i<=n;i++){
      const a=(k+i/n)*Math.PI/2;
      loop.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);
    }
  }
  return loop;
}
const circle = (x:number,y:number,r:number,n=48):Profile =>
  Array.from({length:n},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n)]);

export class StovePart {
  readonly vertices:V[]=[];
  readonly indices:number[]=[];
  readonly uvs:LocalPoint[]=[];
  constructor(readonly label:string,readonly finish:string) {}
  private point(p:V,uv?:LocalPoint){
    this.vertices.push(p);
    this.uvs.push(uv??[(p[0]+p[1]*.43)/420,(p[2]+p[1]*.67)/420]);
  }
  quad(a:V,b:V,c:V,d:V,uv?:Profile){
    const j=this.vertices.length;
    [a,b,c,d].forEach((p,i)=>this.point(p,uv?.[i]));
    this.indices.push(j,j+1,j+2,j,j+2,j+3);
  }
  band(low:V[],high:V[]){
    const j=this.vertices.length, count=low.length;
    low.forEach((p,i)=>{this.point(p); this.point(high[i]);});
    for(let i=0;i<count;i++){
      const a=j+i*2,b=j+((i+1)%count)*2;
      this.indices.push(a,b,b+1,a,b+1,a+1);
    }
  }
  prism(loop:Profile,low:number,high:number,place:MapPoint=horizontal,holes:Profile[]=[]){
    const contours=[loop,...holes], points=contours.flat();
    const starts=holes.map((_,i)=>contours.slice(0,i+1).flat().length);
    const triangles=earcut(points.flat(),starts);
    for(const z of [low,high]){
      const j=this.vertices.length;
      points.forEach(([x,y])=>this.point(place(x,y,z)));
      const order=z===high?triangles:[...triangles].reverse();
      for(const i of order)this.indices.push(j+i);
    }
    for(const path of contours){
      const edge=path===loop?path:[...path].reverse();
      edge.forEach(([x,y],i)=>{
        const [u,v]=edge[(i+1)%edge.length];
        this.quad(place(x,y,low),place(u,v,low),place(u,v,high),place(x,y,high));
      });
    }
  }
  box(x:number,d:number,z:number,w:number,l:number,h:number){
    this.prism(rect(x-w/2,d-l/2,x+w/2,d+l/2),z-h/2,z+h/2);
  }
  front(shape:Profile,back:number,front:number,holes:Profile[]=[]){
    this.prism(shape,-front,-back,vertical,holes);
  }
}

function casing(p:ReturnType<typeof parts>){
  const half=KYLIE.width/2, height=KYLIE.height;
  const front=(x:number)=>kylieFront(x)-13;
  // A folded U, open towards the room. Three independent curved fascias
  // leave a real opening all the way through the middle panel.
  const sides:Profile=[[-152,0],[152,0],[half,341],[half-11,341],[146,10],
    [-146,10],[-half+11,341],[-half,341]];
  p.Guard.prism(kylieProfile,0,height);
  p.Shell.prism(sides,65,height-6);
  p.Plinth.prism(kylieProfile,4,65);
  p.Reveal.prism(kylieProfile.map(([x,d])=>[x*.99,d*.99]),0,4);
  const lip:Profile=Array.from({length:41},(_,i)=>{
    const x=(i/20-1)*280; return [x,front(x)];
  });
  const fascia:Profile=[[-280,305],[280,305],...[...lip].reverse()];
  p.Upper.prism(fascia,982,height-8);
  p.Lower.prism(fascia,70,467);
  for(const z of [467,976])
    p.Reveal.prism([[-280,312],[280,312],...[...lip].reverse().map(([x,y]):LocalPoint=>[x,y-6])],z,z+5);
  for(const sign of [-1,1]){
    p.Stiles.box(sign*291,326,730,20,28,1330);
    p.Reveal.box(sign*282,336,730,5,12,1330);
    for(let j=0;j<4;j++)p.Slots.box(sign*(277-j*5),289-j*11,91,5,9,38);
  }
  // Narrow shadow joint around the cast-iron door. The rounded cut-out
  // follows the chamber rather than lying on top of a solid stove.
  const curved:MapPoint=(x,z,n)=>[x,front(x)-n,z];
  const surround=lip.map(([x]):LocalPoint=>[x,473]).concat([...lip].reverse().map(([x]):LocalPoint=>[x,975]));
  p.Shell.prism(surround,0,11,curved,[rounded(0,727,454,452,131)]);
  const slots=kylieSlots();
  p.Lid.prism(kylieProfile,height-6,height,horizontal,[...slots,circle(0,KYLIE.outlet.fromBack,66)]);
  p.Slots.prism(kylieProfile.map(([x,d])=>[x*.975,5+d*.975]),height-12,height-7);
  p.Reveal.prism(kylieProfile.map(([x,d])=>[x*.98,3+d*.98]),65,69);
  p.Lever.front(rounded(0,height+10,34,32,3,3),363,368);
  for(const sign of [-1,1]){
    const slash:Profile=[[-8,height+11-sign*7],[-6,height+11-sign*9],
      [8,height+11+sign*7],[6,height+11+sign*9]];
    p.Latch.front(sign>0?slash:slash.reverse(),368,369);
  }
  fitOutlet(p);
}

function kylieSlots() {
  const slots:Profile[]=[];
  for(let i=-7;i<=7;i++){
    const x=i*34, y=238-69*(i/7)**2;
    const length=kylieFront(x)-y-35;
    const slot=rounded(0,0,13,length,6,5).map(([a,b]):LocalPoint=>[x+a+b*i*.047,y+length/2+b]);
    slots.push(slot);
  }
  return slots;
}

function fitOutlet(p:ReturnType<typeof parts>) {
  const height=KYLIE.height;
  const {diameter,fromBack}=KYLIE.outlet;
  const z=KYLIE.pipe.start-KYLIE.hearth.thickness;
  p.Collar.prism(circle(0,fromBack,83),height-1,height+16);
  p.Throat.prism(circle(0,fromBack,diameter/2),height+15,height+51);
  const ring=(r:number,h:number):V[]=>circle(0,fromBack,r).map(([x,d])=>[x,d,h]);
  p.Throat.band(ring(diameter/2,height+51),ring(KYLIE.pipe.diameter/2,z-30));
  p.Throat.prism(circle(0,fromBack,KYLIE.pipe.diameter/2),z-30,z);
  p.Collar.prism(circle(0,fromBack,KYLIE.pipe.diameter/2+2),z-11,z+2);
}

function door(p:ReturnType<typeof parts>){
  const frame=(w:number,r:number,d:number,bend=0):V[]=>
    rounded(0,727,w,w-5,r,16).map(([x,h])=>[x,d-bend*(x/250)**2,h]);
  // Roll the outer and inner edges of the bezel; the inset pane stays flat.
  const rings=[frame(500,148,384,50),frame(500,148,413),frame(498,147,418),
    frame(492,144,421),frame(464,130,421),frame(457,127,418),
    frame(450,124,411),frame(448,123,404),frame(448,123,365,45)];
  rings.forEach((a,i)=>p.Rim.band(rings[(i+1)%rings.length],a));
  p.Glass.front(rounded(0,727,452,447,126),400,404);
  p.Reveal.front(rounded(0,727,458,453,129),389,400,[rounded(0,727,439,434,118)]);
  for(const z of [595,855]){
    p.Hinges.prism(circle(-251,383,10,20),z-30,z+30);
    p.Hinges.box(-249,370,z,25,32,33);
  }
  p.Latch.box(256,389,727,21,75,31);
  p.Latch.box(269,420,727,26,12,39);
  p.Handle.front(rounded(276,727,31,168,7),409,440);
  p.Hinges.front(circle(0,407,29),385,412);
  p.Dial.front(circle(0,407,24),407,429);
  p.Hinges.front(circle(250,407,12),344,357);
  p.Dial.front(circle(250,407,9),356,362);
}

function firebox(p:ReturnType<typeof parts>){
  const {width,height,depth}=KYLIE.chamber;
  const w=width/2, b=400-depth, z=528, top=z+height;
  // The lining narrows at the rear to fit between the two chamfered
  // side panels. Recess the front corners behind the curved iron skin.
  const lining:Profile=[[-186,b-9],[186,b-9],[w+9,184],[w+9,334],[-w-9,334],[-w-9,184]];
  p.Chamber.prism(lining,z-17,z);
  p.Chamber.prism(lining,top,top+82);
  const inner:Profile=[[w,334],[w,185],[182,b],[-182,b],[-w,185],[-w,334]];
  p.Chamber.prism([...lining.slice(0,4),...inner,...lining.slice(4)],z,top);
  for(const sign of [-1,1]){
    for(let i=0;i<5;i++)p.Chamber.box(sign*(w-1),195+i*29,712,3,4,320);
  }
  p.Grate.front(rounded(0,727,462,457,129),332,392,[rounded(0,710,width,height,74)]);
  p.Grate.front(rounded(0,557,346,35,11),321,355);
  for(let i=-7;i<=7;i++)p.Grate.box(i*22,337,577,7,9,24);
  // Split timber at three different slopes. The U coordinate goes along
  // the grain, which also drives the ember cracks in the Unreal material.
  for(const [x,d,h,length,r,dy,dz] of [[-12,239,578,308,37,42,-19],[14,277,608,257,32,-35,31],[-37,223,639,212,25,48,20]]){
    const ring=(t:number):V[]=>Array.from({length:13},(_,i)=>{
      const a=i/13*2*Math.PI, radius=r*(.91+.1*Math.sin(i*3.1+length));
      return [x+length*t,d+t*dy+radius*Math.cos(a),h+t*dz+radius*Math.sin(a)];
    });
    const l=ring(-.5),rgt=ring(.5);
    for(let i=0;i<l.length;i++){
      const j=(i+1)%l.length;
      p.Logs.quad(l[i],l[j],rgt[j],rgt[i],[[0,i/13],[0,(i+1)/13],[1,(i+1)/13],[1,i/13]]);
    }
    const ends=circle(0,0,r*.98,13);
    for(const t of [-.5,.5]){
      p.Logs.prism(ends,t*length-1,t*length+1,(u,v,n)=>[x+n,d+t*dy+u,h+t*dz+v]);
    }
  }
  for(let i=-5;i<=5;i++)for(let j=0;j<5;j++){
    const r=11+4*Math.sin(i*7+j*3);
    p.Embers.prism(circle(i*32+4*Math.cos(j),166+j*35,r,7),z,z+10+r);
  }
  // Staggered sheets cutting into the log pile. The UV offset selects the
  // phase of each flame in both the procedural web texture and UE's atlas.
  for(const [i,[x,d,h,w,skew]] of [[-86,242,257,194,-27],[68,203,307,196,31],[11,306,185,173,25],[-7,166,290,152,-18],[125,258,163,125,-20]].entries()){
    const u=i*2;
    p.Flames.quad([x-w/2,d-skew,566],[x-w/2,d-skew,566+h],[x+w/2,d+skew,566+h],[x+w/2,d+skew,566],
      [[u,0],[u,1],[u+1,1],[u+1,0]]);
  }
}

function parts(){
  return {
    Guard:new StovePart('kolízny obal','invisible'),
    Shell:new StovePart('skosené boky a rám ohniska','iron'),
    Upper:new StovePart('horný akumulačný diel','iron'),
    Lower:new StovePart('spodný panel','iron'),
    Stiles:new StovePart('bočné lemy','edge'),
    Reveal:new StovePart('škáry a tesnenie','dark'),
    Lid:new StovePart('horná mriežka','iron'),
    Slots:new StovePart('prieduchy','dark'),
    Lever:new StovePart('páčka Xtra','edge'),
    Plinth:new StovePart('dubový sokel','oak'),
    Rim:new StovePart('liatinové dvierka','cast'),
    Glass:new StovePart('ploché sklo so zaoblenými rohmi','glass'),
    Handle:new StovePart('drevená rukoväť','oak'),
    Hinges:new StovePart('závesy a kovania','dark'),
    Latch:new StovePart('západka','edge'),
    Dial:new StovePart('drevený regulátor vzduchu','oak'),
    Chamber:new StovePart('výstelka ohniska','chamber'),
    Grate:new StovePart('rošt','cast'),
    Logs:new StovePart('polená','char'),
    Embers:new StovePart('uhlíky','coal'),
    Flames:new StovePart('plamene','flame'),
    Collar:new StovePart('objímky','dark'),
    Throat:new StovePart('prechod Ø130 na Ø150 mm','edge'),
    Hearth:new StovePart('sklenená podložka','clear'),
  };
}

export function kylieGeometry(){
  const p=parts();
  casing(p);
  door(p);
  firebox(p);
  const {halfWidth:w,front}=KYLIE.hearth;
  const plate:Profile=[[-215,-35],[215,-35],[w,352],[w,front-65]];
  for(let i=1;i<=16;i++)plate.push([w*Math.cos(Math.PI*i/16),front-65+65*Math.sin(Math.PI*i/16)]);
  plate.push([-w,352]);
  p.Hearth.prism(plate,-KYLIE.hearth.thickness,0);
  return p;
}
