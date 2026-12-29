import type { ScreenLine } from './screenModel.ts';

/**
 * How a coding CLI lays out a session, as text rows. Pure data, shared by the
 * desk monitors (painted on a canvas) and the terminal panel (HTML), so both
 * read the same. It only re-dresses the session transcript and the task the
 * agent is assigned: it never adds a step that is not in the transcript.
 *
 * Claude Code and Codex get their own look; every other runtime keeps the
 * plain timestamped shell.
 */

export type CliFlavor = 'claude' | 'codex' | 'shell';

export function cliFlavor(runtimeLabel: string): CliFlavor {
  const label = runtimeLabel.trim().toLowerCase();
  if (label === 'claude code') return 'claude';
  if (label === 'codex') return 'codex';
  return 'shell';
}

export type CliTone = 'fg' | 'dim' | 'accent' | 'ok' | 'user';

export interface CliRow {
  /** Bullet in the gutter (e.g. `⏺`, `•`, `⎿`), or empty. */
  readonly glyph: string;
  readonly glyphTone: CliTone;
  readonly text: string;
  readonly tone: CliTone;
  /** A tool result, drawn indented under its call. */
  readonly nested: boolean;
}

export interface CliTask {
  readonly key: string;
  readonly title: string;
}

/** The session's header box: two short lines. */
export function cliHeader(flavor: CliFlavor, modelLabel: string, cwd: string, branch: string | null): readonly [string, string] {
  const where = branch ? `${cwd} · ${branch}` : cwd;
  if (flavor === 'codex') return [`>_ Codex  (model: ${modelLabel.toLowerCase() || 'default'})`, `directory: ${where}`];
  return [`✻ Claude Code  ·  ${modelLabel || 'default model'}`, `cwd: ${where}`];
}

/** The one-line footer under the prompt. */
export function cliFooter(flavor: CliFlavor): string {
  return flavor === 'codex' ? '⏎ send   ⌃J newline   ⌃C quit' : '? for shortcuts';
}

/** The spinner line while the session runs. */
export function cliSpinner(flavor: CliFlavor, status: string): string {
  return flavor === 'codex' ? `${status} (esc to interrupt)` : `${status}… (esc to interrupt)`;
}

const RESULT = /^[✓✔✗✘×]/;
const PATH = /^[\w.@~-]*[/.][\w./@-]+$/;
const SIMULATED = /\s*\(simulated\)/g;

function row(glyph: string, glyphTone: CliTone, text: string, tone: CliTone, nested = false): CliRow {
  return { glyph, glyphTone, text, tone, nested };
}

/** One transcript line as one or two CLI rows. */
function linesFor(flavor: 'claude' | 'codex', line: ScreenLine): CliRow[] {
  const bullet = flavor === 'claude' ? '●' : '•';
  const sub = flavor === 'claude' ? '⎿' : '└';
  // The title bar already says SIMULATED; drop the per-line suffix to keep rows short.
  const text = line.text.replace(SIMULATED, '').trim();

  if (line.kind === 'system') return [row('', 'dim', text, 'dim')];

  if (line.kind === 'command') {
    const body = text.replace(/^\$\s*/, '');
    const [command = body, result] = body.split(/\s+—\s+/u, 2);
    const call = flavor === 'claude' ? `Bash(${command})` : `Ran ${command}`;
    const rows = [row(bullet, 'ok', call, 'fg')];
    if (result) rows.push(row(sub, 'dim', result, 'dim', true));
    return rows;
  }

  if (RESULT.test(text)) return [row(sub, 'dim', text, 'dim', true)];

  const [verb = '', ...rest] = text.split(' ');
  const target = rest.join(' ');
  if (PATH.test(target)) {
    if (verb === 'Editing') return [row(bullet, 'ok', flavor === 'claude' ? `Update(${target})` : `Edited ${target}`, 'fg')];
    if (verb === 'Reading') return [row(bullet, 'ok', flavor === 'claude' ? `Read(${target})` : `Read ${target}`, 'fg')];
  }
  return [row(bullet, flavor === 'claude' ? 'fg' : 'dim', text, 'fg')];
}

/**
 * The session as CLI rows, oldest first: the task as the user's prompt, then
 * every transcript line. Empty for the plain shell flavour.
 */
export function cliRows(flavor: CliFlavor, task: CliTask | null, lines: readonly ScreenLine[]): CliRow[] {
  if (flavor === 'shell') return [];
  const rows: CliRow[] = [];
  if (task) rows.push(row(flavor === 'claude' ? '>' : '›', 'user', `${task.key}: ${task.title}`, 'user'));
  for (const line of lines) rows.push(...linesFor(flavor, line));
  return rows;
}
