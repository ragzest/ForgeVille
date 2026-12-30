/**
 * forgeville-agents: runs the agents you hire in ForgeVille. Start it on the
 * computer where Claude Code, Codex and the GitHub CLI are installed and
 * signed in:
 *
 *   npm run agents            (needs Node 22.6 or newer)
 *
 * Each task gets its own git worktree under ~/.forgeville/work. The agent's
 * CLI may write only there; this program alone commits, and (from RA-04)
 * pushes and merges with your `gh` login. It listens on 127.0.0.1 only, for
 * pages that send the pairing code it prints. Ctrl+C stops every agent.
 * See specs/stories/RA-real-agents.md.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { AGENTS_PORT, MAX_BODY_BYTES, checkApiRequest, handleApi } from '../../src/agents/api.ts';
import { ROOT_FILES_FOR_DETECTION, detectInstallCommand, detectTestCommand, type CliCommand } from '../../src/agents/commands.ts';
import { claudeOutcome, codexOutcome, type RunOutcome } from '../../src/agents/output.ts';
import { createRunner, type GithubEffects } from '../../src/agents/runner.ts';
import { loadState, type RunnerState } from '../../src/agents/state.ts';
import type { AgentTask } from '../../src/agents/types.ts';
import { DEFAULT_ORIGINS } from '../../src/live/store.ts';

const HOME = homedir();
const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const PORT = Number(flag('port') ?? AGENTS_PORT);
const ORIGINS = [...DEFAULT_ORIGINS, ...(flag('origin')?.split(',').map((o) => o.trim().replace(/\/$/, '')) ?? [])];
const ROOT = join(HOME, '.forgeville');
const CONFIG_FILE = join(ROOT, 'agents.json');
const STATE_FILE = join(ROOT, 'agents-state.json');
const REPOS = join(ROOT, 'repos');
const WORK = join(ROOT, 'work');
const LOGS = join(ROOT, 'logs');
const TICK_MS = 3_000;
const KEEP_OUTPUT = 512 * 1024;

// --- pairing code ----------------------------------------------------------
function pairingCode(): string {
  if (args.includes('--new-code') || !existsSync(CONFIG_FILE)) {
    const code = randomBytes(9).toString('base64url');
    mkdirSync(ROOT, { recursive: true, mode: 0o700 });
    writeFileSync(CONFIG_FILE, JSON.stringify({ code }, null, 2), { mode: 0o600 });
    return code;
  }
  return (JSON.parse(readFileSync(CONFIG_FILE, 'utf8')) as { code: string }).code;
}
const CODE = pairingCode();

// --- processes: argument lists only, never a shell --------------------------
/** The agent never sees a GitHub token: only this program talks to GitHub. */
function agentEnv(): NodeJS.ProcessEnv {
  const hidden = new Set(['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN']);
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !hidden.has(key)));
}

interface Ran {
  readonly code: number | null;
  readonly stdout: string;
}

function run(program: string, argv: readonly string[], cwd: string, opts: { signal?: AbortSignal; log?: string; env?: NodeJS.ProcessEnv } = {}): Promise<Ran> {
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) {
      reject(new Error('Stopped'));
      return;
    }
    // Own process group, so a stop ends the CLI and everything it started.
    const child = spawn(program, argv, { cwd, env: opts.env ?? process.env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    const log = opts.log ? createWriteStream(opts.log, { flags: 'a', mode: 0o600 }) : null;
    let stdout = '';
    child.stdout.on('data', (chunk: Buffer) => {
      log?.write(chunk);
      stdout = (stdout + chunk.toString('utf8')).slice(-KEEP_OUTPUT);
    });
    child.stderr.on('data', (chunk: Buffer) => log?.write(chunk));
    const kill = () => {
      if (child.pid === undefined) return;
      try {
        process.kill(-child.pid, 'SIGTERM');
        setTimeout(() => {
          try {
            if (child.pid !== undefined) process.kill(-child.pid, 'SIGKILL');
          } catch {
            // already gone
          }
        }, 5_000).unref();
      } catch {
        // already gone
      }
    };
    opts.signal?.addEventListener('abort', kill, { once: true });
    child.on('error', (err) => {
      log?.end();
      reject(new Error(`${program} could not start: ${err.message}`));
    });
    child.on('close', (code) => {
      opts.signal?.removeEventListener('abort', kill);
      log?.end();
      if (opts.signal?.aborted) reject(new Error('Stopped'));
      else resolve({ code, stdout });
    });
  });
}

/** git talks to GitHub with your `gh` login, whatever credential helper is set up. */
const GH_CREDENTIALS = ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential'];

