'use client';

import { useMemo, useState } from 'react';
import { Box as Cube, Check, DraftingCompass, Footprints, Printer, Ruler } from 'lucide-react';
import Link from '@/app/project-link';
import { ACTIVE_DESIGN, designHref } from '@/lib/twin-design-selection';
import { CORE_VIEWS, DRAWER_TRAVEL_MM, technicalRoomStudy, type CoreView, type CoreStudy, type CameraView } from '@/lib/archive/technical-room-study';
import { HEATING_SOURCES } from '@/lib/technical-design';
import { CorePlan, type PlanFocus } from './plan';
import { RoomPreview } from './preview';
import { cm, m2, sizeCm } from './units';

const labels: Record<CoreView, string> = { today: 'Dnes', row: 'V rade', wider: 'V rade +15 cm', setback: 'Vzadu 50 cm' };
const original = technicalRoomStudy('today');
const planLabels = { all: 'Celok', tech: 'Technická', bath: 'WC a umývadlá' } as const;
const viewLabels = { overview: 'Nadhľad', entry: 'Od dverí', passage: 'Priechod', desk: 'Kút pri kuchyni', bath: 'Kúpeľňa', wc: 'WC' } as const;

function StudySummary({ study }: { study: CoreStudy }) {
  const { gap, portGap, sideCheck, areas, heating, technical, staging, bench, view, bay } = study;
  const b = heating.boiler;
  return <div aria-live="polite" className="core-facts">
    <div className="core-surface">
      <div><h2>Technická miestnosť</h2><strong>{m2(areas.technical)}</strong></div>
      <div>{study.shift > 0 && <span>+{m2(areas.technical - original.areas.technical)}</span>}
        <p>{bay ? 'Pri dverách '+cm(technical.x1-technical.x0) : sizeCm(technical.x1-technical.x0,technical.y1-technical.y0)}</p>
      </div>
    </div>
    <p>{view === 'today' ? 'Nádrž stojí v rohu pri kuchyni. Medzi ňou a vstupom ostáva iba úzky pás steny.'
      : <>Kotol je medzi nádržou a zásobníkom peliet. Vývody smerujú ku kotlu.{' '}
        {sideCheck ? 'Zostava je 50 cm od priečky za kotlom. Zásobník ostáva pri fasáde.'
          : bay ? 'Výklenok pri nádrži zachová pôvodnú veľkosť WC aj polohu umývadla.'
          : view === 'row' ? 'Bez posunu priečky zostáva menej miesta na pripojenie nádrže.'
          : `Pri vonkajších dverách stojí kratší zásobník. Horák je o ${cm(b.modeledSideClearanceMm-original.heating.boiler.modeledSideClearanceMm)} ďalej od fasády.`}</>}</p>
    <dl>
      {bay && <div><dt>Šírka pri nádrži</dt><dd>{cm(technical.x1-bay.x0)}</dd></div>}
      {gap !== null && <div><dt>Od plášťa nádrže po kotol</dt><dd>{cm(gap)}</dd></div>}
      {portGap !== null && <div><dt>Od vývodov po kotol</dt><dd>{cm(portGap)}</dd></div>}
      {bench && <div><dt>Pracovná doska</dt><dd>{(bench.x1-bench.x0)/10} × 50 cm</dd></div>}
      {staging && <div><dt>Od nádrže po {bench ? 'dosku' : 'stenu'}</dt><dd>{cm(staging.y1-staging.y0)}</dd></div>}
      <div><dt>{view === 'today' ? 'Kotol' : 'Zásobník'} od bočnej steny</dt><dd>{b.sideClearancesMm.east === 1 ? '1 mm' : cm(b.sideClearancesMm.east)}</dd></div>
      <div><dt>Za kotlom</dt><dd>{cm(b.modeledRearClearanceMm)}</dd></div>
      <div><dt>Pred čelom po {view === 'today' ? 'skriňu' : 'stenu'}</dt><dd>{cm(b.frontServiceClearanceMm)}</dd></div>
    </dl>
    <div className="core-warning">
      <h3>Odstupy ešte nevychádzajú</h3>
      <p>{sideCheck
        ? `Pri odstupe 50 cm aj od fasády by vývody zasahovali do kotla o ${cm(sideCheck.overlap)}. Červená čiara v pôdoryse ukazuje, kam by sa posunul bok kotla.`
        : 'Výrobca zakresľuje 50 cm po bokoch aj vzadu a 2 m pred kotlom. Treba preveriť aj prístup k vývodom.'}</p>
    </div>
  </div>;
}

