import { OUTDOOR_UNITS } from '@/lib/technical-design';
import { CODED_OPENINGS, SITE_BOUNDARY } from '@/lib/plan-export';
import { HOUSE_SETBACKS, PARCEL_PATH, PARCEL_BOUNDS } from '@/lib/plan-site';
import { HOUSE, SIDE_ENTRY_APPROACH } from '@/lib/twin-active-house';
import { PLAN_ITEMS_ALL, PLAN_ROOMS } from '@/lib/plan-documentation';
import { CHOPPING_BLOCK, FIREWOOD_RACK, RETURN_RACK, ROAD_CONTEXT, SIDE_GATE_LEAF, SITE_FENCE, WOODCOURT_FENCE, WOODCOURT_PAVING, WOODCOURT_ROOF_MM, type Point2Mm } from '@/lib/twin-active-site';

// Avoid engine-dependent last digits in SVG attributes during hydration.
const svgNumber = (n: number) => Number(n.toFixed(8));
const svgPoints = (points: readonly Point2Mm[]) => points.map(p => `${svgNumber(p.x)},${svgNumber(-p.y)}`).join(' ');

// Include the verge and dropped kerb in the live plan and its SVG export.
const curb = ROAD_CONTEXT.sideCurbAccessMm;
const door = CODED_OPENINGS.find(o => o.item.id.endsWith(SIDE_ENTRY_APPROACH.accessOpeningId))!.item;
const doorLeaf = door.meshes.find(m => m.name.includes('krídlo otvárané von'))!.rect;
const doorRadius = doorLeaf.y1 - doorLeaf.y0;
const houseX = HOUSE.facades.east.faceXmm;
export const ACTIVE_PARCEL_BOUNDS = {
  ...PARCEL_BOUNDS,
  x1: Math.max(PARCEL_BOUNDS.x1, curb.transitionStart.x + 550, curb.transitionEnd.x + 550),
};

export function SideDoorSwing() {
  return <g pointerEvents="none" data-opening-swing="EAST-03" transform={`translate(${houseX} ${-doorLeaf.y1})`} fill="none">
      <path d={`M0 ${doorRadius} A${doorRadius} ${doorRadius} 0 0 0 ${doorRadius} 0`} stroke="#697772" strokeWidth="18"/>
      <path d={`M0 0 H${doorRadius}`} stroke="#363f40" strokeWidth={doorLeaf.x1-doorLeaf.x0}/>
    </g>;
}

