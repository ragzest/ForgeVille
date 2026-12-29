import { describe, expect, it } from 'vitest';
import { vacantDesks } from './deskViews.ts';
import { DESK_SLOTS, PLANTS } from './layout.ts';
import { mergeParts, partsKey } from './merge.ts';
import { GEOMETRIES, surface } from './materials.ts';
import { contactShadows } from './props.ts';

describe('mergeParts', () => {
  const a = surface('#112233');
  const b = surface('#445566');

  it('bakes parts into one geometry per material and shadow setting', () => {
    const groups = mergeParts([
      { material: a, position: [0, 1, 0] },
      { geometry: 'rounded', material: a, position: [1, 0, 0] },
      { geometry: 'sphere', material: b },
      { material: a, castShadow: false },
    ]);
    expect(groups.map((g) => [g.material, g.castShadow])).toEqual([
      [a, true],
      [b, true],
      [a, false],
    ]);
    // Box (12 triangles) plus rounded box, flattened.
    const box = GEOMETRIES.box.index?.count ?? 0;
    const rounded = GEOMETRIES.rounded.getAttribute('position').count;
    expect(groups[0]?.geometry.getAttribute('position').count).toBe(box + rounded);
  });

  it('moves each part to its own place', () => {
    const [group] = mergeParts([{ material: a, position: [5, 0, 0], scale: [2, 2, 2] }]);
    group?.geometry.computeBoundingBox();
    expect(group?.geometry.boundingBox?.min.x).toBeCloseTo(4);
    expect(group?.geometry.boundingBox?.max.x).toBeCloseTo(6);
  });

  it('keys a parts list by what it draws', () => {
    expect(partsKey([{ material: a }])).toBe(partsKey([{ material: a }]));
    expect(partsKey([{ material: a }])).not.toBe(partsKey([{ material: b }]));
  });
});

describe('contact shadows', () => {
  it('pool under every desk and plant', () => {
    const pools = contactShadows(vacantDesks());
    expect(pools.length).toBeGreaterThan(DESK_SLOTS.length + PLANTS.length);
    expect(pools.every((p) => p.width > 0 && p.depth > 0)).toBe(true);
  });
});
