'use client';

import { useState } from 'react';
import { Printer, Route, DraftingCompass, Footprints } from 'lucide-react';
import { hotWaterStudy, chosenMove, previousCornerPlan, moves, type DoorMove, type Support, type WaterStudy } from '@/lib/archive/utility-hot-water';
import { HEATING_SOURCES } from '@/lib/technical-design';
import { CorePlan } from '../plan';
import { cm } from '../units';
import { Elevation, Heater, PreviousHeater, PipePaths } from './drawings';

const r7=previousCornerPlan();
const views={plan:'Pôdorys',pipes:'Potrubia',wall:'Pohľad na stenu'} as const;
const icons = {plan:Footprints,pipes:Route,wall:DraftingCompass};
type View=keyof typeof views;
const mounting={kitchen:'Stena ku kuchyni',east:'Fasádna stena'};
const number=(n:number)=>n.toLocaleString('sk-SK',{maximumFractionDigits:1});
const metres=(mm:number)=>number(Math.round(mm/100)/10)+' m';
const mm=(n:number)=>number(n)+' mm';
const delta=(d:DoorMove)=>d?'+'+cm(d):'Bez posunu';
const manual='https://manualy.dzd.cz/cs/dzd/neprimotopne-zavesne-zasobniky/okh-ntr-dv?download=2818:okh-125-160-ntr-dv-cz-25-11-2026';
const product='https://www.dzd.cz/images/sortiment/okh-ntr-dv/PL_OKH_NTR-DV.pdf';

function Facts({s}:{s:WaterStudy}){
  const kitchen=s.support==='kitchen';
  return <>
    <div className="core-tag">Štúdia · {delta(s.move)} · {mounting[s.support]}</div>
    <div className="core-surface"><div><h2>Od 60 cm pásu po motor</h2><strong>{cm(s.check.motorMarginMm)}</strong></div>
      <div><span>{cm(s.plan.entry.clearWidthMm)}</span><p>Voľný otvor</p></div>
    </div>
    <p>{kitchen?'Pri pohľade z technickej visí bojler napravo od dverí do kuchyne. Čelom smeruje k zásobníku peliet.'
      :'Bojler visí zvnútra na stene s vonkajšími jednotkami. Čelom smeruje k priečke WC.'}</p>
    <dl>
      <div><dt>Murivo od otvoru po kuchyňu</dt><dd>{cm(s.plan.entry.wallReturnMm)}</dd></div>
      <div><dt>Na zavesenie po úpravách*</dt><dd>{mm(s.dhw.widthMm+2*s.side)}</dd></div>
      <div><dt>Na každom boku bojlera*</dt><dd>{mm(s.side)}</dd></div>
      <div><dt>K hrane vonkajšieho otvoru</dt><dd>{mm(s.doorMargin)}</dd></div>
      <div><dt>Od 60 cm pásu k bojleru</dt><dd>{mm(s.clearanceToStrip)}</dd></div>
      <div><dt>Od pásu k horáku</dt><dd>{cm(s.check.burnerMarginMm)}</dd></div>
    </dl>
    <div className="core-warning">
      <h3>{s.move===100?'Na hrane pri ostení':s.move===chosenMove&&kitchen?'Archív · R8':'Preveriť kotvenie'}</h3>
      <p>{kitchen
        ? `Pri hĺbke 54 cm zostane po hranu otvoru ${mm(s.doorMargin)}. Po uvažovanom dokončení ostenia je rezerva v pôdoryse ${mm(s.doorMargin-10)}.`
        : `Šírka plášťa je 52 cm. Na fasáde treba zosúladiť kotvy s konzolami a rozvodmi klimatizácií.`}
        {' '}Pri rozstupe 450 mm vychádza os bližšieho závesu {mm(s.nearestAnchor)} od hrubej hrany {kitchen?'kuchynských':'vonkajších'} dverí.</p>
    </div>
    <small>* Počítame s 10 mm pri stene aj v ostení. Skutočná obložka, montážne tolerancie a poloha kotiev ešte nie sú potvrdené.</small>
  </>;
}

