import { memo, useId, type ReactNode, type SVGProps } from 'react';
import { SideDoorSwing } from '@/app/site-drawing';
import { ACTIVE_WC_FITOUT, OUTDOOR_UNITS, SERVICE_CORE_REVISION, HEATING_MODELS, DEFAULT_HEATING_LAYOUT_ID, type HeatingModelId } from '@/lib/technical-design';
import { BATHROOM_FITOUT, INTERIOR_DOORS } from '@/lib/twin-interior';
import { HOUSE } from '@/lib/twin-active-house';
import { ACTIVE_SHOWER_ID, GUEST_VANITY_ID, K1_ITEMS, PLAN_ITEMS, PLAN_ITEMS_ALL, PLAN_ITEM_BY_ID, PLAN_ROOMS, exteriorWallLayer, formatMm, isKylieStove, numberSk, planItemVisible, unionBounds, type PlanCategory, type PlanItem, type PlanMesh, type PlanViewBox } from '@/lib/plan-documentation';
import { K1 } from '@/lib/kylie-masonry';
import { K1_PLAN } from '@/lib/kylie-plan';
import { DEFAULT_LIVING_LAYOUT_ID, LIVING_LAYOUTS, type LivingLayoutId } from '@/lib/twin-living-layouts';
import type { RectMm } from '@/lib/twin-interior';
import { Box, Door, Label } from './plan-svg';
import { atticCircuit, atticRoutes, KitchenAir, isKitchenAir, wcBranchX, type KitchenExhaust } from './kitchen-air';
import { StackSymbol } from './kitchen-stack';
import { OfficeComfort, isOfficeComfort } from './office-comfort';
import { acousticMeshInfo } from '@/lib/acoustic-walls';
import { AcousticHatches, AcousticWallMarks, BathroomDoorAxis } from './acoustic-wall-detail';

export const ROOM_COLORS=['#e8eef0','#edf0f2','#eee9df','#e6eaef','#e1ecec','#e1ecec','#e7e9ec','#eee9e5','#e7edf1','#ece9e3','#e1ecec','#e8e9eb','#e8e5df'];
function showerPartFor(name:string) {
  if(name.endsWith('číre bezpečnostné sklo'))return 'glass';
  if(name.endsWith('rameno hlavovej sprchy'))return 'arm';
  if(name.includes('hlavová sprcha'))return 'head';
  if(name.endsWith('termostatická batéria'))return 'mixer';
  if(/sprchová tyč|prívod vody|horný úchyt tyče|spoj hlavice/.test(name))return 'riser';
}
// The wall rosette is wider than the pipe. A convex hull of both would
// draw a tapered funnel. Show the constant bore entering the cut face.
function elbowOutline(){
  const {shaft,stove,finish}=K1_PLAN;
  const length=Math.hypot(shaft.x-stove.x,shaft.y-stove.y);
  const dx=(shaft.x-stove.x)/length,dy=(shaft.y-stove.y)/length;
  const r=K1.stove.bore/2,travel=(finish.y0-stove.y)/dy+r;
  const x=stove.x+r*dy,y=-stove.y+r*dx;
  return `M${x},${y}l${dx*travel},${-dy*travel}l${-2*r*dy},${-2*r*dx}l${-dx*travel},${dy*travel}A${r} ${r} 0 0 0 ${x} ${y}Z`;
}
const elbowPath=elbowOutline();
export function HatchSwing({ink}:{ink:string}){
  const {x,y}=K1_PLAN.hinge;
  const {width,swing}=K1.hatch;
  const angle=swing*Math.PI/180;
  const end=`${width*Math.cos(angle)},${width*Math.sin(angle)}`;
  return <g transform={`translate(${x} ${-y})`} pointerEvents="none" fill="none" stroke={ink} data-k1-hatch="terrace">
    <path d={`M${width} 0A${width} ${width} 0 0 0 ${end}`} strokeDasharray="22 12" strokeWidth={7}/>
    <path d={`M0 0L${end}`} strokeWidth={14}/>
  </g>;
}
// The curved basin extends into the counter. Paint its rim on the finished
// surface and keep the narrow tap legible even in a simplified floor plan.
export function projectPlanPart(item:PlanItem,mesh:PlanMesh) {
  const guestPart=item.id===GUEST_VANITY_ID?mesh.name.split(' · ')[2]:undefined;
  const rim=ACTIVE_WC_FITOUT.basin.rimElevationMm;
  const guestElevation=guestPart==='BASIN'?rim:guestPart==='DRAIN'?rim+1:undefined;
  const vanity=item.id===`${BATHROOM_FITOUT.id}-BUILT-IN-2616`;
  const basin=vanity&&mesh.name.endsWith(' umývadlo');
  const tap=vanity&&/batéria$|batérie$/.test(mesh.name);
  const drain=vanity&&mesh.name.endsWith('výpusť umývadla');
  const bowl=vanity&&mesh.name.endsWith('vnútorná čierna misa');
  const showerPart=item.id===ACTIVE_SHOWER_ID?showerPartFor(mesh.name):undefined;
  const glass=showerPart==='glass';
  const hearth=item.id==='FIREPLACE-HEARTH-B'||item.id===K1_ITEMS.hearth;
  const kylie=isKylieStove(item.id);
  const flue=item.id===LIVING_LAYOUTS.B.stove.flue.id;
  const chimney=item.id===K1_ITEMS.chimney;
  const hatch=item.id===K1_ITEMS.hatch;
  const leaf=hatch&&mesh.name.startsWith('K1 · Leaf · ');
  const path=item.id===K1_ITEMS.elbow?elbowPath:undefined;
  const stoveFill=hearth?'#d8e6e9':flue?'#1f262c':kylie?(
    / · (LID|UPPER|SHELL) · /.test(mesh.name)?'#68696b':
    / · (HANDLE|DIAL|PLINTH) · /.test(mesh.name)?'#c39467':'#292e31'):undefined;
  return {
    item,mesh,showerPart,kylie,hearth,flue,chimney,hatch,leaf,path,
    elevation:chimney?K1.elbow.height+K1.stove.bore:basin?BATHROOM_FITOUT.builtIn.counterHeightMm:guestElevation??mesh.z0,
    upperCabinet:vanity&&mesh.z0>=BATHROOM_FITOUT.builtIn.overheadCabinetBottomMm,
    tiny:guestPart!=='TAP'&&!tap&&!showerPart&&!leaf&&Math.min(mesh.rect.x1-mesh.rect.x0,mesh.rect.y1-mesh.rect.y0)<35,
    fill:stoveFill??(guestPart==='BASIN'?'#dce7ea':glass?'#9cccd1':showerPart||basin?'#232d35':bowl?'#52616b':drain?'#d8e3e7':mesh.color),
    stroke:hearth?'#81a5af':glass?'#317d89':tap||bowl||showerPart==='arm'?'#afc0c9':drain||showerPart?'#202d36':undefined,
  };
}
const SORTED_PARTS=PLAN_ITEMS_ALL.flatMap(item=>item.meshes.map(mesh=>projectPlanPart(item,mesh)))
  .sort((a,b)=>a.elevation-b.elevation || a.mesh.z1-b.mesh.z1);