async function git(cwd: string, argv: readonly string[], signal?: AbortSignal): Promise<string> {
  const r = await run('git', argv, cwd, { signal });
  if (r.code !== 0) throw new Error(`git ${argv.find((a) => !a.startsWith('-') && !a.includes('=')) ?? ''} failed`);
  return r.stdout.trim();
}

// --- workspaces ------------------------------------------------------------
const repoDir = (repo: string) => join(REPOS, ...repo.split('/'));
const workDir = (task: AgentTask) => join(WORK, ...task.repo.split('/'), task.id);
const logDir = (task: AgentTask) => join(LOGS, task.id);

async function defaultBranch(dir: string, signal: AbortSignal): Promise<string> {
  await git(dir, ['remote', 'set-head', 'origin', '--auto'], signal);
  return (await git(dir, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], signal)).replace(/^origin\//, '');
}

function rootFiles(dir: string): Record<string, string | undefined> {
  const files: Record<string, string | undefined> = {};
  for (const name of ROOT_FILES_FOR_DETECTION) {
    const path = join(dir, name);
    if (existsSync(path)) files[name] = readFileSync(path, 'utf8').slice(0, 200_000);
  }
  return files;
}

async function prepareWorkspace(task: AgentTask, signal: AbortSignal): Promise<string> {
  const main = repoDir(task.repo);
  if (!existsSync(join(main, '.git'))) {
    mkdirSync(dirname(main), { recursive: true });
    const r = await run('gh', ['repo', 'clone', task.repo, main], ROOT, { signal });
    if (r.code !== 0) throw new Error(`Could not clone ${task.repo} with gh`);
  }
  await git(main, [...GH_CREDENTIALS, 'fetch', 'origin', '--prune'], signal);
  const base = await defaultBranch(main, signal);
  const dir = workDir(task);
  if (existsSync(dir)) {
    await run('git', ['worktree', 'remove', '--force', dir], main, { signal });
    rmSync(dir, { recursive: true, force: true });
    await git(main, ['worktree', 'prune'], signal);
  }
  mkdirSync(dirname(dir), { recursive: true });
  await git(main, ['worktree', 'add', '-B', task.branch, dir, `origin/${base}`], signal);
  mkdirSync(logDir(task), { recursive: true, mode: 0o700 });
  const install = detectInstallCommand(rootFiles(dir));
  if (install) {
    const [program, ...rest] = install;
    const r = await run(program ?? 'npm', rest, dir, { signal, log: join(logDir(task), 'install.log') });
    if (r.code !== 0) throw new Error(`Installing dependencies failed (${install.join(' ')})`);
  }
  return dir;
}

async function runCli(command: CliCommand, dir: string, signal: AbortSignal, logName: string): Promise<RunOutcome> {
  const task = runner.state().tasks.find((t) => dir === workDir(t));
  const log = task ? join(logDir(task), `${logName}.jsonl`) : undefined;
  const r = await run(command.program, command.args, dir, { signal, log, env: agentEnv() });
  return command.program === 'claude' ? claudeOutcome(r.stdout, r.code, HOME) : codexOutcome(r.stdout, r.code, HOME);
}

async function runTests(task: AgentTask, dir: string, signal: AbortSignal): Promise<{ ok: boolean | null }> {
  const project = runner.state().projects.find((p) => p.repo === task.repo.toLowerCase());
  const command = project?.testCommand ?? detectTestCommand(rootFiles(dir));
  if (!command) return { ok: null };
  const [program, ...rest] = command;
  const r = await run(program ?? 'npm', rest, dir, { signal, log: join(logDir(task), 'tests.log'), env: { ...agentEnv(), CI: 'true' } });
  return { ok: r.code === 0 };
}

async function commit(task: AgentTask, dir: string, message: string): Promise<{ changed: boolean }> {
  // Dependencies a repo forgot to ignore never go into an agent's commit.
  await git(dir, ['add', '-A', '--', '.', ':(exclude)node_modules']);
  const diff = await run('git', ['diff', '--cached', '--quiet'], dir);
  if (diff.code === 0) return { changed: false };
  const agent = runner.state().agents.find((a) => a.id === task.assignee);
  const author = `${agent?.name ?? 'Agent'} (ForgeVille agent) <agents@forgeville.invalid>`;
  // Your git identity commits; without one, a ForgeVille identity does.
  const identity = (await run('git', ['config', 'user.email'], dir)).code === 0 ? [] : ['-c', 'user.name=ForgeVille', '-c', 'user.email=agents@forgeville.invalid'];
  await git(dir, [...identity, 'commit', '--no-verify', '--author', author, '-m', message]);
  return { changed: true };
}

