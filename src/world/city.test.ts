import { BoxGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { BAY, STOREY, facadeUvs } from './city.ts';

describe('city facades', () => {
  it('map windows in metres, so every tower shows bays of one size', () => {
    const [w, h, d] = [12, 21, 9];
    const box = new BoxGeometry(w, h, d);
    facadeUvs(box, w, h, d);
    const uv = box.getAttribute('uv');
    // Face 4 (+z) spans the width; its far corner sits at (w / BAY, h / STOREY).
    const us = [16, 17, 18, 19].map((i) => uv.getX(i));
    const vs = [16, 17, 18, 19].map((i) => uv.getY(i));
    expect(Math.max(...us)).toBeCloseTo(w / BAY);
    expect(Math.max(...vs)).toBeCloseTo(h / STOREY);
    // Face 0 (+x) spans the depth.
    expect(Math.max(...[0, 1, 2, 3].map((i) => uv.getX(i)))).toBeCloseTo(d / BAY);
  });

  it('give roofs plain wall instead of windows', () => {
    const box = new BoxGeometry(6, 7, 6);
    facadeUvs(box, 6, 7, 6);
    const uv = box.getAttribute('uv');
    for (const i of [8, 9, 10, 11]) {
      expect(uv.getX(i)).toBeCloseTo(0.02);
      expect(uv.getY(i)).toBeCloseTo(0.02);
    }
  });
});

describe('skyline', () => {
  it('adds a taller far ring that keeps clear of the near lots', async () => {
    const { skylineTowers, towerLots, towerRect } = await import('./city.ts');
    const near = towerLots();
    const far = skylineTowers(44, near);
    expect(far.length).toBeGreaterThan(30);
    expect(Math.max(...far.map((t) => t.h))).toBeGreaterThan(Math.max(...near.map((t) => t.h)));
    for (const t of far) {
      const a = towerRect(t);
      for (const n of near) {
        const b = towerRect(n);
        expect(a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ).toBe(false);
      }
    }
  });

  it('gives each tower a shaft, an optional setback, and a plain plant room on top', async () => {
    const { towerLots, towerMasses } = await import('./city.ts');
    towerLots().forEach((t, i) => {
      const masses = towerMasses(t, i);
      const top = masses.filter((m) => !m.plain).reduce((h, m) => Math.max(h, m.y + m.h), 0);
      expect(top).toBeCloseTo(t.h);
      expect(masses.at(-1)?.plain).toBe(true);
      for (const m of masses) expect(m.w).toBeLessThanOrEqual(t.w);
    });
  });
});