/** A curved tube must keep its concave silhouette, including in thumbnails and exports. */
export function MeshSilhouette({mesh,d,...props}:{mesh:PlanMesh}&SVGProps<SVGPathElement>){
  return <path {...props} d={d??mesh.silhouettePath??`M${mesh.polygon.replaceAll(' ','L')}Z`} style={mesh.silhouettePath?{...props.style,stroke:'none'}:props.style} fillRule="nonzero"/>;
}
export function PlanDimensions({rect,unit='mm',size=130,offsetMm,left=false,sideOffsetMm,labelX}:{rect:RectMm;unit?:'mm'|'cm'|'m';size?:number;offsetMm?:number;left?:boolean;sideOffsetMm?:number;labelX?:number}) {
  const offset=offsetMm??size*2.4, x=labelX??(rect.x0+rect.x1)/2,y=-(rect.y0+rect.y1)/2;
  const side=left?rect.x0-(sideOffsetMm??offset):rect.x1+(sideOffsetMm??offset),sideLabel=side+(left?-1:1)*size*1.25;
  return <g className="pd-dimensions" fontSize={size} pointerEvents="none" fill="#245ccd" stroke="#245ccd" strokeWidth={1}>
    <path vectorEffect="non-scaling-stroke" fill="none" d={`M${rect.x0},${-rect.y0+offset}H${rect.x1} M${rect.x0},${-rect.y0+offset-size/2}v${size} M${rect.x1},${-rect.y0+offset-size/2}v${size} M${side},${-rect.y0}V${-rect.y1} M${side-size/2},${-rect.y0}h${size} M${side-size/2},${-rect.y1}h${size}`}/>
    <text x={x} y={-rect.y0+offset+size*1.25} textAnchor="middle" stroke="white" strokeWidth={size*.35} paintOrder="stroke fill">{formatMm(rect.x1-rect.x0,unit)}</text>
    <text x={sideLabel} y={y} textAnchor="middle" transform={`rotate(-90 ${sideLabel} ${y})`} stroke="white" strokeWidth={size*.35} paintOrder="stroke fill">{formatMm(rect.y1-rect.y0,unit)}</text>
  </g>;
}

interface PlanDrawing {
  rooms: typeof PLAN_ROOMS;
  doors?: typeof INTERIOR_DOORS;
  roomFills?: Readonly<Record<string,string>>;
  hideMesh?: (item: PlanItem, mesh: PlanMesh) => boolean;
  meshOffsetsXMm?: ReadonlyMap<string,number>;
  meshOffsetsYMm?: ReadonlyMap<string,number>;
  meshOverrides?: ReadonlyMap<string,{rect:RectMm;transform?:string;path?:string}>;
  overlay?: ReactNode;
}

// The same free space between the tank, hopper and door serves the
// interactive view, the manual and the furnished paper plans.
export function utilityStampCenter(room:typeof PLAN_ROOMS[number],upperY=room.bounds.y1) {
  const {accumulator:t,boiler:b}=HEATING_MODELS['B-wall'];
  const x=(t.centerMm.x+t.outerDiameterMm/2+room.bounds.x1)/2;
  const y=(b.hopper.footprintMm.y1+upperY)/2;
  return {x,y};
}

