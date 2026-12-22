import {abs,add,bell,cos,exp,pow,range,rotate,sin,sqrt,tau,type Kit,type Pair,type Part,type Point,type Profile} from './mesh';

// A negative ease at the seam and two separate stuffed faces give a gently
// scalloped profile. All rolls are in centimetres, including the 3 mm piping.
function contour(t:number,power:number):Pair {
  const x=cos(t),y=sin(t),s=pow(pow(abs(x),power)+pow(abs(y),power),-1/power);
  return [x*s,y*s];
}
function gathers(u:number,v:number,seed:number){
  // A few diagonal pull lines die away towards the filled centre. Their
  // spacing, slope and position are distinct on each side of the panel.
  const e=1-abs(u);
  const x=v+.072*sin(3*v+seed)+e*(.22*sin(seed+u*5)+.12*cos(5*v));
  const width=.036+.12*e;
  const a=(x-.61-.09*cos(seed+3*u))/width;
  const b=(x+.72+.08*sin(seed*1.6+u*2))/width;
  const c=(x+.15+.23*sin(seed+u*1.7))/(width*.8);
  return exp(-e*5)*(.27*sin(27*x+seed+u)+.17*sin(47*x-2*seed)
    -1.35*bell(a)-1.12*bell(b)-.82*bell(c)+.48*bell(a+1.6)+.44*bell(b-1.6));
}

type Pad = {x:number,y:number,w:number,d:number,seed:number,kind:'seat'|'arm'|'back'|'base'};
function padded(m:Part,{x,y,w,d,seed,kind}:Pad){
  const seat=kind==='seat',arm=kind==='arm',base=kind==='base';
  const low=seat?24:base?9.5:22.5;
  const high=seat?45.7:arm?65:base?24.3:78;
  const ease=seat?4.6:arm?5.4:base?2.45:3.5;
  const n=m.dense?(d>170?140:100):(d>170?84:60);
  const power=arm?8:base?24:seat?13:14;
  const edge=range(n,i=>contour(tau*i/n,power));
  function sample(u:number,v:number,z:number){
    const t=(z-low)/(high-low);
    const mask=(1-u*u)*(1-v*v);
    const wave=.14*sin(6*u+2*v+seed)+.12*sin(5*v-4*u+seed*.8);
    const fold=gathers(u,v,seed)+gathers(v,u,seed+1.27);
    const give=seat?.75*bell((u+.05)/.48)*bell((v-(d>170?.12:.21))/(d>170?.31:.52)):0;
    const px=x+u*(w*.5+(base?.1:.26)*sin(t*3.14)*sin(seed+4*v));
    const py=y+v*(d*.5+(base?.09:.21)*sin(t*3.14)*cos(5*u-seed));
    const crown=seat?1.72:arm?1.02:base?.22:.48;
    const pz=z+pow(Math.max(0,t),3)*(-crown*(1-mask)-give+wave+(seat?.49:.19)*fold);
    return [px,py,pz] as Point;
  }
  // The boxed border, welts and eased upper face all follow the same surface.
  const section:Profile[]=[[ease,low,.68]];
  for(let i=1;i<=5;i++){
    const t=i*Math.PI/10;
    section.push([ease*(1-sin(t)),low+ease*(1-cos(t)),.68+.21*sin(t)]);
  }
  if(seat)section.push([-.24,33.2,.98],[.02,37.9,.94],[.43,39.2,.69],[.06,39.82,.94]);
  else if(!base)section.push([-.26,(low+high)*.5,.95],[.03,high-ease-3.1,.96]);
  for(let i=0;i<=7;i++){
    const t=i*Math.PI/14;
    section.push([ease*(1-cos(t)),high-ease+ease*sin(t),1]);
  }
  const rings:number[][]=[];
  function ring(inset:number,z:number,tone:number,scale=1){
    const uScale=(1-2*inset/w)*scale,vScale=(1-2*inset/d)*scale;
    const line=edge.map(([a,b])=>{
      const u=a*uScale,v=b*vScale;
      const p=sample(u,v,z);
      return m.vertex(p,tone,[u*w/160,(v*d+2*z)/160]);
    });
    if(rings.length)m.join(rings.at(-1)!,line);
    rings.push(line);
    return line.map(i=>m.vertices[i]);
  }
  for(const [inset,z,tone] of section){
    const line=ring(inset,z,tone!);
    if(seat&&z===39.82){
      m.cord(line,.185,.88);
      if(m.dense)m.cord(line.map(([a,b,c])=>[a,b,c-.34]),.058,.76);
    }
    if(!base&&inset===0&&z===high-ease)m.cord(line,.16,.9);
  }
  const nCap=seat?(m.dense?22:12):4;
  for(let j=1;j<nCap;j++)ring(ease,high,1,1-j/nCap);
  m.cap(rings[0],m.vertex([x,y,low],.65,[0,low/80]),false);
  m.cap(rings.at(-1)!,m.vertex(sample(0,0,high),1,[0,high/80]),true);
}

