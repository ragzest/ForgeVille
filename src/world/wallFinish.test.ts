import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { FINISH_DEPTH, finishParts, type WallBox } from './wallFinish.ts';

const box: WallBox = (along, y, out, size) => ({ position: [along, y, out], scale: size });
const m = { slat: new MeshBasicMaterial(), backing: new MeshBasicMaterial(), felt: new MeshBasicMaterial(), feltAlt: new MeshBasicMaterial() };

describe('wall finishes', () => {
  it('slats fill each stretch and stay within it', () => {
    const parts = finishParts('west', [[-3, 1]], m, box);
    const slats = parts.filter((p) => p.material === m.slat);
    expect(slats.length).toBeGreaterThan(40);
    for (const p of slats) {
      expect(p.position?.[0]).toBeGreaterThanOrEqual(-3);
      expect(p.position?.[0]).toBeLessThanOrEqual(1);
    }
  });

  it('stand no further off the wall than wall art is deep', () => {
    const parts = [...finishParts('west', [[0, 2]], m, box), ...finishParts('east', [[0, 4]], m, box)];
    for (const p of parts) expect((p.position?.[2] ?? 0) + (p.scale?.[2] ?? 0) / 2).toBeLessThanOrEqual(FINISH_DEPTH + 1e-9);
  });

  it('leaves painted walls bare', () => {
    expect(finishParts('north', [[0, 5]], m, box)).toEqual([]);
    expect(finishParts('south', [[0, 5]], m, box)).toEqual([]);
  });
});
