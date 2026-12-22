import stack from '@/lib/kitchen-appliance-stack.json';
import { formatMm } from '@/lib/plan-documentation';

const {towerRectMm:bay, towerHeightMm:height, oven, microwave, upperDoorMm, drawerFrontsMm}=stack;
const width=bay.x1-bay.x0;
const door='kitchen-microwave', bake='kitchen-oven', tower='kitchen-oven-tower';
export const isKitchenStack=(id:string)=>id===door||id===bake||id===tower;

export function applianceDimensions(id:string,depth:number,unit:'mm'|'cm'|'m'){
  if(id!==door&&id!==bake)return null;
  const mw=id===door;
  const nominal=(mw?microwave:oven).depthMm;
  return {
    title:mw?'Model s vysunutým ovládačom':'Model s madlom',
    note:`Hĺbka podľa výrobcu je ${formatMm(nominal,unit)}. ${mw?'Otočný ovládač':'Madlo'} v modeli pridáva ${formatMm(depth-nominal,unit)}.`,
  };
}

/** Separate hit areas within the same 600 mm footprint. In parts mode the
 * measured component polygons remain directly accessible instead. */
export function StackSymbol({selected}:{selected:string|null}){
  const fill=(id:string)=>selected===id?'#285ec1':'#303942';
  return <g transform={`translate(${stack.centerXmm} ${-(bay.y0+bay.y1)/2})`}>
    <g className="pd-part" data-item={door}>
      <title>Mikrovlnka nad rúrou</title>
      <rect x="-217" y="-234" width="434" height="186" rx="14" fill={fill(door)}/>
      <rect x="-96" y="-196" width="268" height="111" rx="14" stroke="#e6ebef" strokeWidth="15" fill="none"/>
      <circle cx="-158" cy="-140" r="20" fill="#e6ebef"/>
    </g>
    <g className="pd-part" data-item={bake}>
      <title>Rúra nad dvomi zásuvkami</title>
      <rect x="-217" y="-26" width="434" height="256" rx="14" fill={fill(bake)}/>
      <path d="M-173 28H173 M-150 75H150V177H-150Z" fill="none" stroke="#e6ebef" strokeWidth="15"/>
    </g>
  </g>;
}

/** The plan alone cannot show where the appliance fronts meet vertically. */
export function StackElevation({selected,unit,onSelect}:{
  selected:string; unit:'mm'|'cm'|'m'; onSelect:(id:string)=>void;
}){
  const top=(part:typeof oven)=>height-part.bottomMm-part.heightMm;
  const buttons=[
    [door,'Mikrovlnka',microwave.bottomMm,microwave.bottomMm+microwave.heightMm],
    [bake,'Rúra',oven.bottomMm,oven.bottomMm+oven.heightMm],
    [tower,'Stĺp s dvomi zásuvkami',0,height],
  ] as const;
  return <div className="pd-stack-front">
    <svg viewBox={`-28 -28 ${width+56} ${height+56}`} role="img" aria-label="Čelný pohľad na stĺp od zásuviek cez rúru a mikrovlnku po hornú skrinku">
      <rect width={width} height={height} fill="#65554a"/>
      <rect x="3" width={width-6} y={height-upperDoorMm[1]} height={upperDoorMm[1]-upperDoorMm[0]} fill="#c69d75"/>
      {drawerFrontsMm.map(([lo,hi])=><rect key={lo} x="3" y={height-hi} width={width-6} height={hi-lo} fill="#c69d75" stroke="#81654e" strokeWidth="5"/>)}
      {/* Viewed from the island, plan X runs from right to left. */}
      <g transform={`translate(${(width+microwave.widthMm)/2} ${top(microwave)}) scale(-1 1)`}>
        <rect width={microwave.widthMm} height={microwave.heightMm} fill="#31373e"/>
        <rect x={(microwave.doorWidthMm-microwave.glassWidthMm)/2} y={(microwave.heightMm-microwave.glassHeightMm)/2}
          width={microwave.glassWidthMm} height={microwave.glassHeightMm} rx="10" fill="#11181d"/>
        <path d={`M${microwave.doorWidthMm} 0V${microwave.heightMm}`} stroke="#12181e" strokeWidth="11"/>
        <circle cx={microwave.widthMm-microwave.controlWidthMm/2} cy="160" r="28" fill="#bcc5c9"/>
        <rect x={microwave.widthMm-microwave.controlWidthMm/2-31} y="58" width="62" height="22" fill="#ffcc89"/>
      </g>
      <g transform={`translate(2 ${top(oven)})`}>
        <rect width={oven.widthMm} height={oven.heightMm} fill="#31373e"/>
        <rect x="42" y="175" width="512" height="370" rx="12" fill="#11181d"/>
        <rect x="55" y="107" width="486" height="18" fill="#cad2d5"/>
        <rect x="220" y="45" width="156" height="35" fill="#11181d"/>
      </g>
      {buttons.map(([id,,lo,hi])=>selected===id&&<rect key={id} x="-12" y={height-hi-12} width={width+24}
        height={hi-lo+24} rx="15" fill="none" stroke="#3268d9" strokeWidth="18"/>)}
    </svg>
    <div>{buttons.map(([id,label,lo,hi])=><button type="button" key={id} aria-pressed={selected===id} onClick={()=>onSelect(id)}>
      {label}<small>{formatMm(lo,unit)} – {formatMm(hi,unit)}</small>
    </button>)}</div>
  </div>;
}
