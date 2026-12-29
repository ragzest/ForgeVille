import type { PlacedProp, Part } from './instancing.ts';
import { DECOR_FOOTPRINTS, type Footprint } from './layout.ts';
import { MATERIALS, surface, type ThemeMaterials } from './materials.ts';
import { stoolParts } from './kitchen.ts';
import type { Seat } from './seats.ts';

/**
 * Quiet places: two felt-and-oak phone booths with glass fronts against the
 * west wall, and oak bar counters with stools along the north glass, for
 * working with a view. Code-built and batched with the other props.
 */

const { windowBarWest, windowBarEast, boothNorth, boothSouth } = DECOR_FOOTPRINTS;

const BAR = { height: 1.0, depth: 0.42 } as const;
const STOOL_SEAT = 0.68;
/** Stools sit this far south of the bar's back. */
const STOOL_OUT = 0.62;

const barBack = (f: Footprint) => f.center.z - f.depth / 2;
const stoolXs = (f: Footprint) => [-0.95, 0, 0.95].map((dx) => f.center.x + dx);

/** Stools along the window bars, facing north to the view (yaw 0). */
export const WINDOW_SEATS: readonly Seat[] = [windowBarWest, windowBarEast].flatMap((f, b) =>
  stoolXs(f).map((x, i): Seat => ({
    id: `window-stool-${String(b * 3 + i + 1)}`,
    kind: 'stool',
    position: { x, z: barBack(f) + STOOL_OUT },
    yaw: 0,
    seatHeight: STOOL_SEAT,
    approach: { x, z: f.center.z + f.depth / 2 + 0.35 },
  })),
);

const BOOTH = { height: 2.2, wall: 0.06 } as const;

/** The booths' bench seats, facing out through the glass (east, yaw -π/2). */
export const BOOTH_SEATS: readonly Seat[] = [boothNorth, boothSouth].map((f, i): Seat => ({
  id: `phone-booth-${String(i + 1)}`,
  kind: 'booth',
  position: { x: f.center.x - 0.22, z: f.center.z },
  yaw: -Math.PI / 2,
  seatHeight: 0.46,
  approach: { x: f.center.x + f.width / 2 + 0.4, z: f.center.z },
}));

const BLACK = surface('#1e1f22', 'satin');
const FELT = surface('#3a3b3e', 'fabric');
const FELT_LIGHT = surface('#8c8a85', 'fabric');
const SAGE = surface('#8fa58a', 'fabric');
const OATMEAL = surface('#d8cfc0', 'fabric');

/** A window bar `width` wide in its own frame: back at local z = -depth/2, facing +z (south). */
function barParts(oak: ThemeMaterials['wood'], width: number): Part[] {
  const { height, depth } = BAR;
  return [
    { material: oak, position: [0, height - 0.02, 0], scale: [width, 0.04, depth] },
    // Two black steel frames and a foot rail on the stool side.
    ...[-1, 1].map((s): Part => ({ material: BLACK, position: [s * (width / 2 - 0.15), (height - 0.04) / 2, -0.05], scale: [0.04, height - 0.04, depth - 0.15] })),
    { geometry: 'cylinder', material: MATERIALS.metal, position: [0, 0.22, depth / 2 - 0.02], scale: [0.03, width - 0.2, 0.03], rotation: [0, 0, Math.PI / 2], castShadow: false },
    // A cup left on the bar.
    { geometry: 'cylinder', material: surface('#f2f0eb', 'gloss'), position: [0.5, height + 0.045, 0.02], scale: [0.08, 0.09, 0.08], castShadow: false },
  ];
}

/** A phone booth in its own frame, built facing +z: the felt back at -z, the glass front at +z. */
function boothParts(oak: ThemeMaterials['wood'], glass: ThemeMaterials['window'], accent: Part['material']): Part[] {
  const w = 1.1;
  const d = 1.1;
  const { height, wall } = BOOTH;
  return [
    // Oak base and roof.
    { material: oak, position: [0, 0.04, 0], scale: [w, 0.08, d] },
    { material: oak, position: [0, height - 0.04, 0], scale: [w, 0.08, d] },
    // Felt back and side walls.
    { material: FELT, position: [0, height / 2, -d / 2 + wall / 2], scale: [w, height, wall] },
    { material: FELT_LIGHT, position: [-w / 2 + wall / 2, height / 2, 0], scale: [wall, height, d] },
    { material: FELT_LIGHT, position: [w / 2 - wall / 2, height / 2, 0], scale: [wall, height, d] },
    // Glass front in a slim black frame, with a door pull.
    { material: glass, position: [0, height / 2, d / 2 - 0.02], scale: [w - 0.1, height - 0.16, 0.012], castShadow: false },
    { material: BLACK, position: [-w / 2 + 0.05, height / 2, d / 2 - 0.02], scale: [0.04, height - 0.16, 0.04], castShadow: false },
    { material: BLACK, position: [w / 2 - 0.05, height / 2, d / 2 - 0.02], scale: [0.04, height - 0.16, 0.04], castShadow: false },
    { material: MATERIALS.metal, position: [w / 2 - 0.16, 1.05, d / 2 + 0.01], scale: [0.02, 0.4, 0.03], castShadow: false },
    // Bench with an accent cushion against the back, and a shelf to rest a laptop.
    { material: oak, position: [0, 0.23, -d / 2 + 0.28], scale: [w - 0.14, 0.3, 0.42] },
    { geometry: 'rounded', material: accent, position: [0, 0.42, -d / 2 + 0.28], scale: [w - 0.16, 0.08, 0.42] },
    { geometry: 'rounded', material: OATMEAL, position: [0, 0.78, -d / 2 + 0.1], scale: [w - 0.16, 0.5, 0.06], castShadow: false },
    { material: oak, position: [0, 0.98, d / 2 - 0.3], scale: [w - 0.14, 0.03, 0.3], castShadow: false },
    // A warm light panel in the roof.
    { material: surface('#fff4e5', 'matte'), position: [0, height - 0.085, 0], scale: [w - 0.3, 0.01, d - 0.3], castShadow: false },
  ];
}

/** Every booth, bar and window stool on a floor. */
export function boothProps(materials: ThemeMaterials): PlacedProp[] {
  const stool = stoolParts();
  const bars = [windowBarWest, windowBarEast].map((f): PlacedProp => ({
    // Back to the glass (local -z to the north), unturned.
    placement: { position: [f.center.x, 0, barBack(f) + BAR.depth / 2] },
    parts: barParts(materials.wood, f.width),
  }));
  // The stools are round with no back, so they need no turn.
  const stools = WINDOW_SEATS.map((s): PlacedProp => ({ placement: { position: [s.position.x, 0, s.position.z] }, parts: stool }));
  const accents = [SAGE, surface('#c46e4f', 'fabric')];
  const booths = [boothNorth, boothSouth].map((f, i): PlacedProp => ({
    // Built facing +z; turned by π/2 the glass front faces +x, into the room.
    placement: { position: [f.center.x, 0, f.center.z], rotationY: Math.PI / 2 },
    parts: boothParts(materials.wood, materials.window, accents[i] ?? SAGE),
  }));
  return [...bars, ...stools, ...booths];
}
