import { PlanGeometry } from '@/app/koncept-2d/documentation-plan';
import { Label } from '@/app/koncept-2d/plan-svg';
import { ParcelGeometry } from '@/app/site-drawing';
import { base, proposed, room, hideCurrentPlant } from '@/lib/archive/boiler-turn-plan';
import r20Paths from '@/lib/archive/technical-plan-r20.json';
import { PLAN_ROOMS } from '@/lib/plan-documentation';
import { SERVICE_CORE_REVISION, heatingModelFor } from '@/lib/technical-design';
import { ACTIVE_DESIGN } from '@/lib/twin-design-selection';
import type { RectMm } from '@/lib/twin-interior';
import { cm, m2 } from '../units';

const { boiler, flue, equipment, accumulator } = base;
const { stack, gaps, burner, hopper, dhwBox, body } = proposed;
const planBounds = {x0: 24752, x1: 28860, y0: 7861, y1: 11000};
const centerX = (box: RectMm) => (box.x0 + box.x1) / 2;
const centerY = (box: RectMm) => (box.y0 + box.y1) / 2;
const doors = SERVICE_CORE_REVISION.exteriorDoor;

function FormerPlant() {
  // The R20 cut plane is a historical snapshot of the equipment only.
  return <g>{r20Paths.map(({color,d,curve},index)=>
    <path key={index} d={d} fill={color} stroke={curve?'none':'#63707b'} strokeWidth=".45" vectorEffect="non-scaling-stroke"/>
  )}</g>;
}

function Caption({box, name, value}: {box: RectMm; name: string; value: string}) {
  const x = centerX(box), y = centerY(box);
  return <g fill="#203447" className="turn-caption">
    <Label x={x} y={y + 6} fontSize="90" fontWeight="680">{name}</Label>
    <Label x={x} y={y - 105} fontSize="84">{value}</Label>
  </g>;
}

function EquipmentNames({draft}: {draft: boolean}) {
  const tank = draft ? proposed.tank : accumulator.centerMm;
  const chimney = draft ? stack : flue.stack.centerMm;
  return <g className="turn-names" pointerEvents="none">
    <g fill="white" stroke="#525c60" strokeWidth="13" paintOrder="stroke">
      <Label x={tank.x} y={tank.y + 15} fontWeight="650" fontSize="100">Akumulácia</Label>
      <Label x={tank.x} y={tank.y - 113} fontSize="99">{accumulator.nominalVolumeL} l</Label>
    </g>
    <Caption box={draft ? hopper : boiler.hopper.footprintMm} name="Pelety" value={`${boiler.hopper.nominalPelletCapacityKg} kg`} />
    <Caption box={draft ? body : boiler.body.footprintMm} name="Kotol" value={`${boiler.referenceOutputKw} kW`} />
    <Caption box={draft ? dhwBox : equipment!.dhw.footprintMm} name="Bojler" value={`${equipment!.dhw.capacityL} l`} />
    <g fill="#314454" stroke="#f8fafb" strokeWidth="28" paintOrder="stroke" fontWeight="600" fontSize="99">
      <Label x={chimney.x - 42} y={chimney.y + 248}>Komín</Label>
      <Label x={26481} y={10814}>Kuchyňa</Label>
      <Label x={28306} y={9764}>Dvor</Label>
    </g>
    <g fill="#506376" fontSize="100" fontWeight="500" textAnchor="middle">
      <Label x={draft ? 26780 : 26200} y={draft ? 9910 : 9980}>1.07 · {m2(room.area)}</Label>
    </g>
  </g>;
}

function Measures({draft}: {draft: boolean}) {
  const x = hopper.x1 - 85;
  const from = draft ? dhwBox.x1 : accumulator.centerMm.x + accumulator.outerDiameterMm / 2 + accumulator.connectionProjectionMm;
  const to = draft ? burner.x0 : boiler.hopper.footprintMm.x0;
  const y = draft ? stack.y : accumulator.centerMm.y;
  return <g className="turn-measures" fill="#075cab" stroke="#075cab" pointerEvents="none">
    <g fill="none" strokeWidth="7">
      <path d={`M${from} ${-y}H${to} M${from} ${-y - 44}v88 M${to} ${-y - 44}v88`}/>
      {draft && <>
        <path d={`M${x} ${-hopper.y1}V${-doors.startYmm}m-54 0h108 M${x - 54} ${-hopper.y1}h108`}/>
        <path d={`M${x} ${-doors.startYmm}l-119 -153h-273`}/>
        <path d={`M${stack.x} ${-flue.stack.centerMm.y}h265v${-proposed.chimneyShift}h-100`} strokeDasharray="20 12"/>
        <circle cx={stack.x} cy={-flue.stack.centerMm.y} r={flue.stack.diameterMm/2} strokeDasharray="24 18"/>
      </>}
    </g>
    <g fontWeight="650" fontSize="91" stroke="white" strokeWidth="25" paintOrder="stroke">
      <Label x={(from+to)/2} y={y + (draft ? 53 : 424)}>{cm(to-from)}</Label>
      {draft && <>
        <Label x={x - 255} y={doors.startYmm + 195}>{cm(gaps.hopperToOpening)}</Label>
        <Label x={stack.x+292} y={stack.y - 248} transform={`rotate(-90 ${stack.x+292} ${-stack.y+248})`}>+{cm(proposed.chimneyShift)}</Label>
      </>}
    </g>
  </g>;
}

export function TurnPlan({draft}: {draft: boolean}) {
  const {x0, x1, y0, y1} = planBounds;
  const title = draft ? 'R21 · kotol čelom doľava, pelety pri dverách, nádrž pri kuchyni a bojler pri kúpeľni'
    : 'R20 · kotol čelom ku kuchyni, nádrž pri sprche a bojler pri WC';
  return <svg viewBox={`${x0} ${-y1} ${x1-x0} ${y1-y0}`} role="img" aria-label={title} className="turn-plan"
    data-layout={draft ? 'proposal' : 'r20'} xmlns="http://www.w3.org/2000/svg">
    <title>{title}</title>
    <ParcelGeometry dimensions={false}/>
    <PlanGeometry layers={{furniture:true,equipment:true,lighting:false,walls:true,openings:true,finishes:true}}
      details overhead={false} selectedId={null} componentId={null} roomId="" labels={false}
      unitsPerPixel={9.4} livingLayout={ACTIVE_DESIGN.livingLayout} heatingLayout={heatingModelFor(ACTIVE_DESIGN.heatingLayout)}
      clipRect={planBounds} drawing={{ rooms: PLAN_ROOMS, ...(draft ? {} : {hideMesh:hideCurrentPlant,overlay:<FormerPlant/>}) }}/>
    <EquipmentNames draft={draft}/>
    <Measures draft={draft}/>
  </svg>;
}
