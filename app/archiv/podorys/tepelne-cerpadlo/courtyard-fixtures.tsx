import { useId } from 'react';
import { COURTYARD_STUDY } from '@/lib/archive/heat-pump-courtyard-study';
import { CROSSWISE_SHOWER_STUDY } from '@/lib/archive/heat-pump-crosswise-shower-study';
import { NICHE_SERVICE_WALL_STUDY } from '@/lib/archive/heat-pump-niche-study';
import { RECESSED_TANK_STUDY } from '@/lib/archive/heat-pump-recessed-tank-study';
import { RECTANGULAR_BATH_STUDY } from '@/lib/archive/heat-pump-rectangular-bath-study';
import { COMPACT_SERVICE_WALL_STUDY, SERVICE_WALL_STUDY } from '@/lib/archive/heat-pump-service-wall-study';
import { numberSk } from '@/lib/plan-documentation';
import type { RectMm } from '@/lib/twin-interior';
import { Box, Label } from '@/app/koncept-2d/plan-svg';

const ink = '#587478';
const studies = {
  courtyard: COURTYARD_STUDY, serviceWall: SERVICE_WALL_STUDY, compact: COMPACT_SERVICE_WALL_STUDY,
  niche: NICHE_SERVICE_WALL_STUDY, rectangle: RECTANGULAR_BATH_STUDY, tankBay: RECESSED_TANK_STUDY,
  crossShower: CROSSWISE_SHOWER_STUDY,
};
type Variant = keyof typeof studies;

function WallBasin({ footprint, compact = false, north = false, labelled = false, bowlCenter, bowlWidthMm, labelSizeMm }: {
  footprint: RectMm; compact?: boolean; north?: boolean; labelled?: boolean;
  bowlCenter?: { x: number; y: number }; bowlWidthMm?: number; labelSizeMm?: number;
}) {
  const { x0, x1, y0, y1 } = footprint;
  const width = x1 - x0;
  const depth = y1 - y0;
  const cx = bowlCenter?.x ?? (x0 + x1) / 2;
  const bowlWidth = bowlWidthMm ?? (compact ? width - 54 : 485);
  const bowlDepth = bowlCenter ? Math.min(340, depth - 145) : depth - (compact ? 80 : 150);
  const bowlY = bowlCenter ? -bowlCenter.y - bowlDepth / 2 : -y1 + (compact ? 25 : north ? 95 : 55);
  const back = north ? -y1 : -y0;
  const towardRoom = north ? 1 : -1;
  const tapY = bowlCenter ? bowlY - 45 : back + towardRoom * (compact ? 22 : 43);
  return <g data-study={compact ? 'wc-handbasin' : 'bath-vanity'} data-wall={north ? 'north' : 'south'} stroke={ink} strokeWidth="11">
    <title>{compact ? `Umývadlo na južnej stene WC, ${width} × ${depth} mm` : `Umývadlová zostava so zrkadlom, šírka ${width} mm`}</title>
    {!bowlCenter && <Box r={footprint} rx="20" fill="#e9d9bf" />}
    {!compact && <path d={`M${x0 + 20} ${back + towardRoom * 7}H${x1 - 20}`} stroke="#83a7aa" strokeWidth="15" />}
    <rect x={cx - bowlWidth / 2} y={bowlY} width={bowlWidth} height={bowlDepth} rx={compact ? 44 : 80} fill="#fafdfb" />
    <circle cx={cx} cy={tapY} r={compact ? 13 : 19} fill={ink} stroke="none" />
    <path d={`M${cx} ${tapY}v${towardRoom * (compact ? 32 : 75)}`} strokeWidth={compact ? 12 : 16} strokeLinecap="round" />
    {labelled && <Label className="heat-study-symbol" stroke="none"
      style={labelSizeMm ? { fontSize: labelSizeMm } : undefined}
      x={bowlCenter ? (x0 + cx - bowlWidth / 2) / 2 : cx} y={(y0 + y1) / 2 - (bowlCenter ? 48 : 69)}>Umývadlo</Label>}
  </g>;
}

