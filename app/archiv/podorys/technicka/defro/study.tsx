'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Download, ExternalLink, FileText, Focus, House, ImageDown, Minus, Plus, Ruler, ShieldAlert, Tag } from 'lucide-react';
import { fitPlanRect, PLAN_FULL_BOUNDS, zoomPlanAt, type PlanViewBox } from '@/lib/plan-documentation';
import { rasterizePlanView } from '@/lib/plan-png';
import { defroStudy as d, supplierPdf } from '@/lib/archive/defro-review';
import { designHref } from '@/lib/twin-design-selection';
import { Plan } from './plan';
import { keys, type ComponentKey } from './plant';

const { clearances:g,plant:p,dhw,tank:t,k2,references:refs }=d;
const roomBounds={x0:d.room.x0-334,y0:d.room.y0-370,x1:k2.stack.centerMm.x+524,y1:d.room.y1+438};
const sheets=['Osadenie a rozstupy','Akumulačná nádrž','Kotol a podávač','Komín a prestupy','Dvere a bojler','Stanovisko dodávateľa'];
const supplierCad=supplierPdf.replace('.pdf','.dxf');
const coverLetter=supplierPdf.replace('DEFRO-TM-01.pdf','sprievodny-email.txt');
const artwork=(n:number)=>supplierPdf.replace('.pdf',`-${n}.svg`);
const legend:Record<ComponentKey,[string,string,string,number]> = {
  K:['Kotol',p.model,`${p.orderCode} · zostava ${p.cz.C} × ${p.cz.L} × ${p.cz.F} mm. Podstavec +${p.base} mm. Čelo smeruje ku kuchyni, zadné hrdlo k sprche.`,3],
  P:['Zásobník peliet',`${p.hopperKg} kg · podávač DEFRO`,'Na západ od kotla. Pri pohľade od kuchyne je napravo od telesa. Výrobca musí potvrdiť stranu podávača a smer otvárania dvierok.',3],
  A:['Akumulácia',t.model,`${t.orderCode} · Ø${t.cz.J} s izoláciou, Ø${t.cz.K} bez nej, výška ${t.cz.E} mm. Os hrdiel ${t.nozzleDirection}° od smeru na dvor, rady po ±45°. Pri presahu 180 mm zostáva k zásobníku asi ${g.portToHopper} mm. Písmená A až K sú na liste 02.`,2],
  T:['Závesný bojler',dhw.model,`${dhw.code} · ${dhw.capacity} l · ${dhw.width} × ${dhw.depth} × ${dhw.height} mm. Spodná hrana +${dhw.bottom}, pod prípojkami ponechať ${dhw.service} mm. Kotvenie preveriť.`,5],
  K2:['Komín',`Fasádny · plášť Ø${k2.diameterStack} mm`,`Dymovod Ø${k2.diameter} mm vedie za kotlom. Rozdiel osí ${k2.axes} mm je pôdorysný údaj. Typ komína, svetlosť a prestup vyberie kominár.`,4],
  D:['Dvere','Kuchyňa a bočný dvor',`Otvor z 1.03 má ${d.door.widthMm} × ${d.door.heightMm} mm. ${d.code} / EAST-03 sa otvára von. Zo stavebných ${d.exterior.widthMm} mm ostáva v modeli ${d.frame.clearWidthMm} mm.`,5],
  V1:['Odťah',`${d.hood.model} · Ø${d.hood.diameterMm} mm`,'Samostatné potrubie nad dverami. Posúdiť prívod spaľovacieho vzduchu a možný podtlak pri súbehu spotrebičov.',4],
};
const limits=[
  ['Pred telesom',g.bodyToNorth,p.frontRequired],['Pri fasáde',g.east,p.sideRequired],
  ['Za telesom',g.rear,p.sideRequired],['Prenos nádrže',d.frame.clearWidthMm,t.cz.K],
] as const;

