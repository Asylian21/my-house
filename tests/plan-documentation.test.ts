import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractPlanGeometry, hull, triangleSilhouette } from '../scripts/plan-documentation/extract';
import generated from '../lib/plan-geometry.generated.json';
import { K1_ITEMS, PLAN_ITEMS, PLAN_ITEMS_ALL, PLAN_ITEM_BY_ID, PLAN_ROOMS, PLAN_FULL_BOUNDS, fitPlanRect, planItemsFor, planRoomNotes, searchPlanItems, zoomPlanAt, unionBounds } from '../lib/plan-documentation';
import { K1_PLAN, masonryPlan } from '../lib/kylie-plan';
import { K1 } from '../lib/kylie-masonry';
import { BEDROOM_FITOUT, CHILDRENS_BEDROOM_FITOUTS, INTERIOR_DOORS, INTERIOR_RENDER_WALLS, KITCHEN_DESIGN, KITCHEN_ISLAND, OFFICE_FITOUT } from '../lib/twin-interior';
import { ARCHIVED_LIVING_DINING_FITOUT_B, LIVING_LAYOUTS, diningTableRectMm } from '../lib/twin-living-layouts';
import { HEATING_LAYOUTS, HEATING_LAYOUT_IDS, normalizeHeatingLayout } from '../lib/technical-design';
import { codedItems, drawnItems } from '../lib/plan-export';
import { HOUSE } from '../lib/twin-active-house';

const silhouetteTriangles=(path:string)=>path.split('M').filter(Boolean).map(p=>p.replace('Z','').split('L').map(v=>v.split(',').map(Number)));
const cross=(a:number[],b:number[],p:number[])=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const silhouetteCovers=(triangles:number[][][],point:number[])=>triangles.some(([a,b,c])=>cross(a,b,point)>=0&&cross(b,c,point)>=0&&cross(c,a,point)>=0);

