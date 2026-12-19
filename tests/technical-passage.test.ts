import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, it } from 'vitest';
import { buildCoreScene } from '../lib/archive/technical-room-scene';
import { PASSAGE_WIDTH_MM, technicalRoomStudy } from '../lib/archive/technical-room-study';
import { SCENE_CENTER_MM } from '../lib/twin-render-frame';

function bounds(mesh:AbstractMesh) {
  mesh.computeWorldMatrix(true);
  const { minimumWorld:lo, maximumWorld:hi } = mesh.getBoundingInfo().boundingBox;
  return { x0:SCENE_CENTER_MM.x+1000*lo.x, x1:SCENE_CENTER_MM.x+1000*hi.x,
    y0:SCENE_CENTER_MM.y-1000*hi.z, y1:SCENE_CENTER_MM.y-1000*lo.z };
}

describe('technical room · passage from the open side door', () => {
  const study = technicalRoomStudy('wider');
  const check = study.passageCheck!;

  it('only annotates the +15 cm row and leaves the dimensions independent of the shelf and WC', () => {
    for (const view of ['row', 'today', 'setback'] as const) {
      expect(technicalRoomStudy(view).passageCheck).toBeNull();
    }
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
      expect(exitY).toBeCloseTo(9698);
      expect(radius).toBe(300);
      expect(check.edgeY).toBeCloseTo(exitY-radius);
      expect(study.passage).toHaveLength(3);
      const [[kitchenX],[turnX,turnY],[outsideX,outsideY]] = study.passage;
      expect(kitchenX).toBe(turnX);
      expect(turnY).toBeCloseTo(exitY);
      expect(outsideY).toBeCloseTo(exitY);
      for (const [part, name, margin, expected] of [
        [check.motor,'PELLET-AUGER · motor s prevodovkou',check.motorMarginMm,110],
        [check.burner,'PELLET-BURNER ·',check.burnerMarginMm,182],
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

      // The wall-hung water heater faces the straight approach, just before
      // the turn. Include its projecting thermometer in the measured depth.
      const dhw = scene.meshes.filter(m=>m.name.includes('DHW ·') && !m.name.includes('navigačný obrys')).map(bounds);
      const front = Math.min(...dhw.map(m=>m.y0)), side = Math.min(...dhw.map(m=>m.x0));
      const openingEnd = study.entry.door.startYmm + study.entry.door.widthMm;
      expect(front-openingEnd).toBeCloseTo(62,1);
      expect(front-exitY-radius).toBeCloseTo(164,1);
      expect(side-kitchenX-radius).toBeCloseTo(165.5,1);

      const ac = study.equipment!.condensers.footprintMm;
      const shells = scene.meshes.filter(m=>m.name.includes('OUTDOOR-AC-') && m.name.endsWith('plášť')).map(bounds);
      expect(shells).toHaveLength(2);
      for (const shell of shells) expect(shell.y0).toBeCloseTo(ac.y0+9,1);
      expect(ac.y0-exitY-radius).toBeCloseTo(148);
      const brackets = scene.meshes.filter(m=>m.name.includes('OUTDOOR-AC-') && m.name.endsWith('nástenná konzola')).map(bounds);
      expect(brackets).toHaveLength(4);
      expect(Math.min(...brackets.map(b=>b.y0))-openingEnd).toBeCloseTo(145,1);
      const sill = scene.meshes.filter(m=>m.name.includes('EAST-04 · bočnica parapetu')).map(bounds);
      expect(Math.min(...sill.map(b=>b.y0))-ac.y1).toBeCloseTo(734.5,1);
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
    } finally { scene.dispose(); engine.dispose(); }
  });
});
