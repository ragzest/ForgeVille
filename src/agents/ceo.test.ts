import { describe, expect, it } from 'vitest';
import { CEO_COOLDOWN_MS, CEO_WAIT_MS, ceoHires } from './ceo.ts';
import { newTask } from './machine.ts';
import type { AgentTask, HiredAgent } from './types.ts';

const t0 = Date.parse('2026-12-30T08:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const agent = (id: string, role: HiredAgent['role'], tool: HiredAgent['tool'], extra: Partial<HiredAgent> = {}): HiredAgent => ({ id, name: id, role, tool, model: null, repo: 'acme/demo', hiredAt: iso(t0 - 3_600_000), hiredBy: 'owner', ...extra });
const queued = (id: string, at = t0): AgentTask => newTask({ id, repo: 'acme/demo', title: id, now: iso(at) });
const allowed = new Set(['acme/demo']);
const run = (over: Partial<Parameters<typeof ceoHires>[0]>) =>
  ceoHires({ tasks: [queued('t1')], agents: [agent('Ada', 'developer', 'claude')], allowedRepos: allowed, headcount: 2, stopAll: false, now: t0 + CEO_WAIT_MS, ...over });

describe('CEO hires on its own (RA-07)', () => {
  it('never hires with the default headcount of 0, when stopped, or before work has waited ten minutes', () => {
    expect(run({ headcount: 0 })).toEqual([]);
    expect(run({ stopAll: true })).toEqual([]);
    expect(run({ now: t0 + CEO_WAIT_MS - 1 })).toEqual([]);
    expect(run({ tasks: [] })).toEqual([]);
  });

  it('hires a reviewer on the other tool when the floor has none', () => {
    expect(run({})).toEqual([{ repo: 'acme/demo', role: 'reviewer', tool: 'codex', name: 'Bo' }]);
  });

  it('hires a developer when queued tasks outnumber free developers', () => {
    const busy = { ...queued('t0'), stage: 'coding' as const, assignee: 'Ada' };
    const agents = [agent('Ada', 'developer', 'codex'), agent('Rex', 'reviewer', 'claude')];
    expect(run({ agents, tasks: [busy, queued('t1')] })).toEqual([{ repo: 'acme/demo', role: 'developer', tool: 'codex', name: 'Bo' }]);
    expect(run({ agents, tasks: [queued('t1')] })).toEqual([]);
  });

  it('keeps to the headcount, counting only its own hires, and pauses after a hire on a floor', () => {
    const ceo = agent('Cy', 'reviewer', 'codex', { hiredBy: 'ceo', hiredAt: iso(t0) });
    expect(run({ headcount: 1, agents: [agent('Ada', 'developer', 'claude'), ceo] })).toEqual([]);
    const busy = { ...queued('t0'), stage: 'coding' as const, assignee: 'Ada' };
    const agents = [agent('Ada', 'developer', 'claude'), ceo];
    expect(run({ agents, tasks: [busy, queued('t1')], now: t0 + CEO_COOLDOWN_MS - 1 })).toEqual([]);
    expect(run({ agents, tasks: [busy, queued('t1')], now: t0 + CEO_COOLDOWN_MS })).toHaveLength(1);
  });

  it('only on floors open to agents', () => {
    expect(run({ allowedRepos: new Set() })).toEqual([]);
  });
});
