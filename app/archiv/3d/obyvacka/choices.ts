import { ACTIVE_DESIGN, designHref } from "../../../../lib/twin-design-selection";
import geometry from "./geometry.json";

export const { concepts, seats, opening } = geometry;
export type Concept = keyof typeof concepts;
export type Seat = keyof typeof seats;
export const tops = {
  dnes: "Pôvodné ukončenie",
  rovina: "Rovná omietka",
  dub: "Dubové skrinky",
  knihy: "Horná knižnica",
  police: "Svetlo a bočné police",
  obluk: "Oblé ostenie",
  lamely: "Dubové lamely",
  nika: "Svetlá stena s nikou",
  platno: "Obraz pred televízorom",
  vlna: "Drevená vlna",
  "police-lamely": "Knižnica a lamely v štíte",
  os: "Lamely nad dvoma policami",
  pas: "Lamelový pás a jedna nika",
  ostenie: "Knižnica otočená k lavici",
  polica: "Knižnica len nad oknom",
  relief: "Svetlé lamely a tri police",
} as const;
export type Top = keyof typeof tops;
export const hasBookcase = (top: Top) => top === "police" || top === "police-lamely";
export const hasSlats = (top: Top) => top === "lamely" || top === "police-lamely";
export const seatNames: Record<Seat, string> = {
  sklo: "Sklo po podlahu",
  kamen: "Kameň bez čalúnenia",
  lan: "Ľanový sedák",
  vyska: "Vyšší parapet",
  salvia: "Šalviový sedák",
  mesiac: "Kruhová clona a lavica",
  pult: "Pult s taburetkou",
  kreslo: "Závesné kreslo",
};

export const views = {
  celok: "Z kuchyne",
  stit: "Celý štít",
  pohovka: "Zo sedačky",
  detail: "Pri okne",
  vecer: "Večer",
};
export type View = keyof typeof views;
export type Shot = View | "bok";
// A side view reveals the books. Always match cameras on both sides of the comparison slider.
export function shotFor({ top, view, compare }: StudyState): Shot {
  return top === "ostenie" && view === "detail" && !compare ? "bok" : view;
}
export const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];
export const ids = keys(concepts);
export const gallery = keys(views);
export const base = "/studie/obyvacka";
export function asset(id: Concept, view: Shot, small = false, tv = false) {
  const design = concepts[id];
  const extension = "format" in design ? design.format : "webp";
  const name = id + "-" + view + (tv && design.top === "platno" ? "-tv" : "") + (small ? "-m" : "");
  return base + "/" + name + "." + extension;
}
export const numberLabel = (index: number) => String(index).padStart(2, "0");

