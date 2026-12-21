"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Box,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  Columns2,
  Copy,
  Expand,
  Image as ImageIcon,
  LoaderCircle,
  Maximize2,
  Minus,
  Moon,
  MoveHorizontal,
  Plus,
  RotateCcw,
  Ruler,
  Shrink,
  Tv,
  X,
} from "lucide-react";
import Link from "@/app/project-link";
import { ACTIVE_DESIGN, designHref } from "@/lib/twin-design-selection";
import { Details, Elevation } from "./drawing";
import type { Room } from "./room";
import {
  asset,
  base,
  chosen,
  cm,
  comparisonFor,
  descriptions,
  gallery,
  ids,
  keys,
  linkFor,
  numberLabel,
  primaryMetric,
  readSelection,
  readingStudies,
  seatNames,
  seats,
  selectConcept,
  shotFor,
  size,
  tops,
  views,
  type Concept,
  type Seat,
  type Shot,
  type Top,
  type StudyState,
  type View,
} from "./choices";

// Pre-encoded study stills have explicit mobile and desktop sources. The site
// serves both as static assets without an image proxy.
/* eslint-disable @next/next/no-img-element */

function Render({ id, view, tv = false }: { id: Concept; view: Shot; tv?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <div className="ls-problem" role="alert">
        <p>Náhľad sa nepodarilo načítať.</p>
        <button onClick={() => setFailed(false)}>Skúsiť znova</button>
      </div>
    );
  return (
    <img
      className="ls-render"
      src={asset(id, view, false, tv)}
      srcSet={asset(id, view, true, tv) + " 880w, " + asset(id, view, false, tv) + " 1920w"}
      sizes="(max-width: 930px) 100vw, 78vw"
      width="1920"
      height="1200"
      fetchPriority="high"
      onError={() => setFailed(true)}
      alt={
        descriptions[id].title +
        (tv && id === "krajina" ? " · odkrytá TV" : "") +
        " · " +
        (view === "bok" ? "Bočné police pri lavici" : views[view])
      }
      draggable={false}
    />
  );
}

function Orbit({ state, onBack, onRetry }: { state: StudyState; onBack: () => void; onRetry: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [failed, setFailed] = useState(false);
  const { top, seat, tv } = state;
  const view = shotFor(state);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const controller = new AbortController();
    const { signal } = controller;
    let active: Room | undefined;
    const error = () => {
      if (!signal.aborted) setFailed(true);
    };
    import("./room")
      .then((m) => (signal.aborted ? null : m.createRoom(canvas, signal, error)))
      .then((r) => {
        if (!r) return;
        if (signal.aborted) {
          r.dispose();
          return;
        }
        active = r;
        setRoom(r);
      })
      .catch(error);
    return () => {
      controller.abort();
      active?.dispose();
    };
  }, []);
  useEffect(() => room?.setParts(top, seat, tv), [room, top, seat, tv]);
  useEffect(() => room?.reset(view), [room, view]);
  return (
    <>
      <canvas
        ref={ref}
        className="ls-canvas"
        tabIndex={0}
        aria-label="Obývačka v 3D. Ťahaním alebo šípkami meníš pohľad, kolieskom alebo klávesmi plus a mínus približuješ."
      />
      {failed ? (
        <div className="ls-problem" role="alert">
          <strong>3D pohľad sa nepodarilo spustiť.</strong>
          <p>Skontroluj pripojenie a podporu WebGL. Pripravené zábery fungujú aj bez 3D.</p>
          <div>
            <button onClick={onRetry}>Skúsiť znova</button>
            <button onClick={onBack}>Zobraziť návrhy</button>
          </div>
        </div>
      ) : !room ? (
        <div className="ls-pending" role="status">
          <LoaderCircle size={22} /> Načítavam 3D model…
        </div>
      ) : (
        <div className="ls-orbit-tools">
          <button onClick={() => room.zoom(1)} aria-label="Priblížiť" title="Priblížiť">
            <Plus size={19} />
          </button>
          <button onClick={() => room.zoom(-1)} aria-label="Oddialiť" title="Oddialiť">
            <Minus size={19} />
          </button>
          <button onClick={() => room.reset(view)} aria-label="Obnoviť pohľad" title="Obnoviť pohľad">
            <RotateCcw size={17} />
          </button>
        </div>
      )}
    </>
  );
}

