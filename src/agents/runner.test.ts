import { describe, expect, it } from 'vitest';
import type { CliCommand } from './commands.ts';
import { handleApi } from './api.ts';
import type { RunOutcome } from './output.ts';
import { createRunner, type GithubEffects, type RunnerEffects } from './runner.ts';
import { emptyState, type RunnerState } from './state.ts';
import type { AgentTask } from './types.ts';

interface Script {
  github?: Partial<GithubEffects>;
  review?: (run: number) => RunOutcome;
  issue?: () => Promise<number>;
  cli?: (cmd: CliCommand, run: number) => RunOutcome | Promise<RunOutcome>;
  tests?: (run: number) => boolean | null;
  changed?: boolean;
}

function setup(script: Script = {}, init?: Partial<RunnerState>) {
  let now = Date.parse('2026-12-30T08:00:00Z');
  let ids = 0;
  const calls: { cli: CliCommand[]; commits: string[]; saves: number; logs: string[] } = { cli: [], commits: [], saves: 0, logs: [] };
  let cliRun = 0;
  let reviewRun = 0;
  const gh: string[] = [];
  let sha = 0;
  const github: GithubEffects | undefined = script.github
    ? {
        push: (t) => {
          gh.push(`push ${t.branch}`);
          return Promise.resolve(`sha${String(++sha)}`);
        },
        openPullRequest: () => {
          gh.push('open pr');
          return Promise.resolve(51);
        },
        postReview: (_t, r, approve) => {
          gh.push(`review ${r.name} ${approve ? 'approve' : 'changes'}`);
          return Promise.resolve();
        },
        waitForChecks: () => Promise.resolve('success'),
        pullFacts: () => Promise.resolve({ mergeable: true, changedPaths: ['src/a.ts'], base: 'main', defaultBranch: 'main', headSha: `sha${String(sha)}` }),
        merge: (_t, s) => {
          gh.push(`merge ${s}`);
          return Promise.resolve();
        },
        cleanup: () => Promise.resolve(),
        ...script.github,
      }
    : undefined;
  let testRun = 0;
  const fx: RunnerEffects = {
    now: () => now,
    prepareWorkspace: (task) => Promise.resolve(`/work/${task.id}`),
    runCli: async (cmd, _dir, signal, logName) => {
      calls.cli.push(cmd);
      const out = logName.startsWith('review')
        ? (script.review?.(reviewRun++) ?? { ok: true, reply: 'Looks right.\nVERDICT: APPROVE', costUsd: null, turns: 2 })
        : await (script.cli?.(cmd, cliRun++) ?? { ok: true, reply: 'Added the footer.', costUsd: 0.12, turns: 4 });
      if (signal.aborted) throw new Error('aborted');
      return out;
    },
    runTests: () => Promise.resolve({ ok: script.tests ? script.tests(testRun++) : true }),
    commit: (_task, _dir, message) => {
      calls.commits.push(message);
      return Promise.resolve({ changed: script.changed ?? true });
    },
    ...(script.issue ? { openIssue: script.issue } : {}),
    ...(github ? { github } : {}),
    save: () => {
      calls.saves++;
    },
    log: (m) => calls.logs.push(m),
  };
  const runner = createRunner({ ...emptyState(), ...init }, fx);
  const ctx = { runner, now: () => now, newId: (p: string) => `${p}-${String(++ids)}` };
  const api = (path: string, body?: unknown) => handleApi(ctx, body === undefined ? 'GET' : 'POST', path, body);
  api('/v1/projects', { repo: 'Ragzest/Demo', allowed: true });
  return { runner, api, calls, gh, advance: (ms: number) => (now += ms), task: (id = 'task-3'): AgentTask => {
      const t = runner.state().tasks.find((x) => x.id === id);
      if (!t) throw new Error(`no ${id}`);
      return t;
    } };
}

