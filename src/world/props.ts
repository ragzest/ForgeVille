import type { DeskView } from './deskViews.ts';
import type { PlacedProp, Part, Placement } from './instancing.ts';
import { DESK, LANDMARKS, MEETING_TABLE, PLANTS, QA_STATION, QA_STATIONS } from './layout.ts';
import { MATERIALS, surface, type ThemeMaterials } from './materials.ts';

const SOIL = surface('#3b2b20', 'fabric');

/**
 * The repeated props of a floor (chairs, potted plants, monitor bodies) as
 * part recipes and placements, ready for `batchParts`. Placements match where
 * each desk, QA bench, reception, and meeting table put these props when they
 * were nested meshes, so instancing moves nothing.
 */

/** Brushed aluminium for chair bases and desk frames: the shared metal. */
const FRAME = MATERIALS.metal;
/** Black plastic and rubber: casters, arm pads, monitor casings. */
const PLASTIC = MATERIALS.bezel;

/**
 * A task chair facing -z: five-star base on casters, gas lift, cushioned seat
 * and back on a spine, and two armrests. Seat height stays at 0.46 m, where
 * the characters sit.
 */
export function chairParts(materials: ThemeMaterials): Part[] {
  const star: Part[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + Math.PI / 5;
    const [sx, sz] = [Math.sin(a), Math.cos(a)];
    star.push(
      { material: FRAME, position: [sx * 0.15, 0.075, sz * 0.15], scale: [0.045, 0.035, 0.3], rotation: [0, a, 0] },
      { geometry: 'pebble', material: PLASTIC, position: [sx * 0.29, 0.03, sz * 0.29], scale: [0.055, 0.055, 0.045], rotation: [0, a + Math.PI / 2, 0], castShadow: false },
    );
  }
  return [
    ...star,
    { geometry: 'cylinder', material: FRAME, position: [0, 0.25, 0], scale: [0.05, 0.34, 0.05] },
    { material: PLASTIC, position: [0, 0.415, 0], scale: [0.3, 0.03, 0.28] },
    { geometry: 'rounded', material: materials.fabric, position: [0, 0.46, 0], scale: [0.5, 0.075, 0.48] },
    { material: PLASTIC, position: [0, 0.62, 0.27], scale: [0.06, 0.32, 0.03], rotation: [0.12, 0, 0] },
    { geometry: 'rounded', material: materials.fabric, position: [0, 0.86, 0.29], scale: [0.46, 0.5, 0.06], rotation: [0.12, 0, 0] },
    { material: PLASTIC, position: [-0.26, 0.56, 0.02], scale: [0.03, 0.2, 0.04] },
    { material: PLASTIC, position: [0.26, 0.56, 0.02], scale: [0.03, 0.2, 0.04] },
    { geometry: 'rounded', material: PLASTIC, position: [-0.26, 0.67, 0], scale: [0.06, 0.03, 0.26] },
    { geometry: 'rounded', material: PLASTIC, position: [0.26, 0.67, 0], scale: [0.06, 0.03, 0.26] },
  ];
}

/** A slim monitor: round foot, a narrow neck, and a thin casing. The screen itself stays a separate mesh: each one paints its own picture. */
export function monitorBodyParts(): Part[] {
  return [
    { geometry: 'cylinder', material: FRAME, position: [0, 0.008, -0.02], scale: [0.22, 0.016, 0.16] },
    { material: FRAME, position: [0, 0.16, -0.05], scale: [0.05, 0.3, 0.018], rotation: [-0.08, 0, 0] },
    { geometry: 'rounded', material: PLASTIC, position: [0, MONITOR_SCREEN_Y, -0.012], scale: [MONITOR_SCREEN.width + 0.024, MONITOR_SCREEN.height + 0.024, 0.026] },
  ];
}

/** Keyboard and mouse in front of a monitor. */
export function keyboardParts(): Part[] {
  return [
    { geometry: 'rounded', material: PLASTIC, position: [0, 0.009, 0], scale: [0.43, 0.018, 0.13] },
    { geometry: 'rounded', material: PLASTIC, position: [0.32, 0.015, 0.02], scale: [0.06, 0.03, 0.1] },
  ];
}

/**
 * A desk's frame, below and apart from its oak top: two T-legs in metal with
 * floor feet, a stretcher, a modesty panel, and a three-drawer pedestal.
 * `width` and `depth` are the top's; the top itself stays with the desk.
 */