describe('Documentation of the active 3D model',()=>{
  it('keeps the empty inside of a bent tube instead of filling its convex hull',()=>{
    const points=[[0,0],[3,0],[3,1],[1,1],[1,3],[0,3]];
    const path=triangleSilhouette(points,[0,1,2,0,3,2,0,3,5,3,4,5]);
    const triangles=silhouetteTriangles(path);
    expect(triangles).toHaveLength(4);
    for(const [a,b,c] of triangles)expect(cross(a,b,c)).toBeGreaterThan(0);
    const covered=(p:number[])=>silhouetteCovers(triangles,p);
    expect(covered([.5,2])).toBe(true);
    expect(covered([2,.5])).toBe(true);
    expect(covered([2,1.5])).toBe(false);
    for(const layout of HEATING_LAYOUT_IDS){
      const hose=generated.meshes.find(m=>m.heatingLayout===layout&&m.name.includes('PELLET-FEED-HOSE'))!;
      expect(hose.silhouettePath?.startsWith('M')).toBe(true);
      expect(hose.silhouettePath?.split('Z').length).toBeGreaterThan(20);
    }
  });
  it('preserves the sink opening through every island surface painted above the bowl',()=>{
    const sink=KITCHEN_DESIGN.sinkBowlRectMm;
    const surfaces=PLAN_ITEM_BY_ID.get('kitchen-island')!.meshes.filter(mesh=>
      /pracovná doska|korpus okolo výrezu|tieňová škára pod kameňom/.test(mesh.name));
    expect(surfaces).toHaveLength(3);
    for(const mesh of surfaces){
      expect(mesh.silhouettePath,mesh.name).toBeDefined();
      const triangles=silhouetteTriangles(mesh.silhouettePath!);
      expect(triangles.length).toBeGreaterThan(3);
      // SVG uses negative plan Y. Sample the centre and the four corners of the
      // opening: the cabinet and stone must not paint over the recessed bowl.
      for(const x of [sink.x0+5,(sink.x0+sink.x1)/2,sink.x1-5]){
        for(const y of [sink.y0+5,(sink.y0+sink.y1)/2,sink.y1-5]){
          expect(silhouetteCovers(triangles,[x,-y]),`${mesh.name}: ${x},${y}`).toBe(false);
        }
      }
      const cx=(sink.x0+sink.x1)/2,cy=(sink.y0+sink.y1)/2;
      for(const point of [[sink.x0-50,-cy],[sink.x1+50,-cy],[cx,-sink.y0+50],[cx,-sink.y1-50]]){
        expect(silhouetteCovers(triangles,point),`${mesh.name}: surrounding surface`).toBe(true);
      }
    }
  });
  it('projects the roof-dependent porch without a browser constructor and preserves every eligible component',()=>{
    const actual=extractPlanGeometry(readFileSync(new URL('../public/assets/archviz/dom-terrace.glb',import.meta.url)));
    const porchHeads=actual.meshes.filter(mesh=>mesh.name.includes('hlava podpory portálu P04'));
    expect(porchHeads).toHaveLength(2);
    for(const head of porchHeads){
      expect(head.rect.y1).toBe(HOUSE.porches.wingEnd.frontYmm);
      expect(head.z0).toBe(HOUSE.eavesElevationMm);
      expect(head.z1).toBeCloseTo(3412.86,2);
    }
    expect(generated).toEqual(actual);
    const ids=PLAN_ITEMS_ALL.flatMap(item=>item.meshes.map(mesh=>mesh.id));
    expect(ids).toHaveLength(actual.meshes.length);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(PLAN_ITEMS_ALL.map(item=>item.id)).size).toBe(PLAN_ITEMS_ALL.length);
    for(const item of PLAN_ITEMS_ALL){
      expect([...PLAN_ROOMS.map(r=>r.id),'EXTERIOR']).toContain(item.roomId);
      for(const mesh of item.meshes){
        expect(Object.values(mesh.rect).every(Number.isFinite)).toBe(true);
        expect(mesh.z1).toBeGreaterThanOrEqual(mesh.z0);
        expect(mesh.rect.x1).toBeGreaterThanOrEqual(mesh.rect.x0);
        expect(mesh.rect.y1).toBeGreaterThanOrEqual(mesh.rect.y0);
        expect(mesh.name).not.toMatch(/navigation.guard|collision.proxy|kolízny/i);
      }
    }
  },30000);
  it('projects the masonry assembly only in the current C/B/B plan and manual',()=>{
    const active=planItemsFor('B','B-wall');
    const get=(id:string)=>active.find(item=>item.id===id)!;
    const earlier=planItemsFor('B','B');
    for(const id of Object.values(K1_ITEMS)){
      expect(get(id)).toMatchObject({roomId:'ROOM-1-03',layout:'B',heatingLayout:'B-wall'});
      expect(earlier.some(i=>i.id===id)).toBe(false);
    }
    for(const id of [LIVING_LAYOUTS.B.stove.id,LIVING_LAYOUTS.B.stove.flue.id,'FIREPLACE-HEARTH-B']){
      expect(earlier.some(i=>i.id===id)).toBe(true);
      expect(get(id)).toBeUndefined();
    }
    const stove=get(K1_ITEMS.stove),chimney=get(K1_ITEMS.chimney);
    expect(stove.nominal).toEqual(K1_PLAN.footprint);
    expect(stove.meshes.some(m=>/ · (THROAT|COLLAR) · /.test(m.name))).toBe(false);
    expect(masonryPlan(0,126)).toEqual({x:21853,y:18298});
    for(const item of [stove,get(K1_ITEMS.hearth)]){
      for(const m of item.meshes){
        const previous=earlier.flatMap(it=>it.meshes).find(old=>old.name===m.name)!;
        expect(previous.rect.y0-m.rect.y0).toBeCloseTo(K1.stoveTravel,1);
        expect(previous.rect.x0).toBeCloseTo(m.rect.x0,1);
      }
    }
    expect(chimney.rect).toEqual({x0:21543,x1:22190,y0:18598,y1:19035});
    expect(chimney.meshes.find(m=>m.name.includes(' · Liner · '))?.rect).toEqual({x0:21663,x1:21823,y0:18755,y1:18915});
    expect(chimney.product?.source).toBe(K1.source);
    expect(get(K1_ITEMS.elbow).rect.y1).toBeGreaterThan(chimney.rect.y0);
    expect(get(K1_ITEMS.hatch).rect.y0).toBeGreaterThan(chimney.rect.y1);
    expect(searchPlanItems('plewa','ROOM-1-03','equipment','B','B-wall')).toEqual([chimney]);
    const notes=planRoomNotes('ROOM-1-03','B','B-wall')!.join(' ');
    expect(notes).toContain('647 × 437 mm');
    expect(notes).toContain('Čistiace dvierka sa otvárajú z terasy');
    expect(notes).not.toContain('Ø150 mm bez kolena');
    expect(planRoomNotes('ROOM-1-03','B','B')!.join(' ')).toContain('Ø150 mm bez kolena');
  });
  it('aligns the masonry and TV cabinet with both fixed window jambs and one common front',()=>{
    const active=planItemsFor('B','B-wall'),archive=planItemsFor('B','B');
    const get=(id:string)=>active.find(item=>item.id===id)!;
    const tv=get('LIVING-103-TV-WALL-B-R25');
    const tower=tv.meshes.find(m=>m.name.includes('skriňa pri presklení terasy'))!;
    const k1=get(K1_ITEMS.chimney),window=get('Krytá terasa-glazing-R25');
    const high=get('Štítový trojuholníkový svetlík-R25');
    expect(tower.rect).toEqual({x0:24040,x1:24741,y0:18598,y1:19035});
    expect(tv.nominal).toEqual(LIVING_LAYOUTS.B.fitout.tvWall.rectMm);
    expect(tower.rect.y0).toBe(k1.rect.y0);
    expect(tower.rect.y1).toBe(k1.rect.y1);
    const jambs={x0:k1.rect.x1,x1:tower.rect.x0};
    expect(window.rect).toMatchObject(jambs);
    expect(window.opening?.width).toBe(1850);
    expect(high.nominal).toMatchObject(jambs);
    expect(high.z1).toBeCloseTo(3050+1850*2100/2997,2);
    expect(high.note).toContain('rovnobežný s podhľadom');
    expect(high.note).toContain('35,02°');
    expect(high.meshes.find(m=>m.name.includes('spodný priečnik'))?.rect).toMatchObject(jambs);
    expect(get('dining-table-B-R25').nominal).toEqual({x0:22500,x1:23400,y0:15363,y1:17363});
    const moved=active.filter(i=>i.id.startsWith('DINING-CHAIR-')||i.id.startsWith('dining-table-'));
    expect(moved).toHaveLength(7);
    for(const item of moved){
      const old=archive.find(i=>i.id===item.id.replace(/-R25$/,''))!;
      expect(item.rect.y0).toBeCloseTo(old.rect.y0-37,1);
      expect(item.rect.x0).toBeCloseTo(old.rect.x0,1);
    }
    expect(archive.find(i=>i.id==='Krytá terasa-glazing')?.opening?.width).toBe(2000);
    expect(archive.some(i=>i.id.endsWith('-R25'))).toBe(false);
    expect(active.some(i=>i.id==='Krytá terasa-glazing'||i.id==='LIVING-103-TV-WALL-B')).toBe(false);
  });
  it('documents both living-room layouts side by side and shows exactly one at a time',()=>{
    const A=planItemsFor('A'),B=planItemsFor('B');
    expect(PLAN_ITEMS).toEqual(A);
    const livingA=A.filter(item=>item.layout),livingB=B.filter(item=>item.layout);
    expect(livingA.length).toBeGreaterThanOrEqual(10);
    const hearth=PLAN_ITEM_BY_ID.get('FIREPLACE-HEARTH-B');
    expect(hearth?.name).toBe('Ochranné sklo pod krbom');
    expect(livingB).toContain(hearth);
    expect(livingB.filter(i=>i!==hearth)).toHaveLength(livingA.length);
    expect(B.length).toBe(A.length+1);
    const item=PLAN_ITEM_BY_ID.get(LIVING_LAYOUTS.B.stove.id)!;
    expect(item.product?.label).toBe('Austroflamm Kylie Xtra 2.0');
    expect(item.note).toMatch(/Ø130 mm.*Ø150 mm/);
    expect(A).not.toContain(hearth);
    expect(A).not.toContain(item);
    expect(A.filter(item=>!item.layout)).toEqual(B.filter(item=>!item.layout));
    expect(livingA.every(item=>item.layout==='A'&&item.roomId==='ROOM-1-03')).toBe(true);
    expect(livingB.every(item=>item.layout==='B'&&item.roomId==='ROOM-1-03'&&(item.id.endsWith('-B')||item.id.includes('-B-')))).toBe(true);
    expect(livingA.some(item=>item.id.endsWith('-B'))).toBe(false);
    expect(livingB.reduce((sum,item)=>sum+item.meshes.length,0)).toBe(livingA.reduce((sum,item)=>sum+item.meshes.length,0));
    expect(generated.meshes.filter(m=>'layout' in m&&!('heatingLayout' in m)).length).toBe(livingA.concat(livingB).reduce((sum,item)=>sum+item.meshes.length,0));
    for(const [suffix,layout] of [['','A'],['-B','B']] as const){
      const spec=LIVING_LAYOUTS[layout];
      const fitout=layout==='B'?ARCHIVED_LIVING_DINING_FITOUT_B:spec.fitout;
      expect(PLAN_ITEM_BY_ID.get(`sofa${suffix}`)?.nominal).toEqual({x0:Math.min(spec.fitout.sofa.mainRectMm.x0,spec.fitout.sofa.chaiseRectMm.x0),y0:Math.min(spec.fitout.sofa.mainRectMm.y0,spec.fitout.sofa.chaiseRectMm.y0),x1:Math.max(spec.fitout.sofa.mainRectMm.x1,spec.fitout.sofa.chaiseRectMm.x1),y1:Math.max(spec.fitout.sofa.mainRectMm.y1,spec.fitout.sofa.chaiseRectMm.y1)});
      expect(PLAN_ITEM_BY_ID.get(`LIVING-103-TV-WALL${suffix}`)?.nominal).toEqual(fitout.tvWall.rectMm);
      expect(PLAN_ITEM_BY_ID.get(`dining-table${suffix}`)?.nominal).toEqual(diningTableRectMm(fitout.dining));
      expect(PLAN_ITEM_BY_ID.get(spec.stove.id)?.nominal).toEqual(spec.stove.footprintMm);
      expect(PLAN_ITEM_BY_ID.get(spec.stove.id)?.layout).toBe(layout);
      expect(PLAN_ITEM_BY_ID.get(spec.stove.flue.id)?.layout).toBe(layout);
      // Modelled pieces stay inside their specified envelopes (plus the TV, console and handle protrusions).
      const tv=PLAN_ITEM_BY_ID.get(`LIVING-103-TV-WALL${suffix}`)!;
      expect(Math.max(tv.rect.x1-tv.nominal!.x1,tv.nominal!.x0-tv.rect.x0,tv.rect.y1-tv.nominal!.y1,tv.nominal!.y0-tv.rect.y0)).toBeLessThanOrEqual(120);
      expect(planRoomNotes('ROOM-1-03',layout,'B-wall')).toEqual([...spec.notes,expect.stringMatching(/V1.*digestora.*povalu/)]);
      // Six numbered chairs per layout, 1–3 on the kitchen/wall side and 4–6 opposite, each on its data footprint.
      const chairs=planItemsFor(layout).filter(item=>item.id.startsWith('DINING-CHAIR-'));
      expect(chairs.map(item=>item.name).sort()).toEqual([1,2,3,4,5,6].map(n=>`Jedálenská stolička ${n}`));
      for(const chair of fitout.dining.chairs){
        const item=PLAN_ITEM_BY_ID.get(`${chair.id}${suffix}`)!;
        expect(item.layout).toBe(layout);
        expect(Math.abs((item.rect.x0+item.rect.x1)/2-chair.centerMm.x)+Math.abs((item.rect.y0+item.rect.y1)/2-chair.centerMm.y)).toBeLessThan(120);
      }
      expect(PLAN_ITEM_BY_ID.get(`dining-light${suffix}`)?.meshes.filter(m=>/tienidlo/.test(m.name))).toHaveLength(2);
    }
    // Shared kitchen: the island worktop edge is flush with the terrace-door reveal and the
    // east return's upstand stops before window EAST-04 while its worktop continues under the sill.
    const island=PLAN_ITEM_BY_ID.get('kitchen-island')!;
    expect(island.nominal).toEqual(KITCHEN_ISLAND.worktopRectMm);
    expect(island.rect.y1).toBe(HOUSE.facades.wingWest.opening.startYmm+HOUSE.facades.wingWest.opening.widthMm);
    const eastWindow=HOUSE.facades.east.openings.find(o=>o.id==='EAST-04')!;
    const kitchenReturn=PLAN_ITEM_BY_ID.get('kitchen-return')!;
    expect(kitchenReturn.nominal).toEqual(KITCHEN_DESIGN.eastStorageRectMm);
    expect(kitchenReturn.meshes.find(m=>/obklad pri stene/.test(m.name))?.rect.y1).toBe(eastWindow.startYmm-20);
    expect(kitchenReturn.meshes.find(m=>/minerálna doska pri okne/.test(m.name))?.rect.y1).toBe(KITCHEN_ISLAND.worktopRectMm.y1);
    expect(searchPlanItems('sedacka','ROOM-1-03','all','B').map(i=>i.id)).toEqual(['sofa-B']);
    expect(searchPlanItems('sedacka','ROOM-1-03','all').map(i=>i.id)).toEqual(['sofa']);
    expect(searchPlanItems('kachle','','equipment','B').map(i=>i.id)).toEqual([LIVING_LAYOUTS.B.stove.id]);
    expect(planRoomNotes('ROOM-1-07')).toBeDefined();
  });
  it('keeps the relocated kitchen appliances separately selectable at their built positions',()=>{
    const hob=PLAN_ITEM_BY_ID.get('kitchen-hob')!,sink=PLAN_ITEM_BY_ID.get('kitchen-sink')!;
    expect(hob.meshes.find(m=>m.name.includes('indukcia 800'))?.rect).toEqual(KITCHEN_DESIGN.hobRectMm);
    expect(sink.meshes.find(m=>m.name.includes('zapustené dno'))?.rect).toEqual(KITCHEN_DESIGN.sinkBowlRectMm);
    const oven=PLAN_ITEM_BY_ID.get('kitchen-oven')!;
    const ovenFront=oven.meshes.find(m=>m.name.includes('rúra so zasúvacím krídlom'))!;
    expect(ovenFront.z0).toBe(630);
    expect(ovenFront.z1).toBe(1225);
    const microwave=PLAN_ITEM_BY_ID.get('kitchen-microwave')!;
    expect([microwave.z0,microwave.z1]).toEqual([1235,1617]);
    expect(microwave.product?.label).toBe('NEFF NR4WR21G1B');
    expect(microwave.rect.y1-microwave.rect.y0).toBe(KITCHEN_DESIGN.microwave.depthMm+9);
    expect(oven.rect.y1-oven.rect.y0).toBe(KITCHEN_DESIGN.oven.depthMm+26);
    expect(microwave.meshes.find(m=>m.name.includes('vstavaná mikrovlnka'))?.rect).toEqual(ovenFront.rect);
    expect(searchPlanItems('mikrovlnka','ROOM-1-03','equipment','B','B-wall')).toEqual([microwave]);
    for(const heating of ['A','B'] as const){
      const older=planItemsFor('B',heating);
      expect(older.find(i=>i.id==='kitchen-oven-archive')?.z0).toBe(850);
      expect(older).not.toContain(microwave);
      expect(older).not.toContain(oven);
    }
    expect(PLAN_ITEM_BY_ID.get('kitchen-oven-tower')?.nominal).toEqual(KITCHEN_DESIGN.ovenTowerRectMm);
    expect(PLAN_ITEM_BY_ID.get('kitchen-dishwasher')?.nominal).toEqual(KITCHEN_DESIGN.dishwasherRectMm);
    expect(PLAN_ITEM_BY_ID.get('kitchen-island-light')?.category).toBe('lighting');
    for(const id of ['kitchen-hob','kitchen-sink','kitchen-oven','kitchen-microwave','kitchen-dishwasher','kitchen-extractor']){
      const item=PLAN_ITEM_BY_ID.get(id)!;
      expect(item.category).toBe('equipment');
      expect(item.roomId).toBe('ROOM-1-03');
      expect(item.meshes.length).toBeGreaterThan(0);
    }
    const island=PLAN_ITEM_BY_ID.get('kitchen-island')!;
    expect(island.meshes.some(m=>/varná|odsávač|OVEN-/.test(m.name))).toBe(false);
    expect(PLAN_ITEMS_ALL.flatMap(item=>item.meshes).some(m=>/KITCHEN-RUN.*(?:komín|OVEN-UNDER-HOB|servisná obálka)/.test(m.name))).toBe(false);
  });
  it('selects technical equipment independently of the living layout, including inventory and exports',()=>{
    for(const living of ['A','B'] as const)for(const heating of HEATING_LAYOUT_IDS){
      const items=planItemsFor(living,heating),h=HEATING_LAYOUTS[heating];
      const equipment=items.filter(i=>i.heatingLayout);
      expect(equipment.length).toBeGreaterThan(8);
      expect(equipment.every(i=>i.heatingLayout===heating&&i.roomId==='ROOM-1-07')).toBe(true);
      expect(items.some(i=>i.layout&&i.layout!==living)).toBe(false);
      expect(searchPlanItems('kotol','ROOM-1-07','all',living,heating).every(i=>!i.heatingLayout||i.heatingLayout===heating)).toBe(true);
      expect(items.find(i=>i.id===`${h.id}-BUFFER-TANK-${h.accumulator.nominalVolumeL}L`)?.product?.dimensions).toContain(String(h.accumulator.outerDiameterMm).replace('1106','1 106'));
      for(const exported of [drawnItems(5,living,heating),codedItems(5,living,heating).map(c=>c.item)]){
        expect(exported.some(i=>i.id===`${h.id}-WOOD-PELLET-BOILER`)).toBe(true);
        expect(exported.some(i=>i.heatingLayout&&i.heatingLayout!==heating)).toBe(false);
      }
      expect(planRoomNotes('ROOM-1-07',living,heating)?.join(' ')).toContain(`Plus ${h.boiler.referenceOutputKw} kW`);
    }
    expect(planItemsFor('B','A').filter(i=>!i.heatingLayout)).toEqual(planItemsFor('B','B').filter(i=>!i.heatingLayout));
    expect(normalizeHeatingLayout('b')).toBe('B');expect(normalizeHeatingLayout('B')).toBe('B');expect(normalizeHeatingLayout('invalid')).toBe('A');
  });
  it('documents the west-facing boiler and its new clearances in the current inventory and furnished exports',()=>{
    const items=planItemsFor('B','B-wall');
    const get=(suffix:string)=>items.find(i=>i.heatingLayout==='B-wall'&&i.id.endsWith(suffix))!;
    const boiler=get('-WOOD-PELLET-BOILER'),dhw=get('SERVICE-DHW'),hopper=get('-PELLET-HOPPER');
    const tank=get('-BUFFER-TANK-800L'),flue=get('-BOILER-FLUE'),stack=get('-WALL-CHIMNEY');
    expect(boiler.nominal).toEqual({x0:26694,y0:8227,x1:27350,y1:8715});
    expect(dhw.nominal).toEqual({x0:24901,y0:8211,x1:25441,y1:8731});
    expect(dhw.note).toContain('priečke pri kúpeľni');
    expect(dhw.note).toContain('824 mm');
    expect(hopper.note).toContain('85 mm');
    expect(tank.note).toContain('pri kuchyni');
    expect(tank.note).toContain('88 mm');
    expect(flue.name).toBe('Dymovod cez východnú stenu');
    for(const item of [flue,stack])expect((item.rect.y0+item.rect.y1)/2).toBe(8471);
    for(const level of [4,5] as const){
      const expected=[boiler,dhw,hopper,tank,flue,stack];
      expect(drawnItems(level,'B','B-wall')).toEqual(expect.arrayContaining(expected));
      expect(codedItems(level,'B','B-wall').map(c=>c.item)).toEqual(expect.arrayContaining(expected));
    }
  });
  it('keeps every current interior wall and door, without treating vaulted ceilings as openings',()=>{
    for(const wall of INTERIOR_RENDER_WALLS){
      const meshes=generated.meshes.filter(m=>m.name.startsWith(`Vnútorná stena ${wall.id} · `));
      expect(meshes.length).toBeGreaterThan(0);
      expect(unionBounds(meshes.map(mesh=>mesh.rect))).toEqual(wall.rectMm);
    }
    for(const door of INTERIOR_DOORS){
      const item=PLAN_ITEM_BY_ID.get(door.label.split(' · ')[0]);
      expect(item?.category,door.id).toBe('openings');
      expect(item?.opening).toEqual({width:door.widthMm,height:door.heightMm,sill:0});
    }
    expect(PLAN_ITEMS.filter(i=>i.category==='openings').some(i=>i.meshes.some(m=>m.name.includes('SDK podhľad')))).toBe(false);
    expect(PLAN_ITEM_BY_ID.get('1.02-Podhľad')?.roomId).toBe('ROOM-1-02');
  });
  it('separates the mattress/frame/rug and individual lamps, cartons and appliances',()=>{
    for(const fit of [BEDROOM_FITOUT,...CHILDRENS_BEDROOM_FITOUTS]){
      const bed=PLAN_ITEM_BY_ID.get(`${fit.id}-BED`);
      expect(bed?.nominal).toEqual(fit.bed.footprintMm);
      expect(bed?.meshes.some(m=>/koberec|koberca/.test(m.name))).toBe(false);
    }
    expect(PLAN_ITEMS.filter(i=>i.id.startsWith('C-BEDROOM-110-LIGHT'))).toHaveLength(3);
    const cartons=PLAN_ITEMS.filter(i=>i.name.startsWith('kartónová krabica'));
    expect(cartons).toHaveLength(4);
    expect(cartons.every(i=>i.rect.x1-i.rect.x0<600)).toBe(true);
    expect(cartons.every(i=>i.meshes.length===2)).toBe(true);
    expect(PLAN_ITEMS.filter(i=>i.name==='Práčka')).toHaveLength(1);
    expect(PLAN_ITEMS.filter(i=>i.name==='Sušička')).toHaveLength(1);
    expect(PLAN_ITEMS.filter(i=>i.id.startsWith('C-BOY-109-rug-play'))).toHaveLength(1);
    expect(PLAN_ITEM_BY_ID.get('kitchen-back')?.nominal).toEqual(KITCHEN_DESIGN.backWorktopRectMm);
  });
  it('includes terrace furniture in its actual coordinate frame and correct parked car direction',()=>{
    const terrace=PLAN_ITEMS.filter(i=>i.roomId==='EXTERIOR');
    expect(terrace).toHaveLength(6);
    expect(terrace.filter(i=>i.name.startsWith('Terasová stolička'))).toHaveLength(2);
    expect(terrace.every(i=>i.rect.y0>11200)).toBe(true);
    const car=PLAN_ITEM_BY_ID.get('vehicle')!;
    const rear=car.meshes.find(m=>m.name==='Superb Combi IV · superb-rear-wordmark')!;
    expect(rear.rect.y1).toBeLessThan(4000);
    expect(car.rect.y1-car.rect.y0).toBeGreaterThan(4800);
  });
  it('finds furniture by room number and Slovak names without accents',()=>{
    expect(searchPlanItems('1.04','', 'all').some(i=>i.id===`${OFFICE_FITOUT.id}-DESK`)).toBe(true);
    expect(searchPlanItems('pracka','', 'all').some(i=>i.name==='Práčka')).toBe(true);
    expect(searchPlanItems('stolicka','EXTERIOR','all')).toHaveLength(2);
    expect(searchPlanItems('zzzz','', 'all')).toHaveLength(0);
  });
  it('documents the single girl-room double window and keeps its physical parts clear of furniture',()=>{
    const ids=['FRONT-GIRL-BED','FRONT-04','FRONT-05'];
    const windows=PLAN_ITEMS.filter(item=>item.category==='openings'&&ids.some(id=>item.id.includes(id)));
    expect(windows).toHaveLength(1);
    expect(windows.every(item=>item.roomId==='ROOM-1-08'&&item.note&&item.opening)).toBe(true);
    const furniture=PLAN_ITEMS.filter(item=>item.roomId==='ROOM-1-08'&&item.id.startsWith('C-GIRL-108')).flatMap(item=>item.meshes);
    for(const w of windows.flatMap(item=>item.meshes))for(const f of furniture){
      const overlap=[Math.min(w.rect.x1,f.rect.x1)-Math.max(w.rect.x0,f.rect.x0),Math.min(w.rect.y1,f.rect.y1)-Math.max(w.rect.y0,f.rect.y0),Math.min(w.z1,f.z1)-Math.max(w.z0,f.z0)];
      expect(overlap.every(d=>d>1),`${w.name} versus ${f.name}`).toBe(false);
    }
  });
  it('keeps pan/zoom geometry and fitting correct on wide and portrait canvases',()=>{
    for(const aspect of [.5,1,2.5]){
      const view=fitPlanRect(PLAN_FULL_BOUNDS,aspect,500);
      expect(view.width/view.height).toBeCloseTo(aspect);
      expect(view.x).toBeLessThan(PLAN_FULL_BOUNDS.x0);
      expect(view.x+view.width).toBeGreaterThan(PLAN_FULL_BOUNDS.x1);
      expect(view.y).toBeLessThan(-PLAN_FULL_BOUNDS.y1);
      expect(view.y+view.height).toBeGreaterThan(-PLAN_FULL_BOUNDS.y0);
      const anchor={x:view.x+view.width*.23,y:view.y+view.height*.61};
      const zoomed=zoomPlanAt(view,.5,anchor);
      expect((anchor.x-zoomed.x)/zoomed.width).toBeCloseTo(.23);
      expect((anchor.y-zoomed.y)/zoomed.height).toBeCloseTo(.61);
      expect(zoomPlanAt(zoomed,2,anchor)).toEqual(view);
    }
    expect(hull([[0,0],[2,0],[1,1],[2,2],[0,2],[0,0]])).toEqual([[0,0],[2,0],[2,2],[0,2]]);
  });
});
