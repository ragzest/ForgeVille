import type { Portfolio } from '../office/portfolio.ts';
import { chairParts, monitorBodyParts } from './props.ts';
import { laptopParts, deskLampParts } from './decor.ts';
import { FLOOR, WALL, lobbyColliders, type Footprint, type Point2 } from './layout.ts';
import type { ColorRug } from './rugShapes.ts';
import type { ModelPlacement } from './lounge.ts';
import { AdditiveBlending, CanvasTexture, MeshBasicMaterial, SRGBColorSpace, type Material } from 'three';
import { glow, surface, type ThemeMaterials } from './materials.ts';
import type { Part, PlacedProp } from './instancing.ts';
import type { Box2 } from './player/movement.ts';

/**
 * The ground floor as data: mission control for the CEO and the owner.
 *
 * - A video wall on the west wall shows every project at once (from
 *   `portfolio()`), with a three-seat command desk facing it.
 * - The CEO's office is the north-east glass room, the boardroom the
 *   south-west one; the owner / chief of staff sits beside the CEO's office.
 * - Reception faces the lifts, with the company name on the wall behind it,
 *   a lounge for visitors, and a building directory by the lifts.
 */

/** Video wall on the west wall, facing east. */
export const VIDEO_WALL = { z: -1.5, width: 6.4, height: 2.1, bottom: 0.6, x: -FLOOR.width / 2 + 0.06 } as const;
/** Where the visitor stands to use the wall. */
export const VIDEO_WALL_FOOTPRINT: Footprint = { center: { x: VIDEO_WALL.x + 0.1, z: VIDEO_WALL.z }, width: 0.2, depth: VIDEO_WALL.width };

export const DESK_TOP = { height: 0.74, depth: 0.8, width: 1.7 } as const;

/** Command desk: three desks in a shallow arc facing the wall, chairs on the east side. */
export const COMMAND_DESKS: readonly { readonly center: Point2; readonly rotationY: number }[] = [
  { center: { x: -7.2, z: -3.5 }, rotationY: Math.PI / 2 + 0.28 },
  { center: { x: -7.6, z: -1.5 }, rotationY: Math.PI / 2 },
  { center: { x: -7.2, z: 0.5 }, rotationY: Math.PI / 2 - 0.28 },
];

/** CEO desk in the north-east glass room, facing south across the room. */
export const CEO_DESK = { center: { x: 8.7, z: -5.9 }, width: 2.0, depth: 0.95 } as const;
export const CEO_GUEST_CHAIRS: readonly Point2[] = [
  { x: 8.1, z: -4.4 },
  { x: 9.3, z: -4.4 },
];
/** Owner / chief of staff, just outside the CEO's office. */
export const OWNER_DESK = { center: { x: 2.6, z: -5.6 }, width: 1.7, depth: 0.8 } as const;

/** Boardroom table in the south-west glass room. */
export const BOARD_TABLE = { center: { x: -8.6, z: 5.7 }, width: 3.6, depth: 1.2 } as const;
export const BOARD_CHAIRS: readonly { readonly at: Point2; readonly rotationY: number }[] = [
  ...[-1.2, 0, 1.2].map((dx) => ({ at: { x: BOARD_TABLE.center.x + dx, z: BOARD_TABLE.center.z - 1.0 }, rotationY: Math.PI })),
  ...[-1.2, 0, 1.2].map((dx) => ({ at: { x: BOARD_TABLE.center.x + dx, z: BOARD_TABLE.center.z + 1.0 }, rotationY: 0 })),
  { at: { x: BOARD_TABLE.center.x - 2.25, z: BOARD_TABLE.center.z }, rotationY: -Math.PI / 2 },
  { at: { x: BOARD_TABLE.center.x + 2.25, z: BOARD_TABLE.center.z }, rotationY: Math.PI / 2 },
];

/** Reception desk facing north into the lobby, the company name on the wall behind. */
export const RECEPTION_DESK = { center: { x: 1.6, z: 5.6 }, width: 2.8, depth: 0.8, height: 1.08 } as const;
export const BRAND_WALL = { x: 1.6, width: 3.6, height: 0.8, y: 1.9 } as const;
/** Walnut-slat feature wall behind reception, on the south wall; the name sits on it. */
export const FEATURE_WALL = { x: 1.6, width: 5.6 } as const;
/** Building directory beside the lifts. */
export const DIRECTORY = { x: 10.3, width: 1.4, height: 1.9, bottom: 0.7 } as const;

