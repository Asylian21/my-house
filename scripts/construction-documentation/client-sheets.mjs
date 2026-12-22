/** Additional measured brief sheets; deliberately no fabricated structural sizes. */
export function clientFoundationSheet(d,draw){
  const {text,line,rect,poly,paragraph,dimH,dimV,table,sheet}=draw;
  const f=d.clientBrief.foundations;
  let out=text(12,50,'MONOLIT DO ODNÍMATEĽNÉHO DEBNENIA · ZADANIE STAVEBNÍKA',4,'bold');
  out+=paragraph(12,62,'Horný pás 350 × 600 mm je zadaný rozmer. Podľa doplnenia stavebníka je doska vyliata aj s lodžiou a krytou terasou. Líca, výšky a výstuž treba zamerať; nepoužíva sa stratené debnenie.',805,3.3).svg;
  const x=90,y=114,w=f.requestedUpperStrip.widthMm/10,h=f.requestedUpperStrip.heightMm/10;
  out+=text(22,91,'Z1 · HORNÝ OBVODOVÝ MONOLIT · 1 : 10',3.5,'bold');
  out+=rect(x,y,w,h,'heavy','url(#concrete)')+dimH(x,x+w,y-9,y,'350')+dimV(y,y+h,x-14,x,'600');
  out+=line(x-40,y+h,x+w+85,y+h,'datum')+text(x+w+20,y+h-4,'Pracovná škára k staršej betonáži',2.9);
  out+=poly([[x-25,y+h],[x+w+25,y+h],[x+w+25,y+h+24],[x+w+9,y+h+20],[x+w-5,y+h+24],[x-4,y+h+20],[x-25,y+h+24]],'thin','url(#concrete)');
  out+=text(22,220,'Spodný pás: 600 mm v zemi podľa stavebníka.',3);
  out+=text(22,227,'Šírka, spodok a horné líce voči R0 zatiaľ nezamerané.',3);
  out+=text(22,234,'Prerušený obrys spodného pásu neurčuje jeho šírku ani výšku.',2.8,'bold');
  out+=paragraph(167,113,'Líca horného pásu voči nosnému murivu sa určia až po zameraní. Na výkrese preto nie je predpísané centrovanie muriva ani excentricita.',220,3).svg;
  out+=paragraph(167,141,'Zvislé prúty z fotografie: priemer, počet, rozstup, krytie a zakotvenie nie sú doložené. Existujúcu trhlinu skontrolovať na mieste pred nadbetónovaním dotknutého úseku.',220,3).svg;
  out+=text(432,91,'D1 · NOSNÁ DOSKA A INŠTALÁCIE · 1 : 10',3.5,'bold');
  out+=line(460,119,780,119,'heavy')+line(460,134,780,134,'unknown')+line(460,139,780,139,'unknown');
  out+=dimV(119,134,449,460,'150')+dimV(119,139,795,780,'200');
  out+=text(463,112,'Horné líce dosky: kóta voči R0 zatiaľ neurčená',2.9,'bold');
  out+=paragraph(460,154,'150–200 mm je rozsah požiadavky, nie zvolená hrúbka. Obidva dolné obrysy sú alternatívne hranice rozsahu; nejde o dve vrstvy betónu.',337,3).svg;
  out+=paragraph(460,183,'Nad nosnou doskou: vodovod a kanalizácia so spádmi → tepelné a systémové vrstvy → vykurovací poter → povrch. Bez dodatočných vrtov do dosky. Hrúbky, križovania a vývody cez obvod musí uzavrieť nový návrh.',337,3).svg;
  out+=text(12,262,'VNÚTORNÉ REBRÁ A ZÁKLADOVÁ PÔDA',3.7,'bold');
  out+=table(12,272,817,[['Prvok / rozhodnutie',.23],['Záväzné zadanie / nadväznosť',.43],['Čo ešte určuje návrh',.34]],[
    ['R1–R7 · vnútorné trasy','Monolitické, v horných 600 mm podľa stavebníka. Musia mať konkrétnu cestu prenosu zaťaženia do únosného podkladu alebo podpor.','Polohy, šírky, uloženie, výstuž a spoje podľa reakcií stien, stropu a krovu.'],
    ['Zásyp pod doskou','Stavebník požaduje zhutnenú zeminu. Vhodnosť existujúcej zeminy, vlhkosť, hutnenie po vrstvách a výsledná únosnosť nie sú overené.','Geotechnické posúdenie a merateľné podmienky prevzatia podkladu.'],
    ['Betón C16/20','Požadovaný pre pokračovanie; fotografie ani názov triedy nepotvrdzujú dodanú zmes alebo vhodnosť pre všetky prvky.','Doklad o dodávke, expozičné triedy, krytie a statická únosnosť. Sokel posúdiť samostatne.'],
    ['Škáry a monolit','Spodný pás už bol betonovaný. Nová horná časť bude mať pracovnú škáru; monolitický systém neznamená betonáž bez škáry.','Príprava a posúdenie styku, prenos šmyku, zakotvenie a postup betonáže.'],
    ['Ťažké priečky SM30','AK-01/02 zaťažujú dosku aj ako nenosné priečky. Ich vlastná hmotnosť čaká na výber 300 mm tehly na ZA-01; kandidátna trasa R7 na ZA-03.','Posúdiť existujúcu dosku a podopretie jedného 300 mm muriva. SM30 ani H200 neslúžia ako potvrdené podpery strechy alebo stropu.'],
  ],18).svg;
  out+=text(12,394,'VÝŠKA PODLAHY SA NAVRHNE Z NADVÄZUJÚCICH ÚROVNÍ',3.5,'bold');
  out+=text(12,407,'Všetko v mm: ΔFFL = zE + 600 + j + p',3.4,'bold');
  out+=paragraph(12,417,'zE = zameraný vrch existujúceho spodného pásu nad R0; j = vrch dosky mínus vrch nového pásu; p = úplná podlahová skladba nad doskou.',800,2.9).svg;
  out+=table(12,429,817,[['Možný styk dosky s pásom',.43],['Výšková väzba; styk a únosnosť musí určiť návrh',.57]],[
    ['Horné líca dosky a nového pásu zarovnané','j = 0; hrúbka dosky sa k vrchu pásu znova nepripočíta.'],
    ['Celá doska uložená nad novým pásom','j = hrúbka dosky; 150–200 mm je zatiaľ len požadovaný rozsah.'],
  ],10).svg;
  return sheet(d,'D1.1.ZA-02','Monolitické založenie · rozmery a väzby',out,'Rozmery 350/600/150–200 mm pochádzajú zo zadania stavebníka. Zameranie a statické overenie chýbajú. Nejde o výkres výstuže ani pokyn na pokračovanie betonáže.','1 : 10');
}

