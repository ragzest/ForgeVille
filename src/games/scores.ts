import type { GameId } from './catalog.ts';

const KEY = 'forgeville.games.best';

type Bests = Partial<Record<GameId, number>>;

function read(storage: Storage | undefined): Bests {
  try {
    const raw = storage?.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed) : {};
  } catch {
    return {};
  }
}

function defaultStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** Best score for a game on this browser, or 0. */
export function bestScore(id: GameId, storage = defaultStorage()): number {
  const value = read(storage)[id];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** Records a finished game's score. Returns true when it beats the old best. */
export function recordScore(id: GameId, score: number, storage = defaultStorage()): boolean {
  const bests = read(storage);
  const old = bests[id] ?? 0;
  if (score <= old) return false;
  try {
    storage?.setItem(KEY, JSON.stringify({ ...bests, [id]: score }));
  } catch {
    // Private mode or a full store: the score just is not kept.
  }
  return true;
}