/** Visitor lounge: a sofa, two armchairs, a low table. */
export const LOUNGE = { sofa: { x: -2.2, z: 6.9 }, table: { x: -2.2, z: 5.6 }, chairs: [{ x: -3.9, z: 5.6 }, { x: -0.5, z: 5.6 }] } as const;

/** Lit shelving on the CEO office's solid north wall, behind the desk. */
export const SHELVING = { center: { x: 8.6, z: -7.76 }, width: 3.6, height: 2.3, depth: 0.4 } as const;

/** Indoor planting bed along the boardroom glass, beside the lounge. */
export const PLANTING_BED = { center: { x: -4.55, z: 5.7 }, width: 0.6, depth: 3.4, height: 0.42 } as const;
/** Plants in the bed, every 0.42 m. */
export const BED_PLANTS: readonly Point2[] = Array.from({ length: 8 }, (_, i) => ({ x: PLANTING_BED.center.x + (i % 2 === 0 ? -0.08 : 0.08), z: PLANTING_BED.center.z - 1.47 + i * 0.42 }));

export const PLANTS: readonly Point2[] = [
  { x: -11.4, z: -7.4 },
  { x: -4.4, z: 3.0 },
  { x: 4.7, z: -7.4 },
  { x: 11.4, z: 2.2 },
  { x: 4.7, z: 7.4 },
  { x: -0.2, z: 7.4 },
  // More greenery: by the command desks, the CEO office and the boardroom glass.
  { x: -11.4, z: 2.4 },
  { x: -11.4, z: -5.4 },
  { x: 6.4, z: -4.2 },
  { x: -5.4, z: 7.4 },
  { x: -4.4, z: -7.4 },
  // Big planting either side of reception.
  { x: -0.6, z: 6.9 },
  { x: 3.9, z: 6.9 },
];

const box = (center: Point2, width: number, depth: number, pad = 0): Box2 => ({
  minX: center.x - width / 2 - pad,
  maxX: center.x + width / 2 + pad,
  minZ: center.z - depth / 2 - pad,
  maxZ: center.z + depth / 2 + pad,
});

/** What the visitor cannot walk through on the ground floor. */
export function missionControlColliders(): Box2[] {
  return [
    ...lobbyColliders(),
    // Command desks with their chairs.
    box({ x: -7.1, z: -1.5 }, 1.6, 6.0),
    box(CEO_DESK.center, CEO_DESK.width, CEO_DESK.depth + 1.2),
    box(OWNER_DESK.center, OWNER_DESK.width, OWNER_DESK.depth + 1.1),
    box(BOARD_TABLE.center, BOARD_TABLE.width + 1.0, BOARD_TABLE.depth + 1.4),
    box(RECEPTION_DESK.center, RECEPTION_DESK.width, RECEPTION_DESK.depth + 1.2),
    box(LOUNGE.sofa, 2.2, 0.9),
    box(LOUNGE.table, 1.1, 0.6),
    ...LOUNGE.chairs.map((c) => box(c, 0.8, 0.8)),
    ...PLANTS.map((p) => box(p, 0.5, 0.5)),
    box(SHELVING.center, SHELVING.width, SHELVING.depth),
    box(PLANTING_BED.center, PLANTING_BED.width, PLANTING_BED.depth),
  ];
}

// ---------------------------------------------------------------------------
// Furniture as instanced parts.

// Style guide v4 (the user's executive-office photos): dark walnut, charcoal,
// polished stone, black metal and hidden warm light; colour stays restrained.
const WALNUT = surface('#4A3324', 'satin');
const WHITE_OAK = surface('#6B4A33', 'satin');
const STEEL = surface('#151619', 'satin');
const LEATHER = surface('#2A3140', 'fabric');
const CHARCOAL = surface('#2B2C2F', 'satin');
const SLAT = surface('#6B4A33', 'satin');
const STONE = surface('#8E8A85', 'satin');
const BRASS = surface('#B8945A', 'metal');
const PENDANT_SHADE = surface('#151619', 'satin');
const PENDANT_LIGHT = glow('#FFE2B8');
/** Hidden warm LED strip (3000 K). */
const COVE = glow('#FFD9A8');