/** The task as a GitHub issue, opened with your `gh` login, labelled `forgeville`. */
async function openIssue(task: AgentTask): Promise<number> {
  const body = `${task.body.trim()}\n\n_Opened in ForgeVille for a hired agent to pick up (task ${task.id})._`.trim();
  const r = await run('gh', ['api', `repos/${task.repo}/issues`, '-X', 'POST', '-f', `title=${task.title}`, '-f', `body=${body}`, '-f', 'labels[]=forgeville', '--jq', '.number'], ROOT);
  const number = Number(r.stdout.trim());
  if (r.code !== 0 || !Number.isInteger(number) || number <= 0) throw new Error('gh could not open the issue');
  return number;
}

// --- GitHub: push, pull request, review, checks, merge (RA-04) ---------------
async function gh<T>(argv: readonly string[], signal?: AbortSignal): Promise<T> {
  const r = await run('gh', argv, ROOT, { signal });
  if (r.code !== 0) throw new Error(`gh ${argv.slice(0, 2).join(' ')} failed`);
  return JSON.parse(r.stdout || 'null') as T;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('Stopped'));
    }, { once: true });
  });

const CHECKS_POLL_MS = 20_000;
const CHECKS_MAX_MS = 45 * 60_000;
/** How long a repo with no checks at all is given to start one. */
const CHECKS_GRACE_MS = 60_000;

const github: GithubEffects = {
  async push(task, dir, signal) {
    if (!task.branch.startsWith('agent/')) throw new Error('Refusing to push a branch that is not an agent branch');
    // Only the task's own agent branch. A lease, so a branch someone else pushed to is never overwritten.
    await git(dir, [...GH_CREDENTIALS, 'push', '--force-with-lease', 'origin', `HEAD:refs/heads/${task.branch}`], signal);
    return git(dir, ['rev-parse', 'HEAD'], signal);
  },
  async openPullRequest(task, signal) {
    const [owner] = task.repo.split('/');
    const open = await gh<{ number: number }[]>(['api', `repos/${task.repo}/pulls?state=open&head=${owner ?? ''}:${task.branch}`], signal);
    if (open[0]) return open[0].number;
    const repo = await gh<{ default_branch: string }>(['api', `repos/${task.repo}`], signal);
    const agent = runner.state().agents.find((a) => a.id === task.assignee);
    const body = [
      task.summary ?? '',
      '',
      task.issue ? `Closes #${String(task.issue)}` : '',
      '',
      `_Made by ${agent?.name ?? 'an agent'} (${agent?.tool === 'codex' ? 'Codex' : 'Claude Code'}) in ForgeVille. A second agent reviews it, and it merges only when the tests, the review and GitHub's checks pass._`,
    ].join('\n').trim();
    const pr = await gh<{ number: number }>(['api', `repos/${task.repo}/pulls`, '-X', 'POST', '-f', `title=${task.title}`, '-f', `head=${task.branch}`, '-f', `base=${repo.default_branch}`, '-f', `body=${body}`], signal);
    return pr.number;
  },
  async postReview(task, reviewer, approve, notes) {
    // Your own login opened the pull request, so GitHub only takes a comment review from it.
    const body = `**${reviewer.name}** (reviewer agent, ${reviewer.tool === 'codex' ? 'Codex' : 'Claude Code'}): ${approve ? 'approved' : 'changes requested'}\n\n${notes}`;
    await gh(['api', `repos/${task.repo}/pulls/${String(task.pr ?? 0)}/reviews`, '-X', 'POST', '-f', 'event=COMMENT', '-f', `body=${body}`]);
  },
  async waitForChecks(task, sha, signal) {
    const started = Date.now();
    for (;;) {
      const runs = await gh<{ check_runs: { status: string; conclusion: string | null }[] }>(['api', `repos/${task.repo}/commits/${sha}/check-runs?per_page=100`], signal);
      const status = await gh<{ state: string; statuses: unknown[] }>(['api', `repos/${task.repo}/commits/${sha}/status`], signal);
      const checks = runs.check_runs;
      const none = checks.length === 0 && status.statuses.length === 0;
      if (none && Date.now() - started > CHECKS_GRACE_MS) return 'none';
      if (!none) {
        const pending = checks.some((c) => c.status !== 'completed') || status.state === 'pending';
        const failed = checks.some((c) => c.conclusion !== null && !['success', 'skipped', 'neutral'].includes(c.conclusion)) || status.state === 'failure' || status.state === 'error';
        if (failed && !pending) return 'failure';
        if (!pending) return 'success';
      }
      if (Date.now() - started > CHECKS_MAX_MS) throw new Error('GitHub checks did not finish in 45 minutes');
      await sleep(CHECKS_POLL_MS, signal);
    }
  },
  async pullFacts(task) {
    const n = String(task.pr ?? 0);
    let pull = await gh<{ mergeable: boolean | null; base: { ref: string }; head: { sha: string } }>(['api', `repos/${task.repo}/pulls/${n}`]);
    // GitHub works out mergeability in the background; ask again briefly.
    for (let i = 0; i < 5 && pull.mergeable === null; i++) {
      await new Promise((r) => setTimeout(r, 3_000));
      pull = await gh(['api', `repos/${task.repo}/pulls/${n}`]);
    }
    const repo = await gh<{ default_branch: string }>(['api', `repos/${task.repo}`]);
    const changedPaths: string[] = [];
    for (let page = 1; page <= 30; page++) {
      const files = await gh<{ filename: string; previous_filename?: string }[]>(['api', `repos/${task.repo}/pulls/${n}/files?per_page=100&page=${String(page)}`]);
      for (const f of files) changedPaths.push(f.filename, ...(f.previous_filename ? [f.previous_filename] : []));
      if (files.length < 100) break;
    }
    return { mergeable: pull.mergeable === true, base: pull.base.ref, defaultBranch: repo.default_branch, changedPaths, headSha: pull.head.sha };
  },
  async merge(task, sha) {
    await gh(['api', `repos/${task.repo}/pulls/${String(task.pr ?? 0)}/merge`, '-X', 'PUT', '-f', 'merge_method=squash', '-f', `sha=${sha}`]);
  },
  async cleanup(task) {
    if (task.branch.startsWith('agent/')) await gh(['api', `repos/${task.repo}/git/refs/heads/${task.branch}`, '-X', 'DELETE']).catch(() => undefined);
    await run('git', ['worktree', 'remove', '--force', workDir(task)], repoDir(task.repo));
  },
};

