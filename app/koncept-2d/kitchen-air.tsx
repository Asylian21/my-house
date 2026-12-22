import { cooling, exhaust as hood, sanitary } from '@/lib/kitchen-air.json';

type KitchenAirId = 'kitchen-air' | 'kitchen-exhaust' | 'wc-exhaust' | 'bath-exhaust';
export type KitchenExhaust = typeof hood;
export function isKitchenAir(id:string):id is KitchenAirId {
  return id==='kitchen-air'||id==='kitchen-exhaust'||id==='wc-exhaust'||id==='bath-exhaust';
}

export function atticCircuit(id:string|null) {
  if(id==='kitchen-exhaust'||id==='kitchen-extractor')return 'V1';
  if(id==='wc-exhaust'||id==='bath-exhaust')return 'V2';
}

export const atticRoutes={V1:['kitchen-exhaust'],V2:['wc-exhaust','bath-exhaust']} as const;

const { widthMm:width, depthMm:depth, centerXmm:acX, wallYmm:acY }=cooling;
const { wc, bath, common }=sanitary;
export const wcBranchX=wc.axisMm[0][0];
const arrow='M-65 -16H0V-49L72 0 0 49V16H-65Z';
type Duct = Pick<KitchenExhaust,'diameterMm'|'axisMm'>;
type Outlet = Pick<KitchenExhaust,'axisMm'|'terminalWidthMm'|'terminalDepthMm'>;
type Pen = { ink:string; fill:string; line:number; dashed?:string };

// The vertical lift and the diagonal crossing in the kitchen share the
// same X axis in plan. Turn east at the last corner before the outlet.
function toEast({axisMm,bendRadiusMm:r}:Duct & {bendRadiusMm:number}) {
  const [x,y]=axisMm[0],[endX,turnY]=axisMm.at(-1)!;
  return `M${x} ${-y}V${-turnY-r}a${r} ${r} 0 0 0 ${r} ${r}H${endX}`;
}

function Pipe({path,diameter,pen}:{path:string;diameter:number;pen:Pen}) {
  return <g fill="none" strokeLinecap="round">
    <path d={path} stroke="white" strokeWidth={diameter+pen.line*1.6} strokeLinecap="butt"/>
    <path d={path} stroke={pen.ink} strokeWidth={diameter} strokeDasharray={pen.dashed} strokeLinecap="butt"/>
    <path d={path} stroke={pen.fill} strokeWidth={diameter-2*pen.line}/>
  </g>;
}

function Flow({x,y,angle=0,scale=1}:{x:number;y:number;angle?:number;scale?:number}) {
  return <path d={arrow} transform={`translate(${x} ${-y}) rotate(${angle}) scale(${scale})`}/>;
}

function OutletGrille({duct,pen}:{duct:Outlet;pen:Pen}) {
  const [x,y]=duct.axisMm.at(-1)!;
  const { terminalDepthMm:d, terminalWidthMm:w }=duct;
  return <g transform={`translate(${x} ${-y})`}>
    <rect x="0" y={-w/2} width={d} height={w} rx="14" fill={pen.fill} stroke={pen.ink} strokeWidth={pen.line}/>
    <path d={`M${d-33} ${-w/2+31}v${w-62}`} stroke={pen.ink} strokeWidth={pen.line}/>
    <path d={arrow} transform={`translate(${d+98} 0)`} stroke="white" strokeWidth="20" paintOrder="stroke"/>
  </g>;
}

function CeilingValve({id,ink,hitRadius}:{id:'wc-exhaust'|'bath-exhaust';ink:string;hitRadius?:number}) {
  const duct=id==='wc-exhaust'?wc:bath;
  const [x,y]=duct.axisMm[0], radius=duct.valveDiameterMm/2;
  return <g data-ceiling-valve={id} transform={`translate(${x} ${-y})`} fill="#fff">
    {hitRadius&&hitRadius>radius&&<circle r={hitRadius} fill="transparent"/>}
    <circle r={radius} stroke={ink} strokeWidth="7"/>
    <circle r={radius*.68} stroke="#b9c3c6" strokeWidth="10"/>
  </g>;
}

/** Leave the hob selectable around the symbol for the built-in hood. */
function HoodSymbol() {
  const [x,y]=hood.axisMm[0];
  return <g data-built-in-hood="true" transform={`translate(${x} ${-y})`} stroke="#b9c3c6" strokeWidth="8">
    <rect x="-123" y="-62" width="246" height="124" rx="19" fill="#303941"/>
    <path d="M-80 -22H80M-80 0H80M-80 22H80" strokeLinecap="round"/>
  </g>;
}

function ExtractFan({pen}:{pen:Pen}) {
  const { fanCenterXmm:x, fanLengthMm:w, fanDiameterMm:h }=common;
  return <g transform={`translate(${x} ${-common.axisMm[0][1]})`}>
    <rect x={-w/2} y={-h/2} width={w} height={h} rx="36" fill={pen.fill} stroke={pen.ink} strokeWidth={pen.line}/>
    <circle r="82" stroke={pen.ink} strokeWidth="10" fill="white"/>
    {[0,120,240].map(angle=><path key={angle} d="M-12 0C-50-36-16-75 24-58C47-45 5-32 12 0Z" transform={`rotate(${angle})`}/>)}
    <circle r="14"/>
  </g>;
}

