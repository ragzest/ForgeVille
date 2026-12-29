import { describe, expect, it } from 'vitest';
import { DECOR_FOOTPRINTS, DESK_SLOTS, deskFootprint, FLOOR, GLASS_PARTITIONS, LANDMARKS, MIN_AISLE } from './layout.ts';
import { TABLETOP_PLANTS } from './storage.ts';

const { credenza, lockers } = DECOR_FOOTPRINTS;

describe('storage', () => {
  it('keeps a full aisle between the credenza and the desks', () => {
    const southEdge = Math.max(...DESK_SLOTS.map((s) => { const f = deskFootprint(s); return f.center.z + f.depth / 2; }));
    expect(credenza.center.z - credenza.depth / 2 - southEdge).toBeGreaterThanOrEqual(MIN_AISLE);
  });

  it('stands the lockers against the south wall, clear of the status display and the meeting glass', () => {
    expect(lockers.center.z + lockers.depth / 2).toBeLessThanOrEqual(FLOOR.depth / 2);
    const status = LANDMARKS.find((l) => l.id === 'status-display');
    expect(status).toBeDefined();
    if (status) expect(lockers.center.x + lockers.width / 2).toBeLessThan(status.footprint.center.x - status.footprint.width / 2);
    const glass = GLASS_PARTITIONS.find((g) => g.id === 'meeting-east');
    expect(lockers.center.x - lockers.width / 2).toBeGreaterThan(glass?.from.x ?? 0);
  });

  it('puts every tabletop succulent on a surface, not the floor', () => {
    for (const p of TABLETOP_PLANTS) expect(p.y ?? 0).toBeGreaterThan(0.5);
  });
});
