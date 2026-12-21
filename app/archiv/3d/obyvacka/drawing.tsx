import type { RefObject } from "react";
import { X, ArrowUpRight } from "lucide-react";
import {
  size,
  cm,
  tops,
  seats,
  seatNames,
  opening,
  hasBookcase,
  hasSlats,
  type Top,
  type Seat,
} from "./choices";

const oak = "#d1ac7d";
const kaolin = "#e5d7c4";
const fronts: Partial<Record<Top, string>> = {
  nika: kaolin,
  vlna: "#777f6f",
  platno: "#ae805b",
  polica: kaolin,
  relief: kaolin,
};
const openRows: Partial<Record<Top, number>> = { os: 2, pas: 1, relief: 3 };

// At thumbnail size, use a coarser pitch so the slat gaps stay visible.
function SlatPanel({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  const pitch = width / Math.round(width / 90);
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={oak} />
      <path
        d={`M${x} ${y + height / 2}h${width}`}
        strokeWidth={height}
        strokeDasharray={`22 ${pitch - 22}`}
      />
    </g>
  );
}

// Front elevation in millimetres. Keep the 1.85 m opening and the triangular light fixed.
export function Elevation({ top, seat, tv }: { top: Top; seat: Seat; tv: boolean }) {
  const edge = opening.head,
    h = top === "dnes" ? 2600 : edge;
  const { sill, deck, pad } = size(seat);
  const ledge = sill ? deck * 10 : 0;
  const rows = hasBookcase(top) ? 6 : openRows[top] ?? 0;
  const firstShelf = top === "pas" ? 860 : 450;
  const shelfHeight = hasBookcase(top) ? edge - firstShelf : rows * 374;
  const pitch = top === "relief" ? 132 : 78;
  const ribBase = top === "os" || top === "relief" ? edge + 24 : edge;
  const accent = "#ad512c",
    sky = "#d4e0de";
  return (
    <svg
      className="ls-elevation"
      viewBox="-110 -195 6230 5255"
      aria-label="Pohľad na štítovú stenu z obývačky"
      role="img"
    >
      <g
        transform="translate(0 4850) scale(1 -1)"
        stroke="#5d574e"
        strokeWidth="18"
        strokeLinejoin="round"
        fill="none"
      >
        <path d="M0 0V2750L2997 4850L5998 2750V0Z" fill="#faf8f3" />
        <path d="M647 3050H2497V4346Z" fill={sky} strokeWidth="44" />
        <path d="M647 0V3203" stroke={top === "dnes" ? "#5d574e" : "none"} />
        <rect x="647" y={sill * 10} width="1850" height={edge - sill * 10} fill={sky} strokeWidth="42" />
        <rect x="2497" y="0" width="3501" height={h} fill={fronts[top] ?? oak} />
        <path d="M3198 0V2340H5498V0M3198 2340V2600M5498 2340V2600" fill="#e1d3bb" />
        <path d="M5498 860H5998M5498 1720H5998" strokeWidth="11" />
        {top !== "relief" && (
          <path
            d={top === "os" || top === "pas" ? "M2497 1946H3198" : "M2497 860H3198M2497 1720H3198"}
            strokeWidth="11"
          />
        )}
        <rect x="3264" y="570" width="2170" height="1220" rx="18" fill="#4a4945" />
        <path d="M3828 506H4868" strokeWidth="59" />
        {top === "nika" && (
          <g>
            <path d="M2628 863V1550a220 220 0 0 0 440 0V863Z" fill="#b67c56" />
            <rect x="2778" y="876" width="140" height="248" rx="60" fill="#384e51" />
          </g>
        )}
        {(top === "platno" || !tv) && (
          <g>
            {top === "platno" && <path d="M660 2726H5980" stroke="#8f6041" strokeWidth="63" />}
            <path
              d={top === "platno" ? "M3200 2320H5498V2698H3200Z" : "M3200 2320H5498V2490H3200Z"}
              fill="#ab805c"
            />
            {!tv && (
              <g stroke="none">
                <rect x="3213" y="288" width="2270" height="2032" fill="#ecdcc4" />
                <circle cx="4794" cy="1741" r="278" fill="#ca6036" />
                <path d="M3213 1470L3695 1420L4210 1610L4930 1310L5483 1680V288H3213Z" fill="#cc9d71" />
                <path d="M3213 1140L4140 787L5483 1380V288H3213Z" fill="#7e8b77" />
                <path d="M3213 996L4674 516L5483 736V288H3213Z" fill="#354f48" />
              </g>
            )}
          </g>
        )}
        {top === "vlna" && (
          <g fill={oak} stroke="#8a613c">
            <path d="M665 2750V2896H1920C2930 2896 2810 3434 3470 3434S4140 2960 4750 3080Q5130 3140 5950 2750Z" />
            {[0.3, 0.6].map((k) => (
              <path
                key={k}
                transform={"translate(0 " + 2750 * (1 - k) + ") scale(1 " + k + ")"}
                d="M665 2896H1920C2930 2896 2810 3434 3470 3434S4140 2960 4750 3080Q5130 3140 5950 2750"
                fill="none"
                strokeWidth="38"
              />
            ))}
          </g>
        )}
        {top === "dnes" && <path d="M2497 2750H5998" strokeDasharray="78 52" />}
        {(hasSlats(top) || top === "os" || top === "relief") && (
          <g stroke={top === "relief" ? "#bdb5a8" : undefined}>
            <path
              d={
                top === "os"
                  ? "M2497 2774V4500L2997 4850L3198 4709V2774Z"
                  : "M2497 2750V4500L2997 4850L5998 2750Z"
              }
              fill={top === "relief" ? "#f5f0e9" : oak}
            />
            {Array.from({ length: top === "os" ? 9 : Math.floor(3501 / pitch) }, (_, i) => {
              const x = 2514 + i * pitch;
              const ceiling = 4850 - Math.abs(x - 2997) * 0.701;
              return <path key={i} d={`M${x} ${ribBase}V${ceiling}`} strokeWidth="17" />;
            })}
          </g>
        )}
        {top === "pas" && <SlatPanel x={647} y={edge} width={4851} height={opening.beamTop - edge} />}
        {(top === "ostenie" || top === "polica") && (
          <SlatPanel x={2497} y={18} width={top === "ostenie" ? 273 : 701} height={edge - 18} />
        )}
        {(top === "knihy" || top === "dub" || top === "polica") && (
          <g>
            <path
              d={top === "polica" ? "M647 2750V3050H2497V2750Z" : "M657 2750V3047H5569L5996 2750Z"}
              fill={top === "dub" ? oak : "#b88057"}
              stroke={accent}
            />
            {Array.from({ length: top === "polica" ? 2 : 7 }, (_, i) => (
              <g key={i} transform={`translate(${top === "polica" ? 647 + i * 925 : 659 + i * 693} 2750)`}>
                <path d="M0 0v296" />
                {top !== "dub" && (
                  <path
                    d="M96 28v180m80 -180v215m80 -215v155m80 -155v188"
                    stroke="#fdf1dd"
                    strokeWidth="62"
                  />
                )}
              </g>
            ))}
          </g>
        )}
        {rows > 0 && (
          <g>
            <rect x="2497" y={firstShelf} width="701" height={shelfHeight} fill="#ae7d55" />
            {Array.from({ length: rows }, (_, i) => (
              <g key={i} transform={`translate(2497 ${firstShelf + i * 374})`}>
                <path d="M0 0h701" strokeWidth="27" />
                <path
                  d="M89 12v214m88 -214v257m88 -257v202m88 -202v231"
                  strokeWidth="58"
                  stroke="#fff1d9"
                />
              </g>
            ))}
            {top !== "pas" && <path d="M660 2778H5920" stroke={accent} strokeWidth="41" />}
          </g>
        )}
        {top === "obluk" && (
          <path
            d="M647 2395Q647 2750 1002 2750H2142Q2497 2750 2497 2395V2750H647Z"
            fill="#faf8f3"
            stroke={accent}
          />
        )}
        {seat === "mesiac" && (
          <g>
            <rect x="647" y={ledge} width="1850" height={edge - ledge} fill="#ede1d2" />
            <circle
              cx="1572"
              cy={seats.mesiac.center}
              r={seats.mesiac.diameter / 2}
              fill={sky}
              stroke="#94623c"
              strokeWidth="42"
            />
          </g>
        )}
        {seat === "pult" && (
          <g fill="#e1ceb0">
            <path d="M697 0V719H2447V0M660 720H2484" strokeWidth="43" fill="none" />
            <path d="M1810 0Q1980 144 1810 395H2150Q1980 144 2150 0Z" fill="#986138" />
            <rect x="1775" y="395" width="410" height="55" rx="24" fill={accent} />
            <path d="M2320 742V1040M2186 1040q134 221 268 0Z" fill="#345955" strokeWidth="29" />
          </g>
        )}
        {seat === "kreslo" && (
          <g stroke="#96653f" strokeWidth="33">
            <path d="M1847 2750V1710L1830 1552M2189 2750V1710L2206 1552M2018 270V0" />
            <path d="M2018 1656C1562 1656 1380 264 2018 264S2474 1656 2018 1656Z" fill="#e6c699" />
            <path d="M2018 1656V1000M1770 1420L2018 990L2266 1420M1634 1070L2018 912L2402 1070" />
            <rect x="1714" y="358" width="608" height="598" rx="148" fill="#fff5e3" />
            <rect x="1673" y="355" width="690" height="85" rx="43" fill="#eee2cf" />
            <rect x="1930" y="440" width="320" height="316" rx="78" fill="#7d865f" stroke="none" />
          </g>
        )}
        {ledge > 0 && <rect x="647" y="0" width="1850" height={ledge} fill="#e8d9c6" />}
        {ledge > 0 && <path d={"M647 " + ledge + "H2497"} stroke={accent} strokeWidth={40} />}
        {ledge > 0 && pad > 0 && (
          <g fill={seat === "salvia" ? "#798064" : seat === "mesiac" ? "#425f60" : accent} stroke="none">
            <rect x="1557" y={ledge} width="932" height="70" rx="27" />
            <rect x="2002" y={ledge + 70} width="442" height="328" rx="90" />
          </g>
        )}
        <path d="M301 1390V1630Q301 1740 218 1740" stroke="#35342f" strokeWidth="115" />
        <rect x="8" y="9" width="612" height="1401" fill="#44413c" />
        <rect x="82" y="474" width="449" height="468" rx="90" fill="#252626" stroke="#85755c" />
        <path d="M-104 0H6110" strokeWidth="34" />
      </g>
    </svg>
  );
}

