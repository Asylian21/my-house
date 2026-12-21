import { outlets, roof } from '@/lib/roof-drainage';
import { buffer, crossings, drivewayDrain, filter, gardenBasin, gardenTap, gardenTank as tank,
  greenhouse, nodes, runs, trace, type XY } from '@/lib/rainwater-site';
import { GARDEN_POOL, POOL_SURROUND_DECK, POOL_TECHNOLOGY_SHAFT, SITE_SURFACES,
  TERRACE_ZONES_D1, UTILITY_ROUTES, WOODCOURT_PAVING, WOODCOURT_ROOF_MM } from '@/lib/twin-active-site';
import { PARCEL_PATH } from '@/lib/plan-site';
import type { Outlet } from './roof-drawing';

const water='#036980',ink='#21384d',drive='#997041',reserve='#5b5998',garden='#37734b',orange='#bb5a16';
const p=roof.parameters;
const label=(s:string,x:number,y:number,colour=ink,size=365,anchor:'start'|'middle'|'end'='middle')=>
  <text x={x} y={-y} fill={colour} fontSize={size} textAnchor={anchor} fontWeight="600">{s}</text>;
const rect=(r:{x0:number;x1:number;y0:number;y1:number},fill:string,stroke='none')=>
  <rect x={r.x0} y={-r.y1} width={r.x1-r.x0} height={r.y1-r.y0} fill={fill} stroke={stroke} strokeWidth="22"/>;
const walk=(v:readonly {x:number;y:number}[])=>v.map(t=>[t.x,-t.y].join(',')).join(' ');
const path=(a:readonly number[][])=>'M'+a.map(([x,y])=>x+','+(-y)).join('L');
const bed=gardenBasin;
export const rainView=[-2000,-25900,34700,27550] as const;
export const siteLayers={roof:'Zberače strechy',drive:'Vjazd',garden:'Závlaha a záhon',utilities:'Ostatné siete',shafts:'Revízie a kóty'};
export type SiteLayers=Record<keyof typeof siteLayers,boolean>;

function Parcel(){
  const shell=GARDEN_POOL.copingFootprintMm;
  return <g>
    <defs>
      <pattern id="rain-timber" width="172" height="172" patternUnits="userSpaceOnUse">
        <rect width="172" height="172" fill="#ecdfca"/><path d="M0 0V172" stroke="#d3bf9e" strokeWidth="16"/>
      </pattern>
      <pattern id="rain-cells" width="600" height="600" patternUnits="userSpaceOnUse">
        <rect width="600" height="600" fill="#e1e2f5"/><path d="M0 600V0H600" fill="none" stroke="#c6c7e4" strokeWidth="35"/>
      </pattern>
      <clipPath id="rain-limit"><path d={PARCEL_PATH}/></clipPath>
    </defs>
    <path d={PARCEL_PATH} fill="#edf2ea" stroke="#94a99c" strokeWidth="46"/>
    <g clipPath="url(#rain-limit)">
      {[SITE_SURFACES.driveway,SITE_SURFACES.entry,SITE_SURFACES.sideEntryApproach].map((s,i)=>
        <polygon key={i} points={walk(s.polygonMm)} fill="#dce1e1"/>)}
      {rect(WOODCOURT_PAVING,'#e1e4e0')}
      <polygon points={walk(WOODCOURT_ROOF_MM)} stroke="#9e937d" strokeWidth="28" fill="#d4c7b2"/>
      {TERRACE_ZONES_D1.flatMap(zone=>zone.rectsMm.map((r,i)=><g key={zone.id+i}>{rect(r,'url(#rain-timber)')}</g>))}
      {rect(POOL_SURROUND_DECK.outerBoundsMm,'url(#rain-timber)')}
      <polygon points={walk(shell)} fill="#c1e1ed" stroke="white" strokeWidth="80"/>
      {label('BAZÉN',GARDEN_POOL.centerMm.x,GARDEN_POOL.centerMm.y-145,'#446f83',405)}
      {rect(POOL_TECHNOLOGY_SHAFT.outerFootprintMm,'#fcf5e8','#ab9175')}
      {rect(POOL_TECHNOLOGY_SHAFT.hatch.footprintMm,'#d7c6a9','#88735a')}
      {rect(greenhouse,'#d3e2d5','#93aea2')}
      <path d="M480 -19270L2600 -21900M480 -21900L2600 -19270" stroke="#93aea2" strokeWidth="36"/>
      {label('Skleník',1520,18670,garden,360)}
      {roof.faces.map((f,i)=><polygon key={f.id} points={f.vertexIndices.map(j=>{
        const v=roof.vertices[j];return v.xMm+','+(-v.yMm);
      }).join(' ')} fill={['#e3eaee','#f1f5f8','#e3eaee','#dce5eb'][i]} stroke="#a3b2bf" strokeWidth="26"/>)}
    </g>
    {label('DOM 6012/26   ·   DAŽĎOVÁ VODA  /  C · B · B',-650,24440,ink,440,'start')}
    {label('U L I C A',15300,-1020,'#67768a',400)}
    <path d="M600 840H5600 M600 680V1000 M3100 680V1000 M5600 680V1000" stroke="#6b797c" strokeWidth="49"/>
    {label('5 m',3100,-590,'#556773',375)}
  </g>;
}

