import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS } from './limits.ts';
import { advance, branchFor, newTask } from './machine.ts';
import type { AgentTask, TaskEvent } from './types.ts';

const T = '2026-12-30T08:00:00.000Z';
const base = () => newTask({ id: 'T-1', repo: 'ragzest/demo', title: '  Add a footer  ', now: T });

function run(task: AgentTask, ...events: TaskEvent[]): AgentTask {
  return events.reduce((t, e) => {
    const r = advance(t, e, DEFAULT_LIMITS, T);
    if (!r.ok) throw new Error(r.error);
    return r.task;
  }, task);
}

const toReview: TaskEvent[] = [
  { type: 'picked', agent: 'dev-1' },
  { type: 'workspace_ready' },
  { type: 'coded' },
  { type: 'tests', ok: true },
  { type: 'pushed', pr: 7 },
];

describe('task machine', () => {
  it('starts queued on its own agent branch', () => {
    const t = base();
    expect(t.stage).toBe('queued');
    expect(t.title).toBe('Add a footer');
    expect(t.branch).toBe('agent/t-1');
  });

  it('runs the happy path to merged', () => {
    const t = run(base(), ...toReview, { type: 'review', reviewer: 'rev-1', approve: true }, { type: 'checks', ok: true }, { type: 'merged' });
    expect(t.stage).toBe('merged');
    expect(t).toMatchObject({ assignee: 'dev-1', reviewer: 'rev-1', pr: 7, startedAt: null });
  });

  it('retries failing tests once, then hands the task back', () => {
    const once = run(base(), { type: 'picked', agent: 'dev-1' }, { type: 'workspace_ready' }, { type: 'coded' }, { type: 'tests', ok: false });
    expect(once.stage).toBe('coding');
    const twice = run(once, { type: 'coded' }, { type: 'tests', ok: false });
    expect(twice.stage).toBe('needs_you');
    expect(twice.reason).toBe('Tests still fail after 2 tries');
  });

  it('lets a review ask for changes once, and hands back on the second', () => {
    const changes = run(base(), ...toReview, { type: 'review', reviewer: 'rev-1', approve: false });
    expect(changes.stage).toBe('coding');
    const again = run(changes, { type: 'coded' }, { type: 'tests', ok: true }, { type: 'pushed', pr: 7 }, { type: 'review', reviewer: 'rev-1', approve: false });
    expect(again.stage).toBe('needs_you');
    expect(again.attempts.review).toBe(2);
  });

  it('refuses a review by the author', () => {
    const t = run(base(), ...toReview);
    const r = advance(t, { type: 'review', reviewer: 'dev-1', approve: true }, DEFAULT_LIMITS, T);
    expect(r.ok).toBe(false);
  });

  it('retries failing checks once', () => {
    const t = run(base(), ...toReview, { type: 'review', reviewer: 'rev-1', approve: true }, { type: 'checks', ok: false });
    expect(t.stage).toBe('coding');
    const end = run(t, { type: 'coded' }, { type: 'tests', ok: true }, { type: 'pushed', pr: 7 }, { type: 'review', reviewer: 'rev-1', approve: true }, { type: 'checks', ok: false });
    expect(end.stage).toBe('needs_you');
  });

  it('refuses events out of order, so nothing skips review or checks', () => {
    const t = run(base(), ...toReview);
    expect(advance(t, { type: 'merged' }, DEFAULT_LIMITS, T).ok).toBe(false);
    expect(advance(t, { type: 'checks', ok: true }, DEFAULT_LIMITS, T).ok).toBe(false);
    expect(advance(base(), { type: 'coded' }, DEFAULT_LIMITS, T).ok).toBe(false);
  });

  it('stops any unfinished task, and times out only running ones', () => {
    expect(run(base(), { type: 'stop', reason: 'Stopped by you' }).stage).toBe('stopped');
    const coding = run(base(), { type: 'picked', agent: 'dev-1' }, { type: 'workspace_ready' });
    expect(run(coding, { type: 'timeout' }).reason).toBe('Took longer than 30 minutes');
    expect(advance(base(), { type: 'timeout' }, DEFAULT_LIMITS, T).ok).toBe(false);
    const merged = run(base(), ...toReview, { type: 'review', reviewer: 'r', approve: true }, { type: 'checks', ok: true }, { type: 'merged' });
    expect(advance(merged, { type: 'stop', reason: 'x' }, DEFAULT_LIMITS, T).ok).toBe(false);
  });

  it('requeues a handed-back task with fresh attempts', () => {
    const back = run(base(), { type: 'picked', agent: 'dev-1' }, { type: 'stop', reason: 'Stopped by you' }, { type: 'requeue' });
    expect(back).toMatchObject({ stage: 'queued', assignee: null, attempts: { tests: 0, review: 0, checks: 0 } });
  });

  it('makes safe branch names', () => {
    expect(branchFor('Fix: the ../../main thing!')).toBe('agent/fix-the-main-thing');
    expect(branchFor('***')).toBe('agent/task');
  });
});