function Section({ seat }: { seat: Seat }) {
  const m = size(seat);
  if (seat === "pult" || seat === "kreslo" || seat === "mesiac") return <FurnitureSection seat={seat} />;
  const floor = 174,
    end = 246;
  const deck = floor - m.deck * 2.35,
    top = floor - m.height * 2.35,
    sill = floor - m.sill * 2.35;
  const curb = seat === "vyska" ? 200 : end;
  return (
    <svg
      viewBox="0 0 324 208"
      className="ls-section"
      role="img"
      aria-label={"Rez pri okne. Sed " + cm(m.height) + ", spodná hrana okna " + cm(m.sill)}
    >
      <g fill="none" stroke="#625c50" strokeWidth="1.1">
        <path d="M31 174H289M246 17V174M261 17V174" />
        <path d={"M246 17V" + sill + "H261V17"} fill="#cbdcd9" />
        <rect x="245" y={sill - 13} width="17" height="13" fill="#464741" />
        {deck < floor && (
          <>
            <path d={"M70 174V" + deck + "H" + curb + "V" + sill + "H262V174Z"} fill="#e5d7c6" />
            <rect x="70" y={deck} width={curb - 70} height="7" fill="#d2c5ad" />
            {m.pad > 0 && (
              <rect x="72" y={top} width={m.depth * 2.35} height={deck - top} rx="5" fill="#c28159" />
            )}
            <path
              d={
                "M63 174H48M55 174V" +
                top +
                "M47 " +
                top +
                "H69M267 174H281M274 174V" +
                sill +
                "M265 " +
                sill +
                "H281"
              }
              stroke="#a44a27"
            />
          </>
        )}
        <path d="M70 181V196M70 189H246M246 181V196" stroke="#a44a27" />
        <path d="M70 173V28" strokeDasharray="3 4" stroke="#bca987" />
      </g>
      <g fill="#70371e" fontSize="11" fontWeight="600" textAnchor="middle">
        {m.height > 0 && (
          <text x="54" y={top - 9}>
            {cm(m.height)}
          </text>
        )}
        <text x="293" y={sill - 8}>
          {cm(m.sill)}
        </text>
        <text x={158} y="203">
          {cm(opening.depth / 10)}
        </text>
      </g>
      <g fill="#766f64" fontSize="10">
        <text x="8" y="18">
          Obývačka
        </text>
        <text x="280" y="18">
          Terasa
        </text>
      </g>
    </svg>
  );
}