function Details({ study }: { study: CoreStudy }) {
  const { areas, wcApproach, vanity, wcShift, bench, view, heating } = study;
  const tank = heating.accumulator;
  return <>
    <section className="core-details" aria-label="Čo sa zmení v miestnostiach">
      <div>
        <span>1.06 · WC</span>
        <h3>{m2(areas.wc)}</h3>
        <p>{wcShift ? 'Umývadlo so zrkadlom je o 15 cm bližšie k dverám. Pod ním je polica na uteráky. ' : ''}Od vstupnej steny po umývadlo ostáva {cm(wcApproach)}. Misa aj odpad sú na pôvodnom mieste.</p>
      </div>
      <div>
        <span>1.05 · Kúpeľňa</span>
        <h3>{m2(areas.bathroom)}</h3>
        <p>Na skrinke širokej {cm(vanity.x1-vanity.x0)} zostáva 80 cm umývadlo. Práčka a sušička (P + S) majú po 60 × 60 cm. Sprcha aj okno ostávajú bez zmeny.</p>
      </div>
      <div>
        <span>1.07 · Pri kuchyni</span>
        <h3>{bench ? 'Miesto pre domácnosť' : view === 'today' ? 'Nádrž pri dverách' : 'Voľný roh'}</h3>
        <p>{bench ? 'Na keramickú dosku položíš kôš alebo náradie. Dole sú zásuvky a miesto na vedro, hore plytké skrinky so svetlom. Kút necháva dvere voľné.'
          : view === 'today' ? 'Nádrž zaberá miesto, kde by sa dalo pracovať. Pri stene za dverami je plytká servisná skriňa.'
          : 'Pri stene ostáva miesto na manipuláciu s väčšími vecami. Vývody nádrže doň nezasahujú.'}</p>
      </div>
    </section>
    <section className="core-review">
      <h2>Pred rozhodnutím o priečke</h2>
      <p>Posun pridáva šírku. Hĺbka medzi povrchmi je stále {cm(study.clear.y1-study.clear.y0)}.
        Na 50 cm vzadu, teleso 65,6 cm a 2 m vpredu by bolo treba {cm(study.targetDepth)}.
        Aj bez skrine chýba {cm(study.depthShortfall)}. Treba preveriť aj otvorenie kotla a prístup k násypke.</p>
      <p>Od osi dymovodu po os vonkajšieho komína je vodorovne {cm(study.flueOffset)}.
        Návod uvádza dĺžku pripojenia najviac 40 až 50 cm. Nakreslené napojenie preto treba prepracovať s dodávateľom kotla a kominárom.</p>
      <p>Nádrž bez izolácie má priemer {cm(tank.transportDiameterWithoutInsulationMm)}. Model vonkajších dverí dáva po otvorení {cm(tank.transport.clearWidthMm)}.
        Pred objednaním treba vyriešiť dopravu nádrže, napríklad osadenie pred montážou zárubne, aj jej budúcu výmenu.</p>
      <p>Štúdia slúži na porovnanie priestoru. Vykurovanie, požiarne odstupy, prestup fasádou, rozvody aj polohu priečky musí potvrdiť projektant.</p>
      <p className="core-print-only core-source-note">Podklady DEFRO · <a href={HEATING_SOURCES.boiler}>Firewood Duo Plus 15 kW</a> · <a href={HEATING_SOURCES.accumulator}>DBO-S 800 l</a> · <a href={HEATING_SOURCES.manual+'#page=16'}>Návod, obr. 7 a oddiel 9.5</a></p>
      <div className="core-links">
        <a href={HEATING_SOURCES.boiler} target="_blank" rel="noreferrer">DEFRO 15 kW</a>
        <a href={HEATING_SOURCES.accumulator} target="_blank" rel="noreferrer">DBO-S 800 l</a>
        <a href={HEATING_SOURCES.manual+'#page=16'} target="_blank" rel="noreferrer">Návod, obr. 7 a oddiel 9.5</a>
        <Link href={designHref('/podorys', ACTIVE_DESIGN)+'&room=1.07'}>Hlavný pôdorys</Link>
      </div>
    </section>
  </>;
}

