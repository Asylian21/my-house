import type { RefObject } from "react";
import { X, ArrowUpRight } from "lucide-react";
import { size, cm, tops, seatNames, opening, type Top, type Seat } from "./choices";

// Front elevation in millimetres. Keep the 1.85 m opening and the triangular light fixed.
export function Elevation({ top, seat }: { top: Top; seat: Seat }) {
  const edge = opening.head,
    h = top === "dnes" ? 2600 : edge;
  const { sill, deck, pad } = size(seat);
  const ledge = deck * 10;
  const accent = "#ad512c",
    oak = "#d1ac7d",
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
        <rect x="2497" y="0" width="3501" height={h} fill={oak} />
        <path d="M3198 0V2340H5498V0M3198 2340V2600M5498 2340V2600" fill="#e1d3bb" />
        <path d="M2497 860H3198M2497 1720H3198M5498 860H5998M5498 1720H5998" strokeWidth="11" />
        <rect x="3264" y="570" width="2170" height="1220" rx="18" fill="#4a4945" />
        <path d="M3828 506H4868" strokeWidth="59" />
        {top === "dnes" && <path d="M2497 2750H5998" strokeDasharray="78 52" />}
        {top === "lamely" && (
          <>
            <path d="M2497 2750V4500L2997 4850L5998 2750Z" fill={oak} />
            {Array.from({ length: 44 }, (_, i) => (
              <path
                key={i}
                d={"M" + (2514 + i * 78) + " 2750V" + (4850 - Math.abs(2514 + i * 78 - 2997) * 0.701)}
                strokeWidth="17"
              />
            ))}
          </>
        )}
        {(top === "knihy" || top === "dub") && (
          <g>
            <path d="M657 2750V3047H5569L5996 2750Z" fill={top === "dub" ? oak : "#b88057"} stroke={accent} />
            {Array.from({ length: 7 }, (_, i) => (
              <g key={i}>
                <path d={"M" + (659 + i * 693) + " 2750v296"} />
                {top === "knihy" && (
                  <path
                    d={"M" + (755 + i * 693) + " 2778v180m80 -180v215m80 -215v155m80 -155v188"}
                    stroke="#fdf1dd"
                    strokeWidth="62"
                  />
                )}
              </g>
            ))}
          </g>
        )}
        {top === "police" && (
          <g>
            <rect x="2497" y="450" width="701" height="2300" fill="#ae7d55" />
            {Array.from({ length: 6 }, (_, i) => (
              <g key={i}>
                <path d={"M2497 " + (450 + i * 374) + "h701"} strokeWidth="27" />
                <path
                  d={"M2586 " + (462 + i * 374) + "v214m88 -214v257m88 -257v202m88 -202v231"}
                  strokeWidth="58"
                  stroke="#fff1d9"
                />
              </g>
            ))}
            <path d="M660 2778H5920" stroke={accent} strokeWidth="41" />
          </g>
        )}
        {top === "obluk" && (
          <path
            d="M647 2395Q647 2750 1002 2750H2142Q2497 2750 2497 2395V2750H647Z"
            fill="#faf8f3"
            stroke={accent}
          />
        )}
        {ledge > 0 && <rect x="647" y="0" width="1850" height={ledge} fill="#e8d9c6" />}
        {ledge > 0 && <path d={"M647 " + ledge + "H2497"} stroke={accent} strokeWidth={40} />}
        {pad > 0 && (
          <g fill={seat === "salvia" ? "#798064" : accent} stroke="none">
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

export function Details({
  top,
  seat,
  dialog,
}: {
  top: Top;
  seat: Seat;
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
                ...(m.pad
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
        <h3>{m.pad ? "Prečo sed vo výške 45 cm?" : m.height ? "Pevná lavica" : "Sklo po podlahu"}</h3>
        {m.pad ? (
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
        ) : (
          <p>
            {m.height
              ? "Celá doska je vo výške 44 cm. Pri prípadnom čalúnení by bolo vhodné znížiť podklad o hrúbku sedáka."
              : "Pevné presklenie zostáva vysoké 275 cm. Výklenok je voľný a nemení sa spodný detail rámu."}
          </p>
        )}
        <p>
          Meriam od hotovej podlahy. Horná hrana O8 ostáva na 275 cm, trojuholníkové okno sa začína vo výške
          305 cm. Rozmer otvoru zahŕňa rám.{" "}
          {m.height > 0 &&
            "Lavica končí v rovine s čelom TV skrinky a komína. Po najbližšiu hranu stola zostáva 123,5 cm."}
        </p>
        <h3>Pred realizáciou</h3>
        <p>
          {m.pad ? "Prvých 91 cm lavice od komína zostáva bez čalúnenia. " : ""}
          <a
            href="https://www.austroflamm.com/products/Kylie-Xtra-2.0-IT/technical-data/Kylie-Xtra-2.0-Productdatasheet-077101-en.pdf#page=2"
            target="_blank"
            rel="noreferrer"
          >
            Technický list Kylie Xtra <ArrowUpRight size={13} />
          </a>{" "}
          uvádza odstup dP 80 cm od priľahlých horľavých predmetov.{" "}
          {m.pad ? "Tento odstup sa meria od kachlí, 91 cm od komína ho samo osebe nepotvrdzuje. " : ""}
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