/** A desk on two slab legs, facing -z, with a monitor pair or a laptop. */
function deskParts(width: number, depth: number, top = WALNUT): Part[] {
  return [
    { material: top, position: [0, DESK_TOP.height - 0.02, 0], scale: [width, 0.04, depth] },
    { material: STEEL, position: [-width / 2 + 0.06, (DESK_TOP.height - 0.04) / 2, 0], scale: [0.04, DESK_TOP.height - 0.04, depth - 0.1] },
    { material: STEEL, position: [width / 2 - 0.06, (DESK_TOP.height - 0.04) / 2, 0], scale: [0.04, DESK_TOP.height - 0.04, depth - 0.1] },
    { material: STEEL, position: [0, DESK_TOP.height - 0.3, -depth / 2 + 0.05], scale: [width - 0.15, 0.3, 0.02], castShadow: false },
  ];
}

const shift = (parts: readonly Part[], dx: number, dy: number, dz: number, ry = 0): Part[] =>
  parts.map((p) => {
    const [x, y, z] = p.position ?? [0, 0, 0];
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    const [rx, rry, rz] = p.rotation ?? [0, 0, 0];
    return { ...p, position: [x * cos + z * sin + dx, y + dy, -x * sin + z * cos + dz], rotation: [rx, rry + ry, rz] };
  });


const SOIL = surface('#2A211A', 'matte');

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
const BOOKS = ['#2A3140', '#6E6253', '#8E8A85', '#3A3B3E', '#A79C8F', '#4A3324'].map((c) => surface(c, 'matte'));
const CERAMIC = surface('#D8D2C8', 'satin');
const CERAMIC_DARK = surface('#2B2C2F', 'satin');

/** A few considered objects for one cubby, `width` wide, standing on `floor`. */
function cubbyObjects(kind: number, x: number, floor: number, width: number): Part[] {
  const books = (n: number, x0: number, lean = 0): Part[] =>
    Array.from({ length: n }, (_, i): Part => {
      const h = 0.2 + ((i * 37) % 7) * 0.012;
      return { material: BOOKS[(i + kind) % BOOKS.length] ?? CERAMIC, position: [x0 + i * 0.032, floor + h / 2, -0.04], rotation: [0, 0, i === n - 1 ? lean : 0], scale: [0.026, h, 0.17], castShadow: false };
    });
  switch (kind) {
    case 0:
      // Upright books and a white vase.
      return [...books(6, x - width / 2 + 0.08), { geometry: 'cylinder', material: CERAMIC, position: [x + 0.18, floor + 0.13, 0], scale: [0.11, 0.26, 0.11], castShadow: false }];
    case 1:
      // A stack of books lying flat, a brass ball on top.
      return [
        ...[0, 1, 2].map((i): Part => ({ material: BOOKS[i + 1] ?? CERAMIC, position: [x - 0.05, floor + 0.02 + i * 0.04, -0.02], scale: [0.3 - i * 0.03, 0.036, 0.21], castShadow: false })),
        { geometry: 'blob', material: BRASS, position: [x - 0.05, floor + 0.17, -0.02], scale: [0.08, 0.08, 0.08], castShadow: false },
      ];
    case 2:
      // Two dark ceramic vessels, tall and short.
      return [
        { geometry: 'cylinder', material: CERAMIC_DARK, position: [x - 0.1, floor + 0.16, -0.03], scale: [0.09, 0.32, 0.09], castShadow: false },
        { geometry: 'cylinder', material: CERAMIC, position: [x + 0.08, floor + 0.07, 0], scale: [0.16, 0.14, 0.16], castShadow: false },
      ];
    case 3:
      // Left empty: lit space is part of the display.
      return [];
    case 4:
      // A framed print leaning on the back, with a small bowl.
      return [
        { material: STEEL, position: [x - 0.04, floor + 0.16, -0.12], rotation: [-0.12, 0, 0], scale: [0.3, 0.32, 0.02], castShadow: false },
        { material: CERAMIC, position: [x - 0.04, floor + 0.16, -0.108], rotation: [-0.12, 0, 0], scale: [0.24, 0.26, 0.004], castShadow: false },
        { geometry: 'cylinder', material: BRASS, position: [x + 0.2, floor + 0.025, 0.03], scale: [0.14, 0.05, 0.14], castShadow: false },
      ];
    default:
      // Books leaning against a bookend.
      return [...books(4, x - 0.1, 0.25), { material: CERAMIC_DARK, position: [x + 0.06, floor + 0.08, -0.04], scale: [0.04, 0.16, 0.16], castShadow: false }];
  }
}

