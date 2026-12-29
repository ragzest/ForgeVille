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

// ---------------------------------------------------------------------------
// Skyline: facade styles, massing and a tall far ring (style guide v4: a
// convincing city behind the glass, as in the reference photos).

/** Facade styles: dark curtain wall, stone with ribbon windows, blue glass, warm concrete with punched windows. */
export const FACADE_STYLES = 4;

/** One box of a tower, standing on `y`. */
export interface Mass {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  readonly y: number;
  /** Rooftop plant and crowns show plain wall, not windows. */
  readonly plain: boolean;
}

/**
 * A taller ring of towers beyond the near lots, so the horizon reads as a
 * skyline from the rooftop. Deterministic, square to the streets, clear of
 * roads and of each other.
 */
export function skylineTowers(count = 44, near: readonly Tower[] = []): Tower[] {
  const streets = [...roadRects(), ...pavementRects()];
  const towers: Tower[] = [];
  for (let i = 0; towers.length < count && i < 3000; i++) {
    const a = hash(i + 3100) * Math.PI * 2;
    const r = 112 + hash(i + 3200) * 120;
    const tall = hash(i + 3300);
    const tower: Tower = {
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      h: Math.round((34 + tall * tall * 120) / STOREY) * STOREY,
      w: 12 + Math.round(hash(i + 3400) * 5) * BAY,
      d: 12 + Math.round(hash(i + 3500) * 5) * BAY,
    };
    const rect = towerRect(tower);
    if (streets.some((s) => overlaps(rect, s, 1))) continue;
    if ([...near, ...towers].some((t) => overlaps(rect, towerRect(t), 4))) continue;
    towers.push(tower);
  }
  return towers;
}

/** The facade style of the `i`th tower. */
export function towerStyle(i: number): number {
  return Math.floor(hash(i + 4100) * FACADE_STYLES) % FACADE_STYLES;
}

/** A small brightness tint per tower, so no two read as the same box. */
export function towerTint(i: number): number {
  return 0.86 + hash(i + 4200) * 0.26;
}

/**
 * A tower's boxes: the shaft; for taller towers a setback upper part (a
 * slimmer top above about seven tenths of the height); and a plain plant
 * room on the roof.
 */
export function towerMasses(t: Tower, i: number): Mass[] {
  const masses: Mass[] = [];
  const setback = t.h > 28 && hash(i + 4300) > 0.35;
  let top = t.h;
  let w = t.w;
  let d = t.d;
  if (setback) {
    const lower = Math.round((t.h * (0.62 + hash(i + 4400) * 0.16)) / STOREY) * STOREY;
    masses.push({ x: t.x, z: t.z, w, d, h: lower, y: 0, plain: false });
    w = Math.max(BAY * 2, w - BAY * (1 + Math.round(hash(i + 4500)))) ;
    d = Math.max(BAY * 2, d - BAY * (1 + Math.round(hash(i + 4600))));
    masses.push({ x: t.x, z: t.z, w, d, h: t.h - lower, y: lower, plain: false });
  } else {
    masses.push({ x: t.x, z: t.z, w, d, h: t.h, y: 0, plain: false });
  }
  top = t.h;
  masses.push({ x: t.x + (hash(i + 4700) - 0.5) * w * 0.3, z: t.z, w: w * 0.45, d: d * 0.4, h: 2.4 + hash(i + 4800) * 2, y: top, plain: true });
  return masses;
}