type Point={x:number;y:number};
const mid=(v:PlanViewBox)=>({x:v.x+v.width/2,y:v.y+v.height/2});
function screenPoint(el:SVGSVGElement,x:number,y:number) {
  const box=el.getBoundingClientRect();
  return {x:(x-box.left)/box.width,y:(y-box.top)/box.height};
}
function rescale(view:PlanViewBox,factor:number,p:Point){
  return zoomPlanAt(view,factor,{x:view.x+p.x*view.width,y:view.y+p.y*view.height});
}
function MapView({alternative,active,select}:{alternative:boolean;active:ComponentKey|null;select:(key:ComponentKey|null)=>void}){
  const [whole,setWhole]=useState(false),[names,setNames]=useState(true),[mode,setMode]=useState('plain');
  const [view,setView]=useState(()=>fitPlanRect(roomBounds,1.25,0));
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const svg=useRef<SVGSVGElement>(null), drag=useRef<{id:number;start:Point;view:PlanViewBox;key:ComponentKey|null}|null>(null);
  const zoom=(factor:number)=>setView(v=>zoomPlanAt(v,factor,mid(v)));
  useEffect(()=>{
    const el=svg.current!;
    const size=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect;
      if(width&&height)setView(fitPlanRect(whole?PLAN_FULL_BOUNDS:roomBounds,width/height,0));
    });
    function wheel(event:WheelEvent){
      if(event.ctrlKey||event.metaKey)return;
      event.preventDefault();
      const p=screenPoint(el,event.clientX,event.clientY);
      setView(v=>rescale(v,Math.exp(Math.max(-.35,Math.min(.35,event.deltaY*.002))),p));
    }
    size.observe(el);
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>{size.disconnect();el.removeEventListener('wheel',wheel);};
  },[whole]);
  function fit(house:boolean) {
    const {width,height}=svg.current!.getBoundingClientRect();
    setWhole(house);setView(fitPlanRect(house?PLAN_FULL_BOUNDS:roomBounds,width/height,0));
  }
  function down(e:PointerEvent<SVGSVGElement>){
    if(!e.isPrimary||e.button!==0)return;
    const target=(e.target as Element).closest<SVGGElement>('[data-part],[data-item]');
    const item=target?.dataset.item;
    const key=target?.dataset.part as ComponentKey|undefined
      ?? (item==='kitchen-exhaust'?'V1':item?.endsWith(d.exterior.id)||item===d.door.label.split(' · ')[0]?'D':undefined);
    drag.current={id:e.pointerId,start:screenPoint(e.currentTarget,e.clientX,e.clientY),view,key:alternative?key??null:null};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e:PointerEvent<SVGSVGElement>){
    if(!drag.current||drag.current.id!==e.pointerId)return;
    const pos=screenPoint(e.currentTarget,e.clientX,e.clientY),{view:v,start}=drag.current;
    const dx=start.x-pos.x,dy=start.y-pos.y;
    if(Math.hypot(dx,dy)>.007)drag.current.key=null;
    setView({...v,x:v.x+dx*v.width,y:v.y+dy*v.height});
  }
  async function save(){
    if(!svg.current||busy)return;
    setBusy(true);setError('');
    try{
      const {blob}=await rasterizePlanView(svg.current,'#fbfcfd');
      const el=document.createElement('a');
      el.download=`Dom-${alternative?'TM-01':'hlavny'}-${whole?'podorys':'107'}.png`;
      el.href=URL.createObjectURL(blob); el.click();setTimeout(()=>URL.revokeObjectURL(el.href),5000);
    }catch{setError('Obrázok sa nepodarilo uložiť. Skús výkres v PDF.');}
    finally{setBusy(false);}
  }
  const compact=view.width>9100||view.height>8900;
  return <section className="tm-canvas" aria-label="Pôdorys domu">
    <div className="tm-tools">
      <div className="tm-pair">
        <button aria-pressed={!whole} onClick={()=>fit(false)}><Focus/>1.07</button>
        <button aria-pressed={whole} onClick={()=>fit(true)}><House/>Celý dom</button>
      </div>
      <button onClick={()=>setNames(!names)} aria-pressed={names}><Tag/>Popisy</button>
      {alternative&&<>
        <button onClick={()=>{if(compact)fit(false);setMode(mode==='dims'&&!compact?'plain':'dims');}} aria-pressed={mode==='dims'&&!compact}><Ruler/>Kóty</button>
        <button onClick={()=>{if(compact)fit(false);setMode(mode==='access'&&!compact?'plain':'access');}} aria-pressed={mode==='access'&&!compact}><ShieldAlert/>Servis</button>
      </>}
      <button type="button" className="tm-png" onClick={save} aria-label="Uložiť pohľad ako PNG" disabled={busy} title="Uložiť pohľad ako PNG"><ImageDown/>{busy?'…':'PNG'}</button>
    </div>
    <div className="tm-stage">
      <svg ref={svg} data-highlight={alternative?active:undefined} role="img" tabIndex={0} aria-label={alternative?'Alternatíva TM-01 v pôdoryse domu':'Hlavný pôdorys C/B/B'}
        viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`} xmlns="http://www.w3.org/2000/svg"
        onPointerDown={down} onPointerMove={move} onPointerCancel={()=>{drag.current=null;}}
        onPointerUp={e=>{if(drag.current?.id===e.pointerId){const key=drag.current.key;drag.current=null;if(key)select(key);}}}
        onKeyDown={e=>{
          if(e.key==='+'||e.key==='=')zoom(.8);else if(e.key==='-')zoom(1.25);else if(e.key==='Home')fit(whole);
          else if(e.key.startsWith('Arrow')){
            const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
            const dy=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
            setView(v=>({...v,x:v.x+dx*v.width/8,y:v.y+dy*v.height/8}));
          }else return;
          e.preventDefault();
        }}>
        <Plan alternative={alternative} whole={compact} names={names} dimensions={mode==='dims'} service={mode==='access'} active={active}/>
      </svg>
      <div className="tm-zoom">
        <button aria-label="Oddialiť" onClick={()=>zoom(1.25)}><Minus/></button>
        <button onClick={()=>fit(whole)} aria-label="Vycentrovať pohľad"><Focus/></button>
        <button aria-label="Priblížiť" onClick={()=>zoom(.8)}><Plus/></button>
      </div>
    </div>
    <div className="tm-map-caption" role="status">{error||(!alternative?'Porovnanie s hlavným návrhom C/B/B. Výkres PDF patrí iba k alternatíve TM-01.':
      compact?'Prerušovaná čiara označuje zmenenú časť. Tlačidlom 1.07 sa vrátiš k detailu.':
      mode==='dims'?'Kóty v mm. Červenou sú zvýraznené odstupy menšie ako v návode.':
      mode==='access'?'Červené čísla udávajú chýbajúce mm. C1 označuje možný zásah otvorených dvierok do steny.':
      'Vyber zariadenie alebo posúvaj plán ťahaním. Kolieskom zmeníš mierku.')}</div>
  </section>;
}
function Inspector({active,select,open}:{active:ComponentKey|null;select:(key:ComponentKey|null)=>void;open:(n:number)=>void}){
  return <aside className="tm-side">
    <h2>Legenda</h2>
    <div className="tm-list">{keys.map(key=>{
      const [name,model,note,page]=legend[key];
      return <div key={key} className="tm-legend">
        <button aria-expanded={active===key} onClick={()=>select(active===key?null:key)}>
          <span className="tm-symbol">{key}</span><span>{name}<small>{model}</small></span>{active===key?<Minus/>:<Plus/>}
        </button>
        {active===key&&<div className="tm-explain">{note}<button onClick={()=>open(page)}>Zobraziť výkres {page}</button></div>}
      </div>;
    })}</div>
    <h3>Odstupy a doprava <span>mm</span></h3>
    <table><thead><tr><th>Kontrola</th><th>Návrh</th><th>Potrebné</th><th>Chýba</th></tr></thead>
      <tbody>{limits.map(([key,actual,need])=><tr key={key}><th>{key}</th><td>{actual}</td><td>{need}</td><td>{need-actual}</td></tr>)}</tbody>
    </table>
    <p className="tm-note">Pri nádrži ide o priemer bez izolácie. Šírka a výška otvorov v pôdoryse sú stavebné rozmery.</p>
  </aside>;
}

function Documents({sheet,open}:{sheet:number;open:(sheet:number)=>void}){
  return <section className="tm-docs" aria-label="Kótované výkresy v češtine">
    <div className="tm-sheet">
      <a href={artwork(sheet)} target="_blank" rel="noreferrer" aria-label="Zväčšiť vektorový výkres">
        <svg viewBox="0 0 1680 1188" role="img" aria-label={sheets[sheet-1]}>
          <image href={artwork(sheet)} width="1680" height="1188"/>
        </svg>
      </a>
      <a href={supplierPdf+'#page='+sheet} target="_blank" rel="noreferrer"><ExternalLink/> Otvoriť list v PDF</a>
    </div>
    <div className="tm-sheets"><h2>Výkresy TM-01</h2><p>A3 na šírku · české popisy · mm</p>
      {sheets.map((label,i)=><button key={i} aria-pressed={i===sheet-1} onClick={()=>open(i+1)}><b>0{i+1}</b>{label}</button>)}
      <p>Pri tlači nastav veľkosť 100 %. Na poslednom liste v stiahnutom PDF môže dodávateľ vyplniť stanovisko a uložiť odpovede.</p>
      <a href={supplierCad} download><Download/>Pôdorys pre CAD · DXF</a>
      <a href={coverLetter} download><FileText/>Sprievodný e-mail · TXT</a>
      <button onClick={()=>open(0)}>Späť na pôdorys</button>
    </div>
  </section>;
}

export function Study(){
  const [alternative,setAlternative]=useState(true);
  const [active,setActive]=useState<ComponentKey|null>(null);
  const [sheet,setSheet]=useState(0);
  const panel=useRef<HTMLDivElement>(null);
  function open(n:number){
    setAlternative(true);setSheet(n);
    if(panel.current&&panel.current.getBoundingClientRect().top<0)panel.current.scrollIntoView({block:'start'});
  }
  return <main className="tm-study">
    <header>
      <div><p className="tm-eyebrow">Technická miestnosť 1.07 <span>/</span> <b>{alternative?'Alternatíva TM-01':'Hlavný C/B/B'}</b></p>
        <h1>{sheet?'Výkresy pre dodávateľa':alternative?'Kotol čelom ku kuchyni':'Kotol čelom k bojleru'}</h1>
        <p>2 619 × 2 711 mm &nbsp; · &nbsp; 7,10 m² &nbsp; · &nbsp; výška 2 600 mm</p>
      </div>
      <a className="tm-download" href={supplierPdf} download><Download/>{alternative?'Výkres pre dodávateľa':'Alternatíva TM-01'} <small>PDF</small></a>
    </header>
    <div ref={panel} className="tm-switch">
      <div className="tm-pair">
        <button aria-pressed={!sheet&&alternative} onClick={()=>open(0)}>Alternatíva</button>
        <button aria-pressed={!sheet&&!alternative} onClick={()=>{setAlternative(false);setSheet(0);}}>Hlavný návrh</button>
      </div>
      <button aria-pressed={sheet>0} onClick={()=>open(sheet?0:1)}><FileText/>Výkresy</button>
    </div>
    {sheet?<Documents sheet={sheet} open={open}/>:<div className="tm-board">
      <MapView alternative={alternative} active={active} select={setActive}/>
      {alternative?<Inspector active={active} select={setActive} open={open}/>:<aside className="tm-side">
        <h2>Hlavný návrh C/B/B</h2>
        <p>V hlavnom návrhu smeruje čelo kotla na západ k bojleru. Dymovod ide priamo cez fasádu. Nádrž stojí pri kuchyni.</p>
        <h3>Čo sa mení v TM-01</h3>
        <p>Kotol sa otáča o 90° ku kuchyni. Medzi ním a nádržou pri sprche je zásobník peliet. Bojler je na priečke pri WC.</p>
        <p>Os komína K2 je v alternatíve o {Math.abs(k2.shift)} mm bližšie k sprche. Krov, dvere a priečky sa nemenia.</p>
        <a href={designHref('/podorys')+'&room=1.07'}>Otvoriť hlavný pôdorys</a>
      </aside>}
    </div>}
    <section className="tm-files" aria-label="Dokumentácia alternatívy TM-01">
      <div><h2>Podklady TM-01 na posúdenie</h2>
        <p>6 listov A3 v češtine s legendou, kótami a vyplniteľným stanoviskom. Výkres v CAD používa rovnaký začiatok súradníc a mierku 1 : 1 v mm.</p></div>
      <div><button onClick={()=>open(2)}><FileText/>Nádrž A – K</button>
        <a href={supplierCad} download><Download/>Pôdorys DXF</a>
        <a href={coverLetter} download><FileText/>Text e-mailu</a></div>
    </section>
    <section className="tm-review">
      <div><h2>Čo musí potvrdiť dodávateľ</h2>
        <p>TM-01 je návrh na posúdenie. Odstupy pri kotle nevychádzajú podľa návodu. Rozmery zariadení treba potvrdiť pre konkrétnu dodávku.</p>
      </div>
      <div><h3>Spalinová cesta</h3><p>Osi stúpačky a komína sú od seba {k2.axes} mm. Návod pre pripojenie uvádza najviac 400 až 500 mm. Pri rohu zostáva medzi rúrou a stenou iba 10,5 mm bez izolácie. Trasu musí prepracovať kominár.</p></div>
      <div><h3>Montáž a obsluha</h3><p>Po demontáži krídla vychádza v ráme {g.frameWithoutLeaf} mm. Holá nádrž má Ø{t.cz.K} mm. Overiť dopravu pred osadením zárubne, vývody a neskoršiu výmenu.</p></div>
      <div><h3>Rozmery miestnosti</h3><p>Po započítaní 10 mm povrchu na každej stene je priestor {d.inside.x1-d.inside.x0} × {d.inside.y1-d.inside.y0} mm. Osi zariadení sú navrhnuté podľa náčrtu, na stavbe ich treba zamerať.</p></div>
    </section>
    <footer><span>Podklady výrobcu</span>{[
      ['DEFRO Firewood Duo Plus',refs.boiler],['DEFRO DBO-S',refs.tank],['Dražice OKH',refs.heater],
      ['Návod ku kotlu, § 9',refs.boilerManual+'#page=16'],['Hrdlá nádrže',refs.tankManual+'#page=5'],
    ].map(([label,url])=><a key={url} href={url} target="_blank" rel="noreferrer">{label}</a>)}</footer>
  </main>;
}
