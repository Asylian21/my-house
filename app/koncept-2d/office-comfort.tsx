import { cooling } from '@/lib/office-comfort.json';
import { armchair, footstool } from '@/lib/reading-corner.json';

type OfficeComfortId = 'office-chair' | 'office-footstool' | 'office-air';
export function isOfficeComfort(id:string):id is OfficeComfortId {
  return id==='office-chair'||id==='office-footstool'||id==='office-air';
}

/** Furniture symbols shared by the interactive plan, inspector and drawing sheets. */
export function OfficeComfort({id,compact=false,mono=false,selected=false,overhead=false}:{
  id:OfficeComfortId;compact?:boolean;mono?:boolean;selected?:boolean;overhead?:boolean;
}) {
  if(id==='office-air'){
    const {wallXmm,centerYmm,widthMm:w,depthMm:d,bottomMm,model}=cooling;
    const title=`${model} · nad kreslom · spodná hrana ${bottomMm/10} cm`;
    const ink=mono?'#272727':selected?'#164ec0':'#086184';
    const fill=mono?'#fff':selected?'#c2daff':'#d1f2ff';
    const line=compact?20:13;
    return <g transform={`translate(${wallXmm-d/2} ${-centerYmm}) rotate(-90)`}
      data-office-comfort={id} data-overhead={id} aria-label={title} stroke="none">
      <title>{title}</title>
      <rect x={-w/2} y={-d/2} width={w} height={d} rx="32" fill={fill} stroke={ink}
        strokeWidth={line} strokeDasharray={overhead||selected||compact?undefined:'44 22'}/>
      <path d={`M${-w/2+57} ${-d/2+31}h${w-114}`} stroke={ink} strokeWidth={line} strokeLinecap="round"/>
      {compact?<path d={`M${-w/2+64} ${d/2-46}h${w-128}`} stroke={ink} strokeWidth="13"/>:
        <text textAnchor="middle" y="52" fontSize="100" fontWeight="650" fill={ink}>Klíma</text>}
    </g>;
  }
  // Draw in chair-local coordinates, with the seat front at +Y. The plan
  // inverts north, so a west-facing chair starts at 90° in SVG coordinates.
  const stool=id==='office-footstool',c=stool?footstool:armchair;
  const transform=`translate(${c.centerXmm} ${-c.centerYmm}) rotate(${90-c.degreesSouthOfWest}) scale(${c.widthMm/(stool?540:880)} ${c.depthMm/(stool?440:900)})`;
  const title=`${stool?'Podnožka':'Ušiak na čítanie'} · ${c.widthMm} × ${c.depthMm} × ${c.heightMm} mm`;
  const ink=mono?'#272727':selected?'#164ec0':'#5f666b';
  const fabric=mono?'#fff':selected?'#dceaff':'#e5e6e5';
  const cushion=mono?'#fff':selected?'#edf4ff':'#f4f4f1';
  const seam=mono?'#777':selected?'#80a2e3':'#adb1b1';
  const trim=mono?'#e1e1e1':selected?'#9dbcf3':'#c5c8c8';
  if(stool)return <g transform={transform} data-office-comfort={id} aria-label={title}>
    <title>{title}</title>
    <rect x="-270" y="-220" width="540" height="440" rx="64" fill={fabric} stroke={ink} strokeWidth={compact?17:11}/>
    <rect x="-245" y="-195" width="490" height="390" rx="55" fill={cushion} stroke={seam} strokeWidth={compact?11:7}/>
    {!compact&&<path d="M-229 -138Q-223 -177 -183 -179H20M218 80V-105" stroke="white" fill="none" strokeWidth="10" strokeLinecap="round"/>}
  </g>;
  return <g transform={transform} data-office-comfort={id} aria-label={title}
    fill={fabric} stroke={ink} strokeWidth={compact?16:10} strokeLinejoin="round" strokeLinecap="round">
    <title>{title}</title>
    <rect x="-325" y="-390" width="650" height="834" rx="85" fill={trim}/>
    <rect x="-265" y="-145" width="530" height="595" rx="77" fill={cushion}/>
    {!compact&&<rect x="-241" y="-121" width="482" height="549" rx="65" fill="none" stroke={seam} strokeWidth="6"/>}
    {/* High back with a smooth crown and a diamond-quilted lower panel. */}
    <path d="M-277 -367Q-274 -422 -186 -440Q0 -460 186 -440Q274 -422 277 -367L249 -77Q0 -43 -249 -77Z"/>
    <path d="M-243 -187Q0 -157 243 -187L249 -77Q0 -43 -249 -77Z" fill={trim} strokeWidth={compact?10:7}/>
    {!compact&&<g stroke={seam} strokeWidth="7" fill="none">
      <path d="M-241 -176L-92 -64M-97 -174L51 -61M55 -174L194 -72M241 -176L92 -64M97 -174L-51 -61M-55 -174L-194 -72"/>
      <path d="M-213 -389Q0 -439 213 -389"/>
    </g>}
    {[-1,1].map(side=><g key={side} transform={`scale(${side} 1)`}>
      {/* The armrests flare out beyond the narrow, swept wings. */}
      <path d="M260 -298Q340 -299 361 -145L432 266Q459 433 361 444Q252 449 250 343L245 -99Z"/>
      <path d="M243 -383Q269 -448 316 -422Q347 -405 346 -311L357 3Q351 84 295 75Q244 61 235 -56Q212 -312 243 -383Z" fill={cushion}/>
      {!compact&&<g fill="none" stroke={seam} strokeWidth="7">
        <path d="M284 112Q288 54 355 95Q408 134 408 323Q406 401 359 416"/>
        <path d="M304 -391Q324 -342 324 -127L332 -9Q334 26 308 46"/>
      </g>}
    </g>)}
  </g>;
}
