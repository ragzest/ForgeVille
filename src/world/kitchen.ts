import type { PlacedProp, Part } from './instancing.ts';
import { COFFEE_CART, DECOR_FOOTPRINTS, WALL } from './layout.ts';
import { MeshStandardMaterial } from 'three';
import { MATERIALS, surface, tintedSurface, type ThemeMaterials } from './materials.ts';
import { terrazzo } from './terrazzo.ts';
import type { Seat } from './seats.ts';

/**
 * The kitchen on the south wall: a run of handleless oak base cabinets under a
 * white stone worktop, with the espresso machine at the west (coffee) end, a sink
 * and tap, and a tall larder; and an stone island with an oak front with four bar stools
 * facing it from the north. Code-built, so it batches with the other
 * instanced props: one draw call per shared part.
 */

const { kitchenCounter, kitchenIsland, islandStools } = DECOR_FOOTPRINTS;

/** The whole counter run along the south wall: the coffee end plus the rest. */
export const COUNTER = {
  minX: COFFEE_CART.center.x - COFFEE_CART.width / 2,
  maxX: kitchenCounter.center.x + kitchenCounter.width / 2,
  z: kitchenCounter.center.z,
  depth: kitchenCounter.depth,
  height: COFFEE_CART.height,
} as const;

export const ISLAND = { ...kitchenIsland, height: 0.95 } as const;

const STOOL_SEAT = 0.68;
const STOOL_XS = [-0.9, -0.3, 0.3, 0.9].map((dx) => islandStools.center.x + dx);

/** Bar stools on the island's north side, facing south across it. */
export const KITCHEN_SEATS: readonly Seat[] = STOOL_XS.map((x, i) => ({
  id: `kitchen-stool-${String(i + 1)}`,
  kind: 'stool',
  position: { x, z: islandStools.center.z },
  yaw: Math.PI,
  seatHeight: STOOL_SEAT,
  approach: { x, z: islandStools.center.z - islandStools.depth / 2 - 0.35 },
}));

// Materials: shared through `surface`'s cache.
// Style guide v4 (dark, warm, premium): black terrazzo tops, smoked-oak and charcoal fronts, black metal,
// deep green glazed tiles, warm hidden LED light under the splashback and a slim linear pendant over the island.
const STONE = terrazzo();
const SMOKED_OAK = tintedSurface('#4e3e31', 'oakVeneer', 1.5);
const CHARCOAL = surface('#2a2b2f', 'satin');
const LED = new MeshStandardMaterial({ color: '#2a2018', emissive: '#ffb56b', emissiveIntensity: 1.8, roughness: 0.9 });
const PLINTH = surface('#1e1f22', 'matte');
const SHADOW_GAP = surface('#121315', 'matte');
const STEEL = MATERIALS.metal;
const BLACK = surface('#1e1f22', 'satin');
const CERAMIC = surface('#f2f0eb', 'gloss');
const TILE = surface('#24392f', 'gloss');
const OAK_SEAT = tintedSurface('#4a3324', 'oakVeneer', 0.4);

const PLINTH_H = 0.1;
const TOP = 0.03;

/** A row of base cabinets `width` wide, back at local z = -depth/2, fronts facing +z. */
function baseRun(oak: ThemeMaterials['wood'], width: number, depth: number, height: number, doors: number): Part[] {
  const body = height - TOP;
  const parts: Part[] = [
    { material: PLINTH, position: [0, PLINTH_H / 2, -0.03], scale: [width, PLINTH_H, depth - 0.06], castShadow: false },
    { material: oak, position: [0, PLINTH_H + (body - PLINTH_H) / 2, 0], scale: [width, body - PLINTH_H, depth - 0.02] },
    { material: STONE, position: [0, height - TOP / 2, 0.005], scale: [width + 0.02, TOP, depth + 0.01] },
  ];
  // Thin dark gaps between handleless doors, and a finger-pull rail under the top.
  for (let i = 1; i < doors; i++) {
    const x = -width / 2 + (width / doors) * i;
    parts.push({ material: SHADOW_GAP, position: [x, PLINTH_H + (body - PLINTH_H) / 2, depth / 2 - 0.008], scale: [0.006, body - PLINTH_H - 0.02, 0.004], castShadow: false });
  }
  parts.push({ material: SHADOW_GAP, position: [0, body - 0.03, depth / 2 - 0.008], scale: [width - 0.02, 0.012, 0.004], castShadow: false });
  return parts;
}