/** R18 and R30 keep the dogleg above the door only in their archived drawings. */
function ArchivedHood({duct,pen,size,compact}:{duct:KitchenExhaust;pen:Pen;size:number;compact:boolean}) {
  const { diameterMm:diameter,bendRadiusMm:r,axisMm }=duct;
  const [[x,y],,[bendX],[turnX,turnY],[wallX,wallY]]=axisMm;
  const path=`M${x} ${-y}H${bendX-r}a${r} ${r} 0 0 1 ${r} ${r}V${-turnY-r}a${r} ${r} 0 0 0 ${r} ${r}H${wallX}`;
  return <>
    <Pipe path={path} diameter={diameter} pen={pen}/>
    <circle cx={x} cy={-y} r={diameter/2} fill="white" stroke={pen.ink} strokeWidth={pen.line}/>
    <Flow x={(x+bendX-r)/2} y={y}/>
    <Flow x={turnX} y={(y+turnY)/2} angle={90}/>
    <Flow x={turnX+2*r} y={turnY}/>
    <Flow x={wallX-2*r} y={wallY}/>
    {!compact&&<text x={acX} y={-turnY+size*.34} fontSize={size} fontWeight="650" textAnchor="middle">Odťah Ø{diameter}</text>}
    <OutletGrille duct={duct} pen={pen}/>
  </>;
}

/** A normal floor plan stops at the room-side fittings. The attic layer
 * projects the concealed routes only on request or in the selection detail. */
export function KitchenAir({id,exhaust,attic=false,compact=false,selected=false,overhead=false,mono=false,unitsPerPixel=10}:{
  id:KitchenAirId;exhaust?:KitchenExhaust;attic?:boolean;compact?:boolean;selected?:boolean;overhead?:boolean;mono?:boolean;unitsPerPixel?:number;
}) {
  const ac=id==='kitchen-air',v1=id==='kitchen-exhaust';
  const ink=mono?'#272727':selected?'#164ec0':ac?'#086184':v1?'#914416':'#09614e';
  const fill=mono?'#fff':selected?'#c2daff':ac?'#d1f2ff':v1?'#ffe1af':'#c6f2de';
  const line=compact?18:12;
  const dashed=overhead||selected||compact?undefined:'44 22';
  const pen={ink,fill,line,dashed};
  const size=Math.max(92,Math.min(114,unitsPerPixel*10));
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
  const title=exhaust?`${exhaust.model} · odťah Ø${exhaust.diameterMm} mm nad dverami v technickej miestnosti`
    :v1?`V1 · vstavaný digestor ${hood.model} · odťah Ø${hood.diameterMm} mm cez povalu`
    :`V2 · stropný ventil ${id==='wc-exhaust'?'vo WC':'v kúpeľni'} · spoločný odťah Ø${common.diameterMm} mm cez povalu`;
  if(!attic&&!exhaust)return <g data-overhead={id} aria-label={title} stroke="none">
    <title>{title}</title>
    {v1?<HoodSymbol/>:<CeilingValve id={id} ink={mono?'#272727':'#7f9098'} hitRadius={Math.min(160,unitsPerPixel*8)}/>}
  </g>;
  const [hx,hy]=hood.axisMm[0],[outX,turnY]=hood.axisMm.at(-1)!;
  const [[wx,wy]]=wc.axisMm, [[bx,by]]=bath.axisMm;
  const [joinX,joinY]=common.axisMm[0],[endX]=common.axisMm.at(-1)!;
  const labelX=(common.fanCenterXmm+common.fanLengthMm/2+endX)/2;
  return <g data-overhead={id} aria-label={title} stroke="none" fill={ink}>
    <title>{title}</title>
    {v1&&exhaust?<ArchivedHood duct={exhaust} pen={pen} size={size} compact={compact}/>:v1?<g data-duct="V1">
      <Pipe path={toEast(hood)} diameter={hood.diameterMm} pen={pen}/>
      <circle cx={hx} cy={-hy} r={hood.diameterMm/2} fill="white" stroke={ink} strokeWidth={line}/>
      <Flow x={hx} y={hy-(hy-turnY)*.22} angle={90}/>
      <Flow x={hx} y={hy-(hy-turnY)*.76} angle={90}/>
      <Flow x={hx+3*hood.bendRadiusMm} y={turnY}/>
      <Flow x={outX-310} y={turnY}/>
      {!compact&&<text x={labelX} y={-turnY+size*.34} fontSize={size} fontWeight="650" textAnchor="middle">V1 · Povala · Digestor Ø{hood.diameterMm}</text>}
      <OutletGrille duct={hood} pen={pen}/>
    </g>:id==='wc-exhaust'?<g data-duct="V2">
      <Pipe path={toEast(wc)} diameter={wc.diameterMm} pen={pen}/>
      <CeilingValve id={id} ink={ink}/>
      <Flow x={wx} y={(wy+joinY)/2} angle={90} scale={.7}/>
      <Flow x={(wx+joinX)/2} y={joinY} scale={.7}/>
    </g>:<g data-duct="V2">
      <Pipe path={`M${bx} ${-by}V${-joinY}`} diameter={bath.diameterMm} pen={pen}/>
      <Pipe path={`M${joinX} ${-joinY}H${endX}`} diameter={common.diameterMm} pen={pen}/>
      <path d={`M${joinX} ${-joinY}v${Math.sign(joinY-by)*(common.diameterMm/2+line)}`} stroke={fill} strokeWidth={bath.diameterMm-2*line}/>
      <CeilingValve id={id} ink={ink}/>
      <Flow x={bx} y={(by+joinY)/2} angle={by>joinY?90:-90} scale={.86}/>
      <ExtractFan pen={pen}/>
      <Flow x={endX-310} y={joinY}/>
      {!compact&&<text x={labelX} y={-joinY+size*.34} fontSize={size} fontWeight="650" textAnchor="middle">V2 · Povala · WC + kúpeľňa Ø{common.diameterMm}</text>}
      <OutletGrille duct={common} pen={pen}/>
    </g>}
  </g>;
}