function FittedCabinets({ cabinetModules, laundryFillerMm, continuousTop }: {
  cabinetModules: readonly { kind: string; rectMm: RectMm }[]; laundryFillerMm?: RectMm; continuousTop?: RectMm;
}) {
  return <g data-study="fitted-bath-cabinets" strokeWidth="10">
    <title>Umývadlová zostava a práčka so sušičkou nad sebou</title>
    {continuousTop && <g data-study="continuous-vanity-top">
      <Box r={continuousTop} rx="14" fill="#e7d9c3" stroke="#8d7c66" />
      <path d={`M${continuousTop.x0 + 25} ${-continuousTop.y0 - 22}H${continuousTop.x1 - 25}`} stroke="#b3a08a" strokeWidth="9" />
    </g>}
    {cabinetModules.map(({ kind, rectMm: unit }) => {
      const vanity = kind !== 'laundry';
      if (continuousTop && vanity) return <g key={kind} data-module={kind}>
        {kind === 'filler' && <>
          <title>Krycia lišta pod spoločnou doskou</title>
          <path d={`M${unit.x0} ${-unit.y0 - 21}v19`} stroke="#ad9a7f" strokeWidth="7" />
        </>}
      </g>;
      return <g key={kind} data-module={kind}>
        {kind === 'filler' && <title>Odnímateľná krycia lišta pri práčovňovej veži</title>}
        <Box r={unit} rx={vanity && kind !== 'filler' ? 14 : 0} fill={vanity ? '#e7d9c3' : '#c5d1d0'} stroke={vanity ? '#8d7c66' : '#728887'} />
        {vanity && kind !== 'filler' && <path d={`M${unit.x0 + 25} ${-unit.y0 - 22}H${unit.x1 - 25}`} stroke="#b3a08a" strokeWidth="9" />}
      </g>;
    })}
    {laundryFillerMm && <Box r={laundryFillerMm} fill="#bdcac9" stroke="#728887">
      <title>Krycia lišta pri stene za zostavou</title>
    </Box>}
  </g>;
}

function ShowerWallFinish({ wall, wetEnd, joined }: { wall: RectMm; wetEnd: number; joined: boolean }) {
  return <g data-study="tiled-shower-wall">
    <title>{`Murovaná priečka hrubá ${wall.x1 - wall.x0} mm má na strane sprchy obklad dlhý ${wetEnd - wall.y0} mm`}</title>
    <path d={`M${wall.x0 + 8} ${joined ? -wall.y0 - 8 : -wall.y1}V${-wall.y0 - 8}H${wall.x1 - 8}V${-wetEnd}`}
      fill="none" stroke="#d5ddda" strokeWidth="11" />
  </g>;
}

function CrosswiseShower({ detail }: { detail: boolean }) {
  const { shower, showerMixerMm: mixer, showerHeadMm: head, showerHeadRadiusMm, showerDrainMm: drain } = CROSSWISE_SHOWER_STUDY;
  const drainY = (drain.y0 + drain.y1) / 2;
  const labelX = (shower.x0 + shower.x1) / 2 - 60;
  return <g data-study="walk-in-shower" data-entry="west" data-fittings="north">
    <title>Sprcha s otvoreným vstupom zo západu, batériou a žľabom pri stene technickej miestnosti</title>
    <Box r={shower} fill="#f4f9fa" />
    <path d={`M${shower.x0} ${-shower.y1}V${-shower.y0}`} stroke="#a3b8ba" strokeWidth="6" strokeDasharray="32 19" />
    <Box r={drain} rx="10" fill="#739094" data-study="shower-drain" />
    <path d={`M${drain.x0 + 15} ${-drainY}H${drain.x1 - 15}`} stroke="#d1dedf" strokeWidth="7" />
    <path d={`M${mixer.x - 85} ${-mixer.y + 26}h170m-85 0L${head.x} ${-head.y}`}
      data-study="shower-mixer" fill="none" stroke="#41575e" strokeWidth="25" strokeLinecap="round" />
    <circle cx={head.x} cy={-head.y} r={showerHeadRadiusMm} data-study="shower-head" fill="#6c8589" stroke="#41575e" strokeWidth="10" />
    {detail && <g className="heat-study-symbol">
      <Label x={labelX} y={shower.y0 + 445}>Sprcha</Label>
      <Label x={labelX} y={shower.y0 + 295} fontSize="104" fontWeight="450">
        {(shower.x1 - shower.x0) / 10} × {(shower.y1 - shower.y0) / 10} cm
      </Label>
    </g>}
  </g>;
}

