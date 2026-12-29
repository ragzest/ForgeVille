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
export function ceilingParts(m: CeilingMaterials, lamps: readonly Point2[] = CEILING_LAMPS, panels: readonly Point2[] = lamps): Part[] {
  const y = WALL.height;
  const fixtures: Part[] = [];
  for (const l of panels) {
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

/** A linear pendant over each desk: a slim black bar on two cables, lit underneath. */
export const PENDANT = { length: 1.4, width: 0.05, height: 0.06, drop: 0.75 } as const;

/** Recessed panels that would sit right above a pendant give way to it. */
export function recessedLamps(desks: readonly Point2[], lamps: readonly Point2[] = CEILING_LAMPS): Point2[] {
  return lamps.filter((l) => !desks.some((d) => Math.abs(d.x - l.x) < 1 && Math.abs(d.z - l.z) < 0.8));
}

export interface PendantMaterials {
  readonly body: Material;
  readonly cable: Material;
  readonly diffuser: Material;
}

/** Pendant parts over desks at `desks` (desk-top centres). */
export function pendantParts(m: PendantMaterials, desks: readonly Point2[]): Part[] {
  const y = WALL.height - PENDANT.drop;
  const cableLength = PENDANT.drop - PENDANT.height / 2;
  return desks.flatMap((d): Part[] => [
    { material: m.body, position: [d.x, y, d.z], scale: [PENDANT.length, PENDANT.height, PENDANT.width], castShadow: false },
    { geometry: 'plane', material: m.diffuser, position: [d.x, y - PENDANT.height / 2 - 0.001, d.z], rotation: [Math.PI / 2, 0, 0], scale: [PENDANT.length - 0.04, PENDANT.width - 0.016, 1], castShadow: false },
    ...[-1, 1].map((side): Part => ({
      geometry: 'cylinder',
      material: m.cable,
      position: [d.x + side * (PENDANT.length / 2 - 0.15), y + PENDANT.height / 2 + cableLength / 2, d.z],
      scale: [0.008, cableLength, 0.008],
      castShadow: false,
    })),
  ]);
}

/** White bulkhead round the egg-crate ceiling: its width off the wall and the drop it hangs down, metres. */
export const BULKHEAD = { width: 0.7, drop: 0.14 } as const;
