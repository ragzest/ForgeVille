import { cliCommand, developerPrompt, type CliCommand } from './commands.ts';
import { dayKey, overTime, startBlocked } from './limits.ts';
import { advance, isActive } from './machine.ts';
import type { RunOutcome } from './output.ts';
import { pickWork } from './pick.ts';
import { allowedRepos, type RunnerState } from './state.ts';
import type { AgentTask, HiredAgent, TaskEvent } from './types.ts';

/**
 * The agent runner's brain. It owns the runner state and moves tasks along;
 * every effect on the owner's computer (git, the CLIs, the tests, saving)
 * comes in through `RunnerEffects`, which `scripts/agents/agents.ts`
 * implements with real processes and tests implement with fakes. So this file
 * starts nothing itself, and the guard test checks that.
 *
 * RA-02 runs a task from the queue through coding and tests to a local
 * commit, and leaves it in `pushing`. RA-04 adds the push, review and merge.
 */
export interface RunnerEffects {
  now(): number;
  /** Fresh worktree for the task on its branch, from the repo's default branch. Returns its folder. */
  prepareWorkspace(task: AgentTask, signal: AbortSignal): Promise<string>;
  /** Runs a CLI in the folder until it exits or the signal aborts it. */
  runCli(command: CliCommand, dir: string, signal: AbortSignal, logName: string): Promise<RunOutcome>;
  /** Runs the repo's tests in the folder. `ok: null` when no test command was found. */
  runTests(task: AgentTask, dir: string, signal: AbortSignal): Promise<{ ok: boolean | null }>;
  /** Commits everything in the worktree. `changed: false` when there was nothing to commit. */
  commit(task: AgentTask, dir: string, message: string): Promise<{ changed: boolean }>;
  /** Opens the task as a GitHub issue labelled `forgeville` (RA-03). Returns its number. */
  openIssue?(task: AgentTask): Promise<number>;
  save(state: RunnerState): void;
  log(message: string): void;
}

export interface Runner {
  state(): RunnerState;
  /** Change the state from outside (hire, limits). The change is saved. */
  update(fn: (s: RunnerState) => RunnerState): void;
  /** Adds a task to the queue and, when the task has none yet, opens its GitHub issue. */
  addTask(task: AgentTask): void;
  /** Starts what may start and times out what ran too long. Call every few seconds. */
  tick(): void;
  /** Stops one task: its CLI or test run is killed, the task goes back to the owner. */
  stop(taskId: string, reason?: string): boolean;
  /** The red switch: stops every running task and blocks new ones until switched off. */
  setStopAll(on: boolean): void;
  /** Ids of tasks with a run in progress. */
  running(): string[];
  /** Resolves when every run in progress has settled (tests, shutdown). */
  idle(): Promise<void>;
}

