import { useId } from 'react';
import { PassageClearance } from './passage';
import { HeaterGaps } from '@/app/koncept-2d/heater-gaps';
import { exhaust } from '@/lib/archive/kitchen-air-r18.json';
import { KitchenAir } from '@/app/koncept-2d/kitchen-air';
import { Box, Door, Label } from '@/app/koncept-2d/plan-svg';
import { CORE_DOORS, CORE_FIXED_WALLS, PASSAGE_WIDTH_MM, SHOWER_WINDOW, type CoreStudy } from '@/lib/archive/technical-room-study';
import { pelletFeedPath, PREVIOUS_SERVICE_CORE } from '@/lib/technical-design';
import type { RectMm } from '@/lib/twin-interior';
import { cm, m2, sizeCm } from './units';

const center = (r: RectMm) => (r.x0 + r.x1) / 2;
const middle = (r: RectMm) => (r.y0 + r.y1) / 2;

function Measure({ x0, x1, y, color = '#3e5b68' }: { x0: number; x1: number; y: number; color?: string }) {
  return <g fill={color}>
    <path d={`M${x0} ${-y}H${x1} M${x0-32} ${-y+38}l64 -76 M${x1-32} ${-y+38}l64 -76`} stroke={color} strokeWidth="8" />
    <Label x={(x0+x1)/2} y={y+62} fontSize={x1-x0<500?94:118} fontWeight="650">{cm(x1-x0)}</Label>
  </g>;
}

function Basin({ box, compact = false }: { box: RectMm; compact?: boolean }) {
  const x = center(box), y = middle(box);
  return <g transform={`translate(${x} ${-y}) rotate(${compact ? 90 : 0})`}>
    <rect x={-((compact ? 550 : 800) / 2)} y={compact ? -175 : -225} width={compact ? 550 : 800}
      height={compact ? 350 : 450} rx="110" fill="#fafbfb" stroke="#738e96" strokeWidth="10"/>
    <ellipse cx="0" cy="22" rx={compact ? 200 : 340} ry={compact ? 114 : 154} fill="#e2ecec" stroke="#93aaae" strokeWidth="8"/>
    <circle cx="0" cy="16" r="20" fill="#708891"/>
    <path d={`M0 ${compact ? -147 : -189}V-60`} stroke="#364b53" strokeWidth="30" strokeLinecap="round"/>
  </g>;
}

function Sanitary({ study }: { study: CoreStudy }) {
  const { wcFitout: wc, bathFitout: bath, tower, vanity } = study;
  const bowl = wc.toilet.footprintMm, shower = bath.shower;
  const laundry = bath.builtIn.appliances[0].footprintMm;
  return <>
    <g stroke="#758b91" strokeWidth="10">
      <Box r={wc.toilet.concealedCisternRectMm} fill="#c6d1d1" />
      <Box r={{...bowl, y0: bowl.y0 + 74}} rx="174" fill="#fff" />
      <ellipse cx={center(bowl)} cy={-middle(bowl)-60} rx="124" ry="152" fill="#e4edec"/>
      <Box r={vanity} fill="#dcc5a4" />
      <Box r={tower} fill="#edf0ef" />
      <Box r={laundry} fill="#d4dfe2" rx="26" />
      <path d={`M${laundry.x0+45} ${-laundry.y0}h510`} strokeWidth="31" stroke="#405661" strokeLinecap="round"/>
      <Box r={shower.footprintMm} fill="#d1e4e6" />
      <Box r={shower.glassPanelMm} fill="#5997a2" stroke="#5997a2" strokeWidth="22" />
      <Box r={shower.linearDrainMm} fill="#688992" rx="22" />
      <Box r={bath.towelRadiator.footprintMm} fill="#415562" rx="23" />
    </g>
    <Basin box={wc.basin.footprintMm} compact />
    <Basin box={bath.builtIn.basin.footprintMm} />
    <Label x={center(tower)} y={middle(tower)-37} fontSize="103">P + S</Label>
    <Label x={center(shower.footprintMm)-36} y={middle(shower.footprintMm)-35} fontSize="107">Sprcha</Label>
  </>;
}

