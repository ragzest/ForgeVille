import { describe, expect, it } from 'vitest';
import { playerColliders, type Point2 } from '../layout.ts';
import type { Box2 } from '../player/movement.ts';
import { alongPath, pathLength } from './errands.ts';
import { CLEARANCE, findRoute } from './routes.ts';

const inside = (p: Point2, b: Box2) => p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ;

describe('routes round the furniture', () => {
  it('goes round a new piece of furniture dropped in the way, keeping clear of it', () => {
    const from = { x: -1.5, z: 2.3 };
    const to = { x: 4.5, z: 2.3 };
    const sofa: Box2 = { minX: 0.5, maxX: 2.5, minZ: 1.8, maxZ: 2.8 };
    const boxes = [...playerColliders(), sofa];
    const route = findRoute(from, to, boxes);
    expect(route).not.toBeNull();
    if (!route) return;
    const length = pathLength(route);
    for (let d = 0; d <= length; d += 0.05) {
      const p = alongPath(route, d).position;
      expect(inside(p, { minX: sofa.minX - CLEARANCE + 0.05, maxX: sofa.maxX + CLEARANCE - 0.05, minZ: sofa.minZ - CLEARANCE + 0.05, maxZ: sofa.maxZ + CLEARANCE - 0.05 })).toBe(false);
    }
    // A detour, not a tour of the office.
    expect(length).toBeLessThan(Math.hypot(to.x - from.x, to.z - from.z) * 1.6);
  });

  it('pulls routes straight: an open stretch is a single line', () => {
    const route = findRoute({ x: -2, z: 2.3 }, { x: 2, z: 2.3 }, []);
    expect(route).toEqual([
      { x: -2, z: 2.3 },
      { x: 2, z: 2.3 },
    ]);
  });

  it('is quick enough to plan every route in a floor at once', () => {
    const boxes = [...playerColliders(), { minX: 0, maxX: 0.1, minZ: 0, maxZ: 0.1 }];
    const started = performance.now();
    for (let i = 0; i < 20; i++) findRoute({ x: -6 + i * 0.5, z: 2.3 }, { x: 4, z: -5.7 }, boxes);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
