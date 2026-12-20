'use client';

import { useMemo, useState } from 'react';
import { Box as Cube, Check, DraftingCompass, Footprints, Printer, Ruler } from 'lucide-react';
import Link from '@/app/project-link';
import { ACTIVE_DESIGN, designHref } from '@/lib/twin-design-selection';
import { CORE_CAMERAS, CORE_DOORS, CORE_VIEWS, technicalRoomStudy, type CoreView, type CoreStudy, type CameraView } from '@/lib/archive/technical-room-study';
import { DRX_CONTROL_SERVICE_MM, HEATING_SOURCES } from '@/lib/technical-design';
import { CorePlan, type PlanFocus } from './plan';
import { PassageComparison } from './passage';
import { RoomPreview } from './preview';
import { KITCHEN_DESIGN } from '@/lib/twin-interior';
import air from '@/lib/archive/kitchen-air-r18.json';
import { cm, m2, sizeCm } from './units';

const labels: Record<CoreView, string> = { today: 'Predtým', row: 'V rade', r9: 'Pelety pri stene', wider: 'Kotol pri stene', setback: 'Vzadu 50 cm' };
const original = technicalRoomStudy('today');
const planLabels = { all: 'Celok', tech: 'Technická', bath: 'WC a umývadlá' } as const;
const viewLabels = { overview: 'Nadhľad', entry: 'Od dverí', passage: 'Priechod', service: 'Bojler a vetranie', duct: 'Odťah digestora', kitchen: 'Nad dverami', climate: 'Klimatizácie', bath: 'Kúpeľňa', wc: 'WC' } as const;

function cameraFor(view:CoreView, keepWc:boolean, pose:CameraView):CameraView {
  if ((pose==='duct'||pose==='kitchen') && (view!=='wider'||keepWc)) return 'overview';
  return view==='today' && pose==='climate' ? 'passage' : pose;
}

function AirSummary({ camera, study }: {camera:CameraView; study:CoreStudy}) {
  const {cooling:ac,exhaust}=air;
  const indoor=camera==='kitchen';
  const unit=study.equipment!.condensers;
  const [,y,z]=exhaust.axisMm[4];
  const gap=z-exhaust.terminalHeightMm/2-Math.max(...unit.centerHeightsMm)-unit.heightMm/2;
  const side=study.entry.door;
  return <div aria-live="polite" className="core-facts">
    <div className="core-surface"><div>
      <h2>{indoor?'Obývačka a kuchyňa · 1.03':'Technická miestnosť · 1.07'}</h2>
      <strong>{indoor?'Daikin Stylish':'Odťah digestora'}</strong>
    </div></div>
    <p>{indoor?'Biela jednotka je v osi dverí. Vzduch môže prúdiť pozdĺž miestnosti k obývačke.'
      :'Z hornej skrinky ide rúra cez stenu do technickej miestnosti. Popri rekuperácii sa stočí nad dvere a pokračuje k východnej fasáde.'}</p>
    <dl>{indoor?<>
      <div><dt>Vnútorná jednotka</dt><dd>{ac.model.split(' ').at(-1)}</dd></div>
      <div><dt>Šírka</dt><dd>{cm(ac.widthMm)}</dd></div>
      <div><dt>Výška a hĺbka</dt><dd>{sizeCm(ac.heightMm,ac.depthMm)}</dd></div>
      <div><dt>Spodná hrana</dt><dd>{cm(ac.bottomMm)}</dd></div>
      <div><dt>Nad dverným otvorom</dt><dd>{cm(ac.bottomMm-CORE_DOORS.kitchen.heightMm)}</dd></div>
      <div><dt>Od hornej skrinky</dt><dd>{cm(ac.centerXmm-ac.widthMm/2-KITCHEN_DESIGN.upperExtension.rectMm.x1)}</dd></div>
    </>:<>
      <div><dt>Digestor</dt><dd>{exhaust.model}</dd></div>
      <div><dt>Priemer rúry</dt><dd>{exhaust.diameterMm} mm</dd></div>
      <div><dt>Spád smerom von</dt><dd>{exhaust.axisMm[1][2]-z} mm</dd></div>
      <div><dt>Os výduchu nad podlahou</dt><dd>{cm(z)}</dd></div>
      <div><dt>Od okraja bočných dverí</dt><dd>{cm(y-exhaust.terminalWidthMm/2-side.startYmm-side.widthMm)}</dd></div>
      <div><dt>Nad hornou jednotkou</dt><dd>{cm(gap)}</dd></div>
    </>}</dl>
    <div className="core-warning"><h3>{indoor?'Výber vonkajšej jednotky':'Pred montážou'}</h3>
      <p>{indoor?'Výkon treba overiť pre otvorený priestor so šikmým stropom. Vonkajšia jednotka RXA50B8 je väčšia ako rezerva na fasáde. Treba preveriť konzoly a servisné odstupy.'
        :'Overiť preklad pri bočných dverách a prívod vzduchu pri kúrení. Výduch smeruje od fasády. Dodávateľ musí preveriť, či vonkajšia jednotka nebude nasávať mastné výpary.'}</p>
    </div>
  </div>;
}

