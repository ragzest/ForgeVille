import type { AgentLimits, AgentTask, TaskEvent, TaskStage } from './types.ts';
import { FINAL_STAGES } from './types.ts';

export type Advance = { readonly ok: true; readonly task: AgentTask } | { readonly ok: false; readonly error: string };

/** Stages a running task may be in: the ones a Stop or time-out applies to. */
const ACTIVE: readonly TaskStage[] = ['setup', 'coding', 'testing', 'pushing', 'reviewing', 'checks', 'merging'];

/** Which event each stage waits for. Anything else is refused. */
const EXPECTS: Partial<Record<TaskStage, readonly TaskEvent['type'][]>> = {
  queued: ['picked'],
  setup: ['workspace_ready'],
  coding: ['coded'],
  testing: ['tests'],
  pushing: ['pushed'],
  reviewing: ['review'],
  checks: ['checks'],
  merging: ['merged'],
  needs_you: ['requeue'],
  stopped: ['requeue'],
};

export function isFinal(stage: TaskStage): boolean {
  return FINAL_STAGES.includes(stage);
}

export function isActive(stage: TaskStage): boolean {
  return ACTIVE.includes(stage);
}

/**
 * The one place that decides a task's next stage. Pure: the runner reports
 * what happened, this returns the task as it now stands (or why the event
 * does not fit), so retries, review rounds and hand-backs follow the owner's
 * limits and nothing else.
 */
export function advance(task: AgentTask, event: TaskEvent, limits: AgentLimits, now: string): Advance {
  const next = (patch: Partial<AgentTask>): Advance => ({ ok: true, task: { ...task, ...patch, updatedAt: now } });
  const handBack = (reason: string): Advance => next({ stage: 'needs_you', reason });

  if (event.type === 'stop') {
    if (isFinal(task.stage)) return { ok: false, error: `Task is already ${task.stage}` };
    return next({ stage: 'stopped', reason: event.reason });
  }
  if (event.type === 'timeout' || event.type === 'failed') {
    if (!isActive(task.stage)) return { ok: false, error: `Task is not running (${task.stage})` };
    return handBack(event.type === 'timeout' ? `Took longer than ${String(limits.minutesPerTask)} minutes` : event.reason);
  }
  if (!(EXPECTS[task.stage] ?? []).includes(event.type)) {
    return { ok: false, error: `${event.type} does not fit a task that is ${task.stage}` };
  }

  switch (event.type) {
    case 'picked':
      return next({ stage: 'setup', assignee: event.agent, startedAt: now, reason: null });
    case 'workspace_ready':
      return next({ stage: 'coding' });
    case 'coded':
      return next({ stage: 'testing', summary: event.summary ?? task.summary });
    case 'tests': {
      // After a review asked for changes, the pull request already exists: push and go back to review.
      if (event.ok) return next({ stage: 'pushing' });
      const tests = task.attempts.tests + 1;
      if (tests > limits.testRetries) return handBack(`Tests still fail after ${String(tests)} tries`);
      return next({ stage: 'coding', feedback: 'The tests failed after your change. Run them, find the cause and fix it.', attempts: { ...task.attempts, tests } });
    }
    case 'pushed':
      return next({ stage: 'reviewing', pr: event.pr });
    case 'review': {
      if (event.reviewer === task.assignee) return { ok: false, error: 'An agent cannot review its own work' };
      if (event.approve) return next({ stage: 'checks', reviewer: event.reviewer, feedback: null });
      const review = task.attempts.review + 1;
      if (review >= limits.reviewRounds) {
        return next({ stage: 'needs_you', reviewer: event.reviewer, feedback: event.notes ?? null, attempts: { ...task.attempts, review }, reason: `Review still asks for changes after ${String(review)} rounds` });
      }
      return next({ stage: 'coding', reviewer: event.reviewer, feedback: event.notes ?? null, attempts: { ...task.attempts, review } });
    }
    case 'checks': {
      // Waiting for GitHub's checks does not count against the run's time limit.
      if (event.ok) return next({ stage: 'merging', startedAt: now });
      const checks = task.attempts.checks + 1;
      if (checks > limits.checkRetries) return handBack(`GitHub checks still fail after ${String(checks)} runs`);
      return next({ stage: 'coding', startedAt: now, feedback: 'GitHub checks failed on the pull request. Find and fix the cause.', attempts: { ...task.attempts, checks } });
    }
    case 'merged':
      return next({ stage: 'merged', startedAt: null });
    case 'requeue':
      return next({ stage: 'queued', assignee: null, startedAt: null, reason: null, feedback: null, attempts: { tests: 0, review: 0, checks: 0 } });
  }
}

/** Branch name the helper pushes for a task. Only safe characters; never `main`. */
export function branchFor(taskId: string): string {
  const slug = taskId.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return `agent/${slug || 'task'}`;
}

export function newTask(input: { id: string; repo: string; title: string; body?: string; issue?: number | null; now: string }): AgentTask {
  return {
    id: input.id,
    repo: input.repo,
    title: input.title.trim().slice(0, 200),
    body: (input.body ?? '').slice(0, 8000),
    stage: 'queued',
    issue: input.issue ?? null,
    branch: branchFor(input.id),
    pr: null,
    assignee: null,
    reviewer: null,
    attempts: { tests: 0, review: 0, checks: 0 },
    createdAt: input.now,
    startedAt: null,
    updatedAt: input.now,
    reason: null,
    feedback: null,
    summary: null,
  };
}