type Change = (patch: Partial<StudyState>) => void;
function Selection({ state, change }: { state: StudyState; change: Change }) {
  const { top, seat } = state;
  const combo = chosen(top, seat, state.tv);
  return (
    <div className="ls-controls">
      <p className="ls-label">{combo ? descriptions[combo].title : "Vlastná kombinácia"}</p>
      <h2>Poskladaj si stenu</h2>
      <label>
        Stena a horná časť
        <span className="ls-select">
          <select
            value={top}
            onChange={(e) => change({ top: e.target.value as Top, tv: e.target.value !== "platno" })}
          >
            {keys(tops).map((t) => (
              <option value={t} key={t}>
                {tops[t]}
              </option>
            ))}
          </select>
          <ChevronDown size={16} />
        </span>
      </label>
      <label>
        Okno a výška parapetu
        <span className="ls-select">
          <select value={seat} onChange={(e) => change({ seat: e.target.value as Seat })}>
            {keys(seats).map((s) => (
              <option value={s} key={s}>
                {seatNames[s]}
                {seats[s].sill > 0 && " · " + cm(seats[s].sill / 10)}
              </option>
            ))}
          </select>
          <ChevronDown size={16} />
        </span>
      </label>
      <p className="ls-hint">Ťahaním otočíš pohľad. Kolieskom alebo dvoma prstami si priblížiš detail.</p>
    </div>
  );
}

function Compare({ left, id, view, change }: { left: Concept; id: Concept; view: View; change: Change }) {
  const [split, setSplit] = useState(42);
  return (
    <>
      <div className="ls-before" style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}>
        <Render key={left + view} id={left} view={view} />
      </div>
      <input
        className="ls-range"
        aria-label="Rozdelenie porovnania"
        type="range"
        min="0"
        max="100"
        value={split}
        aria-valuetext={
          descriptions[left].title +
          " " +
          split +
          " %, " +
          descriptions[id].title +
          " " +
          (100 - split) +
          " %"
        }
        onChange={(e) => setSplit(Number(e.target.value))}
      />
      <div className="ls-grip" style={{ left: split + "%" }}>
        <span>
          <MoveHorizontal size={19} />
        </span>
      </div>
      <div className="ls-compare-tools ls-glass">
        <label>
          Vľavo
          <select
            aria-label="Ľavý návrh"
            value={left}
            onChange={(e) => change({ compare: e.target.value as Concept })}
          >
            {ids
              .filter((i) => i !== id)
              .map((i) => (
                <option value={i} key={i}>
                  {descriptions[i].short}
                </option>
              ))}
          </select>
          <ChevronDown size={14} />
        </label>
        <button onClick={() => change({ compare: null })} aria-label="Ukončiť porovnanie">
          <X size={16} />
        </button>
      </div>
      <span className="ls-right-name ls-glass">{descriptions[id].short}</span>
    </>
  );
}

function Share({ href }: { href: string }) {
  const [copied, setCopied] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const clear = useRef<number>(0);
  useEffect(() => () => window.clearTimeout(clear.current), []);
  async function copy() {
    const link = new URL(href, location.origin).href;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(href);
      window.clearTimeout(clear.current);
      clear.current = window.setTimeout(() => setCopied(""), 2400);
    } catch {
      if (!field.current) return;
      field.current.value = link;
      dialog.current?.showModal();
      field.current.select();
    }
  }
  return (
    <>
      <button
        className="ls-share"
        onClick={copy}
        aria-label={copied === href ? "Odkaz skopírovaný" : "Kopírovať odkaz"}
        title="Kopírovať odkaz"
      >
        {copied === href ? <Check size={16} /> : <Copy size={15} />}{" "}
        <span>{copied === href ? "Skopírované" : "Kopírovať odkaz"}</span>
      </button>
      <span className="sr-only" aria-live="polite">
        {copied === href && "Odkaz na zvolený návrh je skopírovaný."}
      </span>
      <dialog ref={dialog} className="ls-copy">
        <div>
          <h2>Odkaz na návrh</h2>
          <button className="ls-icon" aria-label="Zavrieť" onClick={() => dialog.current?.close()}>
            <X size={16} />
          </button>
        </div>
        <input
          ref={field}
          readOnly
          style={{ caretColor: "transparent" }}
          aria-label="Odkaz na návrh"
          onFocus={(e) => e.target.select()}
        />
      </dialog>
    </>
  );
}

function Steps({ index, move }: { index: number; move: (direction: number) => void }) {
  return (
    <div className="ls-steps">
      <button className="ls-icon" aria-label="Predchádzajúci návrh" onClick={() => move(-1)}>
        <ArrowLeft size={17} />
      </button>
      <span>
        {numberLabel(index)} / {numberLabel(ids.length - 1)}
      </span>
      <button className="ls-icon" aria-label="Ďalší návrh" onClick={() => move(1)}>
        <ArrowRight size={17} />
      </button>
    </div>
  );
}

