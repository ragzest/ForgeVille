import { DEFAULT_LIMITS, sanitizeLimits } from './limits.ts';
import type { AgentLimits, AgentTask, HiredAgent } from './types.ts';

/**
 * Everything the agent runner keeps between restarts, in
 * `~/.forgeville/agents.json` on the owner's computer. No tokens, no code.
 */
export const STATE_VERSION = 1;

export interface ProjectSettings {
  /** `owner/name`, lower case. Agents work only on repos listed here with `allowed`. */
  readonly repo: string;
  readonly allowed: boolean;
  /** Overrides the detected test command, as an argument list. */
  readonly testCommand: readonly string[] | null;
}

export interface RunnerState {
  readonly version: typeof STATE_VERSION;
  readonly agents: readonly HiredAgent[];
  readonly tasks: readonly AgentTask[];
  readonly projects: readonly ProjectSettings[];
  readonly limits: AgentLimits;
  /** The red switch: nothing starts while it is on. */
  readonly stopAll: boolean;
  /** Runs started on `day` (owner's local day). */
  readonly day: { readonly key: string; readonly started: number };
  /** Claude Code's own cost estimate, summed per day. */
  readonly costUsd: { readonly key: string; readonly total: number };
}

export function emptyState(): RunnerState {
  return { version: STATE_VERSION, agents: [], tasks: [], projects: [], limits: DEFAULT_LIMITS, stopAll: false, day: { key: '', started: 0 }, costUsd: { key: '', total: 0 } };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string';

/** Reads a saved state, dropping anything malformed. A broken file gives an empty state. */
export function loadState(raw: string | null): RunnerState {
  if (!raw) return emptyState();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return emptyState();
  }
  if (!isObj(data) || data.version !== STATE_VERSION) return emptyState();
  const agents = Array.isArray(data.agents)
    ? data.agents.filter((a): a is HiredAgent => isObj(a) && str(a.id) && str(a.name) && str(a.repo) && (a.role === 'developer' || a.role === 'reviewer') && (a.tool === 'claude' || a.tool === 'codex'))
    : [];
  const tasks = Array.isArray(data.tasks) ? data.tasks.filter((t): t is AgentTask => isObj(t) && str(t.id) && str(t.repo) && str(t.title) && str(t.stage) && isObj(t.attempts)) : [];
  const projects = Array.isArray(data.projects)
    ? data.projects
        .filter((p): p is Record<string, unknown> => isObj(p) && str(p.repo))
        .map((p) => ({
          repo: (p.repo as string).toLowerCase(),
          allowed: p.allowed === true,
          testCommand: Array.isArray(p.testCommand) && p.testCommand.length > 0 && p.testCommand.every(str) ? (p.testCommand) : null,
        }))
    : [];
  const day = isObj(data.day) && str(data.day.key) && typeof data.day.started === 'number' ? { key: data.day.key, started: data.day.started } : { key: '', started: 0 };
  const cost = isObj(data.costUsd) && str(data.costUsd.key) && typeof data.costUsd.total === 'number' ? { key: data.costUsd.key, total: data.costUsd.total } : { key: '', total: 0 };
  return { version: STATE_VERSION, agents, tasks, projects, limits: sanitizeLimits(isObj(data.limits) ? data.limits : null), stopAll: data.stopAll === true, day, costUsd: cost };
}

export function allowedRepos(state: RunnerState): Set<string> {
  return new Set(state.projects.filter((p) => p.allowed).map((p) => p.repo));
}
