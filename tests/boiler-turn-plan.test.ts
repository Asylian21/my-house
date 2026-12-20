import { describe, expect, it } from 'vitest';
import { base, proposed, room, hideCurrentPlant } from '../lib/archive/boiler-turn-plan';
import { HEATING_MODELS, SERVICE_CORE_REVISION } from '../lib/technical-design';
import { INTERIOR_DOORS } from '../lib/twin-interior';
import { contains, intersects, swingHits } from './floor-plan-geometry';

const { body, hopper, burner, tank, dhwBox, stack, gaps } = proposed;
const active = HEATING_MODELS['B-wall'];

describe('Approved plan · west-facing boiler in 1.07', () => {
  it('keeps the approved room, equipment and stack placements independent of the study', () => {
    expect(room.bounds).toEqual({ x0:24891, x1:27510, y0:8001, y1:10712 });
    expect(base.boiler.front).toBe('NORTH');
    expect(base.accumulator.centerMm).toEqual({x:25430, y:8540});
    expect(base.equipment?.dhw.centerYmm).toBe(9500);
    expect(base.flue.stack.centerMm).toEqual({x:28315, y:8101});
    expect(stack).toEqual({x:28315, y:8471});
    expect(proposed.chimneyShift).toBe(370);
    expect(hideCurrentPlant({id:base.id + '-BOILER-FLUE'})).toBe(true);
    expect(hideCurrentPlant({id:base.id + '-CHIMNEY'})).toBe(true);
    expect(hideCurrentPlant({id:'TECHNICAL-SERVICE-OUTDOOR-AC-1'})).toBe(false);
  });

  it('turns the actual footprints, exchanges the feed side and aligns the spigot with the exterior branch', () => {
    expect(body).toEqual({x0:26694, x1:27350, y0:8227, y1:8715});
    expect(hopper).toEqual({x0:26806,x1:27420,y0:8801,y1:9415});
    expect(hopper.y0-body.y1).toBe(86);
    expect(SERVICE_CORE_REVISION.exteriorDoor.startYmm-hopper.y1).toBe(85);
    expect(burner.x1).toBe(body.x0);
    expect(burner.x0-dhwBox.x1).toBe(824);
    expect(gaps).toEqual({hopperToOpening:85, burnerToHeater:824, bodyToShower:216, bodyToFacade:150});
    expect(active.flue.centerMm).toEqual({x:body.x1+base.flue.stockRearProjectionMm,y:stack.y});
    expect(active.equipment.dhw.centerYmm).toBe(stack.y);
    expect(active.flue.stack.branchElevationMm).toBe(active.boiler.baseElevationMm+active.flue.outletElevationMm);
  });

  it('keeps the approved wall heater, tank and appliance clear of the kitchen swing', () => {
    const door = INTERIOR_DOORS.find(d=>d.toRoomId===room.id)!;
    expect(tank).toEqual({x:25560,y:10135});
    expect(active.accumulator.connectionAzimuthDegrees).toBe(240);
    expect(contains(room.bounds,dhwBox)).toBe(true);
    for (const rect of [active.accumulator.placementZoneMm,active.boiler.assemblyFootprintMm]) {
      expect(contains(room.bounds,rect)).toBe(true);
      expect(swingHits(door,rect)).toBe(false);
      expect(intersects(dhwBox,rect)).toBe(false);
    }
  });
});