// Project the overhead runs on the 1:50 services plan. The enlarged 1.07
// detail starts at the kitchen wall and only contains the V1 run.
function airPlan({exhaust,sanitary:{wc,bath,common}},x,y,scale,{rect,text,line},kitchenWall){
  const detail=kitchenWall!==undefined;
  const elbow=({axisMm,bendRadiusMm},startY)=>{
    const [[a,b],,[,turn],[end]]=axisMm,r=bendRadiusMm/scale;
    return `M${x(a)} ${y(startY??b)}V${y(turn)-r}a${r} ${r} 0 0 0 ${r} ${r}H${x(end)}`;
  };
  const pipe=({diameterMm},path)=>`<path d="${path}" fill="none" stroke="#555" stroke-width="${diameterMm/scale}"/><path d="${path}" fill="none" stroke="white" stroke-width="${diameterMm/scale-.32}"/><path d="${path}" fill="none" class="axis"/>`;
  const inlet=({axisMm:[[a,b]],diameterMm})=>`<circle cx="${x(a)}" cy="${y(b)}" r="${diameterMm/(2*scale)}" fill="white" class="medium"/>`;
  const grille=({axisMm,terminalDepthMm,terminalWidthMm,diameterMm},id)=>{
    const [a,b]=axisMm.at(-1),end=x(a+terminalDepthMm);
    return rect(x(a),y(b+terminalWidthMm/2),terminalDepthMm/scale,terminalWidthMm/scale,'thin','#eee')
      +line(end,y(b),end+3,y(b))+line(end+2,y(b)-.8,end+3,y(b))+line(end+2,y(b)+.8,end+3,y(b))
      +text(end+5,y(b)+1,`${id} · Ø ${diameterMm}`,2.8,'bold');
  };
  let out=`<g data-air-plan="V1" data-scale="${scale}">${pipe(exhaust,elbow(exhaust,kitchenWall))}${grille(exhaust,'V1')}`;
  if(detail)return out+'</g>';
  out+=inlet(exhaust)+'</g>';
  const [[bx,by]]=bath.axisMm,[[jx,jy],[endX]]=common.axisMm;
  const {fanCenterXmm:fanX,fanLengthMm:l,fanDiameterMm:w}=common;
  out+=`<g data-air-plan="V2" data-scale="${scale}">`;
  out+=pipe(wc,elbow(wc))+pipe(bath,`M${x(bx)} ${y(by)}V${y(jy)}`)+pipe(common,`M${x(jx)} ${y(jy)}H${x(endX)}`);
  out+=inlet(wc)+inlet(bath)+grille(common,'V2');
  out+='<g data-fan="V2">'+rect(x(fanX-l/2),y(jy+w/2),l/scale,w/scale,'medium','white');
  out+=line(x(fanX-l/2),y(jy+w/2),x(fanX+l/2),y(jy-w/2))+line(x(fanX-l/2),y(jy-w/2),x(fanX+l/2),y(jy+w/2));
  return out+'</g></g>';
}

