import type { ReactNode } from 'react';
import { defroStudy as d } from '@/lib/archive/defro-review';
import type { RectMm } from '@/lib/twin-interior';

const { plant, tank, dhw, k2, inside, room, clearances:gap }=d;
const { body:b, hopper:h, burner:u, feed, origin }=plant;
const { center:c,stack:{centerMm:s} }=k2;
const { box:w }=dhw;
const xmid = (r:RectMm)=>(r.x0+r.x1)/2;
const ymid = (r:RectMm)=>(r.y0+r.y1)/2;

export const keys = ['K','P','A','T','K2','D','V1'] as const;
export type ComponentKey = typeof keys[number];

function Box({r,inset=0,fill,round=0}:{r:RectMm;inset?:number;fill:string;round?:number}) {
  return <rect x={r.x0+inset} y={-r.y1+inset} width={r.x1-r.x0-2*inset}
    height={r.y1-r.y0-2*inset} rx={round} fill={fill}/>;
}
function Label({x,y,children,light=false}:{x:number;y:number;children:ReactNode;light?:boolean}){
  return <text x={x} y={-y} fill={light?'#fff':'#203047'} stroke={light?'#344d5a':'#fff'} strokeWidth="14"
    paintOrder="stroke" fontWeight="650" fontSize="81" textAnchor="middle" pointerEvents="none">{children}</text>;
}

export function ProposedPlant({names,active}:{names:boolean;active:ComponentKey|null}) {
  const part=(key:ComponentKey)=>({'data-part':key,'data-active':active===key});
  const short=(p:{x:number;y:number})=>[origin.x+p.x,-origin.y-p.y].join(' ');
  return <g className="defro-plant" data-study={d.revision} stroke="#48596b" strokeWidth="6" strokeLinejoin="round">
    <defs>
      <linearGradient id="t107-metal" x2="0.84" y2="1">
        <stop stopColor="#e9eef1"/><stop offset="1" stopColor="#b2c2cb"/>
      </linearGradient>
      <linearGradient id="t107-cylinder" x2="1" y2="0.45">
        <stop stopColor="#657c86"/><stop offset="0.48" stopColor="#465d69"/><stop offset="1" stopColor="#394e5b"/>
      </linearGradient>
    </defs>
    <g {...part('K2')}>
      <title>{`Vonkajší komín K2 a navrhované napojenie Ø${d.k2.diameter} mm`}</title>
      <rect x={k2.stack.facadeXmm} width={s.x-k2.stack.facadeXmm+150} y={-s.y-170} height="340" fill="#45535f"/>
      <path d={`M${c.x} ${-b.y0}V${-c.y}H${s.x}`} fill="none" stroke="#262f39" strokeWidth={k2.diameter}/>
      <circle cx={s.x} cy={-s.y} r={k2.diameterStack/2} fill="#19252d" stroke="#72828a" strokeWidth="12"/>
      <circle cx={c.x} cy={-c.y} r={k2.diameter/2} fill="#262f39"/>
      <path d={`M${c.x} ${-b.y0}V${-c.y}H${s.x}`} fill="none" stroke="#a8bac0" strokeWidth="5" strokeDasharray="36 13 7 13"/>
      {names&&<Label x={s.x} y={s.y+240}>K2</Label>}
    </g>
    <g {...part('K')}>
      <title>{`${plant.model} · čelo ku kuchyni`}</title>
      <Box r={b} fill="url(#t107-metal)" round={9}/>
      <path d={`M${b.x0+5} ${-b.y1+18}h478`} strokeWidth="32" stroke="#233443"/>
      <Box r={u} fill="#7d8f99"/>
      <rect x={u.x0} y={-u.y1} width={u.x1-u.x0} height={u.y1-u.y0-79} rx="6" fill="#263643"/>
      <rect x={u.x0-7} y={-b.y1-10} width="234" height="139" rx="8" fill="#3c4651"/>
      <rect x={u.x0+16} y={-b.y1+18} width="188" height="54" rx="5" fill="#1c2b36"/>
      {names&&<Label x={xmid(b)} y={ymid(b)-40}>K · 15 kW</Label>}
    </g>
    <g {...part('P')}>
      <title>{`Zásobník peliet · ${plant.hopperKg} kg · podávač`}</title>
      <path d={`M${short(feed.inlet)}L${short(feed.outlet)}`} strokeWidth="110" stroke="#889da9"/>
      <path d={`M${short(feed.hoseStart)}L${short(feed.hoseEnd)}`} strokeWidth="72" stroke="#ae7442" strokeLinecap="round"/>
      <rect x={origin.x+feed.outlet.x-feed.motorSize/2} y={-origin.y-feed.outlet.y-feed.motorSize/2}
        width={feed.motorSize} height={feed.motorSize} rx="5" fill="#1b2c37"/>
      <Box r={h} fill="#869eac" round={9}/><Box r={h} inset={17} fill="url(#t107-metal)" round={6}/>
      <rect x={xmid(h)-90} y={-h.y1+64} width="180" height="21" rx="8" fill="#233443"/>
      {names&&<Label x={xmid(h)} y={ymid(h)-32}>P · 180 kg</Label>}
    </g>
    <g {...part('T')}>
      <title>{`${dhw.model} · závesný bojler`}</title>
      <Box r={w} inset={9} round={108} fill="#f3f6f7"/>
      {[w.y0+45,w.y1-45].map(y=><rect key={y} x={w.x0} y={-y-22} width="61" height="44" fill="#c3d0d5"/>)}
      <rect x={w.x1-18} y={-ymid(w)-41} width="21" height="82" rx="5" fill="#5a737f"/>
      {names&&<Label x={xmid(w)} y={ymid(w)-25}>T · 115 l</Label>}
    </g>
    <g {...part('A')}>
      <title>{`${tank.model} · hrdlá ±45° okolo osi ${tank.nozzleDirection}°`}</title>
      {tank.ports.map(({base,end,angle})=><g key={angle}>
        <line x1={base.x} y1={-base.y} x2={end.x} y2={-end.y} stroke="#ad653f" strokeWidth="46"/>
        <circle cx={end.x} cy={-end.y} r="26" fill="#f3dec4" stroke="#98512d"/>
      </g>)}
      <circle cx={tank.x} cy={-tank.y} r={tank.radius} fill="url(#t107-cylinder)"/>
      <circle cx={tank.x} cy={-tank.y} r={tank.cz.K/2} fill="none" stroke="#96a9b2" strokeWidth="5" strokeDasharray="20 18"/>
      <path d={`M${tank.x} ${-tank.y}l${(tank.radius+81)/2} ${-(tank.radius+81)*Math.sqrt(3)/2}`}
        strokeWidth="5" strokeDasharray="32 13" stroke="#c9ded8"/>
      <circle cx={tank.x} cy={-tank.y} r="29" fill="#d9e5e9"/>
      {names&&<>
        <Label x={tank.x} y={tank.y+108} light>A · DBO-S</Label>
        <Label x={tank.x} y={tank.y-143} light>800 l</Label>
      </>}
    </g>
  </g>;
}

