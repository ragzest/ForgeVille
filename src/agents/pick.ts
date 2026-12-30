import type { AgentTask, HiredAgent } from './types.ts';
import { isActive } from './machine.ts';

/** An agent is busy while any task names it as assignee or as reviewer of a task in review. */
export function busyAgents(tasks: readonly AgentTask[]): Set<string> {
  const busy = new Set<string>();
  for (const t of tasks) {
    if (!isActive(t.stage)) continue;
    if (t.assignee) busy.add(t.assignee);
    if (t.stage === 'reviewing' && t.reviewer) busy.add(t.reviewer);
  }
  return busy;
}

export interface Pick {
  readonly task: string;
  readonly agent: string;
}

/**
 * Which queued tasks start now, oldest first, each with a free developer on
 * the same project floor. Stops at `slots` (from the concurrency and daily
 * limits). Projects the owner has not opened to agents are skipped.
 */
export function pickWork(tasks: readonly AgentTask[], agents: readonly HiredAgent[], allowedRepos: ReadonlySet<string>, slots: number): Pick[] {
  const busy = busyAgents(tasks);
  const picks: Pick[] = [];
  const queued = tasks.filter((t) => t.stage === 'queued').sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  for (const task of queued) {
    if (picks.length >= slots) break;
    const repo = task.repo.toLowerCase();
    if (!allowedRepos.has(repo)) continue;
    if (!hasReviewer(agents, repo)) continue;
    const dev = agents.find((a) => a.role === 'developer' && a.repo.toLowerCase() === repo && !busy.has(a.id));
    if (!dev) continue;
    busy.add(dev.id);
    picks.push({ task: task.id, agent: dev.id });
  }
  return picks;
}

/** A floor can only merge with a reviewer on it. */
export function hasReviewer(agents: readonly HiredAgent[], repo: string): boolean {
  return agents.some((a) => a.role === 'reviewer' && a.repo.toLowerCase() === repo.toLowerCase());
}

/**
 * The reviewer for a pull request: a reviewer on the same floor, preferring
 * the other tool from the author's, never the author.
 */
export function pickReviewer(agents: readonly HiredAgent[], author: HiredAgent): HiredAgent | null {
  const pool = agents.filter((a) => a.role === 'reviewer' && a.id !== author.id && a.repo.toLowerCase() === author.repo.toLowerCase());
  return pool.find((a) => a.tool !== author.tool) ?? pool[0] ?? null;
}