// The open corner of the L-shaped floor plan holds a larger, separately
// calibrated detail. All dimensions below are model mm, converted at 1:20.
function technicalRoomDetail(d,{text,line,rect,poly,paragraph,dimH,dimV,mm}){
  const {accumulator:tank,boiler,flue,equipment:{dhw}}=d.heating;
  const {stack}=flue, {tankPorts,auger,hose}=d.serviceProjection;
  const room=d.rooms.find(r=>r.id===d.heating.roomId).rectsMm[0];
  const kitchen=d.doors.find(door=>door.toRoomId===d.heating.roomId);
  const courtyard=d.house.facades.east.openings.find(o=>o.id===d.heating.exteriorAccessOpeningId);
  const leaf=d.openings.find(o=>o.item.id.endsWith(courtyard.id)).item.meshes.find(m=>m.name.includes('krídlo otvárané von')).rect;
  const west=d.walls.find(w=>w.id==='IW-BATH-105-EAST').rectMm.x0;
  const south=d.walls.find(w=>w.id==='IW-BATH-105-SOUTH-E').rectMm.y0;
  const [north,kitchenWall]=kitchen.wallSpanMm;
  const scale=20, x=a=>41+(a-room.x0)/scale, y=b=>81+(room.y1-b)/scale;
  const box=(r,fill='white',cls='medium')=>rect(x(r.x0),y(r.y1),(r.x1-r.x0)/scale,(r.y1-r.y0)/scale,cls,fill);
  const shape=points=>poly(points.split(' ').map(p=>p.split(',').map(Number)).map(([a,b])=>[x(a),y(-b)]),'thin','#bcbcbc');
  const body=boiler.body.footprintMm, hopper=boiler.hopper.footprintMm, burner=boiler.burner.footprintMm;
  const part=(r,label,value,fill)=>{
    const cx=x((r.x0+r.x1)/2),cy=y((r.y0+r.y1)/2);
    return box(r,fill)+text(cx,cy-.7,label,3,'bold','middle')+text(cx,cy+4,value,2.7,'','middle');
  };
  let out='<g data-detail="technical-room" data-scale="20">';
  out+=rect(15,44,299,202,'rule','white');
  out+=text(21,54,'1.07 · TECHNICKÁ MIESTNOSŤ · ČELOM K BOJLERU',3.9,'bold');
  out+=text(307,54,'DETAIL 1 : 20 · ROZMERY V mm',3.1,'bold','end');
  out+=line(21,59,308,59,'rule');
  for(const r of [
    {x0:west,x1:room.x0,y0:room.y0,y1:north},
    {x0:west,x1:room.x1,y0:south,y1:room.y0},
    {x0:west,x1:kitchen.startMm,y0:north,y1:kitchenWall},
    {x0:kitchen.startMm+kitchen.widthMm,x1:room.x1,y0:north,y1:kitchenWall},
  ])out+=box(r,'url(#murivo)');
  for(const m of d.shellMeshes){
    const r=m.rect;
    if(m.z0>0||r.x0<room.x1||r.x1>stack.facadeXmm||r.y1<=south||r.y0>=kitchenWall)continue;
    out+=box({...r,y0:Math.max(south,r.y0),y1:Math.min(kitchenWall,r.y1)},m.name.endsWith('izolácia')?'url(#insulation)':'url(#murivo)');
  }
  out+=text(x(kitchen.startMm+kitchen.widthMm/2),y(north)-6,'KUCHYŇA',2.8,'bold','middle');
  const a=x(stack.facadeXmm), b=y(leaf.y1), radius=(leaf.y1-leaf.y0)/scale;
  out+=line(a,b,a+radius,b,'heavy')+`<path d="M${a} ${b+radius} A${radius} ${radius} 0 0 0 ${a+radius} ${b}" class="thin" fill="none"/>`;
  out+=text(a+13,b+17,'DVOR',3,'bold','middle');
  const c=tank.centerMm, r=tank.outerDiameterMm/(2*scale);
  out+=tankPorts.map(shape).join('')+`<circle cx="${x(c.x)}" cy="${y(c.y)}" r="${r}" fill="#efefef" class="medium"/>`;
  out+=text(x(c.x),y(c.y)-2,'Akumulačná nádrž',3,'bold','middle');
  out+=text(x(c.x),y(c.y)+3,`${tank.nominalVolumeL} l · Ø ${tank.outerDiameterMm}`,2.9,'','middle');
  out+=part(dhw.footprintMm,'Bojler',`${dhw.capacityL} l`,'white');
  out+=auger.map(shape).join('')+box(burner,'#bcbcbc')+hose.map(shape).join('');
  out+=part(hopper,'Pelety',`${boiler.hopper.nominalPelletCapacityKg} kg`,'#efefef');
  out+=part(body,'Kotol',`${boiler.referenceOutputKw} kW`,'#efefef');
  const k=stack.centerMm;
  out+=box(d.sideAccess.bracket,'#efefef','thin');
  out+=`<g data-flue="K2">${rect(x(body.x1),y(k.y+flue.diameterMm/2),x(k.x)-x(body.x1),flue.diameterMm/scale,'medium','white')}`;
  out+=line(x(body.x1),y(k.y),x(k.x),y(k.y),'axis');
  out+=`<circle cx="${x(k.x)}" cy="${y(k.y)}" r="${stack.diameterMm/(2*scale)}" fill="white" class="medium"/></g>`;
  out+=text(x(k.x),y(k.y)+1,'K2',3,'bold','middle');
  out+=airPlan(d.kitchenAir,x,y,scale,{rect,text,line},kitchenWall);
  out+=text(x((dhw.footprintMm.x1+burner.x0)/2),y(d.kitchenAir.exhaust.axisMm.at(-1)[1])+1,'V1 · pod stropom',2.8,'halo','middle');
  out+=dimH(x(room.x0),x(room.x1),233,y(south),mm(room.x1-room.x0));
  out+=dimV(y(north),y(room.y0),25,x(west),mm(north-room.y0));
  out+=dimH(x(dhw.footprintMm.x1),x(burner.x0),y(k.y)+4,y(k.y),mm(burner.x0-dhw.footprintMm.x1));
  out+=dimV(y(courtyard.startYmm),y(hopper.y1),x(hopper.x1)-6,x(room.x1),mm(courtyard.startYmm-hopper.y1));
  out+=dimV(y(body.y0),y(body.y0-boiler.modeledSideClearanceMm),x(body.x0)+5,x(body.x0),mm(boiler.modeledSideClearanceMm));
  out+=dimH(x(body.x1),x(body.x1+boiler.modeledRearClearanceMm),y(body.y0)+6,y(body.y0),mm(boiler.modeledRearClearanceMm));
  out+=text(243,71,'OSADENIE',3.2,'bold');
  out+=paragraph(243,79,`Nádrž pri kuchyni má vývody otočené o ${tank.connectionAzimuthDegrees}° od osi +X. Závesný bojler je na priečke pri kúpeľni, spodná hrana ${mm(dhw.bottomMm)} mm nad podlahou. Overiť kotvenie aj prípojky.`,65,2.9).svg;
  out+=text(243,122,'PRÍSTUP',3.2,'bold');
  out+=paragraph(243,130,`Od zásobníka po ostenie zostáva ${mm(courtyard.startYmm-hopper.y1)} mm. Nádrž bez izolácie má Ø ${tank.transportDiameterWithoutInsulationMm} mm. Voľný priechod je ${tank.transport.clearWidthMm} mm. Vyriešiť dopravu a výmenu.`,65,2.9).svg;
  out+=text(243,171,'PRIAMY DYMOVOD · K2',3.2,'bold');
  out+=paragraph(243,179,`Ø ${flue.diameterMm} mm, os Y ${mm(k.y)} mm vo výške ${mm(stack.branchElevationMm)} mm nad podlahou. Za hrdlom dĺžky ${flue.stockRearProjectionMm} mm ostáva k stene ${mm(flue.wallClearanceMm)} mm. Prestup treba navrhnúť.`,65,2.9).svg;
  out+=line(243,223,243+1000/scale,223,'heavy')+line(243,221,243,225)+line(293,221,293,225)+text(243,231,'1 : 20 · 1 m = 50 mm na papieri',2.7);
  return out+'</g>';
}