function ServiceEquipment({ equipment, heater }: { equipment: NonNullable<CoreStudy['equipment']>; heater?: React.ReactNode }) {
  const {dhw,ventilation,rack,condensers}=equipment;
  const v=ventilation.footprintMm,a=condensers.footprintMm,c=dhw.centerMm;
  const wcVent=ventilation.mountWall==='wc', control=ventilation.widthMm-ventilation.caseWidthMm;
  const labelX=wcVent?center(v):center(v)+control/2;
  return <g>
    {heater ?? <g>
      <title>{`${dhw.model} · spodná hrana ${cm(dhw.bottomMm)} nad podlahou · servisný priestor ${cm(dhw.serviceBelowMm)}`}</title>
      {[-1,1].map(sign=>dhw.mountWall==='wc'
        ? <rect key={sign} x={dhw.footprintMm.x0} y={-c.y+sign*dhw.bracketSpanMm/2-21} width="72" height="42" fill="#607f93"/>
        : <rect key={sign} x={c.x+sign*dhw.bracketSpanMm/2-21} y={-dhw.footprintMm.y1} width="42" height="72" fill="#607f93"/>)}
      <Box r={dhw.caseMm} rx="78" fill="#f3f8fa" stroke="#607f93" strokeWidth="12" strokeDasharray="42 18"/>
      <Label x={c.x} y={c.y+79} fontSize="93" fontWeight="650">Bojler</Label>
      <Label x={c.x} y={c.y-31} fontSize="87">{dhw.capacityL} l</Label>
      <Label x={c.x} y={c.y-137} fontSize="80" fill="#366587">+{cm(dhw.bottomMm)}</Label>
    </g>}
    <g>
      <title>{`${ventilation.model} · 4 horné hrdlá Ø198 mm`}</title>
      <Box r={v} rx="24" fill="#dbe9ee" stroke="#416576" strokeWidth="12"/>
      <path d={wcVent?`M${v.x0} ${-v.y0-control}H${v.x1}`:`M${v.x0+control} ${-v.y0}V${-v.y1}`} stroke="#8ba8b5" strokeWidth="8"/>
      {ventilation.ports.map(({x,y},i) => <circle key={i} cx={x} cy={-y} r={ventilation.neckDiameterMm/2} fill="#f3f8fa" stroke="#94afb9" strokeWidth="8"/>)}
      {rack && <>
        <title>Otvorený regál pod rekuperáciou · 60 × 28 × 75 cm</title>
        <Box r={rack.footprintMm} rx="14" fill="#e4c691" fillOpacity=".2" stroke="#977344" strokeDasharray="26 15" strokeWidth="9"/>
      </>}
      <Label x={labelX} y={wcVent?middle(v):v.y1-231} fontSize={wcVent?82:112} fontWeight="700" fill="#204b5a" stroke="#dbe9ee" strokeWidth={wcVent?18:36} paintOrder="stroke">DRX 300 V</Label>
      <Label x={labelX} y={v.y0+(wcVent?80:74)} fontSize={wcVent?70:92} fill={rack&&wcVent?'#775224':undefined} stroke="#dbe9ee" strokeWidth={wcVent?14:27} paintOrder="stroke">{rack?'Regál 60 × 28':'Rekuperácia'}</Label>
    </g>
    <g>
      <title>Dve vonkajšie klimatizačné jednotky nad sebou pri bočnom vstupe</title>
      <Box r={{...a,x0:a.x0+104}} rx="18" fill="#dfe7ed" stroke="#617787" strokeWidth="11"/>
      {[a.y0+111,a.y1-111].map(y=><path key={y} d={`M${a.x0} ${-y}h104`} stroke="#617787" strokeWidth="29"/>)}
      {Array.from({length:10},(_,i)=><path key={i} d={`M${a.x1-69} ${-a.y0-104-75*i}h60`} stroke="#8193a1" strokeWidth="14"/>)}
      <Label x={center(a)+43} y={middle(a)-25} fontSize="99" fontWeight="650"
        transform={`rotate(-90 ${center(a)+43} ${-middle(a)})`}>2× klíma</Label>
    </g>
  </g>;
}

