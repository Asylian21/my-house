import { at, breaks, eaves, edge as e, invert, outlets, roof, seams, skins, type XYZ, type Eave } from './roof-drainage';
import { HOUSE } from './twin-active-house';

type Pair = [number,number];
const minus=(p:XYZ,q:XYZ)=>p.map((v,i)=>v-q[i]) as XYZ;
const cross=([x,y,z]:XYZ,[u,v,w]:XYZ):XYZ=>[y*w-z*v,z*u-x*w,x*v-y*u];
const dot=(p:XYZ,q:XYZ)=>p.reduce((s,v,i)=>s+v*q[i],0);
const up:XYZ=[0,0,1],down:XYZ=[0,0,-1];

/** Hard folds have their own vertices. Triangles are CCW in plan X/Y/up,
 * with projected metre UVs so neither renderer has to stretch a long atlas. */
export class Sheet {
  vertices:XYZ[]=[];
  indices:number[]=[];
  uvs:Pair[]=[];
  constructor(readonly label:string,readonly finish:'roof'|'fold'|'shadow'|'metal'){}
  panel(points:XYZ[],toward:XYZ){
    const [a,b,c]=points;
    const n=cross(minus(b,a),minus(c,a));
    const i=this.vertices.length;
    const facing=dot(n,toward);
    if(Math.abs(facing)<1e-6)throw Error('Invalid fold '+this.label+' '+JSON.stringify(points));
    if(facing<0) points=[...points].reverse();
    const axis=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
    for(const v of points){
      this.vertices.push(v);
      this.uvs.push([v[axis===0?1:0]/1000,v[axis===2?1:2]/1000]);
    }
    for(let j=2;j<points.length;j++)this.indices.push(i,i+j-1,i+j);
  }
  strip(row:XYZ[],other:XYZ[],faces:XYZ[]){
    faces.forEach((dir,i)=>this.panel([row[i],row[i+1],other[i+1],other[i]],dir));
  }
}
function parts(){
  return {
    Skin:new Sheet('Falcovaná krytina','roof'), Folds:new Sheet('Stojaté drážky','fold'),
    Fascia:new Sheet('Zapustená atika · čelný plech','roof'), Hem:new Sheet('Vrátený falc a odkvapnica','fold'),
    Gutter:new Sheet('Žľab so spádovaným dnom','shadow'), Outlet:new Sheet('Vtoky a poistné prepady','metal'),
    Grille:new Sheet('Vyberateľné koše','fold'), Pipes:new Sheet('Skryté zvody v ETICS','shadow'),
    Rake:new Sheet('Oplechovanie štítov','fold'), Junction:new Sheet('Úžľabie a nárožie','metal'),
  };
}
type Kit=ReturnType<typeof parts>;
const dir=(r:Eave,da:number,dd:number,dz=0)=>minus(r.point(da,dd,dz),r.point(0,0,0));
const end=(r:Eave,a:number,ds:Pair[])=>ds.map(([d,z])=>at(r,a,d,z));
const outward=(r:Eave)=>dir(r,0,-1),inward=(r:Eave)=>dir(r,0,1);
const intervals=(values:number[])=>values.slice(1).map((b,i)=>[values[i],b] as const);

