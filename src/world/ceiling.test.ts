import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { ceilingParts, grilleSpots, pendantParts, recessedLamps, sprinklerSpots } from './ceiling.ts';
import { CEILING_LAMPS, DESK_SLOTS, FLOOR } from './layout.ts';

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

describe('desk pendants', () => {
  it('hang one bar, one lit strip, and two cables over each desk', () => {
    const body = new MeshBasicMaterial();
    const diffuser = new MeshBasicMaterial();
    const parts = pendantParts({ body, cable: body, diffuser }, DESK_SLOTS);
    expect(parts.filter((p) => p.material === diffuser)).toHaveLength(DESK_SLOTS.length);
    expect(parts).toHaveLength(DESK_SLOTS.length * 4);
  });

  it('replace the recessed panels right above a desk, and only those', () => {
    const kept = recessedLamps(DESK_SLOTS);
    expect(kept.length).toBeLessThan(CEILING_LAMPS.length);
    expect(kept.every((l) => DESK_SLOTS.every((d) => Math.abs(d.x - l.x) >= 1 || Math.abs(d.z - l.z) >= 0.8))).toBe(true);
  });
});