// Keep the bathroom stamp west of the WC branch, below the washbasin.
export function bathroomStampCenter(room:typeof PLAN_ROOMS[number]) {
  return {x:(room.bounds.x0+wcBranchX)/2, y:BATHROOM_FITOUT.builtIn.footprintMm.y0-510};
}

function ServiceRoomStamp({room,size,upperY}:{room:typeof PLAN_ROOMS[number];size:number;upperY?:number}) {
  const bath=room.number==='1.05';
  const {x,y}=bath?bathroomStampCenter(room):utilityStampCenter(room,upperY);
  const words=size>225?[]:size<=(bath?98:115)?[room.name]:bath?room.name.split(/ (?=a )/):room.name.split(' ');
  const fs=Math.min(size,words.length?(bath?160:190):300);
  const lines=[room.number,...words,`${numberSk(room.area,2)} m²`];
  return <g data-stamp={room.number} fill="#506376" stroke="#fafbfc" paintOrder="stroke" strokeWidth={fs*.23}>
    {lines.map((text,i)=>{
      const name=i>0&&i<lines.length-1;
      return <Label key={text} x={x} y={y+((lines.length-1)/2-i)*fs*1.22-fs*.32}
        fontSize={name?fs:fs*.86} fontWeight={name?600:400} fill={name?'#25354a':undefined}>{text}</Label>;
    })}
  </g>;
}

