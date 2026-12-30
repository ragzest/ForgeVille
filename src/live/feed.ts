import { clip, maskSecrets } from './redact.ts';
import { MAX_STEPS, type LiveFeed, type LiveSessionWire } from './store.ts';
import { MAX_TEXT } from './steps.ts';
import type { LiveCli, LiveSessionMeta, LiveStep, LiveStepKind } from './types.ts';

/**
 * The app's side of the feed: check what the helper sent, mask it a second
 * time, and say what each session is doing. Pure.
 */

const KINDS = new Set<LiveStepKind>(['prompt', 'reply', 'read', 'edit', 'search', 'command', 'result', 'tool', 'plan', 'note']);

const text = (v: unknown, max: number): string => (typeof v === 'string' ? clip(maskSecrets(v), max) : '');
const nullable = (v: unknown, max: number): string | null => (typeof v === 'string' && v !== '' ? clip(maskSecrets(v), max) : null);
const iso = (v: unknown): string | null => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);

function parseStep(v: unknown): LiveStep | null {
  if (!v || typeof v !== 'object') return null;
  const s = v as Record<string, unknown>;
  const kind = s.kind as LiveStepKind;
  const at = iso(s.at);
  if (!KINDS.has(kind) || !at) return null;
  const body = text(s.text, MAX_TEXT[kind]);
  if (!body) return null;
  return typeof s.ok === 'boolean' ? { at, kind, text: body, ok: s.ok } : { at, kind, text: body };
}

function parseSession(v: unknown): LiveSessionWire | null {
  if (!v || typeof v !== 'object') return null;
  const s = v as Record<string, unknown>;
  const m = (s.meta ?? {}) as Record<string, unknown>;
  const cli = m.cli === 'claude' || m.cli === 'codex' ? (m.cli) : null;
  const id = typeof m.id === 'string' ? m.id.replace(/[^\w.-]/g, '').slice(0, 80) : '';
  const lastActivityAt = iso(s.lastActivityAt);
  if (!cli || !id || !lastActivityAt) return null;
  const repo = typeof m.repo === 'string' && /^[\w.-]+\/[\w.-]+$/.test(m.repo) ? m.repo : null;
  const meta: LiveSessionMeta = {
    id,
    cli,
    cwd: text(m.cwd, 120) || '~',
    branch: nullable(m.branch, 80),
    model: nullable(m.model, 60),
    repo,
    cliVersion: nullable(m.cliVersion, 30),
  };
  const steps = (Array.isArray(s.steps) ? s.steps : []).map(parseStep).filter((x): x is LiveStep => x !== null).slice(-MAX_STEPS);
  return { meta, steps, lastActivityAt };
}

/** A feed from the helper, checked; null when it isn't one. */
export function parseFeed(json: unknown): LiveFeed | null {
  if (!json || typeof json !== 'object') return null;
  const f = json as Record<string, unknown>;
  const generatedAt = iso(f.generatedAt);
  if (f.version !== 1 || !generatedAt || !Array.isArray(f.sessions)) return null;
  const sessions = f.sessions.map(parseSession).filter((x): x is LiveSessionWire => x !== null);
  return { version: 1, generatedAt, sessions };
}

// ---------------------------------------------------------------------------

/**
 * - `working`: the session wrote something in the last WORKING_MS.
 * - `waiting`: quiet, and the last thing said was a reply or note: it is the owner's turn.
 * - `quiet`: quiet for longer than QUIET_MS, or stopped mid-step.
 */
export type LiveSessionState = 'working' | 'waiting' | 'quiet';

export const WORKING_MS = 20_000;
export const QUIET_MS = 15 * 60_000;

/** Times compare on the helper's clock (`generatedAt`), so a skewed browser clock doesn't matter. */
export function liveSessionState(session: LiveSessionWire, generatedAt: string): LiveSessionState {
  const idle = Date.parse(generatedAt) - Date.parse(session.lastActivityAt);
  if (idle < WORKING_MS) return 'working';
  if (idle > QUIET_MS) return 'quiet';
  const last = session.steps.at(-1)?.kind;
  return last === 'reply' || last === 'note' ? 'waiting' : 'quiet';
}

export const CLI_NAME: Readonly<Record<LiveCli, string>> = { claude: 'Claude Code', codex: 'Codex' };

/** The folder's last part, for names: `~/code/forgeville` → `forgeville`. */
export function folderName(cwd: string): string {
  return cwd.split('/').filter(Boolean).pop() ?? cwd;
}

/** One line on what a session is doing, from its steps only. */
export function liveActivity(session: LiveSessionWire, state: LiveSessionState): string {
  if (state === 'waiting') return 'Waiting for you';
  const last = [...session.steps].reverse().find((s) => s.kind !== 'result');
  if (!last) return state === 'quiet' ? 'Quiet' : 'Starting';
  const verb: Readonly<Record<LiveStepKind, string>> = {
    prompt: 'Asked',
    reply: 'Replied',
    read: 'Reading',
    edit: 'Editing',
    search: 'Searching',
    command: 'Running',
    result: '',
    tool: 'Using',
    plan: 'Planning',
    note: '',
  };
  const line = last.text.split('\n')[0] ?? '';
  return clip(verb[last.kind] ? `${verb[last.kind]} ${line}` : line, 80);
}

/** Whether a session belongs to a project repo (`owner/name`, any case). */
export function sameRepo(a: string | null, b: string | null): boolean {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}

