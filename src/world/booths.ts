import type { PlacedProp, Part } from './instancing.ts';
import { DECOR_FOOTPRINTS, type Footprint } from './layout.ts';
import { glow, surface, tintedSurface, type ThemeMaterials } from './materials.ts';
import { BRASS, LAMP_GLOW } from './softFurniture.ts';
import type { Seat } from './seats.ts';

/**
 * Quiet places: two walnut phone booths lined with dark felt and fronted with
 * glass against the west wall, and smoked-oak bars with leather stools and
 * brass lamps along the north glass, for working with a view. Code-built and batched with the other props.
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

const BLACK = surface('#151619', 'satin');
const WALNUT = tintedSurface('#4a3324', 'oakVeneer', 1.4);
const SMOKED_OAK = tintedSurface('#7a5a3e', 'oakVeneer', 1.1);
/** Acoustic felt lining the booths, near black with a warm cast. */
const FELT = tintedSurface('#2a2826', 'carpet', 2);
const FELT_CEILING = surface('#1f1e1d', 'fabric');
const LEATHER = surface('#2a2420', 'plastic');
const COVE = glow('#ffd9a8');
const CERAMIC = surface('#d8d2c8', 'satin');

/** A window bar `width` wide in its own frame: back at local z = -depth/2, facing +z (south). */
function barParts(width: number): Part[] {
  const { height, depth } = BAR;
  const top = 0.05;
  return [
    // A thick smoked-oak top with a dark edge band, on two black steel frames.
    { material: SMOKED_OAK, position: [0, height - top / 2, 0], scale: [width, top, depth] },
    { material: BLACK, position: [0, height - top - 0.015, 0], scale: [width - 0.1, 0.03, depth - 0.1], castShadow: false },
    ...[-1, 1].flatMap((s): Part[] => [
      { material: BLACK, position: [s * (width / 2 - 0.18), (height - top) / 2, 0], scale: [0.05, height - top, 0.05] },
      { material: BLACK, position: [s * (width / 2 - 0.18), 0.015, 0], scale: [0.06, 0.03, depth - 0.08], castShadow: false },
    ]),
    // A brass foot rail on the stool side.
    { geometry: 'cylinder', material: BRASS, position: [0, 0.24, depth / 2 - 0.04], scale: [0.028, width - 0.3, 0.028], rotation: [0, 0, Math.PI / 2], castShadow: false },
    // Brass reading lamps between the stools and a cup left on the bar.
    ...[-0.48, 0.48].flatMap((x): Part[] => [
      { geometry: 'disc', material: BRASS, position: [x, height + 0.008, -depth / 2 + 0.08], scale: [0.11, 0.016, 0.11], castShadow: false },
      { geometry: 'cylinder', material: BRASS, position: [x, height + 0.16, -depth / 2 + 0.08], scale: [0.012, 0.3, 0.012], castShadow: false },
      { geometry: 'lampDome', material: BRASS, position: [x, height + 0.3, -depth / 2 + 0.1], scale: [0.2, 0.12, 0.2], castShadow: false },
      { geometry: 'disc', material: LAMP_GLOW, position: [x, height + 0.302, -depth / 2 + 0.1], scale: [0.18, 0.004, 0.18], castShadow: false },
    ]),
    { geometry: 'cylinder', material: CERAMIC, position: [0.2, height + 0.045, 0.02], scale: [0.08, 0.09, 0.08], castShadow: false },
  ];
}

/** A bar stool in its own frame: black steel legs and footring, a padded leather seat. */
function barStoolParts(): Part[] {
  const legs: Part[] = [0, 1, 2, 3].map((i): Part => {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const splay = 0.08;
    return {
      geometry: 'cylinder',
      material: BLACK,
      position: [Math.sin(a) * 0.13, STOOL_SEAT / 2 - 0.03, Math.cos(a) * 0.13],
      scale: [0.02, STOOL_SEAT - 0.05, 0.02],
      rotation: [Math.cos(a) * splay, 0, -Math.sin(a) * splay],
    };
  });
  return [
    ...legs,
    { geometry: 'ring', material: BRASS, position: [0, 0.26, 0], scale: [0.34, 0.34, 0.1], rotation: [Math.PI / 2, 0, 0], castShadow: false },
    { geometry: 'disc', material: BLACK, position: [0, STOOL_SEAT - 0.05, 0], scale: [0.34, 0.02, 0.34], castShadow: false },
    { geometry: 'tubCushion', material: LEATHER, position: [0, STOOL_SEAT - 0.035, 0], scale: [0.76, 0.9, 0.76] },
  ];
}

