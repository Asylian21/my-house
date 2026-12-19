import { describe, expect, it } from 'vitest';
import { cooling, formerOpening } from '../lib/office-comfort.json';
import { armchair, footstool } from '../lib/reading-corner.json';
import { PLAN_ITEMS, planItemsFor, planRoomNotes, searchPlanItems } from '../lib/plan-documentation';
import { OFFICE_FITOUT } from '../lib/twin-interior';
import { HOUSE } from '../lib/twin-active-house';

const active=planItemsFor('B','B-wall');
const office=active.filter(i=>i.roomId===OFFICE_FITOUT.roomId);
const originalWindow=`Bočná výplň otvoru ${formerOpening.id}`;

describe('Office 1.04 · street window and reading chair',()=>{
  it('projects a single full-height wall with uninterrupted skirting across the former opening',()=>{
    expect(office.filter(i=>i.opening&&i.id.includes('FRONT-'))).toMatchObject([
      {id:'Výplň otvoru FRONT-07',opening:{width:2000,height:1600,sill:900}},
    ]);
    expect(active.some(i=>i.id.includes(formerOpening.id))).toBe(false);
    const endY=HOUSE.facades.east.openings.find(o=>o.id==='EAST-02')!.startYmm;
    const panels=active.filter(i=>i.category==='walls').flatMap(i=>i.meshes)
      .filter(m=>m.name.startsWith('Východná fasáda · úsek ')&&m.rect.y0<endY);
    expect(panels).toHaveLength(2);
    for(const panel of panels){
      expect(panel.rect.y0).toBeLessThan(formerOpening.startYmm);
      expect(panel.rect.y1).toBe(endY);
      expect(panel.z0).toBe(0);
      expect(panel.z1).toBeGreaterThan(formerOpening.sillMm+formerOpening.heightMm);
    }
    const skirting=office.flatMap(i=>i.meshes).filter(m=>m.name.includes('soklová lišta východ'))
      .sort((a,b)=>a.rect.y0-b.rect.y0);
    expect(skirting[0].rect.y0).toBeLessThan(formerOpening.startYmm);
    expect(skirting.at(-1)!.rect.y1).toBeGreaterThan(formerOpening.startYmm+formerOpening.widthMm);
    skirting.forEach(({rect},i)=>{
      expect(rect.x1).toBe(cooling.wallXmm);
      if(i)expect(rect.y0).toBe(skirting[i-1].rect.y1);
    });
  });

  it('keeps the split unit, wingback, footstool and desk chair separately selectable',()=>{
    const chair=office.find(i=>i.id==='office-chair')!;
    const stool=office.find(i=>i.id==='office-footstool')!;
    const air=office.find(i=>i.id==='office-air')!;
    expect(office.some(i=>i.id===`${OFFICE_FITOUT.id}-CHAIR`)).toBe(true);
    expect(chair.category).toBe('furniture');
    expect(chair.z0).toBe(0);
    expect(chair.z1).toBe(armchair.heightMm);
    expect(chair.meshes.filter(m=>m.name.includes('krídlo'))).toHaveLength(2);
    expect(chair.meshes.filter(m=>m.name.includes('podrúčka'))).toHaveLength(2);
    for(const piece of [chair,stool]){
      expect(piece.meshes.filter(m=>m.name.includes('drevená noha'))).toHaveLength(4);
      expect(piece.meshes.some(m=>/ · (lem|prešitie|bedrový vankúš)( · |$)/.test(m.name))).toBe(false);
    }
    expect(stool).toMatchObject({category:'furniture',z0:0,z1:footstool.heightMm});
    expect(stool.rect.x1).toBeLessThan(chair.rect.x0);
    expect(stool.rect.x0).toBeGreaterThan(office.find(i=>i.id===`${OFFICE_FITOUT.id}-CHAIR`)!.rect.x1);
    expect(chair.rect.y0).toBeGreaterThan(OFFICE_FITOUT.cabinet.footprintMm.y1);
    expect(chair.rect.y1).toBeLessThan(office.find(i=>i.id.endsWith('-WHITEBOARD'))!.rect.y0);
    expect(air).toMatchObject({category:'equipment',product:{label:cooling.model},
      rect:{x0:cooling.wallXmm-cooling.depthMm,x1:cooling.wallXmm,
        y0:cooling.centerYmm-cooling.widthMm/2,y1:cooling.centerYmm+cooling.widthMm/2},
      z0:cooling.bottomMm,z1:cooling.bottomMm+cooling.heightMm});
    expect(cooling.centerYmm).toBe(formerOpening.startYmm+formerOpening.widthMm/2);
    expect(searchPlanItems('kreslo',OFFICE_FITOUT.roomId,'furniture','B','B-wall')).toContain(chair);
    expect(searchPlanItems('podnozka',OFFICE_FITOUT.roomId,'furniture','B','B-wall')).toContain(stool);
    expect(searchPlanItems('klimatizacia',OFFICE_FITOUT.roomId,'equipment','B','B-wall')).toContain(air);
    expect(planRoomNotes(OFFICE_FITOUT.roomId,'B','B-wall')?.join(' ')).toContain('kreslo na čítanie');
  });

  it('retains the original side window, wall segments and skirting in both archived models',()=>{
    for(const items of [PLAN_ITEMS,planItemsFor('B','A'),planItemsFor('B','B')]){
      expect(items.find(i=>i.id===originalWindow)?.opening).toEqual({width:1000,height:1600,sill:900});
      expect(items.filter(i=>/^Východná fasáda · úsek [1-4]$/.test(i.id))).toHaveLength(4);
      expect(items.some(i=>i.id==='1.04-Soklové lišty')).toBe(true);
      expect(items.some(i=>i.id.startsWith('office-'))).toBe(false);
    }
    expect(planRoomNotes(OFFICE_FITOUT.roomId,'B','B')?.join(' ')).not.toContain('kreslo na čítanie');
  });
});
