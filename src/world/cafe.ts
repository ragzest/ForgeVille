import type { PlacedProp, Part } from './instancing.ts';
import { DECOR_FOOTPRINTS } from './layout.ts';
import { MATERIALS, surface, tintedSurface, type ThemeMaterials } from './materials.ts';
import { roundTableParts, SOFA_SEAT, sofaParts, TUB_SEAT, tubChairParts } from './softFurniture.ts';
import type { Seat } from './seats.ts';

/**
 * The cafe east of the desks, and the waiting seats by reception. Cafe
 * tables are white stone on a black pedestal, each with three wool-shell
 * chairs on oak legs (code-built, batched with the other props). The
 * reception corner reuses the lounge's real models: the sofa, and a smaller
 * marble-and-chrome round table, plus an armchair.
 */

const { cafeWest, cafeEast, receptionSeating } = DECOR_FOOTPRINTS;

const TABLE = { radius: 0.4, height: 0.74 } as const;
const CHAIR_SEAT = 0.46;
/** Chair distance from the table's centre. */
const CHAIR_R = 0.68;

interface CafeTable {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  /** Angles of its chairs round the table, from +z. */
  readonly chairs: readonly number[];
}

export const CAFE_TABLES: readonly CafeTable[] = [
  { id: 'cafe-west', x: cafeWest.center.x, z: cafeWest.center.z, chairs: [0.3, 0.3 + (2 * Math.PI) / 3, 0.3 + (4 * Math.PI) / 3] },
  { id: 'cafe-east', x: cafeEast.center.x, z: cafeEast.center.z, chairs: [-0.4, -0.4 + (2 * Math.PI) / 3, -0.4 + (4 * Math.PI) / 3] },
];

/**
 * Every cafe chair as a seat. A chair at angle `a` sits at centre + r(sin a,
 * cos a) and faces the table, so its yaw (0 = north) is `a`.
 */
export const CAFE_SEATS: readonly Seat[] = CAFE_TABLES.flatMap((t) =>
  t.chairs.map((a, i): Seat => ({
    id: `${t.id}-${String(i + 1)}`,
    kind: 'cafe-chair',
    position: { x: t.x + Math.sin(a) * CHAIR_R, z: t.z + Math.cos(a) * CHAIR_R },
    yaw: a,
    seatHeight: CHAIR_SEAT,
    approach: { x: t.x + Math.sin(a) * 1.3, z: t.z + Math.cos(a) * 1.3 },
  })),
);

const STONE = surface('#e7e3db', 'satin');
const BLACK = surface('#1e1f22', 'satin');
/** Wool shells in the cafe's muted accent (terracotta) and oatmeal. */
const SHELLS = [surface('#c46e4f', 'fabric'), surface('#d8cfc0', 'fabric')] as const;

function tableParts(): Part[] {
  const { radius, height } = TABLE;
  return [
    { geometry: 'cylinder', material: BLACK, position: [0, 0.01, 0], scale: [0.5, 0.02, 0.5] },
    { geometry: 'cylinder', material: BLACK, position: [0, height / 2, 0], scale: [0.07, height, 0.07] },
    { geometry: 'cylinder', material: STONE, position: [0, height - 0.015, 0], scale: [radius * 2, 0.03, radius * 2] },
    // A cup and a small vase.
    { geometry: 'cylinder', material: surface('#f2f0eb', 'gloss'), position: [0.12, height + 0.045, 0.05], scale: [0.08, 0.09, 0.08], castShadow: false },
    { geometry: 'cylinder', material: MATERIALS.metal, position: [-0.1, height + 0.08, -0.08], scale: [0.06, 0.16, 0.06], castShadow: false },
  ];
}

