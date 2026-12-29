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
