import { TASK_COLUMNS, type TaskColumn } from '../../domain/index.ts';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { WorkflowState } from '../../store/workflowStore.ts';
import { useStore } from 'zustand';

/**
 * The board as a little game: every legal move that pushes work toward
 * Merged scores points, shipping scores a bonus, and a run of good moves
 * builds a streak multiplier. A refused move breaks the streak. Scores live
 * for the session only and never touch the workflow snapshot.
 */

/** Columns in the order work flows; Blocked sits off to the side. */
const FLOW: readonly TaskColumn[] = TASK_COLUMNS.filter((c) => c !== 'blocked');

export interface MoveScore {
  readonly points: number;
  /** A short cheer for the toast, e.g. "Shipped!". */
  readonly cheer: string;
  /** True when the move shipped a task: time for confetti. */
  readonly shipped: boolean;
}

export const MAX_STREAK = 3;
export const SHIP_POINTS = 50;

/** Points for one legal move, before the streak multiplier. */
export function scoreMove(from: TaskColumn, to: TaskColumn): MoveScore {
  if (from === 'blocked') return { points: 25, cheer: 'Unblocked!', shipped: false };
  if (to === 'blocked') return { points: 0, cheer: 'Parked in Blocked', shipped: false };
  const steps = stepsForward(from, to);
  if (steps > 0) return { points: 10 * steps, cheer: steps > 1 ? 'Big push!' : 'Nice move', shipped: false };
  return { points: 0, cheer: 'Moved back', shipped: false };
}

function stepsForward(from: TaskColumn, to: TaskColumn): number {
  const a = FLOW.indexOf(from);
  const b = FLOW.indexOf(to);
  if (a < 0 || b < 0) return 0;
  return Math.max(0, b - a);
}

export interface BoardGameState {
  readonly score: number;
  /** 1..MAX_STREAK; multiplies the next scoring move. */
  readonly streak: number;
  readonly shipped: number;
  /** The latest outcome, for the toast; `id` changes on every play. */
  readonly last: { readonly id: number; readonly ok: boolean; readonly text: string; readonly points: number; readonly shipped: boolean } | null;
  readonly play: (from: TaskColumn, to: TaskColumn, outcome: { ok: true } | { ok: false; reason: string }) => void;
  /** A task merged (through its pull request): the big bonus and confetti. */
  readonly ship: (count?: number) => void;
  /** The last ship whose confetti has fallen, so reopening the board does not replay it. */
  readonly celebrated: number | null;
  readonly celebrate: (id: number) => void;
  readonly reset: () => void;
}

export function createBoardGame() {
  return createStore<BoardGameState>()((set) => ({
    score: 0,
    streak: 1,
    shipped: 0,
    last: null,
    celebrated: null,
    celebrate: (id) => {
      set({ celebrated: id });
    },
    play: (from, to, outcome) => {
      set((s) => {
        const id = (s.last?.id ?? 0) + 1;
        if (!outcome.ok) return { streak: 1, last: { id, ok: false, text: outcome.reason, points: 0, shipped: false } };
        const move = scoreMove(from, to);
        const points = move.points * s.streak;
        const streak = move.points > 0 ? Math.min(MAX_STREAK, s.streak + 1) : s.streak;
        const combo = s.streak > 1 && move.points > 0 ? ` ×${String(s.streak)} streak` : '';
        return {
          score: s.score + points,
          streak,
          shipped: s.shipped + (move.shipped ? 1 : 0),
          last: { id, ok: true, text: `${move.cheer}${combo}`, points, shipped: move.shipped },
        };
      });
    },
    ship: (count = 1) => {
      set((s) => {
        const points = SHIP_POINTS * count * s.streak;
        return {
          score: s.score + points,
          streak: Math.min(MAX_STREAK, s.streak + 1),
          shipped: s.shipped + count,
          last: { id: (s.last?.id ?? 0) + 1, ok: true, text: count > 1 ? `Shipped ${String(count)}!` : 'Shipped!', points, shipped: true },
        };
      });
    },
    reset: () => {
      set({ score: 0, streak: 1, shipped: 0, last: null, celebrated: null });
    },
  }));
}

export const boardGame = createBoardGame();

export function useBoardGame<T>(select: (s: BoardGameState) => T): T {
  return useStore(boardGame, select);
}

/**
 * Scores merges wherever they happen (the QA panel merges pull requests):
 * whenever a successful command raises the merged count. Loading a scenario
 * is not a command, so switching scenarios never counts as shipping.
 */
export function watchShips(store: StoreApi<WorkflowState>, game = boardGame): () => void {
  const merged = (s: WorkflowState) => s.snapshot.tasks.filter((t) => t.column === 'merged').length;
  let seen = merged(store.getState());
  return store.subscribe((state) => {
    const now = merged(state);
    if (now > seen && state.lastResult?.ok) game.getState().ship(now - seen);
    seen = now;
  });
}
