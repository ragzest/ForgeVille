import { MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { FLOOR_THEMES } from '../ui/themes.ts';
import { COLORS } from '../ui/tokens.ts';
import { FINISHES, GEOMETRIES, MATERIALS, glow, surface, themeMaterials } from './materials.ts';

describe('shared materials', () => {
  it('shades solids physically, with a finish per surface', () => {
    expect(MATERIALS.skin).toBeInstanceOf(MeshStandardMaterial);
    expect(`#${MATERIALS.skin.color.getHexString()}`).toBe(COLORS.skin);
    expect(MATERIALS.metal.metalness).toBe(FINISHES.metal.metalness);
    expect(MATERIALS.metal.roughness).toBeLessThan(surface('#ffffff', 'fabric').roughness);
  });

  it('caches one material per colour and finish', () => {
    expect(surface('#123456')).toBe(surface('#123456'));
    expect(surface('#123456', 'gloss')).not.toBe(surface('#123456'));
    expect(glow('#123456')).toBe(glow('#123456'));
    expect(glow('#123456').toneMapped).toBe(false);
  });

  it('builds each floor theme once, from that theme', () => {
    const workshop = themeMaterials(FLOOR_THEMES.workshop);
    expect(themeMaterials(FLOOR_THEMES.workshop)).toBe(workshop);
    expect(`#${workshop.wall.color.getHexString()}`).toBe(FLOOR_THEMES.workshop.scene.wall);
    expect(`#${workshop.fabric.color.getHexString()}`).toBe(FLOOR_THEMES.workshop.scene.fabric);
    const night = themeMaterials(FLOOR_THEMES['night-studio']);
    expect(night.wall).not.toBe(workshop.wall);
    // Lamp pools glow only where the floor's lamps are on.
    expect(night.lamp).toBeInstanceOf(MeshBasicMaterial);
    expect(night.lampPool.opacity).toBeGreaterThan(0);
    expect(workshop.lampPool.opacity).toBe(0);
  });

  it('is one instance per material and geometry, shared by every importer', async () => {
    const again = await import('./materials.ts');
    expect(again.MATERIALS.skin).toBe(MATERIALS.skin);
    expect(again.GEOMETRIES.box).toBe(GEOMETRIES.box);
  });
});