export function CourtyardFixtures({ detail, variant }: { detail: boolean; variant: Variant }) {
  const study = studies[variant];
  const serviceWall = variant !== 'courtyard';
  const { basin, occupiedBasinMm, laundry, laundryLoadingMm, shower, showerScreenMm, wcCistern, wcBowl } = study;
  const mixerX = shower.x1 - 300;
  const stackX = (laundry.x0 + laundry.x1) / 2;
  const stackY = (laundry.y0 + laundry.y1) / 2;
  const westFront = laundryLoadingMm.x1 <= laundry.x0;
  const southFront = laundryLoadingMm.y1 <= laundry.y0;
  const stackFront = westFront ? laundry.x0 + 44 : laundry.x1 - 44;
  const fitted = variant === 'rectangle' || variant === 'tankBay' || variant === 'crossShower' ? studies[variant] : null;
  const continuousTop = variant === 'crossShower' ? CROSSWISE_SHOWER_STUDY.vanityTopMm : undefined;
  const showerWall = variant === 'rectangle' || variant === 'tankBay' ? studies[variant].showerWallMm : null;
  const splitVanity = variant === 'tankBay' ? RECESSED_TANK_STUDY : null;
  const cabinetModules = splitVanity ? [
    { kind: 'basin', rectMm: splitVanity.vanityCabinetMm },
    { kind: 'counter-extension', rectMm: splitVanity.basinCounterExtensionMm },
    { kind: 'laundry', rectMm: laundry },
  ] : fitted?.cabinetModules;
  return <>
    {fitted && cabinetModules && <FittedCabinets cabinetModules={cabinetModules} continuousTop={continuousTop}
      laundryFillerMm={variant === 'rectangle' || variant === 'tankBay' ? studies[variant].laundryFillerMm : undefined} />}
    <WallBasin footprint={continuousTop ?? basin} north={occupiedBasinMm.y1 <= basin.y0} labelled={serviceWall && detail && !splitVanity}
      bowlCenter={fitted?.basinBowlCenterMm} bowlWidthMm={variant === 'crossShower' ? 450 : undefined}
      labelSizeMm={variant === 'crossShower' ? 98 : undefined} />
    <g data-study="bath-laundry" data-front={southFront ? 'south' : westFront ? 'west' : 'east'} stroke={ink} strokeWidth="13">
      <title>{`Práčka dole a sušička hore, plnenie ${southFront ? 'z juhu' : westFront ? 'zo západu' : 'z východu'}`}</title>
      {fitted
        ? <Box r={{ x0: laundry.x0 + 26, x1: laundry.x1 - 26, y0: laundry.y0 + 24, y1: laundry.y1 - 26 }} rx="12" fill="#dde4e0" strokeWidth="8" />
        : <Box r={laundry} rx="18" fill="#d5e3e4" />}
      <path d={southFront ? `M${laundry.x0 + 46} ${-laundry.y0 - 54}H${laundry.x1 - 46}`
        : `M${stackFront} ${-laundry.y1 + 36}V${-laundry.y0 - 36}`} />
      {fitted && <rect x={southFront ? laundry.x1 - 145 : stackFront + 12}
        y={southFront ? -laundry.y0 - 83 : -laundry.y1 + 76} width={southFront ? 76 : 20} height={southFront ? 20 : 76}
        rx="5" fill={ink} stroke="none" />}
      {detail && <g className="heat-study-symbol" stroke="none">
        <Label x={stackX} y={stackY + 46}>Sušička</Label>
        <Label x={stackX} y={stackY - 114}>Práčka</Label>
      </g>}
    </g>
    <g data-study="courtyard-wc" fill="#fdfefe" stroke={ink} strokeWidth="10">
      <title>Závesná misa na priečke k technickej miestnosti</title>
      <Box r={wcCistern} fill="#dce5e6" />
      <g transform={`translate(${wcBowl.x1} ${-wcBowl.y1}) scale(${-(wcBowl.x1 - wcBowl.x0) / 520} ${(wcBowl.y1 - wcBowl.y0) / 370})`}>
        <path d="M4 34V336L262 365Q515 382 515 185Q515 -12 262 5Z" />
        <ellipse cx="277" cy="185" rx="195" ry="139" fill="#e7eeef" />
        <ellipse cx="278" cy="185" rx="145" ry="99" strokeWidth="7" fill="#c0d0d1" />
      </g>
      <WallBasin footprint={study.wcBasin} compact />
    </g>
    {variant === 'crossShower' ? <CrosswiseShower detail={detail} /> : <g data-study="walk-in-shower">
      <title>{`Sprcha pri východnom okne · vstup ${study.showerEntryMm.y1 - study.showerEntryMm.y0} mm pri južnom konci ${fitted ? 'priečky' : 'skla'}`}</title>
      <Box r={shower} fill="#f4f9fa" stroke="#9eb5b9" strokeWidth="8" />
      <path d={`M${shower.x0 + 160} ${-shower.y1 + 94}H${mixerX - 172}`} stroke="#739094" strokeWidth="27" strokeLinecap="round" />
      <path d={`M${shower.x0 + 165} ${-shower.y1 + 94}H${mixerX - 178}`} stroke="#d1dedf" strokeWidth="7" />
      <path d={`M${mixerX - 90} ${-shower.y1 + 27}h180m-90 0v223`} stroke="#41575e" strokeWidth="26" strokeLinecap="round" fill="none" />
      <circle cx={mixerX} cy={-shower.y1 + 252} r="77" fill="#6c8589" stroke="#41575e" strokeWidth="10" />
      {showerWall ? <ShowerWallFinish wall={showerWall} wetEnd={shower.y1} joined={variant === 'tankBay'} />
        : <path d={`M${shower.x0 + 8} ${-shower.y1}v${showerScreenMm}`} stroke="#4a7682" strokeWidth="21" />}
      {detail && <Label className="heat-study-symbol" x={shower.x0 + (shower.x1 - shower.x0) * .63} y={shower.y0 + 360}>Sprcha</Label>}
    </g>}
  </>;
}

