import type { WaterStudy, PlanPoint } from '@/lib/archive/utility-hot-water';
import { Box, Label } from '@/app/koncept-2d/plan-svg';

const hot='#b44721', cold='#23689c';

export function PreviousHeater(){
  return <g data-bojler="r7">
    <title>Dražice OKH 125 NTR/DV · priečka pri WC v R7</title>
    <Box r={{x0:24700,y0:9010,x1:25221,y1:9530}} rx="78" fill="#ffebbf" stroke="#996222" strokeWidth="13" strokeDasharray="36 13"/>
    <g fill="#603a14" fontSize="97" fontWeight="680">
      <Label x={24960} y={9306}>Bojler</Label>
      <Label x={24960} y={9180}>115 l</Label>
    </g>
  </g>;
}

export function Heater({study:s}:{study:WaterStudy}){
  const {caseMm:r, axis, dhw, support} = s;
  const x = (r.x0+r.x1)/2, y = (r.y0+r.y1)/2;
  const kitchen = support==='kitchen';
  return <g data-bojler={support}>
    <title>{dhw.model+' · '+(kitchen?'Stena ku kuchyni':'Fasádna stena')}</title>
    {[-1,1].map(n=>{
      const a=axis+n*dhw.bracketSpanMm/2;
      return <rect key={n} x={kitchen?a-21:r.x1-60} y={kitchen?-r.y1:-a-21}
        width={kitchen?42:60} height={kitchen?60:42} fill="#985a23"/>;
    })}
    <Box r={{...r, [kitchen?'y1':'x1']:(kitchen?r.y1:r.x1)-dhw.wallGapMm}}
      rx="85" fill="#ffebbf" stroke="#996222" strokeWidth="13" strokeDasharray="36 13"/>
    <g fill="#603a14" fontSize="97" fontWeight="680">
      <Label x={x} y={y+36}>Bojler</Label>
      <Label x={x} y={y-90}>115 l</Label>
    </g>
  </g>;
}

export function PipePaths({study:s}:{study:WaterStudy}) {
  const {route,plan}=s;
  function line(points:PlanPoint[],stroke:string,reverse:boolean){
    // Hide the last section below the casing to leave the label legible.
    const path = points.map(([x,y])=>x+','+(-Math.min(y,s.caseMm.y0))).join(' ');
    const [x0,y0]=points[0], [x1]=points[4];
    const x=(points[2][0]+points[3][0])/2;
    return <g stroke={stroke} fill={stroke}>
      <polyline points={path} fill="none" stroke="#fff" strokeWidth="45" strokeLinejoin="round"/>
      <polyline points={path} fill="none" strokeWidth="23" strokeDasharray={reverse?'48 14':undefined} strokeLinejoin="round"/>
      <path d="M-36 -30L36 0L-36 30Z" transform={`translate(${x} ${-points[2][1]}) scale(${reverse?-1:1} 1)`}/>
      <circle cx={x0} cy={-y0} r="23"/><circle cx={x1} cy={-s.caseMm.y0} r="27" stroke="#fff" strokeWidth="8"/>
    </g>;
  }
  return <g>
    <title>Orientačná trasa v podlahe nad doskou. Prívod z nádrže a spiatočka z výmenníka.</title>
    {line(route.flow,hot,false)}{line(route.back,cold,true)}
    <Label x={25195} y={9270} fontSize="98" fontWeight="600" fill="#2a715b">Voľná stena</Label>
    <Label x={plan.passage[0][0]+275} y={plan.entry.axisY+102} fontSize="105" fontWeight="650" fill="#07533f">60 cm</Label>
  </g>;
}

// Front view to scale. The fixture lies on a different wall in each orientation.
export function Elevation({study:s}:{study:WaterStudy}) {
  const {dhw:d,side,headroom,support}=s;
  const scale=.17, w=scale*d.widthMm, h=scale*d.heightMm;
  const x=207-w/2, y=57+headroom*scale, bottom=y+h, floor=bottom+d.bottomMm*scale;
  const left=x-side*scale,right=x+w+side*scale;
  const c=support==='kitchen'?'Dvere do kuchyne':'Dvere von';
  return <svg viewBox="0 0 500 558" className="hw-section" role="img" aria-label="Pohľad na bojler, jeho záves a priestor na servis">
    <g fill="#344c57" fontSize="13">
      <text x="207" y="29" textAnchor="middle" fontWeight="650">{support==='kitchen'?'Stena ku kuchyni':'Obvodová stena'}</text>
      <path d={`M18 57H${right+11}V${floor}H18M${right+4} 57V${floor}`} fill="none" stroke="#3b535d" strokeWidth="4"/>
      <rect x={left-130} y={floor-(support==='kitchen'?2100:2250)*scale} width="130"
        height={(support==='kitchen'?2100:2250)*scale-1} fill="#e8eef0" stroke="#667f88"/>
      <text x={left-65} y={floor-65} textAnchor="middle" fontSize="12">{c}</text>
      <path d={`M${left-30} ${floor-174}h15v12h-15z`} fill="#77929b"/>
      <rect x={x} y={y} rx="13" width={w} height={h} fill="#ffedc9" stroke="#94652c" strokeWidth="1.8"/>
      <rect x="198" y={y+31} width="18" height="12" rx="3" fill="#393a35"/>
      <text x="207" y={y+h*.61} textAnchor="middle" fontSize="16" fontWeight="600">115 l</text>
      <path d={`M${207-d.bracketSpanMm*scale/2} ${y+d.bracketFromTopMm*scale}h${d.bracketSpanMm*scale}`} stroke="#94652c" strokeWidth="3" strokeDasharray="4 2"/>
      <rect x={x} y={bottom} width={w} height={d.serviceBelowMm*scale} fill="#d9eee6" stroke="#277361" strokeDasharray="4 3"/>
      {d.portOffsetsMm.map(offset=><rect key={offset} x={204+offset*scale} y={bottom} width="6" height="10" fill="#5c7480"/>)}
      <text x="207" y={bottom+53} textAnchor="middle" fill="#196250" fontWeight="650">Servis</text>
      <text x="207" y={bottom+70} textAnchor="middle" fill="#196250">min. 60 cm</text>
      {[[57,y,'35 cm po strop'],[y,bottom,'105 cm výška'],[bottom,floor,'120 cm od podlahy']].map(([a,b,label])=><g key={label}>
        <path d={`M300 ${a}V${b}M294 ${a}h12M294 ${b}h12`} stroke="#6b848e" fill="none"/>
        <text x="316" y={(Number(a)+Number(b))/2+5}>{label}</text>
      </g>)}
      <path d={`M${x+w-3} ${y+d.bracketFromTopMm*scale}h38l28 -19h12`} stroke="#94652c" fill="none"/>
      <text x="334" y={y+d.bracketFromTopMm*scale-15} fill="#83541d">Záves 45 cm</text>
      <text x={207} y={floor+31} textAnchor="middle">Podlaha</text>
    </g>
  </svg>;
}
