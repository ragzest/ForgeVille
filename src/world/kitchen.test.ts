import { describe, expect, it } from 'vitest';
import { COFFEE_SPOT, seatOf } from './characters/errands.ts';
import { findRoute } from './characters/routes.ts';
import { SEATS } from './seats.ts';
import { COUNTER, ISLAND, KITCHEN_SEATS } from './kitchen.ts';
import { DESK_SLOTS, deskFootprint, FLOOR, MIN_AISLE, playerColliders } from './layout.ts';

const inside = (p: { x: number; z: number }, b: { minX: number; maxX: number; minZ: number; maxZ: number }, pad = 0) =>
  p.x > b.minX - pad && p.x < b.maxX + pad && p.z > b.minZ - pad && p.z < b.maxZ + pad;

describe('kitchen', () => {
  it('runs along the south wall, clear of the lift doors and the status display', () => {
    expect(COUNTER.z + COUNTER.depth / 2).toBeLessThanOrEqual(FLOOR.depth / 2);
    expect(COUNTER.minX).toBeGreaterThan(0.3);
    expect(COUNTER.maxX).toBeLessThan(5.2);
  });

  it('leaves a walkway between the island and the counter', () => {
    const gap = COUNTER.z - COUNTER.depth / 2 - (ISLAND.center.z + ISLAND.depth / 2);
    expect(gap).toBeGreaterThanOrEqual(MIN_AISLE);
  });

  it('keeps the island south of the desks and their aisle', () => {
    const southEdge = Math.max(...DESK_SLOTS.map((s) => { const f = deskFootprint(s); return f.center.z + f.depth / 2; }));
    expect(ISLAND.center.z - ISLAND.depth / 2 - 1).toBeGreaterThan(southEdge + MIN_AISLE);
  });

  it('gives every stool a standing approach clear of all colliders', () => {
    const colliders = playerColliders();
    expect(KITCHEN_SEATS).toHaveLength(4);
    for (const seat of KITCHEN_SEATS) {
      expect(colliders.some((b) => inside(seat.approach, b))).toBe(false);
      expect(seat.yaw).toBeCloseTo(Math.PI);
    }
  });

  it('can be walked to from every desk: the coffee spot and every new seat', () => {
    for (const slot of DESK_SLOTS) {
      for (const to of [COFFEE_SPOT, ...SEATS.map((seat) => seat.approach)]) {
        expect(findRoute(seatOf(slot), to), `${String(slot.x)},${String(slot.z)} to ${String(to.x)},${String(to.z)}`).not.toBeNull();
      }
    }
  });
});