function StudySummary({ study }: { study: CoreStudy }) {
  const { gap, portGap, sideCheck, areas, heating, technical, staging, equipment, view, bay } = study;
  const b = heating.boiler;
  const atWall=b.hopper.side==='WEST', neighbour=atWall?'zásobník':'kotol';
  return <div aria-live="polite" className="core-facts">
    <div className="core-surface">
      <div><h2>Technická miestnosť</h2><strong>{m2(areas.technical)}</strong></div>
      <div>{study.shift > 0 && <span>+{m2(areas.technical - original.areas.technical)}</span>}
        <p>{bay ? 'Pri dverách '+cm(technical.x1-technical.x0) : sizeCm(technical.x1-technical.x0,technical.y1-technical.y0)}</p>
      </div>
    </div>
    <p>{view === 'today' ? 'Nádrž stojí v rohu pri kuchyni. Medzi ňou a vstupom ostáva iba úzky pás steny.'
      : <>{atWall?'Kotol je pri fasáde. Medzi ním a nádržou je zásobník peliet. Vývody nádrže smerujú k zásobníku.':'Kotol je medzi nádržou a zásobníkom peliet. Vývody smerujú ku kotlu.'}{' '}
        {sideCheck ? 'Zostava je 50 cm od priečky za kotlom. Zásobník ostáva pri fasáde.'
          : bay ? 'Výklenok pri nádrži zachová pôvodnú veľkosť WC aj polohu umývadla.'
          : view === 'row' ? 'Bez posunu priečky zostáva menej miesta na pripojenie nádrže.'
          : `Vonkajšie dvere sú o ${cm(study.entry.moveMm)} bližšie ku kuchyni. Popri kotle sa dá prejsť rovno.`}</>}</p>
    <dl>
      {bay && <div><dt>Šírka pri nádrži</dt><dd>{cm(technical.x1-bay.x0)}</dd></div>}
      {gap !== null && <div><dt>Od plášťa nádrže po {neighbour}</dt><dd>{cm(gap)}</dd></div>}
      {portGap !== null && <div><dt>Od vývodov po {neighbour}</dt><dd>{cm(portGap)}</dd></div>}
      {staging && <div><dt>Voľná plocha v strede</dt><dd>{sizeCm(staging.x1-staging.x0,staging.y1-staging.y0)}</dd></div>}
      {equipment && <div><dt>Pod závesným bojlerom</dt><dd>{cm(equipment.dhw.bottomMm)}</dd></div>}
      {equipment && <div><dt>Od nádrže po bojler</dt><dd>{cm(equipment.dhw.footprintMm.y0-study.tankRect.y1)}</dd></div>}
      {equipment && <div><dt>Od regulácie po bojler</dt><dd>{cm(equipment.ventilation.controlSideClearanceMm)}</dd></div>}
      {study.passageCheck && <div><dt>Od 60 cm pásu po motor</dt><dd>{cm(study.passageCheck.motorMarginMm)}</dd></div>}
      <div><dt>{atWall ? 'Kotol' : 'Zásobník'} od bočnej steny</dt><dd>{b.sideClearancesMm.east === 1 ? '1 mm' : cm(b.sideClearancesMm.east)}</dd></div>
      <div><dt>Za kotlom</dt><dd>{cm(b.modeledRearClearanceMm)}</dd></div>
      <div><dt>Pred čelom po {view === 'today' ? 'skriňu' : 'stenu'}</dt><dd>{cm(b.frontServiceClearanceMm)}</dd></div>
    </dl>
    <div className="core-warning">
      <h3>Odstupy ešte nevychádzajú</h3>
      <p>{sideCheck
        ? `Pri odstupe 50 cm aj od fasády by vývody zasahovali do kotla o ${cm(sideCheck.overlap)}. Červená čiara v pôdoryse ukazuje, kam by sa posunul bok kotla.`
        : 'Výrobca zakresľuje 50 cm po bokoch aj vzadu a 2 m pred kotlom. Treba preveriť aj prístup k vývodom.'}</p>
      {equipment && equipment.ventilation.controlSideClearanceMm<DRX_CONTROL_SERVICE_MM &&
        <p>Pri regulácii rekuperácie chýba {cm(DRX_CONTROL_SERVICE_MM-equipment.ventilation.controlSideClearanceMm)} do odporúčaných približne {cm(DRX_CONTROL_SERVICE_MM)}. Pred montážou treba vyriešiť prístup na servis.</p>}
    </div>
  </div>;
}

