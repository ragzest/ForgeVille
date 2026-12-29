import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { assetUrl } from './assets.ts';
import { DECOR_FOOTPRINTS, DESK, DESK_SLOTS, PLANTS, playerColliders } from './layout.ts';
import { LOUNGE_PIECES, LOUNGE_PLANTS, LOUNGE_RUG, byModel, loungeProps, placementMatrix } from './lounge.ts';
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
    const { sofa, table, chairs, readingChair } = LOUNGE_PIECES;
    for (const p of [sofa, table, ...chairs, readingChair, ...LOUNGE_PLANTS]) expect(isBlocked(p.x, p.z, colliders)).toBe(true);
  });

  it('turns the sofa to the windows and lays a rug under the group', () => {
    const sofa = loungeProps()[0];
    if (!sofa) throw new Error('No sofa');
    const facing = new Vector3(0, 0, 1).transformDirection(placementMatrix({ model: 'sofa', x: 0, z: 0, rotationY: sofa.placement.rotationY ?? 0 }));
    expect(facing.z).toBeCloseTo(-1);
    expect(LOUNGE_RUG.width).toBeGreaterThan(3);
  });

  it('groups placements by model', () => {
    const groups = new Map(byModel(LOUNGE_PLANTS));
    expect(groups.get('calathea')).toHaveLength(2);
    expect(assetUrl('furniture', 'sofa_02', '/')).toBe('/assets/furniture/sofa_02.glb');
  });
});
