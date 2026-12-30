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
// Fake GitHub CLI: clones from the local origin, and answers the few API calls the runner makes from it.
writeFileSync(
  join(bin, 'gh'),
  `#!/usr/bin/env node
const { execFileSync } = require('child_process');
const fs = require('fs');
const root = ${JSON.stringify(root)};
const origin = ${JSON.stringify(origin)};
const a = process.argv.slice(2);
const field = (k) => { const i = a.findIndex((x, n) => a[n - 1] === '-f' && x.startsWith(k + '=')); return i < 0 ? null : a[i].slice(k.length + 1); };
const method = a.includes('-X') ? a[a.indexOf('-X') + 1] : (a.includes('-f') ? 'POST' : 'GET');
const log = (line) => fs.appendFileSync(root + '/gh.log', line + '\\n');
const jq = a.includes('--jq') ? a[a.indexOf('--jq') + 1].slice(1) : null;
const out = (v) => { process.stdout.write(jq ? String(v[jq]) : JSON.stringify(v)); process.exit(0); };
const bare = origin + '/acme/demo.git';
const git = (...args) => execFileSync('git', ['--git-dir', bare, ...args], { encoding: 'utf8' }).trim();
if (a[0] === 'repo' && a[1] === 'clone') { execFileSync('git', ['clone', '-q', origin + '/' + a[2] + '.git', a[3]]); process.exit(0); }
if (a[0] !== 'api') process.exit(1);
const path = a[1];
log(method + ' ' + path + (field('event') ? ' ' + field('event') : '') + (field('sha') ? ' sha=' + field('sha') : ''));
if (method === 'POST' && /\\/issues$/.test(path)) { fs.writeFileSync(root + '/issue.args', a.join('\\n')); out({ number: 1 }); }
if (method === 'GET' && /\\/pulls\\?state=open/.test(path)) out(fs.existsSync(root + '/pr-head') ? [{ number: 7 }] : []);
if (method === 'GET' && path === 'repos/acme/demo') out({ default_branch: 'main' });
if (method === 'POST' && /\\/pulls$/.test(path)) { fs.writeFileSync(root + '/pr-head', field('head')); out({ number: 7 }); }
if (method === 'POST' && /\\/reviews$/.test(path)) { fs.appendFileSync(root + '/reviews', field('body') + '\\n---\\n'); out({}); }
if (/check-runs/.test(path)) out({ check_runs: [{ status: 'completed', conclusion: 'success' }] });
if (/\\/status$/.test(path)) out({ state: 'success', statuses: [{}] });
const head = () => git('rev-parse', 'refs/heads/' + fs.readFileSync(root + '/pr-head', 'utf8'));
if (method === 'GET' && /\\/pulls\\/7$/.test(path)) out({ mergeable: true, base: { ref: 'main' }, head: { sha: head() } });
if (method === 'GET' && /\\/pulls\\/7\\/files/.test(path)) out(git('diff', '--name-only', 'main', head()).split('\\n').filter(Boolean).map((filename) => ({ filename })));
if (method === 'PUT' && /\\/merge$/.test(path)) { git('update-ref', 'refs/heads/main', field('sha')); out({ merged: true }); }
if (method === 'DELETE') { git('update-ref', '-d', 'refs/' + path.split('/refs/')[1]); process.exit(0); }
process.exit(1);
`,
);
chmodSync(join(bin, 'gh'), 0o755);
// Fake Codex, used here as the reviewer: must be read-only, then approves.
script(
  'codex',
  `case "$*" in *"--sandbox read-only"*) ;; *) exit 9 ;; esac
echo '{"type":"thread.started"}'
echo '{"type":"item.completed","item":{"type":"agent_message","text":"Adds footer.txt as asked.\\nVERDICT: APPROVE"}}'
echo '{"type":"turn.completed"}'`,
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
  const done = await until(made.id, ['merged', 'needs_you']);
  check(done.stage === 'merged', `task is coded, tested, pushed, reviewed and merged (stage ${done.stage}${done.reason ? `: ${done.reason}` : ''})`);
  const bare = join(origin, 'acme', 'demo.git');
  const mainLog = sh('git', ['--git-dir', bare, 'log', '-1', '--format=%an|%B', 'main'], root);
  const log = mainLog;
  check(sh('git', ['--git-dir', bare, 'show', 'main:footer.txt'], root) === 'footer', 'the change reached main on the GitHub side');
  check(!existsSync(join(home, '.forgeville', 'work', 'acme', 'demo', made.id, 'leaked-token.txt')) && !sh('git', ['--git-dir', bare, 'ls-tree', '-r', '--name-only', 'main'], root).includes('leaked-token'), 'the agent did not get the GitHub token');
  const ghLog = readFileSync(join(root, 'gh.log'), 'utf8');
  check(ghLog.includes('POST repos/acme/demo/pulls\n') && ghLog.includes('reviews COMMENT'), 'opened a pull request and posted the reviewer agent\'s review');
  check(readFileSync(join(root, 'reviews'), 'utf8').includes('**Rex** (reviewer agent, Codex): approved'), 'the review names the reviewer agent and its verdict');
  check(new RegExp(`PUT repos/acme/demo/pulls/7/merge sha=${sh('git', ['--git-dir', bare, 'rev-parse', 'main'], root)}`).test(ghLog), 'merged by squash at the reviewed head commit');
  check(!sh('git', ['--git-dir', bare, 'branch'], root).includes(done.branch), `deleted ${done.branch} after the merge`);
  const issueArgs = readFileSync(join(root, 'issue.args'), 'utf8');
  check(issueArgs.includes('repos/acme/demo/issues') && issueArgs.includes('title=Add a footer') && issueArgs.includes('labels[]=forgeville'), 'the task was opened as a GitHub issue labelled forgeville');
  check(log.startsWith('Ada (ForgeVille agent)|Add a footer') && log.includes('Closes #1'), 'committed as the agent, closing the issue');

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
