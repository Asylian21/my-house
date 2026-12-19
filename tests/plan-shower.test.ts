import { describe, expect, it } from 'vitest';
import column from '../lib/shower-column.json';
import { ACTIVE_SHOWER_ID, PLAN_ITEMS, planItemsFor, planRoomNotes, type PlanItem } from '../lib/plan-documentation';
import { BATHROOM_FITOUT } from '../lib/twin-interior';

const originalId=`${BATHROOM_FITOUT.id}-WALK-IN-1250`;
const walkIn=(items:PlanItem[])=>items.filter(i=>i.id.startsWith(originalId));
const findPart=(shower:PlanItem,name:string)=>shower.meshes.find(m=>m.name.endsWith(name))!;
const centre=(shower:PlanItem,name:string)=>{
  const {rect,z0,z1}=findPart(shower,name);
  return [(rect.x0+rect.x1)/2,(rect.y0+rect.y1)/2,(z0+z1)/2];
};

describe('Walk-in shower 1.05',()=>{
  it('moves the column, mixer and head to the utility partition, with the arm reaching back into the shower',()=>{
    const showers=walkIn(planItemsFor('B','B-wall'));
    expect(showers).toHaveLength(1);
    const shower=showers[0];
    expect(shower).toMatchObject({id:ACTIVE_SHOWER_ID,roomId:BATHROOM_FITOUT.roomId,category:'equipment'});
    const {centerXmm:x,headYmm:y,headZmm:z,headDiameterMm:d}=column;
    expect(centre(shower,'čierna termostatická batéria')).toEqual([x,column.mixerYmm,column.mixerZmm]);
    expect(centre(shower,'matne čierna sprchová tyč').slice(0,2)).toEqual([x,column.riserYmm]);
    expect(centre(shower,'čierna hlavová sprcha 240')).toEqual([x,y,z]);
    expect(findPart(shower,'čierna hlavová sprcha 240').rect).toEqual({x0:x-d/2,x1:x+d/2,y0:y-d/2,y1:y+d/2});
    expect(y).toBeLessThan(column.riserYmm);
    expect(findPart(shower,'rameno hlavovej sprchy').rect.y0).toBeLessThanOrEqual(y);
    expect(findPart(shower,'rameno hlavovej sprchy').rect.y1).toBeGreaterThanOrEqual(column.riserYmm);
    const mounts=shower.meshes.filter(m=>m.name.includes(' · rozeta · '));
    expect(mounts).toHaveLength(3);
    for(const mount of mounts)expect(mount.rect.y1).toBe(column.wallYmm-column.tileThicknessMm);
    expect(planRoomNotes(BATHROOM_FITOUT.roomId,'B','B-wall')?.join(' ')).toContain('priečke pri technickej miestnosti');
  });

  it('preserves the walk-in base, drain, glazing, and archived studies with the old fittings',()=>{
    const active=walkIn(planItemsFor('B','B-wall'))[0];
    for(const items of [PLAN_ITEMS,planItemsFor('B','A'),planItemsFor('B','B')]){
      const archived=walkIn(items);
      expect(archived).toHaveLength(1);
      const shower=archived[0];
      expect(shower.id).toBe(originalId);
      expect(centre(shower,'čierna termostatická batéria')).toEqual([27020,6677,1067.5]);
      expect(centre(shower,'čierna hlavová sprcha 240')).toEqual([27020,6980,2035]);
      for(const fixture of ['bezprahová sprchová plocha','lineárny nerezový žľab','číre bezpečnostné sklo']){
        expect(findPart(active,fixture).rect).toEqual(findPart(shower,fixture).rect);
      }
    }
  });
});