function RemainingAisle({ bounds, purpose }: { bounds: RectMm; purpose: 'basin' | 'laundry' }) {
  const x = bounds.x0 + 86;
  return <g data-study={`${purpose}-residual-width`}>
    <title>{purpose === 'basin' ? 'Voľná šírka za osobou pri umývadle' : 'Voľná šírka pri obsluhe práčky'}</title>
    <Box r={bounds} fill="#e7c781" fillOpacity=".25" />
    <path d={`M${x - 45} ${-bounds.y1}h90m-45 0V${-bounds.y0}m-45 0h90`}
      fill="none" stroke="#94672c" strokeWidth="10" />
    <text x={x + 60} y={-bounds.y1 + 152} fontSize="112" fontWeight="650"
      fill="#77501f" stroke="#fff9ee" strokeWidth="22" paintOrder="stroke">{`${numberSk(bounds.y1 - bounds.y0)} mm`}</text>
  </g>;
}

function ShowerApproach({ routeCenterlineMm: points, routeMm, title }: {
  routeCenterlineMm: readonly { x: number; y: number }[]; routeMm: RectMm; title: string;
}) {
  const end = points[points.length - 1];
  return <g data-study="occupied-shower-approach" fill="none" stroke="#36786d" strokeWidth="15" strokeLinecap="round">
    <title>{`Trasa široká ${numberSk(routeMm.y1 - routeMm.y0)} mm ${title}`}</title>
    <polyline points={points.map(point => `${point.x},${-point.y}`).join(' ')} strokeDasharray="46 40" strokeLinejoin="round" />
    <path d={`M${end.x - 78} ${-end.y - 45}l78 45 -78 45`} strokeLinejoin="round" />
  </g>;
}