function Details({ study }: { study: CoreStudy }) {
  const { areas, wcApproach, vanity, wcShift, equipment, heating } = study;
  const tank = heating.accumulator;
  return <>
    <section className="core-details" aria-label="Čo sa zmení v miestnostiach">
      <div>
        <span>1.06 · WC</span>
        <h3>{m2(areas.wc)}</h3>
        <p>{wcShift ? 'Umývadlo so zrkadlom je o 15 cm bližšie k dverám. ' : ''}Od vstupnej steny po umývadlo ostáva {cm(wcApproach)}. Misa aj odpad sú na pôvodnom mieste.</p>
      </div>
      <div>
        <span>1.05 · Kúpeľňa</span>
        <h3>{m2(areas.bathroom)}</h3>
        <p>Na skrinke širokej {cm(vanity.x1-vanity.x0)} zostáva 80 cm umývadlo. Práčka a sušička (P + S) majú po 60 × 60 cm. Sprcha aj okno ostávajú bez zmeny.</p>
      </div>
      <div>
        <span>1.07 · {equipment?'Stena za WC':'Pri kuchyni'}</span>
        <h3>{equipment ? 'Bojler a rekuperácia' : 'Nádrž pri dverách'}</h3>
        <p>{equipment ? <>Vedľa nádrže visí <a href={equipment.dhw.source} target="_blank" rel="noreferrer">{equipment.dhw.model}</a> s objemom {equipment.dhw.capacityL} l a prípojkami dole.
          Ďalej ku kuchyni je <a href={equipment.ventilation.source} target="_blank" rel="noreferrer">{equipment.ventilation.model}</a>.
          {equipment.rack && ' Pod ňou je voľne stojaci regál 60 × 28 × 75 cm.'} Podlaha medzi dverami zostáva voľná.</>
          : 'Nádrž je pri kuchyni. Za dverami stojí roletová servisná skriňa.'}</p>
      </div>
    </section>
    <section className="core-review">
      {study.view==='wider' && !study.bay && <>
        <h2>Odťah z kuchyne a klimatizácia</h2>
        <p><a href={air.exhaust.source+'#page=46'} target="_blank" rel="noreferrer">{air.exhaust.model}</a> má samostatný odťah Ø {air.exhaust.diameterMm} mm. V hornej skrinke sa potrubie posunie nabok, aby obišlo vývody rekuperácie. Cez nosnú stenu prejde do technickej miestnosti, kde pokračuje pod stropom nad dverami k východnej fasáde. Na vodorovnej trase klesne o 43 mm. Statik musí potvrdiť oba prestupy vrátane uloženia prekladu pri bočných dverách.</p>
        <p>Výduch smeruje priamo von, jeho spodná hrana je 56 cm nad hornou vonkajšou jednotkou. To je vzdialenosť v modeli. Pred montážou treba vylúčiť nasávanie pár a mastnoty do výmenníka aj späť do domu. Navrhnúť spätnú klapku, izoláciu studenej časti, odvod kondenzátu a prístup na čistenie.</p>
        <p>Pri odťahu treba zabezpečiť náhradný vzduch. Pri súbehu s kachľami alebo kotlom závislým od vzduchu v dome <a href={air.exhaust.source+'#page=9'} target="_blank" rel="noreferrer">Miele uvádza najviac 4 Pa podtlaku</a>. Projektant s kominárom musia navrhnúť prívod a blokovanie odťahu pri nedostatočnom prívode. Súbeh treba overiť meraním.</p>
        <p><a href={air.cooling.source} target="_blank" rel="noreferrer">{air.cooling.model}</a> je v osi dverí zo strany obývačky. Medzi skrinkou a jednotkou je 81 mm. <a href={air.cooling.manual} target="_blank" rel="noreferrer">Montážny návod</a> vyžaduje 50 mm po bokoch, 30 mm hore a voľných 500 mm pod prijímačom. Výkon, dosah prúdu vzduchu, odvod kondenzátu a vhodnú vonkajšiu jednotku treba potvrdiť. Dve jednotky na fasáde sú zatiaľ orientačné. <a href="https://www.daikin.cz/cs_cz/produkty/product.table.html/RXA-B8.html" target="_blank" rel="noreferrer">RXA50B8</a> má šírku 954 mm a výšku 734 mm. Pri zachovaní osí hornej jednotky by zostalo 13 mm po ostenie a 500 mm pod výduchom. <a href="https://www.daikin.eu/content/dam/document-library/Installer-reference-guide/ac/split/rxa-b8/RXA-B8_Installer%20reference%20guide_4PEN766272-7F_English.pdf#page=25" target="_blank" rel="noreferrer">Daikin zakazuje položiť jednu jednotku na druhú.</a> Osadenie na samostatných konzolách musí dodávateľ preveriť.</p>
      </>}
      <h2>Čo preveriť pred montážou</h2>
      {equipment && <>
        <p>Podlaha pod bojlerom zostáva voľná. Na servis treba nechať <a href={equipment.dhw.drawing} target="_blank" rel="noreferrer">aspoň {cm(equipment.dhw.serviceBelowMm)} pod bojlerom</a>. Statik musí preveriť kotvenie oboch zariadení do priečky WC. Od plášťa nádrže po stenu sprchy ostáva {cm(study.tankRect.y0-study.clear.y0)}, po obálku bojlera {cm(equipment.dhw.footprintMm.y0-study.tankRect.y1)}. Dodávateľ musí preveriť montáž izolácie a prístup na servis.{study.heating.boiler.hopper.side==='WEST' && ' Potrubie z nádrže ku kotlu musí obísť zásobník peliet. Trasu určí projektant.'}</p>
        <p>Dvere aj obe klimatizácie na fasáde sú o {cm(study.entry.moveMm)} bližšie ku kuchyni. Medzi otvorom a nosnou stenou ostáva {cm(study.entry.wallReturnMm)} muriva. Statik preverí nadpražie a kotvenie jednotiek, dodávateľ odstupy na prúdenie vzduchu a servis.</p>
        <p>DEFRO uvádza prietok {equipment.ventilation.ratedFlowM3h} m³/h. Štyri vývody smerujú nahor, nad nimi ostáva {cm(equipment.ventilation.headroomMm)}. <a href="https://www.defro.pl/wp-content/uploads/pliki_produktow/rekuperatory/DRX/STANDARD/WSPOLNY/instrukcje/Instrukcja%20obs%C5%82ugi%20-%20DRX_wyd.%2022_grudzie%C5%84%202026.pdf#page=27" target="_blank" rel="noreferrer">Na strane regulácie má byť približne {cm(DRX_CONTROL_SERVICE_MM)}.</a> Od jednotky po stenu kuchyne zostáva {cm(study.clear.y1-equipment.ventilation.footprintMm.y1)}. Projektant preverí prietoky, kondenzát, prašnosť a súbeh s kotlom.</p>
      </>}
      {study.passageCheck && <p>Podávač zostáva v pôvodnej dĺžke. <a href={HEATING_SOURCES.manual+'#page=16'} target="_blank" rel="noreferrer">Návod DEFRO</a> uvádza skrátenie pružnej hadice pri montáži. Musí viesť bez zalomenia so sklonom aspoň 45° k podlahe. To polohu motora nezmení. Úpravu pevného podávača musí potvrdiť výrobca.</p>}
      <p>Posun pridáva šírku. Hĺbka medzi povrchmi je stále {cm(study.clear.y1-study.clear.y0)}.
        Na 50 cm vzadu, teleso 65,6 cm a 2 m vpredu by bolo treba {cm(study.targetDepth)}.
        Chýba {cm(study.depthShortfall)}. Treba preveriť aj otvorenie kotla a prístup k násypke.</p>
      <p>Od osi dymovodu po os vonkajšieho komína je vodorovne {cm(study.flueOffset)}.
        Návod uvádza dĺžku pripojenia najviac 40 až 50 cm. Nakreslené napojenie preto treba prepracovať s dodávateľom kotla a kominárom.</p>
      <p>Nádrž bez izolácie má priemer {cm(tank.transportDiameterWithoutInsulationMm)}. Po otvorení vonkajších dverí zostáva voľných {cm(study.entry.clearWidthMm)}.
        Pred objednaním treba vyriešiť dopravu nádrže, napríklad osadenie pred montážou zárubne, aj jej budúcu výmenu.</p>
      <p>Štúdia slúži na porovnanie priestoru. Vykurovanie, požiarne odstupy, prestup fasádou, rozvody aj polohu priečky musí potvrdiť projektant.</p>
      <p className="core-print-only core-source-note">Podklady DEFRO · <a href={HEATING_SOURCES.boiler}>Firewood Duo Plus 15 kW</a> · <a href={HEATING_SOURCES.accumulator}>DBO-S 800 l</a> · <a href={HEATING_SOURCES.manual+'#page=16'}>Návod, obr. 7 a oddiel 9.5</a></p>
      <div className="core-links">
        <Link href="/archiv/podorys/technicka/bojler">Archív R8 · Bojler v kúte pri kuchyni</Link>
        <a href={HEATING_SOURCES.boiler} target="_blank" rel="noreferrer">DEFRO 15 kW</a>
        <a href={HEATING_SOURCES.accumulator} target="_blank" rel="noreferrer">DBO-S 800 l</a>
        <a href={HEATING_SOURCES.manual+'#page=16'} target="_blank" rel="noreferrer">Návod, obr. 7 a oddiel 9.5</a>
        <Link href={designHref('/podorys', ACTIVE_DESIGN)+'&room=1.07'}>Hlavný pôdorys</Link>
      </div>
    </section>
  </>;
}