function SideAccess() {
  const approach = SIDE_ENTRY_APPROACH;
  const gate = SITE_FENCE.sidePedestrianGate;
  const { curbDepthMm, solidPanelDepthMm } = SITE_FENCE.visualProposal;
  const post = gate.postSizeMm;
  const { hingeMm, startMm, endMm, openStartMm, openEndMm, swingSign } = SIDE_GATE_LEAF;
  const radius = svgNumber(Math.hypot(endMm.x - hingeMm.x, endMm.y - hingeMm.y));
  const angle = (Math.atan2(endMm.x - startMm.x, endMm.y - startMm.y) * 180 / Math.PI).toFixed(8);
  const axisY = (gate.physicalStartMm.y + gate.physicalEndMm.y) / 2;
  return <g>
    <polygon data-road-approach={approach.accessOpeningId} points={svgPoints(approach.roadReservePolygonMm)} fill="#e1dfd5" stroke="#aaa99d" strokeWidth="14"/>
    <polygon data-approach={approach.accessOpeningId} points={svgPoints(approach.privatePolygonMm)} fill="#d8d7cd" stroke="#aaa99d" strokeWidth="14"/>
    <path d={`M${HOUSE.facades.east.faceXmm} ${-axisY} H${(curb.gateStart.x + curb.gateEnd.x) / 2}`}
      fill="none" stroke="#868c83" strokeWidth="12" strokeDasharray="160 50 30 50"/>
    <polyline points={svgPoints([curb.transitionStart, curb.gateStart, curb.gateEnd, curb.transitionEnd])}
      fill="none" stroke="#808680" strokeWidth="48"/>
    <polyline points={svgPoints([curb.gateStart, curb.gateEnd])} fill="none" stroke="#faf9f2" strokeWidth="24"/>
    <SideDoorSwing/>
    {SITE_FENCE.physicalFixedRuns.filter(run => run.id.startsWith('FENCE-PHYSICAL-EAST-') || run === WOODCOURT_FENCE).map(run => <g key={run.id} data-site-object={run.id} fill="none">
      <polyline points={svgPoints(run.pointsMm)} stroke="#b7beb8" strokeWidth={curbDepthMm}/>
      <polyline points={svgPoints(run.pointsMm)} stroke="#596664" strokeWidth={solidPanelDepthMm}/>
      {run === WOODCOURT_FENCE && <g fill="#36413f">
        <title>Plný antracitový plot pri drevníku</title>
        {[.5,1].map(t=><rect key={t} x={run.pointsMm[0].x*(1-t)+run.pointsMm[1].x*t-40} y={-run.pointsMm[0].y-40} width="80" height="80"/>)}
      </g>}
    </g>)}
    <g data-site-object={gate.id} role="img" aria-label="Bočná bránka s otváraním do dvora k obývačke" fill="none">
      <title>{`Bránka k technickej miestnosti · priechod ${gate.clearWidthMm} mm`}</title>
      <polyline points={svgPoints([startMm, endMm])} stroke="#596664" strokeWidth="24" strokeDasharray="90 55"/>
      <path d={`M${svgPoints([endMm])} A${radius} ${radius} 0 0 ${swingSign<0?1:0} ${svgPoints([openEndMm])}`} stroke="#697772" strokeWidth="18"/>
      <polyline data-gate-open={gate.id} points={svgPoints([openStartMm, openEndMm])} stroke="#363f40" strokeWidth={solidPanelDepthMm}/>
      {gate.supportPostCentersMm.map((p,i)=><rect key={i} x={-post/2} y={-post/2} width={post} height={post}
        fill="#363f40" transform={`translate(${p.x} ${-p.y}) rotate(${angle})`}/>)}
      <circle cx={hingeMm.x} cy={-hingeMm.y} r="30" fill="#faf9f2" stroke="#363f40" strokeWidth="17"/>
    </g>
  </g>;
}

function WoodcourtSurface() {
  const {x0,x1,y0,y1,columns,rows} = WOODCOURT_PAVING;
  const width = (x1-x0)/columns, height = (y1-y0)/rows;
  return <g>
    <g role="img" aria-label="Štrkový odkvapový chodník">
      <rect x={houseX} y={-y1} width={x0-houseX} height={y1-y0} fill="#d1d1cb"/>
      {Array.from({length:7},(_,i)=><path key={i} d={`M${svgNumber(houseX+(i+.5)*(x0-houseX)/7)} ${-y1+16} V${-y0-16}`}
        stroke="#a9aca5" strokeWidth="23" strokeLinecap="round" strokeDasharray="6 76 16 70 4 58" strokeDashoffset={i*63}/>)}
    </g>
    <g data-site-object="SITE-WOODCOURT-PAVING" role="img" aria-label="Betónová dlažba pod drevníkom a klátom">
      <rect x={x0} y={-y1} width={x1-x0} height={y1-y0} fill="#949188"/>
      {Array.from({length:rows*columns},(_,i)=><rect key={i}
        x={svgNumber(x0+(i%columns)*width+2)} y={svgNumber(-y1+Math.floor(i/columns)*height+2)}
        width={svgNumber(width-4)} height={svgNumber(height-4)}
        fill={['#e3e1da','#e6e4dd','#e4e2dc','#e2dfd8'][i%4]}/>)}
    </g>
  </g>;
}