function fascia(k:Kit,r:Eave){
  const front=outward(r),back=inward(r);
  const {face:f,lip:l,apronZ:base,crownZ:top,lipZ:rim,spillZ:s,spillHeight:h}=e;
  const section:Pair[]=[[f+31,base+6],[f+5,base+6],[f+2,base+5],[f+2,base+2],[f,base+2],
    [f,top-4],[f+1,top-1],[f+4,top],[l-3,rim],[l,rim-3],[l,rim-5]];
  const frontLow=section[4][1],frontHigh=section[5][1];
  const along=(g:Sheet,a:number,b:number,q:Pair[],normals:XYZ[])=>g.strip(end(r,a,q),end(r,b,q),normals);
  along(k.Hem,r.from,r.to,section.slice(0,5),[down,down,front,down]);
  along(k.Fascia,r.from,r.to,section.slice(5),[front,up,up,up,back]);
  along(k.Gutter,r.from,r.to,[[f+31,base+8],[f+4,base+8],[f+4,base+20]],[down,front]);
  let cursor=r.from;
  // Spillways stay in a metal pan between the ribs, offset from the concealed drop if needed.
  for(const outlet of outlets.filter(o=>o.run===r)){
    const rib=seams.find(t=>t.faceId===r.face&&Math.abs(t.coordinateMm-outlet.station)<e.spillWidth/2+20);
    const center=rib?rib.coordinateMm+(outlet.station<rib.coordinateMm?-1:1)*146:outlet.station;
    const a=center-e.spillWidth/2,b=center+e.spillWidth/2;
    const walls=(a:number,b:number,low:number,high:number)=>{
      along(k.Fascia,a,b,[[f,low],[f,high]],[front]);
      along(k.Gutter,a,b,[[l,Math.max(low,e.invertZ-2)],[l,Math.min(high,rim-5)]],[back]);
    };
    walls(cursor,a,frontLow,frontHigh);
    walls(a,b,frontLow,s);
    walls(a,b,s+h,frontHigh);
    // Actual open throat, folded sill falls outwards. Ends are returned through the apron.
    along(k.Outlet,a,b,[[l,s],[f-9,s-3],[f-9,s-7]],[up,front]);
    along(k.Outlet,a,b,[[l,s+h],[f,s+h]],[down]);
    for(const x of [a,b])k.Outlet.panel(end(r,x,[[l,s],[f-9,s-3],[f,s+h],[l,s+h]]),dir(r,x===a?1:-1,0));
    cursor=b;
  }
  along(k.Fascia,cursor,r.to,[[f,frontLow],[f,frontHigh]],[front]);
  along(k.Gutter,cursor,r.to,[[l,e.invertZ-2],[l,rim-5]],[back]);
}

function pan(k:Kit,r:Eave){
  const {cut,bedEnd,lip,cutZ,pipeWidth,pipeDepth,pipeAxis}=e;
  const bottom=(a:number,d:number)=>at(r,a,d,invert(r,a));
  const inner=(a:number)=>end(r,a,[[bedEnd,invert(r,a)],[cut+6,cutZ-20],[cut+6,cutZ-13]]);
  const a0=(pipeAxis-pipeDepth/2)/r.scale,a1=(pipeAxis+pipeDepth/2)/r.scale;
  const steps=[...breaks(r),...r.stations.flatMap(a=>[a-pipeWidth/2,a+pipeWidth/2])].sort((a,b)=>a-b);
  for(const [a,b] of intervals(steps)){
    const hole=r.stations.some(v=>Math.abs((a+b)/2-v)<pipeWidth/2);
    for(const [low,high] of hole?[[lip,a0],[a1,bedEnd]]:[[lip,bedEnd]]){
      k.Gutter.panel([bottom(a,low),bottom(a,high),bottom(b,high),bottom(b,low)],up);
    }
    k.Gutter.strip(inner(a),inner(b),[up,outward(r)]);
  }
  // An underfold returns behind the exposed weather edge into the trough.
  const drip=(a:number)=>end(r,a,[[cut,cutZ],[cut-2,cutZ-2],[cut-2,cutZ-13],[cut+7,cutZ-15]]);
  k.Hem.strip(drip(r.from),drip(r.to),[up,outward(r),down]);
  for(const a of r.stations)outlet(k,r,a);
  // Stop ends face the channel. The two mitred junctions have no internal end plate.
  for(const a of [r.from,r.to]){
    if(a===r.from?r.startMitre:r.endMitre)continue;
    const normal=dir(r,a===r.from?1:-1,0);
    const z=invert(r,a);
    k.Gutter.panel(end(r,a,[[lip,z],[bedEnd,z],[bedEnd,e.lipZ],[lip,e.lipZ]]),normal);
    k.Gutter.panel(end(r,a,[[bedEnd,z],[cut+6,cutZ-20],[cut+6,cutZ],[bedEnd,e.lipZ]]),normal);
  }
}

