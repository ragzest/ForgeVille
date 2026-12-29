import type { Footprint, Point2 } from '../world/layout.ts';

/**
 * Office mini-games: where each one stands on the floor and how to reach it.
 * Purely presentation; nothing here touches workflow state. The games' code
 * loads only when one is opened, so the office pays nothing for them up front.
 */

export type GameId = 'game:paper-toss' | 'game:darts' | 'game:table-tennis';

export interface GameSpot {
  /** Stable interactive id, prefixed `game:`. */
  readonly id: GameId;
  readonly label: string;
  /** One line on how to play, shown on the start card. */
  readonly blurb: string;
  /** What the player walks up to: the bin, the board, the table. */
  readonly footprint: Footprint;
  /** Where a visitor stands to play. */
  readonly approach: Point2;
}

export const GAME_SPOTS: readonly GameSpot[] = [
  {
    id: 'game:paper-toss',
    label: 'Paper toss',
    blurb: 'Flick crumpled paper into the bin. Mind the desk fan.',
    footprint: { center: { x: 4.6, z: 1.2 }, width: 0.4, depth: 0.4 },
    approach: { x: 4.6, z: 2.4 },
  },
  {
    id: 'game:darts',
    label: 'Darts',
    blurb: 'Eight rounds, three darts each. Hold to steady your hand, release to throw.',
    // The throwing lane: from the oche (2.37 m out) to the board on the east wall.
    footprint: { center: { x: 10.8, z: -1.4 }, width: 2.2, depth: 0.6 },
    approach: { x: 9.3, z: -1.4 },
  },
  {
    id: 'game:table-tennis',
    label: 'Table tennis',
    blurb: 'First to seven against a colleague. Move the mouse to play; swing across the ball to hit harder.',
    // A full-size table in the north-west corner, its long side east to west.
    footprint: { center: { x: -8.9, z: -6.35 }, width: 2.74, depth: 1.525 },
    approach: { x: -8.9, z: -4.9 },
  },
];

const GAME_IDS: ReadonlySet<string> = new Set(GAME_SPOTS.map((g) => g.id));

export function isGameId(id: string): id is GameId {
  return GAME_IDS.has(id);
}

export function gameSpot(id: GameId): GameSpot {
  const spot = GAME_SPOTS.find((g) => g.id === id);
  if (!spot) throw new Error(`Unknown game ${id}`);
  return spot;
}

/** Interaction targets for the games, in the same shape as desks and landmarks. */
export function gameTargets(): { id: string; label: string; footprint: Footprint }[] {
  return GAME_SPOTS.map((g) => ({ id: g.id, label: g.label, footprint: g.footprint }));
}
