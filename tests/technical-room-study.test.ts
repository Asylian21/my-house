import { describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { buildCoreScene } from '../lib/archive/technical-room-scene';
import { CORE_DOORS, CORE_VIEWS, technicalRoomStudy } from '../lib/archive/technical-room-study';
import { area } from '../lib/floor-plan-concept';
import { R18_HEATING, HEATING_MODELS, pelletFeedPath, wallHeatingFitout } from '../lib/technical-design';
import { BATHROOM_FITOUT, WC_FITOUT, type RectMm } from '../lib/twin-interior';
import { SCENE_CENTER_MM } from '../lib/twin-render-frame';
import { contains, intersects, swingHits } from './floor-plan-geometry';

const width = (r: RectMm) => r.x1-r.x0;
const depth = (r: RectMm) => r.y1-r.y0;
const today = technicalRoomStudy('today');
const row = technicalRoomStudy('row');
const wider = technicalRoomStudy('wider');
const r9 = technicalRoomStudy('r9');
const setback = technicalRoomStudy('setback');

describe('archive study · 1.05 / 1.06 / 1.07', () => {
  it('keeps the previous wider row and the original arrangement in the archive', () => {
    expect(wider.heating).toBe(R18_HEATING);
    expect(wider.heating.equipment?.ventilation.model).toBe('DEFRO Air DRX 300 V');
    expect(wallHeatingFitout({westFaceMm:24831})).toEqual(today.heating);
    expect(wider.bathFitout.builtIn.footprintMm.x1).toBe(24532);
    expect(wider.wcFitout.basin.footprintMm.x1).toBe(24532);
    expect(wider.walls.find(w=>w.id==='IW-BATH-105-SOUTH-E')!.rectMm).toEqual({x0:24532,y0:7601,x1:27541,y1:7741});
    expect(wider.bathFitout.shower.footprintMm.y1+260).toBe(BATHROOM_FITOUT.shower.footprintMm.y1);
    expect(today.heating.accumulator.centerMm).toEqual({ x:25410, y:10123 });
    expect(HEATING_MODELS.B.boiler.rotationDegrees).toBe(-90);
    expect(today.heating.boiler.hopper.fillingStandingPointMm).toEqual({x:26560,y:9190});
    expect(today.equipment).toBeNull();
    expect(today.entry).toMatchObject({door:{startYmm:9000}, wallReturnMm:812, moveMm:0, axisY:9498});
    expect(today.heating.storage).not.toBeNull();
    expect(today.heating.hydraulicReserve).not.toBeNull();
    expect(row.walls).toEqual(today.walls);
    expect(row.technical).toEqual(today.technical);
    expect(today.heating.boiler.hopper.side).toBe('WEST');
    expect(today.heating.accumulator.connectionAzimuthDegrees).toBe(330);
    expect(row.heating.boiler.assemblyFootprintMm).toEqual(today.heating.boiler.assemblyFootprintMm);
    expect(r9.heating.boiler.originMm.x).toBe(today.heating.boiler.originMm.x-700);
    expect(wider.heating.boiler.originMm).toEqual(today.heating.boiler.originMm);
    const {dhw,ventilation}=wider.equipment!, previous=r9.equipment!;
    expect(wider.heating.accumulator).toEqual({...r9.heating.accumulator,
      placementZoneMm:{...r9.heating.accumulator.placementZoneMm,y1:dhw.footprintMm.y0}});
    expect(dhw.centerMm).toEqual({...previous.dhw.centerMm,y:previous.dhw.centerMm.y+190});
    expect(ventilation).toEqual({...previous.ventilation,controlSideClearanceMm:210});
    expect(wider.heating.flue.stack).toEqual(today.heating.flue.stack);
    expect(wider.heating.flue.centerMm).toEqual(today.heating.flue.centerMm);
  });

  it('moves one straight 139 mm partition and conserves the complete floor and partition area', () => {
    expect(width(wider.technical)).toBe(2839);
    expect(depth(wider.technical)).toBe(2971);
    expect(wider.areas.technical-today.areas.technical).toBeCloseTo(.44565,6);
    expect(today.areas.wc-wider.areas.wc).toBeCloseTo(.27,6);
    expect(today.areas.bathroom-wider.areas.bathroom).toBeCloseTo(.17565,6);
    const union = (s:typeof today) => [s.technical,s.toilet,...s.bathroom,...s.walls.map(w=>w.rectMm)];
    expect(area(union(wider))).toBeCloseTo(area(union(today)),8);
    for(const [i,r] of union(wider).entries()) {
      expect(union(wider).slice(i+1).some(other=>intersects(r,other))).toBe(false);
    }
    expect(wider.walls).toHaveLength(4);
    for (const w of wider.walls) {
      expect(w.role).toBe('PARTITION');
      if(w.id.endsWith('EAST')) {
        expect(width(w.rectMm)).toBe(139);
        expect(w.rectMm.x0).toBe(wider.toilet.x1);
        expect(w.rectMm.x1).toBe(wider.technical.x0);
      }
    }
  });

  it('retains the WC outlet, full-size basins, laundry service space, shower and door swings', () => {
    const {wcFitout, bathFitout, toilet, vanity, tower} = wider;
    expect(width(toilet)).toBe(1749);
    expect(wcFitout.toilet).toEqual(WC_FITOUT.toilet);
    expect(wider.wcApproach).toBe(1399);
    expect(wider.openWcLeafToBasin).toBe(665);
    expect(wcFitout.basin.footprintMm.x1).toBe(toilet.x1);
    expect(swingHits(CORE_DOORS.wc,wcFitout.basin.footprintMm)).toBe(false);
    expect(swingHits(CORE_DOORS.wc,wcFitout.toilet.footprintMm)).toBe(false);
    expect(width(vanity)).toBe(1063);
    expect(width(tower)).toBe(686);
    const sink = bathFitout.builtIn.basin.footprintMm;
    expect(width(sink)).toBe(800);
    expect(sink.x0-vanity.x0).toBe(vanity.x1-sink.x1);
    expect(depth(bathFitout.shower.footprintMm)).toBe(900);
    expect(bathFitout.builtIn.appliances).toHaveLength(2);
    for(const a of bathFitout.builtIn.appliances) {
      expect(contains(tower,a.footprintMm)).toBe(true);
      expect([width(a.footprintMm),depth(a.footprintMm)]).toEqual([600,600]);
    }
    expect(depth(bathFitout.applianceServiceRectMm)).toBe(900);
    expect(contains(wider.bathroom[0],bathFitout.applianceServiceRectMm)).toBe(true);
    expect(swingHits(CORE_DOORS.bathroom,bathFitout.applianceServiceRectMm)).toBe(false);
  });

  it.each(['wider','r9','setback'] as const)('can leave the WC full width with a shallow bay in %s', view => {
    const s=technicalRoomStudy(view,true,true);
    expect(s.wcFitout).toEqual(today.wcFitout);
    expect(s.toilet).toEqual(today.toilet);
    expect(s.bathFitout).toEqual(wider.bathFitout);
    expect(s.bay).toEqual({x0:24671,y0:7741,x1:24821,y1:8772});
    expect(s.areas.technical).toBeCloseTo(8.143669,6);
    expect(s.cornerGap).toBeCloseTo(176.79,2);
    expect(s.cornerGap!).toBeGreaterThan(s.heating.accumulator.wallClearanceMm);
    expect(s.gap).toBe(technicalRoomStudy(view).gap);
    expect(depth(s.equipment!.rack!.footprintMm)).toBe(600);
    expect(s.heating.accumulator).toEqual(technicalRoomStudy(view).heating.accumulator);
    const parts=[s.technical,s.bay!,s.toilet,...s.bathroom,...s.walls.map(w=>w.rectMm)];
    expect(area(parts)).toBeCloseTo(area([today.technical,today.toilet,...today.bathroom,...today.walls.map(w=>w.rectMm)]),8);
    for (const [i,r] of parts.entries()) expect(parts.slice(i+1).some(other=>intersects(other,r))).toBe(false);
  });

  it('compares jacket spacing separately from boiler servicing and handling constraints', () => {
    expect([row.gap,wider.gap,setback.gap]).toEqual([422,572,572]);
    expect([row.portGap,wider.portGap,setback.portGap]).toEqual([242,392,392]);
    expect(setback.sideCheck).toEqual({bodyX:25812,overlap:107});
    expect([today.flueOffset,row.flueOffset,wider.flueOffset,setback.flueOffset]).toEqual([1060,1760,1060,1760]);
    expect([wider.heating.boiler.frontServiceClearanceMm,setback.heating.boiler.frontServiceClearanceMm]).toEqual([1915,1795]);
    expect(setback.heating.boiler).toMatchObject({modeledSideClearanceMm:701,modeledRearClearanceMm:500});
    expect(setback.targetDepth).toBe(3156);
    expect(setback.depthShortfall).toBe(205);
    expect(width(row.staging!)).toBe(901);
    expect(width(wider.staging!)).toBe(1051);
    expect(width(setback.staging!)).toBe(1051);
    for(const s of [row,r9,wider,setback]) {
      const {boiler:b,accumulator:tank,flue}=s.heating;
      const body=b.body.footprintMm, hopper=b.hopper.footprintMm;
      expect(s.tankRect.x1+tank.connectionProjectionMm).toBeLessThan(body.x0);
      expect(tank.connectionAzimuthDegrees).toBe(0);
      expect(tank.serviceRectMm.x1).toBe(Math.min(body.x0,hopper.x0));
      expect(width(tank.serviceRectMm)).toBe(s.portGap);
      expect(b.hopper.side).toBe(s===wider?'WEST':'EAST');
      if(s===wider){
        expect(hopper.x1).toBeLessThan(body.x0);
        expect(b.feeder).toMatchObject({outletAcrossMm:32,accessoryDirection:1});
      }else{
        expect(body.x1).toBeLessThan(hopper.x0);
        expect(b.feeder).toMatchObject(HEATING_MODELS.B.boiler.feeder);
      }
      const {hoseStart,hoseControl,hoseEnd}=pelletFeedPath(b);
      for (const axis of ['x','y','elevationM'] as const) {
        expect(hoseControl[axis]).toBeCloseTo((hoseStart[axis]+hoseEnd[axis])/2);
      }
      expect(hoseStart.elevationM).toBeGreaterThan(hoseEnd.elevationM);
      expect(b.hopper.fillingStandingPointMm.x).toBe(s===wider?26560:(hopper.x0+hopper.x1)/2);
      expect(b.doorOpeningReserveMm.x0).toBe(s===wider?body.x0-b.doorSideExtensionMm:body.x0);
      expect(b.doorOpeningReserveMm.x1).toBe(s===wider?body.x1:body.x1+b.doorSideExtensionMm);
      expect(b.sideClearancesMm.east).toBe(1);
      expect(s.entry).toMatchObject(s===wider?{door:{startYmm:9300}, wallReturnMm:512, moveMm:300, axisY:9798}
        :{door:{startYmm:9200}, wallReturnMm:612, moveMm:200, axisY:9698});
      expect(hopper.y1).toBeLessThan(s.entry.door.startYmm);
      expect(flue.centerMm.x).toBe((body.x0+body.x1)/2);
      expect(flue.stack.centerMm.y+flue.diameterMm/2).toBeLessThan(hopper.y0);
      expect(contains(s.clear,s.tankRect)).toBe(true);
      const {rack,ventilation:v,dhw,condensers}=s.equipment!;
      expect([width(rack!.footprintMm),depth(rack!.footprintMm),rack!.heightMm]).toEqual([280,600,750]);
      expect(rack!.heightMm).toBeLessThan(v.bottomMm);
      expect([width(v.footprintMm),depth(v.footprintMm),v.ports.length,v.headroomMm]).toEqual([569,987,4,664]);
      expect([width(dhw.footprintMm),depth(dhw.footprintMm),dhw.heightMm,dhw.capacityL]).toEqual([540,520,1050,115]);
      expect([dhw.bottomMm,dhw.topMm,dhw.bracketElevationMm,dhw.serviceBelowMm]).toEqual([1200,2250,1967,600]);
      expect(v.controlSideClearanceMm).toBe(v.footprintMm.y0-dhw.footprintMm.y1);
      expect(v.controlSideClearanceMm).toBe(s===wider?210:400);
      expect(s.clear.y1-v.footprintMm.y1).toBe(30);
      expect([v.footprintMm.x0,dhw.footprintMm.x0]).toEqual([s.clear.x0,s.clear.x0]);
      expect(dhw.footprintMm.y0-s.tankRect.y1).toBe(s===wider?210:20);
      expect(s.tankRect.y0-s.clear.y0).toBe(36);
      expect(condensers.centerHeightsMm).toHaveLength(2);
      expect(condensers.footprintMm.y0-s.entry.door.startYmm-s.entry.door.widthMm).toBe(46);
      expect(depth(s.staging!)).toBe(1947);
      expect(s.staging!.y0).toBe(s.tankRect.y1);
      for(const fixture of [rack!,dhw,v]) {
        expect(contains(s.clear,fixture.footprintMm)).toBe(true);
        expect(swingHits(CORE_DOORS.kitchen,fixture.footprintMm)).toBe(false);
      }
      expect(s.heating.storage).toBeNull();
      expect(s.heating.hydraulicReserve).toBeNull();
      for(const r of [s.heating.boiler.assemblyFootprintMm,s.heating.boiler.doorOpeningReserveMm,s.heating.boiler.serviceRectMm]) {
        for(const fixture of [rack!,dhw,v]) expect(intersects(r,fixture.footprintMm)).toBe(false);
        expect(intersects(r,s.staging!)).toBe(false);
        expect(intersects(r,s.tankRect)).toBe(false);
      }
      const clear=technicalRoomStudy(s.view,false);
      expect(clear.equipment!.rack).toBeNull();
      expect(clear.staging).toEqual(s.staging);
      expect(clear.heating).toEqual({...s.heating,equipment:{...s.equipment,rack:null}});
    }
  });
});

// Conservative world boxes of the actual rendered parts, including knobs, nozzles and handles.
function bounds(m:AbstractMesh) {
  m.computeWorldMatrix(true);
  const {minimumWorld:lo,maximumWorld:hi} = m.getBoundingInfo().boundingBox;
  return { name:m.name,x0:SCENE_CENTER_MM.x+1000*lo.x,x1:SCENE_CENTER_MM.x+1000*hi.x,
    y0:SCENE_CENTER_MM.y-1000*hi.z,y1:SCENE_CENTER_MM.y-1000*lo.z,z0:1000*lo.y,z1:1000*hi.y };
}

// The diagonal tube's axis-aligned box includes an empty corner at the door.
// Bound every vertex (and thus every triangle) by the plane parallel to the
// tube that is closest to the doorway. Positive values are clear of the tube.
function augerClearance(mesh:AbstractMesh, study:typeof wider) {
  const {inlet,outlet}=pelletFeedPath(study.heating.boiler);
  const dx=outlet.y-inlet.y,dy=inlet.x-outlet.x;
  const project=(x:number,y:number)=>(x*dx+y*dy)/Math.hypot(dx,dy);
  const vertices=mesh.getVerticesData('position')!;
  const transform=mesh.computeWorldMatrix(true);
  let edge=-Infinity;
  for(let i=0;i<vertices.length;i+=3) {
    const p=Vector3.TransformCoordinates(Vector3.FromArray(vertices,i),transform);
    edge=Math.max(edge,project(SCENE_CENTER_MM.x+1000*p.x,SCENE_CENTER_MM.y-1000*p.z));
  }
  expect(Number.isFinite(edge)).toBe(true);
  return (x:number,y:number)=>project(x,y)-edge;
}

describe('full-scale study geometry', () => {
  const layouts = CORE_VIEWS.flatMap(view=>
    (view==='wider' || view==='r9' || view==='setback'?[false,true]:[false]).flatMap(keepWc=>
      (view==='today'?[false]:[true,false]).map(rack=>({view,keepWc,rack}))));
  it.each(layouts)('$view · full WC $keepWc · rack $rack · verifies a 600 mm path between open doors against the meshes', ({view,keepWc,rack}) => {
    const engine = new NullEngine(), scene=new Scene(engine);
    scene.useRightHandedSystem=true;
    try {
      const s=technicalRoomStudy(view,rack,keepWc);
      const model=buildCoreScene(scene,s);
      model.setCutaway(false);
      for(const d of model.doors) if(d.passage) d.apply(1,0);
      const door=model.doors.find(d=>d.id===s.entry.door.id)!;
      const transport=s.heating.accumulator.transport;
      expect(door.passage!.halfClearWidthM*2000).toBeCloseTo(transport.clearWidthMm);
      expect(transport.clearWidthMm).toBeLessThan(s.heating.accumulator.transportDiameterWithoutInsulationMm);
      const parts=scene.meshes.filter(m=>m.isEnabled() && m.isVisible && m.visibility>0).map(bounds)
        .filter(b=>b.z0<1850 && b.z1>30);
      const auger=scene.meshes.find(m=>m.name.includes('šikmý šnekový podávač'))!;
      const distanceFromAuger=augerClearance(auger,s);
      const nozzles=parts.filter(b=>b.name.includes('hydraulické hrdlo'));
      expect(nozzles).toHaveLength(4);
      if (s.bay) for(const b of nozzles) expect(b.x0-s.clear.x0).toBeGreaterThan(150);
      // The former burner entered this 60 × 60 cm landing. Verify the whole
      // square inside the open jamb, including the two ends of the sloped auger.
      const center=SCENE_CENTER_MM.y-door.passage!.center.z*1000;
      expect(center).toBeCloseTo(s.entry.axisY);
      const threshold=bounds(scene.meshes.find(m=>m.name==='Vonkajší prah')!);
      expect(threshold.y0).toBeCloseTo(s.entry.door.startYmm);
      expect(threshold.y1).toBeCloseTo(s.entry.door.startYmm+s.entry.door.widthMm);
      expect(s.entry.facadeWalls[2].y1).toBeCloseTo(threshold.y0);
      expect(s.entry.facadeWalls[3].y0).toBeCloseTo(threshold.y1);
      const landing={x0:s.clear.x1-600,x1:s.clear.x1,y0:center-300,y1:center+300};
      const intrusions=parts.filter(b=>b.name!==auger.name && intersects(b,landing)).map(b=>b.name);
      if (view==='today') expect(intrusions.some(name=>name.includes('PELLET-BURNER'))).toBe(true);
      if (s.staging) {
        const body=parts.find(b=>b.name.includes('kombinované teleso'))!;
        const hopper=parts.find(b=>b.name.includes('zásobník peliet približne'))!;
        const motor=parts.find(b=>b.name.includes('motor s prevodovkou'))!;
        const burner=parts.find(b=>b.name.includes('automaticky čistený peletový horák'))!;
        const r10=view==='wider';
        expect(r10 ? hopper.x1<body.x0 : body.x1<hopper.x0).toBe(true);
        expect(contains(hopper,parts.find(b=>b.name.includes('štvorboké lievikové dno'))!)).toBe(true);
        const flue=parts.find(b=>b.name.includes('výrobné zadné hrdlo'))!;
        expect((flue.x0+flue.x1)/2).toBeCloseTo((body.x0+body.x1)/2,1);
        expect((flue.x0+flue.x1)/2).toBeCloseTo(s.heating.flue.centerMm.x,1);
        expect(s.clear.x1-Math.max(body.x1,hopper.x1)).toBeCloseTo(1,1);
        expect(threshold.y0).toBeCloseTo(r10?9300:9200,1);
        const units=parts.filter(b=>b.name.includes('OUTDOOR-AC-') && b.name.endsWith('plášť'));
        expect(units).toHaveLength(2);
        for(const unit of units) expect((unit.y0+unit.y1)/2).toBeCloseTo(r10?10690:10590,1);
        // The mirrored auger sits entirely south of the landing. For the
        // earlier diagonal layout also check the separating plane by the door.
        if(r10){
          expect(bounds(auger).y1).toBeLessThan(landing.y0);
          expect((motor.x0+motor.x1)/2).toBeCloseTo(27043,1);
          expect(landing.y0-motor.y1).toBeCloseTo(210,1);
          expect(landing.y0-burner.y1).toBeCloseTo(282,1);
        } else {
          for (const x of [landing.x0,landing.x1]) for (const y of [landing.y0,landing.y1])
            expect(distanceFromAuger(x,y)).toBeGreaterThan(0);
        }
        expect(intrusions).toEqual([]);
        for(const tip of nozzles) {
          expect(tip.x1).toBeCloseTo(s.tankRect.x1+s.heating.accumulator.connectionProjectionMm,1);
          expect(Math.min(body.x0,hopper.x0)-tip.x1).toBeCloseTo(s.portGap!,1);
          expect(tip.y1).toBeLessThan(s.staging.y0);
          expect(tip.x1-tip.x0).toBeGreaterThan(tip.y1-tip.y0);
        }
        const clear={x0:s.staging.x0+1,y0:s.staging.y0+1,x1:s.staging.x1-1,y1:s.staging.y1-1};
        expect(parts.filter(b=>intersects(b,clear)).map(b=>b.name)).toEqual([]);
      }
      const conflicts=new Set<string>();
      // At <=8 mm intervals, a radius of 304 mm covers each intervening 300 mm disc.
      for(let i=1;i<s.passage.length;i++) {
        const [ax,ay]=s.passage[i-1],[bx,by]=s.passage[i];
        const steps=Math.ceil(Math.hypot(ax-bx,ay-by)/8);
        for(let j=0;j<=steps;j++) {
          const x=ax+(bx-ax)*j/steps,y=ay+(by-ay)*j/steps;
          for(const b of parts) {
            const dx=Math.max(0,b.x0-x,x-b.x1),dy=Math.max(0,b.y0-y,y-b.y1);
            if(dx*dx+dy*dy<304**2 && (b.name!==auger.name || distanceFromAuger(x,y)<304)) conflicts.add(b.name);
          }
        }
      }
      expect([...conflicts]).toEqual([]);
      const names=scene.meshes.map(m=>m.name);
      expect(names.some(n=>n.includes('STORAGE-CABINET'))).toBe(view==='today');
      if (view!=='today') expect(names.some(n=>/HYDRAULIC-RESERVE|PELLET-BAG-|VACUUM ·/.test(n))).toBe(false);
      expect(names.some(n=>/Keramická doska|Horná zásuvka/.test(n))).toBe(false);
      expect(names.some(n=>n.includes('SERVICE-RACK'))).toBe(Boolean(s.equipment?.rack));
      expect(names.filter(n=>n.includes('HRV · hrdlo'))).toHaveLength(s.equipment?4:0);
      expect(names.filter(n=>n.includes('DHW · biely'))).toHaveLength(s.equipment?1:0);
      if(s.equipment){
        const {dhw,ventilation,rack}=s.equipment;
        const meshes=scene.meshes.filter(m=>m.name.includes('DHW · '));
        const guard=bounds(meshes.find(m=>m.name.includes('navigačný obrys'))!);
        const parts=meshes.filter(m=>m.isVisible).map(bounds);
        expect(Math.min(...parts.map(p=>p.z0))).toBeCloseTo(dhw.bottomMm,1);
        expect(Math.max(...parts.map(p=>p.z1))).toBeCloseTo(dhw.topMm,1);
        expect(guard.z0).toBeCloseTo(dhw.bottomMm,1);
        expect(guard.z1).toBeCloseTo(dhw.topMm,1);
        const checkInstallation=(actual:RectMm[],envelope:RectMm,planned:RectMm)=>{
          for(const axis of ['x0','x1','y0','y1'] as const) {
            expect(envelope[axis]).toBeCloseTo(planned[axis],1);
            const edge=axis.endsWith('0')?Math.min:Math.max;
            expect(edge(...actual.map(p=>p[axis]))).toBeCloseTo(envelope[axis],1);
          }
          expect(swingHits(CORE_DOORS.kitchen,envelope)).toBe(false);
        };
        checkInstallation(parts,guard,dhw.footprintMm);
        const dial=parts.find(p=>p.name.endsWith('os teplomera'))!;
        expect(dial.x1).toBeCloseTo(guard.x1,1);
        expect(guard.y0).toBeGreaterThan(s.tankRect.y1);
        const anchors=parts.filter(p=>p.name.endsWith('kotvenie'));
        expect(anchors).toHaveLength(2);
        anchors.forEach(p=>expect(p.x0).toBeCloseTo(s.clear.x0,1));
        expect(anchors[1].y0-anchors[0].y0).toBeCloseTo(dhw.bracketSpanMm,1);
        expect(parts.filter(p=>p.name.includes('záves'))).toHaveLength(2);
        const ports=parts.filter(p=>p.name.includes('spodná prípojka'));
        expect(ports).toHaveLength(5);
        ports.forEach((p,i)=>{
          expect(p.z0).toBeCloseTo(dhw.bottomMm,1);
          expect((p.x0+p.x1)/2).toBeCloseTo(dhw.ports[i].x,1);
          expect((p.y0+p.y1)/2).toBeCloseTo(dhw.ports[i].y,1);
        });
        // Check the control-side service space between the actual housings.
        const air=scene.meshes.filter(m=>m.name.includes('HRV · ') && m.isVisible).map(bounds);
        const airGuard=bounds(scene.meshes.find(m=>m.name.endsWith('HRV · navigačný obrys'))!);
        checkInstallation(air,airGuard,ventilation.footprintMm);
        const controlGap=air.find(p=>p.name.endsWith('elektronika'))!.y0-guard.y1;
        expect(controlGap).toBeCloseTo(ventilation.controlSideClearanceMm,1);
        if(view==='wider') expect(guard.y0-s.tankRect.y1).toBeCloseTo(controlGap,1);
        expect(air.find(p=>p.name.endsWith('servisný panel'))!.x1).toBeGreaterThan(airGuard.x1-4);
        if(rack){
          const shelves=scene.meshes.filter(m=>m.name.includes('SERVICE-RACK · ') && m.isVisible).map(bounds);
          const rackGuard=bounds(scene.meshes.find(m=>m.name.endsWith('SERVICE-RACK · navigačný obrys'))!);
          checkInstallation(shelves,rackGuard,rack.footprintMm);
          expect(contains(airGuard,rackGuard)).toBe(true);
          expect(rackGuard.z1).toBeLessThan(airGuard.z0);
          // The condensate trap runs above the rack. Below the top shelf only
          // the downpipe remains, in the gap between the frame and the wall.
          const drain=scene.meshes.find(m=>m.name.endsWith('HRV · odvod kondenzátu'))!;
          const positions=drain.getVerticesData('position')!;
          const matrix=drain.computeWorldMatrix(true);
          let pipeFront=-Infinity;
          for(let i=0;i<positions.length;i+=3){
            const p=Vector3.TransformCoordinates(Vector3.FromArray(positions,i),matrix);
            if(p.y*1000<=rackGuard.z1) pipeFront=Math.max(pipeFront,SCENE_CENTER_MM.x+p.x*1000);
          }
          expect(pipeFront).toBeGreaterThan(airGuard.x0);
          expect(pipeFront).toBeLessThan(rackGuard.x0);
        }
        const necks=air.filter(p=>p.name.includes('hrdlo'));
        expect(necks).toHaveLength(4);
        necks.forEach((p,i)=>{
          expect((p.x0+p.x1)/2).toBeCloseTo(ventilation.ports[i].x,1);
          expect((p.y0+p.y1)/2).toBeCloseTo(ventilation.ports[i].y,1);
        });
      }
      expect(names.filter(n=>n.includes('OUTDOOR-AC-') && n.endsWith('ventilátor'))).toHaveLength(s.equipment?2:0);
      model.setOpen('bath');
      const appliances=scene.meshes.filter(m=>m.name.includes('otváravé dvierka · rám')).map(bounds);
      expect(appliances).toHaveLength(2);
      for (const leaf of appliances) {
        expect(contains(s.bathFitout.applianceServiceRectMm,leaf)).toBe(true);
        expect(depth(leaf)).toBeCloseTo(470,0);
        expect(intersects(s.vanity,leaf)).toBe(false);
      }
      model.setCutaway(true);
      expect(scene.meshes.find(m=>m.name==='Strop 0')!.isEnabled()).toBe(false);
      expect(scene.meshes.find(m=>m.name==='Rez vonkajšieho komína')!.isEnabled()).toBe(true);
    } finally { scene.dispose(); engine.dispose(); }
  });
});
