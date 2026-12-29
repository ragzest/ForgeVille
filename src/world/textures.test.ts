import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { ALBEDO_GAIN, SURFACE_SETS, surfaceMaps, tint, tiledTexture } from './textures.ts';
import { FLOOR_THEMES } from '../ui/themes.ts';
import { rugMaterial, themeMaterials } from './materials.ts';

describe('surface textures', () => {
  it('scale each set to real-world size', () => {
    for (const set of Object.values(SURFACE_SETS)) expect(set.size).toBeGreaterThan(0.5);
  });

  it('brighten a tint to make up for the grey detail map', () => {
    expect(tint('#808080').r).toBeCloseTo(new Color('#808080').r * ALBEDO_GAIN);
  });

  it('load nothing in tests, and floors fall back to flat colour', () => {
    expect(tiledTexture(SURFACE_SETS.woodFloor.albedo, 2, 2)).toBeNull();
    expect(surfaceMaps(SURFACE_SETS.carpet, 3, 2)).toEqual({ map: null, normalMap: null, roughnessMap: null });
    const floor = themeMaterials(FLOOR_THEMES.workshop).floor;
    expect(`#${floor.color.getHexString()}`).toBe(FLOOR_THEMES.workshop.scene.floor);
  });

  it('lays concrete on the Ember Forge and wood elsewhere', () => {
    expect(FLOOR_THEMES['ember-forge'].flooring).toBe('concrete');
    expect(FLOOR_THEMES.workshop.flooring).toBe('wood');
  });

  it('caches one rug material per floor and size', () => {
    const a = rugMaterial(FLOOR_THEMES.workshop, 3, 2);
    expect(rugMaterial(FLOOR_THEMES.workshop, 3, 2)).toBe(a);
    expect(rugMaterial(FLOOR_THEMES.greenhouse, 3, 2)).not.toBe(a);
  });
});
