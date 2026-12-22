/** Vector drawing sheets. All drawing coordinates are PAPER mm, at fixed 1:50. */
import { clientFoundationSheet,clientServicesSheet } from './client-sheets.mjs';
import { foundationAxonSheet } from './foundation-axon.mjs';
export const PAPER={width:841,height:594,scale:50};
export const drawingCuts=d=>[
  {id:'A-A',axis:'y',at:24540,from:2000,to:23035,title:'Pozdĺžny rez krídlom',why:'Pracovňa, H200, kúpeľňa, WC, nosná stena kuchyne, hrebeň obývačky a krytá terasa.'},
  {id:'B-B',axis:'x',at:d.living.stove.centerMm.y,from:17040,to:30040,title:'Priečny rez katedrálovým stropom',why:'Obývačka 1.03, os hrdla kachlí, murovaný komín K1 v pohľade za rezom a západná terasa.'},
  {id:'C-C',axis:'x',at:5000,from:5440,to:29040,title:'Priečny rez hlavným traktom',why:'Tretí rez je potrebný pre garáž, nočné krídlo, rozdielne podlahy a nosné línie.'},
];
export const GAPS=[
  {id:'R01',title:'Nový nosný systém',need:'Výpočet aktuálneho C/B/B, zaťaženie a reakcie, základy, doska, preklady, vence, oceľové rámy, krov a všetky spoje. Staré D1/D2 sú podľa stavebníka iba archív.',sheets:'ZA, RE, DT'},
  {id:'R02',title:'Monolit a založenie',need:'Podľa stavebníka je doska vyliata aj s lodžiou a krytou terasou. Horný pás zadaný 350 × 600 mm. Zamerať skutočný rozsah, výšky, hrúbku a výstuž; uzavrieť podopretie a nové rebrá.',sheets:'ZA, RE'},
  {id:'R03',title:'Nová podlaha s rozvodmi',need:'Rozvody vody a odpadu nad nosnou doskou; žiadne dodatočné vrty do dosky. Určiť horné líce dosky, kompletnú skladbu, priemery, spády, križovania a vývod cez obvod.',sheets:'RE, SK, ZTI'},
  {id:'R04',title:'Drevený strop a skladovacia povala',need:'Povala iba na odkladanie, mimo obývačky. Drevené stropy bez betónovej dosky/nadbetonávky. Určiť skladovacie a bodové zaťaženia, prierezy a spoje; krov s falcovaným plechom bez presahov.',sheets:'ST, RE, DT'},
  {id:'R05',title:'Spoločná nula a vstup',need:'R0 = 184,200 m pri ulici. Podlahu navrhne projekt podľa nivelácie hotového pásu a terénu; aspoň jeden vstupný stupeň. Návrh podesty pri D2 na SI-01. Potvrdiť Bpv a bod XY.',sheets:'SI, PO, RE'},
  {id:'R06',title:'Sokel, ETICS, otvory',need:'Nové detaily hydroizolácie a sokla, založenia ETICS, parapetov, prahov, nadpraží a napojenia tesniacich vrstiev. Výpis otvorov nie je výrobný rozmer rámu.',sheets:'PO, OT, DT'},
  {id:'R07',title:'Akustické priečky',need:'Vlastná hmotnosť AK-01/02/03 a jej prenos do základov, stabilita muriva a predsteny, kotvy a obvodové spoje. SM30 zaťažuje dosku aj ako nenosná priečka. Strecha a strop potrebujú samostatné nosné riešenie.',sheets:'ZA, RE, SK, DT'},
  {id:'R08',title:'Komíny, vetranie a odvodnenie',need:'Pri K1 overiť založenie, odstupy, spalinovú cestu a čistenie z terasy. Odstupy kotla v 1.07 sú nedostatočné. Prepracovať osadenie, overiť prestupy a kotvenie K2. Posúdiť výduchy V1 a V2, náhradu vzduchu a podtlak pri kúrení. Navrhnúť žľaby, zvody a dažďovú kanalizáciu.',sheets:'ST, PO, RE, TZ'},
  {id:'R09',title:'Dodávateľský výpis otvorov',need:'Profily, zasklenie, bezpečnostné/tepelné/akustické vlastnosti, montážne škáry, kovanie a prahy. Trojuholníkový svetlík doplnený O11 bez prečíslovania O1-O10/D1-D16.',sheets:'OT'},
];
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const mm=n=>Number(n.toFixed(3)).toLocaleString('sk-SK',{maximumFractionDigits:3});
const level=n=>`M${n>=0?'+':''}${(n/1000).toFixed(3).replace('.',',')}`;
const join=a=>a.filter(Boolean).join('');
const line=(x1,y1,x2,y2,cls='thin',extra='')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}" ${extra}/>`;
const rect=(x,y,w,h,cls='thin',fill='none')=>`<rect x="${x}" y="${y}" width="${Math.max(0,w)}" height="${Math.max(0,h)}" class="${cls}" fill="${fill}"/>`;
const poly=(pts,cls='thin',fill='none')=>`<polygon points="${pts.map(p=>p.join(',')).join(' ')}" class="${cls}" fill="${fill}"/>`;
const text=(x,y,t,size=2.8,cls='',anchor='start')=>`<text x="${x}" y="${y}" font-size="${size}" class="${cls}" text-anchor="${anchor}">${esc(t)}</text>`;
const circle=(x,y,r,t)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="white" class="thin"/>${text(x,y+1,t,2.8,'bold','middle')}`;
function paragraph(x,y,str,width,size=3,cls=''){
  const words=String(str).split(/\s+/),rows=[];let row='';
  for(const word of words){if((row+' '+word).length*size*.54>width&&row){rows.push(row);row=word;}else row+=(row?' ':'')+word;}
  if(row)rows.push(row);
  return {svg:rows.map((r,i)=>text(x,y+i*size*1.5,r,size,cls)).join(''),height:rows.length*size*1.5};
}
function dimH(a,b,y,origin,label=mm(Math.abs(b-a)*50)){
  if(a>b)[a,b]=[b,a];
  return line(a,origin,a,y+2,'extension')+line(b,origin,b,y+2,'extension')+line(a,y,b,y,'dim')+line(a-1,y+1,a+1,y-1,'dim')+line(b-1,y+1,b+1,y-1,'dim')+text((a+b)/2,y-1.6,label,2.6,'dim halo','middle');
}
function dimV(a,b,x,origin,label=mm(Math.abs(b-a)*50)){
  if(a>b)[a,b]=[b,a];
  return line(origin,a,x+2,a,'extension')+line(origin,b,x+2,b,'extension')+line(x,a,x,b,'dim')+line(x-1,a+1,x+1,a-1,'dim')+line(x-1,b+1,x+1,b-1,'dim')+`<g transform="translate(${x-1.7} ${(a+b)/2}) rotate(-90)">${text(0,0,label,2.6,'dim halo','middle')}</g>`;
}
function spot(x,y,z,label='',side=1){
  return poly([[x,y],[x+side*2,y-2],[x+side*4,y]],'dim','white')+line(x,y,x+side*23,y,'dim')+text(x+side*5,y-1.5,`${level(z)}${label?' '+label:''}`,2.7,'dim halo',side===1?'start':'end');
}
function table(x,y,width,columns,rows,rowHeight=10){
  const widths=columns.map(c=>c[1]*width),heads=columns.map(c=>c[0]);let xx=x;
  let s=rect(x,y,width,10,'thin','#efefef');
  heads.forEach((h,i)=>{s+=text(xx+2,y+6,h,2.7,'bold');xx+=widths[i];});
  let yy=y+10;
  for(const row of rows){
    const cells=row.map((v,i)=>paragraph(0,0,v,widths[i]-4,2.6));
    const h=Math.max(rowHeight,...cells.map(c=>c.height+4));
    s+=rect(x,yy,width,h,'rule','white');xx=x;
    row.forEach((v,i)=>{s+=paragraph(xx+2,yy+4.5,v,widths[i]-4,2.6).svg;xx+=widths[i];});yy+=h;
  }
  xx=x;for(const w of widths){s+=line(xx,y,xx,yy,'rule');xx+=w;}s+=line(xx,y,xx,yy,'rule');
  return {svg:s,bottom:yy};
}
function titleBlock(d,number,title,notes,scale='1 : 50'){
  let s=line(12,513,829,513,'heavy')+text(12,523,'NOVOSTAVBA RD BŘEZÍ U MIKULOVA',6,'bold')+text(12,531,'PARCELA 6012/26 · HLAVNÝ NÁVRH C / B / B',3.6,'bold');
  s+=text(12,541,title,5,'bold')+text(12,550,'R0 = 184,200 m · M0 = PODLAHA MODELU · ΔFFL = M0 − R0 ZATIAĽ NEURČENÉ',2.6);
  s+=paragraph(12,559,notes,475,2.8).svg;
  s+=line(500,513,500,581,'thin')+text(509,522,'STAV',2.5,'muted')+text(509,530,'NEVYDANÉ NA REALIZÁCIU',4.8,'bold')+text(509,538,'Chýbajúci návrh sa nesmie nahradiť mierkou výkresu.',2.8);
  s+=text(509,549,'VYPRACOVAL: digitálne dvojča · bez autorizačnej pečiatky',2.8)+text(509,557,`DÁTUM ${d.provenance.date}   FORMÁT A1 841 × 594 mm   MIERKA ${scale}`,2.8);
  s+=text(509,565,`ZDROJ ${d.provenance.gitHead.slice(0,12)} · úplné odtlačky v model-snapshot.json`,2.4);
  s+=text(829,578,number,6,'bold','end');
  return s;
}
function calibration(scale){
  if(scale==='axonometria')return text(12,492,'KONTROLA TLAČE 100 % · úsečka 20 mm na papieri',2.7)+line(12,498,32,498,'heavy')+line(12,495,12,501,'thin')+line(32,495,32,501,'thin')+text(39,499,'Axonometria bez mierky; z obrázka neodmeriavať rozmery.',2.7);
  const numeric=Number(scale.match(/^1 : (\d+)$/)?.[1]??50);return text(12,492,`KONTROLA TLAČE 100 % · ${mm(numeric*20)} mm = 20 mm na papieri`,2.7)+line(12,498,32,498,'heavy')+line(12,495,12,501,'thin')+line(32,495,32,501,'thin')+text(39,499,`1 : ${numeric} · vypnúť „prispôsobiť strane“`,2.7);
}
function legend(x=600,y=380){
  return text(x,y,'ZNAČKY A MATERIÁLY',3.4,'bold')+join([
    ['murivo','Murivo / keramické prvky'],['insulation','ETICS / minerálna vlna'],['concrete','Betón – len ak je určený návrhom'],['timber','Drevený obklad'],
  ].map(([id,t],i)=>rect(x,y+5+i*8,10,5,'thin',`url(#${id})`)+text(x+14,y+9+i*8,t,2.7)))+text(x,y+45,'Čiarkovane: prerušené / neurčené konštrukcie.',2.7)+text(x,y+52,'M = výška k podlahe modelu. Dĺžky v mm.',2.7)+text(x,y+58,'K ulici R0: z = M + ΔFFL. ΔFFL neurčené.',2.7);
}
function sheet(d,id,title,body,notes='',scale='1 : 50'){
  return {id,title,status:'NOT_FOR_CONSTRUCTION',scale,svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 841 594" width="841mm" height="594mm" role="img" aria-label="${esc(id+' '+title)}"><defs>
    <pattern id="murivo" width="1.5" height="1.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.5" height="1.5" fill="white"/><path d="M0 0V1.5" stroke="black" stroke-width=".16"/></pattern>
    <pattern id="bearing" width=".9" height=".9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width=".9" height=".9" fill="white"/><path d="M0 0V.9" stroke="black" stroke-width=".14"/></pattern>
    <pattern id="insulation" width="1" height="1" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="1" height="1" fill="#fafafa"/><path d="M0 0V1" stroke="black" stroke-width=".08"/></pattern>
    <pattern id="concrete" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="white"/><path d="M.4 .4L1 .3L.8 1Z M2 2L2.6 2.2L2.5 2.7Z" fill="none" stroke="black" stroke-width=".1"/></pattern>
    <pattern id="timber" width="2.4" height="5" patternUnits="userSpaceOnUse"><rect width="2.4" height="5" fill="white"/><path d="M0 0V5" stroke="black" stroke-width=".1"/></pattern>
  </defs><rect width="841" height="594" fill="white"/>${rect(5,5,831,584,'thin')}${text(12,19,id,3.6,'bold')}${text(12,30,title,6,'bold')}${text(829,19,`C / B / B · ${d.provenance.date.split('-').reverse().join('. ')} `,3,'','end')}${line(12,36,829,36,'thin')}${body}${calibration(scale)}${titleBlock(d,id,title,notes,scale)}</svg>`};
}
export function sectionRoof(d,cut){
  const segments=[];
  for(const face of d.roof.faces){const vertices=face.vertexIndices.map(i=>d.roof.vertices[i]),cross=[];
    for(let i=0;i<vertices.length;i++){const a=vertices[i],b=vertices[(i+1)%vertices.length],ac=cut.axis==='x'?a.yMm:a.xMm,bc=cut.axis==='x'?b.yMm:b.xMm;
      if(ac===bc){if(Math.abs(ac-cut.at)<1e-7)cross.push(a,b);continue;}
      const t=(cut.at-ac)/(bc-ac);if(t>=0&&t<=1)cross.push({xMm:a.xMm+t*(b.xMm-a.xMm),yMm:a.yMm+t*(b.yMm-a.yMm),elevationMm:a.elevationMm+t*(b.elevationMm-a.elevationMm)});
    }
    const vals=cross.map(p=>[cut.axis==='x'?p.xMm:p.yMm,p.elevationMm]).sort((a,b)=>a[0]-b[0]);
    if(vals.length>=2&&vals.at(-1)[0]-vals[0][0]>.001)segments.push({face:face.id,a:vals[0],b:vals.at(-1)});
  }return segments;
}
export function openingRows(d){
  return d.openings.map(o=>{const f=d.facades.find(f=>f.def.id===o.facade?.id),s=f?.segments.find(s=>s.item?.id===o.item.id),door=o.door;
    return {code:o.code,id:door?.id??o.item.id,facade:f?.def.id??'interiér',axis:f?.def.axis??door?.axis?.toLowerCase(),plane:f?.def.outer??(door.wallSpanMm[0]+door.wallSpanMm[1])/2,start:s?.a??door.startMm,end:s?.b??door.startMm+door.widthMm,
      width:o.item.opening.width,height:o.item.opening.height,sill:o.item.opening.sill,clearWidth:o.item.opening.clearWidth??null,leaf:door?.leafWidthMm??null,kind:o.item.id.includes('FRONT-07')?'fixed':o.kind,room:o.room?.number??'',door,item:o.item};});
}
function openingDrawing(row,u,v,axis,scale=50){
  const a=row.start,b=row.end,s=row.sill,h=row.height,x=Math.min(u(a),u(b)),y=v(s+h),w=(b-a)/scale;
  let out=rect(x,y,w,h/scale,'medium','white');
  const meshes=row.item.meshes.filter(m=>/rám|priečnik|stĺpik|koľajnica|prah|panel|dverné krídlo/i.test(m.name)&&!/sklo|rukoväť|kľučka/.test(m.name));
  for(const m of meshes){const p=axis==='x'?m.rect.x0:m.rect.y0,q=axis==='x'?m.rect.x1:m.rect.y1;
    if(p<a-1||q>b+1||m.z0<s-1||m.z1>s+h+1)continue;
    out+=rect(Math.min(u(p),u(q)),v(m.z1),(q-p)/scale,(m.z1-m.z0)/scale,'thin','#eee');
  }
  out+=text((u(a)+u(b))/2,v(s+h/2)+1,row.code,3,'bold halo','middle');
  return out;
}
// K2 is outside the east face. It is also visible in profile just beyond the
// wall in the street and garden projections. Draw dimensions from the same
// reference levels and centreline as the web model (1:50).
// The K1 body above the roof is narrower than its finished indoor surround.
// The gable projects the slope, the west view shows its lower edge, and
// the ridges mask the lower part in the south and east elevations.
function livingStackElevation(d,view,u,v){
  if(!['S','E','WW','NN','B-B'].includes(view))return '';
  const {flue,crown}=d.living.stove;
  const axis=['E','WW'].includes(view)?flue.centerMm.y:flue.centerMm.x;
  const x=u(axis),a=u(axis-flue.widthMm/2),b=u(axis+flue.widthMm/2);
  const roof=d.livingFlueRoofEdgesMm;
  const [za,zb]=['S','E'].includes(view)?[d.house.ridgeElevationMm,d.house.ridgeElevationMm]
    :view==='WW'?[roof[0],roof[0]]:roof;
  const top=v(crown.stackTopMm),vent=crown.ventWidthMm/100,cap=crown.capWidthMm/100;
  const outlet=v(flue.terminationElevationMm);
  let out=`<g data-k1-stack="${view}" data-axis-mm="${axis}">`;
  out+=poly([[a,v(za)],[a,top],[b,top],[b,v(zb)]],'medium','#e1e4e6');
  out+=rect(x-vent,outlet,2*vent,top-outlet,'thin','white');
  out+=line(x-crown.widthMm/100,top,x+crown.widthMm/100,top,'heavy');
  for(const leg of [x-(cap+vent)/2,x+(cap+vent)/2])out+=line(leg,top,leg,v(crown.capBottomMm));
  out+=poly([[x-cap,v(crown.capBottomMm)],[x-vent,v(crown.capTopMm)],
    [x+vent,v(crown.capTopMm)],[x+cap,v(crown.capBottomMm)]],'thin','#888');
  return out+spot(x+cap+1,outlet,flue.terminationElevationMm,'K1 · ústie')+'</g>';
}

function livingHatchElevation(d,u,v){
  const {hatchMm,hatch}=d.living.stove;
  const x=u(hatchMm.x),y=v(hatch.centerElevationMm),w=hatch.widthMm/50,h=hatch.heightMm/50;
  let out='<g data-k1-hatch="NN2">';
  out+=rect(x-w/2,y-h/2,w,h,'medium','#eee')+line(x-w/3,y-.4,x-w/3,y+.4,'medium');
  out+=line(x+w/2,y,x+12,y)+text(x+14,y+1,'K1 · čistiace dvierka',2.8,'bold');
  out+=text(592,440,'K1 · ČISTENIE Z KRYTEJ TERASY',3.3,'bold');
  out+=paragraph(592,448,`Krídlo ${hatch.widthMm} × ${hatch.heightMm} mm je na osi komína X ${mm(hatchMm.x)} mm. Stred dvierok je vo výške ${level(hatch.centerElevationMm)}. Detail polohy pri okne O8 je na RE-02. Prístup cez obvodovú stenu, utesnenie a odstup od dreveného obkladu musí potvrdiť projektant s kominárom.`,222,3).svg;
  return out+'</g>';
}

function technicalStackElevation(d,def,u,v){
  if(!['E','S','NN'].includes(def.id))return '';
  const stack=d.heating.flue.stack, profile=def.axis==='x';
  const x=u(profile?stack.centerMm.x:stack.centerMm.y);
  const r=stack.diameterMm/100,top=v(stack.topElevationMm),bottom=v(stack.baseElevationMm);
  const wall=u(stack.facadeXmm),{branch,cleanout,jointElevationsMm}=d.serviceProjection;
  let out=`<g data-stack="${def.id}" data-center-y-mm="${stack.centerMm.y}" data-branch-z-mm="${stack.branchElevationMm}">`;
  if(profile){
    out+=rect(Math.min(x,wall),v(branch.z1),Math.abs(wall-x),(branch.z1-branch.z0)/50,'thin','#eee');
    for(const z of [2470,2930])out+=line(wall,v(z),x,v(z),'medium');
    out+=poly([[wall,bottom],[x,bottom],[wall,bottom+5.2]],'thin','white');
  }
  out+=rect(x-r,top+2.4,2*r,bottom-top-2.4,'medium','#eee');
  out+=poly([[x-2.96,top+2.4],[x,top],[x+2.96,top+2.4]],'medium','white');
  for(const z of jointElevationsMm)if(z>stack.baseElevationMm+50&&z<stack.topElevationMm-200)out+=line(x-r,v(z),x+r,v(z),'thin');
  if(!profile)out+=rect(x-cleanout.widthMm/100,v(cleanout.z1),cleanout.widthMm/50,(cleanout.z1-cleanout.z0)/50,'thin','white');
  return out+spot(x+r,top,stack.topElevationMm,'K2 · technická 1.07')+'</g>';
}
// Both outlets project over one another in the end elevations. The nearest
// grille is drawn last, with the projected heights and depths from the model.
function airElevation(d,view,u,v){
  if(!['E','S','NN'].includes(view))return '';
  const {exhaust,sanitary:{common}}=d.kitchenAir;
  const outlets=[['V1',exhaust],['V2',common]];
  if(view==='NN')outlets.reverse();
  return outlets.map(([id,duct])=>{
    const [x,y,z]=duct.axisMm.at(-1),{terminalWidthMm:w,terminalHeightMm:h,terminalDepthMm:depth}=duct;
    const front=view==='E',top=v(z+h/2),a=front?u(y-w/2):Math.min(u(x),u(x+depth));
    let panel=rect(a,top,(front?w:depth)/50,h/50,'medium','white');
    if(front){
      for(let i=-3;i<=3;i++)panel+=line(a,v(z+i*(h-60)/6),a+w/50,v(z+i*(h-60)/6));
      const bottom=v(z-h/2);
      panel+=line(u(y),bottom,u(y),bottom+2.5)+text(u(y),bottom+6,id,2.7,'bold halo','middle');
    }
    return `<g data-air-outlet="${id}" data-view="${view}" data-y-mm="${y}" data-z-mm="${z}">${panel}</g>`;
  }).join('');
}

function airSchedule(d){
  const {exhaust,sanitary:{common}}=d.kitchenAir;
  const {openings}=d.house.facades.east,stack=d.heating.flue.stack;
  const window=openings.find(o=>o.id==='EAST-02'),door=openings.find(o=>o.id==='EAST-03');
  const near=duct=>duct.axisMm.at(-1)[1]-duct.terminalWidthMm/2;
  const far=duct=>near(duct)+duct.terminalWidthMm;
  const windowGap=duct=>Math.max(near(duct)-window.startYmm-window.widthMm,window.startYmm-far(duct));
  const headGap=common.axisMm.at(-1)[2]-common.terminalHeightMm/2-window.sillMm-window.heightMm;
  const stackGap=stack.centerMm.y-stack.diameterMm/2-far(exhaust);
  const doorGap=door.startYmm-far(exhaust);
  let out=text(12,441,'VÝDUCHY · OSI A ROZMERY KRYTOV V mm',3.3,'bold');
  out+=table(12,448,254,[['Vetva',.28],['Ø',.10],['Os Y',.16],['Výška osi',.18],['Š × V × hĺbka',.28]],
    [exhaust,common].map((duct,i)=>{
      const [,y,z]=duct.axisMm.at(-1);
      return [i?'V2 · WC a kúpeľňa':'V1 · Digestor',duct.diameterMm,mm(y),level(z),`${duct.terminalWidthMm} × ${duct.terminalHeightMm} × ${duct.terminalDepthMm}`];
    })).svg;
  out+=text(280,441,'MEDZERY OD HRÁN KRYTOV V POHĽADE',3.3,'bold');
  out+=paragraph(280,449,`Oba kryty sú ${mm(headGap)} mm nad hornou hranou okna EAST-02. Vodorovne je od okna k V2 ${mm(windowGap(common))} mm a k V1 ${mm(windowGap(exhaust))} mm. Medzi krytmi je ${mm(near(exhaust)-far(common))} mm. Od V1 po plášť K2 je ${mm(stackGap)} mm. Overiť odstupy a spätné nasávanie pri okne.`,275,3).svg;
  out+=paragraph(280,465,`Ak sú dvere EAST-03 východom z únikovej cesty, preveriť v PBŘ vodorovný odstup ${mm(doorGap)} mm od V1 po ostenie. Ventily v miestnostiach sú na TZ-01.`,275,3,'bold').svg;
  return out;
}

// Dimensioned attic projections are separate from the occupied-room plan.
// Each radius is tangent to the two neighbouring straight segments.
function ductLine(duct,points,scale){
  const radius=duct.bendRadiusMm/scale;
  const unit=([a,b],[x,y])=>[(x-a)/Math.hypot(x-a,y-b),(y-b)/Math.hypot(x-a,y-b)];
  let path='M'+points[0].join(' ');
  for(let i=1;i<points.length-1;i++){
    const [x,y]=points[i],[a,b]=unit(points[i-1],points[i]),[c,d]=unit(points[i],points[i+1]);
    const turn=Math.atan2(a*d-b*c,a*c+b*d),t=radius*Math.tan(Math.abs(turn)/2);
    path+=`L${x-a*t} ${y-b*t}A${radius} ${radius} 0 0 ${turn>0?1:0} ${x+c*t} ${y+d*t}`;
  }
  path+='L'+points.at(-1).join(' ');
  const width=duct.diameterMm/scale;
  return `<path d="${path}" fill="none" stroke="#333" stroke-width="${width}"/><path d="${path}" fill="none" stroke="white" stroke-width="${width-.36}"/><path d="${path}" fill="none" class="axis"/>`;
}

function atticPlan(d){
  const {exhaust,sanitary:{wc,bath,common}}=d.kitchenAir;
  const u=x=>525+(x-22783)/50,v=y=>86+(11500-y)/50;
  let out='<g data-detail="attic" data-scale="50">'+text(519,65,'POVALA · TRASY NAD PODHĽADMI  /  1 : 50',3.4,'bold');
  out+=text(519,74,'Tenké obrysy sú priemety stien pod potrubiami.',2.7);
  for(const {rectMm:r} of d.walls.filter(w=>['IW-BATH-105-NORTH','IW-STUDY-NORTH','IW-BATH-105-EAST','IW-WC-EAST','IW-BATH-105-SOUTH-E','C-KITCHEN-BEARING-WALL','C-KITCHEN-BEARING-WALL-E'].includes(w.id))){
    out+=rect(u(r.x0),v(r.y1),(r.x1-r.x0)/50,(r.y1-r.y0)/50,'hair','#eee');
  }
  const face=d.house.facades.east.faceXmm,inside=d.rooms.find(r=>r.number==='1.07').rectsMm[0].x1;
  out+=rect(u(inside),86,(face-inside)/50,112,'hair','#eee');
  const leg=(duct,indices)=>ductLine(duct,indices.map(i=>{const [x,y]=duct.axisMm.at(i);return [u(x),v(y)];}),50);
  const inlet=(duct,label,right)=>{
    const [x,y]=duct.axisMm[0];
    return `<circle cx="${u(x)}" cy="${v(y)}" r="${duct.diameterMm/100}" fill="white" class="medium"/>`
      +text(u(x)+(right?4:-4),v(y)+1,label,2.7,'halo',right?'start':'end');
  };
  const grille=(duct,id)=>{
    const [x,y]=duct.axisMm.at(-1);
    return rect(u(x),v(y+duct.terminalWidthMm/2),duct.terminalDepthMm/50,duct.terminalWidthMm/50,'medium','#eee')
      +text(u(x)+6,v(y)+1,`${id} · Ø ${duct.diameterMm}`,2.8,'bold');
  };
  out+='<g data-air-plan="V1">'+leg(exhaust,[0,3,-1])+inlet(exhaust,'Digestor',true)+grille(exhaust,'V1')+'</g>';
  out+='<g data-air-plan="V2">'+leg(wc,[0,2,-1])+leg(bath,[0,-1])+leg(common,[0,-1]);
  out+=inlet(wc,'WC · 1.06',false)+inlet(bath,'Kúpeľňa · 1.05',true)+grille(common,'V2');
  const {fanCenterXmm:x,fanLengthMm:l,fanDiameterMm:w}=common;
  const cx=u(x),cy=v(common.axisMm[0][1]),a=l/100,b=w/100;
  out+='<g data-fan="V2">'+rect(cx-a,cy-b,l/50,w/50,'medium','white');
  out+=line(cx-a,cy-b,cx+a,cy+b)+line(cx-a,cy+b,cx+a,cy-b)+'</g></g>';
  out+=line(cx,cy+b,cx,cy+7)+text(cx,cy+11,'Ventilátor nad pracovňou',2.7,'bold halo','middle');
  out+=text(519,216,`Ventilátor Ø ${w} × ${l} mm · X ${mm(x)} mm, Y ${mm(common.axisMm[0][1])} mm`,2.8);
  return out+'</g>';
}

function hoodSection(d){
  const {exhaust}=d.kitchenAir,{cabinet,extension,hood}=d.airDetail;
  const wall=d.walls.find(w=>w.id==='C-KITCHEN-BEARING-WALL').rectMm;
  const ceiling=d.rooms.find(r=>r.number==='1.07').clearHeightMm;
  const [,a,b,c]=exhaust.axisMm;
  const crossing=y=>a[2]+(b[2]-a[2])*(y-a[1])/(b[1]-a[1]);
  const u=y=>747+(y-wall.y0)/20,v=z=>188-(z-cabinet.bottomMm)/20;
  const edge=u(wall.y1),left=699;
  let out='<g data-detail="hood-rise" data-scale="20">'+text(682,65,'V1 · REZ PRI DIGESTORE  /  1 : 20',3.4,'bold');
  out+=text(682,74,`X ${mm(a[0])} mm · šikmý prestup cez nosnú stenu`,2.7);
  out+=rect(u(wall.y0),v(d.house.eavesElevationMm),edge-u(wall.y0),188-v(d.house.eavesElevationMm),'thin','url(#murivo)');
  out+=line(left,v(ceiling),u(wall.y0),v(ceiling),'medium')+text(left,v(ceiling)+5,'Podhľad 1.07',2.7);
  out+=rect(edge,v(cabinet.topMm),cabinet.depthMm/20,(cabinet.topMm-cabinet.bottomMm)/20,'medium','#eee');
  out+=rect(edge,v(extension.topMm),u(extension.rectMm.y1)-edge,(extension.topMm-extension.bottomMm)/20,'medium','#eee');
  const endY=wall.y0+(left-747)*20;
  const endZ=b[2]+(c[2]-b[2])*(endY-b[1])/(c[1]-b[1]);
  out+=ductLine(exhaust,[...exhaust.axisMm.slice(0,3),[a[0],endY,endZ]].map(([,y,z])=>[u(y),v(z)]),20);
  out+=rect(u(a[1])-hood.depthMm/40,v(hood.bottomMm+hood.bodyHeightMm),hood.depthMm/20,hood.bodyHeightMm/20,'thin','#bbb');
  out+=text(left,90,`Povala · os ${level(b[2])}`,2.8,'bold');
  out+=text(edge+4,v(extension.topMm)-5,'Skrinky 1.03',2.8,'bold');
  out+=text(682,207,`Os na líci kuchyne ${level(crossing(wall.y1))}, na líci 1.07 ${level(crossing(wall.y0))}.`,2.8);
  out+=text(682,216,'Sklon 45° · otvor a vplyv na murivo musí preveriť statik.',2.8);
  return out+'</g>';
}

function outletSection(d){
  const {exhaust,sanitary:{common}}=d.kitchenAir;
  const {apronZ}=d.airDetail,[[,,z0],[x1,,z1],[x2,,z2],[face,,z]]=common.axisMm;
  const wall=d.shellMeshes.find(m=>m.rect.x1===face&&m.rect.y0<common.axisMm[0][1]&&m.rect.y1>common.axisMm[0][1]&&m.z1>z);
  const inside=d.rooms.find(r=>r.number==='1.07').rectsMm[0].x1;
  const u=x=>646+(x-face)/20,v=h=>294-(h-2600)/20;
  let out='<g data-detail="outlet-fall" data-scale="20">'+text(519,237,'V2 · ZOSTUP K FASÁDE  /  1 : 20',3.4,'bold');
  out+=rect(u(inside),v(wall.z1),u(wall.rect.x0)-u(inside),294-v(wall.z1),'thin','url(#murivo)');
  out+=rect(u(wall.rect.x0),v(wall.z1),u(face)-u(wall.rect.x0),294-v(wall.z1),'thin','url(#insulation)');
  out+=line(u(face),v(apronZ),u(face)+6,v(apronZ),'medium');
  out+=line(519,294,u(inside),294,'medium');
  const startX=common.fanCenterXmm+common.fanLengthMm/2;
  const startZ=z0+(z1-z0)*(startX-common.axisMm[0][0])/(x1-common.axisMm[0][0]);
  out+=ductLine(common,[[u(startX),v(startZ)],...common.axisMm.slice(1).map(([x,,h])=>[u(x),v(h)])],20);
  out+=rect(u(face),v(z+common.terminalHeightMm/2),common.terminalDepthMm/20,common.terminalHeightMm/20,'medium','#eee');
  out+=text(519,302,'Podhľad 1.04',2.7)+text(654,302,'V2',2.7,'bold','end');
  out+=text(682,237,'DVE ODDELENÉ VETVY · ROVNAKÝ PROFIL OSÍ',3.2,'bold');
  out+=paragraph(682,247,`V1 na Y ${mm(exhaust.axisMm.at(-1)[1])} mm a V2 na Y ${mm(common.axisMm.at(-1)[1])} mm klesajú od X ${mm(x1)} po X ${mm(x2)} mm z ${level(z1)} na ${level(z2)}. Výduchy majú os ${level(z)}.`,145,2.9).svg;
  out+=paragraph(682,264,`Po vzťažnú úroveň lemu ${level(apronZ)} ostáva nad krytmi ${mm(apronZ-z-common.terminalHeightMm/2)} mm. Overiť veniec, skrytý žľab, prestupy a utesnenie.`,145,2.9).svg;
  out+=paragraph(682,281,'V drevenom strope a na povale preveriť polohu trámov, izoláciu, odvod kondenzátu a prístup na čistenie a servis.',145,2.9).svg;
  return out+'</g>';
}

// The office plinths and the living room brackets project onto the same
// line in the end elevations. Paint the unit nearest the viewer last.
function condenserElevation(d,def,u,v){
  if(!['E','S','NN'].includes(def.id))return '';
  const front=def.id==='E', units=[...d.heating.equipment.outdoorUnits];
  if(def.id==='NN')units.reverse();
  return units.map(ac=>{
    const {centerYmm:y,centerHeightMm:z,mount}=ac, x=ac.footprintMm.x1;
    const a=front?u(y-435):u(x-396),b=front?u(y+435):u(x-32);
    let panel=rect(Math.min(a,b),v(z+300),Math.abs(b-a),12,'medium','white');
    if(front){
      const cx=u(y-105),cy=v(z);
      panel+=line(u(y+191),v(z+300),u(y+191),v(z-300),'thin');
      for(const r of [1,3,5.17])panel+='<circle class="thin" fill="none" cx="'+cx+'" cy="'+cy+'" r="'+r+'"/>';
      for(let i=0;i<6;i++){
        const dx=5.17*Math.cos(i*Math.PI/6),dy=5.17*Math.sin(i*Math.PI/6);
        panel+=line(cx-dx,cy-dy,cx+dx,cy+dy,'thin');
      }
      for(const side of [-1,1]){
        const ground=mount==='ground';
        const half=ground?53:22, center=y+side*(ground?260:321);
        panel+=rect(Math.min(u(center-half),u(center+half)),v(z-300),half*2/50,
          ground?v(d.sideAccess.paving.topMm)-v(z-300):1.04,'thin','#eee');
      }
    }else if(mount==='ground'){
      panel+=rect(Math.min(u(x-412),u(x-2)),v(z-300),8.2,v(d.sideAccess.paving.topMm)-v(z-300),'thin','#eee');
    }else{
      panel+=line(u(ac.wallXmm),v(z-335),u(x-37),v(z-335),'medium');
      panel+=line(u(ac.wallXmm),v(z-500),u(x-245),v(z-335),'thin');
    }
    return '<g data-outdoor-ac="'+def.id+'" data-mount="'+mount+'">'+panel+'</g>';
  }).join('');
}
function gableLight(triangle,u,v){
  const project=pts=>pts.map(([x,z])=>[u(x),v(z)]);
  return triangle.frame.map(part=>poly(project(part),'thin','#bbb')).join('')+poly(project(triangle.pane),'thin','white');
}

// Unlike the exterior (reversed X) elevation, this detail looks north from
// the living room. Both edges come from the same modelled plaster profile.
function gableLightDetail(d){
  const {triangle}=d;
  const [[west,base],,[east,apex]]=triangle.vertices;
  const vaultAt=x=>Math.max(...profileHeights(triangle.closure,x));
  const pitch=Math.atan2(apex-base,east-west)*180/Math.PI;
  const u=x=>612+(x-west)/10,v=z=>261-(z-base)/10;
  const x0=u(west),x1=u(east),y0=v(base),y1=v(apex);
  const ceilingWest=v(vaultAt(west)),ceilingEast=v(vaultAt(east));
  let out='<g data-detail="O11" data-scale="10">';
  out+=text(592,75,'O11 · POHĽAD Z OBÝVAČKY  /  DETAIL 1 : 10',3.6,'bold');
  out+=text(592,85,`Rám aj podhľad majú sklon ${mm(pitch)}°. Pás omietky je po celej dĺžke rovnako široký.`,3);
  out+=text(592,92,'Horná čiara označuje vzťažnú rovinu podhľadu.',3);
  out+=poly([[x0,y0],[x1,y1],[x1,ceilingEast],[x0,ceilingWest]],'thin','#eee');
  out+=line(x0,ceilingWest,x1,ceilingEast,'medium','data-vault="O11"')+gableLight(triangle,u,v);
  out+=line(x0,y0,x1,y1,'medium','data-head="O11"');
  out+=dimH(x0,x1,y0+12,y0,mm(east-west))+dimV(y1,y0,x1+13,x1,mm(apex-base));
  out+=text(738,227,'O11',4,'bold','middle')+text(738,234,'Pevný svetlík',3,'','middle');
  out+=text(592,287,`Spodná hrana ${level(base)} · vrchol ${level(apex)} · spoločné ostenia s oknom O8`,3,'bold');
  return out+'</g>';
}

function facadeSheet(d,f,index){
  const def=f.def,reverse=['N','W','WW','NN','NN2','L'].includes(def.id),length=(def.to-def.from)/50;
  const left=52,base=235,u=a=>left+(reverse?def.to-a:a-def.from)/50,v=z=>base-z/50;
  let out=text(12,47,`ROVINA ${def.axis==='x'?'Y':'X'} = ${mm(def.outer)} mm · čítanie ${reverse?'klesajúcich':'rastúcich'} súradníc ${def.axis.toUpperCase()}`,3);
  const roofFaces=d.roof.faces.filter(face=>def.id==='S'?['MAIN_FRONT','WING_OUTER'].includes(face.id):def.id==='E'?face.id==='WING_OUTER':def.id==='N'?face.id==='MAIN_GARDEN':def.id==='WW'?face.id==='WING_INNER':false);
  out+=`<defs><clipPath id="facade-roof-${def.id}"><rect x="${left}" y="60" width="${length}" height="190"/></clipPath></defs><g clip-path="url(#facade-roof-${def.id})">`;
  for(const face of roofFaces){const pts=face.vertexIndices.map(i=>d.roof.vertices[i]);out+=poly(pts.map(p=>[u(def.axis==='x'?p.xMm:p.yMm),v(p.elevationMm)]),'thin','#f6f6f6');
    for(const seam of d.roof.seamSegments.filter(s=>s.faceId===face.id))out+=line(u(def.axis==='x'?seam.start.xMm:seam.start.yMm),v(seam.start.elevationMm),u(def.axis==='x'?seam.end.xMm:seam.end.yMm),v(seam.end.elevationMm),'hair');
  }
  out+='</g>';
  // Plane-local wall spans and real over-opening headers.
  for(const seg of f.segments){if(seg.kind==='open')continue;
    const h=def.id==='L'?d.house.porches.gardenLoggia.soffitElevationMm:def.id==='NN2'?d.house.porches.wingEnd.ringBeam.bottomMm:d.house.eavesElevationMm;
    out+=rect(Math.min(u(seg.a),u(seg.b)),v(h),(seg.b-seg.a)/50,h/50,'',def.id==='NN2'?'url(#timber)':'white');
  }
  const top=def.id==='L'?d.house.porches.gardenLoggia.soffitElevationMm:def.id==='NN2'?d.house.porches.wingEnd.ringBeam.bottomMm:d.house.eavesElevationMm;
  if(def.id!=='NN')out+=line(left,v(top),left+length,v(top),'medium');
  out+=line(left,v(0),left,v(top),'medium')+line(left+length,v(0),left+length,v(top),'medium');
  for(const seg of f.segments.filter(s=>s.kind==='open'))out+=line(u(seg.a),v(0),u(seg.a),v(top),'medium')+line(u(seg.b),v(0),u(seg.b),v(top),'medium');
  const larch=def.id==='N'?[[10640,11840],[14340,15840]]:def.id==='L'?[[d.house.porches.gardenLoggia.backLarch.startXmm,d.house.porches.gardenLoggia.backLarch.endXmm]]:[];
  for(const [a,b] of larch)out+=rect(Math.min(u(a),u(b)),v(2750),(b-a)/50,2750/50,'thin','url(#timber)');
  for(const seg of f.segments.filter(s=>s.kind==='open')){
    const headers=d.shellMeshes.filter(m=>def.prefix&&m.name.startsWith(def.prefix)&&m.z0>0&&(def.axis==='x'?m.rect.x0<=seg.a+1&&m.rect.x1>=seg.b-1:m.rect.y0<=seg.a+1&&m.rect.y1>=seg.b-1));
    for(const h of headers)out+=rect(Math.min(u(seg.a),u(seg.b)),v(h.z1),(seg.b-seg.a)/50,(h.z1-h.z0)/50,'medium','white');
  }
  if(def.id==='W'){const p=d.roofParameters;out+=poly([[u(p.frontEaveYmm),v(p.eavesElevationMm)],[u(p.mainRidgeYmm),v(p.ridgeElevationMm)],[u(p.gardenEaveYmm),v(p.eavesElevationMm)]],'medium','white');}
  if(def.id==='NN'){
    const p=d.roofParameters;out+=line(u(p.wingInnerEaveXmm),v(p.eavesElevationMm),u(p.wingRidgeXmm),v(p.ridgeElevationMm),'heavy')+line(u(p.wingRidgeXmm),v(p.ridgeElevationMm),u(p.maxXmm),v(p.eavesElevationMm),'heavy');
    out+=text(left+length/2,v(1800),'OTVORENÝ PORTÁL · presklenie 2 500 mm za rovinou',2.8,'halo','middle');
    for(const h of d.porchEnvelope.supportHeads)out+=poly(h.polygonXZMm.map(([x,z])=>[u(x),v(z)]),'medium','white');
  }
  const openings=openingRows(d).filter(o=>o.facade===def.id);
  for(const o of openings)out+=openingDrawing(o,u,v,def.axis);
  if(def.id==='NN2'){
    const p=d.house.porches.wingEnd,g=p.gableWindow,top=d.triangle.vertices[2][1];
    out+=rect(Math.min(u(p.ringBeam.spanStartXmm),u(p.ringBeam.spanEndXmm)),v(p.ringBeam.topMm),(p.ringBeam.spanEndXmm-p.ringBeam.spanStartXmm)/50,(p.ringBeam.topMm-p.ringBeam.bottomMm)/50,'medium','url(#timber)');
    for(const profile of d.porchExteriorProfiles)out+=poly(profile.map(([x,z])=>[u(x),v(z)]),'thin','url(#timber)');
    out+='<g data-gable-light="O11">'+gableLight(d.triangle,u,v)+'</g>'+gableLightDetail(d);
    out+=text(u(g.endXmm-450),v(g.bottomMm+350),'O11',3,'bold halo','middle');
    out+=text(350,130,'O11 · svetlík nad rovinou pôdorysu',3.2,'bold')+text(350,138,`X ${mm(g.startXmm)}–${mm(g.endXmm)} · spodná hrana ${level(g.bottomMm)}`,3)+text(350,146,`vrchol ${level(top)} · presný model ${mm(top)} mm`,3);
  }
  // Datum only. Do not substitute a render lawn height for surveyed terrain.
  out+=line(left-8,base,left+length+8,base,'datum');
  const pts=[...new Set(f.segments.flatMap(s=>[s.a,s.b]))].sort((a,b)=>a-b);
  for(let i=1;i<pts.length;i++)out+=dimH(u(pts[i-1]),u(pts[i]),base+22,base);
  out+=dimH(left,left+length,base+35,base,mm(def.to-def.from));
  const axes=(def.axis==='x'?d.gridX:d.gridY).filter(a=>a.at>=def.from&&a.at<=def.to);
  for(const a of axes)out+=line(u(a.at),base+40,u(a.at),base+54,'axis')+circle(u(a.at),base+58,3.4,a.label);
  out+=spot(left-15,v(0),0,'',-1);
  if(def.id==='L')out+=spot(left+length+2,v(top),top,'podhľad lodžie');
  else if(def.id==='NN2')out+=spot(left+length+2,v(d.house.ridgeElevationMm-d.house.porches.wingEnd.ceilingClearanceMm),d.house.ridgeElevationMm-d.house.porches.wingEnd.ceilingClearanceMm,'horný obklad');
  else {
    const right=left+length+(def.id==='S'?12:2);
    out+=spot(right,v(3125),3125,'hrana strechy')+spot(right,v(5560),5560,'hrebeň rovín');
  }
  const chimney=technicalStackElevation(d,def,u,v), ac=condenserElevation(d,def,u,v);
  const air=airElevation(d,def.id,u,v);
  out+=(def.id==='NN'?air+chimney:chimney+air)+ac;
  out+=livingStackElevation(d,def.id,u,v);
  if(def.id==='NN2')out+=livingHatchElevation(d,u,v);
  let terrace=terraceIntervals(d,def.axis,def.outer).map(([a,b])=>[Math.max(a,def.from),Math.min(b,def.to)]).filter(([a,b])=>b>a);
  if(def.id==='W')terrace=terrace.flatMap(([a,b])=>f.segments.filter(s=>s.kind==='open').map(s=>[Math.max(a,s.a),Math.min(b,s.b)]).filter(([lo,hi])=>hi>lo));
  for(const [a,b] of terrace)out+=line(u(a),v(d.deck.topMm),u(b),v(d.deck.topMm),'medium');
  if(terrace.length)out+=text(left+length+5,v(d.deck.topMm)+12,`terasa ${level(d.deck.topMm)} · modelová hladina`,2.7);
  if(def.id==='NN'){
    for(const step of [...d.exteriorSteps].sort((a,b)=>a.rect.y0-b.rect.y0))out+=rect(Math.min(u(step.rect.x0),u(step.rect.x1)),v(step.z1),(step.rect.x1-step.rect.x0)/50,(step.z1-step.z0)/50,'thin','white');
    out+=stepsDetail(d,592,178);
  }
  if(['L','NN2'].includes(def.id)){
    const porch=def.id==='NN2',from=porch?d.house.porches.wingEnd.glazingFaceYmm:d.house.porches.gardenLoggia.backFaceYmm,to=porch?d.house.porches.wingEnd.frontYmm:d.footprint.gardenY;
    const x=420,z=235,h=porch?d.house.eavesElevationMm:d.house.porches.gardenLoggia.soffitElevationMm,w=(to-from)/50;
    out+=text(x,155,porch?'VRATNÉ LÍCE KRYTEJ TERASY':'BOČNÉ LÍCE LODŽIE',3.2,'bold')+text(x,163,`X ${mm(porch?d.house.porches.wingEnd.eastWallInnerXmm:d.house.porches.gardenLoggia.eastInnerXmm)} · Y ${mm(from)}–${mm(to)}`,2.8);
    out+=rect(x,z-h/50,w,h/50,'medium','white')+dimH(x,x+w,z+16,z,mm(to-from))+dimV(z-h/50,z,x+w+15,x+w,mm(h));
    if(porch)for(const part of d.porchEnvelope.supportHeads){const heights=profileHeights(part.polygonXZMm,d.house.porches.wingEnd.eastWallInnerXmm);if(heights.length){const high=Math.max(...heights);out+=rect(x+(part.startYmm-from)/50,z-high/50,(part.endYmm-part.startYmm)/50,(high-Math.min(...heights))/50,'medium','white')+spot(x+w+22,z-high/50,high,'hlava podpory')+text(x+w+28,z-high/50+6,`${mm(high)} mm · model`,2.5);}}
  }
  out+=text(12,325,'VYTYČOVACIE ÚDAJE OTVOROV TEJTO ROVINY',3.5,'bold');
  out+=table(12,333,545,[['Kód / identifikátor',.32],['Od / do [mm]',.27],['Š × V [mm]',.21],['Parapet / nadpražie',.20]],openings.map(o=>[o.code+' / '+o.id,`${o.axis.toUpperCase()} ${mm(o.start)} / ${mm(o.end)}`,`${mm(o.width)} × ${mm(o.height)}`,`${mm(o.sill)} / ${mm(o.sill+o.height)}`])).svg;
  out+=legend(592,338);
  out+=paragraph(592,407,'Obvodový plášť SO30 + TI20: nosné murivo 300 mm a ETICS 200 mm. Voľné piliere SO50: 500 mm plné murivo. Skladby a detaily DT/SK.',222,3).svg;
  if(def.id==='E'){
    out+=airSchedule(d)+atticPlan(d)+hoodSection(d)+outletSection(d);
    const stack=d.heating.flue.stack;
    out+=text(592,440,'K2 · KOMÍN TECHNICKEJ MIESTNOSTI',3.3,'bold');
    out+=text(592,476,'KLIMATIZÁCIA · VONKAJŠIE JEDNOTKY',3.3,'bold');
    out+=paragraph(592,484,'K3 pri obývačke je na konzolách, K4 pri pracovni na pätkách. Preveriť párovanie, kotvenie, servis, kondenzát a prúdenie pri výduchoch V1 a V2.',222,3).svg;
    out+=text(12,412,'PRACOVŇA 1.04 · PLNÁ BOČNÁ STENA',3.3,'bold');
    out+=paragraph(12,420,'Otvor O5 sa ruší vrátane parapetu a tienenia. Na východnej fasáde pokračuje murivo aj izolácia. Jediné okno pracovne O4 je na uličnej fasáde.',325,3).svg;
    out+=paragraph(592,448,`Os K2 je na Y ${mm(stack.centerMm.y)} mm, ${mm(stack.centerMm.x-stack.facadeXmm)} mm od fasády. Priamy dymovod Ø ${d.heating.flue.diameterMm} mm vedie od kotla vo výške ${level(stack.branchElevationMm)}. Komín končí na ${level(stack.topElevationMm)}. Prestup, kotvenie a odstupy treba doriešiť v R08. Pôdorys je na TZ-01.`,222,3).svg;
  }
  if(def.id==='L')out+=paragraph(592,448,`Bočná stena lodžie: X ${mm(d.house.porches.gardenLoggia.eastInnerXmm)}, Y ${mm(def.outer)}–${mm(d.footprint.gardenY)}; bez otvorov.`,222,3).svg;
  // Draw after dimension extensions so the datum explanation remains readable.
  out+=text(left,base+8,'M0 · podlaha modelu; R0 = 184,200 m ulica; ΔFFL zatiaľ neurčené',2.8,'halo');
  return sheet(d,`D1.1.PO-${String(index+1).padStart(2,'0')}`,def.name,out,'Presná modelová projekcia. R05/R06: chýba skutočný terén, sokel, finálne povrchy a realizačné detaily. Rozmery otvorov sú modelové stavebné otvory; výrobný rozmer určí dodávateľ.');
}
function planMap(d,x=22,y=48){
  const f=d.footprint;const u=a=>x+(a-f.x0)/50,v=a=>y+(f.y1-a)/50;
  let svg='';
  for(const m of d.shellMeshes.filter(m=>m.z0<=0&&m.z1>1200)){
    const pts=m.polygon.split(' ').map(p=>p.split(',').map(Number)).map(([a,b])=>[u(a),v(-b)]);
    svg+=poly(pts,'thin',m.name.includes('izolácia')?'url(#insulation)':'url(#murivo)');
  }
  for(const {mesh:m} of d.interiorMeshes){const r=m.rect;svg+=rect(u(r.x0),v(r.y1),(r.x1-r.x0)/50,(r.y1-r.y0)/50,'thin',m.name.includes('WOOL')||m.name.includes('CAVITY')?'url(#insulation)':'url(#murivo)');}
  for(const r of d.rooms){const p=r.standingPointMm;svg+=text(u(p.x),v(p.y),r.number,2.7,'bold halo','middle');}
  return {svg,u,v};
}
function livingStackFootprint(d,u,v){
  const {finishMm,bodyMm,linerMm,flue}=d.living.stove;
  const box=(r,fill)=>rect(u(r.x0),v(r.y1),(r.x1-r.x0)/50,(r.y1-r.y0)/50,'thin',fill);
  const x=u(finishMm.x1),y=v(flue.centerMm.y);
  return '<g data-k1-footprint>'+box(finishMm,'white')+box(bodyMm,'#ccc')+box(linerMm,'white')
    +line(x,y,x+6,y)+text(x+8,y+1,'K1 · RE-02',2.7,'bold halo')+'</g>';
}
function tracePlan(d,svg){
  const ext=d.planExtent,tx=x=>8+(x-ext.x0)/50,ty=y=>8+(ext.y1-y)/50;
  const traces=drawingCuts(d).map(c=>{const ax=c.axis==='x'?tx(c.from):tx(c.at),ay=c.axis==='x'?ty(c.at):ty(c.from),bx=c.axis==='x'?tx(c.to):tx(c.at),by=c.axis==='x'?ty(c.at):ty(c.to);
    const arrow=(x,y)=>c.axis==='x'?poly([[x,y-5],[x+2,y],[x-2,y]],'thin','black'):poly([[x-5,y],[x,y-2],[x,y+2]],'thin','black');
    return line(ax,ay,bx,by,'cutline')+text(ax+4,ay-3,c.id,3.8,'bold halo')+text(bx+4,by-3,c.id,3.8,'bold halo')+arrow(ax,ay)+arrow(bx,by);}).join('');
  // Embed the existing SVG untouched. Only an independent trace overlay is added.
  const base=svg.replace(/width="[^"]+"/,'width="841mm"').replace(/height="[^"]+"/,'height="594mm"');
  return {id:'D1.1.002-C-RE',title:'Existujúci pôdorys · stopy rezov',status:'NOT_FOR_CONSTRUCTION',scale:'1 : 50',svg:base.replace('</svg>',`${traces}<rect x="8" y="574" width="810" height="12" fill="white"/>${text(12,579,'PÔVODNÉ ±0,000 TOHTO LISTU = M0 PODLAHY; R0 ULICE = 184,200 m; ROZDIEL ΔFFL ZATIAĽ NEURČENÝ.',2.7,'bold')}${text(12,584,'DOPLNENÉ STOPY A-A, B-B, C-C · geometria a kódy bez zmeny · nové konštrukcie NEVYDANÉ NA REALIZÁCIU',2.7,'bold')}</svg>`)};
}
const crosses=(r,axis,at,inclusive=false)=>axis==='x'?(inclusive?r.y0<=at&&r.y1>=at:r.y0<at&&r.y1>at):(inclusive?r.x0<=at&&r.x1>=at:r.x0<at&&r.x1>at);
const along=(r,axis)=>axis==='x'?[r.x0,r.x1]:[r.y0,r.y1];
export function profileHeights(polygon,x){
  const values=[];
  for(let i=0;i<polygon.length;i++){const a=polygon[i],b=polygon[(i+1)%polygon.length];if(a[0]===b[0]){if(Math.abs(x-a[0])<1e-7)values.push(a[1],b[1]);continue;}const t=(x-a[0])/(b[0]-a[0]);if(t>=0&&t<=1)values.push(a[1]+t*(b[1]-a[1]));}
  return [...new Set(values)];
}
export function sectionPorchEnvelope(d,cut){
  const parts=[...d.porchEnvelope.supportHeads,...d.porchEnvelope.soffitPanels,...d.porchExteriorProfiles.map((polygonXZMm,i)=>({id:`PORCH-GABLE-${i+1}`,kind:'LARCH_GABLE',polygonXZMm,startYmm:d.house.porches.wingEnd.gablePlaneYmm,endYmm:d.house.porches.wingEnd.gablePlaneYmm+56}))];
  return parts.flatMap(part=>{
    if(cut.axis==='x')return cut.at>=part.startYmm&&cut.at<=part.endYmm?[{...part,points:part.polygonXZMm}]:[];
    const heights=profileHeights(part.polygonXZMm,cut.at);
    return heights.length?[{...part,points:[[part.startYmm,Math.min(...heights)],[part.endYmm,Math.min(...heights)],[part.endYmm,Math.max(...heights)],[part.startYmm,Math.max(...heights)]]}]:[];
  });
}
function mergeSpans(intervals){const merged=[];for(const p of [...intervals].sort((a,b)=>a[0]-b[0])){if(merged.length&&p[0]<=merged.at(-1)[1])merged.at(-1)[1]=Math.max(p[1],merged.at(-1)[1]);else merged.push([...p]);}return merged;}
export function terraceIntervals(d,axis,at){return mergeSpans(d.terraces.flatMap(t=>t.rects).filter(r=>crosses(r,axis,at,true)).map(r=>along(r,axis)));}
export function sectionWallSlices(d,cut){
  const result=[];
  for(const m of [...d.shellMeshes,...d.interiorMeshes.map(m=>m.mesh)]){
    if(!crosses(m.rect,cut.axis,cut.at)||m.z1<=0||/hlava|obklad/.test(m.name))continue;
    let [a,b]=along(m.rect,cut.axis);if(b-a>1000)continue;
    for(const f of d.facades.filter(f=>f.def.axis!==cut.axis&&cut.at>f.def.from&&cut.at<f.def.to)){
      const lo=Math.min(f.def.outer,f.def.inner),hi=Math.max(f.def.outer,f.def.inner);
      if(a<hi&&b>lo){a=Math.max(a,lo);b=Math.min(b,hi);}
    }
    if(b>a)result.push({m,a,b});
  }
  return result;
}
export function sectionRoomSpans(d,cut,room){
  let spans=mergeSpans(room.rectsMm.filter(r=>crosses(r,cut.axis,cut.at)).map(r=>along(r,cut.axis)));
  for(const {a,b} of sectionWallSlices(d,cut).filter(({m})=>m.z0<=0&&m.z1>0)){
    spans=spans.flatMap(([lo,hi])=>b<=lo||a>=hi?[[lo,hi]]:[[lo,Math.max(lo,a)],[Math.min(hi,b),hi]].filter(([p,q])=>q>p));
  }
  return spans;
}
export function sectionDimensionPoints(d,cut){
  const spans=[...d.walls.filter(w=>crosses(w.rectMm,cut.axis,cut.at)).map(w=>along(w.rectMm,cut.axis)).filter(([a,b])=>b-a<=1000),...d.facades.filter(f=>f.def.axis!==cut.axis&&cut.at>f.def.from&&cut.at<f.def.to&&f.segments.some(s=>s.kind!=='open'&&cut.at>s.a&&cut.at<s.b)).map(f=>[Math.min(f.def.outer,f.def.inner),Math.max(f.def.outer,f.def.inner)])];
  return [...new Set([...mergeSpans(spans).flat(),...terraceIntervals(d,cut.axis,cut.at).flat()])].filter(p=>p>=cut.from&&p<=cut.to).sort((a,b)=>a-b);
}
function stepsDetail(d,x,y){
  const steps=[...d.exteriorSteps].sort((a,b)=>a.rect.y0-b.rect.y0),origin=steps[0].rect.y0,u=a=>x+8+(a-origin)/5,v=z=>y+23-z/5;
  let out=text(x,y,'MODELOVÉ STUPNE TERASY · PROFIL 1 : 5',3.1,'bold');
  for(const s of steps){out+=rect(u(s.rect.y0),v(s.z1),(s.rect.y1-s.rect.y0)/5,(s.z1-s.z0)/5,'thin','#eee')+dimH(u(s.rect.y0),u(s.rect.y1),y+50,v(s.z0),mm(s.rect.y1-s.rect.y0));}
  out+=dimH(u(steps[0].rect.y0),u(steps.at(-1).rect.y1),y+61,y+50,mm(steps.at(-1).rect.y1-steps[0].rect.y0));
  out+=table(x,y+69,232,[['Stupeň',.22],['Horné / dolné Z',.48],['Hrúbka',.30]],steps.map((s,i)=>[String(i+1),`${level(s.z1)} / ${level(s.z0)}`,`${mm(s.z1-s.z0)} mm`]),9).svg;
  out+=paragraph(x,y+103,'Úrovne modelu; nie hotový návrh schodiska. Terén, založenie a napojenie sú otvorené.',232,2.5).svg;
  return out;
}
export function sectionGarageGable(d,cut){
  if(cut.axis!=='x')return null;
  const g=d.garageGable;
  if(g.planeMm<cut.from||g.planeMm>cut.to)return null;
  for(let i=1;i<g.vertices.length;i++){
    const a=g.vertices[i-1],b=g.vertices[i];
    if(cut.at>=a[0]&&cut.at<=b[0])return {at:g.planeMm,bottom:g.vertices[0][1],top:a[1]+(b[1]-a[1])*(cut.at-a[0])/(b[0]-a[0])};
  }
  return null;
}
// Intersect the actual rotated casing with the cut. The pipe axis is
// offset from the geometric centre of the appliance.
export function stoveSection(d,cut) {
  const {centerMm,product,flue}=d.living.stove;
  if(cut.axis!=='x'||cut.at!==centerMm.y)throw Error('Section must pass through the vertical outlet');
  const hits=[];
  for(const [i,p] of d.stoveCasingMm.entries()){
    const q=d.stoveCasingMm[(i+1)%d.stoveCasingMm.length];
    if((p.y>cut.at)!==(q.y>cut.at))hits.push(p.x+(q.x-p.x)*(cut.at-p.y)/(q.y-p.y));
  }
  if(hits.length!==2)throw Error('Expected two intersections at the stove');
  const {finishMm,elbow}=d.living.stove;
  const toFace=(finishMm.y0-centerMm.y)/(flue.centerMm.y-centerMm.y);
  return {left:Math.min(...hits),right:Math.max(...hits),x:centerMm.x,
    base:product.hearth.thickness,top:product.hearth.thickness+product.height,
    outlet:product.outlet.diameter,joint:elbow.height,end:flue.terminationElevationMm,
    portX:centerMm.x+(flue.centerMm.x-centerMm.x)*toFace};
}

// Enlarged plan on RE-02. The full window jamb, wall layers, casing and
// connector use one scale. Hatch access through the wall is still a proposal.
function stoveDetail(d,k){
  const {bodyMm:b,linerMm:l,finishMm:f,flue,hatchMm,hatch,centerMm}=d.living.stove;
  const scale=10, u=x=>640+(x-b.x0)/scale, v=y=>174+(b.y1-y)/scale;
  const box=(r,cls,fill)=>rect(u(r.x0),v(r.y1),(r.x1-r.x0)/scale,(r.y1-r.y0)/scale,cls,fill);
  const glazing=d.openings.find(o=>o.code==='O8').item;
  const shaft=u(flue.centerMm.x),hx=u(hatchMm.x),hy=v(hatchMm.y);
  const x=u(k.x),y=v(centerMm.y),end=u(f.x1),face=v(f.y0);
  let out='<g data-detail="K1" data-scale="10">';
  out+=text(585,67,'K1 · NAPOJENIE NA OSTENIE O8  /  PÔDORYS 1 : 10',3.6,'bold');
  const atStove=m=>m.z0<k.top&&m.z1>k.top;
  for(const m of d.shellMeshes.filter(atStove)){
    const r=m.rect;
    if(r.x0>=f.x1||r.x1<=21040||r.y0>=hatchMm.y||v(r.y1)>=300)continue;
    out+=box({...r,y0:Math.max(r.y0,b.y1-(300-174)*scale)},'thin',m.name.includes('izolácia')?'url(#insulation)':'url(#murivo)');
  }
  for(const m of glazing.meshes.filter(atStove)){
    if(u(m.rect.x0)>=811)continue;
    out+=box({...m.rect,x1:Math.min(m.rect.x1,b.x0+(811-640)*scale)},'medium',m.rect.x0===glazing.rect.x0?'#aaa':'white');
  }
  out+=text(752,v(glazing.rect.y1)-4,'O8 · pevné presklenie',3,'bold','middle');
  out+=rect(hx-hatch.widthMm/(2*scale),hy-1,hatch.widthMm/scale,2,'medium','#555');
  out+=line(hx+hatch.widthMm/(2*scale),hy,723,hy)+text(726,hy+1,'Čistiace dvierka z krytej terasy',3,'bold');
  out+=line(shaft,hy+1,shaft,v(flue.centerMm.y),'axis');
  out+='<g data-k1-finish>'+box(f,'medium','#fafafa')+'</g>';
  out+=box(b,'thin','#dfdfdf')+box(l,'medium','white');
  out+=line(shaft,v(b.y1)-2,shaft,face+2,'axis')+line(u(b.x0)-2,v(flue.centerMm.y),u(b.x1)+2,v(flue.centerMm.y),'axis');
  out+=dimH(u(b.x0),u(b.x1),101,v(b.y1),mm(flue.widthMm))+dimH(u(b.x1),end,101,v(b.y1),mm(f.x1-b.x1));
  out+=dimH(u(b.x0),end,90,101,mm(f.x1-f.x0));
  out+=dimV(v(f.y1),face,end+9,end,mm(f.y1-f.y0));
  out+=line(end,v(f.y1),end,v(f.y1)-42,'heavy');
  out+=line(u(b.x1)+4,v(f.y1)+6,723,v(f.y1)+6)+text(726,v(f.y1)+7,`Dorovnanie o ${mm(f.x1-b.x1)} mm k oknu`,3,'bold');
  out+=line(u(l.x1),v(l.y0)-1,723,v(l.y0)-1)+text(726,v(l.y0),`Prieduch ${flue.linerWidthMm} × ${flue.linerWidthMm} mm`,3);
  out+=line(u(b.x1)-4,v(b.y0)+1.5,723,v(b.y0)-4)+text(726,v(b.y0)-3,`Čelo pred telesom o ${mm(b.y0-f.y0)} mm`,3);
  out+=poly(d.stoveCasingMm.map(p=>[u(p.x),v(p.y)]),'medium','#eee');
  const r=k.outlet/(2*scale),dx=r*Math.hypot(1,(x-u(k.portX))/(y-face));
  out+=poly([[x-dx,y],[u(k.portX)-dx,face],[u(k.portX)+dx,face],[x+dx,y]],'thin','#888');
  out+=`<circle cx="${x}" cy="${y}" r="${k.outlet/(2*scale)}" fill="white" class="medium"/>`;
  out+=line(shaft,v(flue.centerMm.y),x,y,'axis');
  out+=line(631,y,723,y,'axis')+text(726,y+1,'B-B · os hrdla kachlí',2.8,'bold');
  out+=line(x,face+6,723,face+6)+text(726,face+7,`Dymovod nad kachľami Ø${k.outlet} mm`,3);
  out+=text(585,316,`Hotové líce siaha od X ${mm(f.x0)} po X ${mm(f.x1)} mm. Na strechu pokračuje iba teleso ${flue.widthMm} × ${flue.widthMm} mm.`,3,'bold');
  out+=text(585,324,'Os čistiacich dvierok zostáva v osi prieduchu. Prestup stenou je predmetom návrhu R08.',3);
  return out+'</g>';
}

// Show the full gable separately from the larger K1 detail so both window
// reveals and the fixed TV bay can be checked against the same datum.
function gableAlignment(d){
  const {finishMm:f,bodyMm,linerMm}=d.living.stove;
  const {rectMm:tv,centralBayMm:[a,b]}=d.living.fitout.tvWall;
  const o=openingRows(d).find(r=>r.code==='O8');
  const scale=20,u=x=>21+(x-f.x0)/scale,v=y=>459+(f.y1-y)/scale;
  const box=(r,fill)=>rect(u(r.x0),v(r.y1),(r.x1-r.x0)/scale,(r.y1-r.y0)/scale,'thin',fill);
  const center=(x0,x1,y,label)=>text(u((x0+x1)/2),y,label,2.8,'bold halo','middle');
  let out='<g data-detail="gable" data-scale="20">';
  out+=text(12,417,'OBÝVAČKA 1.03 · ZAROVNANIE OBOCH STRÁN OKNA  /  PÔDORYS 1 : 20',3.3,'bold');
  for(const m of d.shellMeshes.filter(m=>m.z0<1000&&m.z1>1000&&m.name.startsWith('Krytá terasa · '))){
    const r=m.rect;
    if(r.y0<f.y1||r.y1>o.plane||r.x1<=f.x0||r.x0>=tv.x1)continue;
    out+=box({...r,x0:Math.max(f.x0,r.x0),x1:Math.min(tv.x1,r.x1)},m.name.includes('izolácia')?'url(#insulation)':'url(#murivo)');
  }
  for(const m of o.item.meshes.filter(m=>m.z0<1000&&m.z1>1000)){
    out+=box(m.rect,m.rect.x1-m.rect.x0<100?'#888':'white');
  }
  out+=box(f,'white')+box(bodyMm,'#ddd')+box(linerMm,'white');
  out+='<g data-tv-wall>'+box(tv,'#eee')+'</g>';
  for(const x of [a,b])out+=line(u(x),v(tv.y1),u(x),v(tv.y0));
  const dims=[f.x0,o.start,o.end,a,b,tv.x1];
  for(const [i,x] of dims.slice(1).entries())out+=dimH(u(dims[i]),u(x),427,v(o.plane),mm(x-dims[i]));
  out+=dimV(v(f.y1),v(f.y0),14,u(f.x0),mm(f.y1-f.y0));
  out+=center(f.x0,f.x1,450,'K1')+center(o.start,o.end,454,'O8 · pevné presklenie');
  out+=center(tv.x0,a,471,'Skrinka')+center(a,b,471,'Pole pre TV')+center(b,tv.x1,471,'Skrinka');
  out+=line(u(f.x1),v(f.y0),u(tv.x0),v(tv.y0),'axis');
  out+=center(f.x0,tv.x1,487,`Spoločné líce Y ${mm(f.y0)} mm`);
  out+=text(337,435,'K1 A TV ZOSTAVA PRI OKNE O8',3.1,'bold');
  out+=paragraph(337,444,`Obostavba K1 aj skrinka pri okne majú hĺbku ${mm(f.y1-f.y0)} mm. Obe dosadajú na ostenia. Pevné okno aj svetlík O11 nad ním majú šírku ${mm(o.width)} mm.`,220,3).svg;
  out+=paragraph(337,461,`TV zostava má šírku ${mm(tv.x1-tv.x0)} mm. Stredné pole zostáva na X ${mm(a)}–${mm(b)} mm. Na strane okna sa skrinka rozšírila na ${mm(a-tv.x0)} mm.`,220,3).svg;
  return out+'</g>';
}

const vaultHeight=x=>4850-2100*Math.min(1,Math.abs(x-24540)/(24540-21543));
function drawStove(d,cut,u,v){
  const k=stoveSection(d,cut), {product:p,system,finishMm:f,flue,elbow}=d.living.stove;
  const x=u(k.x),left=u(k.left),right=u(k.right);
  let out=livingStackElevation(d,cut.id,u,v);
  out+=poly([[u(f.x0),v(0)],[u(f.x0),v(vaultHeight(f.x0))],
    [u(f.x1),v(vaultHeight(f.x1))],[u(f.x1),v(0)]],'thin','#efefef');
  const path=`M ${x} ${v(k.top)} V ${v(k.joint-elbow.radius)} Q ${x} ${v(k.joint)} ${u(k.portX)} ${v(k.joint)}`;
  out+=`<circle cx="${u(k.portX)}" cy="${v(k.joint)}" r="1.92" class="thin" fill="#aaa"/>`;
  out+=`<path d="${path}" fill="none" stroke="#333" stroke-width="${k.outlet/50}" stroke-linecap="round"/>`;
  out+=rect(left,v(k.top),right-left,(k.top-k.base)/50,'medium','#d9dcdf');
  out+=line(left,v(k.base),right,v(k.base),'medium');
  out+=line(right,v(710),right+6,v(710),'thin')+text(right+8,v(710)+1,'Kylie Xtra 2.0',2.8,'bold halo');
  out+=line(u(f.x1),v(2300),right+6,v(2300))+text(right+8,v(2300)+1,'K1 za rezom',2.8,'bold halo');
  out+=text(345,94,'K1 · MUROVANÝ KOMÍN PRI PRESKLENÍ · 1.03',3.6,'bold');
  const schedule=table(345,102,205,[['Prvok',.38],['Návrh',.62]],[
    ['Kachle',p.label+' · '+p.article],
    ['Šírka × hĺbka × výška',p.width+' × '+p.depth+' × '+mm(p.height)+' mm'],
    ['Hmotnosť / výkon',p.massKg+' kg / '+String(p.nominalKw).replace('.',',')+' kW'],
    ['Os hrdla kachlí','X '+mm(k.x)+' mm, Y '+mm(cut.at)+' mm'],
    ['Dymovod s kolenom',`Ø${k.outlet} mm · os napojenia ${level(k.joint)}`],
    ['Komín K1',`${system} · teleso ${flue.widthMm} × ${flue.widthMm} mm`],
    ['Os prieduchu a prestupu',`X ${mm(flue.centerMm.x)} mm, Y ${mm(flue.centerMm.y)} mm`],
    ['Prieduch / ústie',`${flue.linerWidthMm} × ${flue.linerWidthMm} mm / ${level(k.end)}`],
    ['Hotový rozmer v interiéri',`${f.x1-f.x0} × ${f.y1-f.y0} mm po ostenie O8`],
    ['Čistenie','Z krytej terasy · pohľad NN2']
  ]);
  out+=schedule.svg+paragraph(345,schedule.bottom+10,'Rez prechádza horným hrdlom kachlí. Komín je za rovinou rezu. Rozšírenie pri okne je iba v interiéri. Priama zvislá rúra zostáva druhou možnosťou mimo tejto sady.',200,3).svg;
  out+=paragraph(345,schedule.bottom+30,'R08 · Pred realizáciou preveriť založenie komína, napojenie dymovodu, prestupy, odstupy, ochranu podlahy a prívod vzduchu pri chode digestora.',200,3).svg;
  return out+stoveDetail(d,k)+gableAlignment(d);
}

function sectionSheet(d,cut,index){
  const start=cut.from,end=cut.to,u=x=>40+(x-start)/50,v=z=>220-z/50;
  let out=text(12,48,`${cut.axis==='x'?'Y':'X'} = ${mm(cut.at)} mm · stopa na D1.1.002-C-RE · ${cut.why}`,3);
  const roof=sectionRoof(d,cut);
  for(const s of roof)out+=line(u(s.a[0]),v(s.a[1]),u(s.b[0]),v(s.b[1]),'heavy');
  const cross=r=>cut.axis==='x'?r.y0<cut.at&&r.y1>cut.at:r.x0<cut.at&&r.x1>cut.at;
  const bounds=r=>cut.axis==='x'?[r.x0,r.x1]:[r.y0,r.y1];
  // Intersect exact model wall rectangles. No fabricated beam or footing geometry.
  for(const {m,a,b} of sectionWallSlices(d,cut)){
    out+=rect(u(a),v(m.z1),(b-a)/50,(m.z1-Math.max(0,m.z0))/50,'medium',/izolácia|WOOL|CAVITY/.test(m.name)?'url(#insulation)':/SILENTBOARD/.test(m.name)?'#ddd':/PLASTER/.test(m.name)?'#f3f3f3':'url(#murivo)');
  }
  for(const m of d.upperMeshes.filter(m=>cross(m.rect))){const [a,b]=bounds(m.rect);if(b-a>1000)continue;out+=rect(u(a),v(m.z1),(b-a)/50,(m.z1-m.z0)/50,'thin',/obklad/.test(m.name)?'url(#timber)':'#eee');}
  for(const p of sectionPorchEnvelope(d,cut))out+=poly(p.points.map(([a,z])=>[u(a),v(z)]),'thin',p.kind.startsWith('LARCH')?'url(#timber)':'#eee');
  const garageGable=sectionGarageGable(d,cut);
  if(garageGable)out+=line(u(garageGable.at),v(garageGable.bottom),u(garageGable.at),v(garageGable.top),'medium')+text(u(garageGable.at)+5,v(garageGable.top)+11,'Obal garážového štítu · skladba R04',2.5,'halo');
  for(const room of d.rooms){
    for(const [a,b] of sectionRoomSpans(d,cut,room)){out+=line(u(a),v(0),u(b),v(0),'heavy');
    if(room.ceiling==='FLAT')out+=line(u(a),v(room.clearHeightMm),u(b),v(room.clearHeightMm),'medium');
    else {
      const points=cut.axis==='x'?[a,...(a<24540&&b>24540?[24540]:[]),b].map(x=>[u(x),v(Math.round(vaultHeight(x)))]) : [[u(a),v(Math.round(vaultHeight(cut.at)))],[u(b),v(Math.round(vaultHeight(cut.at)))]];
      out+=`<polyline points="${points.map(p=>p.join(',')).join(' ')}" class="medium" fill="none"/>`;
    }
    out+=text(u((a+b)/2),v(1450),room.number,3,'bold halo','middle');
    out+=dimH(u(a),u(b),v(0)+18,v(0),mm(b-a));
    if(b-a>1200){const right=room.ceiling!=='FLAT'&&cut.axis==='x';out+=dimV(v(0),v(room.ceiling==='FLAT'?room.clearHeightMm:cut.axis==='y'?4850:room.clearHeightMm),right?u(b)-8:u(a)+8,right?u(b):u(a));}
  }}
  for(const o of openingRows(d).filter(o=>o.facade!=='interiér')){
    if(o.axis===cut.axis)continue;if(cut.at<o.start||cut.at>o.end)continue;
    const f=d.facades.find(f=>f.def.id===o.facade).def;
    if(f.outer<start||f.outer>end)continue;
    const left=f.outer<(start+end)/2,labelX=u(f.outer)+(left?-5:5),anchor=left?'end':'start';
    out+=line(u(f.outer),v(o.sill),u(f.outer),v(o.sill+o.height),'medium')+text(labelX,v(o.sill+o.height/2),o.code,2.8,'bold halo',anchor)+text(labelX,v(o.sill+o.height/2)+5,`${level(o.sill)} / ${level(o.sill+o.height)}`,2.5,'dim halo',anchor);
  }
  if(cut.id==='B-B')out+=drawStove(d,cut,u,v);
  const top=Math.max(...roof.flatMap(s=>[s.a[1],s.b[1]]));
  out+=spot(17,v(0),0)+spot(40+(end-start)/50+3,v(top),top,'strecha v reze');
  if(cut.id==='B-B')out+=spot(u(d.roofParameters.wingRidgeXmm)+3,v(4850),4850,'podhľad')+spot(u(d.footprint.x1)+3,v(d.house.eavesElevationMm),d.house.eavesElevationMm,'hrana strechy');
  for(const [a,b] of terraceIntervals(d,cut.axis,cut.at).map(([a,b])=>[Math.max(a,start),Math.min(b,end)]).filter(([a,b])=>b>a))out+=rect(u(a),v(d.deck.topMm),(b-a)/50,d.deck.thicknessMm/50,'thin','url(#timber)')+dimH(u(a),u(b),v(0)+18,v(0),mm(b-a))+text(u(a)+2,v(d.deck.topMm)-3,`Terasa ${level(d.deck.topMm)}`,2.6,'halo');
  for(const step of d.exteriorSteps.filter(m=>cross(m.rect))){const [a,b]=bounds(step.rect);out+=rect(u(a),v(step.z1),(b-a)/50,(step.z1-step.z0)/50,'thin','#eee');}
  const refs=sectionDimensionPoints(d,cut);
  for(let i=1;i<refs.length;i++){const a=u(refs[i-1]),b=u(refs[i]),label=mm(refs[i]-refs[i-1]),yy=v(0)+35;out+=dimH(a,b,yy,v(0),b-a<9?'':label);if(b-a<9)out+=`<g transform="translate(${(a+b)/2+1} ${yy-2}) rotate(-90)">${text(0,0,label,2.3,'dim halo')}</g>`;}
  for(const a of (cut.axis==='x'?d.gridX:d.gridY).filter(a=>a.at>=start&&a.at<=end))out+=line(u(a.at),v(0)+40,u(a.at),v(0)+53,'axis')+circle(u(a.at),v(0)+58,3.4,a.label);
  if(refs.length>1)out+=dimH(u(refs[0]),u(refs.at(-1)),v(0)+68,v(0)+62,mm(refs.at(-1)-refs[0]));
  if(cut.id==='A-A'){
    // At X = 24 540 only the WC branch above the study intersects the cut.
    const {wc,common}=d.kitchenAir.sanitary;
    const [[x0,y,z0],[x1,,z1]]=wc.axisMm.slice(-2);
    if(cut.at<=x0+wc.bendRadiusMm||cut.at>=x1)throw new Error('Review the WC branch at section A-A');
    const z=z0+(z1-z0)*(cut.at-x0)/(x1-x0),r=wc.diameterMm/100;
    const ceiling=d.rooms.find(room=>room.number==='1.04').clearHeightMm;
    out+=`<g data-air-section="V2" data-y-mm="${y}" data-z-mm="${z}"><circle cx="${u(y)}" cy="${v(z)}" r="${r}" fill="white" class="medium"/>`;
    out+=line(u(y),v(z)-r,u(y)-4,v(z)-6)+text(u(y)-5,v(z)-5,`V2 · Ø ${wc.diameterMm}`,2.6,'bold halo','end')+'</g>';
    out+=text(592,165,'V2 · VETVA Z WC NA POVALE NAD PRACOVŇOU 1.04',3.2,'bold');
    out+=paragraph(592,173,`Rez pretína vetvu Ø ${wc.diameterMm} mm na Y ${mm(y)} mm vo výške ${level(z)}. Spodok potrubia je približne ${mm(Math.round(z-wc.diameterMm/2-ceiling))} mm nad podhľadom. Obe vetvy sa spoja na X ${mm(common.axisMm[0][0])} mm. Trasy a prestupy sú na PO-02, ventily na TZ-01.`,232,2.9).svg;
    out+=stepsDetail(d,592,230);
    const band=d.upperMeshes.find(m=>/pás venca/.test(m.name)&&!/obklad/.test(m.name));
    out+=dimV(v(band.z1),v(band.z0),u(band.rect.y1)+12,u(band.rect.y1),mm(band.z1-band.z0));
    out+=text(592,76,'PÁS NAD PRESKLENÍM · OBAL Z MODELU',3.2,'bold');
    out+=table(592,83,232,[['Rozmer / úroveň',.44],['Hodnota',.56]],[['Dĺžka × hĺbka × výška',`${mm(band.rect.x1-band.rect.x0)} × ${mm(band.rect.y1-band.rect.y0)} × ${mm(band.z1-band.z0)} mm`],['Spodok / vrch',`${level(band.z0)} / ${level(band.z1)}`],['Rozsah v reze',`Y ${mm(band.rect.y0)}–${mm(band.rect.y1)}`]],12).svg;
    out+=paragraph(592,143,'R04: nový nosný materiál, výstuž a kotvenie. Vonkajší plášť pásu je drevený obklad; šrafa nepredpisuje betón.',232,2.7).svg;
  }
  out+=line(u(start),v(0)+75,u(end),v(0)+75,'unknown')+text(u(start),v(0)+85,'POD NOSNOU DOSKOU SA NIČ NEPREBERÁ Z ARCHÍVNEJ STATIKY.',3.2,'bold');
  out+=paragraph(u(start),v(0)+95,'Nové zadanie: horný monolit 350 × 600 mm, vnútorné rebrá a doska 150–200 mm; detail ZA-02. Nivelácia, výstuž a nosná skladba zatiaľ neurčené. R0 = 184,200 m na ulici; všetky výšky M sú k pôvodnej podlahe modelu.',Math.min(520,(end-start)/50),3.1).svg;
  out+=text(12,358,'KOORDINÁCIA NOVÝCH KONŠTRUKCIÍ',3.6,'bold');
  out+=table(12,367,550,[['Prvok',.26],['Záväzný geometrický podklad / chýbajúci návrh',.74]],[[ 'Podlaha M0','Vodovod a kanalizácia nad nosnou doskou. Podlahové vykurovanie mimo garáže, technickej a sprchy; TZ-01. Bez dodatočných vrtov do dosky.'],['Drevený strop a povala','Povala iba na odkladanie, bez betónovej stropnej dosky/nadbetonávky. Skladovacie a bodové zaťaženia musí určiť výpočet. Katedrála 1.03 zostáva otvorená, svetlé výšky 2 750 / 4 850 mm.'],['Nosné línie a základy','Nový monolitický návrh podľa ZA-02, geotechniky a reakcií nosnej sústavy. Výstuž, rebrá a pracovné škáry sa nepreberajú zo starého projektu.']]).svg;
  out+=legend(600,370);
  return sheet(d,`D1.1.RE-${String(index+1).padStart(2,'0')}`,`${cut.id} · ${cut.title}`,out,'Rozmery nadzemnej architektonickej geometrie z modelu. Základy, nosná skladba podlahy a strechy, vence a krov zostávajú otvorené R01-R04; list nie je realizačný rez.');
}
function roofSheet(d){
  const map=planMap(d,30,48),{u,v}=map;let out=map.svg;
  for(const face of d.roof.faces){const pts=face.vertexIndices.map(i=>d.roof.vertices[i]);out+=poly(pts.map(p=>[u(p.xMm),v(p.yMm)]),'medium','#f8f8f8');}
  for(const s of d.roof.seamSegments)out+=line(u(s.start.xMm),v(s.start.yMm),u(s.end.xMm),v(s.end.yMm),'hair');
  for(const l of [...d.roof.ridges,d.roof.valley,d.roof.hip,...d.roof.gutters]){const a=d.roof.vertices[l.startVertexIndex],b=d.roof.vertices[l.endVertexIndex];out+=line(u(a.xMm),v(a.yMm),u(b.xMm),v(b.yMm),l.kind==='RIDGE'?'heavy':'medium');}
  d.roof.vertices.forEach((p,i)=>out+=circle(u(p.xMm),v(p.yMm),3,String(i+1)));
  const {bodyMm,linerMm,flue,system}=d.living.stove;
  const penetration=(r,fill)=>rect(u(r.x0),v(r.y1),(r.x1-r.x0)/50,(r.y1-r.y0)/50,'medium',fill);
  const ky=v(flue.centerMm.y),kx=u(bodyMm.x1);
  out+='<g data-k1-roof>'+penetration(bodyMm,'#ddd')+penetration(linerMm,'white');
  out+=line(kx,ky,kx+8,ky)+text(kx+10,ky+1,'K1',3,'bold halo')+'</g>';
  const k2=d.heating.flue.stack;
  out+=circle(u(k2.centerMm.x),v(k2.centerMm.y),3,'K2');
  const f=d.footprint,p=d.roofParameters;
  out+=dimH(u(f.x0),u(f.x1),v(f.y0)+18,v(f.y0),mm(f.x1-f.x0));
  out+=dimV(v(p.wingEndYmm),v(f.y0),u(f.x1)+17,u(f.x1),mm(p.wingEndYmm-f.y0));
  out+=table(530,52,295,[['Bod',.09],['X [mm]',.25],['Y [mm]',.25],['Z [mm]',.25],['Ref.',.16]],d.roof.vertices.map((p,i)=>[String(i+1),mm(p.xMm),mm(p.yMm),mm(p.elevationMm),'ST'])).svg;
  out+=text(530,173,'GEOMETRIA STRECHY Z MODELOVÝCH VRCHOLOV',3.3,'bold');
  out+=paragraph(530,183,`Hlavný trakt: atan((${p.ridgeElevationMm} − ${p.eavesElevationMm}) / ${(p.mainRidgeYmm-p.frontEaveYmm)}) = ${(Math.atan((p.ridgeElevationMm-p.eavesElevationMm)/(p.mainRidgeYmm-p.frontEaveYmm))*180/Math.PI).toFixed(6)}°. Krídlo: ${(Math.atan((p.ridgeElevationMm-p.eavesElevationMm)/(p.wingRidgeXmm-p.wingInnerEaveXmm))*180/Math.PI).toFixed(6)}°. Pôvodné štítky 30°/34° nie sú presným sklonom tejto geometrie. Obal sa nemení.`,287,3).svg;
  out+=paragraph(530,221,`K1 · ${system} · X ${mm(flue.centerMm.x)}, Y ${mm(flue.centerMm.y)} mm · teleso ${flue.widthMm} × ${flue.widthMm} mm, prieduch ${flue.linerWidthMm} × ${flue.linerWidthMm} mm, ústie ${level(flue.terminationElevationMm)}. Rozšírenie pri okne je iba v interiéri podľa RE-02. Rozmer stavebného otvoru treba overiť v R08.`,287,3).svg;
  out+=paragraph(530,241,`K2 · technická 1.07 · X ${mm(k2.centerMm.x)}, Y ${mm(k2.centerMm.y)}, Ø ${k2.diameterMm} mm, ukončenie ${level(k2.topElevationMm)}. Priamy dymovod Ø ${d.heating.flue.diameterMm} mm vedie cez východnú stenu vo výške ${level(k2.branchElevationMm)} podľa TZ-01.`,287,3).svg;
  out+=paragraph(530,267,'Falcové línie zobrazujú existujúci modelový raster krytiny. Nie sú rozmiestnením krokiev. Úžľabie, nárožie, hrebeň a odkvapné hrany sú z tej istej geometrie ako 3D.',287,3).svg;
  out+=paragraph(530,309,'Nové zadanie: falcovaný plech, nulový architektonický presah. Krytá terasa je zapustená hmota, nie presah. Koncová rovina strechy sa viaže na líce čela terasy; lemovanie a žľab potrebujú finálny detail.',287,3).svg;
  out+=paragraph(530,360,'Povala iba na odkladanie vecí. Drevené pôdne väzníky v pravidelnom trakte, samostatné drevené polia pri uzle L a osobitná katedrála. Bez betónového stropu a nadbetonávky. Prierezy, skladovacie zaťaženie, spoje a kotvenie vyžadujú výpočet.',287,3).svg;
  return sheet(d,'D1.1.ST-01','Pôdorys strechy',out,'Geometrické vrcholy, hrany a presahy z lib/twin-roof.ts. Návrh krovu a strešného plášťa je samostatná otvorená časť R04. Čísla bodov sú doplnkové, existujúce osi zostávajú.');
}
function foundationSheet(d){
  const {svg,u,v}=planMap(d,35,48);let out=svg;
  for(const a of d.gridX)out+=line(u(a.at),v(d.footprint.y0)+20,u(a.at),v(d.footprint.y1),'axis')+circle(u(a.at),v(d.footprint.y0)+24,3,a.label);
  for(const a of d.gridY)out+=line(u(d.footprint.x0)-8,v(a.at),u(d.footprint.x1),v(a.at),'axis')+circle(u(d.footprint.x0)-12,v(a.at),3,a.label);
  out+=livingStackFootprint(d,u,v);
  const r7=d.foundationIllustration.ribs.find(r=>r.id==='R7');
  const [a,b]=r7.points;
  out+=line(u(a[0]),v(a[1]),u(b[0]),v(b[1]),'unknown');
  out+=circle(u(a[0]),v((a[1]+b[1])/2),4,'R7');
  for(const w of d.partitionLoads.walls){
    const r=w.rectMm;
    out+=rect(u(r.x0),v(r.y1),(r.x1-r.x0)/50,(r.y1-r.y0)/50,'heavy');
    out+=text(u(r.x0)-4,v((r.y0+r.y1)/2),w.code,3,'bold halo','end');
  }
  out+=table(540,55,275,[['Línia',.22],['Súradnica [mm]',.33],['Význam',.45]],[...d.gridX.map(a=>[a.label,mm(a.at),'X / pôvodná os']),...d.gridY.map(a=>[a.label,mm(a.at),'Y / pôvodná os'])]).svg;
  out+=text(540,222,'SM30 · VLASTNÁ HMOTNOSŤ ZAŤAŽUJÚCA DOSKU',3.4,'bold');
  out+=table(540,231,275,[['Stena',.15],['L [mm]',.17],['H [mm]',.18],['kg/m',.23],['kg spolu',.27]],d.partitionLoads.walls.map(w=>[w.code,mm(w.lengthMm),mm(w.heightMm),'neurčené','neurčené']),12).svg;
  const load=d.partitionLoads;
  out+=paragraph(540,280,'Jedna vrstva obvodovej tehly 300 mm. Konkrétny výrobok a hmotnosť neurčené; doplniť maltu, omietky, obklady a vybavenie. Starý prepočet dvojplášťovej steny neplatí.',275,3).svg;
  out+=text(540,313,'SM30 · výber tehly a nový prepočet vlastnej tiaže zostávajú otvorené',2.8);
  out+=paragraph(540,329,`R7: kandidátna os X ${mm(a[0])}; Y ${mm(a[1])}–${mm(b[1])}. Dva zaťažené úseky po ${mm(load.walls[0].lengthMm)} mm, voľná chodba 1 099 mm. Os jedného 300 mm muriva leží na R7. Prípadný spojitý pás prechádza iba pod podlahou.`,275,3.1,'bold').svg;
  out+=paragraph(540,374,'SM30 ostáva nenosná pre strechu a strop. Návrh musí overiť prenos jej hmotnosti cez existujúcu dosku, uloženie pásu a podložie. R7 nemá určený prierez ani výstuž a nie je pokynom na zásah do vyliatej dosky.',275,3.1).svg;
  out+=paragraph(540,424,'Horný monolit 350 × 600 mm a doska 150–200 mm sú požiadavky stavebníka, nie výsledok výpočtu. Rozmery a väzby: ZA-02; priestorový pohľad: ZA-03.',275,3).svg;
  out+=paragraph(540,451,'K1 · Pôdorys ukazuje polohu murovaného komína pri okne O8. Statik musí preveriť založenie komína a prenos zaťaženia do existujúcej dosky a podložia.',275,3).svg;
  return sheet(d,'D1.1.ZA-01','Základy · nosné línie a ťažké priečky',out,'NEHOTOVÝ LIST. Hmotnosť SM30 čaká na výber výrobku. Základy, existujúca doska, podložie a konečné zaťaženia vyžadujú nový statický návrh.');
}
function sideAccessDrawing(d,u,v){
  const {gate,leaf,curb,rack,arm,block,front,side,bracket,roof,paving}=d.sideAccess;
  const approach=d.surfaces.sideEntryApproach, stack=d.heating.flue.stack;
  const entry=d.openings.find(o=>o.item.id.endsWith(approach.accessOpeningId));
  const door=entry.item.meshes.find(m=>m.name.includes('krídlo otvárané von')).rect;
  const axis=(gate.physicalStartMm.y+gate.physicalEndMm.y)/2;
  const point=p=>[u(p.x),v(p.y)];
  const segment=(a,b,cls)=>line(...point(a),...point(b),cls);
  const radius=Math.hypot(leaf.endMm.x-leaf.hingeMm.x,leaf.endMm.y-leaf.hingeMm.y)/50;
  const angle=Math.atan2(leaf.endMm.x-leaf.startMm.x,leaf.endMm.y-leaf.startMm.y)*180/Math.PI;
  const post=gate.postSizeMm/50;
  const x=u(entry.facade.outer),y=v(door.y1),r=(door.y1-door.y0)/50;
  const {x0,x1,y0,y1,columns,rows}=paving;
  const wallX=u(d.house.facades.east.faceXmm);
  let out='<defs><pattern id="side-gravel" width="2.1" height="2.5" patternUnits="userSpaceOnUse"><circle cx=".4" cy=".6" r=".22" fill="#777"/><circle cx="1.5" cy="1.7" r=".3" fill="#777"/></pattern></defs>';
  out+=rect(wallX,v(y1),u(x0)-wallX,v(y0)-v(y1),'thin','url(#side-gravel)');
  out+='<g data-woodcourt="paving">'+rect(u(x0),v(y1),u(x1)-u(x0),v(y0)-v(y1),'thin','#f5f5f5');
  for(let i=1;i<columns;i++){
    const px=u(x0+(x1-x0)*i/columns);
    out+=line(px,v(y1),px,v(y0),'hair');
  }
  for(let i=1;i<rows;i++){
    const py=v(y0+(y1-y0)*i/rows);
    out+=line(u(x0),py,u(x1),py,'hair');
  }
  out+='</g>'+poly(approach.polygonMm.map(point),'medium','#f4f4f4');
  out+=segment(curb.transitionStart,curb.gateStart,'heavy')+segment(curb.gateStart,curb.gateEnd,'medium')+segment(curb.gateEnd,curb.transitionEnd,'heavy');
  out+=line(x-8,v(axis),u(curb.gateStart.x),v(axis),'axis');
  out+=text(x-11,v(axis)+1,entry.code,3,'bold','end');
  out+=line(x,v(entry.item.rect.y0),x,v(entry.item.rect.y1),'heavy')+line(x,y,x+r,y,'medium');
  out+=`<path d="M${x} ${y+r} A${r} ${r} 0 0 0 ${x+r} ${y}" class="thin" fill="none"/>`;
  out+=segment(leaf.startMm,leaf.endMm,'axis')+segment(leaf.openStartMm,leaf.openEndMm,'heavy');
  out+=`<path d="M${point(leaf.endMm).join(' ')} A${radius} ${radius} 0 0 ${leaf.swingSign<0?1:0} ${point(leaf.openEndMm).join(' ')}" class="thin" fill="none"/>`;
  for(const p of gate.supportPostCentersMm)out+=`<g transform="translate(${point(p).join(' ')}) rotate(${angle})">${rect(-post/2,-post/2,post,post,'thin','black')}</g>`;
  out+=dimV(v(gate.physicalEndMm.y),v(gate.physicalStartMm.y),u(leaf.startMm.x)+12,u(leaf.startMm.x),mm(gate.clearWidthMm));
  out+=dimV(v(curb.gateEnd.y),v(curb.gateStart.y),u(curb.gateStart.x)-9,u(curb.gateStart.x));
  out+=text(u(leaf.startMm.x)+19,v(axis)-2,`OS Y ${mm(axis)}`,2.6,'bold halo');
  out+=text(u(leaf.startMm.x)+19,v(axis)+5,'BOČNÝ VSTUP',2.6,'bold');
  out+=rect(u(bracket.x0),v(bracket.y1),(bracket.x1-bracket.x0)/50,(bracket.y1-bracket.y0)/50,'medium','#eee');
  out+=`<circle cx="${u(stack.centerMm.x)}" cy="${v(stack.centerMm.y)}" r="${stack.diameterMm/100}" class="medium" fill="white"/>`;
  out+=text(x-4,v(stack.centerMm.y)+1,`K2 · Y ${mm(stack.centerMm.y)}`,3,'bold','end');
  for(const unit of d.heating.equipment.outdoorUnits){
    const y=unit.centerYmm, right=unit.footprintMm.x1;
    out+=rect(u(right-396),v(y+435),364/50,870/50,'medium','#fff');
    out+=line(u(right-90),v(y-375),u(right-90),v(y+375),'thin');
    for(const side of [-1,1]){
      const ground=unit.mount==='ground', location=y+side*(ground?260:321);
      out+=line(u(ground?right-412:unit.wallXmm),v(location),u(right-396),v(location),'medium');
    }
    out+=text(u(right-235),v(y)+.9,unit.mount==='ground'?'K4':'K3',2.45,'bold','middle');
  }
  const [west,corner,end,,inner]=roof;
  const fallArrow=(direction,x,y,depth)=>{
    const tip=depth*.34/50;
    return `<path data-roof-fall="${direction}" transform="translate(${u(x)} ${v(y)}) rotate(${direction==='east'?-90:0})" d="M0 ${-tip} V${tip} m-1.6 -2.1 L0 ${tip} l1.6 -2.1" fill="none" stroke-linejoin="round" class="medium"/>`;
  };
  out+=segment(...front.pointsMm,'heavy')+segment(...side.pointsMm,'heavy');
  out+='<g data-woodcourt="roof">'+poly(roof.map(point),'medium','url(#timber)')+
    segment(inner,corner,'medium')+
    fallArrow('east',rack.centerMm.x,end.y-rack.widthMm/rack.bays,rack.depthMm)+
    fallArrow('south',arm.centerMm.x,arm.centerMm.y,arm.depthMm)+'</g>';
  out+=dimV(v(end.y),v(corner.y),u(end.x)+8,u(end.x),mm(rack.widthMm));
  out+=dimH(wallX,u(west.x),v(west.y)+11,v(west.y)+5);
  out+=dimH(u(west.x),u(inner.x),v(west.y)+11,v(west.y),mm(arm.widthMm));
  out+=dimH(u(inner.x),u(corner.x),v(west.y)+11,v(west.y),mm(rack.depthMm));
  out+=`<g transform="translate(${point(rack.centerMm).join(' ')}) rotate(-90)">`+
    text(0,1,'DREVNÍK',3,'bold halo','middle')+'</g>';
  const reach=block.axeLengthMm*Math.cos(block.axeLiftDeg*Math.PI/180)/50;
  out+=`<g transform="translate(${point(block.centerMm).join(' ')}) rotate(${-block.axeYawDeg})">
    <circle r="${block.diameterMm/100}" class="medium" fill="url(#timber)"/>
    <circle r="${block.diameterMm/120}" class="thin" fill="none"/>
    <path d="M-1.6 -.8 H1 V.8 H-1.6 Z" fill="black"/>${line(0,0,reach,0,'heavy')}</g>`;
  return `<g data-side-access="${approach.accessOpeningId}">${out}</g>`;
}
function siteSheets(d){
  const points=d.siteBoundary,minX=Math.min(...points.map(p=>p.x)),maxY=Math.max(...points.map(p=>p.y));
  return [0,1].map(index=>{
    const topY=index===0?21000:maxY+400;
    const u=x=>28+(x-minX)/50,v=y=>48+(topY-y)/50;
    let drawing='';
    drawing+=poly(d.house.footprintMm.map(p=>[u(p.x),v(p.y)]),'heavy','#fafafa');
    if(index===0){const r=d.entryProposal.landingRectMm;
      drawing+=sideAccessDrawing(d,u,v);
      drawing+=rect(u(r.x0),v(r.y1),(r.x1-r.x0)/50,(r.y1-r.y0)/50,'unknown','white');
      drawing+=line(u(r.x0),v(r.y0),u(r.x1),v(r.y0),'heavy')+text(u((r.x0+r.x1)/2),v((r.y0+r.y1)/2),'VS1',2.8,'bold halo','middle');
      drawing+=dimH(u(r.x0),u(r.x1),v(r.y0)+10,v(r.y0),mm(r.x1-r.x0));
      drawing+=dimV(v(r.y1),v(r.y0),u(r.x1)+9,u(r.x1),mm(r.y1-r.y0));
    }
    for(const t of d.terraces)for(const r of t.rects)drawing+=rect(u(r.x0),v(r.y1),(r.x1-r.x0)/50,(r.y1-r.y0)/50,'thin','url(#timber)');
    for(const s of d.exteriorSteps)drawing+=rect(u(s.rect.x0),v(s.rect.y1),(s.rect.x1-s.rect.x0)/50,(s.rect.y1-s.rect.y0)/50,'thin','#eee');
    if(index===1){const steps=[...d.exteriorSteps].sort((a,b)=>a.rect.y0-b.rect.y0),first=steps[0].rect,last=steps.at(-1).rect;
      drawing+=dimH(u(first.x0),u(first.x1),v(last.y1)-7,v(last.y1),mm(first.x1-first.x0));
      for(const {rect:r} of steps)drawing+=dimV(v(r.y1),v(r.y0),u(r.x0)-9,u(r.x0),mm(r.y1-r.y0));
      drawing+=dimV(v(last.y1),v(first.y0),u(first.x0)-21,u(first.x0)-15,mm(last.y1-first.y0));
      drawing+=line(u((first.x0+first.x1)/2),v(first.y0)+3,u((first.x0+first.x1)/2),v(last.y1)-3,'axis');
    }
    const h=d.house.footprintMm;
    h.slice(0,-1).forEach((p,i)=>drawing+=circle(u(p.x),v(p.y),3,`H${i+1}`));
    if(index===0)drawing+=dimV(v(0),v(h[0].y),u(16000),u(h[0].x),'3 000');
    const edges=points.slice(0,-1).map((p,i)=>[p,points[i+1]]).filter(([a,b])=>Math.abs(b.y-a.y)>10000).sort((a,b)=>b[0].x+b[1].x-a[0].x-a[1].x);
    const [a,b]=edges[0],dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
    const nearest=h.slice(0,-1).map(p=>{const t=((p.x-a.x)*dx+(p.y-a.y)*dy)/len,q={x:a.x+t*dx,y:a.y+t*dy};return {p,q,d:Math.hypot(q.x-p.x,q.y-p.y)};}).sort((a,b)=>a.d-b.d)[0];
    if(index===1)drawing+=line(u(nearest.p.x),v(nearest.p.y),u(nearest.q.x),v(nearest.q.y),'dim')+text((u(nearest.p.x)+u(nearest.q.x))/2,v(nearest.p.y)-5,mm(nearest.d),3,'dim halo','middle');
    drawing+=poly(points.map(p=>[u(p.x),v(p.y)]),'boundary');
    const clipHeight=index===0?428:Math.min(210,(topY-17500)/50);
    const clipRight=index===0?u(d.sideAccess.curb.transitionStart.x)+4:697;
    let out=`<defs><clipPath id="site-${index}"><rect x="12" y="48" width="${clipRight-12}" height="${clipHeight}"/></clipPath></defs><g clip-path="url(#site-${index})">${drawing}</g>`;
    out+=text(12,45,index===0?'ULIČNÁ ČASŤ · nadväzuje SI-02 · prekrytie Y 17 500–21 000 mm':'ZÁHRADNÁ ČASŤ · nadväzuje SI-01 · prekrytie Y 17 500–21 000 mm',2.7,'bold');
    out+=paragraph(706,58,'PARCELA 6012/26. Uličný aj pravý KOLMÝ odstup 3 000 mm. Jediný súradnicový rámec C/B/B.',119,3.2,'bold').svg;
    out+=paragraph(706,116,'Katastrálna hranica a požadované osadenie nie sú geodetické vytýčenie. Pred stavbou overiť hranice a výškopis.',119,3).svg;
    if(index===0){const r=d.entryProposal.landingRectMm;
      out+=text(706,192,'VS1 · NÁVRH VSTUPU',3.2,'bold');
      out+=paragraph(706,202,`Pri D2: podesta ${mm(r.x1-r.x0)} × ${mm(r.y1-r.y0)} mm v existujúcom prístupe. Čelo Y ${mm(r.y0)}; dvere sa otvárajú dovnútra.`,119,3).svg;
      out+=paragraph(745,253,'Jeden stupeň h = 150 mm je návrhový cieľ. Výšky podesty a prístupu, spád a prah sú otvorené; výšková väzba ZA-02. Nejde o zameraný ani realizačný stav.',80,3,'bold').svg;
      out+=paragraph(706,323,'Schod je pred podestou. Jeho výška sa meria od miestneho prístupu; neznamená podlahu 150 mm nad ulicou R0.',119,3).svg;
      const {leaf,rack,arm,block}=d.sideAccess;
      out+=text(706,363,'D3 · VSTUP DO TECHNICKEJ MIESTNOSTI',3.2,'bold');
      out+=paragraph(706,374,`Chodník 1 600 mm lícuje s drevníkom. Dvere aj bránka (${leaf.openingDeg}°) sa otvárajú do dvora k obývačke. K3 na konzolách je 406 mm od dverí, K4 na pätkách pri pracovni. Napojenie na cestu preveriť.`,119,3).svg;
      out+=paragraph(706,402,`Drevník do L vedie od bránky po štrkový pás pri dome. Bočné rameno má ${mm(rack.widthMm)} × ${mm(rack.depthMm)} mm, čelné bez rohu ${mm(arm.widthMm)} × ${mm(arm.depthMm)} mm. Obe plochy pultovej strechy klesajú od otvorenej strany k plotu o ${mm(rack.roofDropMm)} mm. V rohu sa spájajú šikmo. Pod drevníkom aj klátom Ø ${mm(block.diameterMm)} mm je betónová dlažba s úzkymi škárami. Odvodnenie a požiarny odstup od komína K2 preverí projektant.`,119,3).svg;
    }
    if(index===1){
      out+=table(12,260,450,[['Bod',.14],['X [mm]',.28],['Y [mm]',.28],['Prvok',.30]],h.slice(0,-1).map((p,i)=>[`H${i+1}`,mm(p.x),mm(p.y),'vonkajšie líce'])).svg;
      out+=paragraph(490,268,`Počiatok lokálneho rámca S-JTSK [mm]: X ${mm(d.originSjtsk.x)}, Y ${mm(d.originSjtsk.y)}. Posun oproti C3: ${mm(d.placement.translationMm.x)} mm v X.`,325,3).svg;
      out+=paragraph(490,305,'R0 = 184,200 m: najvyšší bod ulice pri pracovni podľa stavebníka. Spodná uličná rímsa má podmienený limit 188,700 m. Presné XY bodu, Bpv a rozdiel ΔFFL podlahy k R0 treba potvrdiť; bod sa preto neumiestňuje odhadom.',325,3).svg;
      out+=paragraph(490,362,'Štúdia Z7/Z22: pre samostatný dom uličná čiara 3 m. Overiť 7 m medzi obytnými domami, plochy zelene, spevnenie a dve parkovacie miesta. Podrobné zdroje a otvorené kontroly: UP-01.',325,3).svg;
      out+=paragraph(12,370,'Voda a odpad sa vedú nad nosnou doskou. Vývody a ich úrovne cez obvodovú konštrukciu musia byť určené v novom návrhu; žiadne dodatočné vŕtanie dosky.',440,3.2).svg;
      const first=d.exteriorSteps[0].rect;
      out+=paragraph(12,411,`Vytyčenie stupňov: spoločná os X ${mm((first.x0+first.x1)/2)} mm; prvé čelo Y ${mm(first.y0)} mm = os 6. Krajné líca X ${mm(first.x0)} / ${mm(first.x1)} mm. Odstupy od vonkajších líc krídla: ${mm(first.x0-d.footprint.wingX)} mm / ${mm(d.footprint.x1-first.x1)} mm.`,440,3).svg;
    }
    return sheet(d,`C.SI-0${index+1}`,'Situácia osadenia · '+(index===0?'ulica':'záhrada'),out,'Rozdelenie na dva nadväzujúce listy zachováva 1:50. Hranice a výškové osadenie treba geodeticky overiť. R05 zostáva otvorený.');
  });
}
function planningSheet(d){
  let out=text(12,50,'PARCELA 6012/26 · PRIRADENIE DO Z.7 / SV / ZÓNA C',4,'bold');
  out+=paragraph(12,63,'Priradenie je interpretácia oficiálnej mapy podľa zhodného katastrálneho obrysu. ÚP po zmene č. 3 je účinný od 22.05.2026. Výšková kontrola používa aktuálne pravidlá, nie staré projektové kóty.',806,3.2).svg;
  out+=table(12,90,817,[['Požiadavka',.30],['Údaj / zdroj',.42],['Stav C/B/B',.28]],[
    ['Rímsa najviac 4,5 m','ÚP I.F.3, tlačená str.34: od najvyššej vozovky po spodnú uličnú rímsu. Pri oznámenom R0 = 184,200 m vychádza limit 188,700 m.','M+3,125 je hrana strešnej roviny, nie overený spodok rímsy. ΔFFL a finálny detail chýbajú.'],
    ['Sedlová strecha 25–40°','ÚP I.F.3, str.35, zóna C. Modelový obal je záväzný; sklon sa počíta z vrcholov.','30,706180° / 34,826887°: v rozsahu.'],
    ['Uličná čiara 3 m','Štúdia Z7/Z22, PDF str.2, samostatné domy. Doplnok 2026 o 5 m sa týka radových domov.','Uličný odstup 3 000 mm; hlavný trakt a hrebeň rovnobežne s ulicou.'],
    ['Odstupy','Štúdia Z7/Z22: k hranici min.2 m, pri obytných miestnostiach medzi domami min.7 m.','Pravá hranica 3 000 mm. Skutočný odstup susedného domu treba preveriť.'],
    ['Podlaha, terén a vstup','Štúdia: podlaha max.0,5 m nad upraveným terénom s väzbou na obrubník; pred domom max.3 stupne. Rímsa max.4,5 m nad podlahou.','Stavebník chce aspoň jeden stupeň; návrhový cieľ 1 × 150 mm pred podestou. Nivelácia pásu, terénu a prahový detail chýbajú.'],
    ['Zastavanosť, zeleň, parkovanie','ÚP KZP0,7 vrátane spevnených plôch. Štúdia: budovy max.50 %, zeleň min.30 %, dve parkovacie miesta.','Vyžaduje výkaz zjednotených plôch a overenie státí podľa konečnej situácie.'],
  ],20).svg;
  out+=text(12,349,'OFICIÁLNE PODKLADY · OVERENÉ 14.09.2026',3.6,'bold');
  const links=[['ÚP po zmene č.3 · I.F.3 str.34–35','https://www.mikulov.cz/data/content_files/831/brezi-up-oop-uz.pdf'],['Hlavný výkres I.b','https://www.mikulov.cz/data/content_files/832/1b-hlv-1.pdf'],['Urbanistická kompozícia I.f · výška4,5m','https://www.mikulov.cz/data/content_files/832/1f-urbanisticka-kompozice.pdf'],['Štúdia Z7/Z22 + doplnok2026 · PDF2–4','https://www.mikulov.cz/data/content_files/731/textova-cast-souhlas-obce-stavebni-cara-5m.pdf']];
  links.forEach(([label,url],i)=>out+=`<a href="${url}">${text(12,362+i*17,label,3,'bold')}${text(12,368+i*17,url,2.7)}</a>`);
  out+=table(468,349,356,[['Vzťah k R0 = 184,200 m',.50],['Výška [m]',.50]],[
    ['Hotová podlaha M0','184,200 + ΔFFL'],['Hrana strešných rovín','187,325 + ΔFFL'],['Hrebeň strešných rovín','189,760 + ΔFFL'],['Limit spodnej uličnej rímsy','188,700 (podmienené R0)'],
  ],12).svg;
  out+=paragraph(468,417,'ΔFFL = rozdiel podlahy k ulici v metroch, zatiaľ neurčený. Bpv a XY bodu treba potvrdiť. Vizualizačný biely portál siaha nad strešnú rovinu; finálny obal a spodok rímsy určí detail.',356,2.8).svg;
  return sheet(d,'C.UP-01','Kontrola územného plánu',out,'Nejde o potvrdenie stavebného úradu. Všetky nesplnené alebo neoverené položky zostávajú otvorené do získania konkrétnych podkladov.','tabuľka');
}
function openingSheets(d){
  const rows=openingRows(d),exterior=rows.filter(o=>o.facade!=='interiér'),interior=rows.filter(o=>o.facade==='interiér');
  return [exterior,interior].map((items,i)=>{
    let out=text(12,49,'O1–O4, O6–O10 / D1–D16 · PÔVODNÉ KÓDY · ROZMERY V MM · 1 KS KAŽDÉHO KÓDU',3.5,'bold');
    const cols=[['Kód / zdrojové ID',.24],['Rovina / súradnica',.17],['Od → do',.15],['Š × V / parapet',.16],['Krídlo / priechod',.13],['Druh / miestnosť',.15]];
    const kinds={window:'okno',fixed:'pevné zasklenie',gate:'sekčná brána',door:'dvere',sliding:'posuvné',pocket:'do puzdra',interior:'otočné'};
    const motion=o=>!o.door?'':o.door.motion==='POCKET_SLIDING'?`; posun ${o.door.pocketDirection===1?'+':'−'}${o.axis.toUpperCase()} ${mm(o.door.pocketTravelMm??o.door.leafWidthMm)} mm`:`; pánt ${o.door.hinge===1?'vyššia':'nižšia'} súradnica; smer ${o.door.swing===1?'+':'−'}${o.axis==='x'?'Y':'X'}`;
    const rr=items.map(o=>[`${o.code} / ${o.id}`,`${o.facade} · ${o.axis==='x'?'Y':'X'} ${mm(o.plane)}`,`${o.axis.toUpperCase()} ${mm(o.start)} → ${mm(o.end)}`,`${mm(o.width)} × ${mm(o.height)} / ${mm(o.sill)}`,`${o.leaf??'neurčené'} / ${o.clearWidth??'neurčené'}`,`${kinds[o.kind]??o.kind} / ${o.room}${motion(o)}`]);
    if(i===0){const g=d.triangle.vertices;rr.push(['O11 / svetlík nad O8',`NN2 · Y ${mm(d.house.porches.wingEnd.glazingFaceYmm)}`,`X ${mm(g[0][0])} → ${mm(g[1][0])}`,`${mm(g[1][0]-g[0][0])} × ${mm(g[2][1]-g[0][1])} / ${mm(g[0][1])}`,'pevné / neprechodné','trojuholník / 1.03']);}
    const t=table(12,59,817,cols,rr,14);out+=t.svg;
    if(i===0)out+=text(12,t.bottom+28,'Pracovňa 1.04 má jedno pevné uličné okno O4. Kód O5 zostáva voľný po zrušení bočného okna. Overiť denné osvetlenie a prívod čerstvého vzduchu.',3.1,'bold');
    out+=paragraph(12,t.bottom+13,'Uvedené rozmery patria otvorom v modeli. Výrobný rozmer rámu, montážna škára, profily, prah, zasklenie, kovanie a požadované vlastnosti zatiaľ nie sú špecifikované. Údaje označené „neurčené“ nemožno odvodiť od oka.',800,3.2,'bold').svg;
    if(i===0){
      const vertices=d.triangle.vertices.map(([x,z])=>`(${mm(x)} / ${mm(z)})`).join(', ');
      out+=paragraph(12,t.bottom+40,`O11 je trojuholníkový svetlík nad pevným oknom O8. Vrcholy X / Z v mm sú ${vertices}. Rozmery vychádzajú z modelu. Výrobnú šablónu a osadenie treba dopracovať.`,800,3).svg;
    }
    else out+=paragraph(12,t.bottom+40,'Orientácia krídel sa preberá z existujúceho pôdorysu; osi, otvory aj kódy sú zachované. Dodávateľ má potvrdiť zárubne, svetlú priechodnosť, výšku prahu a montážne tolerancie, najmä pri H200 a akustických priečkach.',800,3).svg;
    return sheet(d,`D1.1.OT-0${i+1}`,i===0?'Výpis okien a vonkajších dverí':'Výpis vnútorných dverí',out,'R09: modelový výpis je koordinovaný s pôdorysom, výrobná špecifikácia nie je uzavretá. O11 pridáva chýbajúci horný svetlík.','tabuľka');
  });
}
function assemblySheet(d){
  let out=text(12,49,'AKTÍVNE SKLADBY STIEN · STARÉ PODLAHY A STRECHA SA NEPREBERAJÚ',3.5,'bold');
  out+=table(12,60,817,[['Kód',.10],['Aktuálna geometria / skladba',.56],['Stav pre realizáciu',.34]],[
    ['SO30 + TI20','Nosné murivo 300 + vonkajšie kontaktné zateplenie 200 = 500 mm nominálne. Pôdorysné líca miestností zostávajú; lokálne odstupy líc modelu 499–504 mm sa neprepisujú.','Určiť výrobok, omietky a finálne líca, statiku a systémové napojenia.'],
    ['SO50','Voľné piliere / steny krytých terás: plné murivo 500 mm bez ETICS.','Overiť únosnosť, stabilitu, založenie, povrchy.'],
    ...d.materials.filter(m=>['bearing','partition','board'].includes(m.cls)).map(m=>[m.codes,m.text.replace(', napr. Rigips W112','')+(m.codes.includes('SP14')?' Garáž / spálňa a šatník: SP14, 140 mm; vonkajší úsek pri lodžii zostáva SP30.':''),'Kódy a nominálne hrúbky z hotového pôdorysu. Nový výrobok, úplné vrstvy, kotvenie a nosnú funkciu uzavrieť v R01/R04/R07.']),
    ...d.acousticAssemblies.map(a=>[a.code,a.layers.map(l=>`${l.name} ${mm(l.thicknessMm)} mm`).join(' + ')+` = ${a.totalMm} mm. ${a.finishNote}`,a.structuralNote]),
    ['PODLAHY','M0 = pôvodná podlaha, ΔFFL k ulici R0 neznáme. Voda a odpad nad doskou; kúrenie mimo garáže, technickej a sprchy; TZ-01.','Určiť hrúbky, spády, izolácie, vykurovací poter a povrchy. Bez vrtov do dosky.'],
    ['STRECHA / POVALA','Falcovaný plech, bez architektonických presahov. Roviny M+3,125 / M+5,560; povala iba na odkladanie mimo katedrály 1.03.','Drevený nosný strop a záklop; bez betónovej stropnej dosky/nadbetonávky. Určiť skladovacie a bodové zaťaženia, prierezy, spoje, vrstvy a parotesnosť.'],
    ['ZÁKLADY / DOSKA','Monolitický horný pás 350 × 600 mm; vnútorné rebrá; požadovaná doska 150–200 mm. Podľa zadania, nie zamerania. ZA-02.','Overiť zeminu, už realizovaný pás, C16/20 a jeho expozíciu; navrhnúť rozmery, výstuž a škáry.'],
  ],15).svg;
  out+=paragraph(12,433,'H200: požiadavka Rw ≥ 51 dB. Predbežný výpočet z podkladov nie je meranie ani potvrdenie konkrétnej realizácie. SM30: 300 mm obvodová tehla, dôvod odhlučnenia zostáva; Rw nedoložené. Akustika aj kotvenie sa musia posúdiť pre nové nosné riešenie.',805,3.2).svg;
  return sheet(d,'D1.1.SK-01','Skladby konštrukcií · register',out,'Zachované sú rozhodnuté materiály a líca. Chýbajúce nové konštrukcie sú explicitne otvorené; staré rozporné skladby a statika sa nepoužívajú.','tabuľka');
}
export function acousticJunction(d){
  const wall=d.walls.find(w=>w.id==='IW-STUDY-NORTH').rectMm;
  const pier=d.walls.find(w=>w.id==='IW-SPINE-EAST-1').rectMm;
  const nib=d.walls.find(w=>w.id==='C-OFFICE-NORTH-JAMB').rectMm;
  const stub=d.walls.find(w=>w.id==='C-ENTRY-HALL-JAMB').rectMm;
  const assembly=d.acousticAssemblies.find(a=>a.code==='H200');
  const u=x=>25+(x-stub.x0)/5,v=y=>358+(pier.y1-y)/5,endX=wall.x0+400;
  const draw=(r,fill,cls='thin')=>rect(u(r.x0),v(r.y1),(r.x1-r.x0)/5,(r.y1-r.y0)/5,cls,fill);
  let out=text(12,337,`D1 · ${d.h200Junction.code} · PRI ZÁRUBNIACH · 1 : 5`,3.5,'bold');
  for(const r of [pier,nib,stub])out+=draw(r,'url(#murivo)');
  let at=wall.y0;
  for(const l of assembly.layers){const r={x0:l.material==='gypsum-board'?d.h200Joints.J1.x1:wall.x0,x1:endX,y0:at,y1:at+l.thicknessMm};out+=draw(r,l.material==='masonry'?'url(#murivo)':l.material==='mineral-wool'?'url(#insulation)':'#eee');at+=l.thicknessMm;}
  for(const r of Object.values(d.h200Joints))out+=draw(r,'white','dim');
  out+=text(u(wall.x0)+22,v(pier.y1)-4,'KÚPEĽŇA 1.05 · D9',2.7,'bold');
  out+=text(u(wall.x0)+22,v(pier.y0)+8,'PRACOVŇA 1.04 · D8',2.7,'bold');
  out+=text(12,v(stub.y1)-5,'CHODBA',2.5);
  out+=dimV(v(wall.y1),v(pier.y1),u(endX)+10,u(endX),mm(pier.y1-wall.y1));
  out+=dimV(v(wall.y0),v(wall.y1),u(endX)+10,u(endX),mm(wall.y1-wall.y0));
  out+=dimV(v(pier.y0),v(wall.y0),u(endX)+10,u(endX),mm(wall.y0-pier.y0));
  const j1=d.h200Joints.J1,j2=d.h200Joints.J2;
  out+=dimH(u(j1.x0),u(j1.x1),v(j1.y1)-10,v(j1.y1),`J1 · ${mm(j1.x1-j1.x0)}`);
  out+=dimV(v(j2.y0),v(j2.y1),u(j2.x1)+15,u(j2.x1),`J2 · ${mm(j2.y1-j2.y0)}`);
  out+=text(u(nib.x0)+2,v(nib.y0)-4,`${mm(j2.y0-nib.y0)} + ${mm(j2.y1-j2.y0)}`,2.5,'halo');
  out+=table(205,346,620,[['Spoj / súradnice [mm]',.37],['Predpis existujúceho detailu',.63]],[
    ['J1 · X '+mm(j1.x0)+'–'+mm(j1.x1)+' / Y '+mm(j1.y0)+'–'+mm(j1.y1),'Čelo jedinej dosky: 5 mm, Trenn-Fix + Uniflott podľa princípu W623-B2.'],
    ['J2 · X '+mm(j2.x0)+'–'+mm(j2.x1)+' / Y '+mm(j2.y0)+'–'+mm(j2.y1),'5 mm mäkké oddelenie pri líci vonkajšej dosky. Pružný akustický tmel na vhodnej podkladovej vrstve; bez sadry alebo malty.'],
  ],13).svg;
  out+=paragraph(205,399,d.h200Junction.modelNote,616,2.7).svg;
  out+=paragraph(205,429,'Obvodový UD, podtesnenie a mechanické kotvy nie sú v tejto schéme určené. R07: dopracovať kotvy, závesy, stabilitu muriva, spoje pri podlahe a strope a hydroizoláciu sprchy. J2 je projektový detail, nie skúšaný katalógový spoj.',616,2.7,'bold').svg;
  return out;
}
function acousticSheet(d){
  let out=text(12,49,'AK-01 / AK-02 / AK-03 · GEOMETRIA VRSTIEV A NAPOJENÍ',3.5,'bold');
  let y=68;
  for(const a of d.acousticAssemblies){out+=text(12,y,a.code+' · '+a.name,4.2,'bold');let x=25;
    for(const l of a.layers){const w=l.thicknessMm/5;out+=rect(x,y+8,w,55,'medium',l.material==='mineral-wool'?'url(#insulation)':l.material==='masonry'?'url(#murivo)':'#eee');if(l.material!=='gypsum-board')out+=dimH(x,x+w,y+75,y+64,mm(l.thicknessMm));x+=w;}
    const gypsumTotal=a.layers.filter(l=>l.material==='gypsum-board').reduce((sum,l)=>sum+l.thicknessMm,0);
    if(gypsumTotal)out+=dimH(25,25+gypsumTotal/5,y+75,y+64,mm(gypsumTotal));
    out+=dimH(25,x,y+87,y+64,mm(a.totalMm));
    out+=table(150,y+4,675,[['Vrstva',.78],['Hrúbka [mm]',.22]],a.layers.map(l=>[l.name,mm(l.thicknessMm)]),9).svg;
    if(a.code==='SM30')out+=paragraph(150,y+32,'AK-01 / AK-02: dôvod odhlučnenia zostáva. Jedna 300 mm obvodová tehla, bez vaty a predsteny; bežné povrchy navyše. Výrobok, hmotnosť a nepriezvučnosť treba doplniť.',650,3.2).svg;
    y+=130;
  }
  out+=acousticJunction(d);
  return sheet(d,'D1.1.DT-01','Akustické steny H200 / SM30',out,'Vrstvy z lib/acoustic-walls.ts. J1/J2 z lib/h200-junction.json. Detail vrstiev 1:5; realizačné kotvenie a nosné napojenia vyžadujú nový návrh.','1 : 5');
}
function indexSheet(d,register){
  let out=text(12,50,'VÝKRESOVÁ SADA · REGISTER VYDANIA',4.4,'bold');
  out+=paragraph(12,62,'Táto sada zachováva hotový pôdorys C/B/B a oddeľuje presnú modelovú geometriu od konštrukcií, ktoré treba nanovo navrhnúť. Požadovaná realizačná úplnosť zatiaľ nie je dosiahnutá.',800,3.5,'bold').svg;
  out+=table(12,84,380,[['List',.34],['Obsah',.66]],register.map(s=>[s.id,s.title]),10).svg;
  let y=91;
  for(const g of GAPS){out+=text(420,y,`${g.id} · ${g.title}`,3.3,'bold');const p=paragraph(420,y+6,g.need,403,2.8);out+=p.svg;y+=p.height+15;}
  out+=text(12,467,'PODMIENKA VYDANIA: uzavreté R01-R09 + koordinácia všetkých profesií + kontrola všetkých listov.',3.2,'bold');
  return sheet(d,'D1.1.000-C','Register výkresov a otvorených bodov',out,'Hlavný návrh C/B/B. Detail technickej miestnosti 1.07 je na TZ-01. Podľa zadania zo 14.09.2026 treba statiku vypracovať nanovo.','register');
}
export function renderDrawingSet(d,originalSvg,color){
  const draw={text,line,rect,poly,paragraph,dimH,dimV,table,sheet,planMap,livingStackFootprint,mm};
  const pages=[tracePlan(d,originalSvg),...d.facades.map((f,i)=>facadeSheet(d,f,i)),...drawingCuts(d).map((c,i)=>sectionSheet(d,c,i)),foundationSheet(d),clientFoundationSheet(d,draw),foundationAxonSheet(d,draw,color),roofSheet(d),...siteSheets(d),planningSheet(d),...openingSheets(d),assemblySheet(d),acousticSheet(d),clientServicesSheet(d,draw)];
  pages.unshift(indexSheet(d,pages));
  const register=pages.map(p=>({id:p.id,title:p.title,status:p.status,scale:p.scale}));
  const css=`@page{size:841mm 594mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#bbb;font-family:Arial,Helvetica,sans-serif}.page{width:841mm;height:594mm;overflow:hidden;break-after:page;page-break-after:always;background:white;margin:0}.page:last-child{break-after:auto;page-break-after:auto}.page>svg{display:block;width:841mm;height:594mm}svg text{font-family:Arial,Helvetica,sans-serif;fill:black}.bold{font-weight:700}.muted{fill:#555}.thin{stroke:black;stroke-width:.18}.medium{stroke:black;stroke-width:.35}.heavy{stroke:black;stroke-width:.65}.hair{stroke:#888;stroke-width:.10}.rule{stroke:#aaa;stroke-width:.13}.dim{stroke:${color?'#e30613':'black'};stroke-width:.18}.dim.halo{stroke:white;stroke-width:1.2;paint-order:stroke}.dim text,text.dim{fill:${color?'#e30613':'black'};stroke:none}.extension{stroke:${color?'#e30613':'black'};stroke-width:.1}.axis{stroke:#555;stroke-width:.13;stroke-dasharray:5 1 1 1}.datum{stroke:#555;stroke-width:.2;stroke-dasharray:6 1 1 1}.unknown{stroke:black;stroke-width:.5;stroke-dasharray:4 2}.boundary{stroke:${color?'#c2129b':'black'};stroke-width:.4;stroke-dasharray:5 1 1 1}.cutline{stroke:black;stroke-width:.5;stroke-dasharray:8 1.5 1 1.5}.halo{paint-order:stroke;stroke:white;stroke-width:1.4;stroke-linejoin:round}svg{print-color-adjust:exact;-webkit-print-color-adjust:exact}@media screen{.page{margin:12px auto;box-shadow:0 2px 10px #666}}`;
  const html=`<!doctype html><html lang="sk"><head><meta charset="utf-8"><title>DOM C/B/B · výkresová sada A1</title><style>${css}</style></head><body>${pages.map(p=>`<section class="page" data-sheet="${p.id}">${p.svg}</section>`).join('')}</body></html>`;
  return {html,register};
}
