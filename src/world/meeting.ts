import { MeshStandardMaterial } from 'three';
import type { PlacedProp, Part } from './instancing.ts';
import { DECOR_FOOTPRINTS, MEETING_CHAIRS, MEETING_TABLE } from './layout.ts';
import type { ModelPlacement } from './lounge.ts';
import { surface, tintedSurface } from './materials.ts';

/**
 * The boardroom, after the user's reference photo: a long boat-shaped oak
 * table on dark splayed legs, slim navy leather swivel chairs on black star
 * bases, a dark walnut credenza on the west wall with a backlit display shelf
 * standing on it, and an abstract rug (`Cafe.tsx` paints it). The slat wall,
 * ceiling, cove light and the recessed screen belong to the room's shell.
 * A real money tree (Poly Haven `pachira_aquatica_01`) stands in a matte
 * black planter outside the east glass; a calathea sits on the credenza.
 */

const { meetingCredenza, lockerTree } = DECOR_FOOTPRINTS;

const BLACK = surface('#151619', 'satin');
const DARK_METAL = surface('#2a2b2f', 'metal');
const OAK = tintedSurface('#b07d50', 'oakVeneer', 0.9);
const WALNUT = tintedSurface('#4a3324', 'oakVeneer', 1.4);
const LEATHER = surface('#22304d', 'plastic');
const LEATHER_SEAM = surface('#18223a', 'satin');
const GAP = surface('#1a130e', 'matte');
const SOIL = surface('#2b2119', 'matte');
const PLANTER_BLACK = surface('#1d1e21', 'matte');
/** The shelf's lit back panel: warm light, as if from hidden LED strips. */
const BACKLIGHT = new MeshStandardMaterial({ color: '#3a2a1c', emissive: '#ffa954', emissiveIntensity: 1.3, roughness: 0.8 });
const ORNAMENTS = [surface('#b8945a', 'metal'), surface('#d9d3c7', 'satin'), surface('#a6452c', 'satin'), surface('#2f3a4a', 'satin')] as const;

/** Seat height of the meeting chairs: where the characters sit. */
export const MEETING_CHAIR_SEAT = 0.47;
export const CREDENZA_H = 0.72;
const PLANTER = { radius: 0.25, height: 0.55 } as const;

/** The rug under the table and chairs: centre and size on the floor. */
export const MEETING_RUG = { x: MEETING_TABLE.center.x, z: MEETING_TABLE.center.z, width: 5.6, depth: 3.3 } as const;

/** The table, centred on its own origin: the oak top on two splayed dark slab legs joined by a beam, with flush power ports. */
function tableParts(): Part[] {
  const { length, width, height } = MEETING_TABLE;
  const legX = length / 2 - 0.55;
  // At each end a pair of slim posts, feet splayed outwards towards the table's end.
  const legs: Part[] = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz): Part => ({
      geometry: 'taperLeg',
      material: DARK_METAL,
      position: [sx * (legX + 0.07), (height - 0.04) / 2, sz * width * 0.28],
      scale: [0.075, height - 0.02, 0.075],
      rotation: [0, 0, sx * 0.22],
    })),
  );
  return [
    ...legs,
    { material: DARK_METAL, position: [0, height - 0.07, 0], scale: [legX * 2 + 0.1, 0.04, width * 0.62], castShadow: false },
    { geometry: 'boatTop', material: OAK, position: [0, height - 0.02, 0] },
    ...[-0.7, 0.7].map((dx): Part => ({ material: BLACK, position: [dx, height + 0.002, 0], scale: [0.16, 0.004, 0.1], castShadow: false })),
  ];
}

/** A slim swivel chair facing +z: black five-star base and column, a navy leather seat with a welt, a curved leather back, slim black arms. */
function chairParts(): Part[] {
  const s = MEETING_CHAIR_SEAT;
  return [
    { geometry: 'chairBase', material: BLACK },
    { geometry: 'cylinder', material: BLACK, position: [0, 0.27, 0], scale: [0.05, 0.3, 0.05] },
    { material: BLACK, position: [0, s - 0.07, 0], scale: [0.26, 0.03, 0.24], castShadow: false },
    { geometry: 'leatherSeat', material: LEATHER, position: [0, s - 0.04, 0.02] },
    { material: LEATHER_SEAM, position: [0, s - 0.04, 0.02], scale: [0.505, 0.006, 0.485], castShadow: false },
    { geometry: 'leatherBack', material: LEATHER, position: [0, s + 0.04, 0.04], rotation: [-0.08, 0, 0] },
    ...[-1, 1].flatMap((sx): Part[] => [
      { material: BLACK, position: [sx * 0.25, s + 0.08, 0], scale: [0.02, 0.18, 0.02], castShadow: false },
      { geometry: 'rounded', material: BLACK, position: [sx * 0.25, s + 0.18, 0.02], scale: [0.045, 0.025, 0.26], castShadow: false },
    ]),
  ];
}

