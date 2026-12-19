import { SITE_BOUNDARY } from '@/lib/plan-export';
import { HOUSE_SETBACKS, PARCEL_PATH, PARCEL_BOUNDS } from '@/lib/plan-site';
import { HOUSE, SIDE_ENTRY_APPROACH } from '@/lib/twin-active-house';
import { PLAN_ROOMS } from '@/lib/plan-documentation';
import { FIREWOOD_RACK, SITE_FENCE, type Point2Mm } from '@/lib/twin-active-site';

const svgPoints = (points: readonly Point2Mm[]) => points.map(p => `${p.x},${-p.y}`).join(' ');

function FirewoodStorage() {
  const { id, label, centerMm, along, widthMm, depthMm } = FIREWOOD_RACK;
  const rotation = Math.atan2(-along.y, along.x) * 180 / Math.PI;
  const gate = SITE_FENCE.sidePedestrianGate;
  const frame = 40;
  const bayWidth = (widthMm - 3 * frame) / 2;
  const logCount = Math.round(bayWidth / 140);
  const pitch = bayWidth / logCount;
  return <g>
    <polygon data-approach={SIDE_ENTRY_APPROACH.accessOpeningId} points={svgPoints(SIDE_ENTRY_APPROACH.privatePolygonMm)} fill="#d8d7cd" stroke="#aaa99d" strokeWidth="14"/>
    {SITE_FENCE.physicalFixedRuns.filter(run => run.id.startsWith('FENCE-PHYSICAL-EAST-')).map(run => <g key={run.id} fill="none">
      <polyline points={svgPoints(run.pointsMm)} stroke="#b7beb8" strokeWidth={SITE_FENCE.visualProposal.curbDepthMm}/>
      <polyline points={svgPoints(run.pointsMm)} stroke="#596664" strokeWidth="48"/>
    </g>)}
    <polyline points={svgPoints([gate.physicalStartMm, gate.physicalEndMm])} fill="none" stroke="#596664" strokeWidth="28" strokeDasharray="110 70"/>
    <g data-site-object={id} role="img" aria-label={label} transform={`translate(${centerMm.x} ${-centerMm.y}) rotate(${rotation})`}>
      <title>{label}</title>
      <rect x={-widthMm / 2} y={-depthMm / 2} width={widthMm} height={depthMm} fill="#424b48"/>
      {[-widthMm / 2 + frame, frame / 2].map(start => Array.from({ length: logCount }, (_, i) => {
        const x = start + i * pitch;
        const front = -depthMm / 2 + 24 + (i % 3) * 13;
        const back = depthMm / 2 - 30 - (i % 4) * 11;
        return <path key={x} d={`M${x + 9},${front + 12} l${pitch * .68},-12 L${x + pitch - 4},${front + 30} L${x + pitch - 9},${back} l-${pitch * .73},-5 Z`} fill={['#b58a61', '#d2aa7d', '#c39a70'][i % 3]}/>;
      }))}
      <text y={-depthMm / 2 - 90} textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="210" fill="#694a32" stroke="#eef3ef" strokeWidth="64" paintOrder="stroke fill">Palivové drevo</text>
    </g>
  </g>;
}

export function ParcelGeometry({dimensions=true, showFirewood=true}:{dimensions?:boolean; showFirewood?:boolean}) {
  return <g className="parcel-geometry" pointerEvents="none">
    <path d={PARCEL_PATH} fill="#e7efe9" fillOpacity=".62" stroke="#44806b" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    {SITE_BOUNDARY.slice(0,-1).map((p,i)=><circle key={i} cx={p.x} cy={-p.y} r="70" fill="#fff" stroke="#44806b" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>)}
    {showFirewood&&<FirewoodStorage/>}
    <g fontFamily="Arial, sans-serif" fill="#356955" fontSize="310" textAnchor="middle"><text x="6500" y="-20400" fontWeight="600">PARCELA 6012/26</text><text x="6500" y="-21000">Březí u Mikulova</text><text x="15000" y="1150" letterSpacing="90" fontSize="250">ULICA · PARCELA 6012/1</text></g>
    {dimensions&&HOUSE_SETBACKS.map(({from,to,distance,side})=><g key={side}>
      <path d={`M${from.x},${-from.y}L${to.x},${-to.y}`} fill="none" stroke="#347760" strokeDasharray="5 4" strokeWidth="1" vectorEffect="non-scaling-stroke"/>
      <text x={(from.x+to.x)/2+(side==='Záhrada'?400:0)} y={-(from.y+to.y)/2-150} fontSize="280" textAnchor={side==='Záhrada'?'start':'middle'} fill="#255c48" stroke="white" strokeWidth="95" paintOrder="stroke fill" fontFamily="Arial, sans-serif">{(distance/1000).toLocaleString('sk-SK',{minimumFractionDigits:3,maximumFractionDigits:3})} m</text>
    </g>)}
  </g>;
}
export function SiteDrawing() {
  const b=PARCEL_BOUNDS;
  return <svg viewBox={`${b.x0} ${-b.y1} ${b.x1-b.x0} ${b.y1-b.y0}`} role="img" aria-label="Pôdorys variantu C na parcele 6012/26, uličný aj pravý odstup domu 3 metre">
    <ParcelGeometry/>
    <path d={`M${HOUSE.footprintMm.map(p=>`${p.x},${-p.y}`).join('L')}Z`} fill="#e6eaf0" stroke="#536270" strokeWidth="25"/>
    {PLAN_ROOMS.flatMap(room=>room.rectsMm.map((r,i)=><rect key={`${room.id}-${i}`} x={r.x0} y={-r.y1} width={r.x1-r.x0} height={r.y1-r.y0} fill={room.number==='1.03'?'#dce8f6':'#f8fafc'} stroke="#536270" strokeWidth="15"/>))}
    {PLAN_ROOMS.map(room=><text key={room.id} x={room.standingPointMm.x} y={-room.standingPointMm.y} textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="255" fill="#536270">{room.number}</text>)}
  </svg>;
}
