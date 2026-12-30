import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, dayKey, overTime, sanitizeLimits, startBlocked } from './limits.ts';

describe('limits', () => {
  it('clamps and defaults', () => {
    expect(sanitizeLimits(null)).toEqual(DEFAULT_LIMITS);
    expect(sanitizeLimits({ concurrent: 50, tasksPerDay: -3, minutesPerTask: 'x', ceoHeadcount: 2.6 })).toMatchObject({ concurrent: 6, tasksPerDay: 1, minutesPerTask: 30, ceoHeadcount: 3 });
  });

  it('blocks new runs past a limit or when everything is stopped', () => {
    expect(startBlocked({ running: 0, startedToday: 0 }, DEFAULT_LIMITS, false)).toBeNull();
    expect(startBlocked({ running: 2, startedToday: 0 }, DEFAULT_LIMITS, false)).toBe('2 agents are already working');
    expect(startBlocked({ running: 0, startedToday: 10 }, DEFAULT_LIMITS, false)).toBe('Daily limit of 10 tasks reached');
    expect(startBlocked({ running: 0, startedToday: 0 }, DEFAULT_LIMITS, true)).toBe('All agents are stopped');
  });

  it('times runs out', () => {
    const start = '2026-12-30T08:00:00Z';
    expect(overTime(start, Date.parse(start) + 29 * 60_000, DEFAULT_LIMITS)).toBe(false);
    expect(overTime(start, Date.parse(start) + 31 * 60_000, DEFAULT_LIMITS)).toBe(true);
    expect(overTime(null, 0, DEFAULT_LIMITS)).toBe(false);
  });

  it('counts days in the owner time zone', () => {
    const t = Date.parse('2026-12-30T23:30:00Z');
    expect(dayKey(t, 0)).toBe('2026-12-30');
    expect(dayKey(t, -60)).toBe('2026-12-31');
  });
});
