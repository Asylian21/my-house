import { memo } from 'react';
import { PlanGeometry } from '@/app/koncept-2d/documentation-plan';
import { ParcelGeometry } from '@/app/site-drawing';
import { ACTIVE_DESIGN } from '@/lib/twin-design-selection';
import { PLAN_ROOMS } from '@/lib/plan-documentation';
import { heatingModelFor, OUTDOOR_UNITS } from '@/lib/technical-design';
import { defroStudy, hidesPlant } from '@/lib/archive/defro-review';
import { CheckEnvelope, PlantMeasures, ProposedPlant, type ComponentKey } from './plant';

const layers = {furniture:true,equipment:true,lighting:false,walls:true,openings:true,finishes:true};
const copy = {rooms:PLAN_ROOMS,hideMesh:hidesPlant,roomFills:{'ROOM-1-07':'#f5f8fa'}};
const heating = heatingModelFor(ACTIVE_DESIGN.heatingLayout);

// An independent projection of the entire active house. Only the equipment
// layer in room 1.07 is replaced. Both views keep the same pan and zoom.
const House = memo(function House({alternative,whole,names}:{alternative:boolean;whole:boolean;names:boolean}) {
  return <>
    <ParcelGeometry dimensions={false}/>
    <PlanGeometry layers={layers} details={!whole} overhead={false} selectedId={null} componentId={null}
      roomId="" labels={names&&whole} siteVisible unitsPerPixel={whole?31:7}
      livingLayout={ACTIVE_DESIGN.livingLayout} heatingLayout={heating} archivedExhaust={defroStudy.hood} drawing={alternative?copy:undefined}/>
    {alternative&&OUTDOOR_UNITS.map(u=><g key={u.mount} transform={`translate(${u.wallXmm+333} ${-u.centerYmm}) rotate(-90)`}>
      <rect x="-424" y="-167" width="848" height="334" rx="26" fill="#e1edf2" stroke="#526c7c" strokeWidth="10"/>
      <path d="M-359 101H358 M-359 130H358" stroke="#557588" strokeWidth="10"/>
      {names&&<text y="12" fontSize="118" fill="#294a60" fontWeight="600" textAnchor="middle">
        {whole?'Klíma':u.mount==='ground'?'Pracovňa':'Obývačka'}
      </text>}
    </g>)}
  </>;
});

type Props = {alternative:boolean;whole:boolean;names:boolean;dimensions:boolean;service:boolean;active:ComponentKey|null};
export const Plan = memo(function Plan({alternative,whole,names,dimensions,service,active}:Props) {
  return <>
    <House alternative={alternative} whole={whole} names={names}/>
    {alternative&&<ProposedPlant names={names&&!whole} active={active}/>}
    {!whole&&names&&<g fontFamily="Arial,sans-serif" textAnchor="middle" fontSize="87" fill="#384d61"
      fontWeight="600" stroke="white" paintOrder="stroke" strokeWidth="21" pointerEvents="none">
      <text x="26555" y="-10025">1.07 · 7,10 m²</text>
      <text x="26555" y="-9885" fontSize="101">Technická miestnosť</text>
      {!dimensions&&<><text x="26480" y="-10872">1.03 · kuchyňa</text><text x="28410" y="-9852">Dvor</text></>}
      {!alternative&&<>
        <text x="25560" y="-10080">800 l</text><text x="25168" y="-8430">115 l</text>
        <text x="27050" y="-8440">15 kW</text><text x="27100" y="-9070">180 kg</text>
      </>}
    </g>}
    {alternative&&!whole&&dimensions&&<PlantMeasures/>}
    {alternative&&!whole&&service&&<CheckEnvelope/>}
    {whole&&<rect x="24800" y="-10810" width="3780" height="3010" rx="55" fill="none"
      stroke={alternative?'#14776a':'#335d93'} strokeWidth="54" strokeDasharray="145 94" pointerEvents="none"/>}
  </>;
})
