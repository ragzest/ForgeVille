import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { assetUrl } from './assets.ts';
import { DECOR_FOOTPRINTS, DESK, DESK_SLOTS, PLANTS, WALL, playerColliders } from './layout.ts';
import { LOUNGE, LOUNGE_RUG, byModel, placementMatrix } from './lounge.ts';
import { isBlocked } from './player/movement.ts';

describe('lounge', () => {
  it('keeps a walking aisle between the sofa and the desks', () => {
    const { lounge } = DECOR_FOOTPRINTS;
    const deskNorth = Math.min(...DESK_SLOTS.map((s) => s.z - DESK.depth / 2));
    expect(deskNorth - (lounge.center.z + lounge.depth / 2)).toBeGreaterThanOrEqual(1.2);
  });

  it('stays clear of the window plants', () => {
    const { lounge } = DECOR_FOOTPRINTS;
    for (const p of PLANTS) {
      const inside = Math.abs(p.x - lounge.center.x) < lounge.width / 2 && Math.abs(p.z - lounge.center.z) < lounge.depth / 2;
      expect(inside).toBe(false);
    }
  });

  it('blocks the player at the furniture', () => {
    const colliders = playerColliders();
    for (const p of LOUNGE.filter((l) => l.model !== 'modern_ceiling_lamp_01')) expect(isBlocked(p.x, p.z, colliders)).toBe(true);
  });

  it('hangs the pendant from the ceiling and turns the sofa to the windows', () => {
    const lamp = LOUNGE.find((l) => l.model === 'modern_ceiling_lamp_01');
    expect(lamp?.y).toBeLessThan(WALL.height);
    const sofa = LOUNGE.find((l) => l.model === 'sofa_02');
    if (!sofa) throw new Error('No sofa');
    const facing = new Vector3(0, 0, 1).transformDirection(placementMatrix(sofa));
    expect(facing.z).toBeCloseTo(-1);
    expect(LOUNGE_RUG.width).toBeGreaterThan(3);
  });

  it('groups placements by model', () => {
    const groups = new Map(byModel(LOUNGE));
    expect(groups.get('modern_arm_chair_01')).toHaveLength(2);
    expect(assetUrl('furniture', 'sofa_02', '/')).toBe('/assets/furniture/sofa_02.glb');
  });
});