function BlockedLaundryAccess({ loading, collision, counterEnd, frontX }: {
  loading: RectMm; collision: RectMm; counterEnd: RectMm; frontX: number;
}) {
  const hatch = useId();
  const middle = (counterEnd.x1 + frontX) / 2;
  const gaugeY = -counterEnd.y0 + 50;
  const calloutY = -loading.y0 + 75;
  return <g data-study="blocked-laundry-access">
    <title>Vyšrafovaná časť potrebného priestoru pred dvierkami zasahuje do umývadlovej zostavy</title>
    <defs>
      <pattern id={hatch} width="45" height="45" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <rect width="45" height="45" fill="#faeee6" fillOpacity=".35" />
        <path d="M1 0V45" stroke="#a65436" strokeWidth="9" />
      </pattern>
    </defs>
    <Box r={loading} fill="none" stroke="#986448" strokeWidth="10" strokeDasharray="34 20" />
    <Box r={collision} fill={`url(#${hatch})`} stroke="#a65436" strokeWidth="7" />
    <path d={`M${counterEnd.x1} ${gaugeY - 23}v46m0 -23H${frontX}m0 -23v46M${middle} ${gaugeY}V${calloutY}h50`}
      fill="none" stroke="#935334" strokeWidth="10" />
    <text x={middle + 67} y={calloutY + 34} fontSize="111" fontWeight="650" fill="#85492f"
      stroke="#fff8f2" strokeWidth="23" paintOrder="stroke">{`${numberSk(frontX - counterEnd.x1)} mm`}</text>
  </g>;
}

function TankBayApproach() {
  const route = RECESSED_TANK_STUDY.occupiedRouteMm;
  const cy = (route.y0 + route.y1) / 2;
  return <g data-study="tank-bay-basin-approach">
    <ShowerApproach routeMm={route} routeCenterlineMm={[{ x: route.x0, y: cy }, { x: route.x1, y: cy }]}
      title="pri obsadenom umývadle a zatvorenej práčke" />
    <Label x={route.x1 - 540} y={cy + 55} fill="#34675e" stroke="#edf6f3" strokeWidth="22" paintOrder="stroke"
      fontSize="106" fontWeight="600">{`${numberSk(route.y1 - route.y0)} mm`}</Label>
  </g>;
}

function CrosswiseOccupiedApproach({ loadingActive }: { loadingActive: boolean }) {
  const study = CROSSWISE_SHOWER_STUDY;
  const route = loadingActive ? study.loadedRouteMm : study.routeMm;
  const points = loadingActive ? study.loadedRouteCenterlineMm : study.routeCenterlineMm;
  const end = points[points.length - 1];
  return <g data-study="cross-shower-approach" data-laundry={loadingActive ? 'loading' : 'closed'}>
    <RemainingAisle bounds={study.basinBypassMm} purpose="basin" />
    {loadingActive && <RemainingAisle bounds={study.laundryBypassMm} purpose="laundry" />}
    <ShowerApproach routeMm={route} routeCenterlineMm={points}
      title={loadingActive ? 'pri používaní umývadla a plnení práčky' : 'pri obsadenom umývadle a zatvorenej práčke'} />
    <Label x={end.x - 175} y={end.y + 63} fill="#34675e" stroke="#edf6f3" strokeWidth="22" paintOrder="stroke"
      fontSize="106" fontWeight="600">{`${numberSk(route.y1 - route.y0)} mm`}</Label>
  </g>;
}