function Technology({ study, dimensions, heater }: { study: CoreStudy; dimensions: boolean; heater?: React.ReactNode }) {
  const { heating, equipment, staging, gap, tankRect, sideCheck } = study;
  const { boiler, flue, accumulator: tank, storage } = heating;
  const { x, y } = tank.centerMm, radius = tank.outerDiameterMm / 2;
  const b = boiler.body.footprintMm, h = boiler.hopper.footprintMm, burner = boiler.burner.footprintMm;
  const stack = flue.stack.centerMm;
  const { inlet, outlet, motorSize, hoseStart, hoseControl, hoseEnd } = pelletFeedPath(boiler);
  const feedOrigin = `translate(${boiler.originMm.x} ${-boiler.originMm.y})`;
  return <>
    {dimensions && <>
      {staging && <Box r={staging} stroke="#699382" strokeWidth="8" fill="#d9ede2" strokeDasharray="36 25" rx="24"/>}
      <Box r={boiler.serviceRectMm} stroke="#718aaf" strokeWidth="8" fill="#dfe9f5" strokeDasharray="36 25"/>
      {storage && <Box r={storage.frontClearanceRectMm} stroke="#a57d45" strokeWidth="8" fill="#d9ba8333" strokeDasharray="36 25"/>}
    </>}
    {equipment && <ServiceEquipment equipment={equipment} heater={heater}/>}
    {dimensions && !heater && study.view==='wider' && <HeaterGaps heating={heating} format={cm}/>}
    <g transform={`translate(${x} ${-y}) rotate(${-tank.connectionAzimuthDegrees})`}>
      <title>{gap === null ? 'Akumulačná nádrž' : boiler.hopper.side==='WEST' ? 'Vývody nádrže smerujú k zásobníku peliet' : 'Vývody nádrže smerujú ku kotlu'}</title>
      {[-245,245].map(offset => <path key={offset} d={`M${radius-82} ${offset}H${radius+tank.connectionProjectionMm}`} stroke="#b17443" strokeWidth="55"/>)}
      <circle r={radius} fill="#395966" stroke="#213f49" strokeWidth="11"/>
      <circle r={radius-70} fill="#506e78" stroke="#799499" strokeWidth="11"/>
    </g>
    <g fill="white" fontWeight="600">
      <Label x={x} y={y+101} fontSize="99">Nádrž</Label>
      <Label x={x} y={y-65} fontSize="151">{tank.nominalVolumeL} l</Label>
      <Label x={x} y={y-219} fontSize="95" fill="#e0eded">Ø {cm(tank.outerDiameterMm)}</Label>
    </g>
    <path d={`M${flue.centerMm.x} ${-b.y0}V${-stack.y}H${stack.x}`} fill="none" stroke="#26353e" strokeWidth={flue.diameterMm} strokeLinejoin="round"/>
    <circle cx={stack.x} cy={-stack.y} r={flue.stack.diameterMm/2} fill="#fff" stroke="#26353e" strokeWidth="48"/>
    <Label x={stack.x} y={stack.y-316} fontSize="100">Komín</Label>
    <g stroke="#344956" strokeWidth="12">
      <path transform={feedOrigin} d={`M${inlet.x} ${-inlet.y}L${outlet.x} ${-outlet.y}`} stroke="#5d727c" strokeWidth="110" />
      <Box r={h} rx="20" fill="#a5b7bc"/>
      <Box r={{x0:h.x0+38,x1:h.x1-38,y0:h.y0+38,y1:h.y1-38}} rx="14" fill="#e0e7e8" />
      <path d={`M${center(h)-98} ${-h.y1+95}h196`} strokeWidth="30" strokeLinecap="round" />
      <Box r={b} rx="13" fill="#913c30"/>
      <Box r={burner} fill="#2f414d" rx="17"/>
      <g transform={feedOrigin}>
        <path d={`M${hoseStart.x} ${-hoseStart.y}Q${hoseControl.x} ${-hoseControl.y} ${hoseEnd.x} ${-hoseEnd.y}`} stroke="#bd894c" strokeWidth="76" strokeLinecap="round" fill="none"/>
        <rect x={outlet.x-motorSize/2} y={-outlet.y-motorSize/2} width={motorSize} height={motorSize} rx="22" fill="#35414b"/>
      </g>
      {storage && <g>
        <title>Roletová servisná skriňa na odkladanie vecí · 72 × 26,1 × 175 cm</title>
        <Box r={storage.footprintMm} fill="#b9c9cd" rx="14"/>
      </g>}
    </g>
    <Label x={center(h)} y={middle(h)-42} fontSize="95" fontWeight="650">Pelety</Label>
    <Label x={center(b)} y={middle(b)-38} fontSize="105" fill="white" fontWeight="650">Kotol</Label>
    {storage && <Label x={center(storage.footprintMm)} y={middle(storage.footprintMm)-29} fontSize="82"
      transform={`rotate(-90 ${center(storage.footprintMm)} ${-middle(storage.footprintMm)})`}>Servisná skriňa</Label>}
    {dimensions && staging && <>
      <Label x={center(staging)} y={middle(staging)+26} fontSize="110" fontWeight="600" fill="#246858">Voľná plocha</Label>
      <Label x={center(staging)} y={middle(staging)-119} fontSize="101" fill="#246858">{sizeCm(staging.x1-staging.x0,staging.y1-staging.y0)}</Label>
    </>}
    {dimensions && gap!==null && !sideCheck && <Measure x0={tankRect.x1} x1={tankRect.x1+gap} y={y-65} color="#196658"/>}
    {dimensions && sideCheck && <g fill="#a13223">
      <title>{`Pri bočnom odstupe 50 cm by vývody zasahovali do kotla o ${cm(sideCheck.overlap)}`}</title>
      <path d={`M${sideCheck.bodyX} ${-b.y0}V${-b.y1}`} stroke="#a13223" strokeWidth="15" strokeDasharray="36 22"/>
      {[-245,245].map(offset => <path key={offset} d={`M${sideCheck.bodyX} ${-y+offset}h${sideCheck.overlap}`} stroke="#a13223" strokeWidth="60"/>)}
      <Label x={(sideCheck.bodyX+b.x0)/2} y={y-35} fontSize="92" fontWeight="680">−{cm(sideCheck.overlap)}</Label>
    </g>}
  </>;
}

