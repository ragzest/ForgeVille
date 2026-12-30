import { OFFICE_COLUMNS, type OfficeColumn, type OfficeProject, type OfficeState, type ProjectSync } from './officeState.ts';

/**
 * Mission control's view of every project: what the owner sees on the ground
 * floor. Counted from OfficeState only, so it always agrees with each floor's
 * board. Done counts include cards the board hides.
 */

export type ColumnCounts = Readonly<Record<OfficeColumn, number>>;

export interface PortfolioRow {
  readonly projectId: string;
  readonly name: string;
  readonly level: number;
  readonly repoSlug: string | null;
  readonly repoUrl: string | null;
  readonly sync: ProjectSync;
  readonly counts: ColumnCounts;
  /** Open and draft pull requests on the board. */
  readonly openPullRequests: number;
  /** Needs the owner's eye: blocked work or a failed sync. */
  readonly attention: string | null;
  /** The owner's real coding sessions on this floor (LS-04), and how many are writing right now. */
  readonly sessions: { readonly total: number; readonly working: number };
}

export interface Portfolio {
  readonly mode: OfficeState['mode'];
  readonly rows: readonly PortfolioRow[];
  readonly totals: ColumnCounts & { readonly openPullRequests: number; readonly projects: number; readonly sessions: number; readonly sessionsWorking: number };
}

const zero = (): Record<OfficeColumn, number> => ({ backlog: 0, ready: 0, in_progress: 0, in_review: 0, done: 0, blocked: 0 });

function row(project: OfficeProject): PortfolioRow {
  const counts = zero();
  for (const card of project.cards) counts[card.column] += 1;
  counts.done += project.hiddenDone;
  const openPullRequests = project.cards.filter((c) => c.pullRequest?.state === 'open' || c.pullRequest?.state === 'draft').length;
  const attention =
    project.sync.status === 'error'
      ? project.sync.message
      : counts.blocked > 0
        ? `${String(counts.blocked)} blocked`
        : null;
  return {
    projectId: project.id,
    name: project.name,
    level: project.level,
    repoSlug: project.repo?.slug ?? null,
    repoUrl: project.repo?.url ?? null,
    sync: project.sync,
    counts,
    openPullRequests,
    attention,
    sessions: {
      total: project.desks.filter((d) => d.session).length,
      working: project.desks.filter((d) => d.session?.state === 'working').length,
    },
  };
}

const cache = new WeakMap<OfficeState, Portfolio>();

export function portfolio(office: OfficeState): Portfolio {
  const hit = cache.get(office);
  if (hit) return hit;
  const rows = office.projects.map(row);
  const totals = zero();
  for (const r of rows) for (const c of OFFICE_COLUMNS) totals[c] += r.counts[c];
  const result: Portfolio = {
    mode: office.mode,
    rows,
    totals: {
      ...totals,
      openPullRequests: rows.reduce((n, r) => n + r.openPullRequests, 0),
      projects: rows.length,
      sessions: rows.reduce((n, r) => n + r.sessions.total, 0),
      sessionsWorking: rows.reduce((n, r) => n + r.sessions.working, 0),
    },
  };
  cache.set(office, result);
  return result;
}