export function createRunner(initial: RunnerState, fx: RunnerEffects): Runner {
  let state = initial;
  const runs = new Map<string, { controller: AbortController; done: Promise<void> }>();
  const issueJobs = new Map<string, Promise<void>>();

  /** Opens the task's issue once; later callers wait for the same attempt. */
  const ensureIssue = (taskId: string): Promise<void> => {
    const task = getTask(taskId);
    if (!fx.openIssue || task?.issue !== null) return Promise.resolve();
    const pending = issueJobs.get(taskId);
    if (pending) return pending;
    const job = fx
      .openIssue(task)
      .then((issue) => {
        const now = getTask(taskId);
        if (now) setTask({ ...now, issue, updatedAt: iso() });
        fx.log(`${taskId}: opened issue #${String(issue)} on ${task.repo}`);
      })
      .catch((err: unknown) => {
        fx.log(`${taskId}: could not open the GitHub issue: ${err instanceof Error ? err.message : String(err)}`);
      })
      .finally(() => issueJobs.delete(taskId));
    issueJobs.set(taskId, job);
    return job;
  };
  const iso = () => new Date(fx.now()).toISOString();

  const save = () => { fx.save(state); };
  const setTask = (task: AgentTask) => {
    state = { ...state, tasks: state.tasks.map((t) => (t.id === task.id ? task : t)) };
    save();
  };
  const getTask = (id: string) => state.tasks.find((t) => t.id === id);
  const mustTask = (id: string): AgentTask => {
    const t = getTask(id);
    if (!t) throw new Error('The task was removed');
    return t;
  };

  /** Applies an event; returns the task as it now stands, or null if the event did not fit. */
  const apply = (id: string, event: TaskEvent): AgentTask | null => {
    const task = getTask(id);
    if (!task) return null;
    const r = advance(task, event, state.limits, iso());
    if (!r.ok) {
      fx.log(`${id}: ${r.error}`);
      return null;
    }
    setTask(r.task);
    if (r.task.stage === 'needs_you' || r.task.stage === 'stopped') fx.log(`${id}: ${r.task.stage} — ${r.task.reason ?? ''}`);
    return r.task;
  };

  // Tasks that were running when the runner last quit cannot be resumed safely.
  for (const t of state.tasks) if (isActive(t.stage) && t.stage !== 'pushing') apply(t.id, { type: 'failed', reason: 'The agent runner restarted while this task was running' });

  async function pipeline(taskId: string, agent: HiredAgent, signal: AbortSignal): Promise<void> {
    const alive = () => !signal.aborted && isActive(getTask(taskId)?.stage ?? 'queued');
    try {
      await ensureIssue(taskId);
      if (fx.openIssue && mustTask(taskId).issue === null) {
        apply(taskId, { type: 'failed', reason: 'Could not open the GitHub issue. Is gh signed in?' });
        return;
      }
      if (!alive()) return;
      const dir = await fx.prepareWorkspace(mustTask(taskId), signal);
      if (!alive() || !apply(taskId, { type: 'workspace_ready' })) return;
      for (;;) {
        const task = getTask(taskId);
        if (task?.stage !== 'coding' || !alive()) return;
        const outcome = await fx.runCli(cliCommand(agent, developerPrompt(agent, task), state.limits), dir, signal, `code-${String(task.attempts.tests + task.attempts.review + task.attempts.checks)}`);
        if (!alive()) return;
        if (outcome.costUsd) addCost(outcome.costUsd);
        if (!outcome.ok) {
          apply(taskId, { type: 'failed', reason: `${agent.tool === 'claude' ? 'Claude Code' : 'Codex'} stopped without finishing` });
          return;
        }
        if (!apply(taskId, { type: 'coded', summary: outcome.reply })) return;
        const tests = await fx.runTests(mustTask(taskId), dir, signal);
        if (!alive()) return;
        if (tests.ok === null) {
          apply(taskId, { type: 'failed', reason: 'No test command found. Set one for this project.' });
          return;
        }
        if (tests.ok) {
          // Commit before the task shows as ready to push, so nothing sees it half done.
          const { changed } = await fx.commit(mustTask(taskId), dir, commitMessage(mustTask(taskId)));
          if (!alive()) return;
          if (!changed) {
            apply(taskId, { type: 'failed', reason: 'The agent made no changes' });
            return;
          }
        }
        const after = apply(taskId, { type: 'tests', ok: tests.ok });
        if (!after || after.stage === 'pushing') return;
        // Back in coding with feedback (tests failed): loop. Anything else ends the run.
      }
    } catch (err) {
      if (!signal.aborted) apply(taskId, { type: 'failed', reason: err instanceof Error ? err.message.slice(0, 200) : 'The run failed' });
    }
  }

  function addCost(usd: number) {
    const key = dayKey(fx.now());
    const total = (state.costUsd.key === key ? state.costUsd.total : 0) + usd;
    state = { ...state, costUsd: { key, total } };
    save();
  }

  function start(taskId: string, agentId: string) {
    const agent = state.agents.find((a) => a.id === agentId);
    if (!agent || !apply(taskId, { type: 'picked', agent: agentId })) return;
    const key = dayKey(fx.now());
    state = { ...state, day: { key, started: (state.day.key === key ? state.day.started : 0) + 1 } };
    save();
    fx.log(`${taskId}: picked up by ${agent.name} (${agent.tool})`);
    const controller = new AbortController();
    const done = pipeline(taskId, agent, controller.signal).finally(() => runs.delete(taskId));
    runs.set(taskId, { controller, done });
  }

  const runner: Runner = {
    state: () => state,
    update(fn) {
      state = fn(state);
      save();
    },
    addTask(task) {
      state = { ...state, tasks: [...state.tasks, task] };
      save();
      void ensureIssue(task.id);
      runner.tick();
    },
    tick() {
      const now = fx.now();
      for (const t of state.tasks) {
        if (runs.has(t.id) && overTime(t.startedAt, now, state.limits)) {
          runs.get(t.id)?.controller.abort();
          apply(t.id, { type: 'timeout' });
        }
      }
      const key = dayKey(now);
      const usage = { running: runs.size, startedToday: state.day.key === key ? state.day.started : 0 };
      if (startBlocked(usage, state.limits, state.stopAll)) return;
      const slots = Math.min(state.limits.concurrent - usage.running, state.limits.tasksPerDay - usage.startedToday);
      for (const pick of pickWork(state.tasks, state.agents, allowedRepos(state), slots)) start(pick.task, pick.agent);
    },
    stop(taskId, reason = 'Stopped by you') {
      runs.get(taskId)?.controller.abort();
      return apply(taskId, { type: 'stop', reason }) !== null;
    },
    setStopAll(on) {
      state = { ...state, stopAll: on };
      save();
      if (on) for (const id of [...runs.keys()]) runner.stop(id, 'Stopped by Stop all');
    },
    running: () => [...runs.keys()],
    async idle() {
      while (runs.size || issueJobs.size) await Promise.all([...[...runs.values()].map((r) => r.done), ...issueJobs.values()]);
    },
  };
  return runner;
}

export function commitMessage(task: AgentTask): string {
  const head = task.title.replace(/\s+/g, ' ').slice(0, 72);
  const lines = [head, ''];
  if (task.summary) lines.push(task.summary, '');
  if (task.issue) lines.push(`Closes #${String(task.issue)}`);
  lines.push(`ForgeVille task ${task.id}`);
  return lines.join('\n');
}
