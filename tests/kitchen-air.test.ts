import { describe, expect, it } from 'vitest';
import { cooling, exhaust, sanitary } from '../lib/kitchen-air.json';
import { airViewFor, planFocusFor, siteViewFor } from '../lib/site-views';
import { PLAN_ITEM_BY_ID, planItemsFor, searchPlanItems } from '../lib/plan-documentation';
import { codedItems } from '../lib/plan-export';
import { HEATING_MODELS, SERVICE_CORE_REVISION } from '../lib/technical-design';
import { HOUSE } from '../lib/twin-active-house';
import { ceilingElevationMm, INTERIOR_DOORS, INTERIOR_ROOMS, KITCHEN_BEARING_WALL, KITCHEN_DESIGN, KITCHEN_RUN } from '../lib/twin-interior';

const door=INTERIOR_DOORS.find(d=>d.id==='DOOR-103-107')!;
const living=INTERIOR_ROOMS.find(room=>room.number==='1.03')!;
const {dhw,ventilation}=HEATING_MODELS['B-wall'].equipment!;
const [hood,first,turn,grille]=exhaust.axisMm;
const {wc,bath,common}=sanitary;
const idsAir=['kitchen-exhaust','bath-exhaust','wc-exhaust','kitchen-air'] as const;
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

  it('crosses directly from the hood towards the bathroom wall and turns east above the heater',()=>{
    const {hobRectMm,upperExtension}=KITCHEN_DESIGN;
    expect(hood).toEqual([KITCHEN_RUN.hobCenterXmm,(hobRectMm.y0+hobRectMm.y1)/2,KITCHEN_DESIGN.hood.bottomMm+KITCHEN_DESIGN.hood.bodyHeightMm]);
    expect(first.slice(0,2)).toEqual(hood.slice(0,2));
    expect(first[2]-hood[2]).toBeGreaterThan(exhaust.bendRadiusMm);
    expect(first[2]+r).toBeLessThan(upperExtension.topMm);
    expect(first[0]+r).toBeLessThan(upperExtension.rectMm.x1);
    expect(first[1]-exhaust.bendRadiusMm).toBeGreaterThan(KITCHEN_BEARING_WALL.y1);
    expect(turn[1]+exhaust.bendRadiusMm).toBeLessThan(KITCHEN_BEARING_WALL.y0);
    expect(turn.slice(0,2)).toEqual([hood[0],8120]);
    expect(turn[0]+exhaust.bendRadiusMm).toBeLessThan(door.startMm);
    expect(turn[2]+r).toBeLessThan(INTERIOR_ROOMS.find(room=>room.number==='1.07')!.clearHeightMm);
    expect(grille[2]-r).toBeGreaterThan(door.heightMm);
    expect(first[2]-grille[2]).toBe(64);
    for(const [a,b] of [[first,turn],[turn,grille]]){
      const length=Math.hypot(a[0]-b[0],a[1]-b[1]);
      expect(length).toBeGreaterThan(2*exhaust.bendRadiusMm);
      expect((a[2]-b[2])/length).toBeGreaterThanOrEqual(.01);
    }
    expect(ventilation).toBeNull();
    expect(exhaust.bendRadiusMm).toBe(135);
    const {accumulator}=HEATING_MODELS['B-wall'];
    expect(turn[0]-r-dhw.wallXmm).toBe(20);
    expect(turn[2]-r-dhw.topMm).toBe(92);
    expect(accumulator.centerMm.x-accumulator.outerDiameterMm/2-(turn[0]+r)).toBe(10);
  });

  it('joins the WC to the bathroom before a single fan and slopes down towards the dedicated V2 outlet',()=>{
    const [joint]=common.axisMm;
    expect(wc.axisMm.at(-1)).toEqual(joint);
    expect(bath.axisMm.at(-1)).toEqual(joint);
    expect(joint).toEqual([25020,7650,2459]);
    expect(common.fanCenterXmm-common.fanLengthMm/2).toBeGreaterThan(joint[0]);
    expect([wc.diameterMm,bath.diameterMm,common.diameterMm]).toEqual([100,125,160]);
    for(const branch of [wc,bath,common]){
      for(const [i,[x,y,z]] of branch.axisMm.entries()){
        if(!i)continue;
        const [u,v,w]=branch.axisMm[i-1];
        const run=Math.hypot(u-x,v-y);
        if(run>0)expect((w-z)/run).toBeGreaterThanOrEqual(.01);
        else expect(z-w).toBeGreaterThan('bendRadiusMm' in branch ? branch.bendRadiusMm : 0);
      }
    }
    expect(PLAN_ITEM_BY_ID.get('wc-exhaust')!.z0).toBe(wc.axisMm[0][2]);
    expect(PLAN_ITEM_BY_ID.get('bath-exhaust')!.z0).toBe(bath.axisMm[0][2]);
    for(const id of ['bath-exhaust','wc-exhaust'])expect(PLAN_ITEM_BY_ID.get(id)!.z1).toBeLessThan(2600);
  });

  it('separates the two facade grilles from one another and from the chimney in plan',()=>{
    const [x,y]=grille, [u,v]=common.axisMm.at(-1)!;
    const stack=HEATING_MODELS['B-wall'].flue.stack;
    expect(x).toBe(HOUSE.facades.east.faceXmm);
    expect(u).toBe(x);
    expect(y).toBe(turn[1]);
    expect(y-v).toBe(470);
    expect(y-v-(exhaust.terminalWidthMm+common.terminalWidthMm)/2).toBe(230);
    expect(stack.centerMm.y-y-(stack.diameterMm+exhaust.terminalWidthMm)/2).toBe(116);
    expect(y+exhaust.terminalWidthMm/2).toBeLessThan(SERVICE_CORE_REVISION.exteriorDoor.startYmm);
  });

  it('keeps the archive return grille out of the active plan, search and exports',()=>{
    for(const model of ['A','B','B-wall'] as const){
      const active=model==='B-wall';
      for(const ids of [planItemsFor('B',model).map(i=>i.id),codedItems(4,'B',model).map(c=>c.item.id)]){
        expect(ids.includes('kitchen-hood-return')).toBe(!active);
        expect(ids).toContain('kitchen-return');
        for(const id of idsAir)expect(ids.includes(id)).toBe(active);
      }
    }
    expect(searchPlanItems('digestor','ROOM-1-07','all','B','B-wall')[0].id).toBe('kitchen-exhaust');
    expect(searchPlanItems('Daikin','ROOM-1-03','all','B','B-wall')[0].id).toBe('kitchen-air');
    expect(PLAN_ITEM_BY_ID.get('kitchen-exhaust')!.rect.x1).toBe(grille[0]+exhaust.terminalDepthMm);
    expect(PLAN_ITEM_BY_ID.get('kitchen-exhaust')!.z0).toBe(hood[2]);
    expect(PLAN_ITEM_BY_ID.get('bath-exhaust')!.rect.x1).toBe(grille[0]+common.terminalDepthMm);
    expect(PLAN_ITEM_BY_ID.get('kitchen-air')!.z0).toBe(cooling.bottomMm);
  });

  it.each(idsAir)('opens %s inside its room in 3D and returns to that room in the plan',id=>{
    const view=airViewFor(id)!;
    const room=INTERIOR_ROOMS.find(room=>room.number===view.room)!;
    expect(siteViewFor(id)).toBe(id);
    expect(planFocusFor(id)).toBe('&room='+room.number);
    for(const [x,y,z] of [view.eye,view.target]){
      expect(room.rectsMm.some(r=>x>r.x0 && x<r.x1 && y>r.y0 && y<r.y1)).toBe(true);
      expect(z).toBeLessThan(ceilingElevationMm(room,x));
    }
  });
});