type Pillow = {at:Point,w:number,h:number,loft:number,lean:number,roll:number,yaw:number,seed:number,back?:boolean};
function cushion(m:Part,{at,w,h,loft,lean,roll,yaw,seed,back=false}:Pillow){
  const n=m.dense?112:64;
  const edge=range(n,i=>contour(tau*i/n,back?7:5.8));
  const levels=m.dense?23:14;
  const rings:number[][]=[];
  function face(u:number,v:number,r:number,side:number):Point{
    const pull=gathers(u,v,seed)+gathers(v,u,seed+4.37);
    const top=1-v*v,corner=u*u*v*v;
    const bulge=pow(Math.max(0,1-r**(back?3.7:2.6)),back?.41:.52);
    // Cloth stretches diagonally towards the ears. Relax the top between
    // them and let the bottom sit into the adjoining seat instead of hovering.
    const tuck=bell((u-.22*sin(seed))/.24)*bell((v-.95)/.29);
    const X=u*(w*.5+(back?1.4:2.8)*corner-.8*top+.3*sin(6*v+seed));
    const Y=v*(h*.5+1.85*corner-.62*abs(u))+(.4+.37*v)*sin(5*u+seed)
      -.92*tuck-.5*u*u+pull*.33;
    const Z=side*loft*bulge*(1-.12*v-.12*corner)
      +.42*sin(4*u+seed)*cos(5*v-seed)+side*(pull*1.17-1.12*tuck)*Math.min(1,bulge*3.5);
    const [a,b]=rotate(-X,Y,roll);
    const [depth,z]=rotate(Z,b,lean);
    const [x,y]=rotate(a,depth,yaw);
    return add(at,[x,y,z]);
  }
  // A dense shoulder and a single welded knife edge shared by both halves.
  const rows=range(2*levels-1,i=>i-levels+1);
  for(const j of rows){
    const r=cos(j*Math.PI/(2*levels)),side=Math.sign(j);
    const line=edge.map(([a,b])=>{
      const u=r*a,v=r*b;
      const cavity=Math.max(-.35,Math.min(.03,.095*(gathers(u,v,seed)+gathers(v,u,seed+4.37))));
      return m.vertex(face(u,v,r,side),(.99-.27*bell(j/1.35)+cavity)*(.88+.12*Math.min(1,(1+v)*4)),[u*w/120,v*h/120]);
    });
    if(rings.length)m.join(rings.at(-1)!,line);
    if(j===0)m.cord(line.map(i=>m.vertices[i]),back?.194:.158,.89);
    rings.push(line);
  }
  m.cap(rings[0],m.vertex(face(0,0,0,-1),.88,[0,0]),false);
  m.cap(rings.at(-1)!,m.vertex(face(0,0,0,1),1,[0,0]),true);
}

export function sofa(k:Kit){
  for(const [i,[x,y,w,d]] of [[1014.1,441.5,179.6,122.7],[1159.1,517.5,109.6,274.7]].entries()){
    const wood=k.piece('Plinth'+i,'Zapustený sokel','Oak');
    const base=k.piece('Body'+i,'Čalúnená podnož','Oat');
    wood.slab(x,y,w-14,d-14,6,[[1,.4,.38],[.3,.55,.44],[0,.91,.52],[0,8.35,.8],[.27,8.67,.66],[1,8.9,.41],[1,10.5,.36]]);
    padded(base,{x,y,w,d,seed:1.55,kind:'base'});
  }
  const frame=k.piece('Frame','Nízke operadlo','Oat');
  padded(frame,{x:1069.1,y:390,w:287,d:19.7,seed:3,kind:'back'});
  for(const [side,x,y,w,d] of [['West',933.6,441.5,18.35,122.4],['East',1204.6,517.5,18.35,274.4]] as const){
    padded(k.piece('Arm'+side,side==='East'?'Podrúčka ležadla':'Podrúčka pri stole','Oat'),
      {x,y,w,d,seed:side==='East'?2.8:1.33,kind:'arm'});
  }
  // A single continuous chaise pad avoids a transverse join under the hips.
  const seats=[[982.1,78.6,450.9,101.4],[1063,80.8,450.9,101.4],[1149.9,90.4,527.1,253.8]];
  seats.forEach(([x,w,y,d],i)=>{
    padded(k.piece('Seat'+i,i===2?'Ležadlo':'Sedák '+(i+1),'Oat'),
      {x,y,w,d,kind:'seat',seed:1.78*i+.56});
    cushion(k.piece('Back'+i,'Chrbtový vankúš '+(i+1),'Oat'),{
      at:[x,411.7+.51*i,66.4+.85*sin(4*i)],w:w+.8,h:i===1?52:51,loft:13.6,
      lean:.189+i*.016,roll:[.023,-.026,.018][i],yaw:[.013,-.009,.014][i],seed:i*3.31+.64,back:true
    });
  });
  cushion(k.piece('Linen','Ľanový vankúš','Flax'),{at:[958.1,429,65],w:46,h:46,loft:11.2,lean:.34,roll:-.18,yaw:-.61,seed:2.09});
  cushion(k.piece('Velvet','Machový vankúš','Moss'),{at:[1181.3,453,66.1],w:50,h:48,loft:11.5,lean:.35,roll:.13,yaw:.79,seed:4.71});
  cushion(k.piece('Kidney','Škoricový bedrový vankúš','Spice'),{at:[1183.3,501,58.8],w:51,h:32,loft:9.1,lean:.28,roll:-.089,yaw:1.48,seed:1.04});
  throwOnArm(k);
}