function hireTeam(api: ReturnType<typeof setup>['api']) {
  api('/v1/hire', { name: 'Ada', role: 'developer', tool: 'claude', repo: 'ragzest/demo' });
  api('/v1/hire', { name: 'Rex', role: 'reviewer', tool: 'codex', repo: 'ragzest/demo' });
}

describe('agent runner (RA-02)', () => {
  it('codes, tests and commits a task, then waits to push', async () => {
    const { runner, api, calls, task } = setup();
    hireTeam(api);
    const res = api('/v1/tasks', { repo: 'ragzest/demo', title: 'Add a footer', body: 'Copyright line', issue: 12 });
    expect(res.status).toBe(201);
    await runner.idle();
    expect(task()).toMatchObject({ stage: 'pushing', assignee: 'agent-1', summary: 'Added the footer.' });
    expect(calls.cli[0]?.program).toBe('claude');
    expect(calls.cli[0]?.args).toContain('--allowedTools');
    expect(calls.commits[0]).toBe('Add a footer\n\nAdded the footer.\n\nCloses #12\nForgeVille task task-3');
    const snap = api('/v1/agents').body as { usage: { startedToday: number; costUsdToday: number } };
    expect(snap.usage).toMatchObject({ startedToday: 1, costUsdToday: 0.12 });
  });

  it('sends failing tests back to the agent with feedback, then hands back', async () => {
    const { runner, api, calls, task } = setup({ tests: () => false });
    hireTeam(api);
    api('/v1/tasks', { repo: 'ragzest/demo', title: 'Fix it' });
    await runner.idle();
    expect(calls.cli).toHaveLength(2);
    expect(calls.cli[1]?.args[1]).toContain('The tests failed after your change');
    expect(task()).toMatchObject({ stage: 'needs_you', reason: 'Tests still fail after 2 tries' });
  });

  it('hands back when the CLI fails, finds no tests, or changes nothing', async () => {
    for (const [script, reason] of [
      [{ cli: () => ({ ok: false, reply: null, costUsd: null, turns: null }) }, 'Claude Code stopped without finishing'],
      [{ tests: () => null }, 'No test command found. Set one for this project.'],
      [{ changed: false }, 'The agent made no changes'],
    ] as const) {
      const { runner, api, task } = setup(script);
      hireTeam(api);
      api('/v1/tasks', { repo: 'ragzest/demo', title: 'x' });
      await runner.idle();
      expect(task()).toMatchObject({ stage: 'needs_you', reason });
    }
  });

  it('only works on allowed projects with a reviewer on the floor', async () => {
    const { runner, api, task } = setup();
    expect(api('/v1/tasks', { repo: 'other/repo', title: 'x' }).status).toBe(403);
    api('/v1/hire', { name: 'Ada', role: 'developer', tool: 'claude', repo: 'ragzest/demo' });
    api('/v1/tasks', { repo: 'ragzest/demo', title: 'x' });
    await runner.idle();
    expect(task('task-2').stage).toBe('queued');
    api('/v1/hire', { name: 'Rex', role: 'reviewer', tool: 'codex', repo: 'ragzest/demo' });
    runner.tick();
    await runner.idle();
    expect(task('task-2').stage).toBe('pushing');
  });

  it('keeps to the concurrency and daily limits', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const { runner, api } = setup({ cli: async () => (await gate, { ok: true, reply: 'ok', costUsd: null, turns: 1 }) });
    hireTeam(api);
    for (const n of [1, 2, 3]) api('/v1/hire', { name: `Dev${String(n)}`, role: 'developer', tool: 'codex', repo: 'ragzest/demo' });
    api('/v1/limits', { tasksPerDay: 3 });
    for (const n of [1, 2, 3, 4]) api('/v1/tasks', { repo: 'ragzest/demo', title: `t${String(n)}` });
    expect(runner.running()).toHaveLength(2);
    release();
    await runner.idle();
    runner.tick();
    await runner.idle();
    expect(runner.state().tasks.filter((t) => t.stage === 'pushing')).toHaveLength(3);
    expect(runner.state().tasks.filter((t) => t.stage === 'queued')).toHaveLength(1);
  });

  it('stops one task, stops all, and times out long runs', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const { runner, api, task, advance } = setup({ cli: async () => (await gate, { ok: true, reply: 'ok', costUsd: null, turns: 1 }) });
    hireTeam(api);
    api('/v1/hire', { name: 'Bo', role: 'developer', tool: 'codex', repo: 'ragzest/demo' });
    api('/v1/tasks', { repo: 'ragzest/demo', title: 'one' });
    api('/v1/tasks', { repo: 'ragzest/demo', title: 'two' });
    expect(api('/v1/stop', { task: 'task-4' }).status).toBe(200);
    expect(task('task-4')).toMatchObject({ stage: 'stopped', reason: 'Stopped by you' });
    advance(31 * 60_000);
    runner.tick();
    expect(task('task-5')).toMatchObject({ stage: 'needs_you', reason: 'Took longer than 30 minutes' });
    release();
    await runner.idle();
    expect(task('task-5').stage).toBe('needs_you');

    api('/v1/requeue', { task: 'task-4' });
    expect(runner.running()).toEqual(['task-4']);
    api('/v1/stop-all', { on: true });
    expect(task('task-4').reason).toBe('Stopped by Stop all');
    api('/v1/requeue', { task: 'task-4' });
    await runner.idle();
    runner.tick();
    expect(runner.running()).toEqual([]);
    expect(task('task-4').stage).toBe('queued');
  });

  it('hands back tasks that were running when it restarted', () => {
    const { runner } = setup({}, {
      tasks: [{ id: 't', repo: 'ragzest/demo', title: 't', body: '', stage: 'coding', issue: null, branch: 'agent/t', pr: null, assignee: 'a', reviewer: null, attempts: { tests: 0, review: 0, checks: 0 }, createdAt: '', startedAt: '', updatedAt: '', reason: null, feedback: null, summary: null }],
    });
    expect(runner.state().tasks[0]?.stage).toBe('needs_you');
  });

  it('opens the GitHub issue first, and hands back when it cannot (RA-03)', async () => {
    const ok = setup({ issue: () => Promise.resolve(41) });
    hireTeam(ok.api);
    ok.api('/v1/tasks', { repo: 'ragzest/demo', title: 'Add a footer' });
    await ok.runner.idle();
    expect(ok.task()).toMatchObject({ issue: 41, stage: 'pushing' });
    expect(ok.calls.commits[0]).toContain('Closes #41');

    const queued = setup({ issue: () => Promise.resolve(7) });
    queued.api('/v1/tasks', { repo: 'ragzest/demo', title: 'No team yet' });
    await queued.runner.idle();
    expect(queued.task('task-1')).toMatchObject({ issue: 7, stage: 'queued' });

    const down = setup({ issue: () => Promise.reject(new Error('gh: not logged in')) });
    hireTeam(down.api);
    down.api('/v1/tasks', { repo: 'ragzest/demo', title: 'x' });
    await down.runner.idle();
    expect(down.task()).toMatchObject({ stage: 'needs_you', reason: 'Could not open the GitHub issue. Is gh signed in?' });
    expect(down.calls.cli).toHaveLength(0);
  });

  it('pushes, opens the PR, gets a second agent to review, waits for checks and merges (RA-04)', async () => {
    const { runner, api, calls, gh, task } = setup({ github: {} });
    hireTeam(api);
    api('/v1/tasks', { repo: 'ragzest/demo', title: 'Add a footer' });
    await runner.idle();
    expect(task()).toMatchObject({ stage: 'merged', pr: 51, reviewer: 'agent-2' });
    expect(gh).toEqual(['push agent/task-3', 'open pr', 'review Rex approve', 'merge sha1']);
    const review = calls.cli[1];
    expect(review?.program).toBe('codex');
    expect(review?.args).toContain('read-only');
  });

  it('sends review feedback back to the developer, re-pushes and merges the reviewed commit', async () => {
    const { runner, api, calls, gh, task } = setup({ github: {}, review: (n) => (n === 0 ? { ok: true, reply: '- add a test\nVERDICT: CHANGES', costUsd: null, turns: 1 } : { ok: true, reply: 'VERDICT: APPROVE', costUsd: null, turns: 1 }) });
    hireTeam(api);
    api('/v1/tasks', { repo: 'ragzest/demo', title: 'Add a footer' });
    await runner.idle();
    expect(gh).toEqual(['push agent/task-3', 'open pr', 'review Rex changes', 'push agent/task-3', 'review Rex approve', 'merge sha2']);
    expect(calls.cli[2]?.args[1]).toContain('Feedback on your previous attempt, address all of it:\n- add a test');
    expect(task().stage).toBe('merged');
  });

  it('never merges past the gate: failed checks, conflicts, protected files, a foreign push', async () => {
    const failing = setup({ github: { waitForChecks: () => Promise.resolve('failure') } });
    hireTeam(failing.api);
    failing.api('/v1/tasks', { repo: 'ragzest/demo', title: 'x' });
    await failing.runner.idle();
    expect(failing.task()).toMatchObject({ stage: 'needs_you', reason: 'GitHub checks still fail after 2 runs' });
    expect(failing.gh.some((g) => g.startsWith('merge'))).toBe(false);

    for (const [facts, reason] of [
      [{ mergeable: false }, 'Not merged: Pull request has conflicts'],
      [{ changedPaths: ['.github/workflows/ci.yml'] }, 'Not merged: Changes protected files: .github/workflows/ci.yml'],
      [{ headSha: 'someone-else' }, 'Not merged: Reviewer has not approved the latest commit; Someone else pushed to the branch'],
    ] as const) {
      const run = setup({ github: { pullFacts: () => Promise.resolve({ mergeable: true, changedPaths: ['src/a.ts'], base: 'main', defaultBranch: 'main', headSha: 'sha1', ...facts }) } });
      hireTeam(run.api);
      run.api('/v1/tasks', { repo: 'ragzest/demo', title: 'x' });
      await run.runner.idle();
      expect(run.task()).toMatchObject({ stage: 'needs_you', reason });
      expect(run.gh.some((g) => g.startsWith('merge'))).toBe(false);
    }
  });

  it('validates what it is sent', () => {
    const { api } = setup();
    expect(api('/v1/hire', { name: 'X', role: 'boss', tool: 'claude', repo: 'a/b' }).status).toBe(400);
    expect(api('/v1/hire', { name: 'X', role: 'developer', tool: 'claude', repo: 'a/b', model: 'x; rm -rf' }).status).toBe(400);
    expect(api('/v1/projects', { repo: '../etc' }).status).toBe(400);
    expect(api('/v1/nope', {}).status).toBe(404);
    expect(api('/v1/limits', { concurrent: 99 }).body).toMatchObject({ concurrent: 6 });
  });
});

describe('CEO hiring in the runner (RA-07)', () => {
  it('fills the missing reviewer after work waits ten minutes, and the task then runs', async () => {
    const { runner, api, calls, task, advance } = setup();
    api('/v1/hire', { name: 'Ada', role: 'developer', tool: 'claude', repo: 'ragzest/demo' });
    api('/v1/limits', { ceoHeadcount: 1 });
    api('/v1/tasks', { repo: 'ragzest/demo', title: 'Add a footer' });
    runner.tick();
    expect(runner.state().agents).toHaveLength(1);
    advance(10 * 60_000);
    runner.tick();
    await runner.idle();
    expect(runner.state().agents.at(-1)).toMatchObject({ role: 'reviewer', tool: 'codex', hiredBy: 'ceo', repo: 'ragzest/demo' });
    expect(calls.logs.some((l) => l.startsWith('CEO hired'))).toBe(true);
    expect(task('task-2').stage).toBe('pushing');
  });
});
