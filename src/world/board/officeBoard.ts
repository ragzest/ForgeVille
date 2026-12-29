import type { TaskColumn, TaskPriority } from '../../domain/index.ts';
import {
  OFFICE_COLUMNS,
  OFFICE_COLUMN_LABELS,
  cardsInColumn,
  projectOnFloor,
  type DataSource,
  type OfficeCard,
  type OfficeColumn,
  type OfficeProject,
  type OfficeState,
} from '../../office/officeState.ts';

/**
 * The Kanban board as every view shows it: the wall whiteboard, the board
 * panel and the 2D list all read this one model, built from `OfficeState`.
 * It only reshapes what the office state says; nothing here is invented.
 */

export interface OfficeBoardColumn {
  readonly column: OfficeColumn;
  readonly label: string;
  readonly cards: readonly OfficeCard[];
}

export interface OfficeBoard {
  readonly heading: string;
  /** Null on a vacant floor. */
  readonly project: OfficeProject | null;
  readonly source: DataSource | null;
  /** "Simulated", "Synced from GitHub 09:41", "Syncing with GitHub…" and so on. */
  readonly syncLabel: string;
  readonly syncTone: 'neutral' | 'ok' | 'busy' | 'error';
  readonly columns: readonly OfficeBoardColumn[];
  /** Done cards left off the board to keep it readable. */
  readonly hiddenDone: number;
  /** Only simulated tasks can be moved from the board; GitHub is read-only here. */
  readonly editable: boolean;
}

/** What an empty column says, naming the column so it reads on its own. */
export const OFFICE_EMPTY_COPY: Readonly<Record<OfficeColumn, string>> = {
  backlog: 'Backlog is clear. No ideas waiting.',
  ready: 'Nothing in Ready. No task is waiting to be picked up.',
  in_progress: 'Nothing in In Progress. No one is mid-task.',
  in_review: 'Nothing in In Review. No pull request needs eyes.',
  done: 'Nothing in Done yet. The first finished task lands here.',
  blocked: 'Nothing in Blocked. Every task can keep going.',
};

export const PRIORITY_WORDS: Readonly<Record<TaskPriority, string>> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

function time(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function sync(project: OfficeProject): { label: string; tone: OfficeBoard['syncTone'] } {
  switch (project.sync.status) {
    case 'simulated':
      return { label: 'Simulated', tone: 'neutral' };
    case 'no-repo':
      return { label: 'No GitHub repository connected', tone: 'neutral' };
    case 'loading':
      return { label: 'Syncing with GitHub…', tone: 'busy' };
    case 'ok':
      return { label: `Synced from GitHub ${time(project.sync.fetchedAt)}`.trim(), tone: 'ok' };
    case 'error':
      return {
        label: project.sync.fetchedAt ? `GitHub sync failed; showing ${time(project.sync.fetchedAt)}` : 'GitHub sync failed',
        tone: 'error',
      };
  }
}

export function officeBoard(project: OfficeProject | null, vacantName: string): OfficeBoard {
  if (!project) {
    return {
      heading: `${vacantName} · vacant`,
      project: null,
      source: null,
      syncLabel: 'No project on this floor',
      syncTone: 'neutral',
      columns: OFFICE_COLUMNS.map((column) => ({ column, label: OFFICE_COLUMN_LABELS[column], cards: [] })),
      hiddenDone: 0,
      editable: false,
    };
  }
  const s = sync(project);
  return {
    heading: project.repo ? `${project.name} · ${project.repo.slug}` : `${project.name} · task board`,
    project,
    source: project.source,
    syncLabel: s.label,
    syncTone: s.tone,
    columns: OFFICE_COLUMNS.map((column) => ({ column, label: OFFICE_COLUMN_LABELS[column], cards: cardsInColumn(project, column) })),
    hiddenDone: project.hiddenDone,
    editable: project.source === 'simulated',
  };
}

/** The board for a 3D floor (by level), or for the first project when `fallback` and the floor is vacant. */
export function boardForLevel(state: OfficeState, level: number, vacantName: string, fallback = false): OfficeBoard {
  const here = projectOnFloor(state, level);
  return officeBoard(here ?? (fallback ? (state.projects[0] ?? null) : null), vacantName);
}

/** "In Review · QA", "Done · Merged", "Blocked". */
export function cardStatus(card: OfficeCard): string {
  const label = OFFICE_COLUMN_LABELS[card.column];
  return card.detail ? `${label} · ${card.detail}` : label;
}

/** "Ada", "ada-l +1", or "Unassigned". */
export function assigneeLine(card: OfficeCard): string {
  const [first, ...rest] = card.assignees;
  if (!first) return 'Unassigned';
  return rest.length ? `${first.name} +${String(rest.length)}` : first.name;
}

export function progress(board: OfficeBoard): { done: number; total: number; ratio: number; label: string } {
  const shown = board.columns.reduce((n, c) => n + c.cards.length, 0);
  const total = shown + board.hiddenDone;
  const done = (board.columns.find((c) => c.column === 'done')?.cards.length ?? 0) + board.hiddenDone;
  return { done, total, ratio: total ? done / total : 0, label: total ? `Done ${String(done)} of ${String(total)}` : 'No tasks yet' };
}

/** Where a simulated task goes when its note is dropped on a board column. */
export function taskColumnFor(column: OfficeColumn): TaskColumn {
  return column === 'done' ? 'merged' : column;
}

/** A stable key: the board repaints only when something it shows changes. */
export function boardKey(board: OfficeBoard): string {
  return JSON.stringify([board.heading, board.syncLabel, board.hiddenDone, board.columns.map((c) => c.cards.map((k) => [k.id, k.title, k.column, k.detail, k.priority, k.assignees.map((a) => a.name), k.pullRequest?.number, k.pullRequest?.state]))]);
}
