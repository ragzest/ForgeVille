import { clean } from './redact.ts';
import type { LiveStep, LiveStepKind } from './types.ts';

/** Longest text per step kind, in characters. */
export const MAX_TEXT: Readonly<Record<LiveStepKind, number>> = {
  prompt: 240,
  reply: 600,
  read: 120,
  edit: 120,
  search: 120,
  command: 160,
  result: 80,
  tool: 120,
  plan: 80,
  note: 120,
};

export interface StepContext {
  readonly home: string;
  readonly cwd: string | null;
}

/** Builds a cleaned step; empty text gives nothing. */
export function step(ctx: StepContext, at: string, kind: LiveStepKind, raw: string, ok?: boolean): LiveStep[] {
  const text = clean(raw, { home: ctx.home, cwd: ctx.cwd, max: MAX_TEXT[kind], multiline: kind === 'reply' || kind === 'prompt' });
  if (!text) return [];
  return [ok === undefined ? { at, kind, text } : { at, kind, text, ok }];
}

export function str(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export function obj(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export function parseJson(line: string): Record<string, unknown> | null {
  const t = line.trim();
  if (!t.startsWith('{')) return null;
  try {
    return obj(JSON.parse(t));
  } catch {
    return null;
  }
}

/** `owner/name` from a GitHub remote URL, else null. */
export function repoFromRemote(url: string | null): string | null {
  if (!url) return null;
  const m = /github\.com[:/]+([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(url.trim());
  return m?.[1] && m[2] ? `${m[1]}/${m[2]}` : null;
}

/** Files named in an `apply_patch` body. */
export function patchFiles(patch: string): { path: string; verb: 'Update' | 'Add' | 'Delete' }[] {
  const out: { path: string; verb: 'Update' | 'Add' | 'Delete' }[] = [];
  for (const m of patch.matchAll(/^\*\*\* (Update|Add|Delete) File: (.+)$/gm)) {
    out.push({ verb: m[1] as 'Update' | 'Add' | 'Delete', path: (m[2] ?? '').trim() });
  }
  return out;
}

/** Exit code named in a tool result's text, if any. */
export function exitCode(text: string): number | null {
  const m = /exit(?:ed with)?[ _]code[:\s]+(-?\d+)/i.exec(text);
  return m ? Number(m[1]) : null;
}
