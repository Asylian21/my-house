import { K1 } from '@/lib/kylie-masonry';
import { SCENE_CENTER_MM } from '@/lib/twin-render-frame';
import { at, divides, eaves, edge, outlets, roof, seams, skins, solar, type Eave, type XYZ } from '@/lib/roof-drainage';
import { catchment, valleyFootprint, valleyM2 } from '@/lib/roof-catchments';
import { HOUSE } from '@/lib/twin-active-house';

const p=roof.parameters;
const ink='#26374b', muted='#576d84', water='#007887', light='#97eee1', accent='#b45d28';
const format=(n:number)=>Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const pt=([x,y]:XYZ)=>x+','+(-y);
const segment=(r:Eave,a:number,b:number,d:number)=>'M'+pt(at(r,a,d,0))+' L'+pt(at(r,b,d,0));
export const layers={folds:'Krytina a falce',flow:'Smer odtoku',area:'Zberná plocha',pipes:'Zvody pod terén',dimensions:'Kóty',section:'Rez žľabom'};
export type Layers=Record<keyof typeof layers,boolean>;
export type Outlet=typeof outlets[number];
export const sheetBox=[4180,-24100,26200,23500] as const;
const elevations=[['MAIN_FRONT',16140,5060,90],['MAIN_GARDEN',15550,8960,-90],
  ['WING_INNER',22770,13700,180],['WING_OUTER',26190,14050,0]] as const;

function Section({outlet:o}:{outlet:Outlet}){
  const r=o.run;
  const {face,lip,cut,crownZ,lipZ,cutZ,apronZ,invertZ,pipeDepth,pipeAxis,bedEnd,spillZ,spillHeight}=edge;
  const z=p.eavesElevationMm,d=r.scale;
  const top=(crownZ-z),rim=lipZ-z,bottom=invertZ-z,bend=cutZ-z;
  const x=pipeAxis-pipeDepth/2;
  const wall=HOUSE.exteriorWall;
  return <g transform="translate(6460 -21950)">
    <rect width="12450" height="8760" rx="220" fill="white" stroke="#cad6df" strokeWidth="30"/>
    <text x="540" y="790" fontSize="385" fontWeight="700">Rez odkvapovou hranou</text>
    <text x="11890" y="790" fontSize="348" fontWeight="700" fill={water} textAnchor="end">{o.id} · {r.title}</text>
    <path d="M540 1170H11900" stroke="#d4dfe8" strokeWidth="24"/>
    <g transform="translate(3000 4650) scale(12 -12)" strokeWidth="2" strokeLinejoin="round">
      <rect x="0" y="-234" width={wall.insulationMm} height="234" fill="url(#rw-insulation)" stroke="#8193a6"/>
      <rect x={wall.insulationMm} y="-234" width={wall.masonryMm} height="234" fill="url(#rw-wall)" stroke="#8392a2"/>
      <path d={`M${cut*d} ${bend} L420 ${420*bend/(cut*d)} V0 H${cut*d}Z`} fill="#e1e9ed" stroke="#a2afb9"/>
      <path d={`M${cut*d} ${bend} L420 ${420*bend/(cut*d)}`} stroke={ink} strokeWidth="7"/>
      <path d={`M${face*d} ${apronZ-z} V${top} L${lip*d} ${rim} V${bottom} H${bedEnd*d} L${(cut+6)*d} ${bend-20} V${bend-14} H${(cut-2)*d} V${bend}`}
        fill="none" stroke={ink} strokeWidth="6"/>
      <path d={`M${lip*d} ${bottom+3} H${bedEnd*d} L${(bedEnd+43)*d} ${bottom+26} H${lip*d}Z`} fill="#8ad9df"/>
      <rect x={x} y="-235" width={pipeDepth} height={bottom+5} fill="#eaf9fa"/>
      <path d={`M${x} -235 V${bottom} M${x+pipeDepth} -235 V${bottom}`} stroke={water} strokeWidth="4" fill="none"/>
      <path d={`M${x-6} ${bottom+4}h${pipeDepth+12}`} stroke={ink} strokeWidth="7" strokeDasharray="5 3"/>
      <path d={`M${pipeAxis} 10 v-168 m-13 18 13 -18 13 18`} stroke={water} fill="none" strokeWidth="5"/>
      <path d={`M${lip*d} ${spillZ-z+spillHeight/2} l-122 -9 m17 10 -17 -10 19 -8`} stroke={accent} fill="none" strokeWidth="4" strokeDasharray="10 3"/>
      <path d={`M${cut*d+56} ${bend+81} l-142 -95 m4 24 -4 -24 26 1`} stroke={water} strokeWidth="5" fill="none"/>
    </g>
    <g fontSize="335" fontWeight="550">
      <text x="540" y="2180" fill={accent}>Poistný prepad</text>
      <path d="M1470 2420V3030L2110 3500" stroke={accent} strokeWidth="25" fill="none"/>
      <text x="560" y="5990" fill={water}>Zvod</text><text x="560" y="6410" fill={water}>{edge.pipeWidth} × {pipeDepth}</text>
      <path d="M1900 6150H3570" stroke={water} strokeWidth="28" fill="none"/>
      <text x="9570" y="2440">Falcovaný</text><text x="9570" y="2860">plech</text>
      <path d="M9350 2730H8510L7780 2140" stroke={muted} strokeWidth="24" fill="none"/>
      <text x="9570" y="4320">Žľab</text>
      <path d="M9360 4220H7220L4620 3820" stroke={muted} strokeWidth="24" fill="none"/>
      <text x="9570" y="5900">Murivo</text><text x="9570" y="6320">{wall.masonryMm} mm</text>
      <path d="M9340 6100H7870" stroke={muted} strokeWidth="24"/>
      <text x="3000" y="8210">Izolácia {wall.insulationMm} mm</text>
      <path d="M3000 7650H5400 M3000 7540V7770 M5400 7540V7770" stroke={muted} strokeWidth="26"/>
      <text x="11900" y="8210" textAnchor="end" fill={muted} fontSize="300">Schéma · rozmery v mm</text>
    </g>
  </g>;
}