/** A phone booth in its own frame, built facing +z: the back at -z, the glass front at +z. */
function boothParts(glass: ThemeMaterials['window'], accent: Part['material']): Part[] {
  const w = 1.1;
  const d = 1.1;
  const { height, wall } = BOOTH;
  const inner = 0.02;
  const glassH = height - 0.24;
  return [
    // Walnut plinth and roof.
    { material: WALNUT, position: [0, 0.05, 0], scale: [w, 0.1, d] },
    { material: WALNUT, position: [0, height - 0.07, 0], scale: [w, 0.14, d] },
    { material: BLACK, position: [0, 0.101, 0.03], scale: [w - 2 * wall - 0.01, 0.004, d - 0.1], castShadow: false },
    // Walnut outer walls lined with dark acoustic felt.
    { material: WALNUT, position: [0, height / 2, -d / 2 + wall / 2], scale: [w, height, wall] },
    { material: FELT, position: [0, height / 2, -d / 2 + wall + inner / 2], scale: [w - 2 * wall, height - 0.24, inner], castShadow: false },
    ...[-1, 1].flatMap((s): Part[] => [
      { material: WALNUT, position: [s * (w / 2 - wall / 2), height / 2, 0], scale: [wall, height, d] },
      { material: FELT, position: [s * (w / 2 - wall - inner / 2), height / 2, -0.01], scale: [inner, height - 0.24, d - wall - 0.06], castShadow: false },
    ]),
    { material: FELT_CEILING, position: [0, height - 0.141, 0], scale: [w - 2 * wall, 0.002, d - wall], castShadow: false },
    // A hidden warm strip under the front of the roof, washing down the glass.
    { material: COVE, position: [0, height - 0.15, d / 2 - 0.1], scale: [w - 2 * wall - 0.04, 0.008, 0.02], castShadow: false },
    // Near-frameless glass front: a thin black header and sill, a slim pull.
    { material: glass, position: [0, 0.1 + glassH / 2, d / 2 - 0.025], scale: [w - 2 * wall, glassH, 0.012], castShadow: false },
    { material: BLACK, position: [0, height - 0.15, d / 2 - 0.025], scale: [w - 2 * wall, 0.02, 0.03], castShadow: false },
    { material: BLACK, position: [0, 0.11, d / 2 - 0.025], scale: [w - 2 * wall, 0.02, 0.03], castShadow: false },
    { material: BLACK, position: [w / 2 - wall - 0.012, 0.1 + glassH / 2, d / 2 - 0.025], scale: [0.024, glassH, 0.03], castShadow: false },
    { material: BRASS, position: [w / 2 - 0.17, 1.05, d / 2 - 0.005], scale: [0.018, 0.42, 0.018], castShadow: false },
    // A walnut bench with an upholstered seat and back pad.
    { material: WALNUT, position: [0, 0.25, -d / 2 + wall + 0.22], scale: [w - 2 * wall, 0.3, 0.42] },
    { geometry: 'rounded', material: accent, position: [0, 0.44, -d / 2 + wall + 0.22], scale: [w - 2 * wall - 0.02, 0.09, 0.42] },
    { geometry: 'rounded', material: accent, position: [0, 0.8, -d / 2 + wall + 0.05], scale: [w - 2 * wall - 0.06, 0.48, 0.07], castShadow: false },
    // A walnut shelf for a laptop, with a small vase.
    { material: WALNUT, position: [0, 0.98, d / 2 - 0.32], scale: [w - 2 * wall, 0.03, 0.26], castShadow: false },
    { geometry: 'planter', material: CERAMIC, position: [-0.3, 0.995, d / 2 - 0.36], scale: [0.08, 0.14, 0.08], castShadow: false },
  ];
}

/** Every booth, bar and window stool on a floor. */
export function boothProps(materials: ThemeMaterials): PlacedProp[] {
  const stool = barStoolParts();
  const bars = [windowBarWest, windowBarEast].map((f): PlacedProp => ({
    // Back to the glass (local -z to the north), unturned.
    placement: { position: [f.center.x, 0, barBack(f) + BAR.depth / 2] },
    parts: barParts(f.width),
  }));
  // The stools are round with no back, so they need no turn.
  const stools = WINDOW_SEATS.map((s): PlacedProp => ({ placement: { position: [s.position.x, 0, s.position.z] }, parts: stool }));
  const accents = [tintedSurface('#22304d', 'boucle', 4), tintedSurface('#8a4a2e', 'boucle', 4)];
  const booths = [boothNorth, boothSouth].map((f, i): PlacedProp => ({
    // Built facing +z; turned by π/2 the glass front faces +x, into the room.
    placement: { position: [f.center.x, 0, f.center.z], rotationY: Math.PI / 2 },
    parts: boothParts(materials.window, accents[i] ?? FELT),
  }));
  return [...bars, ...stools, ...booths];
}
