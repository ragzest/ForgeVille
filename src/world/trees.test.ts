import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FLOOR } from './layout.ts';
import { TREE_SPECIES, billboardMatrix, plantRing, treeUrl } from './trees.ts';

describe('plantRing', () => {
  const trees = plantRing(34, 26, 38);

  it('is the same on every call', () => {
    expect(plantRing(34, 26, 38)).toEqual(trees);
  });

  it('plants every tree outside the building, inside the ring', () => {
    for (const t of trees) {
      const r = Math.hypot(t.x, t.z);
      expect(r).toBeGreaterThanOrEqual(26);
      expect(r).toBeLessThanOrEqual(38);
      expect(Math.abs(t.x) > FLOOR.width / 2 || Math.abs(t.z) > FLOOR.depth / 2).toBe(true);
    }
  });

  it('mixes species and views, at street-tree heights', () => {
    expect(new Set(trees.map((t) => t.species)).size).toBe(TREE_SPECIES.length);
    expect(new Set(trees.map((t) => t.frame)).size).toBeGreaterThan(1);
    for (const t of trees) {
      const species = TREE_SPECIES[t.species];
      if (!species) throw new Error('Unknown species');
      const height = (t.size * species.height) / species.frameMetres;
      expect(height).toBeGreaterThanOrEqual(species.plantedHeight[0] - 1e-9);
      expect(height).toBeLessThanOrEqual(species.plantedHeight[1] + 1e-9);
    }
  });
});

describe('billboardMatrix', () => {
  it('stands the quad on the ground and turns it to face the eye', () => {
    const [tree] = plantRing(1, 30, 30);
    if (!tree) throw new Error('No tree');
    const m = billboardMatrix(tree, -0.1, { x: 0, z: 0 });
    const position = new Vector3().setFromMatrixPosition(m);
    expect(position.y).toBeCloseTo(-0.1 - tree.sink);
    // The quad's normal (+z) points back at the eye.
    const normal = new Vector3(0, 0, 1).transformDirection(m);
    const toEye = new Vector3(-tree.x, 0, -tree.z).normalize();
    expect(normal.dot(toEye)).toBeCloseTo(1);
  });
});

describe('treeUrl', () => {
  it('points into public/assets/trees', () => {
    const [first] = TREE_SPECIES;
    if (!first) throw new Error('No species');
    expect(treeUrl(first, '/app/')).toBe('/app/assets/trees/tree_small_02.webp');
  });
});
