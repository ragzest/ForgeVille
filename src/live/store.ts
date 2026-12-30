import { createClaudeCodeReader } from './claudeCode.ts';
import { createCodexReader } from './codex.ts';
import type { LiveCli, LiveSessionMeta, LiveStep, SessionLineReader } from './types.ts';

/**
 * What the helper keeps per session file, and the feed it serves. Pure: the
 * helper hands it lines it read from disk; tests hand it fixture lines.
 */

export const FEED_VERSION = 1;
export const MAX_STEPS = 40;

export interface LiveSessionWire {
  readonly meta: LiveSessionMeta;
  /** Oldest first, at most MAX_STEPS. */
  readonly steps: readonly LiveStep[];
  /** ISO time of the last line written to the session file. */
  readonly lastActivityAt: string;
}

export interface LiveFeed {
  readonly version: typeof FEED_VERSION;
  readonly generatedAt: string;
  readonly sessions: readonly LiveSessionWire[];
}

interface Entry {
  readonly reader: SessionLineReader;
  steps: LiveStep[];
  lastActivityAt: string;
  repo: string | null;
}

export interface SessionStore {
  /** New complete lines of one session file. `modifiedAt` is the file's change time. */
  addLines(file: string, cli: LiveCli, lines: readonly string[], modifiedAt: string): void;
  /** The `owner/name` GitHub repo of the session's folder, when the helper found one. */
  setRepo(file: string, repo: string | null): void;
  /** Whether the file has been read before. */
  has(file: string): boolean;
  /** The session's real folder, for the helper's repo lookup only. */
  folder(file: string): string | null;
  forget(file: string): void;
  /** Sessions active within `maxAgeMs` of `now`, most recent first. */
  feed(now: Date, maxAgeMs: number): LiveFeed;
}

function fileId(file: string): string {
  const name = file.split('/').pop() ?? file;
  return name.replace(/\.jsonl$/, '');
}

export function createSessionStore(home: string, maxSteps = MAX_STEPS): SessionStore {
  const entries = new Map<string, Entry>();
  return {
    addLines(file, cli, lines, modifiedAt) {
      let entry = entries.get(file);
      if (!entry) {
        const options = { home, fallbackId: fileId(file) };
        entry = { reader: cli === 'claude' ? createClaudeCodeReader(options) : createCodexReader(options), steps: [], lastActivityAt: modifiedAt, repo: null };
        entries.set(file, entry);
      }
      for (const line of lines) entry.steps.push(...entry.reader.push(line));
      if (entry.steps.length > maxSteps) entry.steps = entry.steps.slice(-maxSteps);
      const lastStep = entry.steps.at(-1)?.at ?? '';
      entry.lastActivityAt = [entry.lastActivityAt, modifiedAt, lastStep].filter(Boolean).sort().at(-1) ?? modifiedAt;
    },
    setRepo(file, repo) {
      const entry = entries.get(file);
      if (entry) entry.repo = repo;
    },
    has: (file) => entries.has(file),
    folder: (file) => entries.get(file)?.reader.folder() ?? null,
    forget(file) {
      entries.delete(file);
    },
    feed(now, maxAgeMs) {
      const cutoff = now.getTime() - maxAgeMs;
      const sessions = [...entries.values()]
        .filter((e) => Date.parse(e.lastActivityAt) >= cutoff)
        .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
        .map((e): LiveSessionWire => {
          const meta = e.reader.meta();
          return { meta: { ...meta, repo: meta.repo ?? e.repo }, steps: [...e.steps], lastActivityAt: e.lastActivityAt };
        });
      return { version: FEED_VERSION, generatedAt: now.toISOString(), sessions };
    },
  };
}

/** The GitHub remote of a `.git/config` file's `origin` (or first) remote. */
export function remoteFromGitConfig(config: string): string | null {
  let section = '';
  const remotes: { name: string; url: string }[] = [];
  for (const raw of config.split(/\r?\n/)) {
    const line = raw.trim();
    const head = /^\[(\w+)(?:\s+"([^"]*)")?\]$/.exec(line);
    if (head) {
      section = head[1] === 'remote' ? (head[2] ?? '') : '';
      continue;
    }
    const url = /^url\s*=\s*(.+)$/.exec(line);
    if (section && url?.[1]) remotes.push({ name: section, url: url[1].trim() });
  }
  return (remotes.find((r) => r.name === 'origin') ?? remotes[0])?.url ?? null;
}

// ---------------------------------------------------------------------------
// Who may read the feed

export interface FeedRequest {
  readonly method: string;
  readonly host: string | undefined;
  readonly origin: string | undefined;
  /** Value of the `Authorization` header. */
  readonly authorization: string | undefined;
}

export type FeedVerdict = 'ok' | 'preflight' | 'bad-host' | 'bad-origin' | 'bad-code' | 'bad-method';

/**
 * Only this computer (Host is 127.0.0.1 or localhost on our port, which also
 * stops DNS rebinding), only allowed page origins, only with the pairing code.
 */
export function checkFeedRequest(req: FeedRequest, port: number, origins: readonly string[], code: string): FeedVerdict {
  const hosts = [`127.0.0.1:${String(port)}`, `localhost:${String(port)}`];
  if (!req.host || !hosts.includes(req.host.toLowerCase())) return 'bad-host';
  if (req.origin !== undefined && !origins.includes(req.origin)) return 'bad-origin';
  if (req.method === 'OPTIONS') return 'preflight';
  if (req.method !== 'GET') return 'bad-method';
  if (req.authorization !== `Bearer ${code}`) return 'bad-code';
  return 'ok';
}

/** Default page origins: ForgeVille's own dev and preview servers. */
export const DEFAULT_ORIGINS: readonly string[] = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173'];
