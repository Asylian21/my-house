import { GALLERY_STUDY as gallery } from '@/lib/archive/heat-pump-gallery-study';
import type { RectMm } from '@/lib/twin-interior';
import { Box, Label } from '@/app/koncept-2d/plan-svg';

const fixtureInk = '#5b7478';
const pathInk = '#24716d';

function Vanity({ footprint }: { footprint: RectMm }) {
  const { x0, x1, y0, y1 } = footprint;
  const cy = (y0 + y1) / 2;
  return <g data-study="bath-vanity" fill="#fdfefd" stroke={fixtureInk} strokeWidth="11">
    <title>Závesná umývadlová skrinka so zrkadlom pri technickej miestnosti</title>
    <Box r={footprint} rx="18" fill="#e9d9bf" />
    <path d={`M${x1 - 14} ${-y0 - 25}V${-y1 + 25}`} stroke="#83a7aa" strokeWidth="16" />
    <rect x={x0 + 60} y={-cy - 250} width={x1 - x0 - 155} height="500" rx="76" />
    <circle cx={x1 - 58} cy={-cy} r="19" fill={fixtureInk} stroke="none" />
    <path d={`M${x1 - 62},${-cy}h-66`} strokeWidth="17" strokeLinecap="round" />
    <circle cx={x1 - 165} cy={-cy} r="9" fill={fixtureInk} stroke="none" />
  </g>;
}

export function GalleryFixtures({ detail }: { detail: boolean }) {
  const { shower, showerScreenMm, wcBowl, wcCistern, wcBasin } = gallery;
  const mixerX = shower.x1 - 305;
  const panWidth = wcBowl.x1 - wcBowl.x0;
  const panDepth = wcBowl.y1 - wcBowl.y0;
  const handBasinWidth = wcBasin.x1 - wcBasin.x0;
  const handBasinDepth = wcBasin.y1 - wcBasin.y0;
  return <>
    <Vanity footprint={gallery.basin} />
    <g data-study="gallery-wc" fill="#fdfefe" stroke={fixtureInk} strokeWidth="10">
      <title>WC a umývadielko na spoločnej stene s kúpeľňou</title>
      <Box r={wcCistern} fill="#dce5e6" />
      <g transform={`translate(${wcBowl.x0} ${-wcBowl.y1}) scale(${panWidth / 370} ${panDepth / 520})`}>
        <path d="M32 0H338L365 250Q384 515 187 515Q-12 515 5 250Z" />
        <ellipse cx="185" cy="272" rx="140" ry="197" fill="#e7eeef" />
        <ellipse cx="185" cy="273" rx="100" ry="147" fill="#becfd1" strokeWidth="7" />
      </g>
      <Box r={wcBasin} rx="28" fill="#e9dfcc" />
      <rect x={wcBasin.x0 + 36} y={-wcBasin.y1 + 60} width={handBasinWidth - 72} height={handBasinDepth - 85} rx="58" />
      <circle cx={wcBasin.x0 + handBasinWidth / 2} cy={-wcBasin.y1 + 32} r="15" fill={fixtureInk} stroke="none" />
    </g>
    <g data-study="walk-in-shower">
      <title>{`Sprcha pri východnom okne · vstup ${shower.y1 - shower.y0 - showerScreenMm} mm`}</title>
      <Box r={shower} fill="#f4f9fa" stroke="#9eb5b9" strokeWidth="8" />
      <path d={`M${shower.x0 + 170} ${-shower.y1 + 95}H${mixerX - 175}`}
        fill="none" stroke="#729094" strokeWidth="26" strokeLinecap="round" />
      <path d={`M${shower.x0 + 175} ${-shower.y1 + 95}H${mixerX - 180}`}
        fill="none" stroke="#cedddd" strokeWidth="7" />
      <path d={`M${mixerX - 88} ${-shower.y1 + 27}h176m-88 0v222`}
        fill="none" stroke="#41575e" strokeWidth="26" strokeLinecap="round" />
      <circle cx={mixerX} cy={-shower.y1 + 252} r="77" fill="#6c8589" stroke="#41575e" strokeWidth="10" />
      <path d={`M${shower.x0 + 8} ${-shower.y0}v${-showerScreenMm}`}
        fill="none" stroke="#4a7682" strokeWidth="21" />
      {detail && <Label className="heat-study-symbol" x={shower.x0 + (shower.x1 - shower.x0) / 2} y={shower.y0 + 475}>Sprcha</Label>}
    </g>
  </>;
}

function OccupiedVanity({ envelope }: { envelope: RectMm }) {
  const cx = (envelope.x0 + envelope.x1) / 2;
  const cy = (envelope.y0 + envelope.y1) / 2;
  return <g data-study="occupied-vanity">
    <title>Modelový priestor pre jednu osobu stojacu pri umývadle</title>
    <Box r={envelope} rx="48" fill="#dcad76" fillOpacity=".23" stroke="#ad8052" strokeWidth="10" strokeDasharray="36 23" />
    <g transform={`translate(${cx} ${-cy})`} stroke="#846647" strokeWidth="12" strokeLinejoin="round">
      <path d="M45 -146Q123 -190 198 -118 M45 146Q123 190 198 118" fill="none" stroke="#bd956e" strokeWidth="54" strokeLinecap="round" />
      <path d="M-45 -198Q-133 -167 -123 0Q-133 167 -45 198Q47 207 77 122L74 -124Q55 -201 -45 -198Z" fill="#cfb091" />
      <ellipse cx="10" cy="0" rx="84" ry="90" fill="#f0d3b0" />
      <path d="M87 -15l20 15 -20 14" fill="#f0d3b0" />
    </g>
  </g>;
}

export function GalleryUse() {
  const { routeMm: route, occupiedBasinMm } = gallery;
  const width = route.y1 - route.y0;
  const arrowY = route.y0 + 225;
  const gaugeX = route.x1 - 1125;
  return <g data-study="bathroom-circulation" pointerEvents="none">
    <title>{`Priechod široký ${width} mm pri obsadenom umývadle`}</title>
    <Box r={route} fill="#77c0b3" fillOpacity=".16" />
    <path d={`M${route.x0} ${-route.y0}H${route.x1}M${route.x0} ${-route.y1}H${route.x1}`}
      fill="none" stroke="#68a59b" strokeWidth="7" strokeDasharray="38 30" />
    <path d={`M${route.x0 + 55} ${-arrowY}H${route.x1 - 90}`}
      fill="none" stroke={pathInk} strokeWidth="18" strokeLinecap="round" />
    <path d={`M${route.x1 - 195} ${-arrowY - 67}l136 67 -136 67 26 -67Z`} fill={pathInk} />
    <g transform={`translate(${gaugeX} ${-(route.y0 + route.y1) / 2}) rotate(-90)`}>
      <path d={`M${-width / 2} -31v62m0 -31H${width / 2}m0 -31v62`} fill="none" stroke={pathInk} strokeWidth="10" />
      <text y="-38" textAnchor="middle" fill="#255a56" stroke="#ebf6f3" strokeWidth="24" paintOrder="stroke"
        fontSize="121" fontWeight="600">{`${width} mm`}</text>
    </g>
    <OccupiedVanity envelope={occupiedBasinMm} />
  </g>;
}