function Utilities(){
  return <g clipPath="url(#rain-limit)">
    {rect({x0:12731,x1:13631,y0:337,y1:1537},'#cfdfef','#6791c3')}
    {rect({x0:16714,x1:19874,y0:483,y1:2483},'#f0e2e1','#bb918e')}
    {label('Žumpa',18294,1340,'#925653')}
    {UTILITY_ROUTES.filter(r=>!['rainwater','contextNetworks'].includes(r.layer)).map(r=>
      <polyline key={r.id} points={walk(r.pointsMm)} fill="none" strokeWidth="58" strokeDasharray="155 90"
        stroke={r.layer==='water'?'#417abb':r.layer==='sewer'?'#bd726c':'#d09132'}/>)}
  </g>;
}

const shift:XY[]=[[0,-865],[0,-865],[0,-865],[970,0],[970,0],[970,0],[-1000,0],[-1000,0],[0,900],[0,900]];
const palette={roof:water,filtered:water,overflow:reserve,drive,irrigation:garden,lift:reserve};

export function RainDrawing({selected,select,show}:{selected:Outlet;select:(o:Outlet)=>void;show:SiteLayers}){
  const route=trace(selected);
  return <g fontFamily="Arial, sans-serif" fill={ink}>
    <Parcel/>
    {show.utilities&&<Utilities/>}
    {show.garden&&<g>
      <ellipse cx={bed.x} cy={-bed.y} rx={bed.rx} ry={bed.ry} fill="#cee3c9" stroke="#669373" strokeDasharray="110 58" strokeWidth="38"/>
      <ellipse cx={bed.x} cy={-bed.y} rx={bed.rx-375} ry={bed.ry-495} fill="#b9d8b8"/>
      {label('Dažďový',bed.x,18170,garden)}
      {label('záhon*',bed.x,17700,garden)}
    </g>}
    {rect(buffer,'url(#rain-cells)',reserve)}
    <circle cx={tank.x} cy={-tank.y} r={tank.radius} fill="#c1e5ec" stroke={water} strokeWidth="42"/>
    {runs.map(({kind,points,name})=>{
      const pressure=kind==='lift'||kind==='irrigation';
      if(pressure?!show.garden:kind==='drive'?!show.drive:!show.roof)return null;
      const color=palette[kind];
      return <g key={name}>
        <path d={path(points)} fill="none" stroke="#fff" strokeWidth="168" strokeLinejoin="round"/>
        <path d={path(points)} fill="none" stroke={color} strokeWidth={pressure?70:96} strokeLinejoin="round"
          strokeDasharray={pressure?'152 108':undefined}/>
        {points.slice(1).map(([X,Y],i)=>{
          const [x,y]=points[i],angle=Math.atan2(y-Y,X-x)*180/Math.PI;
          if(Math.hypot(X-x,Y-y)<1050)return null;
          return <path key={i} d="M-148 -164L125 0 -148 164Z" fill={color}
            transform={`translate(${(x+X)/2} ${-(y+Y)/2}) rotate(${angle})`}/>;
        })}
      </g>;
    })}
    {show.drive&&<path d={`M${drivewayDrain.x0} ${-drivewayDrain.y}H${drivewayDrain.x1}`} stroke={drive} strokeWidth="195"/>}
    {show.roof&&<g>
      {outlets.map(o=><path key={o.id} d={`M${o.x} ${-o.y}L${o.endX} ${-o.endY}`} stroke={water} strokeWidth="82" strokeDasharray="143 72"/>)}
      <path d={path(route.points)} stroke="#d98132" strokeWidth="118" fill="none" strokeLinejoin="round"/>
    </g>}
    {show.shafts&&nodes.map(({x,y,id,size})=>{
      if(id.startsWith('V')?!show.drive:!show.roof||id==='F')return null;
      return <g key={id}>
        <circle cx={x} cy={-y} r={size/2} fill="white" stroke={id.startsWith('V')?drive:ink} strokeWidth="49"/>
        {!id.startsWith('Z')&&label(id,x+(x>21000?685:-625),y+(id==='R3'?400:-115),'#374f64',309)}
      </g>;
    })}
    <circle cx={filter.x} cy={-filter.y} r={filter.diameter/2} fill={water}/>
    {label('F',filter.x,filter.y-140,'white',390)}
    {label('AN',tank.x,tank.y+100,water,495)}
    {label(tank.volume.toString().replace('.',',')+' m³',tank.x-80,tank.y-414,water,337)}
    {label('RN   ·   '+buffer.reserve+' m³',10630,21120,reserve,462)}
    {label('Rezerva',10630,20560,reserve,352)}
    {show.garden&&<circle cx={gardenTap[0]} cy={-gardenTap[1]} r="170" fill={garden} stroke="#fff" strokeWidth="48"/>}
    {show.shafts&&<g>
      <path d="M14950 -18400V-19725 M14760 -18400H15140 M14760 -19725H15140" stroke={ink} strokeWidth="32"/>
      {label('1 325',14160,19330,ink,325)}
      {label('Ø 2 550',tank.x,22595,ink,362)}
      {label('4 800 × 2 400',10600,22660,ink,362)}
    </g>}
    {show.utilities&&crossings.filter(c=>c.line==='V'?show.drive:show.roof).map(c=><g key={c.line+c.name}>
      <circle cx={c.x} cy={-c.y} r="242" fill="#fff5e3" stroke={orange} strokeWidth="45"/>
      {label('!',c.x,c.y-129,orange,370)}
    </g>)}
    {show.roof&&outlets.map((o,i)=>{
      const active=o.id===selected.id,[dx,dy]=shift[i];
      return <g key={o.id} role="button" aria-pressed={active} tabIndex={0} style={{cursor:'pointer'}}
        aria-label={o.id+' · '+o.run.title} onClick={()=>select(o)}
        onKeyDown={e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();select(o);}}}>
        <circle cx={o.x} cy={-o.y} r="192" fill={active?orange:water} stroke="white" strokeWidth="55"/>
        <g transform={`translate(${o.x-dx} ${-o.y+dy})`}>
          <rect x="-543" y="-302" width="1086" height="604" rx="125" fill={active?orange:ink}/>
          {label(o.id,0,-125,'#fff',357)}
          <circle r="636" fill="transparent"/>
        </g>
      </g>;
    })}
    {label(show.roof?'ZVOD '+selected.id+'   →   FILTER   →   AN':'DOM 6012/26',15100,7500,show.roof?orange:ink,452)}
    {label('Revízne šachty  R · C     /     Vjazd  V',15100,6420,'#455e73',376)}
    {show.utilities&&label('!   Preveriť výšku križovania',15100,5620,'#975018',365)}
    {show.garden&&label('* Podľa miestnej vsakovacej skúšky',p.wingRidgeXmm,15400,garden,342)}
  </g>;
}
