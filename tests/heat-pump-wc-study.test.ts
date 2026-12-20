import { describe, expect, it } from 'vitest';
import {
  hideHeatPumpWcStudyMesh, WC_STUDY_BASIN, WC_STUDY_DHW, WC_STUDY_DHW_ACCESS, WC_STUDY_EQUIPMENT,
  WC_STUDY_LAUNDRY, WC_STUDY_LAUNDRY_RECESS, WC_STUDY_MESH_OFFSETS_X_MM, WC_STUDY_PARTITIONS,
  WC_STUDY_ROOMS, WC_STUDY_TOWEL_RAIL,
} from '../lib/archive/heat-pump-wc-study';
import {
  STUDY_BATH_PASSAGE_MM, STUDY_FACADE_INFILL, STUDY_OFFICE_PARTITIONS, STUDY_ROOMS, STUDY_SHOWER,
} from '../lib/archive/heat-pump-study';
import { rect } from '../lib/floor-plan-concept';
import { planItemsFor, type PlanMesh } from '../lib/plan-documentation';
import { ACTIVE_DESIGN } from '../lib/twin-design-selection';
import { INTERIOR_DOORS, KITCHEN_DESIGN, KITCHEN_ISLAND, WC_FITOUT, type RectMm } from '../lib/twin-interior';

const overlap = (a: RectMm, b: RectMm) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const contains = (a: RectMm, b: RectMm) => a.x0 <= b.x0 && a.x1 >= b.x1 && a.y0 <= b.y0 && a.y1 >= b.y1;
const shiftX = (r: RectMm, offset: number) => rect(r.x0 + offset, r.y0, r.x1 + offset, r.y1);
const [bathroom, wc, technical] = ['1.05', '1.06', '1.07'].map(number => WC_STUDY_ROOMS.find(room => room.number === number)!);

