import type { AgentLimits } from './types.ts';

export const DEFAULT_LIMITS: AgentLimits = {
  concurrent: 2,
  tasksPerDay: 10,
  minutesPerTask: 30,
  claudeTurns: 60,
  testRetries: 1,
  reviewRounds: 2,
  checkRetries: 1,
  ceoHeadcount: 0,
};

/** Ranges the office accepts when the owner changes a limit. */
export const LIMIT_RANGES: { readonly [K in keyof AgentLimits]: readonly [number, number] } = {
  concurrent: [1, 6],
  tasksPerDay: [1, 100],
  minutesPerTask: [5, 120],
  claudeTurns: [5, 200],
  testRetries: [0, 3],
  reviewRounds: [1, 5],
  checkRetries: [0, 3],
  ceoHeadcount: [0, 12],
};

/** Clamps every limit to its range; unknown or broken values fall back to the default. */
export function sanitizeLimits(input: Partial<Record<keyof AgentLimits, unknown>> | null | undefined): AgentLimits {
  const out = { ...DEFAULT_LIMITS } as Record<keyof AgentLimits, number>;
  for (const key of Object.keys(DEFAULT_LIMITS) as (keyof AgentLimits)[]) {
    const value = input?.[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const [lo, hi] = LIMIT_RANGES[key];
    out[key] = Math.min(hi, Math.max(lo, Math.round(value)));
  }
  return out;
}

export interface Usage {
  /** Runs going now. */
  readonly running: number;
  /** Runs started on the owner's current day. */
  readonly startedToday: number;
}

/** Why a new run may not start now, or null when it may. */
export function startBlocked(usage: Usage, limits: AgentLimits, stopAll: boolean): string | null {
  if (stopAll) return 'All agents are stopped';
  if (usage.running >= limits.concurrent) return `${String(limits.concurrent)} agents are already working`;
  if (usage.startedToday >= limits.tasksPerDay) return `Daily limit of ${String(limits.tasksPerDay)} tasks reached`;
  return null;
}

/** True once a run has gone past its time limit. */
export function overTime(startedAt: string | null, now: number, limits: AgentLimits): boolean {
  if (!startedAt) return false;
  const started = Date.parse(startedAt);
  return Number.isFinite(started) && now - started > limits.minutesPerTask * 60_000;
}

/** The owner's local day, `YYYY-MM-DD`, for the daily count. */
export function dayKey(time: number, offsetMinutes = new Date(time).getTimezoneOffset()): string {
  return new Date(time - offsetMinutes * 60_000).toISOString().slice(0, 10);
}