function Comparison({s,choose,baseline}:{s:WaterStudy;choose:(move:DoorMove)=>void;baseline:boolean}){
  return <section className="core-review hw-compare">
    <h2>Čo získame posunom ku kuchyni</h2>
    <p>Každý centimeter navyše pri motore uberie centimeter zo steny pri vonkajších dverách. Na kolmej stene ostáva šírka pre záves rovnaká.</p>
    <table><thead><tr><th>Oproti R7</th><th>Pás po motor</th><th>Stena pri dverách¹</th><th>Boky na fasáde²</th><th>Boky pri kuchyni²</th><th>Čelo po otvor³</th></tr></thead>
      <tbody>{moves.map(m=>{
        const item=hotWaterStudy(m,'kitchen');
        return <tr key={m} data-selected={!baseline&&m===s.move}><th><button onClick={()=>choose(m)}>{delta(m)}</button></th>
          <td data-label="Pás po motor">{cm(item.check.motorMarginMm)}</td><td data-label="Stena pri dverách¹">{mm(item.plan.entry.wallReturnMm)}</td>
          <td data-label="Boky na fasáde²">{mm(item.eastSide)}</td><td data-label="Boky pri kuchyni²">{mm(item.kitchenSide)}</td><td data-label="Čelo po otvor³">{mm(item.doorMargin)}</td></tr>;
      })}</tbody></table>
    <small>¹ Hrubé murivo. ² Na jednej strane vycentrovaného plášťa, po odpočítaní 10 mm na oboch koncoch. ³ Záves na stene ku kuchyni, vzdialenosť po hrubý vonkajší otvor. Pri 10 mm v ostení odčítaj ďalších 10 mm.</small>
  </section>;
}

