import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, it } from 'vitest';
import { buildCoreScene } from '../lib/archive/technical-room-scene';
import { CORE_DOORS, PASSAGE_WIDTH_MM, technicalRoomStudy } from '../lib/archive/technical-room-study';
import { SCENE_CENTER_MM } from '../lib/twin-render-frame';

function bounds(mesh:AbstractMesh) {
  mesh.computeWorldMatrix(true);
  const { minimumWorld:lo, maximumWorld:hi } = mesh.getBoundingInfo().boundingBox;
  return { x0:SCENE_CENTER_MM.x+1000*lo.x, x1:SCENE_CENTER_MM.x+1000*hi.x,
    y0:SCENE_CENTER_MM.y-1000*hi.z, y1:SCENE_CENTER_MM.y-1000*lo.z,
    z0:1000*lo.y, z1:1000*hi.y };
}

// The duct is a single bent mesh. Its overall bounding box projects the low
// connection inside the hood all the way across the utility-room doorway.
function obstacleBounds(mesh:AbstractMesh) {
  if (!mesh.name.startsWith('KITCHEN-EXHAUST · ') || !mesh.metadata?.bendRadiusMm) return [bounds(mesh)];
  const matrix=mesh.computeWorldMatrix(true);
  const vertices=mesh.getVerticesData('position')!;
  const indices=mesh.getIndices()!;
  expect(indices.length).toBeGreaterThan(0);
  const points=Array.from({length:vertices.length/3},(_,i)=>{
    const p=Vector3.TransformCoordinates(Vector3.FromArray(vertices,3*i),matrix);
    return {x:SCENE_CENTER_MM.x+1000*p.x,y:SCENE_CENTER_MM.y-1000*p.z,z:1000*p.y};
  });
  const boxes=[];
  for(let i=0;i<indices.length;i+=3){
    const a=points[indices[i]],b=points[indices[i+1]],c=points[indices[i+2]];
    boxes.push({x0:Math.min(a.x,b.x,c.x),x1:Math.max(a.x,b.x,c.x),
      y0:Math.min(a.y,b.y,c.y),y1:Math.max(a.y,b.y,c.y),
      z0:Math.min(a.z,b.z,c.z),z1:Math.max(a.z,b.z,c.z)});
  }
  return boxes;
}

// Babylon stores matrices as float32. Permit contact at a face within 0.1 mm.
function overlaps(a:ReturnType<typeof bounds>, b:ReturnType<typeof bounds>) {
  return a.x1>b.x0+.1 && a.x0<b.x1-.1 && a.y1>b.y0+.1 && a.y0<b.y1-.1
    && a.z1>b.z0+.1 && a.z0<b.z1-.1;
}