export function deskFrameParts(materials: ThemeMaterials, width: number, depth: number, height: number, pedestal = true): Part[] {
  const legH = height - 0.03;
  const legX = width / 2 - 0.1;
  const parts: Part[] = [];
  for (const x of [-legX, legX]) {
    parts.push(
      { material: FRAME, position: [x, legH / 2, 0], scale: [0.05, legH, 0.05] },
      { material: FRAME, position: [x, 0.015, 0], scale: [0.06, 0.03, depth - 0.08] },
      { material: FRAME, position: [x, legH - 0.02, 0], scale: [0.05, 0.04, depth - 0.1] },
    );
  }
  parts.push(
    { material: FRAME, position: [0, legH - 0.04, -depth / 2 + 0.08], scale: [width - 0.25, 0.05, 0.03] },
    { material: materials.trim, position: [0, legH - 0.22, -depth / 2 + 0.06], scale: [width - 0.3, 0.3, 0.012], castShadow: false },
  );
  if (pedestal) {
    const px = -width / 2 + 0.36;
    parts.push({ geometry: 'rounded', material: materials.skirting, position: [px, 0.3, -0.04], scale: [0.4, 0.58, depth - 0.2] });
    for (const y of [0.15, 0.33, 0.5]) {
      parts.push({ material: FRAME, position: [px, y, depth / 2 - 0.135], scale: [0.16, 0.012, 0.012], castShadow: false });
    }
  }
  return parts;
}

export const MONITOR_SCREEN = { width: 0.78, height: 0.47 } as const;
/** Height of the screen's centre above the monitor's foot. */
export const MONITOR_SCREEN_Y = 0.42;

/** A potted plant: a planter, soil, and a bush of leaves. Variety comes from the plant's index, never `Math.random`. */
export function plantParts(materials: ThemeMaterials, index: number): Part[] {
  const tall = index % 3 === 0;
  const potH = tall ? 0.55 : 0.42;
  const pot: Part[] = [
    { geometry: 'cylinder', material: materials.pot, position: [0, potH / 2, 0], scale: [0.42, potH, 0.42] },
    { geometry: 'cylinder', material: SOIL, position: [0, potH - 0.03, 0], scale: [0.38, 0.02, 0.38], castShadow: false },
  ];
  const turn: [number, number, number] = [0, index * 1.3, 0];
  if (tall) {
    return [
      ...pot,
      { geometry: 'cylinder', material: materials.wood, position: [0, potH + 0.35, 0], scale: [0.035, 0.7, 0.035] },
      { geometry: 'foliage', material: materials.leafDark, position: [0, potH + 0.45, 0], scale: [0.9, 0.85, 0.9], rotation: turn },
      { geometry: 'foliage', material: materials.leaf, position: [0, potH - 0.02, 0], scale: [0.7, 0.6, 0.7], rotation: [0, index * 1.3 + 1, 0] },
    ];
  }
  return [
    ...pot,
    { geometry: 'foliage', material: materials.leafDark, position: [0, potH - 0.03, 0], scale: [1.0, 0.95, 1.0], rotation: turn },
    { geometry: 'foliage', material: materials.leaf, position: [0, potH - 0.02, 0], scale: [0.7, 0.75, 0.7], rotation: [0, index * 1.3 + 1, 0] },
  ];
}

export function plantScale(index: number): number {
  return 0.85 + ((index * 37) % 5) * 0.08;
}

function landmarkCenter(id: (typeof LANDMARKS)[number]['id']) {
  const found = LANDMARKS.find((l) => l.id === id);
  if (!found) throw new Error(`Unknown landmark ${id}`);
  return found.footprint.center;
}

/** Offsets inside each piece of furniture, shared with the components that draw the rest of it. */
export const DESK_CHAIR_OFFSET = 0.75;
export const DESK_MONITOR = { x: 0, z: -0.2 } as const;
export const QA_MONITOR = { x: -0.42, z: -0.2 } as const;
export const RECEPTION_MONITOR = { x: 0.15, y: 1.15, z: -0.7, rotationY: -Math.PI / 2 } as const;
export const RECEPTION_CHAIR = { x: 0.9, z: 0, rotationY: -Math.PI / 2 } as const;

