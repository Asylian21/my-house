import {cos,range,rotate,sin,tau,type Kit,type Pair,type Part,type Point,type Profile} from './mesh';

// X and Y in the same centimetre frame as the sofa. Heights from the floor.
export const TABLES = [
  {x:1011,y:655,width:106,depth:84,top:36,corner:21},
  {x:1044,y:591,width:54,depth:54,top:44,corner:27}
] as const;
const bevel=(z:number,h:number,b:number):Profile[]=>[
  [b,z,.68],[b*.29,z+b*.29,.83],[0,z+b,.93],[0,z+h-b,1],[b*.29,z+h-b*.29,1],[b,z+h,1]
];

/** Two open-ended, softly ribbed oak piers. The flute pitch is constant around
 * the curved ends and the straight faces, including the last join. */
function pier(m:Part,x:number,y:number){
  const r=9,run=33,arc=Math.PI*r,length=2*(arc+run);
  const flutes=53,steps=m.dense?10:5;
  const edge=range(flutes*steps,i=>{
    const d=i/(flutes*steps)*length;
    const a= d<run?0:d<run+arc?(d-run)/r:d<run*2+arc?Math.PI:Math.PI+(d-2*run-arc)/r;
    const v= d<run?d-run/2:d<run+arc?run/2:d<run*2+arc?1.5*run+arc-d:-run/2;
    const crown=(.5-.5*cos(i/steps*tau))**.45;
    return {a,v,crown};
  });
  const rows:Profile[]=[[.35,2.4,.42],[.07,2.55,.65],[0,2.8,.85],[0,28.98,.93],[.08,29.24,.75],[.34,29.43,.57]];
  const rings=rows.map(([cut,z,tone])=>edge.map(({a,v,crown},i)=>{
    const rad=r+.69*crown-cut;
    return m.vertex([x+rad*cos(a),y+v+rad*sin(a),z],tone!*(.64+.34*crown),[length*i/edge.length/100,z/100]);
  }));
  m.cap(rings[0],m.vertex([x,y,rows[0][1]],.41),false);
  for(let i=1;i<rings.length;i++)m.join(rings[i-1],rings[i]);
  m.cap(rings.at(-1)!,m.vertex([x,y,rows.at(-1)![1]],.54),true);
}

function coffeeTable(k:Kit){
  const {x,y,width,depth,corner,top}=TABLES[0];
  const stone=k.piece('Travertine','Travertínový stolík 1','Stone');
  const legs=k.piece('Tambour','Rebrované podnože stolíka 1','Oak');
  const trim=k.piece('Patina','Pätky stolíka 1','Bronze');
  // Flat centre for books, a rolled edge and a longer reverse bevel below.
  const profile:Profile[]=[[4.1,top-5.7,.7],[3.3,top-5.59,.78],[2,top-5.19,.85],
    [.86,top-4.4,.96],[.28,top-3.68,1],[.04,top-3.16,1],[0,top-2.65,1],[0,top-1.42,1],
    [.09,top-.87,1],[.37,top-.44,1],[.81,top-.12,1],[1.36,top,1],[2.5,top,1]];
  stone.slab(x,y,width,depth,corner,profile,0,k.dense?22:14);
  for(const s of [-1,1]){
    const a=x+s*30.4;
    pier(legs,a,y);
    trim.slab(a,y,17,50,8.05,bevel(1.45,.96,.16));
    trim.slab(a,y,17.4,50,8.2,bevel(29.42,.89,.16));
  }
}

function sideTable(k:Kit){
  const {x,y,corner:r,top:z}=TABLES[1];
  const tray=k.piece('Tray','Odkladací stolík 2','Oak');
  const legs=k.piece('Tripod','Dubové nohy stolíka 2','Oak');
  const inset=k.piece('Inlay','Vložený krúžok stolíka 2','Bronze');
  // Solid turned lip with a recessed centre and a fine inlaid line.
  tray.turn(x,y,[[r-4.2,z-3.7,.76],[r-2.6,z-3.55,.86],[r-1.2,z-3.09,.94],[r-.32,z-2.3,1],
    [r,z-1.6,1],[r,z-.55,1],[r-.11,z-.26,1],[r-.44,z,1],[r-.99,z,1],[r-1.35,z-.08,1],
    [r-1.56,z-.3,.95],[r-1.84,z-.96,.88],[r-2.16,z-1.18,.88],[r-2.77,z-1.25,1],[r-3.4,z-1.25,1]]);
  inset.cord(range(96,i=>[x+(r-3.65)*cos(i*tau/96),y+(r-3.65)*sin(i*tau/96),z-1.298]),.1,1);
  // Three splayed, round-ended fins sit clear of the lower stone top.
  for(let i=0;i<3;i++){
    const a=i*tau/3-.54;
    const post:Profile[]=[[.65,1.52,.51],[.22,1.72,.69],[0,2.14,.91],[0,39.74,.94],[.18,40.34,.73]];
    const start=legs.vertices.length;
    legs.slab(x,y,7.2,14.4,3.54,post,a);
    for(let j=start;j<legs.vertices.length;j++){
      const p=legs.vertices[j],t=(p[2]-1.5)/39;
      const [u,v]=rotate(p[0]-x,p[1]-y,-a);
      const [dx,dy]=rotate(17.2-6.1*t+u*(.65+.35*t),v*(.65+.35*t),a);
      p[0]=x+dx;p[1]=y+dy;
    }
  }
}

