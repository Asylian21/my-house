import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, it } from 'vitest';
import { buildCoreScene } from '../lib/archive/technical-room-scene';
import { CORE_DOORS, technicalRoomStudy } from '../lib/archive/technical-room-study';
import { SCENE_CENTER_MM } from '../lib/twin-render-frame';
import type { RectMm } from '../lib/twin-interior';

describe('technical room · passage from the open side door', () => {
  const study = technicalRoomStudy('wider');
  const check = study.passageCheck!;

  it('only compares the +15 cm row and leaves the comparison independent of the shelf and WC', () => {
    for (const view of ['row', 'today', 'setback'] as const) {
      expect(technicalRoomStudy(view).passageCheck).toBeNull();
    }
    expect(technicalRoomStudy('wider', false, true).passageCheck).toEqual(check);
  });

  it('checks both straight-path intrusions and the diagonal bypass against the actual meshes', () => {
    const engine = new NullEngine(), scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    try {
      const model = buildCoreScene(scene, study);
      model.setCutaway(false);
      const door = model.doors.find(d => d.id === CORE_DOORS.outside.id)!;
      for (const d of model.doors) if (d.passage) d.apply(1, 0);
      const exitY = SCENE_CENTER_MM.y - door.passage!.center.z * 1000;
      const { straight, widthMm, doorWidthMm } = check;
      expect(doorWidthMm).toBe(648);
      expect(doorWidthMm).toBeCloseTo(door.passage!.halfClearWidthM * 2000);
      expect(widthMm).toBe(600);
      expect(straight.y1-straight.y0).toBe(widthMm);
      expect((straight.y1+straight.y0)/2).toBeCloseTo(exitY);
      expect(study.passage.at(-2)![0]).toBeLessThan(study.clear.x1);
      for (const [,y] of study.passage.slice(-2)) expect(y).toBeCloseTo(exitY);

      const bounds = (name:string) => scene.meshes.filter(m => m.name.endsWith(name)).map(mesh => {
        mesh.computeWorldMatrix(true);
        const { minimumWorld:lo, maximumWorld:hi } = mesh.getBoundingInfo().boundingBox;
        return { x0:SCENE_CENTER_MM.x+1000*lo.x, x1:SCENE_CENTER_MM.x+1000*hi.x,
          y0:SCENE_CENTER_MM.y-1000*hi.z, y1:SCENE_CENTER_MM.y-1000*lo.z };
      });
      const [motor] = bounds('PELLET-AUGER · motor s prevodovkou');
      const [burner] = bounds('PELLET-BURNER · automaticky čistený peletový horák');
      const sides = bounds('STORAGE-CABINET · oceľová bočnica');
      for (const [part, overlap, expected] of [
        [motor, check.motorOverlap, 90], [burner, check.burnerOverlap, 18],
      ] as const) {
        expect(overlap.x0).toBeCloseTo(Math.max(straight.x0, part.x0), 1);
        expect(overlap.x1).toBeCloseTo(Math.min(straight.x1, part.x1), 1);
        expect(overlap.y0).toBeCloseTo(Math.max(straight.y0, part.y0), 1);
        expect(overlap.y1).toBeCloseTo(Math.min(straight.y1, part.y1), 1);
        expect(overlap.y1-overlap.y0).toBe(expected);
      }

      // Independent of the selected corners in the projection. Sample the full
      // route every millimetre against each solid rectangle.
      const margin = (part:RectMm) => {
        let nearest = Infinity;
        for (let i=1;i<study.passage.length;i++) {
          const [a,b]=study.passage[i-1], [c,d]=study.passage[i];
          const count = Math.ceil(Math.hypot(c-a,d-b));
          for (let j=0;j<=count;j++) {
            const x=a+(c-a)*j/count, y=b+(d-b)*j/count;
            nearest = Math.min(nearest, Math.hypot(Math.max(0, part.x0-x, x-part.x1),
              Math.max(0, part.y0-y, y-part.y1)));
          }
        }
        return nearest-widthMm/2;
      };
      expect(check.motorMarginMm).toBeCloseTo(margin(motor), 1);
      expect(check.cabinetMarginMm).toBeCloseTo(Math.min(...sides.map(margin)), 1);
      expect(Math.round(check.motorMarginMm)).toBe(91);
      expect(Math.round(check.cabinetMarginMm)).toBe(89);
    } finally { scene.dispose(); engine.dispose(); }
  });
});