export const PlanGeometry=memo(function PlanGeometry({layers,details,overhead,attic=false,selectedId,componentId,roomId,labels=true,dimensions=false,siteVisible=false,unit='mm',clipRect,unitsPerPixel=17,livingLayout=DEFAULT_LIVING_LAYOUT_ID,heatingLayout=DEFAULT_HEATING_LAYOUT_ID,archivedExhaust,drawing}:{layers:Record<PlanCategory,boolean>;details:boolean;overhead:boolean;attic?:boolean;selectedId:string|null;componentId:string|null;roomId:string;labels?:boolean;dimensions?:boolean;siteVisible?:boolean;unit?:'mm'|'cm'|'m';clipRect?:RectMm;unitsPerPixel?:number;livingLayout?:LivingLayoutId;heatingLayout?:HeatingModelId;archivedExhaust?:KitchenExhaust;drawing?:PlanDrawing}) {
  // Paint the model from floor upwards, while keeping high joinery selectable
  // through the inventory. Door symbols carry the architectural swing, not a
  // misleading closed-leaf silhouette. Living-room pieces of the other layout
  // stay out of the drawing entirely.
  const patternPrefix=`pd-pattern-${useId().replace(/[^a-z0-9_-]/gi,'')}`;
  const rooms=drawing?.rooms??PLAN_ROOMS;
  const archivedEdge=archivedExhaust&&archivedExhaust.axisMm.at(-1)![1]-archivedExhaust.terminalWidthMm/2;
  const selectedCircuit=archivedExhaust?undefined:atticCircuit(selectedId);
  const airVisible=heatingLayout==='B-wall'&&(attic||layers.equipment||!!selectedCircuit||isKitchenAir(selectedId??''));
  const showV2=airVisible&&!archivedExhaust&&(attic||selectedCircuit==='V2');
  const visibleParts=SORTED_PARTS.filter(({item})=>planItemVisible(item,livingLayout,heatingLayout));
  const polygons=clipRect?visibleParts.filter(({item,mesh:m})=>{
    const dx=drawing?.meshOffsetsXMm?.get(item.id)??0,dy=drawing?.meshOffsetsYMm?.get(item.id)??0;
    const r=drawing?.meshOverrides?.get(m.id)?.rect??m.rect;
    return r.x0+dx<=clipRect.x1&&r.x1+dx>=clipRect.x0&&r.y0+dy<=clipRect.y1&&r.y1+dy>=clipRect.y0;
  }):visibleParts;
  const officeItems=new Set(polygons.filter(({item,mesh})=>isOfficeComfort(item.id)&&!drawing?.hideMesh?.(item,mesh)).map(({item})=>item));
  return <>
    <AcousticHatches prefix={patternPrefix}/>
    <defs>
      <pattern id={`${patternPrefix}-grid`} width="1000" height="1000" patternUnits="userSpaceOnUse"><path d="M1000 0H0V1000" fill="none" stroke="#ced5de" strokeWidth="8" opacity=".35"/></pattern>
      <pattern id={`${patternPrefix}-insulation`} width="90" height="90" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="90" height="90" fill="#dde6eb"/><path d="M0 0V90" stroke="#6f8290" strokeWidth="14"/></pattern>
    </defs>
    <rect x="-100000" y="-100000" width="200000" height="200000" fill={`url(#${patternPrefix}-grid)`} pointerEvents="none"/>
    <g className="pd-floors">{rooms.map((room,i)=><g key={room.id} data-room={room.id} opacity={roomId&&room.id!==roomId?0.45:1}>
      {room.rectsMm.map((rect,index)=><Box key={index} r={rect} fill={roomId===room.id?'#e0eaff':drawing?.roomFills?.[room.id]??ROOM_COLORS[i]} stroke="#c7cdd4" strokeWidth="8"/>)}
    </g>)}</g>
    <g className="pd-model-components">{polygons.map(({item,mesh,tiny,upperCabinet,showerPart,fill:partFill,stroke,hearth,leaf,path})=>{
      if(isKitchenAir(item.id)||isOfficeComfort(item.id)||drawing?.hideMesh?.(item,mesh))return null;
      const selected=item.id===selectedId, component=mesh.id===componentId;
      const physicalCeiling=/podhľad|štít podhľadu|Podkladová|· podlaha/.test(mesh.name);
      // Selecting the whole assembly must not put a solid lid over the basin.
      if(upperCabinet&&!overhead&&!component)return null;
      // The wall canopy and upper cupboards sit above the kitchen cut plane;
      // do not paint over the relocated hob in the normal working plan.
      const overheadMesh=upperCabinet||mesh.z0>2100||((item.id==='kitchen-upper'||item.id==='kitchen-extractor')&&mesh.z0>=1400);
      if(!selected&&!component&&(!layers[item.category]||physicalCeiling||(!overhead&&overheadMesh)||(!details&&tiny&&item.category!=='walls'&&item.category!=='openings')))return null;
      if(item.category==='openings'&&INTERIOR_DOORS.some(d=>d.label.split(' · ')[0]===item.id)&&!component)return null;
      if(item.category==='walls'&&mesh.z0>1400&&!component)return null;
      // Exterior walls are drawn in their build-up: dark masonry, light insulation band on the outer face.
      const insulation=item.category==='walls'&&exteriorWallLayer(mesh)==='insulation';
      const acoustic=acousticMeshInfo(mesh.name);
      const fill=acoustic?`url(#${patternPrefix}-${acoustic.material})`:insulation?`url(#${patternPrefix}-insulation)`:item.category==='walls'?'#414a56':item.category==='openings'?'#adcbdc':item.category==='lighting'?'#edd8a5':partFill;
      const dx=drawing?.meshOffsetsXMm?.get(item.id)??0,dy=drawing?.meshOffsetsYMm?.get(item.id)??0;
      const move=dx||dy?`translate(${dx} ${-dy})`:'';
      const placement=drawing?.meshOverrides?.get(mesh.id);
      const transform=placement?.transform?(move?`${move} ${placement.transform}`:placement.transform):move||undefined;
      const outline=upperCabinet&&!component;
      const shape=<MeshSilhouette key={mesh.id} mesh={mesh} d={placement?.path??path} transform={transform} data-item={item.id} data-component={mesh.id} data-shower-part={showerPart} data-layer={acoustic?.material??(item.category==='walls'?exteriorWallLayer(mesh):undefined)} data-acoustic-wall={acoustic?.mark} className={`pd-part${selected?' is-selected':''}${component?' is-component':''}`}
        fill={component?'#3974eb':outline?'none':selected&&showerPart?'#3468be':selected&&!acoustic?'#b4cdfb':fill}
        stroke={component?'#1449bd':selected?'#2a65d4':item.category==='walls'?'#343e49':stroke??'#63707b'}
        strokeWidth={component?1.5:selected||outline?1:.45} strokeDasharray={outline?'4 3':undefined}
        vectorEffect="non-scaling-stroke" fillOpacity={hearth&&!selected ? .42 : 1} opacity={roomId&&item.roomId!==roomId&&!acoustic?.rooms.some(id=>id===roomId)&&!selected?0.25:overheadMesh&&!component?0.4:1}>
        <title>{`${item.name} · ${mesh.name.split(' · ').slice(-1)[0]}`}</title>
      </MeshSilhouette>;
      return leaf?<g key={mesh.id}>{shape}<HatchSwing ink={selected?'#2a65d4':'#4b5663'}/></g>:shape;
    })}</g>
    {drawing?.overlay}
    {!drawing&&!details&&layers.equipment&&heatingLayout==='B-wall'&&(!roomId||roomId==='ROOM-1-03')&&
      polygons.some(({item})=>item.id==='kitchen-microwave')&&<StackSymbol selected={selectedId}/>}
    {heatingLayout==='B-wall'&&!siteVisible&&layers.openings&&!drawing&&<SideDoorSwing/>}
    {heatingLayout==='B-wall'&&layers.equipment&&!drawing&&OUTDOOR_UNITS.map(unit=>{
      const office=unit.mount==='ground';
      if(roomId&&roomId!==(office?'ROOM-1-04':'ROOM-1-07'))return null;
      return <g key={unit.mount} data-outdoor-unit={unit.mount} pointerEvents="none"
        transform={`translate(${unit.wallXmm+333} ${-unit.centerYmm}) rotate(-90)`}>
        <rect x="-424" y="-167" width="848" height="334" rx="26" fill="#e1edf2" stroke="#526c7c" strokeWidth="10"/>
        <path d="M-359 101H358 M-359 130H358" stroke="#557588" strokeWidth="10"/>
        <text y="12" fontSize="118" fill="#294a60" fontWeight="600" textAnchor="middle">
          {unitsPerPixel>18?'Klíma':office?'Pracovňa':'Obývačka'}
        </text>
      </g>;
    })}
    {layers.openings&&<g className="pd-doors">{(drawing?.doors??INTERIOR_DOORS).map(door=>{
      const item=PLAN_ITEMS.find(item=>item.id===door.label.split(' · ')[0]);
      return <g key={door.id} data-item={item?.id}><Door door={door}/></g>;
    })}</g>}
    {airVisible&&polygons.filter(({item})=>isKitchenAir(item.id)).map(({item,mesh})=>{
      if(!isKitchenAir(item.id)||drawing?.hideMesh?.(item,mesh))return null;
      const sanitary=item.id==='wc-exhaust'||item.id==='bath-exhaust';
      if(archivedExhaust&&sanitary)return null;
      const airFocus=sanitary?roomId==='ROOM-1-05'||roomId==='ROOM-1-06':roomId==='ROOM-1-03'||roomId==='ROOM-1-07';
      const selected=item.id===selectedId, component=mesh.id===componentId;
      const circuit=atticCircuit(item.id);
      const showRoute=!!circuit&&(attic||circuit===selectedCircuit);
      if(!layers[item.category]&&!selected&&!component&&!showRoute)return null;
      return <g key={mesh.id} data-item={item.id} data-component={mesh.id}
        className={`pd-part${selected?' is-selected':''}${component?' is-component':''}`}
        opacity={roomId&&!airFocus&&!selected&&!showRoute ? .25 : 1}>
        <KitchenAir id={item.id} exhaust={archivedExhaust} attic={showRoute} selected={selected||component} overhead={overhead} unitsPerPixel={unitsPerPixel}
          compact={!showRoute&&!selected&&!airFocus&&unitsPerPixel>15}/>
      </g>;
    })}
    {[...officeItems].map(item=>{
      const selected=item.id===selectedId;
      if(!isOfficeComfort(item.id)||(!layers[item.category]&&!selected))return null;
      const component=item.meshes.find(m=>m.id===componentId);
      return <g key={item.id} data-item={item.id} className={`pd-part${selected?' is-selected':''}`}
        opacity={roomId&&item.roomId!==roomId&&!selected ? .25 : 1}>
        <OfficeComfort id={item.id} selected={selected} overhead={overhead} compact={!selected&&unitsPerPixel>15}/>
        {/* Detailed picking follows the real 3D parts, even under the symbol. */}
        {details&&[...item.meshes].sort((a,b)=>a.z1-b.z1).map(m=>
          <MeshSilhouette key={m.id} mesh={m} fill="transparent" stroke="none" data-item={item.id} data-component={m.id}>
            <title>{`${item.name} · ${m.name.split(' · ').at(-1)}`}</title>
          </MeshSilhouette>)}
        {component&&<MeshSilhouette mesh={component} pointerEvents="none" fill="#3974eb" fillOpacity=".65"
          stroke="#1449bd" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>}
      </g>;
    })}
    {labels&&<g pointerEvents="none" className="pd-room-labels">{rooms.filter(room=>!roomId||room.id===roomId).map(room=>{
      // Position inside the largest room rectangle; the kitchen/living area
      // needs its label away from the dining/sofa cluster.
      const r=[...room.rectsMm].sort((a,b)=>(b.x1-b.x0)*(b.y1-b.y0)-(a.x1-a.x0)*(a.y1-a.y0))[0];
      const fs=Math.min(300,unitsPerPixel*12),showName=(r.x1-r.x0)/unitsPerPixel>90;
      if(airVisible&&!drawing&&(room.number==='1.07'||(room.number==='1.05'&&!archivedExhaust)))
        return <ServiceRoomStamp key={room.id} room={room} size={fs} upperY={archivedEdge}/>;
      // At house scale, keep the office label clear of the separate footstool.
      const officeShift=room.number==='1.04'&&heatingLayout==='B-wall'&&layers.furniture?Math.max(0,fs-170)*2.6:0;
      const x=room.standingPointMm.x-officeShift;
      // At house scale the room number needs two lines of clearance below the vanity.
      const y=room.number==='1.03'?-12500:room.number==='1.07'&&airVisible&&archivedEdge
        ?Math.max(-room.standingPointMm.y,-archivedEdge+2*fs)
        :room.number==='1.05'&&!drawing
        ?Math.max(-room.standingPointMm.y,-BATHROOM_FITOUT.builtIn.footprintMm.y0+2.25*fs)
        :-room.standingPointMm.y;
      return <g key={room.id} opacity={roomId&&roomId!==room.id?0.35:1}>
        <text x={x} y={y-fs} fontSize={fs*.85} textAnchor="middle" fill="#657285" stroke="#fafbfc" strokeWidth={fs*.22} paintOrder="stroke">{room.number}</text>
        {showName&&<text x={x} y={y+fs*.35} fontSize={fs} fontWeight="600" textAnchor="middle" fill="#25354a" stroke="#fafbfc" strokeWidth={fs*.25} paintOrder="stroke">{room.name.replace(' · ulica','').replace(' · dvor','').replace(' do dvora','').replace('Spoločná ','')}</text>}
        <text x={x} y={y+(showName?1.6:.4)*fs} fontSize={fs*.85} textAnchor="middle" fill="#5a697a" stroke="#fafbfc" strokeWidth={fs*.22} paintOrder="stroke">{numberSk(room.area,2)} m²</text>
      </g>;
    })}</g>}
    {layers.walls&&<><AcousticWallMarks roomId={roomId} fontSize={Math.min(110,unitsPerPixel*11)}/><BathroomDoorAxis roomId={roomId} minX={clipRect?.x0}/></>}
    {dimensions&&<>{!roomId&&<PlanDimensions rect={{x0:6440,y0:3000,x1:28040,y1:22035}} unit="m" size={150} left={siteVisible} sideOffsetMm={heatingLayout==='B-wall'&&!siteVisible?660:undefined}/>}{rooms.filter(r=>r.id===roomId).map(r=><PlanDimensions key={r.id} rect={r.bounds} unit={unit}
      labelX={roomId==='ROOM-1-06'&&showV2?(r.bounds.x0+wcBranchX)/2:undefined}
      offsetMm={roomId==='ROOM-1-03'&&airVisible&&archivedEdge?r.bounds.y0-archivedEdge+100:600}
      sideOffsetMm={roomId==='ROOM-1-07'&&airVisible&&!archivedExhaust?480:600}
      left={roomId==='ROOM-1-07'||(roomId==='ROOM-1-04'&&heatingLayout==='B-wall')||(roomId==='ROOM-1-05'&&showV2)}/>)}</>}
    <g pointerEvents="none" fill="#7c889a" fontSize="130" letterSpacing="20" textAnchor="middle"><text x="15350" y="-11800">ZÁHRADA</text><text x="17300" y="-2100">ULICA · VSTUP</text></g>
  </>;
});