// Section through the occupied side, with the full height of the reveal.
function FurnitureSection({ seat }: { seat: "pult" | "kreslo" | "mesiac" }) {
  const m = size(seat);
  const feature =
    seat === "mesiac"
      ? "Ø " + cm(seats.mesiac.diameter / 10)
      : seat === "pult"
        ? cm(seats.pult.counter / 10)
        : "Záves";
  const mark = seat === "mesiac" ? 114 : seat === "pult" ? 160 : 47;
  const level = 210 - m.height * 0.68;
  return (
    <svg
      viewBox="0 0 270 243"
      className="ls-section"
      role="img"
      aria-label={seatNames[seat] + ". Sed vo výške " + cm(m.height)}
    >
      <g
        transform="translate(101 210) scale(.068 -.068)"
        stroke="#61574d"
        fill="none"
        strokeWidth="14"
        strokeLinejoin="round"
      >
        <path d="M-890 0H1420M437 2900V2750H932V2900" fill="#e1d3bb" />
        <path d="M0 0V2750" strokeDasharray="32 40" stroke="#b09b7d" />
        <rect x="742" y={m.sill * 10} width="90" height={2750 - m.sill * 10} fill="#d9e5e4" />
        <rect x="742" y={m.sill * 10} width="90" height="78" fill="#47453d" />
        <rect x="742" y="2672" width="90" height="78" fill="#47453d" />
        {seat === "pult" && (
          <>
            <rect y="702" width="520" height="38" fill="#e5d4bd" />
            <path d="M47 0Q225 212 46 395H413Q229 212 418 0Z" fill="#ac7641" />
            <rect x="27" y="395" width="410" height="55" rx="22" fill="#bf7350" />
          </>
        )}
        {seat === "mesiac" && (
          <>
            <path d="M0 0V390H930V0Z" fill="#e5d4bd" />
            <rect x="12" y="390" width="540" height="60" rx="26" fill="#4a696a" />
            <path d="M574 390V680H712V390ZM574 2750V2340H712V2750Z" fill="#d6b590" />
            <path d="M648 680V2340" stroke="#b16a3b" strokeDasharray="35 50" />
          </>
        )}
        {seat === "kreslo" && (
          <>
            <path d="M517 2750L341 1758L215 1656M341 1758L522 1520M263 315V0" />
            <path d="M42 351Q39 231 286 274C818 368 701 1650 215 1656Z" fill="#ecd7bb" strokeWidth="25" />
            <path d="M339 420Q522 200 534 926L414 969Z" fill="#fff3de" />
            <rect x="17" y="355" width="530" height="85" rx="41" fill="#bd774f" />
          </>
        )}
      </g>
      <g fill="none" stroke="#a44a27">
        <path d={"M93 210H77M85 210V" + level + "M77 " + level + "H101"} />
        <path d="M101 216V230M151.46 216V230M101 223H151.46" />
        <path d={"M" + (seat === "pult" ? 137 : 146) + " " + mark + "H176"} strokeDasharray="2 2" />
      </g>
      <g fill="#70371e" fontSize="11" fontWeight="600">
        <text x="75" y={level + 4} textAnchor="end">
          {cm(m.height)}
        </text>
        <text x="181" y={mark + 4}>
          {feature}
        </text>
        <text x="126" y="239" textAnchor="middle">
          {cm(opening.depth / 10)}
        </text>
      </g>
      <g fill="#766f64" fontSize="10">
        <text x="23" y="24">
          Obývačka
        </text>
        <text x="193" y="24">
          Terasa
        </text>
      </g>
    </svg>
  );
}