// The blanket follows a rounded path down the outer arm, across the rolled
// shoulder and onto the seat, with its weight gathering in the inside corner.
function throwOnArm(k:Kit){
  const blanket=k.piece('Throw','Tkaný pléd','Spice');
  const thread=k.piece('Fringe','Strapce a krajovka','Flax');
  const knots:Pair[]=[[922.3,19],[922.5,24],[922.6,41],[922.8,54],[923.5,60],[924.4,62.2],[926.3,64.4],[929.1,65.6],
    [933.6,65.95],[937.6,65.5],[940.9,64.4],[943.3,61.3],[944.1,55.8],[944.9,49.5],[946.1,45.4],[949,44.9],[954.2,45.35],[959,45.6],[964.6,45.7]];
  const cols=k.dense?88:52;
  const rows=range((knots.length-1)*3+1,i=>{
    const j=Math.min(knots.length-2,Math.floor(i/3)),t=i/3-j;
    const a=knots[Math.max(0,j-1)],b=knots[j],c=knots[j+1],d=knots[Math.min(knots.length-1,j+2)];
    const p=[0,1].map(axis=>b[axis]+.5*t*(c[axis]-a[axis]+t*(2*a[axis]-5*b[axis]+4*c[axis]-d[axis]+t*(3*b[axis]-a[axis]-3*c[axis]+d[axis]))));
    return p as Pair;
  });
  const paths=rows.map(([x,z],i)=>{
    const t=i/(rows.length-1),[dx,,dz]=unitOfPath(rows,i);
    return range(cols+1,j=>{
      const u=j/cols;
      const f=1.28*(.5+.5*cos(u*24.3+t*4.8+.41*sin(9*t)))**2 + .75*(.5+.5*sin(u*54-t*6))**2;
      const extra=(1.34+.31*cos(9*u))*bell(t/.18)+.6*bell((t-1)/.18)+.28;
      const h=.29+f*extra;
      return [x-dz*h+1.55*sin(6*u+1)*bell((t-1)/.1),
        439+u*55+4*t+1.35*sin(t*7+u*6)+1.4*cos(t*16),
        z+dx*h+2.25*sin(8*u-.1)*bell(t/.1)] as Point;
    });
  });
  const layers=paths.map((row,i)=>row.map((p,j)=>blanket.vertex(p,.88+.09*cos(j/cols*24.3+i*.08),[j/cols,i/52])));
  for(let i=1;i<layers.length;i++)blanket.join(layers[i],layers[i-1],false);
  // A return on the reverse side with a narrow sewn border.
  const underside=paths.map((row,i)=>{
    const [dx,,dz]=unitOfPath(rows,i);
    return row.map(p=>blanket.vertex(add(p,[dz,0,-dx],.19),.69));
  });
  for(let i=1;i<layers.length;i++)blanket.join(underside[i-1],underside[i],false);
  blanket.join(layers[0],underside[0],false);
  blanket.join(underside.at(-1)!,layers.at(-1)!,false);
  blanket.join(underside.map(row=>row[0]),layers.map(row=>row[0]),false);
  blanket.join(layers.map(row=>row[cols]),underside.map(row=>row[cols]),false);
  for(const j of [0,cols])blanket.cord(paths.map(row=>row[j]),.17,1,false);
  for(const i of [0,1,3,paths.length-1]){
    const [dx,,dz]=unitOfPath(rows,i);
    thread.cord(paths[i].map(p=>add(p,[-dz,0,dx],.07)),i===1?.28:.15,.82,false);
  }
  for(let j=0;j<=cols;j+=2){
    const p=paths[0][j];
    const end=add(p,[.23*sin(j*4),.62*sin(j),-4.9-.76*sin(j*.7)]);
    for(const dir of [-1,1]){
      const line=range(5,i=>add(add(p,add(end,p,-1),i/4),[.11*sin(i),dir*(.12*cos(i*2)+i*.046),0]));
      thread.cord(line,.092,.89,false,5);
    }
  }
}

function unitOfPath(points:Pair[],i:number):Point{
  const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
  const dx=b[0]-a[0],dz=b[1]-a[1],l=sqrt(dx*dx+dz*dz);
  return [dx/l,0,dz/l];
}
