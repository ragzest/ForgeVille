import { FLOOR, LANDMARKS, type Point2 } from './layout.ts';
import type { Box2 } from './player/movement.ts';

/**
 * The rooftop terrace as data: an infinity pool along the north edge looking
 * over the city, a sun deck with loungers and parasols, an outdoor lounge
 * round a fire table at the west end, and a bar under a pergola at the east
 * end. The lift core opens onto the terrace on the south edge, at the same
 * spot as on every other floor. Units and axes as in `layout.ts`.
 */

export interface Rect {
  readonly center: Point2;
  readonly width: number;
  readonly depth: number;
}

/** Pool basin. The north side is the vanishing edge: water runs over it into a trough. */
export const POOL: Rect & { readonly rim: number } = { center: { x: -1, z: -5.95 }, width: 14, depth: 3.5, rim: 0.45 };
/** Coping stone round the pool, outside the water. */
export const POOL_COPING = 0.3;

/** Sun loungers, facing north towards the pool and the view. */
export const LOUNGER = { width: 0.72, depth: 1.95 } as const;
export const LOUNGERS: readonly Point2[] = [-6.5, -4.3, -2.1, 0.1, 2.3, 4.5].map((x) => ({ x, z: -1.9 }));
/** Parasols between pairs of loungers. */
export const PARASOLS: readonly Point2[] = [-5.4, -1, 3.4].map((x) => ({ x, z: -2.2 }));

/** Outdoor lounge: a long sofa against the west balustrade, two lounge chairs, a fire table. */
export const LOUNGE_SOFA: Rect = { center: { x: -11.3, z: 3.3 }, width: 0.9, depth: 4.4 };
export const LOUNGE_CHAIRS: readonly Point2[] = [
  { x: -7.4, z: 2.2 },
  { x: -7.4, z: 4.4 },
];
export const FIRE_TABLE: Rect = { center: { x: -9.3, z: 3.3 }, width: 1.0, depth: 2.0 };

/** Bar counter under the pergola, and its stools on the west side. */
export const BAR: Rect = { center: { x: 10.2, z: 0 }, width: 0.65, depth: 3.4 };
export const BAR_STOOLS: readonly Point2[] = [-1.1, 0, 1.1].map((z) => ({ x: 9.3, z }));
export const PERGOLA = { minX: 8.4, maxX: 11.8, minZ: -2.4, maxZ: 2.4, height: 2.7 } as const;

/** Long planters along the south edge (either side of the lift core) and the east edge. */
export const PLANTERS: readonly Rect[] = [
  { center: { x: -6.5, z: 7.45 }, width: 10, depth: 0.6 },
  { center: { x: 10.4, z: 7.45 }, width: 3, depth: 0.6 },
  { center: { x: 11.45, z: 5 }, width: 0.6, depth: 4 },
];

/** Outdoor dining: teak table-and-chair sets between the loungers and the lift core (Poly Haven model, 0.78 × 1.83 m). */
export const DINING_SETS: readonly Point2[] = [-4.2, -1.6, 1.0].map((x) => ({ x, z: 3.9 }));
export const DINING_SET = { width: 0.9, depth: 1.95 } as const;

/** Big potted plants on the deck: by the lounge, the bar and the dining sets. */
export const ROOF_PLANTS: readonly Point2[] = [
  { x: -11.3, z: 0.4 },
  { x: -11.3, z: 6.2 },
  { x: -6.0, z: 3.9 },
  { x: 2.8, z: 3.9 },
  { x: 11.4, z: 2.9 },
  { x: 11.4, z: -2.9 },
  { x: 11.4, z: -6.0 },
];

/** String lights over the deck: from post to post, lit at night. */
export const STRING_LIGHTS = { from: { x: -10.6, z: 0.4 }, to: { x: 8.2, z: 0.4 }, height: 2.7, bulbs: 32 } as const;

/** Glass balustrade height round the edge. */
export const BALUSTRADE_HEIGHT = 1.1;

const box = (r: Rect, pad = 0): Box2 => ({
  minX: r.center.x - r.width / 2 - pad,
  maxX: r.center.x + r.width / 2 + pad,
  minZ: r.center.z - r.depth / 2 - pad,
  maxZ: r.center.z + r.depth / 2 + pad,
});

/** Where a lounger sits in plan. */
export function loungerRect(p: Point2): Rect {
  return { center: p, width: LOUNGER.width, depth: LOUNGER.depth };
}

/** What the visitor cannot walk through on the roof: the edge, the pool, and the furniture. */
export function rooftopColliders(): Box2[] {
  const hw = FLOOR.width / 2;
  const hd = FLOOR.depth / 2;
  const edges: Box2[] = [
    { minX: -hw - 1, maxX: hw + 1, minZ: -hd - 1, maxZ: -hd },
    { minX: -hw - 1, maxX: hw + 1, minZ: hd, maxZ: hd + 1 },
    { minX: -hw - 1, maxX: -hw, minZ: -hd - 1, maxZ: hd + 1 },
    { minX: hw, maxX: hw + 1, minZ: -hd - 1, maxZ: hd + 1 },
  ];
  const lift = LANDMARKS.find((l) => l.id === 'elevator');
  const liftBox = lift ? [box({ center: lift.footprint.center, width: lift.footprint.width, depth: lift.footprint.depth })] : [];
  return [
    ...edges,
    ...liftBox,
    box(POOL, POOL_COPING),
    ...LOUNGERS.map((p) => box(loungerRect(p))),
    box(LOUNGE_SOFA),
    ...LOUNGE_CHAIRS.map((p) => box({ center: p, width: 0.8, depth: 0.8 })),
    box(FIRE_TABLE),
    box(BAR),
    ...PLANTERS.map((p) => box(p)),
    ...DINING_SETS.map((p) => box({ center: p, ...DINING_SET })),
    ...ROOF_PLANTS.map((p) => box({ center: p, width: 0.6, depth: 0.6 })),
  ];
}
