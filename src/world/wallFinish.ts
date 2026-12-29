import type { Material } from 'three';
import type { Part } from './instancing.ts';
import { WALL, type WallSide } from './layout.ts';
import type { Vec3 } from './Solid.tsx';

/**
 * Wall finishes, the way a fitted-out office does them: one wall of vertical
 * oak slats on black felt, one of tall acoustic felt panels, a deep accent
 * colour on the lift wall, and plain paint between the windows. Finishes stand
 * at most `FINISH_DEPTH` proud of the wall, so art, clocks, and boards still
 * hang clear of them.
 */

/** Which finish each wall gets. */
export const WALL_FINISH: Readonly<Record<WallSide, 'slats' | 'felt' | 'accent' | 'paint'>> = {
  west: 'slats',
  east: 'felt',
  south: 'accent',
  north: 'paint',
};

/** How far the deepest finish stands off the wall, metres. Wall art is at least 2 cm deep. */
export const FINISH_DEPTH = 0.014;
/** Skirting height; finishes start just above it. */
export const SKIRTING = 0.1;

const SLAT = { width: 0.042, pitch: 0.075, depth: FINISH_DEPTH } as const;
const FELT = { width: 0.6, height: 1.9, gap: 0.02, bottom: 0.8, depth: 0.012 } as const;

export interface FinishMaterials {
  readonly slat: Material;
  readonly backing: Material;
  readonly felt: Material;
  readonly feltAlt: Material;
}

/** A box on a wall: `along` the wall, `y` up, `out` off the inner face, sized (along, height, out). */
export type WallBox = (along: number, y: number, out: number, size: Vec3) => { position: Vec3; scale: Vec3 };

/** Vertical slats across a solid stretch, with felt behind them. */
function slats(m: FinishMaterials, box: WallBox, from: number, to: number): Part[] {
  const height = WALL.height - SKIRTING;
  const y = SKIRTING + height / 2;
  const parts: Part[] = [{ material: m.backing, ...box((from + to) / 2, y, 0.001, [to - from, height, 0.002]), castShadow: false }];
  const count = Math.floor((to - from - SLAT.width) / SLAT.pitch) + 1;
  const start = (from + to) / 2 - ((count - 1) * SLAT.pitch) / 2;
  for (let i = 0; i < count; i++) {
    parts.push({ material: m.slat, ...box(start + i * SLAT.pitch, y, SLAT.depth / 2, [SLAT.width, height, SLAT.depth]), castShadow: false });
  }
  return parts;
}

/** Tall felt panels side by side, centred on the stretch; every fourth in the accent tone. */
function felt(m: FinishMaterials, box: WallBox, from: number, to: number): Part[] {
  const step = FELT.width + FELT.gap;
  const cols = Math.floor((to - from - 0.2 + FELT.gap) / step);
  if (cols < 1) return [];
  const start = (from + to) / 2 - ((cols - 1) * step) / 2;
  return Array.from({ length: cols }, (_, c): Part => ({
    geometry: 'rounded',
    material: c % 4 === 1 ? m.feltAlt : m.felt,
    ...box(start + c * step, FELT.bottom + FELT.height / 2, FELT.depth / 2, [FELT.width, FELT.height, FELT.depth]),
    castShadow: false,
  }));
}

/** The finish parts for one wall's solid stretches. */
export function finishParts(side: WallSide, spans: readonly [number, number][], m: FinishMaterials, box: WallBox): Part[] {
  const kind = WALL_FINISH[side];
  if (kind === 'slats') return spans.flatMap(([from, to]) => slats(m, box, from, to));
  if (kind === 'felt') return spans.flatMap(([from, to]) => felt(m, box, from, to));
  return [];
}
