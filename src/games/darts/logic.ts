import { scoreAt, type Hit } from './board.ts';

/**
 * Darts, "count-up": eight rounds of three darts, highest total wins. The aim
 * point sways like a real hand; steadying (holding the button) slows the sway
 * for a moment but it drifts again if held too long.
 */

export const ROUNDS = 8;
export const DARTS_PER_ROUND = 3;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Hand sway in mm at time t (seconds). `steady` 0..1 shrinks it. */
export function sway(t: number, steady = 0): Point {
  const k = 1 - 0.75 * Math.max(0, Math.min(1, steady));
  return {
    x: k * (38 * Math.sin(t * 1.7) + 14 * Math.sin(t * 4.3 + 1.1)),
    y: k * (30 * Math.sin(t * 2.3 + 0.6) + 12 * Math.cos(t * 3.7)),
  };
}

/**
 * How steady the hand is after holding for `held` seconds: it settles over
 * about a second, then tires after three.
 */
export function steadiness(held: number): number {
  if (held <= 0) return 0;
  if (held < 1) return held;
  if (held < 3) return 1;
  return Math.max(0, 1 - (held - 3) * 0.8);
}

/** Where a dart lands: the aim point plus a little release scatter (mm). */
export function land(aim: Point, random: () => number, scatter = 9): Point {
  // Box-Muller for a natural spread.
  const u = Math.max(1e-6, random());
  const v = random();
  const r = scatter * Math.sqrt(-2 * Math.log(u));
  return { x: aim.x + r * Math.cos(2 * Math.PI * v), y: aim.y + r * Math.sin(2 * Math.PI * v) };
}

export interface Dart {
  readonly at: Point;
  readonly hit: Hit;
}

export interface DartsState {
  readonly round: number;
  /** Darts in the board this round. */
  readonly darts: readonly Dart[];
  readonly total: number;
  readonly over: boolean;
}

export const NEW_DARTS: DartsState = { round: 1, darts: [], total: 0, over: false };

/** Adds a dart; the fourth throw of a round clears the board and starts the next round. */
export function throwDart(state: DartsState, at: Point): DartsState {
  if (state.over) return state;
  const fresh = state.darts.length >= DARTS_PER_ROUND;
  const round = fresh ? state.round + 1 : state.round;
  const darts = [...(fresh ? [] : state.darts), { at, hit: scoreAt(at.x, at.y) }];
  const total = state.total + (darts[darts.length - 1]?.hit.score ?? 0);
  return { round, darts, total, over: round === ROUNDS && darts.length === DARTS_PER_ROUND };
}

export function roundScore(state: DartsState): number {
  return state.darts.reduce((sum, d) => sum + d.hit.score, 0);
}

/** Call-out for a round, as a darts caller would. */
export function callOut(state: DartsState): string | null {
  if (state.darts.length < DARTS_PER_ROUND) return null;
  const score = roundScore(state);
  if (score === 180) return 'One hundred and eighty!';
  if (score >= 100) return `Ton ${score === 100 ? '' : String(score - 100)}`.trim();
  return String(score);
}
