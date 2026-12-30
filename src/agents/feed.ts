import { AGENTS_API_VERSION, type AgentsSnapshot } from './api.ts';
import { sanitizeLimits } from './limits.ts';
import { loadState } from './state.ts';
import type { AgentTask } from './types.ts';

/**
 * Checks what the agent runner sent before the office uses it. Reuses the
 * runner's own state reader, so the same malformed entries are dropped on
 * both sides.
 */
export function parseAgentsSnapshot(input: unknown): AgentsSnapshot | null {
  if (typeof input !== 'object' || input === null) return null;
  const raw = input as Record<string, unknown>;
  if (raw.version !== AGENTS_API_VERSION || typeof raw.generatedAt !== 'string') return null;
  const state = loadState(JSON.stringify({ version: 1, agents: raw.agents, tasks: raw.tasks, projects: raw.projects, limits: raw.limits, stopAll: raw.stopAll }));
  const usage = (typeof raw.usage === 'object' && raw.usage !== null ? raw.usage : {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  return {
    version: AGENTS_API_VERSION,
    generatedAt: raw.generatedAt,
    agents: state.agents,
    tasks: state.tasks,
    projects: state.projects,
    limits: sanitizeLimits(state.limits),
    stopAll: state.stopAll,
    usage: { running: num(usage.running), startedToday: num(usage.startedToday), costUsdToday: num(usage.costUsdToday) },
  };
}

/** Plain words for a task's stage, as the board and panels show them. */
export const STAGE_WORDS: Readonly<Record<AgentTask['stage'], string>> = {
  queued: 'Waiting for an agent',
  setup: 'Getting the repo ready',
  coding: 'Coding',
  testing: 'Running the tests',
  pushing: 'Ready to open a pull request',
  reviewing: 'In review by an agent',
  checks: 'Waiting for GitHub checks',
  merging: 'Merging',
  merged: 'Merged',
  needs_you: 'Needs you',
  stopped: 'Stopped',
};
