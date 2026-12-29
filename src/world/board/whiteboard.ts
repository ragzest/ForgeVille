import type { TaskColumn, TaskPriority } from '../../domain/index.ts';
import type { OfficeColumn, OfficePullRequest } from '../../office/officeState.ts';
import type { BoardColumn } from '../screens/board.ts';

/**
 * Pure layout for the realistic whiteboard: marker colours, the sprint
 * progress line, avatar initials, and a little hand-placed jitter so notes
 * look stuck on by a person. No canvas or three.js here, so it is cheap to test.
 */

/** Dry-erase marker ink per column heading. */
export const MARKER_INK: Readonly<Record<TaskColumn, string>> = {
  backlog: '#2b3a55',
  ready: '#1f7a4d',
  in_progress: '#1f5fa8',
  in_review: '#5b3fa8',
  qa: '#b5541c',
  blocked: '#c22f2f',
  merged: '#6b2fa0',
};

/** Real sticky-note paper: slightly saturated pastels, as a pad of notes would be. */
export const NOTE_PAPER: Readonly<Record<TaskColumn, string>> = {
  backlog: '#fff1a1',
  ready: '#c9f2c7',
  in_progress: '#bfe3ff',
  in_review: '#ddd2ff',
  qa: '#ffd6b0',
  blocked: '#ffc2c2',
  merged: '#ecd4ff',
};

/** Magnet colour pinned to a note, by priority. Low has none. */
export const PRIORITY_MAGNET: Readonly<Record<TaskPriority, string | null>> = {
  low: null,
  medium: null,
  high: '#f2a81d',
  urgent: '#e02f2f',
};

export interface SprintProgress {
  readonly shipped: number;
  readonly total: number;
  /** 0..1, 0 for an empty board. */
  readonly ratio: number;
  readonly label: string;
}

export function sprintProgress(columns: readonly BoardColumn[]): SprintProgress {
  const total = columns.reduce((n, c) => n + c.cards.length, 0);
  const shipped = columns.find((c) => c.column === 'merged')?.cards.length ?? 0;
  const ratio = total === 0 ? 0 : shipped / total;
  return { shipped, total, ratio, label: total === 0 ? 'No tasks yet' : `Shipped ${String(shipped)} of ${String(total)}` };
}

/** One or two capital initials for an avatar dot; "?" when unassigned. */
export function initials(name: string): string {
  if (!name || name === 'Unassigned') return '?';
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '?';
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + second).toUpperCase();
}

/** Small stable hash, so the same card is always stuck on at the same angle. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Tilt (radians, within ±0.035) and sideways nudge (px, within ±6) for a note. */
export function noteJitter(key: string): { tilt: number; dx: number } {
  const h = hash(key);
  return { tilt: ((h % 1000) / 1000 - 0.5) * 0.07, dx: (((h >>> 10) % 1000) / 1000 - 0.5) * 12 };
}

/** A stable avatar colour per person. */
export function avatarColor(name: string): string {
  const palette = ['#3d6fb6', '#2f8f6a', '#b3593a', '#7a4fb0', '#a8325e', '#3c8a9e', '#8a6d1f'];
  return name === 'Unassigned' ? '#9a9a9a' : (palette[hash(name) % palette.length] ?? '#3d6fb6');
}

/** Split a title into at most `lines` lines that fit `fits`, ending in an ellipsis when cut. */
export function wrapTitle(title: string, fits: (text: string) => boolean, lines = 2): string[] {
  const words = title.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let current = '';
  let i = 0;
  for (; i < words.length; i++) {
    const word = words[i] ?? '';
    const next = current ? `${current} ${word}` : word;
    if (fits(next) || !current) {
      current = next;
      continue;
    }
    out.push(current);
    current = word;
    if (out.length === lines - 1) {
      i++;
      break;
    }
  }
  const rest = [current, ...words.slice(i)].filter(Boolean).join(' ');
  if (rest) {
    if (fits(rest)) out.push(rest);
    else {
      let cut = rest;
      while (cut.length > 1 && !fits(`${cut}…`)) cut = cut.slice(0, -1);
      out.push(`${cut.trimEnd()}…`);
    }
  }
  return out.slice(0, lines);
}

/** The same ink and paper for the six office columns; Done uses the merged colours. */
export const OFFICE_INK: Readonly<Record<OfficeColumn, string>> = { ...pick(MARKER_INK), done: MARKER_INK.merged };
export const OFFICE_PAPER: Readonly<Record<OfficeColumn, string>> = { ...pick(NOTE_PAPER), done: NOTE_PAPER.merged };

function pick(r: Readonly<Record<TaskColumn, string>>): Omit<Record<OfficeColumn, string>, 'done'> {
  return { backlog: r.backlog, ready: r.ready, in_progress: r.in_progress, in_review: r.in_review, blocked: r.blocked };
}

/** Pull request state as a short tag and its colour. */
export const PR_TAG: Readonly<Record<OfficePullRequest['state'], { label: string; color: string }>> = {
  draft: { label: 'Draft', color: '#6b7280' },
  open: { label: 'Open', color: '#1f7a4d' },
  merged: { label: 'Merged', color: '#6b2fa0' },
  closed: { label: 'Closed', color: '#b42318' },
};
