import { CanvasTexture, Color, MeshStandardMaterial, SRGBColorSpace, type Material } from 'three';
import type { PlacedProp, Part, Placement, Vec3 } from './instancing.ts';
import { DECOR_FOOTPRINTS, DESK, FLOOR, MEETING_TABLE, type Point2, type WallSide } from './layout.ts';
import { MATERIALS, surface, type ThemeMaterials } from './materials.ts';

/**
 * Lived-in decor: the small things on desks, round the meeting table, in the
 * coffee corner, and on the walls. Like chairs and plants (`props.ts`), each
 * prop is a recipe of parts plus placements, so the whole set draws as a few
 * dozen instanced meshes however many copies there are. Variety comes from
 * indexes and a fixed hash, never `Math.random`, so every load looks the same.
 */

/** Deterministic 0–1 noise from an integer. */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const HALF_W = FLOOR.width / 2;
const HALF_D = FLOOR.depth / 2;

// ---------------------------------------------------------------------------
// Materials. Shared through `surface`'s cache wherever a plain finish will do.

const PAPER = surface('#f3f0e8', 'matte');
const BLACK_PLASTIC = surface('#1d1f22', 'plastic');
const WHITE_PLASTIC = surface('#e9e7e2', 'plastic');
const STEEL = MATERIALS.metal;
const BRASS = surface('#b08d57', 'metal');
const BOOK_COLORS = ['#7a2e2a', '#2e4a62', '#d8cfbd', '#3f5a40', '#c9a14a', '#2b2b2e'] as const;
const NOTE_COLORS = ['#f6d55c', '#f28fad', '#8fd3c7'] as const;
const BIN_COLORS = ['#3d6fb6', '#4f8a4b', '#6b6e73'] as const;

let clearGlass: MeshStandardMaterial | undefined;
/** Drinking glasses and the cooler bottle: faintly blue, see-through, glossy. */
function glassMaterial(): MeshStandardMaterial {
  clearGlass ??= new MeshStandardMaterial({ color: '#cfe6f5', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.35, depthWrite: false });
  return clearGlass;
}

let water: MeshStandardMaterial | undefined;
function waterMaterial(): MeshStandardMaterial {
  water ??= new MeshStandardMaterial({ color: '#7fb8e6', roughness: 0.1, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false });
  return water;
}

// ---------------------------------------------------------------------------
// Paintings: abstract canvases painted once on a canvas texture, one material each.

type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