function Choice<T extends string>({ choices, value, onChange, label, omit }: {
  choices: Record<T,string>; value: T; onChange: (choice:T) => void; label: string; omit?: T[];
}) {
  return <div className="core-switch" role="group" aria-label={label}>
    {(Object.keys(choices) as T[]).filter(key => !omit?.includes(key)).map(key =>
      <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>{choices[key]}</button>)}
  </div>;
}

export function TechnicalStudy({ initialView, initialRack, initial3D, initialCamera, initialKeepWc, initialPassage }: {
  initialView: CoreView; initialRack: boolean; initial3D: boolean; initialCamera: CameraView; initialKeepWc: boolean; initialPassage: boolean;
}) {
  const [view, setView] = useState(initialView);
  const [rack, setRack] = useState(initialRack);
  const [threeD, setThreeD] = useState(initial3D);
  const [dimensions, setDimensions] = useState(true);
  const [path, setPath] = useState(initialPassage);
  const [focus, setFocus] = useState<PlanFocus>(initialPassage ? 'tech' : 'all');
  const [camera, setCamera] = useState<CameraView>(cameraFor(initialView,initialKeepWc,initialCamera));
  const [open, setOpen] = useState(false);
  const [keepWc, setKeepWc] = useState(initialKeepWc);
  const study = useMemo(() => technicalRoomStudy(view, rack, keepWc), [view, rack, keepWc]);
  const canOpen = camera==='bath';
  const showAir=threeD && view==='wider' && !keepWc && ['duct','kitchen','climate'].includes(camera);
  const hiddenCameras=CORE_CAMERAS.filter(key=>cameraFor(view,keepWc,key)!==key);

  function togglePassage() {
    const url = new URL(window.location.href);
    if (path) url.searchParams.delete('passage'); else url.searchParams.set('passage','1');
    window.history.replaceState(window.history.state,'',url);
    setPath(!path);
  }

  function select(layout: CoreView, shelf: boolean, spatial: boolean, pose: CameraView = camera, full = keepWc) {
    pose=cameraFor(layout,full,pose);
    if (pose!==camera || shelf!==rack || layout!==view || full!==keepWc || !spatial) setOpen(false);
    setView(layout); setRack(shelf); setThreeD(spatial); setCamera(pose); setKeepWc(full);
    const url = new URL(window.location.href);
    if (layout !== 'wider') url.searchParams.set('layout',layout); else url.searchParams.delete('layout');
    url.searchParams.delete('bench');
    if (!shelf) url.searchParams.set('rack','off'); else url.searchParams.delete('rack');
    if (spatial) url.searchParams.set('view','3d'); else url.searchParams.delete('view');
    if (spatial && pose !== 'overview') url.searchParams.set('camera',pose); else url.searchParams.delete('camera');
    if (full) url.searchParams.set('wc','full'); else url.searchParams.delete('wc');
    window.history.replaceState(window.history.state,'',url);
  }
  return <>
    <header className="core-heading">
      <div><h1>{showAir?'Odťah a klimatizácia':'Kotol a zásobník peliet'}</h1><p>Technická miestnosť, WC a kúpeľňa · C / B / B</p></div>
      <button className="core-print" type="button" onClick={() => window.print()}><Printer size={16}/> Vytlačiť pôdorys</button>
    </header>
    <div className="core-board">
      <section className="core-drawing" aria-label="Porovnanie dispozície">
        <div className="core-tools">
          <div className="core-modes" role="group" aria-label="Rozloženie technickej miestnosti">
            {CORE_VIEWS.map(key => <button key={key} aria-pressed={view === key} type="button" onClick={()=>select(key,rack,threeD)}>{labels[key]}</button>)}
          </div>
          <div className="core-format" role="group" aria-label="Zobrazenie">
            <button type="button" aria-pressed={!threeD} onClick={()=>select(view,rack,false)}><DraftingCompass size={17}/>Pôdorys</button>
            <button type="button" aria-pressed={threeD} onClick={()=>select(view,rack,true)}><Cube size={17}/>3D</button>
          </div>
        </div>
        <div className="core-stage">
          {threeD && <RoomPreview study={study} camera={camera} open={open} showPlan={()=>select(view,rack,false)}/>}
          {!threeD && <div className="core-flat core-screen" data-focus={focus}><CorePlan study={study} focus={focus} dimensions={dimensions} path={path}/></div>}
          <div className="core-flat core-print-only"><CorePlan study={study} focus="all" dimensions path={path}/></div>
        </div>
        <p className="core-print-only core-print-note">Modrá plocha patrí obsluhe kotla.{study.heating.storage && ' Okrová plocha patrí skrini.'}
          {study.shift > 0 && ' Prerušovaná zelená čiara označuje pôvodné líce priečky.'}
          {path && ' Zelený pás ukazuje 60 cm pri otvorených dverách.'}</p>
        <div className="core-toolbar">
          {threeD ? <Choice choices={study.equipment ? viewLabels : {...viewLabels,service:'Pri kuchyni'}} label="Pohľad kamery" value={camera} omit={hiddenCameras} onChange={pose=>select(view,rack,true,pose)}/>
            : <Choice choices={planLabels} label="Výrez pôdorysu" value={focus} onChange={setFocus}/>}
          {threeD && canOpen && <button className="core-dims" type="button" aria-pressed={open} onClick={()=>setOpen(!open)}>
            {open?'Zavrieť dvierka':'Otvoriť dvierka'}
          </button>}
          {!threeD && <div className="core-switch">
            {focus !== 'bath' && <button className="core-dims" type="button" onClick={togglePassage} aria-pressed={path}><Footprints size={16}/>Priechod 60 cm</button>}
            <button className="core-dims" type="button" onClick={()=>setDimensions(!dimensions)} aria-pressed={dimensions}><Ruler size={16}/>Kóty</button>
          </div>}
        </div>
        {!threeD && path && focus!=='bath' && (study.passageCheck ? <PassageComparison study={study}/> : <p className="core-caption">Zelený pás má šírku 60 cm pri otvorených dverách.{dimensions && ' Modrá plocha patrí obsluhe kotla.'}{dimensions && study.heating.storage && ' Okrová plocha patrí skrini.'}</p>)}
        {threeD && camera==='overview' && <p className="core-caption">Potiahnutím otočíš model. Kolieskom alebo dvoma prstami ho priblížiš.</p>}
        {threeD && camera==='passage' && <p className="core-caption">Pohľad k vonkajším dverám.{study.passageCheck
          ? ` Pri priamom prechode širokom 60 cm zostáva ${cm(study.passageCheck.motorMarginMm)} k motoru a ${cm(study.passageCheck.burnerMarginMm)} k horáku.`
          : ' Prepni medzi „Pelety pri stene“ a „Kotol pri stene“ a porovnaj miesto pri prahu.'}</p>}
        {threeD && camera==='service' && study.equipment && <p className="core-caption">Na stene za WC visí vedľa nádrže bojler Dražice. Je {cm(study.equipment.dhw.bottomMm)} nad podlahou. Za ním nasleduje rekuperácia DEFRO Air{study.equipment.rack && ' s malým regálom pod ňou'}. {study.view==='wider' && <>Na oboch stranách bojlera je pozdĺž steny {cm(study.equipment.ventilation.controlSideClearanceMm)}.</>}</p>}
        {threeD && camera==='duct' && <p className="core-caption">Od digestora vedie samostatná rúra Ø {air.exhaust.diameterMm} mm cez horné skrinky a stenu. V technickej miestnosti obíde rekuperáciu a ponad dvere pokračuje k fasáde.</p>}
        {threeD && camera==='kitchen' && <p className="core-caption">{air.cooling.model} má šírku {cm(air.cooling.widthMm)}. Spodná hrana je {cm(air.cooling.bottomMm)} nad podlahou, 52 cm nad dverným otvorom. Vzduch smeruje do obývačky.</p>}
        {threeD && camera==='climate' && study.equipment && <p className="core-caption">Dve vonkajšie jednotky na fasáde sú nad sebou.{study.view==='wider' && !study.bay && ' Nad nimi je výduch digestora.'} Spolu s dverami sa posunuli o {cm(study.entry.moveMm)} ku kuchyni.</p>}
        {threeD && open && camera==='bath' && <p className="core-caption">Obe dvierka sa otvárajú do priestoru pred vežou. Umývadlo ostáva prístupné zľava.</p>}
        {view !== 'today' && <div className="core-options">
          {study.shift>0 && <button type="button" className="core-rack" aria-pressed={keepWc} onClick={()=>select(view,rack,threeD,camera,!keepWc)}>
            <span>{keepWc && <Check size={15}/>}</span>Zachovať veľkosť WC
          </button>}
          <button type="button" className="core-rack" aria-pressed={rack} onClick={()=>select(view,!rack,threeD)}>
            <span>{rack && <Check size={15}/>}</span>Malý regál pod rekuperáciou
          </button>
        </div>}
      </section>
      <aside className="core-aside">
        <p className="core-tag">{view === 'today' ? 'Predošlé rozloženie' : view==='wider' && !study.bay ? 'Archív R18 · +15 cm' : view==='r9' && !study.bay ? 'R9 · +15 cm' : study.bay ? 'Výklenok 15 cm · pôvodné WC' : study.shift ? 'Priečka o 15 cm doľava' : 'Bez posunu priečky'}</p>
        <h2 className="core-print-only">{labels[view]}</h2>
        {showAir && <div className="core-screen"><AirSummary camera={camera} study={study}/></div>}
        <div className={showAir?'core-print-only':undefined}><StudySummary study={study} /></div>
      </aside>
    </div>
    <Details study={study}/>
  </>;
}