export function chairPlacements(desks: readonly DeskView[]): Placement[] {
  const reception = landmarkCenter('reception');
  const { center, radius, chairs } = MEETING_TABLE;
  const r = radius + 0.45;
  return [
    ...desks.map(({ slot }): Placement => ({ position: [slot.x, 0, slot.z + DESK_CHAIR_OFFSET] })),
    ...QA_STATIONS.map((at): Placement => ({ position: [at.x, 0, at.z + DESK_CHAIR_OFFSET] })),
    { position: [reception.x + RECEPTION_CHAIR.x, 0, reception.z + RECEPTION_CHAIR.z], rotationY: RECEPTION_CHAIR.rotationY },
    // Meeting chairs face the table: their backs point away from the centre.
    ...Array.from({ length: chairs }, (_, i): Placement => {
      const angle = (i / chairs) * Math.PI * 2;
      return { position: [center.x + Math.sin(angle) * r, 0, center.z + Math.cos(angle) * r], rotationY: angle };
    }),
  ];
}

export function monitorPlacements(desks: readonly DeskView[]): Placement[] {
  const reception = landmarkCenter('reception');
  return [
    ...desks.map(({ slot }): Placement => ({ position: [slot.x + DESK_MONITOR.x, DESK.height, slot.z + DESK_MONITOR.z] })),
    ...QA_STATIONS.map((at): Placement => ({ position: [at.x + QA_MONITOR.x, QA_STATION.height, at.z + QA_MONITOR.z] })),
    {
      position: [reception.x + RECEPTION_MONITOR.x, RECEPTION_MONITOR.y, reception.z + RECEPTION_MONITOR.z],
      rotationY: RECEPTION_MONITOR.rotationY,
    },
  ];
}

/** Keyboards sit 24 cm in front of each desk's centre, near the edge, where seated hands rest. */
export const KEYBOARD_OFFSET = 0.24;

export function keyboardPlacements(desks: readonly DeskView[]): Placement[] {
  return [
    ...desks.map(({ slot }): Placement => ({ position: [slot.x, DESK.height, slot.z + KEYBOARD_OFFSET] })),
    ...QA_STATIONS.map((at): Placement => ({ position: [at.x + QA_MONITOR.x, QA_STATION.height, at.z + KEYBOARD_OFFSET] })),
  ];
}

/** Every instanced prop on a floor. */
export function floorProps(materials: ThemeMaterials, desks: readonly DeskView[]): PlacedProp[] {
  const chair = chairParts(materials);
  const monitor = monitorBodyParts();
  const keyboard = keyboardParts();
  const deskFrame = deskFrameParts(materials, DESK.width, DESK.depth, DESK.height);
  const benchFrame = deskFrameParts(materials, QA_STATION.width, QA_STATION.depth, QA_STATION.height, false);
  return [
    ...desks.map(({ slot }) => ({ placement: { position: [slot.x, 0, slot.z] as const }, parts: deskFrame })),
    ...QA_STATIONS.map((at) => ({ placement: { position: [at.x, 0, at.z] as const }, parts: benchFrame })),
    ...chairPlacements(desks).map((placement) => ({ placement, parts: chair })),
    ...monitorPlacements(desks).map((placement) => ({ placement, parts: monitor })),
    ...keyboardPlacements(desks).map((placement) => ({ placement, parts: keyboard })),
    ...PLANTS.map((at, i) => ({ placement: { position: [at.x, 0, at.z] as const, scale: plantScale(i) }, parts: plantParts(materials, i) })),
  ];
}

/** Where soft contact shadows pool: under each desk, bench, chair, plant, and the larger furniture. Scale is the pool's width and depth in metres. */
export interface ContactShadow {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
}

export function contactShadows(desks: readonly DeskView[]): ContactShadow[] {
  const { center, radius } = MEETING_TABLE;
  return [
    ...desks.map(({ slot }) => ({ x: slot.x, z: slot.z, width: DESK.width + 0.5, depth: DESK.depth + 0.5 })),
    ...QA_STATIONS.map((at) => ({ x: at.x, z: at.z, width: QA_STATION.width + 0.5, depth: QA_STATION.depth + 0.5 })),
    ...chairPlacements(desks).map(({ position: [x, , z] }) => ({ x, z, width: 0.85, depth: 0.85 })),
    ...PLANTS.map((at) => ({ x: at.x, z: at.z, width: 0.9, depth: 0.9 })),
    { x: center.x, z: center.z, width: radius * 2 + 0.4, depth: radius * 2 + 0.4 },
  ];
}