function outlet(k:Kit,r:Eave,a:number){
  const {pipeWidth:w,pipeDepth:d,pipeAxis:c,invertZ:z,turnZ:turn,stub}=e;
  const left=dir(r,-1,0),right=dir(r,1,0);
  const rect=(depth:number,height:number,angle=0,t=0)=>[-1,1].flatMap(sign=>
    [1,-1].map(side=>r.point(a+side*sign*(w/2-t),depth+sign*(d/2-t)*Math.cos(angle),height-sign*(d/2-t)*Math.sin(angle))));
  const normals=[outward(r),right,inward(r),left];
  let prev=rect(c,z+.1),inside=rect(c,z+.1,0,2);
  for(let j=0;j<4;j++)k.Pipes.panel([prev[j],prev[(j+1)%4],inside[(j+1)%4],inside[j]],up);
  // Hollow rectangular leader, two swept transitions and a short underground takeoff.
  const rad=124;
  for(let i=0;i<=12;i++){
    const t=i*Math.PI/24;
    const u=c-rad*(1-Math.cos(t)),v=turn+rad*(1-Math.sin(t));
    const next=rect(u,v,t),inner=rect(u,v,t,2);
    for(let j=0;j<4;j++){
      const n=(j+1)%4;
      const face=normals[j].slice() as XYZ;
      if(j===0||j===2)face[2]=(j===0?1:-1)*Math.sin(t);
      const quad=[prev[j],prev[n],next[n],next[j]];
      k.Pipes.panel(quad,face);
      k.Pipes.panel([inside[j],inside[n],inner[n],inner[j]],minus([0,0,0],face));
    }
    prev=next;inside=inner;
  }
  const last=rect(-stub,turn-e.outletFall,Math.PI/2),bore=rect(-stub,turn-e.outletFall,Math.PI/2,2);
  for(let j=0;j<4;j++){
    const n=(j+1)%4;
    k.Pipes.panel([prev[j],prev[n],last[n],last[j]],[up,right,down,left][j]);
    k.Pipes.panel([inside[j],inside[n],bore[n],bore[j]],[down,left,up,right][j]);
    k.Pipes.panel([last[j],last[n],bore[n],bore[j]],outward(r));
  }
  // Raised removable stainless basket. The slots between the ribs stay open.
  const rail=(a0:number,a1:number,d0:number,d1:number,z0:number,z1:number)=>{
    const section=(x:number)=>[[d0,z0],[d0,z1],[d1,z1],[d1,z0],[d0,z0]].map(([u,v])=>r.point(x,u,v));
    k.Grille.strip(section(a0),section(a1),[outward(r),up,inward(r),down]);
    k.Grille.panel(section(a0).slice(0,4),left);
    k.Grille.panel(section(a1).slice(0,4),right);
  };
  for(const sign of [-1,1]){
    const x=a+sign*(w/2+5),y=c+sign*(d/2+4);
    rail(x-5,x+5,c-d/2-8,c+d/2+8,z-.5,z+5);
    rail(a-w/2,a+w/2,y-4,y+4,z-.5,z+5);
  }
  for(let i=-3;i<=3;i++)rail(a+i*11-2,a+i*11+2,c-d/2-3,c+d/2+3,z+5,z+9);
}

function ribs(k:Kit,r:Eave){
  const fold=k.Folds, front=outward(r),back=inward(r);
  const left=dir(r,-1,0),right=dir(r,1,0);
  for(const s of seams.filter(t=>t.faceId===r.face)){
    const a=s.coordinateMm;
    const [lo,hi]=s.start.elevationMm<s.end.elevationMm?[s.start,s.end]:[s.end,s.start];
    const axis=(v:typeof lo)=>dot(minus([v.xMm,v.yMm,0],r.point(a,0,0)),back);
    const slope=(hi.elevationMm-lo.elevationMm)/(axis(hi)-axis(lo));
    const section=(d:number,z:number)=>[[-5,-1],[-5,22],[-4,25],[3,25],[6,22],[6,-1]]
      .map(([u,v])=>r.point(a+u,d,z+v));
    const d0=axis(lo)+(lo.elevationMm>e.cutZ?80:3),d1=axis(hi)-50;
    if(d1<=d0)continue;
    const low=section(d0,lo.elevationMm+(d0-axis(lo))*slope);
    const high=section(d1,hi.elevationMm-50*slope);
    fold.strip(low,high,[left,left,up,right,right]);
    fold.panel(low,front);fold.panel(high,back);

    // Independent folded cap, aligned with the roof seam across the open gutter.
    // No bridge or floating rib over the valley.
    if(a<r.from+42||a>r.to-42)continue;
    const rib=(x:number)=>end(r,x,[[e.face,e.apronZ+4],[e.face-11,e.apronZ+4],
      [e.face-11,e.crownZ+4],[e.face-6,e.crownZ+10],[e.face+3,e.crownZ+14],
      [e.lip-3,e.lipZ+14],[e.lip-1,e.lipZ+12],[e.lip-1,e.lipZ-1]]);
    const L=rib(a-4),R=rib(a+4);
    k.Hem.strip(L,R,[down,front,front,up,up,back,back]);
    for(const [row,n] of [[L,left],[R,right]] as const){
      // A concave L is capped as separate vertical and horizontal returns.
      const bend=r.point(row===L?a-4:a+4,e.face*r.scale,e.crownZ-2);
      k.Hem.panel([row[0],row[1],row[2],bend],n);
      k.Hem.panel([bend,...row.slice(2)],n);
    }
  }
}