function FirewoodRows({rack}:{rack: typeof FIREWOOD_RACK | typeof RETURN_RACK}) {
  const { id, label, centerMm, along, widthMm, depthMm, bays, rows } = rack;
  const rotation = (Math.atan2(-along.y, along.x) * 180 / Math.PI).toFixed(8);
  const frame = 40, bayPitch = (widthMm - frame) / bays;
  const logs = Math.max(1, Math.round((bayPitch - frame) / 140));
  const pitch = (bayPitch - frame) / logs;
  const rowDepth = (depthMm - 2*frame) / rows;
  // Align each fall arrow with a frame divider, clear of the firewood label.
  const divider = svgNumber(-widthMm/2 + frame/2 + (bays-1)*bayPitch);
  const tip = svgNumber(depthMm*.34);
  const arrow = `M0 ${-tip} V${tip} m-84 -105 L0 ${tip} l84 -105`;
  return <g data-site-object={id} role="img" aria-label={label} transform={`translate(${centerMm.x} ${-centerMm.y}) rotate(${rotation})`}>
    <title>{`${label} · ${Math.round(widthMm)} × ${depthMm} mm · ${rows===1?'jeden rad':'dva rady'}`}</title>
    {Array.from({length:bays},(_,bay)=><g key={bay} transform={`translate(${-widthMm/2 + frame + bay*bayPitch} 0)`}>
      {Array.from({length:rows},(_,row)=><g key={row} transform={`translate(0 ${rowDepth*(row-rows/2)})`}>
        {Array.from({length:logs},(_,i)=>{
          const x = i*pitch, seed = i+bay+row;
          const front = 10 + (seed%3)*10, back = rowDepth - 14 - (seed%4)*8;
          return <path key={i} d={`M${x+8} ${front+12} l${pitch*.67} -12 L${x+pitch-4} ${front+27} L${x+pitch-9} ${back} l${-pitch*.72} -5 Z`}
            fill={['#be9164','#d8b27f','#cfa273','#aa7950'][seed%4]}/>;
        })}
        <rect width={bayPitch-frame} height="48" fill="#241e17" opacity=".23"/>
      </g>)}
    </g>)}
    {rows===2&&<>
      <rect x="-980" y="-160" width="1960" height="320" rx="44" fill="#303b3b" fillOpacity=".93"/>
      <text y="75" textAnchor="middle" fontFamily="Arial, sans-serif" style={{fontSize:210}} fontWeight="600" fill="#fff">Palivové drevo</text>
    </>}
    <g data-roof-fall={rows===2?'east':'south'} transform={`translate(${divider} 0)`}
      fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={arrow} stroke="#303b3b" strokeWidth="54"/>
      <path d={arrow} stroke="#fff" strokeWidth="26"/>
    </g>
  </g>;
}

function FirewoodStorage() {
  const [,outer,,,inner]=WOODCOURT_ROOF_MM;
  return <g>
    {/* A single roof perimeter around both rows of logs avoids a false break at the corner. */}
    <polygon data-site-object="SITE-WOODCOURT-ROOF" points={svgPoints(WOODCOURT_ROOF_MM)} fill="#414b4a">
      <title>{`Pultová strecha drevníka do L · na oboch ramenách klesá o ${FIREWOOD_RACK.roofDropMm} mm smerom k plotu`}</title>
    </polygon>
    <FirewoodRows rack={FIREWOOD_RACK}/>
    <FirewoodRows rack={RETURN_RACK}/>
    <polyline data-roof-joint="woodcourt" points={svgPoints([inner,outer])} fill="none" stroke="#313a38" strokeWidth="24"/>
  </g>;
}

function ChoppingBlock() {
  const {id,label,centerMm,diameterMm,axeLengthMm,axeYawDeg,axeLiftDeg}=CHOPPING_BLOCK;
  const r=diameterMm/2, end=svgNumber(axeLengthMm*Math.cos(axeLiftDeg*Math.PI/180));
  const bark=Array.from({length:44},(_,i)=>{
    const a=2*Math.PI*i/44, rad=r-(i*13%21);
    return [svgNumber(rad*Math.cos(a)),svgNumber(rad*Math.sin(a))].join(',');
  }).join(' ');
  return <g data-site-object={id} role="img" aria-label={label} transform={`translate(${centerMm.x} ${-centerMm.y})`}>
    <title>{label}</title>
    <polygon points={bark} fill="#634730" stroke="#432e22" strokeWidth="9" strokeLinejoin="round"/>
    <circle r={r-34} fill="#ebc28b" stroke="#b27642" strokeWidth="9"/>
    {[48,92,139,182].map(s=><ellipse key={s} cx="-14" cy="-7" rx={s} ry={s*.95} fill="none" stroke="#af7943" strokeWidth="8"/>)}
    <path d="M-163 -157 l68 64 -11 9 44 31 M126 185 l-39 -54 -6 15 -32 -73 M-211 58 l84 -15" fill="none" stroke="#79502b" strokeWidth="11"/>
    <g transform={`rotate(${-axeYawDeg})`} strokeLinejoin="round">
      <path d={`M-8 -22 Q190 -40 ${end-60} -24 L${end} -36 l4 59 -63 5 Q190 10 -8 22 Z`} fill="#ce8944" stroke="#61381f" strokeWidth="14"/>
      <path d="M-118 -10 L-22 -35 H64 V35 H-22 L-118 10Z" fill="#485055" stroke="#232c30" strokeWidth="13"/>
      <path d="M-110 -10 L-110 10 L-70 17 L-70 -17Z" fill="#dbe4e6"/>
      <rect x="-8" y="-18" width="47" height="36" rx="10" fill="#d99854"/>
    </g>
  </g>;
}