function Dimension({from,to,at,vertical=false,value,critical=false,side=1}:{from:number;to:number;at:number;
  vertical?:boolean;value?:string;critical?:boolean;side?:number}){
  const length=to-from;
  return <g transform={vertical?`translate(${at} ${-from}) rotate(-90)`:`translate(${from} ${-at})`}
    color={critical?'#a23b20':'#1c5e93'} pointerEvents="none">
    <path d={`M0 0h${length}M0 -46v92 M${length} -46v92M-18 18l36 -36M${length-18} 18l36 -36`}
      stroke="currentColor" strokeWidth="5.5" fill="none"/>
    <text x={length/2} y={side<0?82:-30} fill="currentColor" fontWeight="700" fontSize="77" textAnchor="middle"
      stroke="#fafcfe" strokeWidth="21" paintOrder="stroke">{value??length}</text>
  </g>;
}

export function PlantMeasures(){
  return <g data-layer="tm-dimensions" pointerEvents="none">
    <Label x={tank.x} y={tank.y-272} light>ØJ {tank.cz.J} · ØK {tank.cz.K}</Label>
    <Dimension from={room.x0} to={room.x1} at={room.y0-241} value="2 619"/>
    <Dimension from={room.y0} to={room.y1} at={room.x0-189} vertical value="2 711"/>
    <Dimension from={d.exterior.startYmm} to={d.exterior.startYmm+d.exterior.widthMm} at={room.x1+185} vertical/>
    <Dimension from={d.door.startMm} to={d.door.startMm+d.door.widthMm} at={room.y1+145} />
    <Dimension from={b.y1} to={inside.y1} at={b.x1-17} vertical critical value={String(gap.bodyToNorth)}/>
    <Dimension from={b.x1} to={inside.x1} at={ymid(b)} critical/>
    <Dimension from={inside.y0} to={b.y0} at={b.x0+57} vertical critical/>
    <Dimension from={tank.x+tank.radius} to={h.x0} at={tank.y-160}/>
    <Dimension from={tank.y+tank.radius} to={w.y0} at={w.x1-55} vertical/>
    <Dimension from={inside.x0} to={tank.x-tank.radius} at={tank.y}/>
    <Dimension from={inside.y0} to={tank.y-tank.radius} at={tank.x} vertical/>
    <Dimension from={c.x} to={s.x} at={c.y+133} value="osi 1 171"/>
  </g>;
}

export function CheckEnvelope(){
  const required=plant.frontRequired;
  return <g data-layer="tm-service" pointerEvents="none">
    <path d={`M${b.x0} ${-b.y1}v${-required}h${b.x1-b.x0}v${required}Z`} fill="#d96d32" fillOpacity=".08"
      stroke="#bd4520" strokeWidth="9" strokeDasharray="26 16"/>
    <rect x={b.x1} y={-b.y1-plant.cz.A} width={plant.cz.C1-plant.cz.C} height={plant.cz.A}
      fill="#d2562b" stroke="#ad3516" strokeWidth="8" fillOpacity=".28" strokeDasharray="23 14"/>
    <rect x={b.x0} y={-inside.y1-gapToWall()} width={plant.cz.A} height={gapToWall()} fill="#b53f29" fillOpacity=".26"/>
    <path d={`M${b.x1} ${-b.y0}h${plant.sideRequired}v${-plant.cz.I}H${b.x1}M${b.x0} ${-b.y0}v${plant.sideRequired}h${plant.cz.A}v${-plant.sideRequired}`}
      fill="#d2562b" stroke="#ad3516" strokeWidth="8" fillOpacity=".16" strokeDasharray="24 15"/>
    <Label x={xmid(b)} y={inside.y1+122} light>−{gapToWall()}</Label>
    <Label x={b.x1+245} y={ymid(b)} light>−{plant.sideRequired-gap.east}</Label>
    <Label x={xmid(b)} y={inside.y0-122} light>−{plant.sideRequired-gap.rear}</Label>
    <Label x={b.x1+260} y={b.y1+177} light>C1?</Label>
  </g>;
}
function gapToWall(){return plant.frontRequired-gap.bodyToNorth;}