// A selected sanitary valve also needs the other branch and the shared
// outlet in view. Keep the individual item measurements in the inspector.
export function atticBounds(circuit:'V1'|'V2') {
  return unionBounds(atticRoutes[circuit].map(id=>PLAN_ITEM_BY_ID.get(id)!.rect));
}

export function ItemMiniature({item,componentId,attic}:{item:PlanItem;componentId?:string|null;attic?:'V1'|'V2'}) {
  const patternPrefix=`pd-mini-${useId().replace(/[^a-z0-9_-]/gi,'')}`;
  const mesh=item.meshes.find(m=>m.id===componentId);
  const swing=item.id===K1_ITEMS.hatch&&!mesh;
  const r=attic?atticBounds(attic):mesh?.rect??(swing?{...item.rect,y1:K1_PLAN.hinge.y+K1.hatch.width}:item.rect);
  const pad=Math.max(r.x1-r.x0,r.y1-r.y0)*.16+50;
  return <svg viewBox={`${r.x0-pad} ${-r.y1-pad} ${r.x1-r.x0+pad*2} ${r.y1-r.y0+pad*2}`} aria-label={`Pohľad zhora: ${item.name}`} role="img">
    <AcousticHatches prefix={patternPrefix}/>
    {attic?atticRoutes[attic].map(id=><KitchenAir key={id} id={id} compact attic selected={id===item.id}/>)
      :isOfficeComfort(item.id)&&!mesh?<OfficeComfort id={item.id}/>:isKitchenAir(item.id)?<KitchenAir id={item.id} compact/>:item.meshes.map(m=>projectPlanPart(item,m)).sort((a,b)=>a.elevation-b.elevation)
      .map(({mesh:m,upperCabinet,fill,stroke,path})=>upperCabinet&&m.id!==componentId?null:
        <MeshSilhouette key={m.id} mesh={m} d={path} fill={m.id===componentId?'#3e78e9':acousticMeshInfo(m.name)?`url(#${patternPrefix}-${acousticMeshInfo(m.name)!.material})`:fill} opacity={componentId&&m.id!==componentId?0.15:1} stroke={stroke??'#677486'} strokeWidth=".5" vectorEffect="non-scaling-stroke"/>)}
    {swing&&<HatchSwing ink="#4b5663"/>}
  </svg>;
}

