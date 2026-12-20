import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTechnicalHeatingFitout } from '../lib/babylon-interior';
import { R20_HEATING } from '../lib/technical-design';
import { sceneXM, sceneZM } from '../lib/twin-render-frame';
import { bounds, buildHouse } from './babylon-house-fixture';

describe('Technical room in the rendered house', () => {
  let house: ReturnType<typeof buildHouse>;
  beforeAll(() => { house = buildHouse('B-wall'); });
  afterAll(() => house.dispose());
  const parts = (name:string) => house.scene.meshes.filter(m => m.name.includes(name));
  const extent = (name:string) => bounds(parts(name));

  it('rotates the equipment and walk obstacles together and leaves the door opening clear', () => {
    for (const [part,x0,x1,y0,y1] of [
      ['teleso',26694,27350,8227,8715],
      ['zásobník',26806,27420,8801,9415],
      ['horák',26265,26694,8361,8581],
    ] as const) {
      const guard = parts('WOOD-PELLET-ASSEMBLY · navigačný obrys '+part);
      expect(guard[0].checkCollisions).toBe(true);
      const box = bounds(guard);
      expect([box.x0,box.x1,box.y0,box.y1].map(Math.round)).toEqual([x0,x1,y0,y1]);
    }
    expect(9500 - extent('WOOD-PELLET-ASSEMBLY · navigačný obrys zásobník').y1).toBeCloseTo(85,1);
    const motor = parts('PELLET-AUGER · motor');
    expect(motor[0].checkCollisions).toBe(true);
    expect(bounds(motor).x0).toBeCloseTo(26193,1);
    const dhw = extent('DHW · navigačný obrys');
    expect(dhw.x0).toBeCloseTo(24901,1);
    expect(dhw.x1).toBeCloseTo(25441,1);
    expect((dhw.y0+dhw.y1)/2).toBeCloseTo(8471,1);
    expect(dhw.bottom).toBeGreaterThan(0);
    const tank = extent('BUFFER-TANK-800L · akumulačná nádrž');
    expect((tank.x0+tank.x1)/2).toBeCloseTo(25560,1);
    expect((tank.y0+tank.y1)/2).toBeCloseTo(10135,1);
    const outlets = parts('BUFFER-TANK-800L · hydraulické hrdlo');
    expect(outlets).toHaveLength(4);
    for (const outlet of outlets) {
      expect(outlet.checkCollisions).toBe(true);
      const box = bounds([outlet]);
      expect((box.x0+box.x1)/2).toBeLessThan(25560);
      expect((box.y0+box.y1)/2).toBeLessThan(10135);
    }
  });

  it('connects the spigot directly through all three wall layers, level with the exterior tee', () => {
    expect(parts('BOILER-FLUE · koleno')).toHaveLength(0);
    expect(parts('BOILER-FLUE · bočné koleno')).toHaveLength(0);
    const stub = extent('WOOD-PELLET-BOILER · výrobné zadné hrdlo');
    const pipe = extent('BOILER-FLUE · priamy prestup');
    const trim = extent('BOILER-FLUE · vnútorná rozeta');
    const tee = extent('CHIMNEY · odbočka');
    for (const box of [stub,pipe,trim,tee]) {
      expect((box.y0+box.y1)/2).toBeCloseTo(8471,1);
      expect((box.bottom+box.top)/2).toBeCloseTo(1014,1);
    }
    expect(stub.x1).toBeCloseTo(pipe.x0,1);
    expect(pipe.x0).toBeCloseTo(27489,1);
    expect(pipe.x1).toBeCloseTo(tee.x0,1);
    expect(pipe.top-pipe.bottom).toBeCloseTo(159,1);
    expect(tee.x1).toBeCloseTo(28315,1);
    expect(trim.x0).toBeCloseTo(27492,1);
    expect(trim.x1).toBeCloseTo(27500,1);
    expect(trim.top-trim.bottom).toBeCloseTo(245,1);
    expect(tee.bottom-extent('CHIMNEY · revízny otvor').top).toBeCloseTo(24.5,1);
    const joints = parts('CHIMNEY · spoj plášťa');
    expect(joints).toHaveLength(9);
    for (const joint of joints) {
      const box = bounds([joint]);
      expect(box.top < tee.bottom || box.bottom > tee.top).toBe(true);
    }
    for (const offset of [-96,-78,0,78,96]) {
      const ray = new Ray(new Vector3(sceneXM(27450),1.014,sceneZM(8471+offset)),Vector3.Right(),.65);
      const hits = house.scene.multiPickWithRay(ray,m=>m.name.startsWith('Východná fasáda · úsek ')
        || m.name.startsWith('1.07 · keramický obklad v. 2 100 východ'));
      expect(hits).toHaveLength(Math.abs(offset) === 96 ? 3 : 0);
      expect(house.scene.pickWithRay(ray,m=>m.name.includes('BOILER-FLUE · vnútorná rozeta'))?.hit)
        .toBe(Math.abs(offset) === 96);
    }
  });

  it('retains the two elbows and the upper branch on the archived row', () => {
    const {scene,context,materials} = house;
    const start = scene.meshes.length;
    buildTechnicalHeatingFitout(context,materials,R20_HEATING);
    const archived = scene.meshes.slice(start);
    try {
      for (const mesh of archived) mesh.computeWorldMatrix(true);
      expect(archived.filter(m => m.name.includes('BOILER-FLUE') && m.name.includes('koleno'))).toHaveLength(2);
      const branch = bounds(archived.filter(m => m.name.includes('CHIMNEY · odbočka')));
      expect((branch.bottom+branch.top)/2).toBeCloseTo(1870,1);
    } finally {
      for (const mesh of archived) mesh.dispose();
    }
  });
});
