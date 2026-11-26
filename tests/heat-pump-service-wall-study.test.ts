import { describe, expect, it } from 'vitest';
import { COURTYARD_STUDY as courtyard } from '../lib/archive/heat-pump-courtyard-study';
import { COMPACT_SERVICE_WALL_STUDY as compact, SERVICE_WALL_STUDY as study } from '../lib/archive/heat-pump-service-wall-study';
import { area, rect } from '../lib/floor-plan-concept';
import { OFFICE_FITOUT, type RectMm } from '../lib/twin-interior';

const width = (r: RectMm) => r.x1 - r.x0;
const depth = (r: RectMm) => r.y1 - r.y0;
const overlaps = (a: RectMm, b: RectMm) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const contains = (a: RectMm, b: RectMm) => a.x0 <= b.x0 && b.x1 <= a.x1 && a.y0 <= b.y0 && b.y1 <= a.y1;
const newWalls = [...study.hallPartitions, ...study.officePartitions, ...study.partitions];

describe('heat pump with a continuous office wall and bathroom fixtures on the WC and plant walls', () => {
  it('fills the entire former return down to the 59 mm office jamb and preserves both enlarged rooms', () => {
    const { officeExtension, officeJamb } = study;
    const [wall] = study.officePartitions;
    const [bathFloor] = study.bathRects;
    expect(study.officePartitions).toHaveLength(1);
    expect([width(officeExtension), depth(officeExtension)]).toEqual([4668, 710]);
    expect(width(officeJamb)).toBe(59);
    expect(officeJamb.x0).toBe(study.bathDoor.wallSpanMm[1]);
    expect(officeJamb.x1).toBe(officeExtension.x0);
    expect([officeJamb.y0, officeJamb.y1]).toEqual([officeExtension.y0, officeExtension.y1]);
    expect(study.hallPartitions).toContain(officeJamb);
    expect(wall).toEqual(rect(officeJamb.x0, officeExtension.y1, officeExtension.x1, officeExtension.y1 + 187.5));
    expect([bathFloor.x0, bathFloor.x1, bathFloor.y0]).toEqual([wall.x0, wall.x1, wall.y1]);
    expect(study.meshOffsetsY.get(`${OFFICE_FITOUT.id}-WHITEBOARD`)).toBe(710);
    const office = study.rooms.find(r => r.number === '1.04')!;
    expect(office.rectsMm.at(-1)).toBe(officeExtension);
    expect([office.area, study.rooms.find(r => r.number === '1.05')!.area].map(n => n.toFixed(2))).toEqual(['15.45', '9.15']);
    for (const room of study.rooms.filter(r => ['1.04', '1.05', '1.06', '1.07'].includes(r.number))) {
      const otherFloors = study.rooms.filter(other => other !== room).flatMap(other => other.rectsMm);
      room.rectsMm.forEach((floor, index) => {
        expect([...otherFloors, ...room.rectsMm.slice(index + 1), ...newWalls].some(r => overlaps(r, floor))).toBe(false);
      });
    }
    expect(newWalls.some((wall, index) => newWalls.slice(index + 1).some(other => overlaps(wall, other)))).toBe(false);
  });

  it('puts the vanity and tower at their service walls with independent standing and loading envelopes', () => {
    const { basin, occupiedBasinMm: person, laundry, laundryLoadingMm: loading, routeMm: path } = study;
    const [wcWall, techWall] = study.partitions;
    expect([width(basin), depth(basin), basin.y1]).toEqual([1100, 450, wcWall.y0]);
    expect([width(person), depth(person), person.y1]).toEqual([700, 650, basin.y0]);
    expect([width(laundry), depth(laundry), laundry.y1]).toEqual([700, 680, techWall.y0]);
    expect([width(loading), depth(loading), loading.x1]).toEqual([800, 680, laundry.x0]);
    expect([loading.x0 - person.x1, person.y0 - path.y1, loading.y0 - path.y1]).toEqual([450, 40, 100]);
    const use = [basin, person, laundry, loading, study.towelRail];
    use.forEach((fixture, index) => {
      expect([...use.slice(index + 1), path, ...newWalls].some(r => overlaps(fixture, r))).toBe(false);
      // The vanity crosses the seam between the two adjoining floor rectangles.
      const footprint = study.bathRects.filter(r => overlaps(fixture, r)).map(r => rect(
        Math.max(r.x0, fixture.x0), Math.max(r.y0, fixture.y0), Math.min(r.x1, fixture.x1), Math.min(r.y1, fixture.y1),
      ));
      expect(area(footprint)).toBeCloseTo(area([fixture]), 8);
    });
  });

  it('connects the open slider to the window shower and keeps both door positions clear of the new wall', () => {
    const { bathDoor: door, routeMm: path, shower, showerEntryMm: entry, closedLeafMm, parkedLeafMm } = study;
    const [mainBath] = study.bathRects;
    const roughEnd = door.startMm + door.widthMm;
    const clearStart = door.startMm + door.frameInsetMm;
    const clearEnd = roughEnd - door.frameInsetMm;
    expect(door.startMm - mainBath.y0).toBe(30);
    expect([clearStart, clearEnd, clearEnd - clearStart]).toEqual([7317, 8317, 1000]);
    expect([path.y0 - clearStart, depth(path), clearEnd - path.y1]).toEqual([25, 950, 25]);
    expect([entry.x0, entry.y0, depth(entry), entry.y1 + study.showerScreenMm]).toEqual([shower.x0, shower.y0, 1055, shower.y1]);
    expect(entry.y0 <= path.y0 && path.y1 <= entry.y1 && path.x1 > shower.x0).toBe(true);
    expect(contains(mainBath, path)).toBe(true);
    expect(width(shower)).toBe(1219);
    expect(closedLeafMm.y0 - mainBath.y0).toBe(15);
    expect(parkedLeafMm.y0).toBe(roughEnd);
    expect(parkedLeafMm.y1).toBeLessThan(study.wcDoor.startMm);
    const travel = { ...closedLeafMm, y1: parkedLeafMm.y1 };
    expect([study.basin, study.occupiedBasinMm, study.laundry, study.laundryLoadingMm, study.towelRail, ...newWalls]
      .some(r => overlaps(r, travel))).toBe(false);
    expect(overlaps(path, parkedLeafMm)).toBe(false);
    expect([study.wcDoor, study.techDoor, study.dhw, study.equipment]).toEqual([courtyard.wcDoor, courtyard.techDoor, courtyard.dhw, courtyard.equipment]);
    expect(study.meshOffsetsY.get('Bočná výplň otvoru EAST-02')).toBe(courtyard.meshOffsetsY.get('Bočná výplň otvoru EAST-02'));
  });

  it('adds 180 mm across the full office width and retains the new jamb and acoustic wall alignment', () => {
    const [wall] = compact.officePartitions;
    const { officeExtension, officeJamb } = compact;
    expect([width(officeExtension), depth(officeExtension), depth(officeExtension) - depth(study.officeExtension)]).toEqual([4668, 890, 180]);
    expect([width(officeJamb), officeJamb.x1, officeJamb.y1]).toEqual([59, officeExtension.x0, wall.y0]);
    expect([wall.y0, wall.y1, compact.bathRects[0].y0]).toEqual([7254.5, 7442, 7442]);
    expect(compact.hallPartitions).toContain(officeJamb);
    expect(compact.meshOffsetsY.get(`${OFFICE_FITOUT.id}-WHITEBOARD`)).toBe(890);
    expect(['1.04', '1.05'].map(number => compact.rooms.find(room => room.number === number)!.area.toFixed(2))).toEqual(['16.29', '8.30']);
    expect(compact.areas.map(row => row.original)).toEqual(study.areas.map(row => row.proposed));
    for (const number of ['1.06', '1.07']) {
      expect(compact.rooms.find(room => room.number === number)).toBe(study.rooms.find(room => room.number === number));
    }
    expect(compact.wcDoor).toBe(study.wcDoor);
    expect(compact.techDoor).toBe(study.techDoor);
  });

  it('passes an 800 mm strip through both 900 mm openings during simultaneous vanity and washer use', () => {
    const { routeMm: path, showerEntryMm: entry, bathDoor: door } = compact;
    const clearStart = door.startMm + door.frameInsetMm;
    const clearEnd = door.startMm + door.widthMm - door.frameInsetMm;
    expect([door.widthMm, door.leafWidthMm, clearStart, clearEnd, compact.bathDoorClearMm]).toEqual([950, 980, 7497, 8397, 900]);
    expect([entry.y0, entry.y1, depth(entry), compact.showerScreenMm]).toEqual([7442, 8342, 900, 730]);
    expect([path.y0, path.y1, depth(path)]).toEqual([7507, 8307, 800]);
    expect(contains(compact.bathRects[0], path)).toBe(true);
    expect(path.x0 === door.wallSpanMm[1] && path.x1 > entry.x0).toBe(true);
    expect(path.y0 >= Math.max(clearStart, entry.y0) && path.y1 <= Math.min(clearEnd, entry.y1)).toBe(true);
    expect([compact.parkedLeafMm.y0, compact.parkedLeafMm.y1]).toEqual([8422, 9402]);
    expect(compact.closedLeafMm.y0 - compact.bathRects[0].y0).toBe(15);
    const walls = [...compact.hallPartitions, ...compact.officePartitions, ...compact.partitions];
    const dryFixtures = [compact.basin, compact.occupiedBasinMm, compact.laundry, compact.laundryLoadingMm, compact.towelRail];
    const travel = { ...compact.closedLeafMm, y1: compact.parkedLeafMm.y1 };
    expect([...walls, ...dryFixtures].some(piece => overlaps(piece, path) || overlaps(piece, travel))).toBe(false);
    expect(overlaps(compact.parkedLeafMm, path)).toBe(false);
    expect([compact.occupiedBasinMm.y0, compact.laundryLoadingMm.y0].map(y => y - compact.bathRects[0].y0)).toEqual([890, 950]);
    expect([compact.occupiedBasinMm.y0 - path.y1, compact.laundryLoadingMm.y0 - path.y1]).toEqual([25, 85]);
  });
});