export function LivingStudy({ initial }: { initial: StudyState }) {
  const [state, setState] = useState(initial);
  const { id, view, orbit, top, seat, compare, tv } = state;
  const [expanded, setExpanded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const custom = useRef<Pick<StudyState, "id" | "top" | "seat" | "tv"> | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const index = ids.indexOf(id);
  const current = descriptions[id];
  const shot = shotFor(state);
  const dims = size(seat);
  const [dimension, value] = primaryMetric(seat);
  const matched = orbit ? chosen(top, seat, tv) : id;
  const url = linkFor(state);

  function change(patch: Partial<StudyState>) {
    const value = { ...state, ...patch };
    const next = linkFor(value);
    history.replaceState(history.state, "", next);
    setState(value);
  }
  function show(next: Concept) {
    custom.current = null;
    change(selectConcept(state, next));
  }
  function move(direction: number) {
    show(ids[((matched ? ids.indexOf(matched) : index) + ids.length + direction) % ids.length]);
  }
  function mode(free: boolean) {
    if (free === orbit) return;
    if (free) {
      change({
        orbit: true,
        view: view === "vecer" ? "celok" : view,
        compare: null,
        ...(custom.current?.id === id ? custom.current : {}),
      });
    } else {
      custom.current = matched ? null : { id, top, seat, tv };
      change({ ...selectConcept(state, matched ?? id), orbit: false, compare: null });
    }
  }
  useEffect(() => {
    function pop() {
      setState(readSelection(new URLSearchParams(location.search)));
    }
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    const row = strip.current;
    const active = row?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!row || !active) return;
    function frameActive() {
      if (!row || !active || row.scrollWidth <= row.clientWidth) return;
      const dx = active.getBoundingClientRect().left - row.getBoundingClientRect().left;
      if (dx < 0 || dx + active.offsetWidth > row.clientWidth) {
        row.scrollLeft += dx - (row.clientWidth - active.offsetWidth) / 2;
      }
    }
    const resize = new ResizeObserver(frameActive);
    resize.observe(row);
    frameActive();
    return () => resize.disconnect();
  }, [matched, expanded]);

  const keysForViewer = useEffectEvent((e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (document.querySelector(".ls-study dialog[open]")) return;
    if (e.key === "Escape") {
      if (expanded) setExpanded(false);
      else if (compare) change({ compare: null });
    }
    if (["SELECT", "INPUT", "CANVAS"].includes(tag) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      move(e.key === "ArrowRight" ? 1 : -1);
    }
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => keysForViewer(e);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  return (
    <div className={"ls-study" + (expanded ? " is-expanded" : "")}>
      <header className="ls-header">
        <Link href="/archiv" aria-label="Späť do archívu" className="ls-return">
          <ChevronLeft size={17} />
          Archív
        </Link>
        <span className="ls-rule" />
        <h1>
          Obývačka<span> / Štúdia steny pri terase</span>
        </h1>
        <nav aria-label="Odkazy na návrh">
          <Link href={designHref("/3d", ACTIVE_DESIGN)}>
            Hlavný návrh <ArrowUpRight size={15} />
          </Link>
          <Share href={url} />
        </nav>
      </header>
      <main>
        <div className="ls-layout">
          <div className="ls-mode" role="group" aria-label="Zobrazenie">
            <button aria-pressed={!orbit} onClick={() => mode(false)}>
              <ImageIcon size={16} />
              Návrhy
            </button>
            <button aria-pressed={orbit} onClick={() => mode(true)}>
              <Box size={17} />
              Voľné 3D
            </button>
          </div>
          <section className="ls-scene" aria-label="Pohľad na obývačku">
            <div className="ls-frame">
              {orbit ? (
                <Orbit
                  key={attempt}
                  state={state}
                  onBack={() => mode(false)}
                  onRetry={() => setAttempt((a) => a + 1)}
                />
              ) : (
                <>
                  <Render key={id + shot + tv} id={id} view={shot} tv={tv} />
                  {compare ? (
                    <Compare left={compare} id={id} view={view} change={change} />
                  ) : (
                    <button
                      className="ls-compare ls-glass"
                      onClick={() => change({ compare: comparisonFor(id) })}
                    >
                      <Columns2 size={16} />
                      Porovnať
                    </button>
                  )}
                </>
              )}
              {(orbit || (top === "platno" && !compare && view !== "detail")) && (
                <button
                  type="button"
                  className="ls-blind ls-glass"
                  onClick={() => change({ tv: !tv, view: view === "detail" ? "celok" : view })}
                >
                  {tv ? <ImageIcon size={16} /> : <Tv size={16} />}
                  {tv ? (top === "platno" ? "Spustiť obraz" : "Zakryť TV") : "Odkryť TV"}
                </button>
              )}
              <button
                className="ls-full ls-glass"
                aria-label={expanded ? "Zmenšiť pohľad" : "Zväčšiť pohľad"}
                title={expanded ? "Zmenšiť pohľad" : "Zväčšiť pohľad"}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? <Shrink size={18} /> : <Expand size={18} />}
              </button>
              {expanded && (
                <div className="ls-big-steps ls-glass">
                  <button onClick={() => move(-1)} aria-label="Predchádzajúci návrh">
                    <ArrowLeft size={16} />
                  </button>
                  <span>{matched ? descriptions[matched].title : "Vlastná kombinácia"}</span>
                  <button onClick={() => move(1)} aria-label="Ďalší návrh">
                    <ArrowRight size={16} />
                  </button>
                </div>
              )}
            </div>
            <div className="ls-cameras" role="group" aria-label="Pohľady">
              {gallery
                .filter((v) => !orbit || v !== "vecer")
                .map((v) => (
                  <button key={v} aria-pressed={v === view} onClick={() => change({ view: v })}>
                    {v === "vecer" ? <Moon size={15} /> : v === "celok" ? <Camera size={15} /> : null}
                    {views[v]}
                  </button>
                ))}
            </div>
          </section>
          <section className="ls-inspector" aria-label="Vybraný návrh">
            {orbit ? (
              <Selection state={state} change={change} />
            ) : (
              <div className="ls-copy-block" aria-live="polite">
                <div className="ls-intro">
                  <p className="ls-label">
                    {id === "dnes"
                      ? "Hlavný návrh"
                      : id === "citanie"
                        ? "Odporúčam"
                        : id === "citanie-lamely"
                          ? "Spojenie 05 + 07"
                          : readingStudies.includes(id)
                            ? "Čitateľský kút"
                            : index >= 9
                              ? "Experiment"
                              : dims.height
                                ? "So sedením"
                                : "Sklo po podlahu"}
                  </p>
                  <Steps index={index} move={move} />
                </div>
                <h2>{current.title}</h2>
                <p>{current.idea}</p>
              </div>
            )}
            <div className="ls-metrics">
              <Elevation top={top} seat={seat} tv={tv} />
              <dl>
                <div>
                  <dt>{dimension}</dt>
                  <dd>{cm(value)}</dd>
                </div>
                <div>
                  <dt>{dims.height ? "Výška sedu" : "Výška otvoru"}</dt>
                  <dd>{cm(dims.height || dims.openingHeight)}</dd>
                </div>
                <div>
                  <dt>Šírka niky</dt>
                  <dd>{cm(dims.width)}</dd>
                </div>
              </dl>
            </div>
            {!orbit && <p className="ls-trade">{current.trade}</p>}
            <button className="ls-more" onClick={() => dialog.current?.showModal()}>
              <Ruler size={17} />
              Rozmery a odstupy <ArrowUpRight size={16} />
            </button>
          </section>
        </div>
        <section className="ls-alternatives" aria-label="Prehľad návrhov">
          <div className="ls-film" ref={strip}>
            {ids.map((key, i) => (
              <button
                onClick={() => show(key)}
                aria-pressed={key === matched}
                key={key}
                aria-label={descriptions[key].title}
                title={descriptions[key].title}
              >
                <span className="ls-tile">
                  <img
                    src={base + "/" + key + "-mini.webp"}
                    width="352"
                    height="220"
                    alt=""
                    draggable={false}
                  />
                  {key === matched && (
                    <span className="ls-tick">
                      <Check size={14} strokeWidth={2.6} />
                    </span>
                  )}
                </span>
                <span className="ls-tile-name">
                  <small>{numberLabel(i)}</small>
                  {descriptions[key].short}
                </span>
              </button>
            ))}
          </div>
        </section>
        <footer>
          <span>Dom v Březí · Obývacia izba 1.03</span>
          {!orbit && (
            <a href={asset(id, shot, false, tv)} target="_blank" rel="noreferrer">
              <Maximize2 size={13} />
              Otvoriť záber v plnom rozlíšení
            </a>
          )}
          <span>Štúdia nemení hlavný návrh C / B / B.</span>
        </footer>
      </main>
      <Details top={top} seat={seat} tv={tv} dialog={dialog} />
    </div>
  );
}