export const descriptions: Record<Concept, { title: string; short: string; idea: string; trade: string }> = {
  dnes: {
    title: "Dnešný stav",
    short: "Dnes",
    idea: "Čelo komína a TV skrinka už lícujú. Nad nimi zostáva stena odsadená dozadu a skrinka končí 15 cm pod hornou hranou okna.",
    trade: "Cez pevné sklo vidíš terasu až po podlahu. Pohľad však prerušia tri rôzne hrany.",
  },
  linia: {
    title: "Jedna línia",
    short: "Jedna línia",
    idea: "Skrinka dorastie po hornú hranu okna. Svetlá omietka nad nimi sa vysunie po čelo komína a plynulo pokračuje do štítu.",
    trade: "Najčistejšie riešenie s celým výhľadom. Horné okno dostane hlbšie ostenie.",
  },
  skrinky: {
    title: "Dubový pás",
    short: "Skrinky",
    idea: "Plytké uzavreté skrinky prepoja okno s TV zostavou. Dub sa vpravo prispôsobí sklonu stropu a nad sklom skryje svetlo.",
    trade: "Hodí sa na sezónne veci. Na prístup k hornému radu vo výške 275 cm treba schodíky.",
  },
  galeria: {
    title: "Knižná galéria",
    short: "Galéria",
    idea: "Otvorená dubová polica vedie ponad okno aj televízor. Medzi knihami zostáva miesto na keramiku, aby pás nepôsobil ťažko.",
    trade: "Horná polica sa hodí na menšie knihy a predmety, po ktorých siahaš len občas.",
  },
  lavica: {
    title: "Kamenná lavica",
    short: "Kameň",
    idea: "Minerálna doska premostí celý priestor od komína po TV. Hore stačí rovná biela plocha. Vynikne tak samotný tvar okna.",
    trade: "Na krátke posedenie alebo ako široký parapet. Na dlhšie čítanie bude tvrdá a bez opierky.",
  },
  citanie: {
    title: "Čitateľské okno",
    short: "Čítanie",
    idea: "Tenká línia svetla spojí komín so skrinkou. Knihy sú priamo pri sedadle a horná časť steny nechá vyniknúť trojuholníkové okno.",
    trade: "Knihu vezmeš zo sedu. Pri TV ubudne časť uzavretého úložného priestoru.",
  },
  obluk: {
    title: "Mäkké rohy",
    short: "Oblúk",
    idea: "Dva oblúky zjemnia prechod medzi komínom a skrinkou. Za sedadlom vznikne vyšší parapet, na ktorý sa dá odložiť šálka.",
    trade: "Parapet má 50 cm, sed zostane na 45 cm. Zaoblenie je len v ostení, sklo ostáva rovné.",
  },
  stit: {
    title: "Dubový štít",
    short: "Lamely",
    idea: "Zvislé lamely vytiahnu TV stenu až po strechu. Rovnaký rytmus pokračuje pri okne a pod sedákom sa zopakuje drevo.",
    trade: "Šalviový sedák nadviaže na záhradu. Drevo v celej výške bude najvýraznejším prvkom miestnosti.",
  },
  klub: {
    title: "Knižnica s lavicou",
    short: "Knižnica",
    idea: "Horná galéria a plná lavica vytvoria okolo okna rám. Na strane pri TV je mäkké operadlo, za ním zostáva parapet na drobnosti.",
    trade: "Najútulnejšia uzavretá nika. Zároveň je tu najviac vecí nad hlavou a menej skla pri podlahe.",
  },
  mesiac: {
    title: "Mesačné okno",
    short: "Mesiac",
    idea: "V kruhu nad lavicou vidíš koruny stromov. Večer rám jemne svieti a jeho oblúk sa opakuje vo výklenku na keramiku.",
    trade: "Sklo ostáva obdĺžnikové. Clonu treba pri umývaní otvoriť a do izby prenikne menej svetla.",
  },
  krajina: {
    title: "Krajina na plátne",
    short: "Krajina",
    idea: "Cez deň visí pred TV obraz, večer sa zroluje do skrinky. Pod oknom máš pult na kávu, zápisník a chvíľu pre seba.",
    trade: "Pohľad do záhrady zostane otvorený aj pod pultom. Vysunutá taburetka zúži priechod pri stole.",
  },
  hniezdo: {
    title: "Hniezdo pri okne",
    short: "Hniezdo",
    idea: "Drevená vlna vedie od komína ponad výplet kresla až do štítu. Pod ňou máš miesto na čítanie s výhľadom do záhrady.",
    trade: "Sklo siaha po zem. Kreslo potrebuje nosný záves a spodné zaistenie, ktoré obmedzí pohyb ku sklu.",
  },
  "citanie-lamely": {
    title: "Čítanie + lamely",
    short: "Čítanie +",
    idea: "Z lavice dosiahneš na knihy. Nad svetelnou líniou stúpajú dubové lamely až po šikmý strop. Trojuholníkové okno zostáva celé voľné.",
    trade: "Dub nad knižnicou a TV zútulní izbu. Štít bude výraznejší než pri bielej omietke v návrhu 05.",
  },
  os: {
    title: "Dubová os",
    short: "Os",
    idea: "Lamely stúpajú k hrebeňu len nad skrinkou širokou 70 cm. Pri sedadle zostávajú dve police, nad televízorom hladká omietka.",
    trade: "Na obľúbené knihy dosiahneš z lavice. Zvyšok zbierky sa schová za dubové dvierka.",
  },
  pas: {
    title: "Pás nad oknom",
    short: "Pás",
    idea: "Nízky pás dubových lamiel spája okno s TV v jednej línii. V skrinke zostáva otvorená jediná polica vo výške 86 cm.",
    trade: "Vrchol štítu zostane voľný. Na otvorenú policu sa zmestí len menší výber kníh.",
  },
  ostenie: {
    title: "Knihy zboku",
    short: "Zboku",
    idea: "Dve police smerujú k lavici. Z pohovky vidíš len úzky pruh lamiel a dubové dvierka. Knihy uvidíš v pohľade Pri okne.",
    trade: "Knihy máš pri ramene. Vankúš pri skrinke bude treba pri vyberaní spodnej knihy odsunúť.",
  },
  polica: {
    title: "Polica nad oknom",
    short: "Polica",
    idea: "Knihy lemujú len horný okraj okna. Dubové lamely na dvierkach spájajú policu s lavicou a svetlé skrinky ustupujú do pozadia.",
    trade: "Knihy sú vo výške takmer 2,8 m. Polica sa hodí na zbierku, po ktorej siahaš len občas.",
  },
  relief: {
    title: "Jemný reliéf",
    short: "Reliéf",
    idea: "Lamely majú farbu steny a väčšie rozstupy. Večer ich zvýrazní svetlo zdola. Dub ostáva iba v troch otvorených policiach pri lavici.",
    trade: "Svetlá zostava nechá vyniknúť výhľad do záhrady. V šikmom svetle bude na štíte vidieť viac tieňov.",
  },
};

