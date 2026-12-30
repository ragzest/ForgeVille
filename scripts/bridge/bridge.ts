/**
 * forgeville-bridge: shows your real Claude Code and Codex sessions on
 * ForgeVille's desk monitors. Run it on the computer where you use them:
 *
 *   npm run bridge            (needs Node 22.6 or newer)
 *
 * It only reads the session files the two CLIs already write, keeps code,
 * diffs and command output to itself, and serves short cleaned steps on
 * 127.0.0.1 to pages that send the pairing code it prints. It runs no
 * commands, writes nothing but its own pairing code, and calls nothing on
 * the internet. See specs/stories/LS-live-sessions.md.
 */
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { repoFromRemote } from '../../src/live/steps.ts';
import { DEFAULT_ORIGINS, checkFeedRequest, createSessionStore, remoteFromGitConfig } from '../../src/live/store.ts';
import type { LiveCli } from '../../src/live/types.ts';

const HOME = homedir();
const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const PORT = Number(flag('port') ?? 4317);
const ORIGINS = [...DEFAULT_ORIGINS, ...(flag('origin')?.split(',').map((o) => o.trim().replace(/\/$/, '')) ?? [])];
/** Sessions with no new line for this long leave the office. */
const MAX_AGE_MS = Number(flag('hours') ?? 12) * 3_600_000;
const SCAN_MS = 1_500;
const CLAUDE_ROOT = join(HOME, '.claude', 'projects');
const CODEX_ROOT = join(process.env.CODEX_HOME ?? join(HOME, '.codex'), 'sessions');

// --- pairing code, kept so the browser stays paired across restarts --------
const CONFIG_FILE = join(HOME, '.forgeville', 'bridge.json');
function pairingCode(): string {
  if (args.includes('--new-code') || !existsSync(CONFIG_FILE)) {
    const code = randomBytes(9).toString('base64url');
    mkdirSync(dirname(CONFIG_FILE), { recursive: true, mode: 0o700 });
    writeFileSync(CONFIG_FILE, JSON.stringify({ code }, null, 2), { mode: 0o600 });
    return code;
  }
  return (JSON.parse(readFileSync(CONFIG_FILE, 'utf8')) as { code: string }).code;
}
const CODE = pairingCode();

// --- finding and following session files ----------------------------------
const store = createSessionStore(HOME);
const offsets = new Map<string, { size: number; tail: string }>();

function walk(dir: string, depth: number, out: string[]): void {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    const path = join(dir, name);
    if (name.endsWith('.jsonl')) out.push(path);
    else if (depth > 0 && !name.includes('.')) walk(path, depth - 1, out);
  }
}

function sessionFiles(): { file: string; cli: LiveCli }[] {
  const claude: string[] = [];
  const codex: string[] = [];
  walk(CLAUDE_ROOT, 1, claude);
  walk(CODEX_ROOT, 3, codex);
  return [...claude.map((file) => ({ file, cli: 'claude' as const })), ...codex.filter((f) => /rollout-[^/]*\.jsonl$/.test(f)).map((file) => ({ file, cli: 'codex' as const }))];
}

/** The GitHub repo of a folder: the nearest `.git` above it (worktrees included). */
function repoOf(folder: string | null): string | null {
  let dir = folder;
  while (dir && dir !== dirname(dir)) {
    const git = join(dir, '.git');
    try {
      let gitDir = git;
      if (statSync(git).isFile()) {
        const target = /^gitdir:\s*(.+)$/m.exec(readFileSync(git, 'utf8'))?.[1]?.trim();
        if (!target) return null;
        const linked = target.startsWith('/') ? target : join(dir, target);
        // Worktrees share the main repo's config through `commondir`; submodules have their own.
        const common = join(linked, 'commondir');
        gitDir = existsSync(common) ? join(linked, readFileSync(common, 'utf8').trim()) : linked;
      }
      return repoFromRemote(remoteFromGitConfig(readFileSync(join(gitDir, 'config'), 'utf8')));
    } catch {
      dir = dirname(dir);
    }
  }
  return null;
}

function readNew(file: string, cli: LiveCli, size: number, mtime: Date): void {
  const seen = offsets.get(file) ?? { size: 0, tail: '' };
  if (size < seen.size) {
    // File was replaced or cut: read it again from the start.
    store.forget(file);
    seen.size = 0;
    seen.tail = '';
  }
  if (size === seen.size) return;
  const fd = openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(size - seen.size);
    readSync(fd, buffer, 0, buffer.length, seen.size);
    const text = seen.tail + buffer.toString('utf8');
    const lines = text.split('\n');
    const tail = lines.pop() ?? '';
    const isNew = !store.has(file);
    store.addLines(file, cli, lines, mtime.toISOString());
    if (isNew && cli === 'claude') store.setRepo(file, repoOf(store.folder(file)));
    offsets.set(file, { size, tail });
  } finally {
    closeSync(fd);
  }
}

function scan(): void {
  const cutoff = Date.now() - MAX_AGE_MS;
  for (const { file, cli } of sessionFiles()) {
    try {
      const st = statSync(file);
      if (st.mtimeMs < cutoff) {
        if (offsets.delete(file)) store.forget(file);
        continue;
      }
      readNew(file, cli, st.size, st.mtime);
    } catch {
      // Gone between listing and reading; the next scan settles it.
    }
  }
}

// --- the local feed -------------------------------------------------------
const server = createServer((req, res) => {
  const origin = req.headers.origin;
  const verdict = checkFeedRequest(
    { method: req.method ?? 'GET', host: req.headers.host, origin, authorization: req.headers.authorization },
    PORT,
    ORIGINS,
    CODE,
  );
  if (origin && verdict !== 'bad-origin' && verdict !== 'bad-host') {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    // Lets a page served from elsewhere (not localhost) ask, in Chrome.
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  res.setHeader('Cache-Control', 'no-store');
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  if (verdict === 'preflight') {
    res.writeHead(204).end();
    return;
  }
  if (verdict !== 'ok' || url.pathname !== '/v1/sessions') {
    const status = verdict === 'ok' ? 404 : verdict === 'bad-code' ? 401 : 403;
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: verdict === 'ok' ? 'not-found' : verdict }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(store.feed(new Date(), MAX_AGE_MS)));
});

scan();
setInterval(scan, SCAN_MS);
server.listen(PORT, '127.0.0.1', () => {
  const count = store.feed(new Date(), MAX_AGE_MS).sessions.length;
  console.log(`ForgeVille bridge is running on http://127.0.0.1:${String(PORT)} (this computer only).`);
  console.log(`Reading ${CLAUDE_ROOT} and ${CODEX_ROOT}: ${String(count)} session(s) active in the last ${String(MAX_AGE_MS / 3_600_000)} h.`);
  console.log('');
  console.log(`  Pairing code: ${CODE}`);
  console.log('');
  console.log('Paste it in ForgeVille under Local sessions. Code, diffs and command output never leave this program. Ctrl+C stops it.');
});