function UtilityClearances({unit,dimensions}:{unit:'mm'|'cm'|'m';dimensions:boolean}) {
  const {boiler:b,accumulator:t,flue:{stack},equipment:{dhw}}=HEATING_MODELS['B-wall'];
  const door=SERVICE_CORE_REVISION.exteriorDoor;
  const body=b.body.footprintMm, hopper=b.hopper.footprintMm;
  const burner=b.burner.footprintMm, heater=dhw.footprintMm;
  const center=(r:RectMm)=>(r.x0+r.x1)/2;
  const middle=(r:RectMm)=>(r.y0+r.y1)/2;
  const end=door.startYmm, x=hopper.x1-85;
  const axis=stack.centerMm.y;
  const frontLabelY=body.y1+280;
  const gap=(mm:number)=>formatMm(mm,unit);
  return <g className="pd-clearances" aria-label="Obslužné priestory · technická B" pointerEvents="none"
    fontSize="86" fontWeight="600" fill="#263f53" stroke="#fff" strokeWidth="23" paintOrder="stroke" strokeLinejoin="round">
    <g fill="#18756e">
      <Label x={t.centerMm.x} y={t.centerMm.y+55}>Akumulácia</Label>
      <Label x={t.centerMm.x} y={t.centerMm.y-60}>{t.nominalVolumeL} l · Ø{t.outerDiameterMm}</Label>
      <Label x={t.centerMm.x} y={t.centerMm.y-165} fontSize="73">bez izolácie Ø{t.transportDiameterWithoutInsulationMm}</Label>
    </g>
    <g aria-label={`${dhw.model} · na priečke pri kúpeľni`} fill="#80501b">
      <Box r={dhw.caseMm} rx="78" fill="#ffebbf" fillOpacity=".42" stroke="#996222" strokeWidth="1.25" strokeDasharray="5 3" vectorEffect="non-scaling-stroke"/>
      <Label x={dhw.centerMm.x} y={dhw.centerMm.y+80}>Bojler</Label>
      <Label x={dhw.centerMm.x} y={dhw.centerMm.y-30}>{dhw.capacityL} l</Label>
      <Label x={dhw.centerMm.x} y={dhw.centerMm.y-137} fontSize="75">+{numberSk(dhw.bottomMm/10)} cm</Label>
    </g>
    <Label x={center(hopper)} y={middle(hopper)+20}>Pelety</Label>
    <Label x={center(hopper)} y={middle(hopper)-95}>{b.hopper.nominalPelletCapacityKg} kg</Label>
    <Label x={center(body)+40} y={middle(body)+20}>← Kotol</Label>
    <Label x={center(body)+40} y={middle(body)-95}>{b.referenceOutputKw} kW</Label>
    <Label x={(stack.facadeXmm+SERVICE_CORE_REVISION.technicalFacadeInsideMm)/2} y={axis+141} fontSize="75">Dymovod →</Label>
    <circle cx={stack.centerMm.x} cy={-axis} r={stack.diameterMm/2} fill="none" stroke="#cad3dc" strokeWidth="9"/>
    <Label x={stack.centerMm.x} y={axis+244} fontSize="76">Komín Ø{stack.diameterMm}</Label>
    <Label x={stack.facadeXmm+289} y={door.startYmm+door.widthMm/2+68} fontSize="74">{door.id} · {door.widthMm}</Label>
    <g fill="#145d9e">
      <Box r={b.serviceRectMm} fillOpacity=".09" stroke="#256eaa" strokeWidth="1.25" strokeDasharray="6 4" vectorEffect="non-scaling-stroke"/>
      <Label x={center(b.serviceRectMm)} y={frontLabelY}>Pred čelom kotla</Label>
      <Label x={center(b.serviceRectMm)} y={frontLabelY-110}>{gap(b.frontServiceClearanceMm)}</Label>
      {dimensions&&<>
        <g stroke="#145d9e" strokeWidth="7" fill="none">
          <path d={`M${heater.x1} ${-axis}H${burner.x0} M${heater.x1} ${-axis-43}v86 M${burner.x0} ${-axis-43}v86`}/>
          <path d={`M${x} ${-hopper.y1}V${-end}m-54 0h54H${SERVICE_CORE_REVISION.technicalFacadeInsideMm} M${x-54} ${-hopper.y1}h108 M${x} ${-end}l-119 -153h-345`}/>
        </g>
        <Label x={(heater.x1+burner.x0)/2} y={axis+50} data-gap="burner-heater">{gap(b.clearFloorBeyondBurnerMm)}</Label>
        <Label x={x-289} y={end+195} data-gap="hopper-opening">{gap(b.hopper.openingGapMm)}</Label>
      </>}
    </g>
  </g>;
}