/** The credenza in its own frame, long side along x, facing +z: walnut with four doors on a recessed black plinth. */
function credenzaParts(): Part[] {
  const length = meetingCredenza.depth;
  const depth = meetingCredenza.width;
  const body = CREDENZA_H - 0.08;
  const parts: Part[] = [
    { material: BLACK, position: [0, 0.04, -0.02], scale: [length - 0.08, 0.08, depth - 0.08], castShadow: false },
    { material: WALNUT, position: [0, 0.08 + body / 2, 0], scale: [length, body, depth] },
  ];
  for (let i = 1; i < 4; i++) {
    parts.push({ material: GAP, position: [-length / 2 + (length / 4) * i, 0.08 + body / 2, depth / 2 + 0.002], scale: [0.006, body - 0.04, 0.004], castShadow: false });
  }
  return parts;
}

/**
 * A display shelf standing on the credenza against the wall, facing +z: a
 * walnut grid of 4 × 3 cubbies in front of a warm lit back, with a few
 * ornaments. Freestanding, so nothing is fixed to the wall.
 */
function displayShelfParts(): Part[] {
  const w = 1.8;
  const h = 1.05;
  const d = 0.26;
  const cols = 4;
  const rows = 3;
  const t = 0.025;
  const parts: Part[] = [{ material: BACKLIGHT, position: [0, h / 2, -d / 2 + 0.01], scale: [w - 0.02, h - 0.02, 0.01], castShadow: false }];
  for (let c = 0; c <= cols; c++) parts.push({ material: WALNUT, position: [-w / 2 + (w / cols) * c, h / 2, 0], scale: [t, h, d] });
  for (let r = 0; r <= rows; r++) parts.push({ material: WALNUT, position: [0, (h / rows) * r, 0], scale: [w + t, t, d] });
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      if ((c + r * 2) % 3 === 2) continue;
      const x = -w / 2 + (w / cols) * (c + 0.5);
      const y = (h / rows) * r + t / 2;
      const m = ORNAMENTS[(c + r) % ORNAMENTS.length] ?? BLACK;
      const tall = (c * 3 + r) % 2 === 0;
      parts.push(
        tall
          ? { geometry: 'cylinder', material: m, position: [x, y + 0.11, 0], scale: [0.08, 0.22, 0.08], castShadow: false }
          : { geometry: 'sphere', material: m, position: [x, y + 0.07, 0], scale: [0.13, 0.13, 0.13], castShadow: false },
      );
    }
  }
  return parts;
}

/** A tapered planter with a rolled lip and soil, `radius` at the lip. */
function planterParts(finish: Part['material'], radius: number = PLANTER.radius, height: number = PLANTER.height): Part[] {
  return [
    { geometry: 'planter', material: finish, scale: [radius * 2, height, radius * 2] },
    { geometry: 'disc', material: SOIL, position: [0, height * 0.95, 0], scale: [radius * 1.86, 0.01, radius * 1.86], castShadow: false },
  ];
}

const CREDENZA_POT = { radius: 0.12, height: 0.18 } as const;
/** The credenza's back sits on the wall; it faces east into the room. */
const credenzaAt = meetingCredenza.center;

/** Every code-built piece of the meeting room, plus the planters. */
export function meetingProps(): PlacedProp[] {
  const chair = chairParts();
  const { center } = MEETING_TABLE;
  return [
    { placement: { position: [center.x, 0, center.z] }, parts: tableParts() },
    // Built facing +z; a sitter with yaw y faces (-sin y, -cos y), so the chair turns by y + π.
    ...MEETING_CHAIRS.map((c): PlacedProp => ({ placement: { position: [c.x, 0, c.z], rotationY: c.yaw + Math.PI }, parts: chair })),
    { placement: { position: [credenzaAt.x, 0, credenzaAt.z], rotationY: Math.PI / 2 }, parts: credenzaParts() },
    { placement: { position: [credenzaAt.x - 0.08, CREDENZA_H, credenzaAt.z], rotationY: Math.PI / 2 }, parts: displayShelfParts() },
    { placement: { position: [credenzaAt.x + 0.05, CREDENZA_H, credenzaAt.z + 0.95] }, parts: planterParts(PLANTER_BLACK, CREDENZA_POT.radius, CREDENZA_POT.height) },
    { placement: { position: [lockerTree.center.x, 0, lockerTree.center.z] }, parts: planterParts(PLANTER_BLACK) },
  ];
}

/** Real plants: the money tree in its planter, a calathea on the credenza. */
export const MEETING_PLANTS: readonly ModelPlacement[] = [
  { model: 'money_tree', x: lockerTree.center.x, y: PLANTER.height - 0.03, z: lockerTree.center.z, rotationY: 2.4, scale: 0.92 },
  { model: 'calathea', x: credenzaAt.x + 0.05, y: CREDENZA_H + CREDENZA_POT.height * 0.93, z: credenzaAt.z + 0.95, rotationY: 0.3, scale: 0.8 },
];