/** A lit shelving unit, front facing +z: closed doors below, four by three lit cubbies above. */
function shelvingParts(): Part[] {
  const { width: w, height: h, depth: d } = SHELVING;
  const base = 0.75;
  const cols = 4;
  const rows = 3;
  const t = 0.03;
  const cellW = (w - t) / cols;
  const cellH = (h - base - t) / rows;
  const parts: Part[] = [
    { material: CHARCOAL, position: [0, base / 2, 0], scale: [w, base, d] },
    { material: STEEL, position: [0, base / 2, d / 2 + 0.001], scale: [0.004, base - 0.04, 0.002], castShadow: false },
    { material: WALNUT, position: [0, base + (h - base) / 2, -d / 2 + 0.01], scale: [w, h - base, 0.02], castShadow: false },
    { material: STEEL, position: [0, h - t / 2, 0], scale: [w, t, d] },
    { material: COVE, position: [0, 0.02, d / 2 - 0.04], scale: [w - 0.1, 0.01, 0.01], castShadow: false },
  ];
  for (let c = 0; c <= cols; c++) parts.push({ material: STEEL, position: [-w / 2 + t / 2 + c * cellW, base + (h - base) / 2, 0], scale: [t, h - base, d], castShadow: false });
  for (let r = 0; r < rows; r++) {
    const y = base + r * cellH;
    parts.push({ material: STEEL, position: [0, y + t / 2, 0], scale: [w, t, d], castShadow: false });
    // Warm strip under the shelf above, near the front.
    parts.push({ material: COVE, position: [0, y + cellH - 0.005, d / 2 - 0.06], scale: [w - 0.1, 0.008, 0.012], castShadow: false });
    for (let c = 0; c < cols; c++) {
      const x = -w / 2 + t + c * cellW + cellW / 2;
      const floor = y + t;
      parts.push({ geometry: 'plane', material: cubbyWash(), position: [x, floor + (cellH - t) / 2, -d / 2 + 0.025], scale: [cellW - t - 0.01, cellH - t - 0.01, 1], castShadow: false });
      parts.push(...cubbyObjects((r * cols + c) % 6, x, floor, cellW - t));
    }
  }
  return parts;
}

/**
 * A low lounge chair facing +z, 0.78 wide: a deep rounded seat on a recessed
 * black plinth, and a curved back that wraps into low arms, all upholstered.
 */
function loungeChairParts(fabric: Material): Part[] {
  const w = 0.78;
  const d = 0.76;
  return [
    { material: STEEL, position: [0, 0.03, 0], scale: [w - 0.14, 0.06, d - 0.14], castShadow: false },
    { geometry: 'rounded', material: fabric, position: [0, 0.22, 0.02], scale: [w - 0.08, 0.3, d - 0.06] },
    { geometry: 'rounded', material: fabric, position: [0, 0.42, 0.06], scale: [w - 0.24, 0.1, d - 0.26] },
    // The wrap: a back and two arms, each a soft rounded block.
    { geometry: 'rounded', material: fabric, position: [0, 0.5, -d / 2 + 0.1], rotation: [-0.12, 0, 0], scale: [w, 0.5, 0.2] },
    { geometry: 'rounded', material: fabric, position: [-w / 2 + 0.08, 0.42, 0.02], rotation: [0, 0.12, 0], scale: [0.16, 0.34, d - 0.12] },
    { geometry: 'rounded', material: fabric, position: [w / 2 - 0.08, 0.42, 0.02], rotation: [0, -0.12, 0], scale: [0.16, 0.34, d - 0.12] },
  ];
}

