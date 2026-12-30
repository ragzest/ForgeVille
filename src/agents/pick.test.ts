import { describe, expect, it } from 'vitest';
import { newTask } from './machine.ts';
import { pickReviewer, pickWork } from './pick.ts';
import type { HiredAgent } from './types.ts';

const agent = (id: string, role: HiredAgent['role'], tool: HiredAgent['tool'], repo = 'a/b'): HiredAgent => ({ id, name: id, role, tool, model: null, repo, hiredAt: '2026-12-30T00:00:00Z', hiredBy: 'owner' });
const task = (id: string, at: string, repo = 'a/b') => newTask({ id, repo, title: id, now: at });
const allowed = new Set(['a/b']);

describe('picking work', () => {
  const team: [HiredAgent, HiredAgent, HiredAgent] = [agent('d1', 'developer', 'claude'), agent('d2', 'developer', 'codex'), agent('r1', 'reviewer', 'codex')];

  it('gives the oldest queued tasks to free developers, up to the slots', () => {
    const tasks = [task('t2', '2026-12-30T09:00:00Z'), task('t1', '2026-12-30T08:00:00Z'), task('t3', '2026-12-30T10:00:00Z')];
    expect(pickWork(tasks, team, allowed, 5)).toEqual([{ task: 't1', agent: 'd1' }, { task: 't2', agent: 'd2' }]);
    expect(pickWork(tasks, team, allowed, 1)).toEqual([{ task: 't1', agent: 'd1' }]);
  });

  it('skips busy developers, closed projects and floors without a reviewer', () => {
    const busy = { ...task('t0', '2026-12-30T07:00:00Z'), stage: 'coding' as const, assignee: 'd1' };
    expect(pickWork([busy, task('t1', '2026-12-30T08:00:00Z')], team, allowed, 5)).toEqual([{ task: 't1', agent: 'd2' }]);
    expect(pickWork([task('t1', '2026-12-30T08:00:00Z', 'x/y')], [...team, agent('d9', 'developer', 'claude', 'x/y')], allowed, 5)).toEqual([]);
    expect(pickWork([task('t1', '2026-12-30T08:00:00Z')], [team[0]], allowed, 5)).toEqual([]);
  });

  it('prefers a reviewer on the other tool and never the author', () => {
    const r2 = agent('r2', 'reviewer', 'claude');
    expect(pickReviewer([r2, ...team], team[0])?.id).toBe('r1');
    expect(pickReviewer([r2], team[0])?.id).toBe('r2');
    expect(pickReviewer([agent('r3', 'reviewer', 'codex', 'c/d')], team[0])).toBeNull();
  });
});