function Dimensions(){
  const dim=(x:number,y:number,n:number,turn=0)=> <g transform={`translate(${x} ${-y}) rotate(${turn})`}>
    <path d={`M0 0H${n} M0 -172V175 M${n} -172V175 M-84 84l168 -168 M${n-84} 84l168 -168`} stroke={muted} strokeWidth="23"/>
    <text x={n/2} y="-157" textAnchor="middle" fontSize="340" fontWeight="600">{format(n)}</text>
  </g>;
  return <g>{dim(p.minXmm,1430,p.maxXmm-p.minXmm)}{dim(29730,p.wingEndYmm,p.wingEndYmm-p.frontEaveYmm,90)}
    {dim(p.wingInnerEaveXmm,23050,p.maxXmm-p.wingInnerEaveXmm)}
    {dim(5250,p.frontEaveYmm,p.gardenEaveYmm-p.frontEaveYmm,-90)}
    {dim(p.minXmm,12580,p.wingInnerEaveXmm-p.minXmm)}
    {dim(19640,p.gardenEaveYmm,p.wingEndYmm-p.gardenEaveYmm,-90)}
  </g>;
}

function Roofing(){
  const c=solar.firstModuleCenterMm;
  const width=Math.round(1000*solar.moduleSlopeLengthMm*Math.cos(Math.atan2(
    p.ridgeElevationMm-p.eavesElevationMm,p.wingRidgeXmm-p.wingInnerEaveXmm)))/1000;
  const shaft=K1.shaft;
  return <g>
    {seams.map(s=><path key={s.id} d={`M${s.start.xMm} ${-s.start.yMm}L${s.end.xMm} ${-s.end.yMm}`} stroke="#fff" opacity=".36" strokeWidth="29"/>)}
    {Array.from({length:solar.moduleCount},(_,i)=><rect key={i} x={c.x+(i%solar.rows)*solar.rowStepMm.x-width/2}
      y={-c.y-Math.floor(i/solar.rows)*solar.columnStepMm.y-solar.moduleRidgeWidthMm/2}
      width={width} height={solar.moduleRidgeWidthMm} rx="24" fill="url(#rw-pv)" stroke="#eef5fc" strokeWidth="23"/>)}
    <rect x={SCENE_CENTER_MM.x+shaft.x-shaft.width/2} y={shaft.y-SCENE_CENTER_MM.y-shaft.width/2} width={shaft.width} height={shaft.width}
      fill={ink} stroke="white" strokeWidth="58"/>
  </g>;
}