describe('technical room · passage from the open side door', () => {
  const study = technicalRoomStudy('wider');
  const check = study.passageCheck!;

  it('preserves the former R9 route and gains 100 mm in both R10 clearances', () => {
    for (const view of ['row', 'today', 'setback'] as const) {
      expect(technicalRoomStudy(view).passageCheck).toBeNull();
    }
    const r9 = technicalRoomStudy('r9');
    expect(r9.heating.boiler.hopper.side).toBe('EAST');
    expect(r9.entry.axisY).toBe(9698);
    expect(r9.passageCheck).toMatchObject({ edgeY:9398, motorMarginMm:110, burnerMarginMm:182 });
    expect(check.motorMarginMm-r9.passageCheck!.motorMarginMm).toBe(100);
    expect(check.burnerMarginMm-r9.passageCheck!.burnerMarginMm).toBe(100);
    expect(technicalRoomStudy('wider', false, true).passageCheck).toEqual(check);
  });

  it('checks both measured gaps, the open door and its approach against the actual meshes', () => {
    const engine = new NullEngine(), scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    try {
      const model = buildCoreScene(scene, study);
      model.setCutaway(false);
      model.setExterior(true);
      const door = model.doors.find(d => d.id === study.entry.door.id)!;
      const exitY = SCENE_CENTER_MM.y - door.passage!.center.z * 1000;
      const radius = PASSAGE_WIDTH_MM/2;
      expect(study.entry.clearWidthMm).toBe(648);
      expect(study.entry.clearWidthMm).toBeCloseTo(door.passage!.halfClearWidthM * 2000);
      expect(door.passage!.halfClearWidthM * 1000-radius).toBeCloseTo(24);
      expect(exitY).toBeCloseTo(9798);
      expect(radius).toBe(300);
      expect(check.edgeY).toBeCloseTo(exitY-radius);
      expect(study.passage).toHaveLength(3);
      const [[kitchenX,kitchenY],[turnX,turnY],[outsideX,outsideY]] = study.passage;
      expect(kitchenX).toBe(turnX);
      expect(turnY).toBeCloseTo(exitY);
      expect(outsideY).toBeCloseTo(exitY);
      for (const [part, name, margin, expected] of [
        [check.motor,'PELLET-AUGER · motor s prevodovkou',check.motorMarginMm,210],
        [check.burner,'PELLET-BURNER ·',check.burnerMarginMm,282],
      ] as const) {
        const parts = scene.meshes.filter(m=>m.name.includes(name)).map(bounds);
        const mesh = {
          x0:Math.min(...parts.map(p=>p.x0)), x1:Math.max(...parts.map(p=>p.x1)),
          y0:Math.min(...parts.map(p=>p.y0)), y1:Math.max(...parts.map(p=>p.y1)),
        };
        for (const side of ['x0','x1','y0','y1'] as const) expect(part[side]).toBeCloseTo(mesh[side],1);
        // Both components meet the projection of the straight portion, so
        // their perpendicular gaps also bound the full turn into the kitchen.
        expect(mesh.x1).toBeGreaterThan(turnX);
        expect(mesh.x0).toBeLessThan(outsideX);
        expect(margin).toBeCloseTo(exitY-radius-mesh.y1,1);
        expect(margin).toBe(expected);
      }

      const westEquipment = scene.meshes.filter(m=>m.name.includes('DHW ·') || m.name.includes('HRV ·'));
      const fronts = westEquipment.filter(m=>m.isVisible).map(bounds);
      expect(kitchenX-radius-Math.max(...fronts.map(p=>p.x1))).toBeCloseTo(920,1);
      const openingEnd = study.entry.door.startYmm + study.entry.door.widthMm;

      const ac = study.equipment!.condensers.footprintMm;
      const shells = scene.meshes.filter(m=>m.name.includes('OUTDOOR-AC-') && m.name.endsWith('plášť')).map(bounds);
      expect(shells).toHaveLength(2);
      for (const shell of shells) expect(shell.y0).toBeCloseTo(ac.y0+9,1);
      expect(ac.y0-exitY-radius).toBeCloseTo(148);
      const brackets = scene.meshes.filter(m=>m.name.includes('OUTDOOR-AC-') && m.name.endsWith('nástenná konzola')).map(bounds);
      expect(brackets).toHaveLength(4);
      expect(Math.min(...brackets.map(b=>b.y0))-openingEnd).toBeCloseTo(145,1);
      const sill = scene.meshes.filter(m=>m.name.includes('EAST-04 · bočnica parapetu')).map(bounds);
      expect(Math.min(...sill.map(b=>b.y0))-ac.y1).toBeCloseTo(634.5,1);
      const moving = scene.meshes.filter(m=>m.metadata?.doorId===door.id);
      expect(moving.length).toBeGreaterThan(1);
      // The starting point outside clears the full swing, including handles.
      // Even at the tip of a 750 mm leaf, one degree covers less than 14 mm.
      for (let degree=0;degree<=90;degree++) {
        door.apply(degree/90,0);
        const sweep = moving.map(bounds);
        expect(Math.max(...sweep.map(b=>b.y1))+14).toBeLessThan(ac.y0);
        expect(Math.max(...sweep.map(b=>b.x1))+14).toBeLessThan(outsideX-radius);
      }

      // With both leaves open, sweep the full 600 mm diameter along each
      // straight segment. A closed segment includes both end caps and the turn.
      model.doors.find(d=>d.id===CORE_DOORS.kitchen.id)!.apply(1,0);
      const threshold = bounds(scene.meshes.find(m=>m.name.endsWith('EAST-03 · nízky prah'))!);
      expect(threshold.z1).toBeCloseTo(20,1);
      const obstacles = scene.meshes.filter(m=>m.isEnabled() && (m.isVisible || m.checkCollisions))
        .flatMap(obstacleBounds).filter(b=>b.z0<2000 && b.z1>threshold.z1+.1);
      const gap = (x0:number,y0:number,x1:number,y1:number) => Math.min(...obstacles.map(b=>
        Math.hypot(Math.max(0,x0-b.x1,b.x0-x1),Math.max(0,y0-b.y1,b.y0-y1))-radius));
      expect(gap(turnX,turnY,outsideX,outsideY)).toBeCloseTo(24,1);
      expect(gap(turnX,turnY,kitchenX,kitchenY)).toBeCloseTo(29,1);
    } finally { scene.dispose(); engine.dispose(); }
  });

  it('keeps the previous heater and the 400 mm control clearance in the earlier rows', () => {
    for (const view of ['row','r9','setback'] as const) {
      const {dhw,ventilation}=technicalRoomStudy(view).equipment!;
      expect(dhw.centerMm.y).toBe(9025);
      expect(study.equipment!.dhw.centerMm.y-dhw.centerMm.y).toBe(190);
      expect(ventilation.controlSideClearanceMm).toBe(400);
    }
  });

  it('keeps the R11 heater, floor and approach clear and detects the 190 mm control access shortfall', () => {
    const engine = new NullEngine(), scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    try {
      const model = buildCoreScene(scene, study);
      model.setCutaway(false);
      model.setExterior(true);
      const {dhw,ventilation} = study.equipment!;
      const {kitchen} = CORE_DOORS;
      const {door} = study.entry;
      const corner = { x0:kitchen.startMm+kitchen.widthMm, x1:study.clear.x1,
        y0:door.startYmm+door.widthMm, y1:study.clear.y1, z0:0, z1:ventilation.ceilingMm };
      expect(corner).toEqual({ x0:26881, x1:27500, y0:10200, y1:10702, z0:0, z1:2600 });
      // Include the step off the green route and keep the full height of the
      // side door free. Only the extraction run may cross above this space.
      const landing = {...corner, y0:check.edgeY, z1:door.heightMm};
      const underHeater = {...dhw.footprintMm, z0:dhw.bottomMm-dhw.serviceBelowMm, z1:dhw.bottomMm};
      const meshes = scene.meshes.filter(m=>m.isEnabled() && (m.isVisible || m.checkCollisions));
      const guards = meshes.filter(m=>m.metadata?.walkCollisionOnly && /DHW ·|HRV ·|SERVICE-RACK ·/.test(m.name));
      expect(guards).toHaveLength(3);
      const heater = bounds(guards.find(m=>m.name.includes('DHW ·'))!);
      const jacket = bounds(meshes.find(m=>m.name.endsWith('DHW · biely smaltovaný plášť'))!);
      const tank = bounds(meshes.find(m=>m.name.endsWith('akumulačná nádrž 800 l'))!);
      const controls = bounds(meshes.find(m=>m.name.endsWith('HRV · elektronika'))!);
      for (const side of ['x0','x1','y0','y1'] as const) expect(heater[side]).toBeCloseTo(dhw.footprintMm[side],1);
      expect(meshes.filter(m=>!m.name.includes('DHW ·') && overlaps(bounds(m),heater)).map(m=>m.name)).toEqual([]);
      expect(jacket.y0-tank.y1).toBeCloseTo(210,1);
      expect(controls.y0-jacket.y1).toBeCloseTo(210,1);
      expect(ventilation.controlSideClearanceMm).toBe(210);
      // The heater does not touch the electronics, but it does intrude into
      // the space recommended for servicing them. Keep these checks separate.
      const recommended = {...controls,y0:controls.y0-400,y1:controls.y0};
      expect(overlaps(jacket,recommended)).toBe(true);
      expect(jacket.y1-recommended.y0).toBeCloseTo(190,1);
      const access = {...recommended,y0:jacket.y1};
      const tankGap = {...heater,y0:tank.y1,y1:jacket.y0};
      const parts=meshes.map(m=>({name:m.name,boxes:obstacleBounds(m)}));
      const above=parts.filter(m=>m.boxes.some(b=>overlaps(b,corner)));
      expect(above.length).toBeGreaterThan(0);
      expect(above.every(m=>m.name.startsWith('KITCHEN-EXHAUST · '))).toBe(true);
      for (const zone of [landing,underHeater,access,tankGap]) {
        expect(parts.filter(m=>m.boxes.some(b=>overlaps(b,zone))).map(m=>m.name)).toEqual([]);
      }

      const doors = model.doors.filter(d=>d.id===door.id || d.id===kitchen.id);
      expect(doors).toHaveLength(2);
      const moving = meshes.filter(m=>doors.some(d=>m.metadata?.doorId===d.id));
      for (const d of doors) expect(moving.some(m=>m.metadata?.doorId===d.id)).toBe(true);
      for (let degree=0;degree<=90;degree++) {
        for (const d of doors) d.apply(degree/90,0);
        const swing=moving.map(m=>({name:m.name,rect:bounds(m)}));
        expect(swing.filter(m=>overlaps(m.rect,landing)||overlaps(m.rect,heater)).map(m=>m.name)).toEqual([]);
      }
    } finally { scene.dispose(); engine.dispose(); }
  });
});
