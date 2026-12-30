/**
 * End-to-end check of the agent runner with stand-in programs: a local git
 * "GitHub" repo, and fake `gh`, `claude` and `codex` that act like the real
 * ones just enough. No account, no network. Run with `npm run agents:selftest`.
 */
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const PORT = 4399;
const root = mkdtempSync(join(tmpdir(), 'fv-agents-'));
const home = join(root, 'home');
const bin = join(root, 'bin');
const origin = join(root, 'origin');
mkdirSync(home, { recursive: true });
mkdirSync(bin);

const sh = (cmd: string, args: string[], cwd: string) => {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

// A "GitHub" repo with a test that fails when broken.txt exists.
const seed = join(root, 'seed');
mkdirSync(seed);
writeFileSync(join(seed, 'package.json'), JSON.stringify({ name: 'demo', private: true, scripts: { test: 'node test.js' } }));
writeFileSync(join(seed, 'test.js'), "const fs=require('fs');if(fs.existsSync('broken.txt')){console.error('broken');process.exit(1)}console.log('ok')\n");
writeFileSync(join(seed, '.gitignore'), 'node_modules\n');
sh('git', ['init', '-q', '-b', 'main'], seed);
sh('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '.'], seed);
sh('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init'], seed);
mkdirSync(join(origin, 'acme'), { recursive: true });
sh('git', ['clone', '-q', '--bare', seed, join(origin, 'acme', 'demo.git')], root);

const script = (name: string, body: string) => {
  writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(join(bin, name), 0o755);
};
script(
  'gh',
  `if [ "$1 $2" = "repo clone" ]; then exec git clone -q "${origin}/$3.git" "$4"; fi
if [ "$1" = "api" ] && [ "$3 $4" = "-X POST" ]; then
  n=$(( $(cat "${root}/issues" 2>/dev/null || echo 0) + 1 )); echo $n > "${root}/issues"; printf '%s\n' "$@" > "${root}/issue-$n.args"; echo $n; exit 0
fi
echo "gh $*" >&2; exit 1`,
);
// Fake Claude Code: proves its env and flags, then edits like an agent would.
script(
  'claude',
  `env | grep -q '^GH_TOKEN=' && touch leaked-token.txt
case "$*" in *--allowedTools*) ;; *) exit 9 ;; esac
case "$2" in *slow*) sleep 60 ;; esac
case "$2" in *break*) touch broken.txt ;; *) echo "footer" > footer.txt ;; esac
echo '{"type":"system","subtype":"init"}'
echo '{"type":"result","subtype":"success","is_error":false,"result":"Added footer.txt","total_cost_usd":0.05,"num_turns":3}'`,
);

const env = { ...process.env, HOME: home, PATH: `${bin}:${process.env.PATH ?? ''}`, GH_TOKEN: 'ghp_selftestselftestselftest1234' };
const helper = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', resolve('scripts/agents/agents.ts'), '--port', String(PORT)], { env, stdio: ['ignore', 'pipe', 'inherit'] });
let out = '';
helper.stdout.on('data', (c: Buffer) => (out += c.toString()));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const failures: string[] = [];
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? '✓' : '✗'} ${what}`);
  if (!ok) failures.push(what);
};

async function main() {
  for (let i = 0; i < 100 && !out.includes('Pairing code'); i++) await sleep(100);
  const code = (JSON.parse(readFileSync(join(home, '.forgeville', 'agents.json'), 'utf8')) as { code: string }).code;
  const api = async (path: string, body?: unknown, auth = code) => {
    const r = await fetch(`http://127.0.0.1:${String(PORT)}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, json: (await r.json()) as Record<string, unknown> };
  };
  interface Task {
    id: string;
    stage: string;
    reason: string | null;
    branch: string;
  }
  const task = async (id: string): Promise<Task> => {
    const found = ((await api('/v1/agents')).json.tasks as Task[]).find((t) => t.id === id);
    if (!found) throw new Error(`no task ${id}`);
    return found;
  };
  const until = async (id: string, stages: string[], ms = 30_000) => {
    for (let t = 0; t < ms; t += 250) {
      const s = await task(id);
      if (stages.includes(s.stage)) return s;
      await sleep(250);
    }
    return task(id);
  };

  check((await api('/v1/agents', undefined, 'wrong')).status === 401, 'refuses a wrong pairing code');
  await api('/v1/projects', { repo: 'acme/demo', allowed: true });
  await api('/v1/hire', { name: 'Ada', role: 'developer', tool: 'claude', repo: 'acme/demo' });
  await api('/v1/hire', { name: 'Rex', role: 'reviewer', tool: 'codex', repo: 'acme/demo' });
  // A developer stays with a task until it merges, so each task here gets its own.
  await api('/v1/hire', { name: 'Bo', role: 'developer', tool: 'claude', repo: 'acme/demo' });
  await api('/v1/hire', { name: 'Cy', role: 'developer', tool: 'claude', repo: 'acme/demo' });

  const made = (await api('/v1/tasks', { repo: 'acme/demo', title: 'Add a footer', body: 'A short copyright line' })).json as unknown as Task;
  const done = await until(made.id, ['pushing', 'needs_you']);
  check(done.stage === 'pushing', `task codes, passes tests and is committed (stage ${done.stage}${done.reason ? `: ${done.reason}` : ''})`);
  const wt = join(home, '.forgeville', 'work', 'acme', 'demo', made.id);
  check(existsSync(join(wt, 'footer.txt')), 'the change is in the task worktree');
  check(!existsSync(join(wt, 'leaked-token.txt')), 'the agent did not get the GitHub token');
  check(sh('git', ['rev-parse', '--abbrev-ref', 'HEAD'], wt) === done.branch, `worktree is on ${done.branch}`);
  const log = sh('git', ['log', '-1', '--format=%an|%B'], wt);
  const issueArgs = readFileSync(join(root, 'issue-1.args'), 'utf8');
  check(issueArgs.includes('repos/acme/demo/issues') && issueArgs.includes('title=Add a footer') && issueArgs.includes('labels[]=forgeville'), 'the task was opened as a GitHub issue labelled forgeville');
  check(log.startsWith('Ada (ForgeVille agent)|Add a footer') && log.includes('Closes #1'), 'committed as the agent, closing the issue');
  check(sh('git', ['ls-remote', '--heads', join(origin, 'acme', 'demo.git')], root).split('\n').length === 1, 'nothing was pushed');

  const broken = (await api('/v1/tasks', { repo: 'acme/demo', title: 'break the build' })).json as unknown as Task;
  const back = await until(broken.id, ['needs_you', 'pushing']);
  check(back.stage === 'needs_you' && back.reason === 'Tests still fail after 2 tries', `failing tests hand the task back (${back.reason ?? back.stage})`);

  const slow = (await api('/v1/tasks', { repo: 'acme/demo', title: 'slow task' })).json as unknown as Task;
  await until(slow.id, ['coding']);
  await sleep(500);
  const before = spawnSync('pgrep', ['-f', 'sleep 60']).stdout.toString().trim();
  await api('/v1/stop', { task: slow.id });
  await sleep(1500);
  const after = spawnSync('pgrep', ['-f', 'sleep 60']).stdout.toString().trim();
  check(before !== '' && after === '', 'Stop kills the agent and what it started');
  check((await task(slow.id)).stage === 'stopped', 'stopped task is marked stopped');
}

main()
  .catch((err: unknown) => failures.push(String(err)))
  .finally(() => {
    helper.kill('SIGINT');
    console.log(failures.length ? `\n${String(failures.length)} check(s) failed. Files kept in ${root}` : '\nAll agent runner checks passed.');
    process.exitCode = failures.length ? 1 : 0;
  });
