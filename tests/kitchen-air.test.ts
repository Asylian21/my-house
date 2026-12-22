import { describe, expect, it } from 'vitest';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { cooling, exhaust, sanitary } from '../lib/kitchen-air.json';
import { airViewFor, airViewFov, planFocusFor, siteViewFor } from '../lib/site-views';
import { PLAN_ITEM_BY_ID, planItemsFor, planRoomNotes, searchPlanItems } from '../lib/plan-documentation';
import { codedItems } from '../lib/plan-export';
import { HEATING_MODELS, SERVICE_CORE_REVISION } from '../lib/technical-design';
import { HOUSE } from '../lib/twin-active-house';
import { ceilingElevationMm, INTERIOR_DOORS, INTERIOR_ROOMS, KITCHEN_BEARING_WALL, KITCHEN_DESIGN, KITCHEN_RUN } from '../lib/twin-interior';

const door=INTERIOR_DOORS.find(d=>d.id==='DOOR-103-107')!;
const living=INTERIOR_ROOMS.find(room=>room.number==='1.03')!;
const [hood,first,attic,turn]=exhaust.axisMm;
const grille=exhaust.axisMm.at(-1)!;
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

  it('hides the diagonal V1 penetration in the kitchen cabinet and above the 1.07 ceiling',()=>{
    const {hobRectMm,upperExtension}=KITCHEN_DESIGN;
    expect(hood).toEqual([KITCHEN_RUN.hobCenterXmm,(hobRectMm.y0+hobRectMm.y1)/2,KITCHEN_DESIGN.hood.bottomMm+KITCHEN_DESIGN.hood.bodyHeightMm]);
    expect(first.slice(0,2)).toEqual(hood.slice(0,2));
    expect(first[2]-hood[2]).toBeGreaterThan(exhaust.bendRadiusMm);
    expect(KITCHEN_DESIGN.hood.ventilation).toBe('extraction-via-attic');
    expect(first[0]+r).toBeLessThan(upperExtension.rectMm.x1);
    expect(first[1]-exhaust.bendRadiusMm).toBeGreaterThan(KITCHEN_BEARING_WALL.y1);
    expect(first[0]).toBe(attic[0]);
    expect(first[1]-attic[1]).toBe(attic[2]-first[2]);
    const heightAt=(y:number)=>first[2]+first[1]-y;
    const kitchen=heightAt(KITCHEN_BEARING_WALL.y1),utility=heightAt(KITCHEN_BEARING_WALL.y0);
    expect([kitchen,utility]).toEqual([2500,2800]);
    // At 45 degrees the wall face sees an ellipse, not a circle.
    expect(kitchen+r*Math.SQRT2).toBeLessThan(upperExtension.topMm);
    expect(utility-r*Math.SQRT2).toBeGreaterThan(INTERIOR_ROOMS.find(room=>room.number==='1.07')!.clearHeightMm);
    expect(turn.slice(0,2)).toEqual([hood[0],7620]);
    expect(turn[0]+exhaust.bendRadiusMm).toBeLessThan(door.startMm);
    expect(HEATING_MODELS['B-wall'].equipment.ventilation).toBeNull();
    expect(planRoomNotes('ROOM-1-07','B','B-wall')?.join(' ')).toContain('bez viditeľných rozvodov');
  });

  it('uses parallel attic drops clear of the rooms on both routes',()=>{
    for(const branch of [exhaust,common]){
      const points=branch===exhaust?branch.axisMm.slice(2):branch.axisMm;
      const [rise,drop,outlet]=points.slice(-3);
      expect([rise[0],drop[0],rise[2],drop[2]]).toEqual([26400,26900,3365,2865]);
      expect(rise[1]).toBe(drop[1]);
      expect(drop[1]).toBe(outlet[1]);
      expect(outlet[2]).toBe(2845);
      for(let i=1;i<points.length;i++){
        const [x,y,z]=points[i-1],[u,v,w]=points[i];
        const length=Math.hypot(x-u,y-v);
        expect(length).toBeGreaterThan(2*branch.bendRadiusMm);
        expect((z-w)/length).toBeGreaterThanOrEqual(.01);
        expect(w-branch.diameterMm/2).toBeGreaterThan(2600);
      }
    }
  });

  it('joins the WC to the bathroom before a single fan and slopes down towards the dedicated V2 outlet',()=>{
    const [joint]=common.axisMm;
    expect(wc.axisMm.at(-1)).toEqual(joint);
    expect(bath.axisMm.at(-1)).toEqual(joint);
    expect(joint).toEqual([25020,6200,3380]);
    expect(common.fanCenterXmm-common.fanLengthMm/2).toBeGreaterThan(joint[0]);
    expect([wc.diameterMm,bath.diameterMm,common.diameterMm]).toEqual([100,125,160]);
    for(const branch of [wc,bath]){
      for(const [i,[x,y,z]] of branch.axisMm.entries()){
        if(!i)continue;
        const [u,v,w]=branch.axisMm[i-1];
        const run=Math.hypot(u-x,v-y);
        if(run>0)expect((w-z)/run).toBeGreaterThanOrEqual(.01);
        else expect(z-w).toBeGreaterThan(branch.bendRadiusMm);
      }
    }
    const office=INTERIOR_ROOMS.find(room=>room.number==='1.04')!;
    const halfLength=common.fanLengthMm/2,halfDiameter=common.fanDiameterMm/2;
    expect(office.rectsMm.some(b=>b.x0<common.fanCenterXmm-halfLength&&b.x1>common.fanCenterXmm+halfLength
      &&b.y0<joint[1]-halfDiameter&&b.y1>joint[1]+halfDiameter)).toBe(true);
    expect(PLAN_ITEM_BY_ID.get('bath-exhaust')!.z1).toBeCloseTo(3380-(25550-175-25020)*15/1380+110,2);
  });

  it.each([['wc-exhaust',wc,150],['bath-exhaust',bath,175]] as const)('shows only the 8 mm valve below the ceiling for %s',(id,branch,diameter)=>{
    const item=PLAN_ITEM_BY_ID.get(id)!;
    const room=INTERIOR_ROOMS.find(room=>room.id===item.roomId)!;
    const [x,y,z]=branch.axisMm[0];
    expect(branch.valveDiameterMm).toBe(diameter);
    expect(branch.valveDepthMm).toBe(8);
    expect(z).toBe(room.clearHeightMm);
    expect(item.z0).toBe(z-branch.valveDepthMm);
    expect(item.rect.x0).toBe(x-diameter/2);
    expect(item.rect.y1).toBe(y+diameter/2);
    expect(item.note).toContain('biely tanierový ventil');
    expect(airViewFor(id)!.target.slice(0,2)).toEqual([x,y]);
  });

  it('separates the two facade grilles from one another and from the chimney in plan',()=>{
    const [x,y]=grille, [u,v]=common.axisMm.at(-1)!;
    const stack=HEATING_MODELS['B-wall'].flue.stack;
    expect(x).toBe(HOUSE.facades.east.faceXmm);
    expect(u).toBe(x);
    expect(y).toBe(turn[1]);
    const window=HOUSE.facades.east.openings.find(item=>item.id==='EAST-02')!;
    expect(y-v).toBe(1420);
    expect(window.startYmm-v-common.terminalWidthMm/2).toBe(481.5);
    expect(y-exhaust.terminalWidthMm/2-window.startYmm-window.widthMm).toBe(98.5);
    expect(stack.centerMm.y-y-(stack.diameterMm+exhaust.terminalWidthMm)/2).toBe(616);
    expect(SERVICE_CORE_REVISION.exteriorDoor.startYmm-y-exhaust.terminalWidthMm/2).toBe(1760);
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
    expect(searchPlanItems('digestor','ROOM-1-03','all','B','B-wall').map(item=>item.id)).toContain('kitchen-exhaust');
    expect(searchPlanItems('Daikin','ROOM-1-03','all','B','B-wall')[0].id).toBe('kitchen-air');
    expect(PLAN_ITEM_BY_ID.get('kitchen-exhaust')!.rect.x1).toBe(grille[0]+exhaust.terminalDepthMm);
    expect(PLAN_ITEM_BY_ID.get('kitchen-exhaust')!.z0).toBe(hood[2]);
    expect(PLAN_ITEM_BY_ID.get('bath-exhaust')!.rect.x1).toBe(grille[0]+common.terminalDepthMm);
    expect(PLAN_ITEM_BY_ID.get('kitchen-air')!.z0).toBe(cooling.bottomMm);
  });

  it.each([...idsAir,'utility-ceiling'] as const)('opens %s inside its room in 3D and returns to that room in the plan',id=>{
    const view=airViewFor(id)!;
    const room=INTERIOR_ROOMS.find(room=>room.number===view.room)!;
    expect(siteViewFor(id)).toBe(id);
    expect(planFocusFor(id)).toBe('&room='+room.number);
    for(const [x,y,z] of [view.eye,view.target]){
      expect(room.rectsMm.some(r=>x>r.x0 && x<r.x1 && y>r.y0 && y<r.y1)).toBe(true);
      expect(z).toBeLessThan(ceilingElevationMm(room,x));
    }
  });

  it.each([1440/900,390/844,320/800])('frames both valve rims and the whole visible hood at aspect %f',aspect=>{
    const world=([x,y,z]:readonly number[])=>new Vector3(x/1000,z/1000,-y/1000);
    for(const id of ['wc-exhaust','bath-exhaust','kitchen-exhaust'] as const){
      const {eye,target,fov}=airViewFor(id)!;
      const camera=Matrix.LookAtLH(world(eye),world(target),Vector3.Up());
      const projection=camera.multiply(Matrix.PerspectiveFovLH(airViewFov(fov,aspect),aspect,.1,100));
      const branch=id==='wc-exhaust'?wc:id==='bath-exhaust'?bath:null;
      const [x,y,z]=branch?.axisMm[0]??hood;
      const dx=(branch?.valveDiameterMm??KITCHEN_RUN.extractorWidthMm)/2;
      const dy=(branch?.valveDiameterMm??KITCHEN_DESIGN.hood.depthMm)/2;
      const low=branch?z-branch.valveDepthMm:KITCHEN_DESIGN.hood.bottomMm;
      const high=branch?z:low+KITCHEN_DESIGN.hood.canopyHeightMm;
      for(const u of [x-dx,x+dx])for(const v of [y-dy,y+dy])for(const h of [low,high]){
        const screen=Vector3.TransformCoordinates(world([u,v,h]),projection);
        expect(Math.max(Math.abs(screen.x),Math.abs(screen.y)),id).toBeLessThan(.88);
        expect(Math.abs(screen.z),id).toBeLessThan(1);
      }
    }
  });
});