function Connection({s}:{s:WaterStudy}){
  return <section className="hw-hydronics core-review">
    <div className="core-tag">Technická miestnosť 1.07 · C / B / B</div>
    <h2>Ako sa teplo dostane k bojleru</h2>
    <p>Voda z akumulačnej nádrže odovzdá teplo cez výmenník v bojleri. Pitná voda vo vnútri zásobníka zostáva v samostatnom okruhu.</p>
    <div className="hw-flow" aria-label="Schéma prenosu tepla">
      <strong>DEFRO DBO-S<small>Vykurovacia voda · 800 l</small></strong>
      <div><span>Horná časť → čerpadlo a spätný ventil →</span><span>← Spiatočka z výmenníka do spodnej časti</span></div>
      <strong>Dražice OKH 125 NTR/DV<small>115 l pitnej vody · výmenník 1,45 m²</small></strong>
    </div>
    <div className="hw-columns">
      <section><h3>Dve izolované rúry</h3>
        <p>Od hrdiel otočených ku kotlu viesť dvojicu dolu a v skladbe podlahy nad hotovou nosnou doskou, mimo základní zariadení. Vyústiť pod bojlerom pri stene. Bez vŕtania do dosky a bez neprístupných spojov.</p>
        <p>Pri voľbe „{mounting[s.support]}“ vychádza spolu asi {metres(s.route.horizontal)} v pôdoryse, so zvislými úsekmi asi <b>{metres(s.route.total)}</b>. Ide o odhad oboch vetiev z modelu bez oblúkov, armatúr a hĺbky uloženia. Presné hrdlá určí kúrenár.</p>
        <p>Projektant musí potvrdiť miesto na izoláciu, križovania, prívod studenej vody, rozvod teplej vody a spád odpadu. Ak chýba výška, preveriť inú trasu alebo ponechať bojler pri WC.</p>
      </section>
      <section><h3>Riadenie a letná prevádzka</h3>
        <p>Snímať teplotu hore v akumulácii aj v bojleri. Pri požiadavke na ohrev zapnúť čerpadlo, iba ak je akumulácia dostatočne teplejšia. Vypnúť pri dohriatí alebo pri malom rozdiele teplôt. Overiť túto funkciu konkrétnej regulácie kotla.</p>
        <p>Na ohrev 115 l z 10 na 60 °C treba asi 6,7 kWh. Výrobca udáva 13 minút pri prívode 80 °C a prietoku 720 l/h. Samotný kotol s 15 kW by bez zásoby tepla potreboval ideálne asi 27 minút.</p>
        <p>OKH nemá vlastný elektrický ohrev. V lete treba zabezpečiť dostatočne teplú akumuláciu alebo zvoliť iný zdroj ohrevu vody.</p>
      </section>
    </div>
    <div className="hw-mount"><Elevation study={s}/>
    <div><h3>Čo si dať potvrdiť pred objednávkou</h3>
    <ul>
      <li><b>Statik a montážnik.</b> Plný bojler váži približne 192 kg vrátane vody vo výmenníku. Overiť materiál muriva, záves, oporu, okrajové vzdialenosti a nový preklad. Hĺbka a tvar obložiek sa musia zamerať na stavbe.</li>
      <li><b>Servis.</b> Bojler je vo výške 120 až 225 cm, nad ním ostáva 35 cm. Pod spodným krytom musí zostať minimálne 60 cm prístupných na demontáž, výmenu anódy a obsluhu prípojok.</li>
      <li><b>Voda.</b> Päť spodných hrdiel zahŕňa dve na výmenník, studenú a teplú vodu a prípadnú cirkuláciu. Poistný ventil na studenom vstupe musí zostať prístupný, bez uzáveru medzi ním a bojlerom, s voľným odtokom samospádom.</li>
      <li><b>Kúrenie.</b> Pri 720 l/h má samotný výmenník tlakovú stratu 4,6 kPa. Pri výbere čerpadla prirátať potrubie a armatúry. Navrhnúť filter, uzávery na výmenníku a odvzdušnenie v najvyššom bode. Overiť hygienický ohrev a ochranu pred obarením.</li>
    </ul></div></div>
    <p><b>Rozsah štúdie.</b> V archívnej zostave R8 rekuperácia visí vľavo od vnútorných dverí. Pri regulácii má 40 cm po stenu WC, na opačnej strane 13 mm po otvor. Preveriť obložku a prašnosť. Posun dverí nerieši odstupy kotla ani dĺžku dymovodu. Toto je dispozičný podklad pre projektanta kúrenia a vody.</p>
    <div className="hw-references">
      <a href={HEATING_SOURCES.manual+'#page=20'}>DEFRO · obr. 10 a 11</a>
      <a href={HEATING_SOURCES.accumulator}>DBO-S 800</a>
      <a href="https://www.defro.pl/wp-content/uploads/pliki_produktow/rekuperatory/DRX/STANDARD/WSPOLNY/instrukcje/Instrukcja%20obs%C5%82ugi%20-%20DRX_wyd.18_luty%202024_%20z%20wersj%C4%85%20C.pdf#page=21">DEFRO DRX · § 6.1</a>
      <a href={product}>Dražice · rozmery</a>
      <a href={manual+'#page=5'}>Návod OKH · str. 5 až 9</a>
      <a href="https://www.regulus.cz/download/navody/cz/nn_cz_navod_regulus_bio_55_mix_w-pwm_1f_trs6k_17499.pdf#page=50">Príklad regulácie · § 5.3.6</a>
    </div>
  </section>;
}