function albums(k:Kit){
  const bound=k.piece('Binding','Väzba kníh na stolíku 1','Cover');
  const pages=k.piece('Paper','Listy kníh na stolíku 1','Page');
  const linen=k.piece('Book','Ľanový obal na stolíku 1','Flax');
  const print=k.piece('Print','Reliéf na knihe na stolíku 1','Bronze');
  function album(x:number,y:number,w:number,d:number,z:number,h:number,a:number,cover:Part){
    const shift=(u:number,v:number):Pair=>{const [i,j]=rotate(u,v,a);return [i+x,j+y];};
    for(const level of [z,z+h-.3])cover.slab(x,y,w,d,.38,bevel(level,.3,.09),a,4);
    cover.slab(...shift(-w/2+.24,0),.48,d,.22,bevel(z+.18,h-.36,.09),a,4);
    const count=k.dense?11:5,step=(h-.6)/count;
    for(let j=0;j<count;j++){
      const offset=.055*sin(j*47);
      pages.slab(...shift(.09,0),w-.73+offset,d-.63-offset,.18,bevel(z+.3+j*step,step,.025),a,3);
    }
    for(const v of [-d*.37,d*.37])print.slab(...shift(-w/2-.01,v),.09,.2,.04,bevel(z+.32,h-.64,.021),a,2);
    return shift;
  }
  const {x,y,top}=TABLES[0];
  album(x-13,y+2,29,35,top,3.12,.19,bound);
  const z=top+3.12,h=2.5;
  const shift=album(x-12,y+1,24,31,z,h,-.064,linen);
  // Debossed concentric arches, echoed by the fluting below the slab.
  for(let j=0;j<6;j++){
    const rad=3+.87*j;
    const onCover=(u:number,v:number):Point=>[...shift(u,v),z+h+.013];
    print.cord([onCover(rad,-8),...range(33,i=>onCover(rad*cos(Math.PI*i/32),rad*sin(Math.PI*i/32))),onCover(-rad,-8)],.068,1,false,6);
  }
  print.turn(...shift(0,-3),[[.96,z+h+.004],[.96,z+h+.076]],28);
}

function cup(k:Kit){
  const {x,y,top}=TABLES[1],z=top-1.25;
  const ceramic=k.piece('Cup','Keramika na stolíku 2','Glaze');
  const espresso=k.piece('Espresso','Káva na stolíku 2','Coffee');
  const mat=k.piece('Coaster','Kožená podložka na stolíku 2','Cover');
  const cx=x-1.4,cy=y+1.6;
  mat.turn(cx,cy,[[6.05,z],[6.26,z+.1],[6.26,z+.37],[6.13,z+.46]]);
  ceramic.turn(cx,cy,[[2.9,z+.46],[3.2,z+.5],[3.27,z+.9],[3.44,z+1.22],[3.77,z+1.5],[3.99,z+2.18],
    [4.1,z+4.38],[4.12,z+7.61],[4.06,z+7.78],[3.95,z+7.85],[3.8,z+7.77],[3.72,z+7.61],[3.57,z+2.19],[3.12,z+1.41]]);
  ceramic.cord(range(36,i=>{
    const a=i/35*3.48-.17,r=3.92+2.85*sin(a);
    return [cx+.895*r,cy+.447*r,z+4.5+2.17*cos(a)];
  }),.58,.99,false,12);
  espresso.turn(cx,cy,[[3.71,z+6.6],[3.72,z+6.88],[3.6,z+6.75],[3.42,z+6.73,.8],[3.25,z+6.73,.54]]);
}

export function tables(k:Kit){
  coffeeTable(k);
  sideTable(k);
  albums(k);
  cup(k);
}
