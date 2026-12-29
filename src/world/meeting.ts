import { AdditiveBlending, CanvasTexture, MeshBasicMaterial, SRGBColorSpace, type Material } from 'three';
import type { PlacedProp, Part } from './instancing.ts';
import { DECOR_FOOTPRINTS, MEETING_CHAIRS, MEETING_TABLE } from './layout.ts';
import type { ModelPlacement } from './lounge.ts';
import { glow, surface, tintedSurface } from './materials.ts';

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

let washMaterial: Material | null = null;
/** A soft warm wash fading down from the top of a cubby: additive, so it only brightens. */
function cubbyWash(): Material {
  if (washMaterial) return washMaterial;
  let map: CanvasTexture | null = null;
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  const ctx = canvas?.getContext('2d') ?? null;
  if (canvas && ctx) {
    canvas.width = 8;
    canvas.height = 64;
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,214,160,0.9)');
    g.addColorStop(0.45, 'rgba(255,200,140,0.25)');
    g.addColorStop(1, 'rgba(255,190,130,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 64);
    map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
  }
  washMaterial = new MeshBasicMaterial({ color: '#ffffff', map, transparent: true, opacity: map ? 0.55 : 0.08, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
  return washMaterial;
}

const COVE = glow('#ffd9a8');
const BOOKS = ['#2a3140', '#6e6253', '#8e8a85', '#3a3b3e', '#a79c8f', '#4a3324', '#7a2e2a'].map((c) => surface(c, 'matte'));
const CERAMIC = surface('#d8d2c8', 'satin');
const CERAMIC_DARK = surface('#2b2c2f', 'satin');
const TERRACOTTA = surface('#a6452c', 'satin');
const BRASS_DECOR = surface('#b8945a', 'metal');

/** A few considered objects for one cubby, centred on `x`, standing on `floor`: books, vases, a bowl, a brass piece. */
function cubbyObjects(kind: number, x: number, floor: number): Part[] {
  const books = (n: number, x0: number, lean = 0): Part[] =>
    Array.from({ length: n }, (_, i): Part => {
      const h = 0.19 + ((i * 37 + kind * 11) % 7) * 0.012;
      return { material: BOOKS[(i + kind) % BOOKS.length] ?? CERAMIC, position: [x0 + i * 0.032, floor + h / 2, -0.02], rotation: [0, 0, i === n - 1 ? lean : 0], scale: [0.026, h, 0.16], castShadow: false };
    });
  const stack = (n: number, x0: number): Part[] =>
    Array.from({ length: n }, (_, i): Part => ({ material: BOOKS[(i * 2 + kind) % BOOKS.length] ?? CERAMIC, position: [x0, floor + 0.015 + i * 0.03, 0], rotation: [0, i * 0.15, 0], scale: [0.2 - i * 0.02, 0.028, 0.15], castShadow: false }));
  switch (kind % 6) {
    case 0:
      return [...books(5, x - 0.17, -0.25), { geometry: 'planter', material: CERAMIC, position: [x + 0.1, floor, 0], scale: [0.11, 0.22, 0.11], castShadow: false }];
    case 1:
      return [...stack(3, x - 0.05), { geometry: 'sphere', material: BRASS_DECOR, position: [x - 0.05, floor + 0.15, 0], scale: [0.09, 0.09, 0.09], castShadow: false }];
    case 2:
      return [
        { geometry: 'planter', material: TERRACOTTA, position: [x - 0.08, floor, 0], scale: [0.13, 0.3, 0.13], castShadow: false },
        { geometry: 'planter', material: CERAMIC_DARK, position: [x + 0.1, floor, 0.02], scale: [0.09, 0.16, 0.09], castShadow: false },
      ];
    case 3:
      return [...books(7, x - 0.11)];
    case 4:
      return [
        { geometry: 'ring', material: BRASS_DECOR, position: [x, floor + 0.1, 0], scale: [0.2, 0.2, 0.2], castShadow: false },
        { material: CERAMIC_DARK, position: [x, floor + 0.015, 0], scale: [0.12, 0.03, 0.08], castShadow: false },
      ];
    default:
      return [...stack(2, x + 0.08), { geometry: 'tubBase', material: CERAMIC, position: [x - 0.1, floor + 0.03, 0], scale: [0.33, 0.6, 0.33], castShadow: false }];
  }
}

/**
 * A display shelf standing on the credenza against the wall, facing +z: a
 * walnut grid of 4 × 3 cubbies, each lit softly from a warm strip under the
 * shelf above, with a few considered objects. Freestanding, nothing on the wall.
 */
function displayShelfParts(): Part[] {
  const w = 1.8;
  const h = 1.05;
  const d = 0.28;
  const cols = 4;
  const rows = 3;
  const t = 0.025;
  const cellW = (w - t) / cols;
  const cellH = (h - t) / rows;
  const parts: Part[] = [{ material: WALNUT, position: [0, h / 2, -d / 2 + 0.01], scale: [w, h, 0.02], castShadow: false }];
  for (let c = 0; c <= cols; c++) parts.push({ material: WALNUT, position: [-w / 2 + t / 2 + c * cellW, h / 2, 0], scale: [t, h, d] });
  parts.push({ material: WALNUT, position: [0, h - t / 2, 0], scale: [w, t, d] });
  for (let r = 0; r < rows; r++) {
    const y = r * cellH;
    parts.push(
      { material: WALNUT, position: [0, y + t / 2, 0], scale: [w, t, d] },
      // A warm strip under the shelf above, near the front.
      { material: COVE, position: [0, y + cellH - 0.004, d / 2 - 0.05], scale: [w - 0.08, 0.008, 0.012], castShadow: false },
    );
    for (let c = 0; c < cols; c++) {
      const x = -w / 2 + t + c * cellW + (cellW - t) / 2;
      const floor = y + t;
      parts.push({ geometry: 'plane', material: cubbyWash(), position: [x, floor + (cellH - t) / 2, -d / 2 + 0.022], scale: [cellW - t - 0.01, cellH - t - 0.01, 1], castShadow: false });
      parts.push(...cubbyObjects(r * cols + c, x, floor));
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
