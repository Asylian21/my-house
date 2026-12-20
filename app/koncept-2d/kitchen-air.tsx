import { cooling, exhaust as mainExhaust } from '@/lib/kitchen-air.json';

type KitchenAirId = 'kitchen-air' | 'kitchen-exhaust';
export function isKitchenAir(id:string):id is KitchenAirId {
  return id==='kitchen-air'||id==='kitchen-exhaust';
}

const arrow='M-65 -16H0V-49L72 0 0 49V16H-65Z';
const { widthMm:width, depthMm:depth, centerXmm:acX, wallYmm:acY }=cooling;
export const exhaustEdgeY = mainExhaust.axisMm[4][1]-mainExhaust.terminalWidthMm/2;

/** The overhead equipment stays visible as symbols above the doors and worktop. */
export function KitchenAir({id,exhaust=mainExhaust,compact=false,selected=false,overhead=false,mono=false,unitsPerPixel=10}:{
  id:KitchenAirId;exhaust?:typeof mainExhaust;compact?:boolean;selected?:boolean;overhead?:boolean;mono?:boolean;unitsPerPixel?:number;
}) {
  const { diameterMm:diameter, bendRadiusMm:radius, axisMm, terminalDepthMm, terminalWidthMm }=exhaust;
  const [[startX,startY],,[bendX],[turnX,turnY],[wallX,wallY]]=axisMm;
  // The vertical lift inside the cupboard projects to the inlet circle.
  // Both horizontal elbows are tangent to the centreline at the model radius.
  const route=`M${startX} ${-startY}H${bendX-radius}a${radius} ${radius} 0 0 1 ${radius} ${radius}
    V${-turnY-radius}a${radius} ${radius} 0 0 0 ${radius} ${radius}H${wallX}`;
  const ac=id==='kitchen-air';
  const ink=mono?'#272727':selected?'#164ec0':ac?'#086184':'#914416';
  const fill=mono?'#fff':selected?'#c2daff':ac?'#d1f2ff':'#ffe1af';
  const line=compact?22:14;
  const dashed=overhead||selected||compact?undefined:'44 22';
  const size=Math.max(92,Math.min(126,unitsPerPixel*10));
  if(ac) {
    const title=`${cooling.model} · nad dverami v kuchyni · spodná hrana ${cooling.bottomMm/10} cm`;
    return <g transform={`translate(${acX} ${-acY-depth/2})`} data-overhead={id} aria-label={title} stroke="none">
      <title>{title}</title>
      <rect x={-width/2} y={-depth/2} width={width} height={depth} rx="32"
        fill={fill} stroke={ink} strokeWidth={line} strokeDasharray={dashed}/>
      <path d={`M${-width/2+57} ${-depth/2+31}h${width-114}`} stroke={ink} strokeWidth={line} strokeLinecap="round"/>
      {!compact&&<text textAnchor="middle" y={size*.34+16} fontSize={size} fontWeight="650" fill={ink}>Klíma</text>}
    </g>;
  }
  const title=`${exhaust.model} · odťah Ø${diameter} mm cez technickú miestnosť na fasádu vedľa bočných dverí`;
  return <g data-overhead={id} aria-label={title} stroke="none" fill={ink}>
    <title>{title}</title>
    <g fill="none" strokeLinecap="round">
      <path d={route} stroke="white" strokeWidth={diameter+line*2}/>
      <path d={route} stroke={ink} strokeWidth={diameter} strokeDasharray={dashed} strokeLinecap="butt"/>
      <path d={route} stroke={fill} strokeWidth={diameter-2*line}/>
    </g>
    <circle cx={startX} cy={-startY} r={diameter/2} fill="white" stroke={ink} strokeWidth={line}/>
    <path d={arrow} transform={`translate(${(startX+bendX-radius)/2} ${-startY})`}/>
    <path d={arrow} transform={`translate(${turnX} ${-(startY+turnY)/2}) rotate(90)`}/>
    <path d={arrow} transform={`translate(${turnX+2*radius} ${-turnY})`}/>
    <path d={arrow} transform={`translate(${wallX-2*radius} ${-wallY})`}/>
    {!compact&&<text x={acX} y={-turnY+size*.34} fontSize={size} fontWeight="650" textAnchor="middle">Odťah Ø{diameter}</text>}
    <g transform={`translate(${wallX} ${-wallY})`}>
      <rect x="0" y={-terminalWidthMm/2} width={terminalDepthMm} height={terminalWidthMm} rx="14" fill={fill} stroke={ink} strokeWidth={line}/>
      <path d={`M${terminalDepthMm-33} ${-terminalWidthMm/2+31}v${terminalWidthMm-62}`} stroke={ink} strokeWidth={line}/>
      <path d={arrow} transform={`translate(${terminalDepthMm+98} 0)`} stroke="white" strokeWidth="20" paintOrder="stroke"/>
    </g>
  </g>;
}
