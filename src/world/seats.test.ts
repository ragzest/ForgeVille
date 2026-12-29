import { describe, expect, it } from 'vitest';
import { DECOR_FOOTPRINTS, FLOOR, LANDMARKS, playerColliders, type Footprint } from './layout.ts';
import { SEATS } from './seats.ts';
import { GAME_SPOTS } from '../games/catalog.ts';

const inside = (p: { x: number; z: number }, b: { minX: number; maxX: number; minZ: number; maxZ: number }) =>
  p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ;

const rect = (f: Footprint) => ({
  minX: f.center.x - f.width / 2,
  maxX: f.center.x + f.width / 2,
  minZ: f.center.z - f.depth / 2,
  maxZ: f.center.z + f.depth / 2,
});
const overlaps = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>) => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

describe('seats outside the workstations', () => {
  it('have unique ids', () => {
    expect(new Set(SEATS.map((s) => s.id)).size).toBe(SEATS.length);
  });

  it('stand on the floor, with a standing approach clear of every collider', () => {
    const colliders = playerColliders();
    for (const seat of SEATS) {
      for (const p of [seat.position, seat.approach]) {
        expect(Math.abs(p.x)).toBeLessThan(FLOOR.width / 2);
        expect(Math.abs(p.z)).toBeLessThan(FLOOR.depth / 2);
      }
      expect(colliders.some((b) => inside(seat.approach, b)), seat.id).toBe(false);
      // Within reach: an agent steps from the approach onto the seat.
      expect(Math.hypot(seat.approach.x - seat.position.x, seat.approach.z - seat.position.z), seat.id).toBeLessThan(2.2);
    }
  });

  it('face their table or the room, not a wall', () => {
    for (const seat of SEATS) {
      const ahead = { x: seat.position.x - Math.sin(seat.yaw) * 1.2, z: seat.position.z - Math.cos(seat.yaw) * 1.2 };
      expect(Math.abs(ahead.x), seat.id).toBeLessThan(FLOOR.width / 2);
      expect(Math.abs(ahead.z), seat.id).toBeLessThan(FLOOR.depth / 2);
    }
  });

  it('keep the cafe and reception seating clear of the games and landmarks', () => {
    const { cafeWest, cafeEast, receptionSeating } = DECOR_FOOTPRINTS;
    for (const f of [cafeWest, cafeEast, receptionSeating]) {
      for (const g of GAME_SPOTS) expect(overlaps(rect(f), rect(g.footprint)), g.id).toBe(false);
      for (const l of LANDMARKS) expect(overlaps(rect(f), rect(l.footprint)), l.id).toBe(false);
    }
  });
});
