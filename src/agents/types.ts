/**
 * Real hired agents (RA stories). An agent the owner hired takes a task from
 * the office through code, tests, a pull request, a second agent's review and
 * GitHub's checks to a merge. Pure types, shared by the agent runner
 * (`npm run agents`, on the owner's computer) and the app.
 */

/** The coding CLI an agent works in. Both run on the owner's own account. */
export type AgentTool = 'claude' | 'codex';

/** Developers write the code; reviewers approve or ask for changes. */
export type AgentRole = 'developer' | 'reviewer';

export interface HiredAgent {
  readonly id: string;
  readonly name: string;
  readonly role: AgentRole;
  readonly tool: AgentTool;
  /** Model name passed to the CLI, or null for the CLI's default. */
  readonly model: string | null;
  /** `owner/name` of the project floor the agent works on. */
  readonly repo: string;
  readonly hiredAt: string;
  /** The owner, or the CEO within the headcount the owner allows (RA-07). */
  readonly hiredBy: 'owner' | 'ceo';
}

/**
 * Where a task stands. The happy path runs top to bottom:
 * queued → setup → coding → testing → pushing → reviewing → checks → merging → merged.
 * `needs_you` and `stopped` end a run and hand the task back to the owner.
 */
export type TaskStage =
  | 'queued'
  | 'setup'
  | 'coding'
  | 'testing'
  | 'pushing'
  | 'reviewing'
  | 'checks'
  | 'merging'
  | 'merged'
  | 'needs_you'
  | 'stopped';

export const FINAL_STAGES: readonly TaskStage[] = ['merged', 'needs_you', 'stopped'];

export interface TaskAttempts {
  /** Failed test runs in the worktree. */
  readonly tests: number;
  /** Review rounds that asked for changes. */
  readonly review: number;
  /** Failed GitHub check runs. */
  readonly checks: number;
}

export interface AgentTask {
  readonly id: string;
  /** `owner/name`. */
  readonly repo: string;
  readonly title: string;
  readonly body: string;
  readonly stage: TaskStage;
  /** GitHub issue the task was opened as (RA-03). */
  readonly issue: number | null;
  /** Branch the helper pushes: `agent/<task id>`. */
  readonly branch: string;
  readonly pr: number | null;
  /** Developer working on it. */
  readonly assignee: string | null;
  /** Reviewer of the pull request; never the assignee. */
  readonly reviewer: string | null;
  readonly attempts: TaskAttempts;
  readonly createdAt: string;
  /** When the current run was picked up, for the time limit. */
  readonly startedAt: string | null;
  readonly updatedAt: string;
  /** Why the task ended in `needs_you` or `stopped`, in plain words. */
  readonly reason: string | null;
  /** What the reviewer asked to change, handed to the developer's next run. */
  readonly feedback: string | null;
  /** The developer's own summary of its last run. */
  readonly summary: string | null;
}

/** What happened to a task. The runner reports these; `advance` decides the next stage. */
export type TaskEvent =
  | { readonly type: 'picked'; readonly agent: string }
  | { readonly type: 'workspace_ready' }
  | { readonly type: 'coded'; readonly summary?: string | null }
  | { readonly type: 'tests'; readonly ok: boolean }
  | { readonly type: 'pushed'; readonly pr: number }
  | { readonly type: 'review'; readonly reviewer: string; readonly approve: boolean; readonly notes?: string | null }
  | { readonly type: 'checks'; readonly ok: boolean }
  | { readonly type: 'merged' }
  | { readonly type: 'failed'; readonly reason: string }
  | { readonly type: 'timeout' }
  | { readonly type: 'stop'; readonly reason: string }
  | { readonly type: 'requeue' };

/** Hard limits. The runner refuses work past them; the owner changes them in the office. */
export interface AgentLimits {
  /** Agents working at the same time. */
  readonly concurrent: number;
  /** Tasks started per day (owner's local day). */
  readonly tasksPerDay: number;
  /** Minutes one run may take before it is stopped and handed back. */
  readonly minutesPerTask: number;
  /** Turns per Claude Code run (`--max-turns`). */
  readonly claudeTurns: number;
  /** Test failures retried before handing back. */
  readonly testRetries: number;
  /** Review rounds that may ask for changes before handing back. */
  readonly reviewRounds: number;
  /** Failed GitHub check runs retried before handing back. */
  readonly checkRetries: number;
  /** Agents the CEO may hire on its own (RA-07). 0 = only the owner hires. */
  readonly ceoHeadcount: number;
}