export function CourtyardUse({ variant, loadingActive = true }: { variant: Variant; loadingActive?: boolean }) {
  const study = studies[variant];
  const serviceWall = variant !== 'courtyard';
  const { routeMm: route, occupiedBasinMm: person, laundryLoadingMm: loading } = study;
  const width = route.y1 - route.y0;
  const cy = (route.y0 + route.y1) / 2;
  const arrowY = route.y0 + 225;
  const gaugeX = route.x1 - 1130;
  const personX = (person.x0 + person.x1) / 2;
  const personY = (person.y0 + person.y1) / 2;
  const facingNorth = person.y1 <= study.basin.y0;
  const integrated = variant === 'rectangle';
  const tankBay = variant === 'tankBay';
  const crosswise = variant === 'crossShower';
  return <g data-study="bathroom-circulation" pointerEvents="none">
    <title>{crosswise ? (loadingActive ? 'Priechod k priečnej sprche pri používaní umývadla a plnení práčky' : 'Priechod k priečnej sprche pri obsadenom umývadle')
      : tankBay ? 'Priechod pri obsadenom umývadle a kolízia pri plnení práčky' : integrated
      ? `Za človekom pri umývadle zostáva ${RECTANGULAR_BATH_STUDY.occupiedAisleMm} mm` : `Priechod ${width} mm pri obsadenom umývadle`}</title>
    {crosswise ? <CrosswiseOccupiedApproach loadingActive={loadingActive} /> : tankBay ? <>
      <RemainingAisle bounds={RECESSED_TANK_STUDY.basinBypassMm} purpose="basin" />
      <TankBayApproach />
      <BlockedLaundryAccess loading={loading} collision={RECESSED_TANK_STUDY.laundryCollisionMm}
        counterEnd={RECESSED_TANK_STUDY.basinCounterExtensionMm} frontX={RECESSED_TANK_STUDY.laundry.x0} />
    </> : integrated ? <>
      <RemainingAisle bounds={RECTANGULAR_BATH_STUDY.basinBypassMm} purpose="basin" />
      <RemainingAisle bounds={RECTANGULAR_BATH_STUDY.laundryBypassMm} purpose="laundry" />
      <ShowerApproach routeCenterlineMm={RECTANGULAR_BATH_STUDY.routeCenterlineMm} routeMm={RECTANGULAR_BATH_STUDY.routeMm}
        title="pri súčasnom používaní umývadla a práčky" />
    </> : <>
      <Box r={route} fill="#76bfb1" fillOpacity=".17" />
      <path d={`M${route.x0} ${-route.y0}H${route.x1}M${route.x0} ${-route.y1}H${route.x1}`}
        stroke="#64a79e" strokeWidth="7" strokeDasharray="36 31" />
      <g fill="#26716c">
        <path d={`M${route.x0 + 55} ${-arrowY}H${route.x1 - 96}`} stroke="#26716c" strokeWidth="18" strokeLinecap="round" />
        <path d={`M${route.x1 - 196} ${-arrowY - 64}l135 64 -135 64 25 -64Z`} />
        <g transform={`translate(${gaugeX} ${-cy}) rotate(-90)`}>
          <path d={`M${-width / 2} -30v60m0 -30H${width / 2}m0 -30v60`} fill="none" stroke="#26716c" strokeWidth="10" />
          <text y="-38" textAnchor="middle" fontSize="121" fontWeight="600" stroke="#edf7f4" strokeWidth="22" paintOrder="stroke">{`${width} mm`}</text>
        </g>
      </g>
    </>}
    {serviceWall && !tankBay && (!crosswise || loadingActive) && <g data-study="laundry-loading">
      <title>Priestor na obsluhu práčky a sušičky pred otvorenými dvierkami</title>
      <Box r={loading} rx="38" fill="#a298b5" fillOpacity=".11" stroke="#8b7999" strokeWidth="9" strokeDasharray="30 24" />
      <Label x={(loading.x0 + loading.x1) / 2} y={(loading.y0 + loading.y1) / 2 - 32}
        fill="#6a5977" fontSize="94" fontWeight="500">Obsluha práčky</Label>
      {integrated && <path d={`M${loading.x1 - 208} ${-loading.y0 - 100}h155m-44 -31 44 31 -44 31`}
        fill="none" stroke="#846b8c" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />}
      {crosswise && <path d={`M${loading.x1 - 106} ${-loading.y1 + 208}v-155m-31 44 31 -44 31 44`}
        fill="none" stroke="#846b8c" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />}
    </g>}
    <g data-study="occupied-vanity" data-facing={facingNorth ? 'north' : 'south'}>
      <title>Modelová pozícia človeka pred umývadlom</title>
      <Box r={person} rx="48" fill="#dcad76" fillOpacity=".23" stroke="#ad8052" strokeWidth="10" strokeDasharray="36 23" />
      <g transform={`translate(${personX} ${-personY}) rotate(${facingNorth ? 180 : 0})`} stroke="#846647" strokeWidth="11" strokeLinejoin="round">
        <path d="M-146 36Q-180 111 -118 197 M146 36Q180 111 118 197" fill="none" stroke="#bd956e" strokeWidth="53" strokeLinecap="round" />
        <path d="M-196 -32Q-173 -126 0 -123Q173 -126 196 -32Q207 54 128 77H-128Q-207 54 -196 -32Z" fill="#cfb091" />
        <ellipse cx="0" cy="8" rx="89" ry="84" fill="#f0d3b0" />
        <path d="M-15 85l15 20 15 -20" fill="#f0d3b0" />
      </g>
    </g>
  </g>;
}