function junctions(k:Kit){
  const p=roof.parameters;
  // Unlike a ridge, the valley has a concave central pan. Its wings return
  // up both pitches, without a tube blocking runoff at the valley mouth.
  for(const feature of [roof.valley,roof.hip]){
    const valley=feature===roof.valley;
    const joint=roof.vertices[feature.startVertexIndex===3?feature.endVertexIndex:feature.startVertexIndex];
    const mx=(p.wingRidgeXmm-joint.xMm)/(p.ridgeElevationMm-p.eavesElevationMm);
    const my=(p.mainRidgeYmm-joint.yMm)/(p.ridgeElevationMm-p.eavesElevationMm);
    const sign=valley?1:-1;
    const row=(height:number):XYZ[]=>{
      const x=joint.xMm+mx*(height-p.eavesElevationMm),y=joint.yMm+my*(height-p.eavesElevationMm);
      const width=valley?115:73;
      // Along a contour, the flashing meets the clipped weather skin on both sides.
      return [[x-width,y,height+7],[x-width+6,y,height+12],
        [x+(valley?-6:0),y,height+(valley?3:33)],
        [x,y+sign*(valley?6:-9),height+(valley?3:32)],
        [x,y+width-6,height+12],[x,y+width,height+7]];
    };
    const low=row(e.cutZ),high=row(p.ridgeElevationMm-36);
    k.Junction.strip(low,high,[up,up,up,up,up]);
    if(!valley){
      const base=low.map(([x,y])=>[x,y,e.cutZ-6] as XYZ);
      k.Junction.strip(low,base,[ [0,-1,0],[0,-1,0],[1,-1,0],[1,0,0],[1,0,0] ]);
    }
  }
}

function rakes(k:Kit){
  const p=roof.parameters;
  const portal=HOUSE.porches.wingEnd.portalFrame;
  for(const wing of [false,true]){
    const normal:XYZ=wing?[0,1,0]:[-1,0,0];
    const span=wing?p.wingRidgeXmm-p.wingInnerEaveXmm:p.mainRidgeYmm-p.frontEaveYmm;
    const pitch=(p.ridgeElevationMm-p.eavesElevationMm)/span;
    const center=wing?p.wingRidgeXmm:p.mainRidgeYmm;
    const rise=wing?portal.rakeHeightMm*Math.hypot(1,pitch):0;
    for(const side of [-1,1]){
      const map=(d:number,b:number,z:number):XYZ=>wing?[center+side*(span-d),portal.rakeFrontFaceYmm+b,z]:
        [p.minXmm-b,center+side*(span-d),z];
      const width=wing?76:94;
      const station=(d:number)=>{
        const z=p.eavesElevationMm+rise+pitch*d+9;
        return [map(d,-width,z),map(d,14,z),map(d,17,z-3),map(d,17,z-35),map(d,12,z-40),map(d,-4,z-40)];
      };
      const start=wing?-53:e.face;
      const rail=(a:number,b:number)=>k.Rake.strip(station(a),station(b),[up,normal,normal,normal,down]);
      if(wing) {
        rail(start,span);
        k.Rake.panel(station(start),[side,0,0]);
      }else{
        // West stop plates close the gutter, with a folded return above the masonry.
        const crown=e.crownZ+6;
        const meet=(crown-9-p.eavesElevationMm)/pitch;
        const from=station(start).map(([x,y,z])=>[x,y,z+(meet-start)*pitch] as XYZ);
        k.Rake.strip(from,station(meet),[up,normal,normal,normal,down]);
        rail(meet,span);
        const point=(d:number,z:number)=>map(d,13,z);
        k.Fascia.panel([point(start,e.apronZ+2),point(start,crown-16),point(meet,crown-16),point(meet,e.apronZ+2)],normal);
        k.Fascia.panel([point(meet,e.apronZ+2),point(meet,crown-16),point(e.cut,e.cutZ),point(e.cut,e.apronZ+2)],normal);
        k.Rake.panel([map(start,18,e.apronZ+2),map(start,18,crown),map(start,-2,crown),map(start,-2,e.apronZ+2)],[0,side,0]);
      }
    }
  }
}

export function roofMetalwork(){
  const k=parts();
  for(const {vertices} of skins)k.Skin.panel(vertices.map(v=>[v.xMm,v.yMm,v.elevationMm]),up);
  for(const r of eaves){
    fascia(k,r); pan(k,r); ribs(k,r);
  }
  junctions(k);
  rakes(k);
  return k;
}