export function RoofDrawing({show,selected,select}:{show:Layers;selected:Outlet;select:(outlet:Outlet)=>void}){
  const basin = catchment(selected);
  const polygon = (vertices: ReadonlyArray<readonly [number, number]>) => vertices.map(([x,y])=>x+','+(-y)).join(' ');
  const m2 = (n: number) => n.toFixed(2).replace('.',',');
  return <g fill={ink} fontFamily="Arial, sans-serif">
    <defs>
      <pattern id="rw-wall" patternUnits="userSpaceOnUse" width="48" height="32"><rect width="48" height="32" fill="#e6e3dc"/><path d="M0 0H48 M0 16H48 M12 0V16 M36 16V32" stroke="#afa994" strokeWidth="1.2"/></pattern>
      <pattern id="rw-insulation" patternUnits="userSpaceOnUse" width="20" height="20"><rect width="20" height="20" fill="#eef5f7"/><path d="M0 20L20 0" stroke="#9eb4c0" strokeWidth="1.5"/></pattern>
      <pattern id="rw-pv" patternUnits="userSpaceOnUse" width="180" height="170"><rect width="180" height="170" fill="#283f56"/><path d="M0 170V0H180" stroke="#607488" strokeWidth="18"/></pattern>
      <pattern id="rw-valley" width="160" height="160" patternUnits="userSpaceOnUse" patternTransform="rotate(42)">
        <rect width="160" height="160" fill="#e1ae6d" fillOpacity=".16"/>
        <path d="M0 0V160" stroke="#ffc584" strokeWidth="48"/>
      </pattern>
      <linearGradient id="rw-main" x2="0" y2="1"><stop stopColor="#8294a8"/><stop offset="1" stopColor="#586b7f"/></linearGradient>
      <linearGradient id="rw-cross"><stop stopColor="#647586"/><stop offset="1" stopColor="#8c9aab"/></linearGradient>
    </defs>
    {show.dimensions&&<Dimensions/>}
    {show.section&&<Section outlet={selected}/>}
    <polygon points={HOUSE.footprintMm.map(q=>q.x+','+(-q.y)).join(' ')} fill={ink} stroke={ink} strokeWidth="55"/>
    {skins.map(({face,vertices},i)=><polygon key={face} points={vertices.map(v=>v.xMm+','+(-v.yMm)).join(' ')}
      fill={['url(#rw-main)','#64788e','url(#rw-cross)','#536477'][i]}/>)}
    {show.folds&&<Roofing/>}
    {show.area && <g pointerEvents="none">
      <polygon points={polygon(basin.polygon)} fill="#eeb169" fillOpacity=".25"
        stroke="#f8c083" strokeDasharray="160 92" strokeWidth="39" strokeLinejoin="round"/>
      {basin.receivesValley && <polygon points={polygon(valleyFootprint)} fill="url(#rw-valley)" stroke="#ffcb88" strokeWidth="35"/>}
      <text x="28040" y="-790" textAnchor="end" fill="#934508" fontSize="301" fontWeight="650">
        {selected.id} · {m2(basin.direct)} m²{basin.receivesValley ? '  +  úžľabie '+m2(valleyM2)+' m²' : ' priamo'}
      </text>
    </g>}
    {[...roof.ridges,roof.valley,roof.hip].map(line=>{
      const a=roof.vertices[line.startVertexIndex], b=roof.vertices[line.endVertexIndex];
      return <path key={line.id} d={`M${a.xMm} ${-a.yMm} L${b.xMm} ${-b.yMm}`} stroke={line.kind==='VALLEY'?'#dcecef':ink} strokeWidth="85" strokeLinejoin="round"/>;
    })}
    {show.flow&&elevations.map(([id,x,y,angle])=><g key={id} transform={`translate(${x} ${-y}) rotate(${angle})`}>
      <path d="M-830 0H760 M406 -252L760 0 406 252" stroke="white" strokeLinecap="round" fill="none" strokeWidth="85"/>
    </g>)}
    {eaves.map(r=><g key={r.face}>
      <path d={segment(r,r.from,r.to,145)} stroke={light} strokeWidth="96" fill="none" strokeLinecap="round"/>
      {show.flow&&r.stations.map((station,i)=>{
        const high=divides(r);
        return [high[i],high[i+1]].map(top=>{
          const [x,y]=at(r,(station+top)/2,145,0);
          const angle=(r.scale<1?-90:0)+(top>station?180:0);
          return <path key={top} d="M-110 -120L60 0 -110 120" transform={`translate(${x} ${-y}) rotate(${angle})`}
            stroke={light} strokeWidth="60" fill="none" strokeLinecap="round"/>;
        });
      })}
    </g>)}
    <text x="17240" y="-790" fontWeight="700" letterSpacing="80" textAnchor="middle" fontSize="314">U L I C A</text>
    <text x="6500" y="-23000" fill={muted} fontSize="350" fontWeight="700" letterSpacing="32">DOM 6012/26  ·  STRECHA  /  C · B · B</text>
    {show.pipes&&outlets.map(o=>{
      const [x,y]=o.run.point(o.station,edge.pipeAxis,0);
      const isActive=o.id===selected.id;
      const [u,v]=o.run.point(o.station,-855,0);
      return <g key={o.id} role="button" aria-label={o.id+' · '+o.run.title} aria-pressed={isActive} tabIndex={0}
        style={{cursor:'pointer'}} onClick={()=>select(o)}
        onKeyDown={event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();select(o);}}}>
        <path d={`M${x} ${-y}L${o.endX} ${-o.endY}`} stroke={water} strokeWidth="83" strokeDasharray="125 65"/>
        <circle cx={x} cy={-y} r={isActive?212:155} fill={isActive?'#f4af56':water} stroke="white" strokeWidth="54"/>
        <rect x={u-437} y={-v-243} width="874" height="486" rx="114" fill={isActive?ink:'#e2f2f2'} stroke={isActive?ink:'#9dcbce'} strokeWidth="24"/>
        <text x={u} y={-v+105} fill={isActive?'white':'#075664'} fontSize="300" fontWeight="700" textAnchor="middle">{o.id}</text>
        <circle cx={u} cy={-v} r="595" fill="transparent"/>
      </g>;
    })}
  </g>;
}