/** A low, deep three-seat sofa facing +z, 2.1 wide, on a recessed black plinth. */
function sofaParts(fabric: Material): Part[] {
  const w = 2.1;
  const d = 0.9;
  return [
    { material: STEEL, position: [0, 0.03, 0], scale: [w - 0.16, 0.06, d - 0.16], castShadow: false },
    { geometry: 'rounded', material: fabric, position: [0, 0.2, 0.02], scale: [w, 0.28, d] },
    ...[-0.64, 0, 0.64].map((x): Part => ({ geometry: 'rounded', material: fabric, position: [x, 0.39, 0.08], scale: [0.62, 0.12, d - 0.3] })),
    { geometry: 'rounded', material: fabric, position: [0, 0.55, -d / 2 + 0.12], rotation: [-0.1, 0, 0], scale: [w - 0.04, 0.48, 0.24] },
    { geometry: 'rounded', material: fabric, position: [-w / 2 + 0.09, 0.4, 0.02], scale: [0.18, 0.3, d - 0.04] },
    { geometry: 'rounded', material: fabric, position: [w / 2 - 0.09, 0.4, 0.02], scale: [0.18, 0.3, d - 0.04] },
  ];
}

/** Every piece of furniture on the ground floor. */
export function missionControlProps(materials: ThemeMaterials): PlacedProp[] {
  const props: PlacedProp[] = [];
  const monitor = monitorBodyParts();
  const chair = chairParts(materials);
  for (const desk of COMMAND_DESKS) {
    props.push({
      placement: { position: [desk.center.x, 0, desk.center.z], rotationY: desk.rotationY },
      parts: [
        ...deskParts(DESK_TOP.width, DESK_TOP.depth),
        ...shift(monitor, -0.42, DESK_TOP.height, -0.2),
        ...shift(monitor, 0.42, DESK_TOP.height, -0.2),
        ...shift(chair, 0, 0, 0.75),
      ],
    });
  }
  // CEO: a sculpted dark-walnut desk facing south. A raked slab leg holds the
  // west end, a charcoal pedestal with a return the east end, and a leather
  // inlay runs down the top. A high-backed leather chair sits behind it.
  const cw = CEO_DESK.width;
  const cd = CEO_DESK.depth;
  props.push({
    placement: { position: [CEO_DESK.center.x, 0, CEO_DESK.center.z], rotationY: Math.PI },
    parts: [
      // A thin top that tapers under its edge: a 3 cm slab over a darker inset bevel.
      { material: WALNUT, position: [0, DESK_TOP.height - 0.015, 0], scale: [cw, 0.03, cd] },
      { material: CHARCOAL, position: [0, DESK_TOP.height - 0.04, 0.02], scale: [cw - 0.12, 0.02, cd - 0.14], castShadow: false },
      { material: LEATHER, position: [0.15, DESK_TOP.height + 0.001, -0.08], scale: [cw * 0.5, 0.003, cd * 0.42], castShadow: false },
      // An angled blade leg at the west end, raked inwards, on a slim foot.
      { material: WALNUT, position: [-cw / 2 + 0.24, (DESK_TOP.height - 0.05) / 2, 0], rotation: [0, 0, -0.42], scale: [0.045, (DESK_TOP.height - 0.05) / Math.cos(0.42), cd - 0.25] },
      { material: STEEL, position: [-cw / 2 + 0.39, 0.008, 0], scale: [0.22, 0.016, cd - 0.25], castShadow: false },
      // A floating drawer pedestal at the east end, set back on a shadow plinth.
      { material: CHARCOAL, position: [cw / 2 - 0.32, 0.1 + (DESK_TOP.height - 0.16) / 2, 0.08], scale: [0.5, DESK_TOP.height - 0.16, cd - 0.12] },
      { material: STEEL, position: [cw / 2 - 0.32, 0.05, 0.08], scale: [0.42, 0.1, cd - 0.2], castShadow: false },
      { material: STEEL, position: [cw / 2 - 0.32, 0.42, -cd / 2 + 0.019], scale: [0.46, 0.004, 0.002], castShadow: false },
      ...shift(laptopParts(), -0.45, DESK_TOP.height, 0),
      ...shift(deskLampParts(), -0.85, DESK_TOP.height, -0.3),
      // High-backed chair: five-star base, column, seat and a tall channelled back.
      { geometry: 'cylinder', material: STEEL, position: [0, 0.04, 0.85], scale: [0.62, 0.04, 0.62] },
      { geometry: 'cylinder', material: STEEL, position: [0, 0.26, 0.85], scale: [0.06, 0.4, 0.06] },
      { geometry: 'rounded', material: LEATHER, position: [0, 0.5, 0.82], scale: [0.56, 0.1, 0.54] },
      { geometry: 'rounded', material: LEATHER, position: [0, 1.0, 1.1], rotation: [0.12, 0, 0], scale: [0.54, 0.95, 0.09] },
      ...[0.7, 0.9, 1.1, 1.3].map((y): Part => ({ material: STEEL, position: [0, y, 1.05 - (y - 1) * 0.12], rotation: [0.12, 0, 0], scale: [0.5, 0.008, 0.01], castShadow: false })),
      { material: STEEL, position: [-0.3, 0.68, 0.85], scale: [0.04, 0.03, 0.4] },
      { material: STEEL, position: [0.3, 0.68, 0.85], scale: [0.04, 0.03, 0.4] },
    ],
  });
  // Lit shelving in a black frame on the north wall behind the desk: dark walnut
  // cubbies over closed charcoal doors, each lit softly from a strip under the shelf above.
  props.push({ placement: { position: [SHELVING.center.x, 0, SHELVING.center.z] }, parts: shelvingParts() });
  // Indoor planting bed by the lounge: a low black trough (the plants are models).
  props.push({
    placement: { position: [PLANTING_BED.center.x, 0, PLANTING_BED.center.z] },
    parts: [
      { material: STEEL, position: [0, PLANTING_BED.height / 2, 0], scale: [PLANTING_BED.width, PLANTING_BED.height, PLANTING_BED.depth] },
      { material: SOIL, position: [0, PLANTING_BED.height + 0.002, 0], scale: [PLANTING_BED.width - 0.06, 0.004, PLANTING_BED.depth - 0.06], castShadow: false },
      { material: COVE, position: [0, 0.03, 0], scale: [PLANTING_BED.width + 0.01, 0.01, PLANTING_BED.depth + 0.01], castShadow: false },
    ],
  });
  // Owner / chief of staff.
  props.push({
    placement: { position: [OWNER_DESK.center.x, 0, OWNER_DESK.center.z], rotationY: Math.PI },
    parts: [...deskParts(OWNER_DESK.width, OWNER_DESK.depth, WHITE_OAK), ...shift(monitor, -0.35, DESK_TOP.height, -0.2), ...shift(monitor, 0.45, DESK_TOP.height, -0.2), ...shift(chair, 0, 0, 0.75)],
  });
  // Boardroom.
  props.push({
    placement: { position: [BOARD_TABLE.center.x, 0, BOARD_TABLE.center.z] },
    parts: [
      { material: WALNUT, position: [0, DESK_TOP.height - 0.025, 0], scale: [BOARD_TABLE.width, 0.05, BOARD_TABLE.depth] },
      { material: STEEL, position: [-1.2, (DESK_TOP.height - 0.05) / 2, 0], scale: [0.12, DESK_TOP.height - 0.05, 0.7] },
      { material: STEEL, position: [1.2, (DESK_TOP.height - 0.05) / 2, 0], scale: [0.12, DESK_TOP.height - 0.05, 0.7] },
    ],
  });
  for (const c of BOARD_CHAIRS) props.push({ placement: { position: [c.at.x, 0, c.at.z], rotationY: c.rotationY }, parts: chair });
  // Reception: a white-stone counter with a fluted oak front on a recessed black plinth,
  // a stone transaction ledge, and an oak work surface behind it.
  const rw = RECEPTION_DESK.width;
  const rh = RECEPTION_DESK.height;
  const flutes = Math.round(rw / 0.07);
  props.push({
    placement: { position: [RECEPTION_DESK.center.x, 0, RECEPTION_DESK.center.z] },
    parts: [
      { material: STEEL, position: [0, 0.05, -0.22], scale: [rw - 0.12, 0.1, 0.3] },
      { material: CHARCOAL, position: [0, 0.1 + (rh - 0.1) / 2, -0.24], scale: [rw, rh - 0.1, 0.34] },
      { material: COVE, position: [0, 0.1, -0.43], scale: [rw - 0.1, 0.012, 0.012], castShadow: false },
      ...Array.from({ length: flutes }, (_, i): Part => ({
        geometry: 'cylinder',
        material: SLAT,
        position: [-rw / 2 + 0.035 + i * (rw / flutes), 0.12 + (rh - 0.32) / 2, -0.42],
        scale: [0.055, rh - 0.32, 0.03],
      })),
      { material: STONE, position: [0, rh + 0.02, -0.3], scale: [rw + 0.1, 0.04, 0.42] },
      { material: BRASS, position: [0, rh - 0.005, -0.515], scale: [rw + 0.1, 0.012, 0.01], castShadow: false },
      { material: WALNUT, position: [0, DESK_TOP.height - 0.02, 0.15], scale: [rw - 0.1, 0.04, 0.6] },
      { material: STEEL, position: [-rw / 2 + 0.06, DESK_TOP.height / 2, 0.2], scale: [0.04, DESK_TOP.height, 0.5] },
      { material: STEEL, position: [rw / 2 - 0.06, DESK_TOP.height / 2, 0.2], scale: [0.04, DESK_TOP.height, 0.5] },
      ...shift(monitor, 0.5, DESK_TOP.height, 0.05, Math.PI),
      ...shift(chair, 0, 0, 0.85, Math.PI),
    ],
  });
  // Feature wall behind reception: walnut slats on a charcoal backing, with
  // hidden warm strips at the top and the foot.
  const slats = Math.round(FEATURE_WALL.width / 0.09);
  props.push({
    placement: { position: [FEATURE_WALL.x, 0, FLOOR.depth / 2] },
    parts: [
      { material: CHARCOAL, position: [0, WALL.height / 2, -0.015], scale: [FEATURE_WALL.width, WALL.height, 0.03], castShadow: false },
      { material: COVE, position: [0, WALL.height - 0.03, -0.1], scale: [FEATURE_WALL.width, 0.015, 0.015], castShadow: false },
      { material: COVE, position: [0, 0.03, -0.1], scale: [FEATURE_WALL.width, 0.015, 0.015], castShadow: false },
      ...Array.from({ length: slats }, (_, i): Part => ({
        material: SLAT,
        position: [-FEATURE_WALL.width / 2 + 0.06 + i * (FEATURE_WALL.width / slats), WALL.height / 2, -0.05],
        scale: [0.045, WALL.height, 0.05],
        castShadow: false,
      })),
    ],
  });
  // Low, soft modern seats (photo 3): blue-grey lounge chairs, a taupe sofa.
  const chairFabric = surface('#71818D', 'fabric');
  for (const [at, rotationY] of [
    [LOUNGE.chairs[0], Math.PI / 2],
    [LOUNGE.chairs[1], -Math.PI / 2],
    ...CEO_GUEST_CHAIRS.map((c) => [c, Math.PI] as const),
  ] as const) {
    props.push({ placement: { position: [at.x, 0, at.z], rotationY }, parts: loungeChairParts(chairFabric) });
  }
  props.push({ placement: { position: [LOUNGE.sofa.x, 0, LOUNGE.sofa.z], rotationY: Math.PI }, parts: sofaParts(surface('#9C8670', 'fabric')) });
  // Slim black disc pendants with a warm diffuser over the lounge and reception.
  for (const p of MISSION_PENDANTS) {
    const drop = WALL.height - p.y;
    props.push({
      placement: { position: [p.x, 0, p.z] },
      parts: [
        { material: STEEL, position: [0, WALL.height - drop / 2, 0], scale: [0.008, drop, 0.008], castShadow: false },
        { geometry: 'cylinder', material: PENDANT_SHADE, position: [0, p.y, 0], scale: [0.5, 0.035, 0.5], castShadow: false },
        { geometry: 'cylinder', material: PENDANT_LIGHT, position: [0, p.y - 0.019, 0], scale: [0.44, 0.004, 0.44], castShadow: false },
      ],
    });
  }
  return props;
}

