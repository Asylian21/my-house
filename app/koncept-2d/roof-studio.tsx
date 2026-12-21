'use client';
import { useRef, useState, type PointerEvent } from 'react';
import { ArrowDownToLine, ArrowUpRight, Box, Focus, Minus, Plus, ScanLine } from 'lucide-react';
import { RainDrawing, siteLayers, rainView, type SiteLayers } from './rain-drawing';
import { branchNames, buffer, gardenTank, trace } from '@/lib/rainwater-site';
import { drainHours, irrigationCapacityM3, noLift, peakShortfallM3, rainBalance, withLift } from '@/lib/rainwater-balance';
import { catchment, fiveMinuteFlow, valleyM2 } from '@/lib/roof-catchments';
import { designHref } from '@/lib/twin-design-selection';
import { edge, gutterLength, outlets, roof } from '@/lib/roof-drainage';
import { rasterizePlanView } from '@/lib/plan-png';
import { ProjectNav } from '../project-nav';
import Link from '../project-link';
import { RoofDrawing, layers, sheetBox, type Layers } from './roof-drawing';
import './roof-studio.css';

const mm=(n:number)=>Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const initial:Layers={folds:true,flow:true,area:true,pipes:true,dimensions:true,section:true};
const rainLayers:SiteLayers={roof:true,drive:true,garden:true,utilities:true,shafts:true};
const volume=(n:number)=>n.toFixed(2).replace('.',',');
const plan=designHref('/podorys');
const scene=designHref('/3d');
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(v,hi));
export function RoofStudio({water,outletId}:{water:boolean;outletId:string|null}){
  const [x0,y0,w,h]=water?rainView:sheetBox;
  const full={x:x0+w/2,y:y0+h/2,k:1};
  function frame(x:number,y:number,k:number){
    const zx=w*(.5-.5/k),zy=h*(.5-.5/k);
    return {x:clamp(x,full.x-zx,full.x+zx),y:clamp(y,full.y-zy,full.y+zy),k};
  }
  const [selected,select]=useState(outlets.find(o=>o.id===outletId)??outlets[1]);
  const [site,setSite]=useState(rainLayers);
  const [rain,setRain]=useState(35);
  const [fullness,setFullness]=useState(100);
  const [outage,setOutage]=useState(false);
  const {roofM3,driveM3,availableM3,toBufferM3:runoff,remainingM3}=rainBalance(rain,fullness,outage);
  const route=trace(selected);
  const [show,setShow]=useState(initial);
  const [view,setView]=useState(full);
  const [exporting,setExporting]=useState(false);
  const [error,setError]=useState(false);
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<{id:number;x:number;y:number;scale:number;origin:typeof full}|null>(null);
  const box=[view.x-w/2/view.k,view.y-h/2/view.k,w/view.k,h/view.k];
  const zoom=(factor:number,x=view.x,y=view.y)=>{
    const k=clamp(view.k*factor,1,7);
    setView(frame(x+(view.x-x)*view.k/k,y+(view.y-y)*view.k/k,k));
  };
  function start(e:PointerEvent<SVGSVGElement>){
    if(view.k===1||e.button!==0||(e.target as Element).closest('[role=button]'))return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,scale:e.currentTarget.getScreenCTM()!.a,origin:view};
  }
  async function save(){
    if(!svg.current||exporting)return;
    setExporting(true);
    setError(false);
    try{
      const {blob}=await rasterizePlanView(svg.current,'#fbfcfe');
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download=(water?'Dom-dazdova-voda-':'Dom-strecha-')+selected.id+'.png';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),2000);
    }catch{setError(true);}
    finally{setExporting(false);}
  }
  const r=selected.run;
  const basin=catchment(selected);
  return <main className="pd-root rw-root">
    <ProjectNav active="plan" compact/>
    <div className="rw-body">
      <section className="rw-main" aria-label={water?"Odvodnenie pozemku":"Pôdorys strechy"}>
        <header className="rw-tools">
          <div className="pd-site-switch" role="group" aria-label="Rozsah pôdorysu">
            <Link href={plan}>Interiér</Link><Link href={plan+'&site=1'}>Pozemok</Link>
            {water?<Link href={plan+'&view=roof&z='+selected.id}>Strecha</Link>:<button type="button" aria-pressed="true" onClick={()=>setView(full)}>Strecha</button>}
            {water?<button type="button" aria-pressed="true" onClick={()=>setView(full)}>Dažďová voda</button>:<Link href={plan+'&view=rain&z='+selected.id}>Dažďová voda</Link>}
          </div>
          <button className="rw-export" disabled={exporting} onClick={save}><ArrowDownToLine size={16}/>{exporting?'Ukladám…':'PNG'}</button>
        </header>
        {error&&<div role="alert">Obrázok sa nepodarilo uložiť. Skús export zopakovať.</div>}
        <div className="rw-drawing">
          <svg ref={svg} aria-label={water?"Pozemok s desiatimi zvodmi, zásobou vody a retenciou.":"Strecha so zvodmi Z01 až Z10. Koliesko priblíži plán, ťahanie ho posunie."} viewBox={box.join(' ')}
            style={{touchAction:view.k>1?'none':'pan-y',cursor:view.k>1?'grab':'auto'}}
            onPointerDown={start} onLostPointerCapture={()=>{drag.current=null;}}
            onPointerMove={e=>{
              const d=drag.current;
              if(d?.id===e.pointerId)setView(frame(d.origin.x+(d.x-e.clientX)/d.scale,d.origin.y+(d.y-e.clientY)/d.scale,d.origin.k));
            }}
            onWheel={e=>{
              if(e.ctrlKey||e.metaKey)return;
              const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
              zoom(Math.exp(-clamp(e.deltaY,-150,150)/400),p.x,p.y);
            }}>
            {water?<RainDrawing show={site} selected={selected} select={select}/>:<RoofDrawing show={show} selected={selected} select={select}/>}
          </svg>
          <div className="rw-controls">
            <button title="Priblížiť" aria-label="Priblížiť" disabled={view.k>=7} onClick={()=>zoom(1.4)}><Plus size={17}/></button>
            <button title="Oddialiť" aria-label="Oddialiť" disabled={view.k<=1} onClick={()=>zoom(1/1.4)}><Minus size={17}/></button>
            <button title="Celý výkres" aria-label="Celý výkres" onClick={()=>setView(full)}><Focus size={17}/></button>
            {water?<button title="Nádrž a retencia" aria-label="Nádrž a retencia" onClick={()=>setView(frame(12200,-20500,2.1))}><ScanLine size={17}/></button>:
              <button title="Zväčšiť rez" aria-label="Zväčšiť rez" onClick={()=>{setShow({...show,section:true});setView(frame(12750,-17600,1.93));}}><ScanLine size={17}/></button>}
          </div>
        </div>
        <div className={'rw-legend'+(water?' rw-site-legend':'')}>{water?<><span>Zberače</span><span>Výber</span><span>Vjazd</span><span>Závlaha</span></>:<><span>Žľab</span><span>Skrytý zvod</span><span>Vývod pod terén</span></>}<small>Kóty v mm</small></div>
      </section>
      <aside className="rw-side" aria-label="Strecha a zvody">
        {water?<><div className="rw-kicker">Pozemok · štúdia IO 01</div>
        <h1>Dažďová voda</h1>
        <p>Za bazénom pod trávnikom. Desať zvodov cez filter plní nádrž na polievanie. Prepad ústi do oddelenej retencie.</p>
        <div className="rw-stats">
          <div><b>{String(gardenTank.volume).replace('.',',')} m³</b><span>AN · menovitá</span></div>
          <div><b>{buffer.reserve} m³</b><span>RN · cieľ</span></div>
          <div><b>1,325 m</b><span>AN od terasy</span></div>
        </div></>:<><div className="rw-kicker">Strecha · návrh</div>
        <h1>Odvodnenie domu</h1>
        <p>Falcovaný lem pokračuje cez oba štíty. Voda z krytiny steká do štyroch zapustených žľabov.</p>
        <div className="rw-stats">
          <div><b>{(gutterLength/1000).toFixed(2).replace('.',',')} m</b><span>Dĺžka hrán</span></div>
          <div><b>{outlets.length}</b><span>Zvody</span></div>
          <div><b>{(roof.projectedAreaMm2/1e6).toFixed(1).replace('.',',')} m²</b><span>Pôdorys</span></div>
        </div></>}
        <div className="rw-card">
          <label htmlFor="rw-point">{water?'Trasa od zvodu':'Poloha zvodu'}</label>
          <select id="rw-point" value={selected.id} onChange={event=>{
            select(outlets.find(o=>o.id===event.target.value)!);setShow({...show,pipes:true});setSite({...site,roof:true});
          }}>{outlets.map(o=><option key={o.id} value={o.id}>{o.id} · {o.run.title}</option>)}</select>
          <dl aria-live="polite">
            {water?<><div><dt>Vetva</dt><dd>{branchNames[route.branch]}</dd></div>
              <div><dt>Po nádrž v pôdoryse</dt><dd>{volume(route.metres)} m</dd></div>
              <div><dt>Dno pod terénom</dt><dd>{mm(route.depth)} mm</dd></div>
              <div><dt>Zberač · návrh</dt><dd>Ø160 · 1 %</dd></div></>:<>
            <div><dt>{r.scale===1?'Od západnej steny':'Od uličného priečelia'}</dt><dd>{mm(selected.station-r.from+(r.scale<1?r.from-roof.parameters.frontEaveYmm:0))} mm</dd></div>
            <div><dt>Os od líca fasády</dt><dd>{edge.pipeAxis} mm</dd></div>
            <div><dt>Otvor žľabu</dt><dd>{mm((edge.cut-edge.lip)*r.scale)} mm</dd></div>
            <div><dt>Profil zvodu</dt><dd>{edge.pipeWidth} × {edge.pipeDepth} mm</dd></div></>}
          </dl>
          {!water && show.area && <div className="rw-inlet">
            <div><span>Priama plocha</span><strong>{volume(basin.direct)} m²</strong></div>
            {basin.receivesValley && <div><span>Spoločné úžľabie</span><strong>+ {volume(valleyM2)} m²</strong></div>}
            <div><span>Pri daždi 14 mm za 5 min</span><strong>{basin.receivesValley?'do ':''}{volume(fiveMinuteFlow(basin.upper))} l/s</strong></div>
            {basin.receivesValley && <small>Z07 a Z10 si delia úžľabie. Horný odhad počíta s celou jeho vodou na vybranom vtoku.</small>}
          </div>}
        </div>
        {water?<><fieldset><legend>Vrstvy pozemku</legend>
          {(Object.keys(siteLayers) as (keyof SiteLayers)[]).map(id=><label key={id}><input type="checkbox" checked={site[id]}
            onChange={()=>setSite({...site,[id]:!site[id]})}/>{siteLayers[id]}</label>)}
        </fieldset>
        <section className="rw-rain-test">
          <h2>Koľko vody pritečie?</h2>
          <div className="rw-conditions" role="group" aria-label="Scenár dažďa">
            <button type="button" aria-pressed={!outage} onClick={()=>setOutage(false)}>Len strecha</button>
            <button type="button" aria-pressed={outage} onClick={()=>setOutage(true)}>Výpadok · {noLift.minutes/60} h</button>
          </div>
          {outage?<div className="rw-outage">Dážď {String(noLift.rain).replace('.',',')} mm na strechu a vjazd podľa IO 01. Retencia je na začiatku prázdna. Počas dažďa z nej nič neodteká.</div>:<>
            <label htmlFor="rain-mm">Dážď na strechu <strong>{rain} mm</strong></label>
            <input type="range" id="rain-mm" min="0" max="90" value={rain} onChange={e=>setRain(+e.target.value)}/>
          </>}
          <label htmlFor="rain-an">Naplnenie zásoby pred dažďom <strong>{fullness} %</strong></label>
          <input type="range" id="rain-an" min="0" max="100" step="5" value={fullness} onChange={e=>setFullness(+e.target.value)}/>
          <div className="rw-test-caption">Do retencie <b>{volume(runoff)} m³</b></div>
          <div className="rw-meter" data-overflow={remainingM3<0}><i style={{width:Math.min(100,runoff/buffer.reserve*100)+'%'}}/></div>
          <p aria-live="polite">{remainingM3<0?<b>Chýba {volume(-remainingM3)} m³.</b>:
            <>Voľný objem {volume(remainingM3)} m³.</>} Zo strechy spolu {volume(roofM3)} m³.
            {outage && <> Z vjazdu priamo do retencie {volume(driveM3)} m³. Pred dažďom je v zásobnej nádrži voľných {volume(availableM3)} m³.</>}</p>
          <small>{outage?<>Vjazd je skúšobných 48 m² × 0,7. Aby 14 m³ stačilo, potrebujeme mať pred dažďom voľných aspoň {volume(peakShortfallM3)} m³ v zásobe. Túto rezervu nemožno zaručiť.</>:
            <>Medzi odberom a prepadom je v modeli približne {volume(irrigationCapacityM3)} m³. Počítame s prázdnou RN, bez strát, vjazdu a čerpania počas dažďa.</>}</small>
        </section>
        <Link className="rw-scene" href={scene+'&view=rain-tank'}><Box size={18}/>Nádrž a záhrada v 3D<ArrowUpRight size={16}/></Link>
        <Link className="rw-scene rw-secondary" href={plan+'&view=roof&z='+selected.id}>Späť na strechu<ArrowUpRight size={16}/></Link>
        <details className="rw-method"><summary>Ako čítať návrh</summary>
          <p>F je filter s vyberateľným košom. R a C sú revízie. Vjazd cez V1 s predčistením obchádza zásobu na závlahu. Prerušované vedenia v záhrade sú tlakové.</p>
          <p>Pri plnej AN a započítaní vjazdu podľa IO 01 vychádza pri modelovom odvode 0,04 l/s najviac {volume(withLift.stored)} m³. Vyprázdnenie celej RN pri tomto prietoku by trvalo približne {Math.round(drainHours)} h.</p>
          <p>Bez odvodu vychádza {volume(noLift.stored)} m³ za 72 h. Chýbalo by {volume(peakShortfallM3)} m³. Trvalý prietok do záhona musí potvrdiť vsakovacia skúška.</p>
          <p>Využiteľný objem AN odhadujeme z priemeru a výšky medzi odberom a prepadom. Skutočnú vnútornú geometriu a prevádzkové hladiny potvrdí výrobca.</p>
        </details>
        <p className="rw-note">Retencia 14 m³ predpokladá priebežný odvod. Overiť tri križovania, hĺbky, vztlak, prepad pri poruche a miestny vsak. Bez napojenia na splaškovú sieť.</p></>:<>
        <fieldset><legend>Vrstvy výkresu</legend>
          {(Object.keys(layers) as (keyof Layers)[]).map(id=><label key={id}><input type="checkbox" checked={show[id]}
            onChange={()=>setShow({...show,[id]:!show[id]})}/>{layers[id]}</label>)}
        </fieldset>
        <Link className="rw-scene" href={scene+'&view=roof-edge'}><Box size={18}/>Detail žľabu v 3D<ArrowUpRight size={16}/></Link>
        <Link className="rw-scene rw-secondary" href={scene+'&view=roof-rain'}>Celá strecha v 3D<ArrowUpRight size={16}/></Link>
        <Link className="rw-scene rw-route" href={plan+'&view=rain&z='+selected.id}>{selected.id} až po nádrž<ArrowUpRight size={16}/></Link>
        <p className="rw-note">Prerušovaná čiara vedie k revízii pri dome. Prietok je orientačný podľa dažďa z IO 01. Kapacitu zvodov, prepadov aj tepelný detail musí overiť projektant.</p></>}
      </aside>
    </div>
  </main>;
}
