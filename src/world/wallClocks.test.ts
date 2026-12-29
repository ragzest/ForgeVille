import { describe, expect, it } from 'vitest';
import { CLOCKS } from './decor.ts';
import { FLOOR } from './layout.ts';
import { wallClockPlacements } from './wallClocks.ts';

describe('wall clocks', () => {
  it('places one real clock per clock spot, sized to it', () => {
    const clocks = wallClockPlacements();
    expect(clocks).toHaveLength(CLOCKS.length);
    clocks.forEach((c, i) => {
      const spot = CLOCKS[i];
      expect(c.model).toBe('wall_clock');
      expect((c.scale ?? 1) * 0.32).toBeCloseTo(spot?.width ?? 0, 5);
      expect(c.y).toBe(spot?.y);
    });
  });

  it('hangs just inside the room, on its wall', () => {
    for (const c of wallClockPlacements()) {
      const fromWall = Math.min(FLOOR.width / 2 - Math.abs(c.x), FLOOR.depth / 2 - Math.abs(c.z));
      expect(fromWall).toBeGreaterThan(0);
      expect(fromWall).toBeLessThan(0.01);
    }
  });
});