// ---------------------------------------------------------------------------
// Painted screens.

export interface WallTile {
  readonly name: string;
  readonly badge: string;
  readonly repo: string | null;
  readonly inProgress: number;
  readonly inReview: number;
  readonly blocked: number;
  readonly done: number;
  readonly openPullRequests: number;
  readonly attention: string | null;
}

export interface WallModel {
  readonly title: string;
  /** "Simulated demo" or "Live from GitHub". */
  readonly source: string;
  readonly tiles: readonly WallTile[];
  readonly totals: { readonly projects: number; readonly inProgress: number; readonly inReview: number; readonly blocked: number; readonly openPullRequests: number };
}

/** ` · 2 coding sessions, 1 working`, or nothing when there are none. */
export function sessionsNote(total: number, working: number): string {
  if (total === 0) return '';
  return ` · ${String(total)} coding session${total === 1 ? '' : 's'}${working ? `, ${String(working)} working` : ''}`;
}

/** What the video wall shows: one tile per project floor, from the portfolio only. */
export function wallModel(portfolio: Portfolio): WallModel {
  return {
    title: 'Mission control',
    source: portfolio.mode === 'live' ? `Live from GitHub${sessionsNote(portfolio.totals.sessions, portfolio.totals.sessionsWorking)}` : 'Simulated demo',
    tiles: portfolio.rows.map((r) => ({
      name: r.name,
      badge: String(r.level),
      repo: r.repoSlug,
      inProgress: r.counts.in_progress,
      inReview: r.counts.in_review,
      blocked: r.counts.blocked,
      done: r.counts.done,
      openPullRequests: r.openPullRequests,
      attention: r.attention,
    })),
    totals: {
      projects: portfolio.totals.projects,
      inProgress: portfolio.totals.in_progress,
      inReview: portfolio.totals.in_review,
      blocked: portfolio.totals.blocked,
      openPullRequests: portfolio.totals.openPullRequests,
    },
  };
}

