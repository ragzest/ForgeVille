import { describe, expect, it } from 'vitest';
import { BUILDING, GROUND_FLOOR, ROOFTOP, floorBadge, floorById, floorTitle, levelBadge } from './building.ts';
import { LANDMARKS, LIFT_ARRIVAL, FLOOR } from './layout.ts';
import { isBlocked } from './player/movement.ts';
import { BAR, DINING_SETS, FIRE_TABLE, ROOF_PLANTS, LOUNGER, LOUNGERS, POOL, POOL_COPING, rooftopColliders } from './rooftop.ts';

describe('the building', () => {
  it('runs from mission control on the ground floor, through the project floors, to the rooftop', () => {
    expect(BUILDING.map(floorBadge)).toEqual(['G', '1', '2', '3', '4', 'R']);
    expect(BUILDING.map((f) => f.kind)).toEqual(['mission-control', 'project', 'project', 'project', 'project', 'rooftop']);
    expect(floorTitle(GROUND_FLOOR)).toBe('Ground · Mission control');
    expect(floorTitle(ROOFTOP)).toBe('Rooftop');
    expect(floorById('roof')).toBe(ROOFTOP);
    expect(levelBadge(0)).toBe('G');
    expect(levelBadge(ROOFTOP.level)).toBe('R');
  });
});

describe('the rooftop', () => {
  const colliders = rooftopColliders();

  it('lets the visitor step out of the lift onto open deck', () => {
    expect(isBlocked(LIFT_ARRIVAL.x, LIFT_ARRIVAL.z, colliders)).toBe(false);
    const lift = LANDMARKS.find((l) => l.id === 'elevator');
    if (!lift) throw new Error('no lift');
    expect(isBlocked(lift.approach.x, lift.approach.z, colliders)).toBe(false);
  });

  it('keeps the visitor out of the pool and the furniture, and on the roof', () => {
    expect(isBlocked(POOL.center.x, POOL.center.z, colliders)).toBe(true);
    expect(isBlocked(FIRE_TABLE.center.x, FIRE_TABLE.center.z, colliders)).toBe(true);
    expect(isBlocked(BAR.center.x, BAR.center.z, colliders)).toBe(true);
    for (const l of LOUNGERS) expect(isBlocked(l.x, l.z, colliders)).toBe(true);
    for (const p of [...DINING_SETS, ...ROOF_PLANTS]) expect(isBlocked(p.x, p.z, colliders)).toBe(true);
    expect(isBlocked(FLOOR.width / 2 + 0.1, 0, colliders)).toBe(true);
  });

  it('leaves a walkway between the loungers and the pool, from the lounge to the bar', () => {
    const poolEdge = POOL.center.z + POOL.depth / 2 + POOL_COPING;
    const loungers = Math.min(...LOUNGERS.map((l) => l.z)) - LOUNGER.depth / 2;
    expect(loungers - poolEdge).toBeGreaterThan(0.9);
    const z = (poolEdge + loungers) / 2;
    for (let x = -10; x <= 8; x += 0.5) expect(isBlocked(x, z, colliders), String(x)).toBe(false);
  });
});
