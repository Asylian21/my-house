import { describe, expect, it } from 'vitest';
import { cooling, exhaust } from '../lib/kitchen-air.json';
import { PLAN_ITEM_BY_ID, planItemsFor, searchPlanItems } from '../lib/plan-documentation';
import { codedItems } from '../lib/plan-export';
import { HEATING_MODELS, SERVICE_CORE_REVISION } from '../lib/technical-design';
import { HOUSE } from '../lib/twin-active-house';
import { ceilingElevationMm, INTERIOR_DOORS, INTERIOR_ROOMS, KITCHEN_BEARING_WALL, KITCHEN_DESIGN, KITCHEN_RUN } from '../lib/twin-interior';

const door=INTERIOR_DOORS.find(d=>d.id==='DOOR-103-107')!;
const living=INTERIOR_ROOMS.find(room=>room.number==='1.03')!;
const {condensers,ventilation}=HEATING_MODELS['B-wall'].equipment!;
const [hood,first,second,turn,grille]=exhaust.axisMm;
const r=exhaust.diameterMm/2;

describe('Kitchen and utility room air systems',()=>{
  it('keeps the air conditioner centred over the opening with room for intake and remote receiver',()=>{
    const minX=cooling.centerXmm-cooling.widthMm/2, maxX=minX+cooling.widthMm;
    expect(cooling.centerXmm).toBe(door.startMm+door.widthMm/2);
    expect(cooling.wallYmm).toBe(door.wallSpanMm[1]);
    expect(minX-KITCHEN_DESIGN.upperExtension.rectMm.x1).toBe(81);
    expect(KITCHEN_RUN.eastReturnRectMm.x1-maxX).toBeGreaterThanOrEqual(50);
    expect(cooling.bottomMm-door.heightMm).toBeGreaterThanOrEqual(500);
    for(const x of [minX,maxX])expect(ceilingElevationMm(living,x)-cooling.bottomMm-cooling.heightMm).toBeGreaterThanOrEqual(30);
  });

  it('fits three elbows, remains separate from the heating system and falls towards the facade on every run',()=>{
    const {hobRectMm,upperExtension}=KITCHEN_DESIGN;
    expect(hood).toEqual([KITCHEN_RUN.hobCenterXmm,(hobRectMm.y0+hobRectMm.y1)/2,KITCHEN_DESIGN.hood.bottomMm+KITCHEN_DESIGN.hood.bodyHeightMm]);
    expect(first.slice(0,2)).toEqual(hood.slice(0,2));
    expect(first[2]-hood[2]).toBeGreaterThan(exhaust.bendRadiusMm);
    expect(first[2]+r).toBeLessThan(upperExtension.topMm);
    expect(second[0]+r).toBeLessThan(upperExtension.rectMm.x1);
    expect(second[1]-exhaust.bendRadiusMm).toBeGreaterThan(KITCHEN_BEARING_WALL.y1);
    expect(turn[1]+exhaust.bendRadiusMm).toBeLessThan(KITCHEN_BEARING_WALL.y0);
    expect(turn[0]).toBe(second[0]);
    expect(turn[0]+exhaust.bendRadiusMm).toBeLessThan(door.startMm);
    expect(turn[2]+r).toBeLessThan(INTERIOR_ROOMS.find(room=>room.number==='1.07')!.clearHeightMm);
    expect(grille[2]-r).toBeGreaterThan(door.heightMm);
    expect(first[2]-grille[2]).toBe(43);
    for(const [a,b] of [[first,second],[second,turn],[turn,grille]]){
      const length=Math.hypot(a[0]-b[0],a[1]-b[1]);
      expect(length).toBeGreaterThan(2*exhaust.bendRadiusMm);
      expect((a[2]-b[2])/length).toBeGreaterThanOrEqual(.01);
    }
    expect(ventilation).toBeNull();
    expect(exhaust.bendRadiusMm).toBe(135);
    expect(turn[1]-r).toBeGreaterThan(HEATING_MODELS['B-wall'].equipment.dhw.footprintMm.y1);
  });

  it('terminates on the east wall above both outdoor units and beside the side door',()=>{
    const [x,y,z]=grille, side=SERVICE_CORE_REVISION.exteriorDoor;
    expect(x).toBe(HOUSE.facades.east.faceXmm);
    expect(y).toBe(turn[1]);
    expect(y-exhaust.terminalWidthMm/2-side.startYmm-side.widthMm).toBe(26);
    expect(y+exhaust.terminalWidthMm/2).toBeLessThan(KITCHEN_BEARING_WALL.y0);
    expect(y).toBeGreaterThan(condensers.footprintMm.y0);
    expect(y).toBeLessThan(condensers.footprintMm.y1);
    expect(z-exhaust.terminalHeightMm/2-Math.max(...condensers.centerHeightsMm)-condensers.heightMm/2).toBe(561);
  });

  it('keeps the archive return grille out of the active plan, search and exports',()=>{
    for(const model of ['A','B','B-wall'] as const){
      const active=model==='B-wall';
      for(const ids of [planItemsFor('B',model).map(i=>i.id),codedItems(4,'B',model).map(c=>c.item.id)]){
        expect(ids.includes('kitchen-hood-return')).toBe(!active);
        expect(ids).toContain('kitchen-return');
        for(const id of ['kitchen-exhaust','kitchen-air'])expect(ids.includes(id)).toBe(active);
      }
    }
    expect(searchPlanItems('digestor','ROOM-1-07','all','B','B-wall')[0].id).toBe('kitchen-exhaust');
    expect(searchPlanItems('Daikin','ROOM-1-03','all','B','B-wall')[0].id).toBe('kitchen-air');
    expect(PLAN_ITEM_BY_ID.get('kitchen-exhaust')!.rect.x1).toBe(grille[0]+exhaust.terminalDepthMm);
    expect(PLAN_ITEM_BY_ID.get('kitchen-air')!.z0).toBe(cooling.bottomMm);
  });
});