/** An espresso machine with two cups and a grinder, sitting on the worktop at `x`. */
function espresso(x: number, top: number, accent: ThemeMaterials['accentGlow']): Part[] {
  // Local +x is world west here, so the grinder (at -x) sits east of the machine.
  return [
    { geometry: 'rounded', material: STEEL, position: [x, top + 0.2, -0.08], scale: [0.46, 0.4, 0.36] },
    { material: BLACK, position: [x, top + 0.42, -0.08], scale: [0.46, 0.04, 0.36] },
    { material: BLACK, position: [x, top + 0.29, 0.105], scale: [0.36, 0.1, 0.01], castShadow: false },
    { geometry: 'sphere', material: accent, position: [x + 0.14, top + 0.29, 0.112], scale: [0.025, 0.025, 0.01], castShadow: false },
    { geometry: 'cylinder', material: STEEL, position: [x - 0.08, top + 0.17, 0.08], scale: [0.05, 0.05, 0.05], castShadow: false },
    { geometry: 'cylinder', material: STEEL, position: [x + 0.08, top + 0.17, 0.08], scale: [0.05, 0.05, 0.05], castShadow: false },
    { geometry: 'cylinder', material: CERAMIC, position: [x - 0.08, top + 0.03, 0.09], scale: [0.065, 0.06, 0.065], castShadow: false },
    { geometry: 'cylinder', material: CERAMIC, position: [x + 0.08, top + 0.03, 0.09], scale: [0.065, 0.06, 0.065], castShadow: false },
    // Grinder beside it, with a smoked hopper.
    { geometry: 'cylinder', material: BLACK, position: [x - 0.4, top + 0.15, -0.1], scale: [0.16, 0.3, 0.16] },
    { geometry: 'cone', material: surface('#4a3a30', 'gloss'), position: [x - 0.4, top + 0.38, -0.1], scale: [0.16, 0.16, 0.16], rotation: [Math.PI, 0, 0], castShadow: false },
  ];
}

/** An undermount sink: a dark basin inset in the worktop, and an arched steel tap. */
function sink(x: number, top: number): Part[] {
  return [
    { material: SHADOW_GAP, position: [x, top + 0.001, 0.02], scale: [0.5, 0.002, 0.38], castShadow: false },
    { geometry: 'cylinder', material: STEEL, position: [x, top + 0.17, -0.2], scale: [0.04, 0.34, 0.04] },
    { geometry: 'ring', material: STEEL, position: [x, top + 0.34, -0.13], scale: [0.18, 0.18, 0.18], rotation: [0, Math.PI / 2, 0], castShadow: false },
  ];
}

/**
 * The counter run in its own frame, centred, fronts facing +z. It is turned
 * half round onto the south wall, so local x runs from the east end (-x) to
 * the west end (+x); `fromWest` places things by world distance from the west.
 */
function counterParts(materials: ThemeMaterials): Part[] {
  const width = COUNTER.maxX - COUNTER.minX;
  const { depth, height } = COUNTER;
  const top = height;
  const fromWest = (d: number) => width / 2 - d;
  const parts: Part[] = baseRun(SMOKED_OAK, width - 0.62, depth, height, 6).map((p) => shift(p, 0.31));
  // A tall larder at the east end, the height of a door.
  const larderX = -width / 2 + 0.31;
  parts.push(
    { material: SMOKED_OAK, position: [larderX, 1.1, 0], scale: [0.6, 2.2, depth - 0.02] },
    { material: SHADOW_GAP, position: [larderX, 1.2, depth / 2 - 0.008], scale: [0.6, 0.006, 0.004], castShadow: false },
    { material: SHADOW_GAP, position: [larderX + 0.3, 1.1, depth / 2 - 0.008], scale: [0.006, 2.2, 0.004], castShadow: false },
  );
  // Tiled splashback between the worktop and the window line.
  parts.push({ material: TILE, position: [0.31, top + 0.3, -depth / 2 + 0.006], scale: [width - 0.62, 0.6, 0.012], castShadow: false });
  // A warm LED strip along the top of the splashback, washing down the tiles.
  parts.push({ material: LED, position: [0.31, top + 0.6, -depth / 2 + 0.02], scale: [width - 0.66, 0.012, 0.02], castShadow: false });
  // The coffee end is the west end, over `COFFEE_CART`.
  parts.push(...espresso(fromWest(0.45), top, materials.accentGlow));
  parts.push(...sink(fromWest(2.1), top));
  // A bowl of fruit and a stack of plates.
  parts.push(
    { geometry: 'cylinder', material: CERAMIC, position: [fromWest(2.9), top + 0.04, -0.05], scale: [0.3, 0.08, 0.3], castShadow: false },
    { geometry: 'sphere', material: surface('#d2a23a', 'satin'), position: [fromWest(2.85), top + 0.1, -0.06], scale: [0.08, 0.08, 0.08], castShadow: false },
    { geometry: 'sphere', material: surface('#a8322a', 'satin'), position: [fromWest(2.96), top + 0.1, -0.02], scale: [0.08, 0.08, 0.08], castShadow: false },
    { geometry: 'sphere', material: surface('#7fa13b', 'satin'), position: [fromWest(2.92), top + 0.11, -0.1], scale: [0.075, 0.075, 0.075], castShadow: false },
    { geometry: 'cylinder', material: CERAMIC, position: [fromWest(1.3), top + 0.04, -0.12], scale: [0.24, 0.08, 0.24], castShadow: false },
  );
  return parts;
}

