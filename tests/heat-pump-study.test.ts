import { describe, expect, it } from 'vitest';
import {
  FORMER_BASIN_OFFSET, FORMER_CORE_MESHES, hideHeatPumpStudyMesh, STUDY_BASE_ROOMS, STUDY_BASIN, STUDY_BATH_ENTRY_CLEARANCE_MM, STUDY_BATH_PASSAGE_MM, STUDY_EQUIPMENT, STUDY_FACADE_INFILL,
  STUDY_LAUNDRY, STUDY_MESH_OFFSETS_Y_MM, STUDY_OFFICE_NOOK, STUDY_OFFICE_PARTITIONS,
  STUDY_ROOMS, STUDY_SHOWER, STUDY_SHOWER_SHIFT_MM, STUDY_TECH_PARTITION, STUDY_TOWEL_RAIL,
} from '../lib/archive/heat-pump-study';
import { PLAN_ITEMS, PLAN_ROOMS, planItemsFor, unionBounds } from '../lib/plan-documentation';
import { ACTIVE_DESIGN } from '../lib/twin-design-selection';
import { INTERIOR_DOORS, type RectMm } from '../lib/twin-interior';

const overlap = (a: RectMm, b: RectMm) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const contains = (a: RectMm, b: RectMm) => a.x0 <= b.x0 && a.x1 >= b.x1 && a.y0 <= b.y0 && a.y1 >= b.y1;

describe('archived heat-pump study', () => {
  it('keeps the previous walls and vanity in the base comparison after both partition changes', () => {
    const meshes=PLAN_ITEMS.flatMap(item=>item.meshes);
    const previous=(label:string)=>FORMER_CORE_MESHES.get(meshes.find(m=>m.name.endsWith(label))!.id)!.rect;
    expect(STUDY_BASE_ROOMS.find(room=>room.number==='1.07')?.area).toBeCloseTo(7.989019,6);
    expect(previous('súvislá tmavá doska pod umývadlom')).toMatchObject({x0:22783,x1:23996});
    expect(previous('1.07 Technická miestnosť · podlaha 1')).toMatchObject({x0:24821,x1:27510});
    expect([...FORMER_BASIN_OFFSET.values()]).toEqual([-70]);
    const placements = [...FORMER_CORE_MESHES.values()].map(m => m.transform ?? m.path);
    expect(placements.every(value => value && !/NaN|Infinity/.test(value))).toBe(true);
  });

  it('keeps the comparison door, its tiling and the original rack on the previous jambs', () => {
    const items = planItemsFor(ACTIVE_DESIGN.livingLayout, ACTIVE_DESIGN.heatingLayout);
    const placed = (part: string) => items.find(i => i.id.includes(part))!.meshes
      .map(m => FORMER_CORE_MESHES.get(m.id)?.rect ?? m.rect);
    const door = unionBounds(placed('EAST-03'));
    const shelf = unionBounds(placed('TECHNICAL-SHELVING-B'));
    expect([door.y0, door.y1]).toEqual([9000, 9900]);
    expect([shelf.y0 - door.y1, shelf.y1 - shelf.y0]).toEqual([42, 750]);
    const tiles = placed('1.07-Obklad stien').filter(r => r.x0 === 27500);
    expect(tiles.map(r => [r.y0, r.y1])).toEqual([[7741, 9000], [9900, 10712]]);
  });

  it('runs the office extension to the facade and keeps the route to the shower open', () => {
    const [office, bathroom, technical] = ['1.04', '1.05', '1.07'].map(number => STUDY_ROOMS.find(room => room.number === number)!);
    expect(STUDY_OFFICE_NOOK.x1).toBe(STUDY_SHOWER.x1);
    expect(bathroom.rectsMm.some(floor => contains(floor, STUDY_SHOWER))).toBe(true);
    expect(STUDY_BATH_PASSAGE_MM).toBe(1031);
    for (const { rectMm } of STUDY_EQUIPMENT) expect(contains(technical.bounds, rectMm)).toBe(true);
    for (const room of [office, bathroom, technical]) {
      const others = STUDY_ROOMS.filter(other => other.id !== room.id).flatMap(other => other.rectsMm);
      const newWalls = [...STUDY_OFFICE_PARTITIONS, STUDY_TECH_PARTITION, STUDY_FACADE_INFILL];
      expect(room.rectsMm.some(floor => [...others, ...newWalls].some(piece => overlap(floor, piece)))).toBe(false);
    }
    expect([office.area, bathroom.area, technical.area].map(area => area.toFixed(2))).toEqual(['15.27', '7.13', '4.84']);
  });

  it('fits the stacked laundry within the bathroom and clear of the entrance and shower route', () => {
    const [bathWest, bathEast] = STUDY_ROOMS.find(room => room.number === '1.05')!.rectsMm;
    const bathDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-102-105')!;
    const showerApproach = { ...bathEast, x1: STUDY_SHOWER.x0 };
    const fixtures = [STUDY_BASIN, STUDY_LAUNDRY, STUDY_TOWEL_RAIL];
    expect(fixtures.every(fixture => contains(bathWest, fixture) && !overlap(showerApproach, fixture))).toBe(true);
    expect(STUDY_BASIN.y0).toBeGreaterThan(bathDoor.startMm + bathDoor.widthMm);
    expect(STUDY_LAUNDRY.x0).toBeGreaterThan(bathDoor.wallSpanMm[1] + bathDoor.leafWidthMm);
    expect(STUDY_TOWEL_RAIL.y1).toBeLessThan(bathDoor.startMm);
    expect(STUDY_BASIN.y0 - STUDY_LAUNDRY.y1).toBeGreaterThanOrEqual(STUDY_BATH_PASSAGE_MM);
    const clearanceAtTurn = Math.hypot(showerApproach.x0 - STUDY_BASIN.x1, STUDY_BASIN.y0 - showerApproach.y0);
    expect(clearanceAtTurn).toBeGreaterThanOrEqual(STUDY_BATH_PASSAGE_MM);
    expect(STUDY_BATH_ENTRY_CLEARANCE_MM).toBe(1219);
  });

  it('moves the shower and its window together and retains the kitchen door', () => {
    const items = planItemsFor(ACTIVE_DESIGN.livingLayout, ACTIVE_DESIGN.heatingLayout);
    const visibility = (id: string) => {
      const item = items.find(item => item.id.includes(id))!;
      return item.meshes.some(mesh => !hideHeatPumpStudyMesh(item, mesh));
    };
    expect(visibility('EAST-03')).toBe(false);
    expect(visibility('EAST-02')).toBe(true);
    for (const id of ['EAST-02', 'WALK-IN-1250']) {
      const item = items.find(item => item.id.includes(id))!;
      expect(STUDY_MESH_OFFSETS_Y_MM.get(item.id)).toBe(STUDY_SHOWER_SHIFT_MM);
    }
    const showerWindow = items.find(item => item.id.includes('EAST-02'))!;
    expect(showerWindow.rect.y0 + STUDY_SHOWER_SHIFT_MM).toBeGreaterThan(STUDY_SHOWER.y0);
    expect(showerWindow.rect.y1 + STUDY_SHOWER_SHIFT_MM).toBeLessThan(STUDY_SHOWER.y1);
    expect(visibility('Dvere obytný priestor → technická miestnosť')).toBe(true);
    expect(visibility('WOOD-PELLET-BOILER')).toBe(false);
    expect(PLAN_ROOMS.find(room => room.number === '1.07')?.area.toFixed(2)).toBe('7.10');
  });
});
