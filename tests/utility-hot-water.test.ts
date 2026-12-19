import {describe, expect, it} from 'vitest';
import {hotWaterStudy,moves,previousCornerPlan,chosenMove} from '../lib/archive/utility-hot-water';
import {CORE_DOORS,technicalRoomStudy} from '../lib/archive/technical-room-study';

describe('Corner study · C/B/B, utility 1.07',()=>{
  it('distinguishes rough opening, finished reveals and service envelope',()=>{
    const s=hotWaterStudy(100,'kitchen');
    expect(s.plan.entry.door).toMatchObject({startYmm:9250,widthMm:900});
    expect(s.plan.entry).toMatchObject({wallReturnMm:562,clearWidthMm:648,axisY:9748});
    expect(s.check).toMatchObject({motorMarginMm:160,burnerMarginMm:232});
    expect(s).toMatchObject({eastLength:552,kitchenLength:619,side:44.5,nearestAnchor:89.5,doorMargin:12,
      clearanceToStrip:114,headroom:350,currentAcMargin:-54,movedAcMargin:46});
    expect(s.caseMm).toEqual({x0:26935.5,x1:27455.5,y0:10162,y1:10702});
    expect(s.caseMm.x0).toBeGreaterThan(CORE_DOORS.kitchen.startMm+CORE_DOORS.kitchen.widthMm);
    expect(s.dhw.bottomMm-s.dhw.serviceBelowMm).toBe(600);
    expect(s.route.horizontal).toBeCloseTo(7063);
    expect(s.route.total).toBeCloseTo(11463);
  });
  it('trades motor clearance for wall length and keeps the selected wall distinct',()=>{
    expect(moves.map(d=>hotWaterStudy(d,'east').side)).toEqual([61,36,11]);
    expect(moves.map(d=>hotWaterStudy(d,'kitchen').doorMargin)).toEqual([112,62,12]);
    expect(moves.map(d=>hotWaterStudy(d,'kitchen').check.motorMarginMm)).toEqual([60,110,160]);
    for(const move of moves)for(const support of ['east','kitchen'] as const){
      const s=hotWaterStudy(move,support);
      const b=s.plan.heating.boiler.assemblyFootprintMm;
      const east=support==='east';
      const box=s.caseMm;
      expect(box.x1-box.x0).toBe(east?540:520);
      expect(box.y1-box.y0).toBe(east?520:540);
      expect(s.plan.passage[1][1]).toBe(9648+move);
      expect(s.plan.passage[2][1]).toBe(s.plan.passage[1][1]);
      expect(s.movedAcMargin).toBe(46);
      expect(s.clearanceToStrip).toBeGreaterThan(0);
      for(const path of [s.route.flow,s.route.back]){
        const [x,y]=path[4];
        expect(x).toBeGreaterThan(box.x0);expect(x).toBeLessThan(box.x1);
        expect(y).toBeGreaterThan(box.y0);expect(y).toBeLessThan(box.y1);
        for(let i=1;i<path.length;i++){
          const [a,c]=path[i-1],[d,e]=path[i];
          expect(Math.max(a,d)<b.x0||Math.min(c,e)>b.y1).toBe(true);
        }
      }
    }
  });
  it('does not move the production or historical door, heater or condensers',()=>{
    hotWaterStudy(100,'east');
    const active=technicalRoomStudy('wider');
    const previous=previousCornerPlan();
    expect(previous.entry.door.startYmm).toBe(9150);
    expect(previous.equipment?.condensers.centerYmm).toBe(10540);
    expect(previous.equipment?.ventilation.footprintMm.x0).toBe(24940);
    const chosen=hotWaterStudy(chosenMove,'kitchen');
    const r9=technicalRoomStudy('r9');
    expect(chosen.plan.entry).toEqual(r9.entry);
    expect(chosen.plan.heating.boiler).toEqual(r9.heating.boiler);
    expect(chosen.plan.heating.boiler.hopper.side).toBe('EAST');
    expect(chosen.caseMm).toEqual(chosen.plan.equipment!.dhw.footprintMm);
    expect(chosen.plan.heating.accumulator.centerMm.y).toBe(8330);
    expect(chosen.plan.equipment?.ventilation.footprintMm).toEqual({x0:25081,x1:26068,y0:10133,y1:10702});
    expect(chosen.plan.equipment?.dhw.mountWall).toBe('kitchen');
    expect(chosen.plan.equipment!.condensers).toEqual(r9.equipment!.condensers);
    expect(active.entry.door.startYmm).toBe(9300);
    expect(active.equipment?.dhw.footprintMm).toEqual({x0:24681,x1:25221,y0:8765,y1:9285});
    expect(active.equipment?.dhw.mountWall).toBe('wc');
    expect(active.equipment?.condensers.centerYmm).toBe(10690);
    expect(technicalRoomStudy('today').entry.door.startYmm).toBe(9000);
  });
});
