import { clean } from '../live/redact.ts';

/**
 * What the runner keeps from a CLI run: whether it finished, its closing
 * reply (cleaned and clipped), and what Claude Code says it cost. The rest of
 * the output stays in the worktree's log file on the owner's computer.
 */
export interface RunOutcome {
  readonly ok: boolean;
  readonly reply: string | null;
  readonly costUsd: number | null;
  readonly turns: number | null;
}

const REPLY_CHARS = 1200;

function tidy(text: string, home: string): string {
  return clean(text, { home, cwd: null, max: REPLY_CHARS, multiline: true });
}

function parse(line: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(line);
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Claude Code `--output-format stream-json`: the last `result` event says how it ended. */
export function claudeOutcome(stdout: string, exitCode: number | null, home: string): RunOutcome {
  let result: Record<string, unknown> | null = null;
  for (const line of stdout.split('\n')) {
    const ev = parse(line);
    if (ev?.type === 'result') result = ev;
  }
  if (!result) return { ok: false, reply: null, costUsd: null, turns: null };
  const text = typeof result.result === 'string' ? tidy(result.result, home) : null;
  return {
    ok: exitCode === 0 && result.is_error !== true && result.subtype === 'success',
    reply: text,
    costUsd: typeof result.total_cost_usd === 'number' ? result.total_cost_usd : null,
    turns: typeof result.num_turns === 'number' ? result.num_turns : null,
  };
}

/** Codex `exec --json`: the last agent message is its reply; a `turn.failed` or `error` event fails the run. */
export function codexOutcome(stdout: string, exitCode: number | null, home: string): RunOutcome {
  let reply: string | null = null;
  let failed = false;
  let turns = 0;
  for (const line of stdout.split('\n')) {
    const ev = parse(line);
    if (!ev) continue;
    if (ev.type === 'turn.failed' || ev.type === 'error') failed = true;
    if (ev.type === 'turn.completed') turns += 1;
    const item = ev.item as Record<string, unknown> | undefined;
    if (ev.type === 'item.completed' && item?.type === 'agent_message' && typeof item.text === 'string') reply = item.text;
  }
  return { ok: exitCode === 0 && !failed, reply: reply === null ? null : tidy(reply, home), costUsd: null, turns: turns || null };
}

/** A reviewer's verdict from its closing reply. Anything unclear counts as changes requested. */
export function reviewVerdict(reply: string | null): { approve: boolean; notes: string } {
  const text = reply ?? '';
  const match = /VERDICT:\s*(APPROVE|CHANGES)\s*`?\s*$/i.exec(text.trim());
  const approve = match?.[1]?.toUpperCase() === 'APPROVE';
  const notes = text.replace(/`?VERDICT:\s*(APPROVE|CHANGES)`?\s*$/i, '').trim();
  return { approve, notes: notes || (approve ? 'Approved.' : 'The reviewer did not give a clear verdict.') };
}
