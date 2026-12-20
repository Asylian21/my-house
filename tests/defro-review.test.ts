import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTIVE_DESIGN, designHref } from '../lib/twin-design-selection';
import { HEATING_MODELS, heatingModelFor } from '../lib/technical-design';
import { PLAN_ITEMS_ALL } from '../lib/plan-documentation';
import { defroStudy as d, hidesPlant, supplierPdf } from '../lib/archive/defro-review';

const {room,inside,door,exterior,plant,tank,dhw,k2,clearances:g}=d;
const {body,hopper,burner,assembly}=plant;
const main=HEATING_MODELS['B-wall'];
const archive='/archiv/podorys/technicka/defro';
const file=(path:string)=>readFileSync(new URL('../'+path,import.meta.url));
const sheet=(n:number)=>file('public'+supplierPdf.replace('.pdf','-'+n+'.svg')).toString();

describe('TM-01 · separate 2D copy for the supplier',()=>{
  it('only replaces the plant in room 1.07 and leaves the C/B/B choice intact',()=>{
    expect(heatingModelFor(ACTIVE_DESIGN.heatingLayout)).toBe('B-wall');
    expect(designHref('/podorys')).toBe('/podorys?variant=c&heating=b&living=b');
    expect(main.accumulator.centerMm).toEqual({x:25560,y:10135});
    expect(main.boiler.body.footprintMm).toMatchObject({x0:26694,x1:27350,y0:8227,y1:8715});
    expect(main.equipment?.dhw.centerYmm).toBe(8471);
    expect(file('app/archiv/page.tsx').toString()).toContain(archive);
    const removed=PLAN_ITEMS_ALL.filter(hidesPlant).map(item=>item.id);
    expect(removed).toHaveLength(10);
    expect(removed).toContain('TECHNICAL-SERVICE-DHW');
    expect(removed.filter(id=>id.startsWith(main.id+'-'))).toHaveLength(9);
    expect(removed.some(id=>id.includes('OUTDOOR')||id.includes('EAST-03'))).toBe(false);
  });

  it('closes the room dimensions and both door chains exactly',()=>{
    expect([room.x1-room.x0,room.y1-room.y0,d.height]).toEqual([2619,2711,2600]);
    expect(d.area).toBeCloseTo(7.100109,6);
    expect([inside.x1-inside.x0,inside.y1-inside.y0]).toEqual([2599,2691]);
    expect([door.startMm-room.x0,door.widthMm,room.x1-door.startMm-door.widthMm]).toEqual([1190,800,629]);
    expect([exterior.startYmm-room.y0,exterior.widthMm,room.y1-exterior.startYmm-exterior.widthMm]).toEqual([1499,900,312]);
    expect(d.doorHinge).toEqual({x:26821,y:11046});
    expect([door.leafWidthMm,door.heightMm,d.code,exterior.heightMm]).toEqual([700,2100,'D3',2250]);
    expect(g.westTank+tank.cz.J+g.tankToHopper+plant.cz.B+g.hopperBody+plant.cz.A+g.east).toBe(2599);
    expect(g.southTank+tank.cz.J+g.tankToDhw+dhw.width+g.hotWaterToNorth).toBe(2691);
  });

  it('keeps the doors, boiler, burner, hopper and both water vessels in the requested orientation',()=>{
    expect(burner.y0).toBe(body.y1);
    expect([hopper.x1,body.x0,body.x1]).toEqual([26814,26900,27388]);
    expect([assembly.x1-assembly.x0,assembly.y1-assembly.y0]).toEqual([plant.cz.C,plant.cz.L]);
    expect([tank.x-inside.x0,tank.y-inside.y0,dhw.centerY-inside.y0]).toEqual([549,579,1779]);
    expect(dhw.box.x0).toBe(inside.x0);
    expect(tank.ports.map(port=>port.angle)).toEqual([15,105]);
    expect(tank.ports.every(port=>port.end.y>tank.y && port.end.x<hopper.x0)).toBe(true);
    expect([g.westTank,g.southTank,g.tankToDhw,g.tankToHopper,g.portToHeater,g.portToHopper]).toEqual([70,100,461,271,303,113]);
    expect([g.rear,g.east,g.bodyToNorth,g.burnerToNorth,g.feedToNorth,g.atD3]).toEqual([329,112,1706,1277,1205,3]);
    expect([g.serviceGap,g.bareDeficit,g.frameWithoutLeaf,d.frame.clearWidthMm]).toEqual([266,97,744,648]);
  });

  it('distinguishes the kitchen exhaust from K2 and the axis difference from pipe length',()=>{
    expect(k2.center.x).toBe((body.x0+body.x1)/2);
    expect(k2.center.y).toBe(body.y0-k2.projection-k2.elbowRadius);
    expect(k2.stack.centerMm.y).toBe(k2.center.y);
    expect([k2.diameter,k2.diameterStack,k2.axes,k2.shift,k2.outlet]).toEqual([159,230,1171,-370,1014]);
    expect([g.elbowWall,g.shellToFacade,g.stackToDoor]).toEqual([10.5,160,1284]);
    expect(d.hood.axisMm[4][1]-d.hood.terminalWidthMm/2-exterior.startYmm-exterior.widthMm).toBe(26);
  });

  it('publishes the Czech catalogue notation and keeps the Polish manual values distinct',()=>{
    expect(Object.values(tank.cz)).toEqual([149,728,1222,1691,2106,332,798,1265,1731,958,745]);
    expect([tank.pl.A,tank.pl.B,tank.pl.J,tank.pl.K,tank.pl.L]).toEqual([137,372,2106,745,958]);
    expect(Object.values(plant.cz)).toEqual([488,614,1188,1566,1213,1389,1391,964,159,656,429,1224,1296,175,160,373,386]);
    for(const id of [tank.orderCode,plant.orderCode,dhw.code])expect(sheet(1)).toContain(id);
    for(const [letter,mm] of Object.entries(tank.cz)){
      expect(sheet(2)).toContain('>'+letter+'<');
      expect(sheet(2)).toContain('>'+mm+'<');
    }
    for(const letter of Object.keys(plant.cz)) expect(sheet(3)).toContain('>'+letter+'<');
    expect(sheet(4)).toContain('10,5 mm');
    expect(sheet(5)).toContain('Ø745');
    expect(sheet(6)).toContain('Stanovisko dodavatele');
    const pdf=file('public'+supplierPdf).toString('latin1');
    expect(pdf).toMatch(/^%PDF-/);
    expect(pdf).toContain('/AcroForm');
    expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(6);
    const cad=file('public'+supplierPdf.replace('.pdf','.dxf')).toString();
    expect(cad).toContain('$INSUNITS');
    expect(cad.match(/^DIMENSION\r?$/gm)).toHaveLength(26);
    expect(file('public'+supplierPdf.replace('DEFRO-TM-01.pdf','sprievodny-email.txt')).toString()).toContain('TM-01');
  });
});
