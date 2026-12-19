import { armchair, cooling } from '@/lib/office-comfort.json';

type OfficeComfortId = 'office-chair' | 'office-air';
export function isOfficeComfort(id:string):id is OfficeComfortId {
  return id==='office-chair'||id==='office-air';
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
  const c=armchair;
  const transform=`translate(${c.centerXmm} ${-c.centerYmm}) rotate(${90-c.degreesSouthOfWest}) scale(${c.widthMm/860} ${c.depthMm/900})`;
  const title=`Čalúnené kreslo na čítanie · ${c.widthMm} × ${c.depthMm} mm · sedák ${c.seatHeightMm} mm`;
  const ink=mono?'#272727':selected?'#164ec0':'#76634b';
  const fabric=mono?'#fff':selected?'#dceaff':'#f9efdd';
  const seam=mono?'#666':selected?'#80a2e3':'#c6af8e';
  const trim=mono?'#eee':selected?'#9dbcf3':'#dec8a8';
  return <g transform={transform} data-office-comfort={id} aria-label={title}
    fill={fabric} stroke={ink} strokeWidth={compact?16:10} strokeLinejoin="round" strokeLinecap="round">
    <title>{title}</title>
    <rect x="-406" y="-416" width="812" height="848" rx="136" fill={trim}/>
    <path d="M-406 -280Q-402 -394 -290 -424Q0 -474 290 -424Q402 -394 406 -280L350 -157H-350Z"/>
    <rect x="-293" y="-247" width="586" height="697" rx="106" fill={mono?'#fff':selected?'#e7f1ff':'#fff8ed'}/>
    {!compact&&<rect x="-270" y="-222" width="540" height="650" rx="94" fill="none" stroke={seam} strokeWidth="6"/>}
    {[-1,1].map(side=><g key={side} transform={`scale(${side} 1)`}>
      <rect x="288" y="-385" width="142" height="812" rx="71"/>
      {!compact&&<path d="M314 318Q317 391 350 400M304 349V-252Q305 -346 352 -354" fill="none" stroke={seam} strokeWidth="6"/>}
    </g>)}
    <path d="M-295 -183Q-298 -301 -230 -310Q-8 -347 230 -310Q298 -301 295 -183Q300 -57 245 -47Q0 -78 -245 -47Q-300 -57 -295 -183Z"/>
    {!compact&&<path d="M-257 -265Q0 -320 257 -265M-259 -220L-202 -202M255 -189L196 -186" stroke={seam} fill="none" strokeWidth="7"/>}
    <g transform="rotate(-4)">
      <path d="M-198 -113Q0 -145 198 -113Q221 -106 202 20Q195 42 152 34Q0 21 -152 34Q-195 42 -202 20Q-221 -106 -198 -113Z"
        fill={mono?'#ccc':selected?'#6391dd':'#9ba577'} stroke={mono||selected?ink:'#56613e'}/>
      {!compact&&<path d="M-182 -89Q-22 -118 180 -89M-184 -69L-148 -59M181 -26L151 -30"
        stroke={mono?'#555':'#e0e5c4'} strokeWidth="7" fill="none"/>}
    </g>
  </g>;
}
