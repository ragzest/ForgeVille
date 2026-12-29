import type { DeskView } from './deskViews.ts';
import type { PlacedProp, Part, Placement } from './instancing.ts';
import { DESK, LANDMARKS, MEETING_TABLE, PLANTS, QA_STATION, QA_STATIONS } from './layout.ts';
import { WORKSTATION, workstationMaterials, type ThemeMaterials } from './materials.ts';
import { MONITOR, MONITOR_SCREEN_Y } from './workstationGeometry.ts';

/**
 * The repeated props of a floor (chairs, potted plants, monitor bodies) as
 * part recipes and placements, ready for `batchParts`. Placements match where
 * each desk, QA bench, reception, and meeting table put these props when they
 * were nested meshes, so instancing moves nothing.
 */

/** Brushed aluminium for chair bases and desk frames: the shared metal. */

/**
 * A mesh-back task chair facing -z, modelled (`workstationGeometry.ts`): a
 * polished five-star base on twin-wheel casters, gas lift, contoured seat, a
 * curved mesh back with lumbar support on a spine, and two armrests. Seat
 * height stays at 0.46 m, where the characters sit.
 */
export function chairParts(materials: ThemeMaterials, tone?: number): Part[] {
  const w = workstationMaterials(materials, tone);
  // Toned task chairs are light grey mesh on a white frame (photo 1); the others keep a black frame.
  const frame = tone === undefined ? w.black : WORKSTATION.white;
  const base = tone === undefined ? WORKSTATION.black : WORKSTATION.white;
  const back: Pick<Part, 'position' | 'rotation'> = {
    position: [0, 0.9, 0.31],
    rotation: [0.12, 0, 0],
  };
  return [
    { geometry: 'chairBase', material: base },
    {
      geometry: 'cylinder',
      material: WORKSTATION.aluminium,
      position: [0, 0.27, 0],
      scale: [0.05, 0.3, 0.05],
    },
    { material: frame, position: [0, 0.41, 0.02], scale: [0.24, 0.045, 0.22] },
    { geometry: 'chairSeat', material: w.seat, position: [0, 0.462, 0] },
    {
      geometry: 'chairSpine',
      material: frame,
      position: [0, 0.42, 0],
      castShadow: false,
    },
    { geometry: 'chairBack', material: w.mesh, ...back },
    { geometry: 'chairBackFrame', material: frame, ...back, castShadow: false },
    {
      geometry: 'chairArm',
      material: frame,
      position: [-0.262, 0.43, 0],
      castShadow: false,
    },
    {
      geometry: 'chairArm',
      material: frame,
      position: [0.262, 0.43, 0],
      castShadow: false,
    },
  ];
}

/** A thin-bezel monitor on a plate foot. The screen itself stays a separate mesh: each one paints its own picture. */
export function monitorBodyParts(): Part[] {
  return [
    { geometry: 'monitorStand', material: WORKSTATION.aluminium, castShadow: false },
    { geometry: 'monitorShell', material: WORKSTATION.bezel, position: [0, MONITOR_SCREEN_Y, 0] },
  ];
}

/** A low-profile aluminium keyboard and a mouse, in front of a monitor. */
export function keyboardParts(): Part[] {
  return [
    { geometry: 'keyboard', material: WORKSTATION.aluminium },
    { geometry: 'keyField', material: WORKSTATION.keys, castShadow: false },
    { geometry: 'mouse', material: WORKSTATION.white, position: [0.3, 0, 0.02] },
  ];
}

/**
 * A desk's frame, below and apart from its oak top: two T-legs in metal with
 * floor feet, a stretcher, a modesty panel, and a three-drawer pedestal.
 * `width` and `depth` are the top's; the top itself stays with the desk.
 */
export function deskFrameParts(
  materials: ThemeMaterials,
  width: number,
  depth: number,
  height: number,
  pedestal = true,
): Part[] {
  // A solid oak bench (photo 1): thick slab ends the full depth of the top, a
  // recessed modesty panel, and a black cable tray. No metal legs, no pedestal.
  const legH = height - 0.03;
  const slab = 0.06;
  const legX = width / 2 - slab / 2;
  const parts: Part[] = [];
  for (const x of [-legX, legX]) {
    parts.push({
      material: materials.deskTop,
      position: [x, legH / 2, 0],
      scale: [slab, legH, depth],
    });
  }
  parts.push(
    {
      material: materials.deskTop,
      position: [0, legH - 0.2, -depth / 2 + 0.08],
      scale: [width - slab * 2, 0.36, 0.025],
      castShadow: false,
    },
    {
      material: WORKSTATION.black,
      position: [0, legH - 0.06, -depth / 2 + 0.2],
      scale: [width - 0.4, 0.05, 0.12],
      castShadow: false,
    },
  );
  if (pedestal) {
    // A slim charcoal drawer unit tucked under one end.
    const px = -width / 2 + 0.3;
    parts.push({
      geometry: 'rounded',
      material: WORKSTATION.black,
      position: [px, 0.29, -0.05],
      scale: [0.4, 0.5, 0.5],
    });
    for (const y of [0.2, 0.38])
      parts.push({
        material: WORKSTATION.aluminium,
        position: [px, y, 0.2],
        scale: [0.38, 0.004, 0.004],
        castShadow: false,
      });
  }
  return parts;
}

export const MONITOR_SCREEN = MONITOR;
export { MONITOR_SCREEN_Y };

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

/** Every instanced prop on a floor. Potted plants are real models (`PottedPlants.tsx`). */
export function floorProps(materials: ThemeMaterials, desks: readonly DeskView[]): PlacedProp[] {
  // Every instanced chair is the light grey task chair (photo 1), so each chair part is one batch.
  const chair = chairParts(materials, 0);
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
