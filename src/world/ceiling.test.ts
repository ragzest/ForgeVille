import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { ceilingParts, grilleSpots, sprinklerSpots } from './ceiling.ts';
import { CEILING_LAMPS, FLOOR } from './layout.ts';

const inside = (p: { x: number; z: number }) => Math.abs(p.x) < FLOOR.width / 2 && Math.abs(p.z) < FLOOR.depth / 2;
const clearOfLamps = (p: { x: number; z: number }) => CEILING_LAMPS.every((l) => Math.hypot(l.x - p.x, l.z - p.z) >= 1.1);

describe('ceiling fixtures', () => {
  it('puts sprinklers and grilles inside the room, clear of every lamp', () => {
    const spots = [...sprinklerSpots(), ...grilleSpots()];
    expect(sprinklerSpots().length).toBeGreaterThan(10);
    expect(grilleSpots().length).toBeGreaterThan(0);
    expect(spots.every(inside)).toBe(true);
    expect(spots.every(clearOfLamps)).toBe(true);
  });

  it('frames each lamp in four bars, and nothing on the ceiling casts a shadow', () => {
    const m = new MeshBasicMaterial();
    const bezel = new MeshBasicMaterial();
    const parts = ceilingParts({ bezel, chrome: m, grille: m });
    expect(parts.filter((p) => p.material === bezel)).toHaveLength(CEILING_LAMPS.length * 4);
    expect(parts.every((p) => p.castShadow === false)).toBe(true);
  });
});
