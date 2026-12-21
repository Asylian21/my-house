import { describe, expect, it } from 'vitest';
import { ARCHIVED_HOUSE_SOURCE_IDS, HOUSE } from '../lib/twin-active-house';
import { LIVING_LAYOUTS, MASONRY_STOVE_B } from '../lib/twin-living-layouts';
import { HOUSE as baseline, SOURCES, findSource } from '../lib/twin-site';

describe('house sources in the technical inspector', () => {
  it('uses the same K1 decision as the active stove and drops superseded removal instructions', () => {
    const records = HOUSE.sourceIds.map(findSource);
    expect(records).toContain(SOURCES.clientKylieGableR25);
    expect(records).not.toContain(SOURCES.clientKylieMasonryR24);
    expect(HOUSE.sourceIds).toContain(MASONRY_STOVE_B.sourceId);
    expect(records).not.toContain(SOURCES.clientFireplaceRevision20260824);
    expect(records).not.toContain(SOURCES.clientFireplacePositionRevision20260825);
    expect(records).not.toContain(SOURCES.clientKylieXtra20261220);
  });

  it('keeps archive A on the historical records and B on the straight flue', () => {
    expect(ARCHIVED_HOUSE_SOURCE_IDS.A).toEqual(baseline.sourceIds);
    expect(ARCHIVED_HOUSE_SOURCE_IDS.A).toContain(SOURCES.clientFireplacePositionRevision20260825.id);
    expect(ARCHIVED_HOUSE_SOURCE_IDS.B).toContain(LIVING_LAYOUTS.B.stove.sourceId);
    expect(ARCHIVED_HOUSE_SOURCE_IDS.B).not.toContain(MASONRY_STOVE_B.sourceId);
  });
});
