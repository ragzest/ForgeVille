import type { PlacedProp, Part } from './instancing.ts';
import { COFFEE_CART, DECOR_FOOTPRINTS } from './layout.ts';
import type { ModelPlacement } from './lounge.ts';
import { glow, surface, tintedSurface } from './materials.ts';
import { BRASS } from './softFurniture.ts';
import { CAFE_TABLES } from './cafe.ts';

/**
 * Storage that also divides the room: a low walnut credenza with books and
 * succulents between the desks and the south half, and a bank of walnut
 * lockers on the south wall by the meeting room. Small real succulents
 * (`potted_plant_04`) dress the credenza, the cafe tables and the counter.
 */

const { credenza, lockers } = DECOR_FOOTPRINTS;

const CREDENZA_H = 0.74;
/** Kept under the south-wall poster above it. */
const LOCKER_H = 1.55;
const BLACK = surface('#151619', 'satin');
const GAP = surface('#1a130e', 'matte');
const WALNUT = tintedSurface('#4a3324', 'oakVeneer', 1.4);
/** A honed charcoal stone top. */
const STONE = surface('#2e2d2b', 'satin');
const COVE = glow('#ffd9a8');
const CERAMIC = surface('#d8d2c8', 'satin');
const STONEWARE = surface('#8a7d6e', 'matte');
const BOOK_COLORS = ['#2a3140', '#6e6253', '#a79c8f', '#3a3b3e', '#7a2e2a', '#8e8a85'] as const;

/** The credenza in its own frame, long side along x: sliding walnut doors, black legs, a charcoal stone top. */
function credenzaParts(): Part[] {
  const { width, depth } = credenza;
  const legs: Part[] = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz): Part => ({ material: BLACK, position: [sx * (width / 2 - 0.08), 0.08, sz * (depth / 2 - 0.06)], scale: [0.03, 0.16, 0.03], castShadow: false })),
  );
  const parts: Part[] = [
    ...legs,
    { material: WALNUT, position: [0, 0.16 + (CREDENZA_H - 0.19) / 2, 0], scale: [width, CREDENZA_H - 0.19, depth] },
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
  parts.push(
    { material: BRASS, position: [x + 0.01, CREDENZA_H + 0.1, 0], scale: [0.01, 0.2, 0.12], castShadow: false },
    // A tall ceramic vase at the east end.
    { geometry: 'planter', material: STONEWARE, position: [width / 2 - 0.25, CREDENZA_H, 0], scale: [0.13, 0.26, 0.13], castShadow: false },
  );
  return parts;
}

/**
 * The lockers in their own frame, facing +z: a walnut cabinet of ten flush
 * doors with brass pulls on a recessed black plinth, a charcoal top and a
 * warm strip lighting the wall above.
 */
function lockerParts(): Part[] {
  const { width, depth } = lockers;
  const doors = 5;
  const doorW = width / doors;
  const plinth = 0.1;
  const bodyH = LOCKER_H - plinth - 0.03;
  const parts: Part[] = [
    { material: BLACK, position: [0, plinth / 2, -0.03], scale: [width - 0.06, plinth, depth - 0.1], castShadow: false },
    { material: WALNUT, position: [0, plinth + bodyH / 2, -0.01], scale: [width, bodyH, depth - 0.02] },
    { material: STONE, position: [0, LOCKER_H - 0.015, 0], scale: [width + 0.02, 0.03, depth + 0.01] },
    { material: COVE, position: [0, LOCKER_H + 0.004, -depth / 2 + 0.02], scale: [width - 0.1, 0.008, 0.02], castShadow: false },
  ];
  // Door gaps: four vertical and one across the middle.
  for (let i = 1; i < doors; i++) {
    parts.push({ material: GAP, position: [-width / 2 + doorW * i, plinth + bodyH / 2, depth / 2 - 0.009], scale: [0.006, bodyH - 0.02, 0.004], castShadow: false });
  }
  const midY = plinth + bodyH / 2;
  parts.push({ material: GAP, position: [0, midY, depth / 2 - 0.009], scale: [width - 0.02, 0.006, 0.004], castShadow: false });
  for (let i = 0; i < doors; i++) {
    const x = -width / 2 + doorW * (i + 0.5) + doorW / 2 - 0.06;
    for (const y of [midY - 0.12, midY + 0.12]) {
      parts.push({ geometry: 'cylinder', material: BRASS, position: [x, y, depth / 2 + 0.012], scale: [0.012, 0.14, 0.012], castShadow: false });
    }
  }
  // A few things on top: books and a small vase.
  parts.push(
    { material: surface('#2a3140', 'matte'), position: [-0.55, LOCKER_H + 0.03, 0], scale: [0.3, 0.03, 0.22], castShadow: false },
    { material: surface('#a79c8f', 'matte'), position: [-0.55, LOCKER_H + 0.075, 0], scale: [0.26, 0.06, 0.2], castShadow: false },
    { geometry: 'planter', material: CERAMIC, position: [0.6, LOCKER_H, 0], scale: [0.12, 0.22, 0.12], castShadow: false },
  );
  return parts;
}

/** Credenza and lockers on a floor. */
export function storageProps(): PlacedProp[] {
  return [
    { placement: { position: [credenza.center.x, 0, credenza.center.z] }, parts: credenzaParts() },
    // Against the south wall, facing north.
    { placement: { position: [lockers.center.x, 0, lockers.center.z], rotationY: Math.PI }, parts: lockerParts() },
  ];
}

/** Small succulents on the credenza, each cafe table, and the kitchen counter. */
export const TABLETOP_PLANTS: readonly ModelPlacement[] = [
  { model: 'potted_plant_04', x: credenza.center.x + 0.6, y: CREDENZA_H, z: credenza.center.z, rotationY: 0.4, scale: 1.2 },
  { model: 'potted_plant_04', x: credenza.center.x + 1.2, y: CREDENZA_H, z: credenza.center.z - 0.05, rotationY: 2.1, scale: 0.9 },
  ...CAFE_TABLES.map((t, i): ModelPlacement => ({ model: 'potted_plant_04', x: t.x - 0.05, y: 0.74, z: t.z + 0.12, rotationY: i * 1.7, scale: 0.8 })),
  { model: 'potted_plant_04', x: COFFEE_CART.center.x + 1.0, y: COFFEE_CART.height, z: COFFEE_CART.center.z - 0.1, rotationY: 1.1, scale: 0.9 },
];