describe('heat-pump study with recessed laundry and standalone cylinder', () => {
  it('borrows floor from both service rooms while keeping the bathroom approach clear', () => {
    const recess = WC_STUDY_LAUNDRY_RECESS;
    const [bathWest, bathEast] = bathroom.rectsMm;
    const walls = [...STUDY_OFFICE_PARTITIONS, ...WC_STUDY_PARTITIONS, STUDY_FACADE_INFILL];
    expect(WC_STUDY_ROOMS.find(room => room.number === '1.04')).toBe(STUDY_ROOMS.find(room => room.number === '1.04'));
    expect([bathroom.area, wc.area, technical.area].map(area => area.toFixed(2))).toEqual(['7.69', '2.91', '4.69']);
    expect([recess.x1 - recess.x0, recess.y1 - recess.y0]).toEqual([740, 750]);
    expect(bathroom.rectsMm).toContain(recess);
    expect(contains(recess, WC_STUDY_LAUNDRY)).toBe(true);
    expect(WC_STUDY_LAUNDRY.y0 - recess.y0).toBe(50);
    expect(contains(bathEast, STUDY_SHOWER)).toBe(true);
    const showerApproach = { ...bathEast, x1: STUDY_SHOWER.x0 };
    expect(showerApproach.y1 - showerApproach.y0).toBe(STUDY_BATH_PASSAGE_MM);
    expect([WC_STUDY_LAUNDRY, WC_STUDY_BASIN, WC_STUDY_TOWEL_RAIL].some(piece => overlap(piece, showerApproach))).toBe(false);
    expect(contains(bathWest, WC_STUDY_BASIN)).toBe(true);
    expect(contains(bathWest, WC_STUDY_TOWEL_RAIL)).toBe(true);
    const bathDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-102-105')!;
    expect(WC_STUDY_BASIN.x0).toBeGreaterThan(bathDoor.wallSpanMm[1] + bathDoor.leafWidthMm);
    expect(WC_STUDY_TOWEL_RAIL.y0).toBeGreaterThan(bathDoor.startMm + bathDoor.widthMm);
    for (const room of [bathroom, wc, technical]) {
      const otherFloors = WC_STUDY_ROOMS.filter(other => other.id !== room.id).flatMap(other => other.rectsMm);
      expect(room.rectsMm.some(floor => [...walls, ...otherFloors].some(piece => overlap(floor, piece)))).toBe(false);
    }
  });

  it('centres the shifted toilet in the narrower bay and retains the WC door and basin', () => {
    const [lowerWc, upperWc] = wc.rectsMm;
    const toiletId = `${WC_FITOUT.id}-WALL-HUNG-WC`;
    const offset = WC_STUDY_MESH_OFFSETS_X_MM.get(toiletId)!;
    const toilet = shiftX(WC_FITOUT.toilet.footprintMm, offset);
    const cistern = shiftX(WC_FITOUT.toilet.concealedCisternRectMm, offset);
    expect(offset).toBe(-340);
    expect(contains(lowerWc, toilet)).toBe(true);
    expect(contains(lowerWc, cistern)).toBe(true);
    expect(toilet.x0 - lowerWc.x0).toBe(lowerWc.x1 - toilet.x1);
    expect(contains(upperWc, shiftX(WC_FITOUT.basin.footprintMm, WC_STUDY_MESH_OFFSETS_X_MM.get(`${WC_FITOUT.id}-COMPACT-BASIN`)!))).toBe(true);
    const wcDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-102-106')!;
    expect(wcDoor.startMm).toBeGreaterThan(upperWc.y0);
    const items = planItemsFor(ACTIVE_DESIGN.livingLayout, ACTIVE_DESIGN.heatingLayout);
    const visible = (id: string) => {
      const item = items.find(item => item.id === id)!;
      return item.meshes.some((mesh: PlanMesh) => !hideHeatPumpWcStudyMesh(item, mesh));
    };
    expect(visible(toiletId)).toBe(true);
    expect(visible(`${WC_FITOUT.id}-COMPACT-BASIN`)).toBe(true);
    expect(visible('Vnútorná stena IW-BATH-105-NORTH')).toBe(false);
    expect(visible('Vnútorná stena IW-WC-EAST')).toBe(false);
  });

  it('fits the cylinder and separate equipment with a clear service and kitchen approach', () => {
    const { approachMm, clearWidthVerified, doorId, doorLeafWidthMm, doorRoughWidthMm, kitchenSidePassageMm, technicalSideAisleMm } = WC_STUDY_DHW_ACCESS;
    const { centerMm, diameterMm, reserveMm, serviceMm } = WC_STUDY_DHW;
    const allEquipment = [reserveMm, ...WC_STUDY_EQUIPMENT.map(equipment => equipment.rectMm)];
    const eastmostLeftFace = Math.max(...technical.rectsMm.map(floor => floor.x0));
    for (const [index, equipment] of allEquipment.entries()) {
      expect(contains(technical.bounds, equipment)).toBe(true);
      expect(WC_STUDY_PARTITIONS.some(wall => overlap(wall, equipment))).toBe(false);
      expect(allEquipment.slice(index + 1).some(other => overlap(other, equipment))).toBe(false);
      expect(overlap(approachMm, equipment)).toBe(false);
      expect(overlap(serviceMm, equipment)).toBe(false);
    }
    expect(approachMm.x0).toBeGreaterThan(eastmostLeftFace);
    expect(approachMm.x1 - approachMm.x0).toBe(900);
    expect(technicalSideAisleMm).toBe(1247);
    expect(kitchenSidePassageMm).toBe(900);
    expect(serviceMm.x1 - serviceMm.x0).toBe(900);
    expect(contains(technical.bounds, serviceMm)).toBe(true);
    expect([diameterMm, doorRoughWidthMm, doorLeafWidthMm, clearWidthVerified]).toEqual([650, 800, 700, false]);

    const techDoor = INTERIOR_DOORS.find(door => door.id === doorId)!;
    const hingeX = techDoor.startMm + techDoor.widthMm - 60;
    expect(techDoor.swing).toBe(1);
    expect(hingeX - techDoor.leafWidthMm).toBeGreaterThan(KITCHEN_DESIGN.backWorktopRectMm.x1);
    expect(hingeX).toBeLessThan(KITCHEN_ISLAND.eastReturnWorktopRectMm.x0);
    const openLeafEndY = techDoor.wallSpanMm[1] + (techDoor.hingeOffsetMm ?? 0) + techDoor.leafWidthMm;
    expect(openLeafEndY).toBeLessThan(KITCHEN_ISLAND.worktopRectMm.y0);

    // A bare 650 mm footprint can turn out of the 900 mm technical lane.
    // The fitted door and connection envelope remain a procurement check.
    const radius = diameterMm / 2;
    const lateralMove = rect(centerMm.x - radius, centerMm.y - radius, (approachMm.x0 + approachMm.x1) / 2 + radius, centerMm.y + radius);
    expect(technical.rectsMm.some(floor => contains(floor, lateralMove))).toBe(true);
    expect(allEquipment.slice(1).some(equipment => overlap(equipment, lateralMove))).toBe(false);
  });
});