const PAINTERS: readonly { fallback: string; paint: Painter }[] = [
  {
    // Dusk over hills.
    fallback: '#c9825b',
    paint: (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#f2c58a');
      sky.addColorStop(1, '#d0705a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fbe6b8';
      ctx.beginPath();
      ctx.arc(w * 0.68, h * 0.42, h * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ['#8a4a43', '#5b3540', '#33243a'].forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * (0.55 + i * 0.13) + Math.sin(x / (40 + i * 25) + i * 2) * h * 0.06);
        ctx.lineTo(w, h);
        ctx.fill();
      });
    },
  },
  {
    // Colour-field blocks.
    fallback: '#3e5a78',
    paint: (ctx, w, h) => {
      ctx.fillStyle = '#ece4d4';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#2f4d6b';
      ctx.fillRect(w * 0.08, h * 0.08, w * 0.84, h * 0.5);
      ctx.fillStyle = '#c4533b';
      ctx.fillRect(w * 0.08, h * 0.62, w * 0.5, h * 0.3);
      ctx.fillStyle = '#e2b450';
      ctx.fillRect(w * 0.62, h * 0.62, w * 0.3, h * 0.3);
    },
  },
  {
    // Sea and horizon.
    fallback: '#5d8fa8',
    paint: (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
      sky.addColorStop(0, '#9fc4d8');
      sky.addColorStop(1, '#e8eef0');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.55);
      const sea = ctx.createLinearGradient(0, h * 0.55, 0, h);
      sea.addColorStop(0, '#4f86a3');
      sea.addColorStop(1, '#1f4058');
      ctx.fillStyle = sea;
      ctx.fillRect(0, h * 0.55, w, h * 0.45);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const y = h * (0.6 + hash(i) * 0.38);
        const x = w * hash(i + 40);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w * 0.12, y);
        ctx.stroke();
      }
    },
  },
  {
    // Circles and a line, mid-century print.
    fallback: '#d9cbb0',
    paint: (ctx, w, h) => {
      ctx.fillStyle = '#efe7d8';
      ctx.fillRect(0, 0, w, h);
      const shapes: [number, number, number, string][] = [
        [0.35, 0.38, 0.22, '#d0623f'],
        [0.62, 0.55, 0.18, '#2b5f73'],
        [0.45, 0.72, 0.1, '#e7b54b'],
      ];
      for (const [x, y, r, color] of shapes) {
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(w * x, h * y, Math.min(w, h) * r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#222';
      ctx.fillRect(w * 0.15, h * 0.88, w * 0.7, 3);
    },
  },
];

export const PAINTING_COUNT = PAINTERS.length;

const paintingCache = new Map<number, MeshStandardMaterial>();

/** Canvas is unavailable in some test environments; paintings fall back to a flat colour there. */
function paintingMaterial(index: number): MeshStandardMaterial {
  let material = paintingCache.get(index);
  if (material) return material;
  const painter = PAINTERS[index % PAINTERS.length] ?? PAINTERS[0];
  if (!painter) throw new Error('No painters');
  material = new MeshStandardMaterial({ color: painter.fallback, roughness: 0.8, metalness: 0 });
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  let ctx: CanvasRenderingContext2D | null = null;
  if (canvas) {
    canvas.width = 256;
    canvas.height = 192;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
  }
  if (canvas && ctx) {
    painter.paint(ctx, canvas.width, canvas.height);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    material.map = texture;
    material.color = new Color('#ffffff');
  }
  paintingCache.set(index, material);
  return material;
}

// ---------------------------------------------------------------------------
// Recipes. Each prop stands on y = 0 of its own space and faces +z (towards
// the viewer, or into the room for wall pieces).

/** A notebook with a pen across it. */
export function notebookParts(index: number): Part[] {
  const cover = surface(BOOK_COLORS[index % BOOK_COLORS.length] ?? '#2e4a62', 'satin');
  return [
    { material: cover, position: [0, 0.006, 0], scale: [0.21, 0.012, 0.28], castShadow: false },
    { material: PAPER, position: [0.004, 0.0125, 0], scale: [0.2, 0.002, 0.27], castShadow: false },
    { geometry: 'cylinder', material: BLACK_PLASTIC, position: [0.13, 0.008, 0.01], scale: [0.012, 0.14, 0.012], rotation: [Math.PI / 2, 0, 0.2], castShadow: false },
  ];
}

/** A small anglepoise desk lamp, its shade tipped towards the desk. */
export function deskLampParts(): Part[] {
  return [
    { geometry: 'cylinder', material: BLACK_PLASTIC, position: [0, 0.012, 0], scale: [0.14, 0.024, 0.14] },
    { geometry: 'cylinder', material: STEEL, position: [0, 0.19, -0.03], scale: [0.016, 0.36, 0.016], rotation: [-0.2, 0, 0] },
    { geometry: 'cylinder', material: STEEL, position: [0, 0.4, 0.04], scale: [0.014, 0.24, 0.014], rotation: [0.9, 0, 0] },
    { geometry: 'cone', material: BLACK_PLASTIC, position: [0, 0.42, 0.15], scale: [0.12, 0.12, 0.12], rotation: [2.4, 0, 0] },
  ];
}

/** A pen pot with three pens and a sticky-note pad beside it. */
export function penPotParts(index: number): Part[] {
  const note = surface(NOTE_COLORS[index % NOTE_COLORS.length] ?? '#f6d55c', 'matte');
  return [
    { geometry: 'cylinder', material: STEEL, position: [0, 0.05, 0], scale: [0.07, 0.1, 0.07] },
    { geometry: 'cylinder', material: BLACK_PLASTIC, position: [0.012, 0.12, 0], scale: [0.008, 0.14, 0.008], rotation: [0, 0, 0.15] },
    { geometry: 'cylinder', material: surface('#2a5aa8', 'plastic'), position: [-0.01, 0.12, 0.01], scale: [0.008, 0.14, 0.008], rotation: [0.12, 0, -0.1] },
    { geometry: 'cylinder', material: surface('#b8312f', 'plastic'), position: [0, 0.115, -0.012], scale: [0.008, 0.13, 0.008], rotation: [-0.15, 0, 0] },
    { material: note, position: [-0.13, 0.008, 0.04], scale: [0.076, 0.016, 0.076], rotation: [0, 0.3, 0], castShadow: false },
  ];
}

/** A phone lying face up. */
export function phoneParts(): Part[] {
  return [{ material: BLACK_PLASTIC, position: [0, 0.005, 0], scale: [0.075, 0.009, 0.15], rotation: [0, 0.25, 0], castShadow: false }];
}

/** A tumbler of water. */
export function glassParts(): Part[] {
  return [
    { geometry: 'cylinder', material: glassMaterial(), position: [0, 0.06, 0], scale: [0.07, 0.12, 0.07], castShadow: false },
    { geometry: 'cylinder', material: waterMaterial(), position: [0, 0.04, 0], scale: [0.06, 0.07, 0.06], castShadow: false },
  ];
}

/** A closed laptop, the lid half open. */
export function laptopParts(): Part[] {
  return [
    { material: STEEL, position: [0, 0.008, 0], scale: [0.32, 0.016, 0.22] },
    { material: STEEL, position: [0, 0.1, -0.15], scale: [0.32, 0.22, 0.01], rotation: [-0.35, 0, 0] },
    { material: BLACK_PLASTIC, position: [0, 0.1, -0.143], scale: [0.29, 0.19, 0.004], rotation: [-0.35, 0, 0], castShadow: false },
  ];
}

/** A framed print: thin black frame, white mount, the painting inset. Centred on its middle, back on z = 0. */
export function framedArtParts(index: number, width: number, height: number): Part[] {
  const frame = index % 2 === 0 ? BLACK_PLASTIC : BRASS;
  return [
    { material: frame, position: [0, 0, 0.015], scale: [width, height, 0.03], castShadow: false },
    { material: PAPER, position: [0, 0, 0.031], scale: [width - 0.05, height - 0.05, 0.002], castShadow: false },
    { geometry: 'plane', material: paintingMaterial(index), position: [0, 0, 0.033], scale: [width - 0.2, height - 0.2, 1], castShadow: false },
  ];
}

/** A round station clock at ten past ten. */
export function wallClockParts(): Part[] {
  return [
    { geometry: 'cylinder', material: BLACK_PLASTIC, position: [0, 0, 0.02], scale: [0.4, 0.04, 0.4], rotation: [Math.PI / 2, 0, 0], castShadow: false },
    { geometry: 'cylinder', material: PAPER, position: [0, 0, 0.041], scale: [0.36, 0.002, 0.36], rotation: [Math.PI / 2, 0, 0], castShadow: false },
    // Hour marks at 12, 3, 6 and 9.
    ...[0, 1, 2, 3].map(
      (q): Part => ({ material: BLACK_PLASTIC, position: [Math.sin((q * Math.PI) / 2) * 0.15, Math.cos((q * Math.PI) / 2) * 0.15, 0.043], scale: [0.012, 0.035, 0.003], rotation: [0, 0, (-q * Math.PI) / 2], castShadow: false }),
    ),
    // Hour hand towards 10, minute hand towards 2.
    { material: BLACK_PLASTIC, position: [-0.042, 0.024, 0.045], scale: [0.1, 0.014, 0.003], rotation: [0, 0, -Math.PI / 6 + Math.PI], castShadow: false },
    { material: BLACK_PLASTIC, position: [0.06, 0.035, 0.047], scale: [0.14, 0.01, 0.003], rotation: [0, 0, Math.PI / 6], castShadow: false },
    { geometry: 'cylinder', material: surface('#b8312f', 'plastic'), position: [0, 0, 0.05], scale: [0.018, 0.006, 0.018], rotation: [Math.PI / 2, 0, 0], castShadow: false },
  ];
}

/** An open bookcase: four shelves of books, a few lying flat, and a pot on top. */
export function bookshelfParts(materials: ThemeMaterials, width: number, depth: number, height: number): Part[] {
  const parts: Part[] = [];
  const side = 0.025;
  const shelfYs = [0.08, 0.52, 0.96, 1.4];
  parts.push(
    { material: materials.wood, position: [-width / 2 + side / 2, height / 2, 0], scale: [side, height, depth] },
    { material: materials.wood, position: [width / 2 - side / 2, height / 2, 0], scale: [side, height, depth] },
    { material: materials.wood, position: [0, height - side / 2, 0], scale: [width, side, depth] },
    { material: materials.wood, position: [0, height / 2, -depth / 2 + 0.006], scale: [width, height, 0.012], castShadow: false },
  );
  shelfYs.forEach((y, s) => {
    parts.push({ material: materials.wood, position: [0, y - side / 2, 0], scale: [width - side * 2, side, depth] });
    let x = -width / 2 + side + 0.02;
    // Leave the end of each shelf free; every other shelf gets a stack lying flat there.
    const end = width / 2 - side - (s % 2 === 0 ? 0.3 : 0.12);
    for (let b = 0; x < end; b++) {
      const n = s * 31 + b;
      const w = 0.028 + hash(n) * 0.03;
      const h = 0.22 + hash(n + 7) * 0.12;
      const color = BOOK_COLORS[Math.floor(hash(n + 13) * BOOK_COLORS.length)] ?? '#2e4a62';
      parts.push({ material: surface(color, 'satin'), position: [x + w / 2, y + h / 2, 0.01], scale: [w, h, depth * 0.72], castShadow: false });
      x += w + 0.003;
    }
    if (s % 2 === 0) {
      for (let k = 0; k < 3; k++) {
        const color = BOOK_COLORS[(s + k * 2) % BOOK_COLORS.length] ?? '#2e4a62';
        parts.push({ material: surface(color, 'satin'), position: [width / 2 - side - 0.15, y + 0.02 + k * 0.04, 0.01], scale: [0.24 - k * 0.02, 0.038, depth * 0.7], rotation: [0, k * 0.08, 0], castShadow: false });
      }
    }
  });
  parts.push(
    { geometry: 'cylinder', material: materials.pot, position: [width / 4, height + 0.08, 0], scale: [0.14, 0.16, 0.14] },
    { geometry: 'sphere', material: materials.leaf, position: [width / 4, height + 0.22, 0], scale: [0.24, 0.18, 0.24] },
  );
  return parts;
}

/** A bottled water cooler with a cup dispenser on its side. */
export function waterCoolerParts(): Part[] {
  return [
    { material: WHITE_PLASTIC, position: [0, 0.48, 0], scale: [0.32, 0.96, 0.32] },
    { material: BLACK_PLASTIC, position: [0, 0.78, 0.162], scale: [0.18, 0.12, 0.01], castShadow: false },
    { geometry: 'cylinder', material: surface('#3b78c2', 'plastic'), position: [-0.04, 0.76, 0.17], scale: [0.03, 0.03, 0.03], rotation: [Math.PI / 2, 0, 0], castShadow: false },
    { geometry: 'cylinder', material: surface('#c23b3b', 'plastic'), position: [0.04, 0.76, 0.17], scale: [0.03, 0.03, 0.03], rotation: [Math.PI / 2, 0, 0], castShadow: false },
    { geometry: 'cylinder', material: waterMaterial(), position: [0, 1.17, 0], scale: [0.27, 0.38, 0.27] },
    { geometry: 'sphere', material: waterMaterial(), position: [0, 1.36, 0], scale: [0.27, 0.1, 0.27], castShadow: false },
    { geometry: 'cylinder', material: WHITE_PLASTIC, position: [0.19, 0.7, 0], scale: [0.06, 0.26, 0.06], castShadow: false },
  ];
}

/** Recycling bins in a row: paper, glass, general. */
export function binParts(width: number): Part[] {
  const gap = width / BIN_COLORS.length;
  return BIN_COLORS.flatMap((color, i): Part[] => {
    const x = -width / 2 + gap * (i + 0.5);
    return [
      { material: surface(color, 'plastic'), position: [x, 0.3, 0], scale: [gap - 0.02, 0.6, 0.28] },
      { material: BLACK_PLASTIC, position: [x, 0.61, 0], scale: [gap - 0.01, 0.025, 0.29], castShadow: false },
    ];
  });
}

// ---------------------------------------------------------------------------
// Placements

/** Where a wall piece hangs: on the inner face of `side`, `along` the wall (x for north/south, z for east/west), centred `y` up. */
export function onWall(side: WallSide, along: number, y: number): Placement {
  switch (side) {
    case 'north':
      return { position: [along, y, -HALF_D], rotationY: 0 };
    case 'south':
      return { position: [along, y, HALF_D], rotationY: Math.PI };
    case 'west':
      return { position: [-HALF_W, y, along], rotationY: Math.PI / 2 };
    case 'east':
      return { position: [HALF_W, y, along], rotationY: -Math.PI / 2 };
  }
}

export interface WallPiece {
  readonly side: WallSide;
  readonly along: number;
  readonly y: number;
  /** Width along the wall and height, for checks against windows. */
  readonly width: number;
  readonly height: number;
}

/** Pictures on solid stretches of wall, clear of windows, the Kanban board, and the posters. */
export const ARTWORKS: readonly WallPiece[] = [
  { side: 'north', along: 0.75, y: 1.75, width: 0.85, height: 1.05 },
  { side: 'north', along: 10.9, y: 1.7, width: 1.3, height: 0.9 },
  { side: 'east', along: 0.6, y: 1.7, width: 1.5, height: 1.0 },
  { side: 'west', along: 2.2, y: 1.7, width: 1.2, height: 0.85 },
  { side: 'south', along: -10.7, y: 1.7, width: 0.9, height: 1.15 },
];

export const CLOCKS: readonly WallPiece[] = [
  { side: 'north', along: -3.75, y: 2.05, width: 0.4, height: 0.4 },
  { side: 'east', along: 3.0, y: 2.15, width: 0.4, height: 0.4 },
];

/** Desk-local offsets: clear of the monitor, keyboard, mug, and the plant or books on the left. */
export const DESK_DECOR = {
  notebook: { x: -0.36, z: 0.16 },
  lamp: { x: 0.62, z: -0.26 },
  penPot: { x: 0.62, z: -0.22 },
  phone: { x: 0.34, z: 0.18 },
} as const;

function deskDecor(slots: readonly Point2[]): PlacedProp[] {
  const top = DESK.height;
  const lamp = deskLampParts();
  const phone = phoneParts();
  return slots.flatMap((slot, i): PlacedProp[] => {
    const at = (o: { x: number; z: number }, rotationY = 0): Placement => ({ position: [slot.x + o.x, top, slot.z + o.z], rotationY });
    const items: PlacedProp[] = [{ placement: at(DESK_DECOR.notebook, 0.15 - hash(i) * 0.3), parts: notebookParts(i) }];
    if (i % 2 === 0) items.push({ placement: at(DESK_DECOR.lamp, -0.5), parts: lamp });
    else items.push({ placement: at(DESK_DECOR.penPot), parts: penPotParts(i) });
    if (i % 3 !== 1) items.push({ placement: at(DESK_DECOR.phone), parts: phone });
    return items;
  });
}

/** A notepad at every seat round the meeting table, with a glass or a laptop at some. */
function meetingDecor(): PlacedProp[] {
  const { center, height, chairs } = MEETING_TABLE;
  const glass = glassParts();
  const laptop = laptopParts();
  return Array.from({ length: chairs }, (_, i): PlacedProp[] => {
    const angle = (i / chairs) * Math.PI * 2;
    const seat = (r: number, side: number, turn = 0): Placement => {
      // `side` shifts along the table edge, to the sitter's right.
      const x = center.x + Math.sin(angle) * r + Math.cos(angle) * side;
      const z = center.z + Math.cos(angle) * r - Math.sin(angle) * side;
      return { position: [x, height, z], rotationY: angle + turn };
    };
    const items: PlacedProp[] = [];
    if (i % 3 === 0) items.push({ placement: seat(0.78, 0), parts: laptop });
    else items.push({ placement: seat(0.8, -0.05, 0.1), parts: notebookParts(i + 2) });
    if (i % 2 === 1) items.push({ placement: seat(0.72, 0.25), parts: glass });
    return items;
  }).flat();
}

function wallDecor(): PlacedProp[] {
  const clock = wallClockParts();
  return [
    ...ARTWORKS.map((a, i) => ({ placement: onWall(a.side, a.along, a.y), parts: framedArtParts(i, a.width, a.height) })),
    ...CLOCKS.map((c) => ({ placement: onWall(c.side, c.along, c.y), parts: clock })),
  ];
}

function floorDecor(materials: ThemeMaterials): PlacedProp[] {
  const { bookshelf, waterCooler, bins } = DECOR_FOOTPRINTS;
  const shelfAt: Vec3 = [bookshelf.center.x, 0, bookshelf.center.z];
  return [
    // Against the west wall, facing east: the shelf's width runs along z.
    { placement: { position: shelfAt, rotationY: Math.PI / 2 }, parts: bookshelfParts(materials, bookshelf.depth, bookshelf.width, 1.85) },
    // Along the south wall, facing north.
    { placement: { position: [waterCooler.center.x, 0, waterCooler.center.z], rotationY: Math.PI }, parts: waterCoolerParts() },
    { placement: { position: [bins.center.x, 0, bins.center.z], rotationY: Math.PI }, parts: binParts(bins.width) },
  ];
}

/** Every decor prop on a floor. Desk items follow the desks the floor shows. */
export function floorDecorProps(materials: ThemeMaterials, deskSlots: readonly Point2[]): PlacedProp[] {
  return [...deskDecor(deskSlots), ...meetingDecor(), ...wallDecor(), ...floorDecor(materials)];
}

/** Every distinct material decor uses, for tests and the dev audit. */
export function decorMaterials(materials: ThemeMaterials, deskSlots: readonly Point2[]): Set<Material> {
  return new Set(floorDecorProps(materials, deskSlots).flatMap((p) => p.parts.map((part) => part.material)));
}