export function TechnicalClearances({heatingLayout=DEFAULT_HEATING_LAYOUT_ID,unit='mm',dimensions=true}:{
  heatingLayout?:HeatingModelId;unit?:'mm'|'cm'|'m';dimensions?:boolean;
}){
  if(heatingLayout==='B-wall')return <UtilityClearances unit={unit} dimensions={dimensions}/>;
  const h=HEATING_MODELS[heatingLayout],b=h.boiler,t=h.accumulator,door=SERVICE_CORE_REVISION.exteriorDoor;
  const zones=[{rect:b.serviceRectMm,color:'#256eaa',label:`Pred kotlom ${numberSk(b.frontServiceClearanceMm)} mm`},
    {rect:t.serviceRectMm,color:'#187c75',label:'Prípojky · 600'},
    {rect:h.storage.frontClearanceRectMm,color:'#93602a',label:'Skriňa · 600'},
    {rect:h.shelving.frontClearanceRectMm,color:'#7b664c',label:'Police · 600'}];
  return <g pointerEvents="none" aria-label={`Obslužné priestory · technická ${h.layout}`} className="pd-clearances">
    {zones.map(({rect:r,color,label})=><g key={color}>
      <Box r={r} fill={color} fillOpacity=".08" stroke={color} strokeWidth="1.25" strokeDasharray="6 4" vectorEffect="non-scaling-stroke"/>
      <text x={(r.x0+r.x1)/2} y={-(r.y0+r.y1)/2} fontSize="75" fill={color} stroke="white" strokeWidth="24" paintOrder="stroke" textAnchor="middle">{label}</text>
    </g>)}
    <text x={t.centerMm.x} y={-t.centerMm.y-35} textAnchor="middle" fontSize="90" fill="#187c75" stroke="white" strokeWidth="28" paintOrder="stroke">{numberSk(t.nominalVolumeL)} l · Ø{numberSk(t.outerDiameterMm)}</text>
    <text x={t.centerMm.x} y={-t.centerMm.y+85} textAnchor="middle" fontSize="70" fill="#187c75" stroke="white" strokeWidth="22" paintOrder="stroke">bez izolácie Ø{t.transportDiameterWithoutInsulationMm}</text>
    <text x={HOUSE.facades.east.faceXmm+320} y={-(door.startYmm+door.widthMm/2)+30} textAnchor="middle" fontSize="80" fill="#45596e" stroke="white" strokeWidth="24" paintOrder="stroke">{door.id} · {door.widthMm}</text>
    <text x={(h.boiler.hopper.footprintMm.x0+h.boiler.hopper.footprintMm.x1)/2} y={-h.boiler.hopper.footprintMm.y0-100} textAnchor="middle" fontSize="65" fill="#45596e" stroke="white" strokeWidth="22" paintOrder="stroke">Zásobník · 180 kg</text>
    <text x={b.body.footprintMm.x1+90} y={-b.body.footprintMm.y0+120} fontSize="80" fill="#256eaa" stroke="white" strokeWidth="24" paintOrder="stroke">Čelo kotla →</text>
    <text x={h.flue.centerMm.x} y={-h.flue.centerMm.y+175} textAnchor="middle" fontSize="65" fill="#45596e" stroke="white" strokeWidth="22" paintOrder="stroke">Dymovod ↑</text>
    <text x={h.shelving.footprintMm.x0-40} y={-h.shelving.footprintMm.y1+80} textAnchor="end" fontSize="70" fill="#7b664c" stroke="white" strokeWidth="22" paintOrder="stroke">Regál {h.shelving.footprintMm.y1-h.shelving.footprintMm.y0} × {h.shelving.footprintMm.x1-h.shelving.footprintMm.x0}</text>
  </g>;
}
export function TechnicalLegend({heatingLayout=DEFAULT_HEATING_LAYOUT_ID}:{heatingLayout?:HeatingModelId}){
  if(heatingLayout==='B-wall'){
    const {boiler,flue,equipment:{dhw}}=HEATING_MODELS[heatingLayout];
    return <p className="pd-clearance-legend">
      <span>Modrá · obsluha kotla</span><span>Zelená · akumulačná nádrž</span>
      <small>Zásobník peliet končí {boiler.hopper.openingGapMm} mm pred otvorom dverí na dvor. Pod bojlerom je vyhradených {dhw.serviceBelowMm} mm na servis.</small>
      <strong style={{color:'#aa6021',flexBasis:'100%'}}>Od čela kotla po bojler je v pôdoryse {numberSk(boiler.frontServiceClearanceMm)} mm, od horáka {numberSk(boiler.clearFloorBeyondBurnerMm)} mm.</strong>
      <small>Dymovod vedie vo výške {numberSk(flue.stack.branchElevationMm)} mm priamo cez fasádu. Za kotlom je {boiler.modeledRearClearanceMm} mm, z toho hrdlo zaberá {flue.stockRearProjectionMm} mm. Odstupy a pripojenie komína treba pred montážou prepracovať.</small>
    </p>;
  }
  const h=HEATING_MODELS[heatingLayout],b=h.boiler;
  return <p className="pd-clearance-legend"><span>Modrá: obsluha kotla</span><span>Zelená: prípojky nádrže</span><span>Hnedá: skriňa a police</span><strong style={{color:'#aa6021',flexBasis:'100%'}}>Nádrž vľavo hore, kotol pod ňou, zásobník dole. Dvierka zatvorené, čelo doprava. Pred telesom {numberSk(b.frontServiceClearanceMm)} mm, pred horákom {numberSk(b.clearFloorBeyondBurnerMm)} mm. Návod uvádza vpredu 2 000 mm; odstupy musí vyriešiť dodávateľ.</strong><small>Za telesom je {b.modeledRearClearanceMm} mm k ľavej stene, zvislý dymovod je {numberSk(h.flue.wallClearanceMm)} mm od nej. Rozmerový obal zahŕňa kotol, násypku a podávač so zatvorenými dvierkami. Koleno, podávač a servisné otváranie treba potvrdiť. Napravo zostáva voľná plocha spoločná pre obsluhu a priechod k vonkajším dverám. Servisné plochy ponechať voľné.</small></p>;
}

export function StaticPlan({viewBox,roomId='',labels=true,livingLayout=DEFAULT_LIVING_LAYOUT_ID,heatingLayout=DEFAULT_HEATING_LAYOUT_ID}:{viewBox:PlanViewBox;roomId?:string;labels?:boolean;livingLayout?:LivingLayoutId;heatingLayout?:HeatingModelId}) {
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`} role="img" aria-label="Pôdorys aktuálneho 3D modelu">
    <PlanGeometry layers={{furniture:true,equipment:true,lighting:false,walls:true,openings:true,finishes:true}} details overhead={false} selectedId={null} componentId={null} roomId={roomId} labels={labels&&roomId!=='ROOM-1-07'} dimensions unitsPerPixel={viewBox.width/600} clipRect={{x0:viewBox.x,x1:viewBox.x+viewBox.width,y0:-viewBox.y-viewBox.height,y1:-viewBox.y}} livingLayout={livingLayout} heatingLayout={heatingLayout}/>
    {roomId==='ROOM-1-07'&&<TechnicalClearances heatingLayout={heatingLayout}/>}
  </svg>;
}