/** The island in its own frame: a charcoal body with terrazzo waterfall ends, a smoked-oak front, a stone top with an overhang on the stool side (-z). */
function islandParts(materials: ThemeMaterials): Part[] {
  const { width, depth, height } = ISLAND;
  const overhang = 0.25;
  const body = depth - overhang;
  return [
    { material: PLINTH, position: [0, PLINTH_H / 2, overhang / 2], scale: [width - 0.1, PLINTH_H, body - 0.06], castShadow: false },
    { material: CHARCOAL, position: [0, (height - TOP) / 2 + PLINTH_H / 2, overhang / 2], scale: [width - 0.1, height - TOP - PLINTH_H, body] },
    { material: STONE, position: [-width / 2 + 0.03, (height - TOP) / 2, 0], scale: [0.06, height - TOP, depth] },
    { material: STONE, position: [width / 2 - 0.03, (height - TOP) / 2, 0], scale: [0.06, height - TOP, depth] },
    { material: SMOKED_OAK, position: [0, (height - TOP) / 2 + PLINTH_H / 2, -depth / 2 + overhang - 0.011], scale: [width - 0.12, height - TOP - PLINTH_H, 0.02], castShadow: false },
    { material: STONE, position: [0, height - TOP / 2, 0], scale: [width + 0.02, TOP, depth] },
    // A carafe and two glasses on top.
    { geometry: 'cylinder', material: materials.window, position: [0.3, height + 0.12, 0.1], scale: [0.11, 0.24, 0.11], castShadow: false },
    { geometry: 'cylinder', material: materials.window, position: [0.5, height + 0.05, 0.05], scale: [0.07, 0.1, 0.07], castShadow: false },
    { geometry: 'cylinder', material: materials.window, position: [-0.4, height + 0.05, -0.05], scale: [0.07, 0.1, 0.07], castShadow: false },
  ];
}

/** A bar stool: a round oak seat on four splayed black legs with a foot ring. */
export function stoolParts(): Part[] {
  const legs: Part[] = [0, 1, 2, 3].map((i) => {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const splay = 0.09;
    return {
      geometry: 'cylinder',
      material: BLACK,
      position: [Math.sin(a) * 0.13, STOOL_SEAT / 2 - 0.02, Math.cos(a) * 0.13],
      scale: [0.022, STOOL_SEAT - 0.03, 0.022],
      // Lean each leg outward at the foot.
      rotation: [Math.cos(a) * splay, 0, -Math.sin(a) * splay],
    };
  });
  return [
    ...legs,
    { geometry: 'ring', material: BLACK, position: [0, 0.25, 0], scale: [0.36, 0.36, 0.12], rotation: [Math.PI / 2, 0, 0], castShadow: false },
    { geometry: 'cylinder', material: OAK_SEAT, position: [0, STOOL_SEAT - 0.02, 0], scale: [0.36, 0.04, 0.36] },
  ];
}

function shift(part: Part, dx: number): Part {
  const [x, y, z] = part.position ?? [0, 0, 0];
  return { ...part, position: [x + dx, y, z] };
}

/** Every kitchen prop on a floor. */
export function kitchenProps(materials: ThemeMaterials): PlacedProp[] {
  const counterX = (COUNTER.minX + COUNTER.maxX) / 2;
  const stool = stoolParts();
  return [
    // Against the south wall: turned to face north.
    { placement: { position: [counterX, 0, COUNTER.z], rotationY: Math.PI }, parts: counterParts(materials) },
    // The overhang (-z in the island's frame) faces north, towards the stools.
    { placement: { position: [ISLAND.center.x, 0, ISLAND.center.z], rotationY: 0 }, parts: islandParts(materials) },
    // Stools face south (yaw π): their low back is on their north side, which is -z unturned.
    ...KITCHEN_SEATS.map((s) => ({ placement: { position: [s.position.x, 0, s.position.z] as const, rotationY: 0 }, parts: stool })),
    { placement: { position: [ISLAND.center.x, ISLAND_PENDANT_Y, ISLAND.center.z] }, parts: pendantParts() },
  ];
}

/** The linear pendant over the island: its bar's height above the floor. */
export const ISLAND_PENDANT_Y = 1.85;

/** A slim black linear pendant along the island, glowing warm underneath, hung on two fine cables. */
function pendantParts(): Part[] {
  const length = ISLAND.width - 0.4;
  const drop = WALL.height - ISLAND_PENDANT_Y;
  return [
    { material: BLACK, position: [0, 0, 0], scale: [length, 0.04, 0.07], castShadow: false },
    { material: LED, position: [0, -0.021, 0], scale: [length - 0.04, 0.004, 0.05], castShadow: false },
    ...[-1, 1].map((sx): Part => ({ geometry: 'cylinder', material: BLACK, position: [sx * (length / 2 - 0.1), drop / 2, 0], scale: [0.004, drop, 0.004], castShadow: false })),
  ];
}

