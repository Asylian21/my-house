import { describe, expect, it } from 'vitest';
import { salon, finishes } from '../lib/salon';
import { TABLES } from '../lib/salon/tables';
import { planItemsFor } from '../lib/plan-documentation';
import { LIVING_LAYOUTS, coffeeTableRectMm } from '../lib/twin-living-layouts';
import { inspectionCovers, siteMetalwork } from '../lib/rainwater-geometry';
import { inspectionViewFor, planFocusFor, siteViewFor } from '../lib/site-views';

describe('Living room furniture and visible ground', () => {
  it.each([false,true])('keeps the same silhouette and seat positions at both detail levels (dense %s)', dense => {
    const parts=salon(dense);
    for(const piece of Object.values(parts)){
      expect(finishes[piece.finish]).toBeDefined();
      expect(piece.vertices.length).toBe(piece.uvs.length);
      expect(piece.vertices.length).toBe(piece.shade.length);
      expect(piece.vertices.every(p=>p.every(Number.isFinite))).toBe(true);
      expect(piece.uvs.every(p=>p.every(Number.isFinite))).toBe(true);
      expect(piece.indices.length%3).toBe(0);
      expect(piece.indices.every(i=>Number.isInteger(i)&&i>=0&&i<piece.vertices.length)).toBe(true);
    }
    for (const [i,key] of ['Travertine','Tray'].entries()){
      const vertices=parts[key].vertices;
      const {x,y,width,depth,top}=TABLES[i];
      expect(Math.max(...vertices.map(p=>p[2]))).toBeCloseTo(top);
      for(const [j,center,extent] of [[0,x,width],[1,y,depth]]){
        const coords=vertices.map(p=>p[j]);
        expect(Math.min(...coords)).toBeCloseTo(center-extent/2);
        expect(Math.max(...coords)).toBeCloseTo(center+extent/2);
      }
    }
    expect(Math.min(...parts.Tray.vertices.map(p=>p[2]))).toBeGreaterThan(TABLES[0].top);
    expect(Math.max(...parts.Tripod.vertices.map(p=>p[1]))).toBeLessThan(TABLES[0].y-TABLES[0].depth/2);
    for (const [i,[x,y]] of [[980,462],[1058,462],[1147,537]].entries()){
      const contacts=parts['Seat'+i].vertices.filter(([a,b,z])=>Math.hypot(x-a,y-b)<8 && z>43 && z<47);
      expect(contacts.length).toBeGreaterThan(0);
    }
  });

  it('dimensions the two tabletops without the cup, books or old table envelopes',()=>{
    const main=planItemsFor('B','B-wall');
    const archive=planItemsFor('B','B');
    for(const id of ['sofa-B','coffee-1-B','coffee-2-B']){
      expect(main.filter(item=>item.id.startsWith(id)).map(item=>item.id)).toEqual([id+'-R34']);
      expect(archive.filter(item=>item.id.startsWith(id)).map(item=>item.id)).toEqual([id]);
    }
    for(const [i,t] of LIVING_LAYOUTS.B.coffeeTables.entries()){
      const item=main.find(item=>item.id==='coffee-'+(i+1)+'-B-R34')!;
      expect(item.rect).toEqual(coffeeTableRectMm(t));
      expect([item.z0,item.z1]).toEqual([0,t.topElevationM*1000]);
    }
    for(const id of ['salon','tables']){
      expect(inspectionViewFor(id)?.room).toBe('1.03');
      expect(planFocusFor(siteViewFor(id))).toBe('&room=1.03');
    }
  });

  it('keeps the linear grille when the circular covers are hidden',()=>{
    const legacy=siteMetalwork();
    const parts=siteMetalwork({separateGrate:true});
    for(const [group,grille] of [['ManholeRims','DriveGrate'],['Keyholes','DriveSlot']] as const){
      expect(inspectionCovers.has(group)).toBe(true);
      expect(inspectionCovers.has(grille)).toBe(false);
      expect(parts[grille]!.indices.length).toBeGreaterThan(0);
      expect(legacy[group].indices.length).toBe(parts[group].indices.length+parts[grille]!.indices.length);
    }
  });
});
