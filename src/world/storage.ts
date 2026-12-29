import type { PlacedProp, Part } from './instancing.ts';
import { COFFEE_CART, DECOR_FOOTPRINTS } from './layout.ts';
import type { ModelPlacement } from './lounge.ts';
import { MATERIALS, surface, type ThemeMaterials } from './materials.ts';
import { CAFE_TABLES } from './cafe.ts';

/**
 * Storage that also divides the room: a low oak credenza with books and
 * succulents between the desks and the south half, and a bank of oak-framed
 * lockers on the south wall by the meeting room. Small real succulents
 * (`potted_plant_04`) dress the credenza, the cafe tables and the counter.
 */

const { credenza, lockers } = DECOR_FOOTPRINTS;

const CREDENZA_H = 0.74;
/** Kept under the south-wall poster above it. */
const LOCKER_H = 1.55;
const BLACK = surface('#1e1f22', 'satin');
const GAP = surface('#121315', 'matte');
const STONE = surface('#e7e3db', 'satin');
const FELT = surface('#8c8a85', 'fabric');
const BOOK_COLORS = ['#2f4a6d', '#d2a24c', '#8fa58a', '#c46e4f', '#d8cfc0', '#3a3b3e'] as const;

/** The credenza in its own frame, long side along x: sliding oak doors, black legs, a stone top. */
function credenzaParts(oak: ThemeMaterials['wood']): Part[] {
  const { width, depth } = credenza;
  const legs: Part[] = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz): Part => ({ material: BLACK, position: [sx * (width / 2 - 0.08), 0.08, sz * (depth / 2 - 0.06)], scale: [0.03, 0.16, 0.03], castShadow: false })),
  );
  const parts: Part[] = [
    ...legs,
    { material: oak, position: [0, 0.16 + (CREDENZA_H - 0.19) / 2, 0], scale: [width, CREDENZA_H - 0.19, depth] },
    { material: STONE, position: [0, CREDENZA_H - 0.015, 0], scale: [width + 0.02, 0.03, depth + 0.02] },
  ];
  // Door gaps on both faces, so it reads from the desks and from the kitchen.
  for (const side of [-1, 1]) {
    for (let i = 1; i < 4; i++) {
      parts.push({ material: GAP, position: [-width / 2 + (width / 4) * i, 0.16 + (CREDENZA_H - 0.19) / 2, side * (depth / 2 + 0.002)], scale: [0.006, CREDENZA_H - 0.23, 0.004], castShadow: false });
    }
  }
  // A row of books held by a black bookend at the west end.
  let x = -width / 2 + 0.2;
  BOOK_COLORS.forEach((color, i) => {
    const w = 0.035 + (i % 3) * 0.01;
    const h = 0.2 + ((i * 7) % 5) * 0.015;
    parts.push({ material: surface(color, 'matte'), position: [x + w / 2, CREDENZA_H + h / 2, 0], scale: [w, h, 0.17], castShadow: false });
    x += w + 0.003;
  });
  parts.push({ material: BLACK, position: [x + 0.01, CREDENZA_H + 0.1, 0], scale: [0.01, 0.2, 0.12], castShadow: false });
  return parts;
}

/** The lockers in their own frame, facing +z: five oak-framed felt doors with black pulls and number slots. */
function lockerParts(oak: ThemeMaterials['wood']): Part[] {
  const { width, depth } = lockers;
  const doors = 5;
  const doorW = width / doors;
  const parts: Part[] = [
    { material: BLACK, position: [0, 0.05, 0], scale: [width, 0.1, depth - 0.04], castShadow: false },
    { material: oak, position: [0, 0.1 + (LOCKER_H - 0.1) / 2, -0.01], scale: [width, LOCKER_H - 0.1, depth - 0.02] },
  ];
  for (let i = 0; i < doors; i++) {
    const x = -width / 2 + doorW * (i + 0.5);
    for (const [y, h] of [
      [0.1 + 0.36, 0.68],
      [0.1 + 1.08, 0.68],
    ] as const) {
      parts.push(
        { material: FELT, position: [x, y, depth / 2 - 0.005], scale: [doorW - 0.03, h, 0.012], castShadow: false },
        { material: MATERIALS.metal, position: [x + doorW / 2 - 0.06, y, depth / 2 + 0.006], scale: [0.012, 0.12, 0.012], castShadow: false },
      );
    }
  }
  return parts;
}

/** Credenza and lockers on a floor. */
export function storageProps(materials: ThemeMaterials): PlacedProp[] {
  return [
    { placement: { position: [credenza.center.x, 0, credenza.center.z] }, parts: credenzaParts(materials.wood) },
    // Against the south wall, facing north.
    { placement: { position: [lockers.center.x, 0, lockers.center.z], rotationY: Math.PI }, parts: lockerParts(materials.wood) },
  ];
}

/** Small succulents on the credenza, each cafe table, and the kitchen counter. */
export const TABLETOP_PLANTS: readonly ModelPlacement[] = [
  { model: 'potted_plant_04', x: credenza.center.x + 0.6, y: CREDENZA_H, z: credenza.center.z, rotationY: 0.4, scale: 1.2 },
  { model: 'potted_plant_04', x: credenza.center.x + 1.2, y: CREDENZA_H, z: credenza.center.z - 0.05, rotationY: 2.1, scale: 0.9 },
  ...CAFE_TABLES.map((t, i): ModelPlacement => ({ model: 'potted_plant_04', x: t.x - 0.05, y: 0.74, z: t.z + 0.12, rotationY: i * 1.7, scale: 0.8 })),
  { model: 'potted_plant_04', x: COFFEE_CART.center.x + 1.0, y: COFFEE_CART.height, z: COFFEE_CART.center.z - 0.1, rotationY: 1.1, scale: 0.9 },
];
