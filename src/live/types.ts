/**
 * Real coding sessions (LS stories). A session file line from Claude Code or
 * Codex becomes zero or more short `LiveStep`s; nothing else about the session
 * leaves the helper. Pure types, shared by the helper and the app.
 */

export type LiveCli = 'claude' | 'codex';

export type LiveStepKind = 'prompt' | 'reply' | 'read' | 'edit' | 'search' | 'command' | 'result' | 'tool' | 'plan' | 'note';

export interface LiveStep {
  /** ISO time from the session file. */
  readonly at: string;
  readonly kind: LiveStepKind;
  /** Already cleaned: masked, clipped, single-line except replies. */
  readonly text: string;
  /** `result` only: whether the command or edit succeeded. */
  readonly ok?: boolean;
}

/** What a session file says about the session itself. */
export interface LiveSessionMeta {
  readonly id: string;
  readonly cli: LiveCli;
  /** Working folder, with the home folder shown as `~`. */
  readonly cwd: string;
  readonly branch: string | null;
  readonly model: string | null;
  /** `owner/name` when known (Codex records the remote; the helper fills it for Claude Code). */
  readonly repo: string | null;
  readonly cliVersion: string | null;
}

/** Turns lines of one session file into steps. Keeps the little state a file needs (open tool calls). */
export interface SessionLineReader {
  readonly cli: LiveCli;
  meta(): LiveSessionMeta;
  /** The session's real folder, uncleaned. Stays in the helper (to find the git repo); never sent. */
  folder(): string | null;
  /** One raw line of the file. Bad or unknown lines give no steps. */
  push(line: string): LiveStep[];
}

export interface ReaderOptions {
  /** Absolute home folder, shown as `~`. */
  readonly home: string;
  /** Session id to use until the file names one (usually the file name). */
  readonly fallbackId: string;
}
