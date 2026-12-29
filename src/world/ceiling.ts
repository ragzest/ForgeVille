import type { Material } from 'three';
import type { Part } from './instancing.ts';
import { CEILING_LAMPS, FLOOR, WALL, type Point2 } from './layout.ts';

/**
 * What hangs in a suspended ceiling: recessed 600 × 1200 LED panels in an
 * aluminium bezel, sprinkler heads on a 3 m grid, and a few square return-air
 * grilles. All of it is static, so it merges into a handful of meshes.
 */

/** Standard recessed LED panel, metres (along x, along z). */
export const LAMP_PANEL = { width: 1.2, depth: 0.6 } as const;
/** The lit diffuser sits just below its bezel, so it reads as a lit sheet in a frame. */
export const PANEL_Y = WALL.height - 0.02;
const BEZEL = 0.035;
/** How far the bezel hangs below the tiles. */
const BEZEL_DROP = 0.03;
const SPRINKLER_STEP = 3;
const GRILLE_STEP = 6;
const GRILLE = 0.6;
/** Nothing else goes this close to a lamp's centre. */
const LAMP_CLEARANCE = 1.1;

const nearLamp = (p: Point2, lamps: readonly Point2[]) => lamps.some((l) => Math.hypot(l.x - p.x, l.z - p.z) < LAMP_CLEARANCE);

/** Points on a grid of `step` across the floor, inset half a step from the walls. */
function grid(step: number, offset = 0): Point2[] {
  const points: Point2[] = [];
  const nx = Math.floor(FLOOR.width / step);
  const nz = Math.floor(FLOOR.depth / step);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      points.push({ x: -FLOOR.width / 2 + step * (i + 0.5) + offset, z: -FLOOR.depth / 2 + step * (j + 0.5) + offset });
    }
  }
  return points;
}

/** Where sprinkler heads go: a 3 m grid, clear of the lamps. */
export function sprinklerSpots(lamps: readonly Point2[] = CEILING_LAMPS): Point2[] {
  return grid(SPRINKLER_STEP).filter((p) => !nearLamp(p, lamps));
}

/** Where return-air grilles go: a 6 m grid set off the sprinklers, clear of the lamps. */
export function grilleSpots(lamps: readonly Point2[] = CEILING_LAMPS): Point2[] {
  return grid(GRILLE_STEP, 0.9).filter((p) => !nearLamp(p, lamps) && Math.abs(p.x) < FLOOR.width / 2 - 0.5 && Math.abs(p.z) < FLOOR.depth / 2 - 0.5);
}

export interface CeilingMaterials {
  readonly bezel: Material;
  readonly chrome: Material;
  readonly grille: Material;
}

/** The ceiling's fixtures (not the lit diffusers) as parts, ready to merge. None casts a shadow. */
export function ceilingParts(m: CeilingMaterials, lamps: readonly Point2[] = CEILING_LAMPS): Part[] {
  const y = WALL.height;
  const fixtures: Part[] = [];
  for (const l of lamps) {
    // A frame of four slim bars round the diffuser.
    const w = LAMP_PANEL.width + BEZEL * 2;
    const d = LAMP_PANEL.depth;
    for (const side of [-1, 1]) {
      fixtures.push({ geometry: 'box', material: m.bezel, position: [l.x, y - BEZEL_DROP / 2, l.z + side * (d / 2 + BEZEL / 2)], scale: [w, BEZEL_DROP, BEZEL], castShadow: false });
      fixtures.push({ geometry: 'box', material: m.bezel, position: [l.x + side * (LAMP_PANEL.width / 2 + BEZEL / 2), y - BEZEL_DROP / 2, l.z], scale: [BEZEL, BEZEL_DROP, d], castShadow: false });
    }
  }
  for (const s of sprinklerSpots(lamps)) {
    fixtures.push({ geometry: 'cylinder', material: m.chrome, position: [s.x, y - 0.006, s.z], scale: [0.07, 0.012, 0.07], castShadow: false });
    fixtures.push({ geometry: 'cylinder', material: m.chrome, position: [s.x, y - 0.035, s.z], scale: [0.025, 0.05, 0.025], castShadow: false });
  }
  for (const g of grilleSpots(lamps)) {
    fixtures.push({ geometry: 'box', material: m.grille, position: [g.x, y - 0.008, g.z], scale: [GRILLE, 0.016, GRILLE], castShadow: false });
  }
  return fixtures;
}