export function ParcelGeometry({dimensions=true, showFirewood=true}:{dimensions?:boolean; showFirewood?:boolean}) {
  return <g className="parcel-geometry" pointerEvents="none">
    <path d={PARCEL_PATH} fill="#e7efe9" fillOpacity=".62" stroke="#44806b" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    {SITE_BOUNDARY.slice(0,-1).map((p,i)=><circle key={i} cx={p.x} cy={-p.y} r="70" fill="#fff" stroke="#44806b" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>)}
    {showFirewood&&<><WoodcourtSurface/><SideAccess/><FirewoodStorage/><ChoppingBlock/></>}
    <g fontFamily="Arial, sans-serif" fill="#356955" fontSize="310" textAnchor="middle"><text x="6500" y="-20400" fontWeight="600">PARCELA 6012/26</text><text x="6500" y="-21000">Březí u Mikulova</text><text x="15000" y="1150" letterSpacing="90" fontSize="250">ULICA · PARCELA 6012/1</text></g>
    {dimensions&&HOUSE_SETBACKS.map(({from,to,distance,side})=><g key={side}>
      <path d={`M${from.x},${-from.y}L${to.x},${-to.y}`} fill="none" stroke="#347760" strokeDasharray="5 4" strokeWidth="1" vectorEffect="non-scaling-stroke"/>
      <text x={(from.x+to.x)/2+(side==='Záhrada'?400:0)} y={-(from.y+to.y)/2-150} fontSize="280" textAnchor={side==='Záhrada'?'start':'middle'} fill="#255c48" stroke="white" strokeWidth="95" paintOrder="stroke fill" fontFamily="Arial, sans-serif">{(distance/1000).toLocaleString('sk-SK',{minimumFractionDigits:3,maximumFractionDigits:3})} m</text>
    </g>)}
  </g>;
}
export function SiteDrawing() {
  const b=ACTIVE_PARCEL_BOUNDS;
  const chimney=PLAN_ITEMS_ALL.find(item=>item.id.endsWith('-WALL-CHIMNEY'))!;
  const support=chimney.meshes.find(m=>m.name.endsWith('nástenná konzola'))!;
  const pipe=chimney.meshes.find(m=>m.name.endsWith('čierny plášť'))!;
  return <svg viewBox={`${b.x0} ${-b.y1} ${b.x1-b.x0} ${b.y1-b.y0}`} role="img" aria-label="Pôdorys variantu C na parcele 6012/26, uličný aj pravý odstup domu 3 metre">
    <ParcelGeometry/>
    <path d={`M${HOUSE.footprintMm.map(p=>`${p.x},${-p.y}`).join('L')}Z`} fill="#e6eaf0" stroke="#536270" strokeWidth="25"/>
    {PLAN_ROOMS.flatMap(room=>room.rectsMm.map((r,i)=><rect key={`${room.id}-${i}`} x={r.x0} y={-r.y1} width={r.x1-r.x0} height={r.y1-r.y0} fill={room.number==='1.03'?'#dce8f6':'#f8fafc'} stroke="#536270" strokeWidth="15"/>))}
    <rect x={door.rect.x0} y={-door.rect.y1} width={houseX-door.rect.x0} height={door.rect.y1-door.rect.y0} fill="#f8fafc" stroke="#536270" strokeWidth="16"/>
    {OUTDOOR_UNITS.map(({wallXmm,centerYmm,mount})=><rect key={mount} x={wallXmm+151} y={-centerYmm-435} width={364} height={870}
      fill="#eef2f4" stroke="#516878" strokeWidth="20"/> )}
    <polygon points={support.polygon} fill="#88918f"/>
    <polygon points={pipe.polygon} fill="#363f40"/>
    {PLAN_ROOMS.map(room=><text key={room.id} x={room.standingPointMm.x} y={-room.standingPointMm.y} textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="255" fill="#536270">{room.number}</text>)}
  </svg>;
}
