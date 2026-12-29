import type { Portfolio } from '../office/portfolio.ts';
import { chairParts, monitorBodyParts } from './props.ts';
import { laptopParts, deskLampParts } from './decor.ts';
import { FLOOR, WALL, lobbyColliders, type Footprint, type Point2 } from './layout.ts';
import type { ModelPlacement } from './lounge.ts';
import { surface, type ThemeMaterials } from './materials.ts';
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
/** Oak-slat feature wall behind reception, on the south wall; the name sits on it. */
export const FEATURE_WALL = { x: 1.6, width: 5.6 } as const;
/** Building directory beside the lifts. */
export const DIRECTORY = { x: 10.3, width: 1.4, height: 1.9, bottom: 0.7 } as const;

/** Visitor lounge: a sofa, two armchairs, a low table. */
export const LOUNGE = { sofa: { x: -2.2, z: 6.9 }, table: { x: -2.2, z: 5.6 }, chairs: [{ x: -3.9, z: 5.6 }, { x: -0.5, z: 5.6 }] } as const;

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
  { x: 11.4, z: -7.4 },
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
  ];
}

// ---------------------------------------------------------------------------
// Furniture as instanced parts.

// Style guide: pale white oak, white stone, black powder-coat, oatmeal wool.
const WALNUT = surface('#C8A57A', 'satin');
const WHITE_OAK = surface('#D9BE98', 'satin');
const STEEL = surface('#1E1F22', 'satin');
const LEATHER = surface('#3A3B3E', 'fabric');
const CHARCOAL = surface('#2E2F31', 'fabric');
const STONE = surface('#E7E3DB', 'satin');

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
  // CEO: a wide walnut desk facing south, a leather chair behind it, two guest chairs.
  props.push({
    placement: { position: [CEO_DESK.center.x, 0, CEO_DESK.center.z], rotationY: Math.PI },
    parts: [
      ...deskParts(CEO_DESK.width, CEO_DESK.depth),
      ...shift(monitor, 0.35, DESK_TOP.height, -0.25),
      ...shift(laptopParts(), -0.45, DESK_TOP.height, 0),
      ...shift(deskLampParts(), -0.85, DESK_TOP.height, -0.3),
      { material: LEATHER, position: [0, 0.5, 0.85], scale: [0.62, 0.1, 0.58] },
      { material: LEATHER, position: [0, 0.95, 1.12], scale: [0.6, 0.8, 0.1] },
      { material: STEEL, position: [0, 0.25, 0.85], scale: [0.06, 0.44, 0.06] },
      { material: STEEL, position: [0, 0.03, 0.85], scale: [0.55, 0.04, 0.55] },
    ],
  });
  // Credenza against the CEO office's north wall.
  props.push({ placement: { position: [8.7, 0, -7.65] }, parts: [{ material: WALNUT, position: [0, 0.35, 0], scale: [2.4, 0.7, 0.45] }, { material: STONE, position: [0, 0.71, 0], scale: [2.42, 0.02, 0.47] }] });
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
      { material: STONE, position: [0, 0.1 + (rh - 0.1) / 2, -0.24], scale: [rw, rh - 0.1, 0.34] },
      ...Array.from({ length: flutes }, (_, i): Part => ({
        geometry: 'cylinder',
        material: WALNUT,
        position: [-rw / 2 + 0.035 + i * (rw / flutes), 0.12 + (rh - 0.32) / 2, -0.42],
        scale: [0.055, rh - 0.32, 0.03],
      })),
      { material: STONE, position: [0, rh + 0.02, -0.3], scale: [rw + 0.1, 0.04, 0.42] },
      { material: WALNUT, position: [0, DESK_TOP.height - 0.02, 0.15], scale: [rw - 0.1, 0.04, 0.6] },
      { material: STEEL, position: [-rw / 2 + 0.06, DESK_TOP.height / 2, 0.2], scale: [0.04, DESK_TOP.height, 0.5] },
      { material: STEEL, position: [rw / 2 - 0.06, DESK_TOP.height / 2, 0.2], scale: [0.04, DESK_TOP.height, 0.5] },
      ...shift(monitor, 0.5, DESK_TOP.height, 0.05, Math.PI),
      ...shift(chair, 0, 0, 0.85, Math.PI),
    ],
  });
  // Feature wall behind reception: full-height white-oak slats on a charcoal backing.
  const slats = Math.round(FEATURE_WALL.width / 0.12);
  props.push({
    placement: { position: [FEATURE_WALL.x, 0, FLOOR.depth / 2] },
    parts: [
      { material: CHARCOAL, position: [0, WALL.height / 2, -0.015], scale: [FEATURE_WALL.width, WALL.height, 0.03], castShadow: false },
      ...Array.from({ length: slats }, (_, i): Part => ({
        material: WALNUT,
        position: [-FEATURE_WALL.width / 2 + 0.06 + i * (FEATURE_WALL.width / slats), WALL.height / 2, -0.05],
        scale: [0.05, WALL.height, 0.045],
        castShadow: false,
      })),
    ],
  });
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

/** What the video wall shows: one tile per project floor, from the portfolio only. */
export function wallModel(portfolio: Portfolio): WallModel {
  return {
    title: 'Mission control',
    source: portfolio.mode === 'live' ? 'Live from GitHub' : 'Simulated demo',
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

/** Height of the pendant lamp model; it hangs with its top on the ceiling. */
const PENDANT_HEIGHT = 0.952;

/** The lounge rug and the boardroom rug: centre and size on the floor. */
export const MISSION_RUGS: readonly { readonly x: number; readonly z: number; readonly width: number; readonly depth: number }[] = [
  { x: LOUNGE.table.x, z: LOUNGE.table.z + 0.5, width: 4.2, depth: 2.8 },
  { x: BOARD_TABLE.center.x, z: BOARD_TABLE.center.z, width: BOARD_TABLE.width + 1.8, depth: BOARD_TABLE.depth + 2.0 },
];

/** Sofa, armchairs, coffee table, CEO guest chairs and pendants, as model placements. */
export const MISSION_MODELS: readonly ModelPlacement[] = [
  { model: 'sofa_02', x: LOUNGE.sofa.x, z: LOUNGE.sofa.z, rotationY: Math.PI },
  { model: 'modern_coffee_table_01', x: LOUNGE.table.x, z: LOUNGE.table.z, rotationY: 0 },
  { model: 'modern_arm_chair_01', x: LOUNGE.chairs[0].x, z: LOUNGE.chairs[0].z, rotationY: Math.PI / 2 },
  { model: 'modern_arm_chair_01', x: LOUNGE.chairs[1].x, z: LOUNGE.chairs[1].z, rotationY: -Math.PI / 2 },
  { model: 'modern_ceiling_lamp_01', x: LOUNGE.table.x, y: WALL.height - PENDANT_HEIGHT, z: LOUNGE.table.z, rotationY: 0 },
  ...[-0.9, 0, 0.9].map((dx) => ({ model: 'modern_ceiling_lamp_01', x: RECEPTION_DESK.center.x + dx, y: WALL.height - PENDANT_HEIGHT, z: RECEPTION_DESK.center.z - 0.3, rotationY: 0 })),
  ...CEO_GUEST_CHAIRS.map((c) => ({ model: 'mid_century_lounge_chair', x: c.x, z: c.z, rotationY: Math.PI })),
  ...[-0.9, 0.9].map((dx) => ({ model: 'modern_ceiling_lamp_01', x: BOARD_TABLE.center.x + dx, y: WALL.height - PENDANT_HEIGHT, z: BOARD_TABLE.center.z, rotationY: 0 })),
];