export function clientServicesSheet(d,draw){
  const {text,rect,paragraph,table,sheet,planMap,mm}=draw;
  const {svg,u,v}=planMap(d,35,48), excluded=d.clientBrief.services.heatedRoomExclusions;
  let out='<defs><pattern id="heat-area" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="white"/><circle cx="2" cy="2" r=".3" fill="black"/></pattern><pattern id="no-heat" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#eee"/><path d="M0 0L3 3M3 0L0 3" stroke="black" stroke-width=".1"/></pattern></defs>';
  for(const room of d.rooms)for(const r of room.rectsMm)out+=rect(u(r.x0),v(r.y1),(r.x1-r.x0)/50,(r.y1-r.y0)/50,'hair',excluded.includes(room.number)?'url(#no-heat)':'url(#heat-area)');
  const s=d.showerFootprint;
  out+=rect(u(s.x0),v(s.y1),(s.x1-s.x0)/50,(s.y1-s.y0)/50,'unknown','url(#no-heat)');
  out+=svg+draw.livingStackFootprint(d,u,v)+airPlan(d.kitchenAir,u,v,50,draw)+technicalRoomDetail(d,draw);
  out+=text(535,50,'ROZSAH PODLAHOVÉHO VYKUROVANIA',3.7,'bold');
  out+=table(535,60,290,[['Miestnosť',.2],['Rozsah zadania',.8]],d.rooms.map(r=>[r.number,excluded.includes(r.number)?'Bez podlahového vykurovania':r.number==='1.05'?'Áno; okrem sprchovej plochy':'Podlahové vykurovanie']),10).svg;
  out+=rect(535,226,12,7,'thin','url(#heat-area)')+text(553,231,'Priestor s požadovaným vykurovaním',2.7);
  out+=rect(535,238,12,7,'thin','url(#no-heat)')+text(553,243,'Vylúčený priestor / sprcha',2.7);
  out+=paragraph(535,262,`V kúpeľni 1.05 je z podlahového vykurovania vynechaná sprchová plocha X ${mm(s.x0)}–${mm(s.x1)} mm, Y ${mm(s.y0)}–${mm(s.y1)} mm.`,290,3).svg;
  const shower=d.showerColumn;
  out+=text(535,280,'SPRCHA 1.05 · PRIEČKA PRI TECHNICKEJ MIESTNOSTI 1.07',3.3,'bold');
  out+=paragraph(535,288,`Vývody vody na strane technickej miestnosti. Os batérie X ${mm(shower.centerXmm)} mm, rozstup vývodov ${mm(shower.supplySpacingMm)} mm. Sprcha ${mm(s.x1-s.x0)} × ${mm(s.y1-s.y0)} mm má vstup 660 mm a sklo dlhé 500 mm. Trasu rozvodov a utesnenie prestupov určí projektant.`,290,3).svg;
  out+=paragraph(535,310,'Bodkovaná plocha znamená požadovaný rozsah vykurovania. Trasy pri komíne K1 a kachliach treba koordinovať so založením a ochranou podlahy. Kladačský plán zohľadní aj nábytok, steny, zariadenia, tepelné straty, okruhy, rozstupy a reguláciu.',290,3).svg;
  const {boiler}=d.heating;
  out+=text(535,330,'1.07 · NEDOSTATOČNÉ ODSTUPY KOTLA · PRIESTOROVÁ ŠTÚDIA',3.3,'bold');
  out+=paragraph(535,338,`Od čela kotla po bojler je v pôdoryse ${mm(boiler.frontServiceClearanceMm)} mm, k priečke sprchy zboku ${mm(boiler.modeledSideClearanceMm)} mm a k fasáde vzadu ${mm(boiler.modeledRearClearanceMm)} mm. DEFRO Firewood Duo Plus, návod II/2024, s. 16, obr. 7 požaduje aspoň 2 000 mm pred kotlom a 500 mm po bokoch aj vzadu. Pred montážou prepracovať osadenie a preveriť prívod vzduchu aj komín.`,290,3).svg;
  out+=paragraph(535,360,'POVALA: potvrdená iba na odkladanie vecí. Drevené stropy a záklop, bez betónovej stropnej dosky a nadbetonávky. Rozsah zahŕňa garáž aj technickú; nad 1.03 zostáva otvorená katedrála. Skladovacie a bodové zaťaženia ešte treba navrhnúť.',290,3.1,'bold').svg;
  const {cooling:ac,exhaust,sanitary:{wc,bath,common}}=d.kitchenAir;
  const [, [hoodX,,hoodZ], [,turnY,turnZ], [,,endZ]]=exhaust.axisMm;
  const [[teeX,teeY,teeZ],[,,outZ]]=common.axisMm;
  out+=text(535,382,'VZDUCHOTECHNIKA · DVA SAMOSTATNÉ VÝDUCHY NA VÝCHODNEJ FASÁDE · PO-02',3.5,'bold');
  out+=paragraph(535,390,`V1 · ${exhaust.model} Ø ${exhaust.diameterMm} mm. Od kuchyne cez nosnú stenu na X ${mm(hoodX)} mm, pod stropom 1.07 popri priečke pri WC a pri sprche na východ po Y ${mm(turnY)} mm. Výšky osi nad podlahou od prvého kolena po výduch sú ${mm(hoodZ)}, ${mm(turnZ)} a ${mm(endZ)} mm.`,290,3).svg;
  out+=paragraph(535,403,`V2 · WC Ø ${wc.diameterMm} mm (${wc.flowM3h} m³/h) a kúpeľňa Ø ${bath.diameterMm} mm (${bath.flowM3h} m³/h) sa spájajú na X ${mm(teeX)}, Y ${mm(teeY)} mm. Spoločná vetva Ø ${common.diameterMm} mm klesá z ${mm(teeZ)} na ${mm(outZ)} mm.`,290,3).svg;
  out+=paragraph(535,408,`Ventilátor Ø ${common.fanDiameterMm} × ${common.fanLengthMm} mm na X ${mm(common.fanCenterXmm)} mm. Návrhový súčet ${wc.flowM3h+bath.flowM3h} m³/h potvrdiť výpočtom.`,290,3).svg;
  out+=paragraph(535,416,'Overiť prestupy, obmedzenie prenosu pachov, prístup k ventilátoru a prívod náhradného vzduchu pri súbehu V1 a V2 s kotlom a kachľami.',290,3,'bold').svg;
  const office=d.officeComfort.cooling;
  out+=paragraph(535,426,`Klimatizácia 1.03 · ${ac.model} nad dverami, spodná hrana ${mm(ac.bottomMm)} mm. Pracovňa 1.04 · ${office.model} na východnej stene, os Y ${mm(office.centerYmm)} mm, spodná hrana ${mm(office.bottomMm)} mm. Pri pevnom okne O4 navrhnúť prívod aj odvod vzduchu. Overiť výkon, vonkajšie jednotky, trasy chladiva a odtok kondenzátu.`,290,3).svg;
  out+=text(12,445,'VODA A ODPAD NAD NOSNOU DOSKOU · ŽIADNE DODATOČNÉ VRTY DO DOSKY',3.5,'bold');
  out+=paragraph(12,456,'Výšky trasovania, priemery, spády, izolačné hrúbky, vývody cez obvod a skladby vykurovaných aj nevykurovaných podláh zostávajú súčasťou nového profesijného návrhu.',800,3).svg;
  return sheet(d,'D1.1.TZ-01','Technická miestnosť, podlahové vykurovanie a rozsah povaly',out,'Hlavný pôdorys 1 : 50, detail technickej miestnosti 1.07 v mierke 1 : 20. Výpočty tepelných záťaží, návrh rozvodov a statické posúdenie pochôdzneho stropu treba dopracovať.');
}
