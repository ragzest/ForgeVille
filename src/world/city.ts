import type { BoxGeometry } from 'three';
import { pavementRects, roadRects, type Rect } from './streets.ts';

/** Metres per facade texture repeat: one window bay wide, one storey tall. */
export const BAY = 3;
export const STOREY = 3.5;

/** Box UVs in metres of facade, so every tower shows windows at the same scale. Roofs get plain wall. */
export function facadeUvs(box: BoxGeometry, w: number, h: number, d: number): void {
  const uv = box.getAttribute('uv');
  // BoxGeometry faces, 4 vertices each: +x, -x, +y, -y, +z, -z.
  const sizes: [number, number][] = [
    [d / BAY, h / STOREY],
    [d / BAY, h / STOREY],
    [0, 0],
    [0, 0],
    [w / BAY, h / STOREY],
    [w / BAY, h / STOREY],
  ];
  sizes.forEach(([su, sv], face) => {
    for (let k = 0; k < 4; k++) {
      const i = face * 4 + k;
      uv.setXY(i, su === 0 ? 0.02 : uv.getX(i) * su, sv === 0 ? 0.02 : uv.getY(i) * sv);
    }
  });
}

export interface Tower {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
}

const hash = (n: number) => {
  const x = Math.sin(n * 91.345 + 7.13) * 43758.5453;
  return x - Math.floor(x);
};

/** A tower's footprint on the ground plane. */
export function towerRect(t: Tower): Rect {
  return { minX: t.x - t.w / 2, maxX: t.x + t.w / 2, minZ: t.z - t.d / 2, maxZ: t.z + t.d / 2 };
}

const overlaps = (a: Rect, b: Rect, gap: number) => a.minX < b.maxX + gap && b.minX < a.maxX + gap && a.minZ < b.maxZ + gap && b.minZ < a.maxZ + gap;

/**
 * Towers on city lots round the block: square to the streets, never on a
 * road or pavement, and never touching each other. Deterministic: candidates
 * come from a fixed hash, and the first `count` that fit are kept.
 */
export function towerLots(count = 46): Tower[] {
  const streets = [...roadRects(), ...pavementRects()];
  const towers: Tower[] = [];
  for (let i = 0; towers.length < count && i < 2000; i++) {
    const a = hash(i + 900) * Math.PI * 2;
    const r = 46 + hash(i + 100) * 54;
    const tower: Tower = {
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      h: Math.round((8 + hash(i + 200) * 34) / STOREY) * STOREY,
      w: 6 + Math.round(hash(i + 400) * 3) * BAY,
      d: 6 + Math.round(hash(i + 500) * 3) * BAY,
    };
    const rect = towerRect(tower);
    if (streets.some((s) => overlaps(rect, s, 1))) continue;
    if (towers.some((t) => overlaps(rect, towerRect(t), 3))) continue;
    towers.push(tower);
  }
  return towers;
}