function Choice<T extends string>({ choices, value, onChange, label }: {
  choices: Record<T,string>; value: T; onChange: (choice:T) => void; label: string;
}) {
  return <div className="core-switch" role="group" aria-label={label}>
    {(Object.keys(choices) as T[]).map(key =>
      <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>{choices[key]}</button>)}
  </div>;
}

export function TechnicalStudy({ initialView, initialBench, initial3D, initialCamera, initialKeepWc }: {
  initialView: CoreView; initialBench: boolean; initial3D: boolean; initialCamera: CameraView; initialKeepWc: boolean;
}) {
  const [view, setView] = useState(initialView);
  const [bench, setBench] = useState(initialBench);
  const [threeD, setThreeD] = useState(initial3D);
  const [dimensions, setDimensions] = useState(true);
  const [path, setPath] = useState(false);
  const [focus, setFocus] = useState<PlanFocus>('all');
  const [camera, setCamera] = useState<CameraView>(initialCamera);
  const [open, setOpen] = useState(false);
  const [keepWc, setKeepWc] = useState(initialKeepWc);
  const study = useMemo(() => technicalRoomStudy(view, bench, keepWc), [view, bench, keepWc]);
  const canOpen = camera==='bath' || (camera==='desk' && !!study.bench);

  function select(layout: CoreView, desk: boolean, spatial: boolean, pose: CameraView = camera, full = keepWc) {
    if (pose!==camera || desk!==bench || layout!==view || full!==keepWc || !spatial) setOpen(false);
    setView(layout); setBench(desk); setThreeD(spatial); setCamera(pose); setKeepWc(full);
    const url = new URL(window.location.href);
    if (layout !== 'wider') url.searchParams.set('layout',layout); else url.searchParams.delete('layout');
    if (!desk) url.searchParams.set('bench','off'); else url.searchParams.delete('bench');
    if (spatial) url.searchParams.set('view','3d'); else url.searchParams.delete('view');
    if (spatial && pose !== 'overview') url.searchParams.set('camera',pose); else url.searchParams.delete('camera');
    if (full) url.searchParams.set('wc','full'); else url.searchParams.delete('wc');
    window.history.replaceState(window.history.state,'',url);
  }
  return <>
    <header className="core-heading">
      <div><h1>Nádrž vedľa kotla</h1><p>Štúdia troch miestností · C / B / B</p></div>
      <button className="core-print" type="button" onClick={() => window.print()}><Printer size={16}/> Vytlačiť pôdorys</button>
    </header>
    <div className="core-board">
      <section className="core-drawing" aria-label="Porovnanie dispozície">
        <div className="core-tools">
          <div className="core-modes" role="group" aria-label="Rozloženie technickej miestnosti">
            {CORE_VIEWS.map(key => <button key={key} aria-pressed={view === key} type="button" onClick={()=>select(key,bench,threeD)}>{labels[key]}</button>)}
          </div>
          <div className="core-format" role="group" aria-label="Zobrazenie">
            <button type="button" aria-pressed={!threeD} onClick={()=>select(view,bench,false)}><DraftingCompass size={17}/>Pôdorys</button>
            <button type="button" aria-pressed={threeD} onClick={()=>select(view,bench,true)}><Cube size={17}/>3D</button>
          </div>
        </div>
        <div className="core-stage">
          {threeD && <RoomPreview study={study} camera={camera} open={open} showPlan={()=>select(view,bench,false)}/>}
          {!threeD && <div className="core-flat core-screen" data-focus={focus}><CorePlan study={study} focus={focus} dimensions={dimensions} path={path}/></div>}
          <div className="core-flat core-print-only"><CorePlan study={study} focus="all" dimensions path={path}/></div>
        </div>
        <p className="core-print-only core-print-note">Modrá plocha patrí obsluhe kotla, okrová skrini.
          {study.shift > 0 && ' Prerušovaná zelená čiara označuje pôvodné líce priečky.'}
          {path && ' Zelený pás má šírku 60 cm a počíta s otvorenými dverami.'}</p>
        <div className="core-toolbar">
          {threeD ? <Choice choices={viewLabels} label="Pohľad kamery" value={camera} onChange={pose=>select(view,bench,true,pose)}/>
            : <Choice choices={planLabels} label="Výrez pôdorysu" value={focus} onChange={setFocus}/>}
          {threeD && canOpen && <button className="core-dims" type="button" aria-pressed={open} onClick={()=>setOpen(!open)}>
            {camera==='bath' ? (open?'Zavrieť dvierka':'Otvoriť dvierka') : (open?'Zasunúť zásuvku':'Vysunúť zásuvku')}
          </button>}
          {!threeD && <div className="core-switch">
            {focus !== 'bath' && <button className="core-dims" type="button" onClick={()=>setPath(!path)} aria-pressed={path}><Footprints size={16}/>Priechod 60 cm</button>}
            <button className="core-dims" type="button" onClick={()=>setDimensions(!dimensions)} aria-pressed={dimensions}><Ruler size={16}/>Kóty</button>
          </div>}
        </div>
        {!threeD && path && focus!=='bath' && <p className="core-caption">Zelený pás má šírku 60 cm pri otvorených dverách.{dimensions && ' Modrá plocha patrí obsluhe kotla, okrová skrini.'}</p>}
        {threeD && camera==='overview' && <p className="core-caption">Potiahnutím otočíš model. Kolieskom alebo dvoma prstami ho priblížiš.</p>}
        {threeD && camera==='passage' && <p className="core-caption">Pohľad ku vonkajším dverám. Prepni medzi „Dnes“ a „V rade +15 cm“ a porovnaj miesto pri prahu.</p>}
        {threeD && open && camera==='desk' && study.staging && <p className="core-caption">Zásuvka sa vysunie o {cm(DRAWER_TRAVEL_MM)}. Medzi jej čelom a plášťom nádrže ostáva približne {cm(study.staging.y1-study.staging.y0-DRAWER_TRAVEL_MM)}.</p>}
        {threeD && open && camera==='bath' && <p className="core-caption">Obe dvierka sa otvárajú do priestoru pred vežou. Umývadlo ostáva prístupné zľava.</p>}
        {view !== 'today' && <div className="core-options">
          {study.shift>0 && <button type="button" className="core-bench" aria-pressed={keepWc} onClick={()=>select(view,bench,threeD,camera,!keepWc)}>
            <span>{keepWc && <Check size={15}/>}</span>Zachovať veľkosť WC
          </button>}
          <button type="button" className="core-bench" aria-pressed={bench} onClick={()=>select(view,!bench,threeD)}>
            <span>{bench && <Check size={15}/>}</span>Pracovná doska so skrinkami
          </button>
        </div>}
      </section>
      <aside className="core-aside">
        <p className="core-tag">{view === 'today' ? 'Hlavný návrh' : study.bay ? 'Výklenok 15 cm · pôvodné WC' : study.shift ? 'Priečka o 15 cm doľava' : 'Bez posunu priečky'}</p>
        <h2 className="core-print-only">{labels[view]}</h2>
        <StudySummary study={study} />
      </aside>
    </div>
    <Details study={study}/>
  </>;
}
