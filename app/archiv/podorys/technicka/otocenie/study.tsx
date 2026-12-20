import { Ruler, Tag } from 'lucide-react';
import { base, proposed, room } from '@/lib/archive/boiler-turn-plan';
import { cm, m2, sizeCm } from '../units';
import { TurnPlan } from './plan';

const { gaps, chimneyShift } = proposed;
const { bounds } = room;

export function TurnStudy() {
  return <main className="turn-study">
    <header>
      <div>
        <span className="turn-kicker">Dispozičná štúdia · 2D</span>
        <h1>Technická miestnosť</h1>
      </div>
      <span className="turn-size">1.07 &nbsp; / &nbsp; {m2(room.area)} &nbsp; / &nbsp; {sizeCm(bounds.x1-bounds.x0, bounds.y1-bounds.y0)}</span>
    </header>
    <div className="turn-board">
      <section aria-label="Porovnanie pôdorysov">
        <div className="turn-tools">
          <div role="radiogroup" aria-label="Rozloženie" className="turn-switch">
            <label><input type="radio" name="placement" value="new" defaultChecked/>R21 · teraz</label>
            <label><input type="radio" name="placement" value="r20"/>R20</label>
          </div>
          <label><input type="checkbox" name="names" defaultChecked/><Tag size={15} aria-hidden/>Popisy</label>
          <label><input type="checkbox" name="gaps"/><Ruler size={16} aria-hidden/>Kóty</label>
        </div>
        <TurnPlan draft/>
        <TurnPlan draft={false}/>
      </section>
      <aside aria-label="Rozmery vybraného rozloženia">
        <div data-layout="proposal">
          <span className="turn-kicker">Hlavný návrh · R21</span>
          <h2>Kotol čelom k bojleru</h2>
          <p>Pri dverách je zásobník peliet. Za kotlom vedie dymovod priamo cez fasádu. Komín sa posunul o <b>{cm(chimneyShift)}</b> k dverám na dvor.</p>
          <p>Akumulačná nádrž stojí pri kuchyni. Vývody smerujú šikmo k bojleru, ktorý visí na priečke pri kúpeľni.</p>
          <dl>
            <div><dt>Medzi horákom a bojlerom</dt><dd>{cm(gaps.burnerToHeater)}</dd></div>
            <div><dt>Od zásobníka po ostenie</dt><dd>{cm(gaps.hopperToOpening)}</dd></div>
            <div><dt>Za kotlom pri fasáde</dt><dd>{cm(gaps.bodyToFacade)}</dd></div>
            <div><dt>Medzi kotlom a priečkou sprchy</dt><dd>{cm(gaps.bodyToShower)}</dd></div>
          </dl>
          <small>Zadné hrdlo kotla zaberá {cm(base.flue.stockRearProjectionMm)} z {cm(gaps.bodyToFacade)} po stenu. V osi dymovodu tak ostáva len {gaps.bodyToFacade-base.flue.stockRearProjectionMm} mm po povrch steny.</small>
        </div>
        <div data-layout="r20">
          <span className="turn-kicker">Predchádzajúce rozloženie · R20</span>
          <h2>Kotol čelom ku kuchyni</h2>
          <p>Pri dverách je podávač peliet. Dymovod sa za kotlom stáča doprava k vonkajšiemu komínu.</p>
          <p>Akumulačná nádrž stojí pri sprche. Vývody smerujú k zásobníku peliet. Bojler visí na priečke pri WC.</p>
          <dl>
            <div><dt>Od vývodov po zásobník</dt><dd>{cm(base.accumulator.serviceRectMm.x1-base.accumulator.serviceRectMm.x0)}</dd></div>
            <div><dt>Za kotlom pri sprche</dt><dd>{cm(base.boiler.modeledRearClearanceMm)}</dd></div>
            <div><dt>Medzi bokom kotla a stenou</dt><dd>{cm(base.boiler.modeledSideClearanceMm)}</dd></div>
          </dl>
        </div>
        <small>V oboch rozloženiach sú odstupy kotla menšie ako predpisuje návod. Pred realizáciou treba vyriešiť servis a napojenie komína.</small>
      </aside>
    </div>
  </main>;
}