// ---------------------------------------------------------------------------
// Real furniture models (Poly Haven CC0, shared with the project floors' lounge).

/** Height of a disc pendant's shade above the floor. */
const PENDANT_Y = WALL.height - 0.85;

/** Disc pendants over the lounge table, the reception desk and each command desk. */
export const MISSION_PENDANTS: readonly { readonly x: number; readonly y: number; readonly z: number }[] = [
  { x: LOUNGE.table.x, y: PENDANT_Y, z: LOUNGE.table.z },
  ...[-0.9, 0, 0.9].map((dx) => ({ x: RECEPTION_DESK.center.x + dx, y: PENDANT_Y, z: RECEPTION_DESK.center.z - 0.3 })),
  ...COMMAND_DESKS.map((d) => ({ x: d.center.x, y: PENDANT_Y, z: d.center.z })),
];

/** The floating loop pendant over the boardroom table: two thin rings, one tilted. */
export const LOOP_PENDANT = { x: BOARD_TABLE.center.x, y: WALL.height - 0.95, z: BOARD_TABLE.center.z, radius: 0.85 } as const;

/** Large, quiet rugs on the stone floor, with thin darker borders (style guide v4). */
export const MISSION_RUGS: readonly ColorRug[] = [
  // Lounge: navy, edged in teal.
  { x: LOUNGE.table.x, z: LOUNGE.table.z + 0.5, width: 4.4, depth: 2.9, radius: 0.08, color: '#1F2C48', layer: 0, border: '#3F8C8A' },
  // Boardroom: soft grey.
  { x: BOARD_TABLE.center.x, z: BOARD_TABLE.center.z, width: BOARD_TABLE.width + 2.2, depth: BOARD_TABLE.depth + 2.4, radius: 0.06, color: '#6E7175', layer: 0, border: '#3E4044' },
  // CEO office: a big greige rug under the desk and the guest chairs.
  { x: CEO_DESK.center.x, z: -5.1, width: 4.2, depth: 3.6, radius: 0.06, color: '#9A938A', layer: 0, border: '#5E5953' },
  // Command desks: charcoal, edged in grey.
  { x: -7.3, z: -1.5, width: 2.9, depth: 7.0, radius: 0.06, color: '#3E4044', layer: 0, border: '#8B9096' },
];

/** New colours for the furniture models, by material name in the GLB. */
export const MISSION_RECOLOR: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  modern_coffee_table_01: { modern_coffee_table_01: '#4A3324' },
};

/** Plant pots on the ground floor: matte black. */
export const MISSION_POT = '#2A2A2A';

/** The lounge's coffee table, as a model placement. The seats are built below. */
export const MISSION_MODELS: readonly ModelPlacement[] = [
  { model: 'modern_coffee_table_01', x: LOUNGE.table.x, z: LOUNGE.table.z, rotationY: 0 },
];