export type PlanFocus = 'all' | 'tech' | 'bath';
const bounds = {
  all: '22300 -12150 7050 6170',
  tech: '24400 -12130 4950 4650',
  bath: '22350 -11400 2670 5420',
};

export function CorePlan({ study, focus, dimensions, path = false, heater, children }: {
  study: CoreStudy; focus: PlanFocus; dimensions: boolean; path?: boolean;
  heater?: React.ReactNode; children?: React.ReactNode;
}) {
  const pattern = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { bathroom, toilet, technical, walls, shift, areas, bay, entry } = study;
  const { kitchen } = CORE_DOORS;
  const { door:outside, frameMm } = entry;
  const partition = shift ? '#2b7c71' : '#354852';
  const faceX = study.heating.flue.stack.facadeXmm;
  // Match the outward hinge offset and the 3 mm gap at each end of the 3D leaf.
  const doorX = faceX - 150, doorY = outside.startYmm + frameMm, leaf = outside.widthMm - 2*frameMm;
  const swing = Math.hypot(leaf-3,28);
  const route=study.passage.map(([x,y])=>x+','+(-y)).join(' ');
  const showTech=focus!=='bath', showSanitary=focus!=='tech';
  const showKitchenAir=showTech&&study.view==='wider'&&!heater&&!study.bay;
  return <svg className="core-plan" viewBox={bounds[focus]} role="img" aria-label="Pôdorys technickej miestnosti, WC a kúpeľne" data-layout={study.view} data-hopper-side={study.heating.boiler.hopper.side}>
    <title>{`Technická miestnosť ${m2(areas.technical)}, WC ${m2(areas.wc)}, kúpeľňa ${m2(areas.bathroom)}`}</title>
    <defs>
      <pattern id={`tile${pattern}`} width="600" height="600" patternUnits="userSpaceOnUse">
        <path d="M600 0H0V600" fill="none" stroke="#526778" opacity=".14" strokeWidth="7" />
      </pattern>
      <pattern id={`insulation${pattern}`} width="84" height="84" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
        <rect width="84" height="84" fill="#e2e8ea" />
        <path d="M0 0V84" stroke="#96a9b5" strokeWidth="12" />
      </pattern>
    </defs>
    <g>
      {[...bathroom, toilet, technical].map((r,i) => (i===3?showTech:showSanitary) && <g key={i}>
        <Box r={r} fill={i === 3 ? '#ecf3f0' : i === 2 ? '#f5f2eb' : '#eef3f6'}/>
        <Box r={r} fill={`url(#tile${pattern})`}/>
      </g>)}
      {showTech && bay && <><Box r={bay} fill="#ecf3f0"/><Box r={bay} fill={`url(#tile${pattern})`}/></>}
      {CORE_FIXED_WALLS.map(w => <Box key={w.id} r={w.rectMm} fill="#354852" />)}
      {entry.facadeWalls.map((r,i) => <g key={i}>
        <Box r={r} fill="#354852" />
        <Box r={{...r,x0:faceX-200}} fill={`url(#insulation${pattern})`}/>
      </g>)}
      <rect x={faceX-200} y={-SHOWER_WINDOW.startYmm-SHOWER_WINDOW.widthMm} width="120" height={SHOWER_WINDOW.widthMm} fill="#c1dfe9" stroke="#678998" strokeWidth="13" />
      {walls.map(w => <Box key={w.id} r={w.rectMm} fill={w.id.endsWith('EAST') && w.rectMm.x1!==PREVIOUS_SERVICE_CORE.technicalWestMm ? partition : '#354852'}/>)}
    </g>
    {shift>0 && dimensions && <path d={`M${PREVIOUS_SERVICE_CORE.technicalWestMm} ${-(bay??technical).y1}V${-technical.y0}`}
      fill="none" stroke="#268977" strokeWidth="10" strokeDasharray="36 25" />}
    <g className="core-doors">
      {showTech && <Door door={kitchen}/>}
      {showSanitary && <><Door door={CORE_DOORS.wc}/><Door door={CORE_DOORS.bathroom}/></>}
      {showTech && <g data-entry-y-mm={outside.startYmm}>
        <title>{`Vonkajšie dvere · otvor ${cm(outside.widthMm)} · priechod ${cm(entry.clearWidthMm)}`}</title>
        {[doorY,doorY+leaf+frameMm].map(y=><rect key={y} x={doorX-75} y={-y} width="150" height={frameMm} fill="#435966"/>)}
        <path d={`M${doorX+31} ${-doorY-28}h${leaf-6}`} stroke="#435966" strokeWidth="48" />
        <path d={`M${doorX} ${-doorY-leaf+3}A${swing} ${swing} 0 0 1 ${doorX+28+leaf-3} ${-doorY-28}`} fill="none" stroke="#64808a" strokeWidth="9" strokeDasharray="42 30" />
      </g>}
    </g>
    {showSanitary && <Sanitary study={study} />}
    {showTech && <Technology study={study} dimensions={dimensions} heater={heater}/>}
    {showTech && path && <g fill="none" stroke="#007558" strokeLinejoin="round">
      <title>{`Priechod so šírkou ${cm(PASSAGE_WIDTH_MM)} pri otvorených dverách`}</title>
      <polyline points={route} strokeWidth={PASSAGE_WIDTH_MM} opacity=".19"/>
      <polyline points={route} strokeWidth="16" strokeDasharray="64 36"/>
    </g>}
    {showTech && path && (children ?? <PassageClearance study={study}/>)}
    {showKitchenAir&&<>
      <KitchenAir id="kitchen-exhaust" exhaust={exhaust}/>
      <KitchenAir id="kitchen-air"/>
    </>}
    <g fill="#405866" fontWeight="550" fontSize="118">
      {showSanitary && <>
        <Label x={center(toilet)-65} y={focus==='bath' && dimensions ? 9510 : 9705}>WC · {m2(areas.wc)}</Label>
        <Label x={center(bathroom[0])+64} y={7742}>Kúpeľňa · {m2(areas.bathroom)}</Label>
      </>}
      {showTech && <>
        <Label x={kitchen.startMm-520} y={showKitchenAir?11575:11346}>Z kuchyne</Label>
        <Label x={faceX+90} y={outside.startYmm+350}>Von</Label>
      </>}
    </g>
    {dimensions && <>
      {showTech && <>
        <Measure x0={technical.x0} x1={technical.x1} y={11894} color={bay?'#3e5b68':partition}/>
        <g transform={`translate(26000, ${-middle(technical)}) rotate(90)`}>
          <Measure x0={technical.y0-middle(technical)} x1={technical.y1-middle(technical)} y={3100} />
        </g>
      </>}
      {showSanitary && <>
        <Measure x0={toilet.x0} x1={toilet.x1} y={focus==='bath'?11200:11894}/>
        <Measure x0={study.vanity.x0} x1={study.vanity.x1} y={6135}/>
        <Measure x0={study.tower.x0} x1={study.tower.x1} y={6135}/>
        {focus==='bath' && <Measure x0={toilet.x0} x1={study.wcFitout.basin.footprintMm.x0} y={9720} color="#196658"/>}
      </>}
    </>}
  </svg>;
}