export function Details({
  top,
  seat,
  tv,
  dialog,
}: {
  top: Top;
  seat: Seat;
  tv: boolean;
  dialog: RefObject<HTMLDialogElement | null>;
}) {
  const m = size(seat);
  return (
    <dialog ref={dialog} className="ls-details" aria-labelledby="study-dimensions">
      <div className="ls-details-head">
        <div>
          <p className="ls-label">Obývačka 1.03 · orientačné rozmery</p>
          <h2 id="study-dimensions">Rez pri okne</h2>
        </div>
        <button
          type="button"
          className="ls-icon"
          onClick={() => dialog.current?.close()}
          aria-label="Zavrieť rozmery"
        >
          <X size={20} />
        </button>
      </div>
      <div className="ls-details-content">
        <div className="ls-cut">
          <Section seat={seat} />
          <div>
            <h3>{seatNames[seat]}</h3>
            <p>{tops[top]}</p>
            <dl>
              {[
                ["Šírka výklenku", cm(m.width)],
                ["Hĺbka po rám", cm(opening.depth / 10)],
                ["Otvor O8", cm(m.width) + " × " + cm(m.openingHeight)],
                ["Spodná hrana okna", cm(m.sill)],
                ...(seat === "mesiac" ? [["Priemer priehľadu", cm(seats.mesiac.diameter / 10)]] : []),
                ...(seat === "pult"
                  ? [
                      ["Výška pultu", cm(seats.pult.counter / 10)],
                      ["Hĺbka dosky", cm(seats.pult.worktopDepth / 10)],
                      ["Priemer taburetky", cm(m.depth)],
                    ]
                  : []),
                ...(seat === "kreslo" ? [["Šírka koša", cm(seats.kreslo.basketWidth / 10)]] : []),
                ...(m.pad && seat !== "pult"
                  ? [
                      ["Šírka sedáka", cm(m.softWidth)],
                      ["Hĺbka sedáka", cm(m.depth)],
                    ]
                  : []),
                ...(m.height ? [["Hotový sed", cm(m.height)]] : []),
              ].map(([tag, n]) => (
                <div key={tag}>
                  <dt>{tag}</dt>
                  <dd>{n}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        {(top === "platno" || !tv) && (
          <>
            <h3>TV za obrazom</h3>
            <p>
              Plátno široké 227 cm sa navíja do skrinky nad TV. Pred výrobou treba vyriešiť bočné vedenie,
              servis, vetranie TV a voľný priestor pred zvukovou lištou.
            </p>
          </>
        )}
        {seat === "mesiac" && (
          <>
            <h3>Kruh pred sklom</h3>
            <p>
              Stred kruhu je 151 cm nad podlahou, spodný okraj 68 cm. Vnútorná clona zakryje rohy skla. Na
              čistenie treba prístup za clonu aj k podsvieteniu.
            </p>
          </>
        )}
        {seat === "kreslo" ? (
          <>
            <h3>Dvojbodový záves</h3>
            <p>
              V pokojovej polohe má výplet v modeli približne 13 cm ku sklu a len 5 cm k pravej skrinke.
              Statik musí preveriť záves, dynamické zaťaženie aj spodné zaistenie. Pohyb treba obmedziť tak,
              aby sa kreslo ani pri zaťažení nedotklo skla a kachlí.
            </p>
          </>
        ) : seat === "pult" ? (
          <>
            <h3>Miesto na kávu</h3>
            <p>
              Doska stojí na dvoch samostatných bočniciach. Taburetka sa zmestí pod pult. Pri sedení ju treba
              vysunúť do priechodu medzi oknom a jedálenským stolom.
            </p>
          </>
        ) : m.pad ? (
          <>
            <h3>Prečo sed vo výške 45 cm?</h3>
            <p>
              Na {cm(m.deck)} vysokom základe leží {cm(m.pad)} sedák. Oproti sedačke v obývačke je sed o 2 cm
              vyššie.{" "}
              {seat === "vyska"
                ? "Múrik stúpne na 50 cm až za sedákom. "
                : "Vankúše v zadnej časti skrátia hĺbku pri klasickom sedení. "}
              Výška vychádza aj z{" "}
              <a
                href="https://www.thisoldhouse.com/furniture/all-about-window-seats"
                target="_blank"
                rel="noreferrer"
              >
                odporúčaní pre sedenie pri okne <ArrowUpRight size={13} />
              </a>
              .
            </p>
          </>
        ) : (
          <>
            <h3>{m.height ? "Pevná lavica" : "Sklo po podlahu"}</h3>
            <p>
              {m.height
                ? "Celá doska je vo výške 44 cm. Pri prípadnom čalúnení by bolo vhodné znížiť podklad o hrúbku sedáka."
                : "Pevné presklenie zostáva vysoké 275 cm. Výklenok je voľný a nemení sa spodný detail rámu."}
            </p>
          </>
        )}
        <p>
          Meriam od hotovej podlahy. Horná hrana O8 ostáva na 275 cm, trojuholníkové okno sa začína vo výške
          305 cm. Rozmer otvoru zahŕňa rám.{" "}
          {m.bench &&
            "Lavica končí v rovine s čelom TV skrinky a komína. Po najbližšiu hranu stola zostáva 123,5 cm."}
        </p>
        <h3>Pred realizáciou</h3>
        <p>
          {m.pad && m.bench ? "Prvých 91 cm lavice od komína zostáva bez čalúnenia. " : ""}
          <a
            href="https://www.austroflamm.com/products/Kylie-Xtra-2.0-IT/technical-data/Kylie-Xtra-2.0-Productdatasheet-077101-en.pdf#page=2"
            target="_blank"
            rel="noreferrer"
          >
            Technický list Kylie Xtra <ArrowUpRight size={13} />
          </a>{" "}
          uvádza odstup dP 80 cm od priľahlých horľavých predmetov.{" "}
          {m.pad && m.bench
            ? "Tento odstup sa meria od kachlí, 91 cm od komína ho samo osebe nepotvrdzuje. "
            : ""}
          Kachliar musí posúdiť skutočné odstupy aj sálanie na sklo, nábytok a miesto na sedenie.
        </p>
        <p>
          Projektant musí preveriť nosnosť, samostatné kotvenie mimo komína, bezpečnostné sklo a napojenie
          rámu na izoláciu. Ide o priestorovú štúdiu. Svetlo a zeleň v záberoch sú ilustračné.
        </p>
      </div>
    </dialog>
  );
}