export function BoilerCorner(){
  const [move,setMove]=useState<DoorMove>(chosenMove);
  const [support,setSupport]=useState<Support>('kitchen');
  const [view,setView]=useState<View>('plan');
  const [baseline,setBaseline]=useState(false);
  const s=hotWaterStudy(move,support);
  const choose=(m:DoorMove)=>{setBaseline(false);setMove(m);};
  const shown=baseline?r7:s.plan;
  return <>
    <header className="core-heading"><div><h1>Bojler v kúte pri kuchyni</h1>
      <p>Technická 1.07 · C / B / B · Archív R8 a porovnanie s R7</p></div>
      <button className="core-print" onClick={()=>window.print()}><Printer size={16}/> Uložiť PDF</button>
    </header>
    <div className="core-board">
      <section className="core-drawing">
        <div className="core-tools">
          <div className="core-modes" role="group" aria-label="Posun vonkajších dverí od R7">
            <button aria-pressed={baseline} onClick={()=>setBaseline(true)}>Predtým · R7</button>
            {moves.map(m=><button key={m} aria-pressed={!baseline&&m===move} onClick={()=>choose(m)}>{m?delta(m):'Kút · 0 cm'}</button>)}
          </div>
          <div className="core-format" role="group" aria-label="Zobrazenie">
            {(Object.keys(views) as View[]).map(v=>{
              const Icon=icons[v];
              return <button key={v} aria-pressed={baseline?v==='plan':view===v} onClick={()=>{setView(v);if(v!=='plan')setBaseline(false);}}><Icon size={15}/>{views[v]}</button>;
            })}
          </div>
        </div>
        <div className="core-stage">
          <div className="core-flat">
            <div className="hw-map" hidden={!baseline&&view==='wall'}>
              <CorePlan study={shown} dimensions={false} focus="tech" path heater={baseline?<PreviousHeater/>:<Heater study={s}/>}>
                {!baseline&&view==='pipes'?<PipePaths study={s}/>:undefined}
              </CorePlan>
            </div>
            {!baseline&&view==='wall'&&<Elevation study={s}/>}
            <div className="core-print-only hw-print-map">
              <CorePlan study={s.plan} dimensions={false} focus="tech" path heater={<Heater study={s}/>}><PipePaths study={s}/></CorePlan>
            </div>
          </div>
        </div>
        <div className="core-toolbar">
          <span>Zavesenie bojlera</span>
          <div className="core-switch" role="group" aria-label="Zavesenie bojlera">
            {(Object.keys(mounting) as Support[]).map(k=><button key={k} aria-pressed={!baseline&&support===k}
              onClick={()=>{setSupport(k);setBaseline(false);}}>{mounting[k]}</button>)}
          </div>
        </div>
        <p className="core-caption">{!baseline&&view==='pipes'?<> <b className="hw-red">Plná čiara · prívod</b> a <b className="hw-blue">prerušovaná · spiatočka</b> v podlahe. Hrdlá sú schematické.</>:!baseline&&view==='wall'?'Pohľad z miestnosti. Rozvody a armatúry nie sú v pohľade zakreslené.':'Zelenou je vyznačený 60 cm pás po otvorení dverí. Posun sa meria oproti predošlému návrhu R7.'}</p>
        <p className="core-print-note core-print-only">Zelený pás má 60 cm. Červená čiara je prívod, modrá spiatočka. Trasa je orientačná.</p>
      </section>
      <aside className="core-aside core-facts" aria-live="polite">
        {baseline?<div className="core-screen"><div className="core-tag">Predošlé rozloženie · R7</div>
          <div className="core-surface"><div><h2>Od 60 cm pásu po motor</h2><strong>{cm(r7.passageCheck!.motorMarginMm)}</strong></div></div>
          <p>Na priečke s WC visí Dražice OKH 125 NTR/DV. Kút na opačnej strane pri kuchyni je voľný. Otvor má 90 cm, voľný priechod pri otvorenom krídle má 64,8 cm.</p>
          <p>Vyber posun dverí alebo stenu, na ktorú by sa bojler presunul. Pri tlači sa použije posledný návrh kúta.</p></div>:<Facts s={s}/>}
        {baseline&&<div className="core-print-only"><Facts s={s}/></div>}
      </aside>
    </div>
    <Comparison s={s} choose={choose} baseline={baseline}/>
    <div className="core-details">
      <div><span>Archív R8</span><h3>O 5 cm ku kuchyni</h3><p>Na kolmej stene má bojler po bokoch približne 4,5 cm a pri čele zostane po otvor 6,2 cm. Pás na chôdzu minie motor o 11 cm.</p></div>
      <div><span>Pri posune o 10 cm</span><h3>Tesné ostenie</h3><p>Po započítaní povrchov vychádza čelo iba 2 mm od línie ostenia. Dvere sa otvárajú von. Zárubňa je hlbšie v stene. Nejde teda o medzeru medzi krídlom a bojlerom.</p></div>
      <div><span>Na fasáde</span><h3>Dve klimatizácie</h3><p>Posúvajú sa s dverami. Pri +10 cm by bez posunu zasahovali do priemetu otvoru o 5,4 cm. Spoločný posun zachováva 4,6 cm medzeru. Osadenie preverí dodávateľ.</p></div>
    </div>
    <Connection s={s}/>
  </>;
}