/** A chair facing +z: oak legs, an upholstered seat and a curved-looking back. */
function chairParts(oak: ThemeMaterials['wood'], shell: Part['material']): Part[] {
  const legs: Part[] = [
    [-0.19, 0.17],
    [0.19, 0.17],
    [-0.19, -0.17],
    [0.19, -0.17],
  ].map(([x = 0, z = 0]) => ({ geometry: 'cylinder', material: oak, position: [x, (CHAIR_SEAT - 0.04) / 2, z], scale: [0.03, CHAIR_SEAT - 0.04, 0.03] }));
  return [
    ...legs,
    { geometry: 'rounded', material: shell, position: [0, CHAIR_SEAT - 0.02, 0], scale: [0.46, 0.06, 0.44] },
    { geometry: 'rounded', material: shell, position: [0, CHAIR_SEAT + 0.2, -0.2], scale: [0.46, 0.36, 0.05], rotation: [-0.12, 0, 0] },
    { geometry: 'rounded', material: shell, position: [-0.22, CHAIR_SEAT + 0.1, -0.06], scale: [0.04, 0.18, 0.3] },
    { geometry: 'rounded', material: shell, position: [0.22, CHAIR_SEAT + 0.1, -0.06], scale: [0.04, 0.18, 0.3] },
  ];
}

/** Every cafe table and chair on a floor. */
export function cafeProps(materials: ThemeMaterials): PlacedProp[] {
  const table = tableParts();
  const chairs = SHELLS.map((shell) => chairParts(materials.wood, shell));
  let n = 0;
  return CAFE_TABLES.flatMap((t): PlacedProp[] => [
    { placement: { position: [t.x, 0, t.z] }, parts: table },
    ...t.chairs.map((a): PlacedProp => {
      const position = [t.x + Math.sin(a) * CHAIR_R, 0, t.z + Math.cos(a) * CHAIR_R] as const;
      // The chair faces +z as built; turning it by a + π faces it back at the table.
      return { placement: { position, rotationY: a + Math.PI }, parts: chairs[n++ % chairs.length] ?? [] };
    }),
  ]);
}

const rc = receptionSeating.center;
const SOFA_X = rc.x - 0.55;
/** Far enough from the sofa's front to walk between them. */
const TABLE_X = rc.x + 0.6;

const TAUPE = tintedSurface('#7d7064', 'boucle', 12);
const TAUPE_SOFT = tintedSurface('#8a7d70', 'boucle', 10);
const TAUPE_SEAM = surface('#6f6458', 'fabric');
const MARBLE = surface('#2f2e2d', 'gloss');

/** The reception waiting corner: a two-seat taupe bouclé sofa, a round marble table and a matching tub chair (`softFurniture.ts`). */
export function receptionProps(): PlacedProp[] {
  return [
    // Back to the west, facing the reception desk.
    { placement: { position: [SOFA_X, 0, rc.z + 0.15], rotationY: Math.PI / 2 }, parts: sofaParts(2, TAUPE, TAUPE_SOFT) },
    { placement: { position: [TABLE_X, 0, rc.z + 0.15] }, parts: roundTableParts(MARBLE, 0.36, 0.42) },
    // North of the table, facing south across it.
    { placement: { position: [TABLE_X, 0, rc.z - 0.75] }, parts: tubChairParts(TAUPE, TAUPE_SOFT, TAUPE_SEAM) },
  ];
}

/** Sofa places and the armchair, as seats. The sofa faces east (yaw -π/2), the armchair south (yaw π). */
export const RECEPTION_SEATS: readonly Seat[] = [
  ...[-0.45, 0.45].map((dz, i): Seat => ({
    id: `reception-sofa-${String(i + 1)}`,
    kind: 'sofa',
    position: { x: SOFA_X + 0.05, z: rc.z + 0.15 + dz },
    yaw: -Math.PI / 2,
    seatHeight: SOFA_SEAT,
    // From the south end, along the gap between the sofa and the table.
    approach: { x: SOFA_X + 0.55, z: rc.z + receptionSeating.depth / 2 + 0.35 },
  })),
  {
    id: 'reception-armchair',
    kind: 'armchair',
    position: { x: TABLE_X, z: rc.z - 0.75 },
    yaw: Math.PI,
    seatHeight: TUB_SEAT,
    approach: { x: TABLE_X, z: rc.z - receptionSeating.depth / 2 - 0.35 },
  },
];