export const readingStudies: readonly Concept[] = ["os", "pas", "ostenie", "polica", "relief"];
export function comparisonFor(id: Concept): Concept {
  if (id === "dnes" || id === "citanie-lamely") return "citanie";
  return readingStudies.includes(id) ? "citanie-lamely" : "dnes";
}

export type StudyState = {
  id: Concept;
  view: View;
  compare: Concept | null;
  orbit: boolean;
  tv: boolean;
  top: Top;
  seat: Seat;
};

export const studyHref = designHref("/3d", ACTIVE_DESIGN, true).replace("/3d?", "/3d/obyvacka?");

export function spec(id: Concept) {
  const { top, seat } = concepts[id];
  return { top: top as Top, seat: seat as Seat };
}

export const chosen = (top: Top, seat: Seat, tv = true) =>
  !tv && top !== "platno"
    ? undefined
    : ids.find((key) => concepts[key].top === top && concepts[key].seat === seat);

export function primaryMetric(seat: Seat): [string, number] {
  switch (seat) {
    case "mesiac":
      return ["Priemer kruhu", seats.mesiac.diameter / 10];
    case "pult":
      return ["Výška pultu", seats.pult.counter / 10];
    case "kreslo":
      return ["Šírka koša", seats.kreslo.basketWidth / 10];
    default:
      return ["Parapet", seats[seat].sill / 10];
  }
}

export function readSelection(query: URLSearchParams): StudyState {
  const id = ids.find((i) => i === query.get("navrh")) ?? "citanie";
  const view = gallery.find((v) => v === query.get("pohlad")) ?? "celok";
  const orbit = query.get("rezim") === "3d";
  const compare = (!orbit && ids.find((i) => i === query.get("s") && i !== id)) || null;
  const preset = spec(id);
  const top = orbit ? (keys(tops).find((t) => t === query.get("vrch")) ?? preset.top) : preset.top;
  const seat = orbit ? (keys(seats).find((s) => s === query.get("okno")) ?? preset.seat) : preset.seat;
  const tv = top === "platno" ? query.get("tv") === "1" : !orbit || query.get("tv") !== "0";
  return { id, view: orbit && view === "vecer" ? "celok" : view, compare, orbit, tv, top, seat };
}

export function linkFor(s: StudyState) {
  const p = new URLSearchParams({ navrh: s.id });
  if (s.view !== "celok") p.set("pohlad", s.view);
  if (s.orbit) {
    p.set("rezim", "3d");
    p.set("vrch", s.top);
    p.set("okno", s.seat);
  } else if (s.compare && s.compare !== s.id) p.set("s", s.compare);
  if (s.tv && s.top === "platno") p.set("tv", "1");
  if (!s.tv && s.orbit && s.top !== "platno") p.set("tv", "0");
  return studyHref + "&" + p;
}

export function selectConcept(s: StudyState, id: Concept): StudyState {
  const preset = spec(id);
  const tv = preset.top !== "platno" || (s.top === "platno" && s.tv);
  return { ...s, id, ...preset, tv, compare: s.compare === id ? s.id : s.compare };
}

export function size(seat: Seat) {
  const { sill, deck, pad, depth } = seats[seat];
  return {
    height: (deck + pad) / 10,
    deck: deck / 10,
    pad: pad / 10,
    sill: sill / 10,
    depth: depth / 10,
    openingHeight: (opening.head - sill) / 10,
    width: opening.width / 10,
    softWidth:
      (seat === "pult"
        ? depth
        : seat === "kreslo"
          ? seats.kreslo.seatWidth
          : opening.width - opening.end - 8) / 10,
    bench: sill > 0,
  };
}
export const cm = (n: number) => String(n).replace(".", ",") + " cm";