function save(state: RunnerState): void {
  mkdirSync(ROOT, { recursive: true, mode: 0o700 });
  const tmp = `${STATE_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  renameSync(tmp, STATE_FILE);
}

const runner = createRunner(loadState(existsSync(STATE_FILE) ? readFileSync(STATE_FILE, 'utf8') : null), {
  now: () => Date.now(),
  prepareWorkspace,
  runCli,
  runTests,
  commit,
  openIssue,
  github,
  save,
  log: (message) => { console.log(`[${new Date().toLocaleTimeString()}] ${message}`); },
});

// --- the local API ---------------------------------------------------------
const server = createServer((req, res) => {
  const origin = req.headers.origin;
  const verdict = checkApiRequest(
    { method: req.method ?? 'GET', host: req.headers.host, origin, authorization: req.headers.authorization, contentType: req.headers['content-type'] },
    PORT,
    ORIGINS,
    CODE,
  );
  if (origin && verdict !== 'bad-origin' && verdict !== 'bad-host') {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  res.setHeader('Cache-Control', 'no-store');
  const reply = (status: number, body: unknown) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  if (verdict === 'preflight') {
    res.writeHead(204).end();
    return;
  }
  if (verdict !== 'ok') {
    reply(verdict === 'bad-code' ? 401 : verdict === 'bad-method' ? 405 : verdict === 'bad-type' ? 415 : 403, { error: verdict });
    return;
  }
  const path = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
  if (req.method === 'GET') {
    const r = handleApi(context, 'GET', path, undefined);
    reply(r.status, r.body);
    return;
  }
  let size = 0;
  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      reply(413, { error: 'too-large' });
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    if (res.headersSent) return;
    let body: unknown;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      reply(400, { error: 'Send JSON' });
      return;
    }
    const r = handleApi(context, 'POST', path, body);
    reply(r.status, r.body);
  });
});

const context = { runner, now: () => Date.now(), newId: (prefix: string) => `${prefix}-${randomBytes(4).toString('hex')}` };

let stopping = false;
process.on('SIGINT', () => {
  if (stopping) process.exit(1);
  stopping = true;
  console.log('\nStopping every agent…');
  for (const id of runner.running()) runner.stop(id, 'The agent runner was closed');
  void runner.idle().then(() => process.exit(0));
  setTimeout(() => process.exit(0), 8_000).unref();
});

setInterval(() => {
  runner.tick();
}, TICK_MS);
server.listen(PORT, '127.0.0.1', () => {
  const s = runner.state();
  console.log(`ForgeVille agents are running on http://127.0.0.1:${String(PORT)} (this computer only).`);
  console.log(`${String(s.agents.length)} agent(s) hired, ${String(s.tasks.filter((t) => t.stage === 'queued').length)} task(s) waiting. Work folders: ${WORK}`);
  console.log('');
  console.log(`  Pairing code: ${CODE}`);
  console.log('');
  console.log('Paste it in ForgeVille under Agents. Ctrl+C stops every agent.');
  runner.tick();
});
