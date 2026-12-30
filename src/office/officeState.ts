import {
  COLUMN_LABELS,
  agentPresence,
  presenceInputFor,
  type AgentPresence,
  type Task,
  type TaskColumn,
  type TaskPriority,
  type WorkflowSnapshot,
} from '../domain/index.ts';
import { byFloor, repoSlug, repoUrl, type RepoRef, type UserProject } from './projects.ts';
import { CLI_NAME, folderName, liveActivity, liveSessionState, sameRepo, type LiveSessionState } from '../live/feed.ts';
import type { LiveFeed, LiveSessionWire } from '../live/store.ts';
import type { AgentsSnapshot } from '../agents/api.ts';
import { STAGE_WORDS } from '../agents/feed.ts';
import { isActive } from '../agents/machine.ts';
import type { AgentTask, HiredAgent } from '../agents/types.ts';
import { repoKey, type RepoIssue, type RepoPull, type RepoSnapshot, type RepoSync, type RepoSyncMap } from './repoData.ts';

/**
 * OfficeState: the one read-only view of the building that the 3D office,
 * desk tablets, the Kanban board and agent behaviour all read. Views never
 * reach into the workflow store or GitHub data directly.
 *
 * Two modes, never mixed:
 * - `demo`: the user has no projects yet, so the office shows the built-in
 *   simulated scenario. Everything in it is marked `source: 'simulated'`.
 * - `live`: the user has created projects. Only their projects appear, and
 *   only data GitHub returned for the connected repo. No agent activity is
 *   invented: where nothing is known, the view says so (`unknown`, empty
 *   lists, `null`).
 *
 * Floors: level 0 is the ground floor (mission control), levels 1..N are
 * project floors, and the rooftop is one level above the top project floor.
 */

export type OfficeMode = 'demo' | 'live';
/** `local`: the owner's real Claude Code or Codex session, read from the helper on their computer (LS). */
export type DataSource = 'simulated' | 'github' | 'local';

/** The six board columns, left to right. */
export type OfficeColumn = 'backlog' | 'ready' | 'in_progress' | 'in_review' | 'done' | 'blocked';
export const OFFICE_COLUMNS = ['backlog', 'ready', 'in_progress', 'in_review', 'done', 'blocked'] as const satisfies readonly OfficeColumn[];
export const OFFICE_COLUMN_LABELS: Readonly<Record<OfficeColumn, string>> = {
  backlog: 'Backlog',
  ready: 'Ready',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
  blocked: 'Blocked',
};

export type OfficeFloor =
  | { readonly kind: 'mission-control'; readonly level: 0; readonly label: string }
  | { readonly kind: 'project'; readonly level: number; readonly label: string; readonly projectId: string | null }
  | { readonly kind: 'rooftop'; readonly level: number; readonly label: string };

export interface OfficePerson {
  /** Agent id for simulated agents, GitHub login for real people. */
  readonly id: string;
  readonly name: string;
  readonly kind: 'agent' | 'github-user' | 'local-session' | 'hired-agent';
  /** Profile link for GitHub users. */
  readonly url: string | null;
}

export interface OfficePullRequest {
  readonly number: number;
  readonly title: string;
  readonly state: 'draft' | 'open' | 'merged' | 'closed';
  readonly url: string | null;
  readonly author: OfficePerson | null;
}

export interface OfficeCard {
  /** Unique within the project. */
  readonly id: string;
  /** "FV-12" for simulated tasks, "#12" for GitHub. */
  readonly key: string;
  readonly title: string;
  readonly column: OfficeColumn;
  /** Extra stage inside a column, such as "QA" inside In Review. */
  readonly detail: string | null;
  /** Null when the source does not say (GitHub without a priority label). */
  readonly priority: TaskPriority | null;
  readonly assignees: readonly OfficePerson[];
  readonly pullRequest: OfficePullRequest | null;
  readonly kind: 'task' | 'issue' | 'pull-request';
  readonly url: string | null;
  readonly updatedAt: string | null;
  readonly source: DataSource;
}

/** Position along Backlog → Ready → In Progress → In Review → Done. Null while blocked. */
export interface CardStage {
  readonly step: number;
  readonly of: 5;
  readonly label: string;
}

export type TabletStatus = 'working' | 'reviewing' | 'awaiting_review' | 'blocked' | 'available' | 'unknown';

export interface Tablet {
  readonly name: string;
  readonly role: string;
  readonly project: string;
  readonly status: TabletStatus;
  /** "In Progress", "Available", "Blocked"… */
  readonly statusLabel: string;
  /** One line on what the agent is doing, from real state only. */
  readonly activity: string;
  readonly task: { readonly key: string; readonly title: string; readonly url: string | null } | null;
  readonly stage: CardStage | null;
  readonly pullRequest: OfficePullRequest | null;
  readonly source: DataSource;
}

export interface OfficeDesk {
  /** Stable desk id: `desk:<agentId>` for agents (as the world already uses), `desk:gh:<login>` for GitHub people. */
  readonly id: string;
  /** Agent id, or GitHub login for a `github-user` desk. */
  readonly agentId: string;
  /** Who sits here: a simulated agent, or a real person GitHub shows on open work. */
  readonly occupant: OfficePerson['kind'];
  readonly tablet: Tablet;
  /** What the person at the desk should be seen doing. */
  readonly behaviour: AgentPresence | 'unknown';
  /** A `local-session` desk's real session, as the helper sent it. */
  readonly session?: LiveDeskSession;
}

export interface LiveDeskSession extends LiveSessionWire {
  readonly state: LiveSessionState;
}

export type ProjectSync =
  | { readonly status: 'simulated' }
  | { readonly status: 'no-repo' }
  | { readonly status: 'loading' }
  | { readonly status: 'ok'; readonly fetchedAt: string }
  | { readonly status: 'error'; readonly message: string; readonly fetchedAt: string | null };

export interface OfficeProject {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly level: number;
  readonly source: DataSource;
  readonly repo: (RepoRef & { readonly slug: string; readonly url: string }) | null;
  readonly sync: ProjectSync;
  /** Board cards, in column order then newest first. */
  readonly cards: readonly OfficeCard[];
  /** Done cards left off `cards` to keep the board readable. */
  readonly hiddenDone: number;
  /** One per agent; on live projects, one per person GitHub shows on open work (no agents exist yet). */
  readonly desks: readonly OfficeDesk[];
  /** People GitHub shows working on open items. */
  readonly people: readonly OfficePerson[];
}

export interface OfficeState {
  readonly mode: OfficeMode;
  /** Bottom to top: mission control, project floors, rooftop. */
  readonly floors: readonly OfficeFloor[];
  /** Bottom floor first. */
  readonly projects: readonly OfficeProject[];
}

export interface OfficeInputs {
  readonly simulated: WorkflowSnapshot;
  readonly projects: readonly UserProject[];
  readonly repos: RepoSyncMap;
  /** The owner's real sessions from the local helper, when paired (LS-03). Live mode only. */
  readonly sessions?: LiveFeed | null;
  /** Agents the owner hired, from the agent runner, when paired (RA-05). Live mode only. */
  readonly agents?: AgentsSnapshot | null;
}

/** Most Done cards a board shows. */
export const DONE_LIMIT = 12;

// ---------------------------------------------------------------------------

const STEP: Readonly<Record<Exclude<OfficeColumn, 'blocked'>, number>> = {
  backlog: 1,
  ready: 2,
  in_progress: 3,
  in_review: 4,
  done: 5,
};

export function cardStage(column: OfficeColumn): CardStage | null {
  if (column === 'blocked') return null;
  return { step: STEP[column], of: 5, label: OFFICE_COLUMN_LABELS[column] };
}

export function columnOfTask(column: TaskColumn): { column: OfficeColumn; detail: string | null } {
  switch (column) {
    case 'qa':
      return { column: 'in_review', detail: 'QA' };
    case 'merged':
      return { column: 'done', detail: 'Merged' };
    default:
      return { column, detail: null };
  }
}

const PRIORITY_LABEL = /^(?:priority|prio|p)[\s:/_-]*(urgent|critical|high|medium|med|normal|low|[0-3])$/i;

/** Priority from GitHub labels such as "priority: high" or "P1". Null when no label says. */
export function priorityFromLabels(labels: readonly string[]): TaskPriority | null {
  for (const label of labels) {
    const m = PRIORITY_LABEL.exec(label.trim());
    if (!m) continue;
    const v = (m[1] ?? '').toLowerCase();
    if (v === 'urgent' || v === 'critical' || v === '0') return 'urgent';
    if (v === 'high' || v === '1') return 'high';
    if (v === 'medium' || v === 'med' || v === 'normal' || v === '2') return 'medium';
    return 'low';
  }
  return null;
}

const has = (labels: readonly string[], re: RegExp) => labels.some((l) => re.test(l.trim()));
const BLOCKED = /^(?:status[\s:/-]*)?blocked$/i;
const WIP = /^(?:status[\s:/-]*)?(?:in[\s-]?progress|wip|doing)$/i;
const READY = /^(?:status[\s:/-]*)?(?:ready|todo|to[\s-]?do)$/i;

const ghUser = (login: string): OfficePerson => ({ id: login, name: login, kind: 'github-user', url: `https://github.com/${login}` });

function prState(pr: RepoPull): OfficePullRequest['state'] {
  if (pr.merged) return 'merged';
  if (pr.state === 'closed') return 'closed';
  return pr.draft ? 'draft' : 'open';
}

function officePr(pr: RepoPull): OfficePullRequest {
  return { number: pr.number, title: pr.title, state: prState(pr), url: pr.url, author: pr.author ? ghUser(pr.author) : null };
}

/**
 * Where a GitHub issue sits on the board. Rules, first match wins:
 * closed → Done; "blocked" label → Blocked; an open, ready PR closes it → In Review;
 * a draft PR or an "in progress"/"wip" label → In Progress; a "ready" label or an
 * assignee → Ready; otherwise Backlog.
 */
export function columnOfIssue(issue: RepoIssue, pr: RepoPull | null): OfficeColumn {
  if (issue.state === 'closed') return 'done';
  if (has(issue.labels, BLOCKED)) return 'blocked';
  const open = pr?.state === 'open';
  if (open && !pr.draft) return 'in_review';
  if ((open && pr.draft) || has(issue.labels, WIP)) return 'in_progress';
  if (has(issue.labels, READY) || issue.assignees.length > 0) return 'ready';
  return 'backlog';
}

/** Where a pull request that closes no listed issue sits. Closed unmerged PRs are not shown. */
export function columnOfPull(pr: RepoPull): OfficeColumn | null {
  if (pr.merged) return 'done';
  if (pr.state === 'closed') return null;
  if (has(pr.labels, BLOCKED)) return 'blocked';
  return pr.draft ? 'in_progress' : 'in_review';
}

/** The PR most relevant to an issue: open first, then merged, newest first. */
function pullForIssue(pulls: readonly RepoPull[], issue: number): RepoPull | null {
  const linked = pulls.filter((p) => p.closesIssues.includes(issue));
  const rank = (p: RepoPull) => (p.state === 'open' ? 0 : p.merged ? 1 : 2);
  linked.sort((a, b) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt));
  return linked[0] ?? null;
}

function sortCards(cards: OfficeCard[]): { cards: OfficeCard[]; hiddenDone: number } {
  const order = new Map(OFFICE_COLUMNS.map((c, i) => [c, i]));
  cards.sort((a, b) => (order.get(a.column) ?? 0) - (order.get(b.column) ?? 0) || (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  const done = cards.filter((c) => c.column === 'done');
  const hiddenDone = Math.max(0, done.length - DONE_LIMIT);
  if (!hiddenDone) return { cards, hiddenDone };
  const keep = new Set(done.slice(0, DONE_LIMIT));
  return { cards: cards.filter((c) => c.column !== 'done' || keep.has(c)), hiddenDone };
}

/** Board cards for a repository: issues, plus PRs that close none of the listed issues. */
export function repoCards(data: RepoSnapshot): { cards: OfficeCard[]; hiddenDone: number; people: OfficePerson[] } {
  const issueNumbers = new Set(data.issues.map((i) => i.number));
  const cards: OfficeCard[] = [];
  const people = new Map<string, OfficePerson>();
  const meet = (logins: readonly (string | null)[]) => {
    for (const l of logins) if (l && !people.has(l)) people.set(l, ghUser(l));
  };

  for (const issue of data.issues) {
    const pr = pullForIssue(data.pulls, issue.number);
    const column = columnOfIssue(issue, pr);
    if (column !== 'done') meet([...issue.assignees, ...(pr?.state === 'open' && pr.author ? [pr.author] : [])]);
    cards.push({
      id: `issue:${String(issue.number)}`,
      key: `#${String(issue.number)}`,
      title: issue.title,
      column,
      detail: null,
      priority: priorityFromLabels(issue.labels),
      assignees: issue.assignees.map(ghUser),
      pullRequest: pr ? officePr(pr) : null,
      kind: 'issue',
      url: issue.url,
      updatedAt: issue.updatedAt,
      source: 'github',
    });
  }
  for (const pr of data.pulls) {
    if (pr.closesIssues.some((n) => issueNumbers.has(n))) continue;
    const column = columnOfPull(pr);
    if (!column) continue;
    if (column !== 'done') meet([pr.author, ...pr.assignees]);
    cards.push({
      id: `pull:${String(pr.number)}`,
      key: `#${String(pr.number)}`,
      title: pr.title,
      column,
      detail: pr.merged ? 'Merged' : pr.draft ? 'Draft' : null,
      priority: priorityFromLabels(pr.labels),
      assignees: (pr.assignees.length ? pr.assignees : pr.author ? [pr.author] : []).map(ghUser),
      pullRequest: officePr(pr),
      kind: 'pull-request',
      url: pr.url,
      updatedAt: pr.updatedAt,
      source: 'github',
    });
  }
  return { ...sortCards(cards), people: [...people.values()] };
}

const PICK_ORDER: readonly OfficeColumn[] = ['in_progress', 'in_review', 'blocked', 'ready', 'backlog'];

/**
 * A desk for each person GitHub shows on open work. What their tablet says
 * comes only from the cards they are assigned to (or authored, for PRs):
 * the most active one, newest first.
 */
export function githubDesks(projectName: string, cards: readonly OfficeCard[], people: readonly OfficePerson[]): OfficeDesk[] {
  return people.map((person) => {
    const mine = cards.filter((c) => c.column !== 'done' && c.assignees.some((a) => a.id === person.id));
    const card = PICK_ORDER.map((col) => mine.find((c) => c.column === col)).find((c) => c !== undefined) ?? null;
    const behaviour: AgentPresence =
      card?.column === 'in_progress' ? 'working' : card?.column === 'in_review' ? 'awaiting_review' : card?.column === 'blocked' ? 'blocked' : 'idle';
    const pr = card?.pullRequest ?? null;
    const activity = !card
      ? 'No open assignment'
      : card.column === 'in_progress'
        ? pr
          ? `Working on draft PR #${String(pr.number)}`
          : `Working on ${card.key}`
        : card.column === 'in_review'
          ? `Waiting on review of PR #${String(pr?.number ?? 0)}`
          : card.column === 'blocked'
            ? `Blocked on ${card.key}`
            : `Assigned ${card.key}, not started`;
    const others = mine.length - 1;
    return {
      id: `desk:gh:${person.id}`,
      agentId: person.id,
      occupant: 'github-user',
      behaviour,
      tablet: {
        name: person.name,
        role: 'GitHub contributor',
        project: projectName,
        status: behaviour === 'idle' ? 'available' : behaviour,
        statusLabel: card ? PRESENCE_LABEL[behaviour] : 'Available',
        activity: others > 0 ? `${activity} (+${String(others)} more)` : activity,
        task: card ? { key: card.key, title: card.title, url: card.url } : null,
        stage: card ? cardStage(card.column) : null,
        pullRequest: pr,
        source: 'github',
      },
    } satisfies OfficeDesk;
  });
}

const SESSION_PRESENCE: Readonly<Record<LiveSessionState, AgentPresence>> = { working: 'working', waiting: 'idle', quiet: 'idle' };
const SESSION_LABEL: Readonly<Record<LiveSessionState, string>> = { working: 'Working', waiting: 'Your turn', quiet: 'Quiet' };

/**
 * A desk for each of the owner's real sessions in this project's repo. The
 * tablet and monitor say only what the session file said.
 */
export function sessionDesks(
  project: { name: string; slug: string | null },
  feed: LiveFeed | null | undefined,
  board: { readonly pulls: readonly RepoPull[]; readonly cards: readonly OfficeCard[] } = { pulls: [], cards: [] },
): OfficeDesk[] {
  if (!feed || !project.slug) return [];
  return feed.sessions
    .filter((s) => sameRepo(s.meta.repo, project.slug))
    .map((s) => {
      const state = liveSessionState(s, feed.generatedAt);
      const where = s.meta.branch?.split('/').pop() ?? folderName(s.meta.cwd);
      // The session's branch names its pull request, when GitHub has one open for it.
      const pr = s.meta.branch ? board.pulls.find((p) => p.headRef === s.meta.branch && p.state === 'open') : undefined;
      const card = pr ? board.cards.find((c) => c.pullRequest?.number === pr.number) : undefined;
      return {
        id: `desk:cli:${s.meta.id}`,
        agentId: `cli:${s.meta.id}`,
        occupant: 'local-session',
        behaviour: SESSION_PRESENCE[state],
        session: { ...s, state },
        tablet: {
          name: `${CLI_NAME[s.meta.cli]} · ${where}`,
          role: s.meta.model ? `${CLI_NAME[s.meta.cli]} session · ${s.meta.model}` : `${CLI_NAME[s.meta.cli]} session`,
          project: project.name,
          status: state === 'working' ? 'working' : 'available',
          statusLabel: SESSION_LABEL[state],
          activity: liveActivity(s, state),
          task: card ? { key: card.key, title: card.title, url: card.url } : null,
          stage: card ? cardStage(card.column) : null,
          pullRequest: pr ? officePr(pr) : null,
          source: 'local',
        },
      } satisfies OfficeDesk;
    });
}

const ROLE_WORDS = { developer: 'Developer', reviewer: 'Reviewer' } as const;
const TOOL_WORDS = { claude: 'Claude Code', codex: 'Codex' } as const;

/** The task an agent is on now: as its developer, or as the reviewer of a task in review. */
export function agentTask(agent: HiredAgent, tasks: readonly AgentTask[]): AgentTask | null {
  return tasks.find((t) => isActive(t.stage) && (t.assignee === agent.id || (t.stage === 'reviewing' && t.reviewer === agent.id))) ?? null;
}

/**
 * Desks of the agents the owner hired onto this project (RA-05). Everything
 * on the tablet comes from the agent runner and GitHub. When the bridge also
 * follows the agent's CLI session (same branch, same tool), the monitor shows
 * that session's real steps; the session then has no desk of its own.
 */
export function agentDesks(
  project: { name: string; slug: string | null },
  snapshot: AgentsSnapshot | null | undefined,
  feed: LiveFeed | null | undefined,
  board: { readonly pulls: readonly RepoPull[]; readonly cards: readonly OfficeCard[] } = { pulls: [], cards: [] },
): { desks: OfficeDesk[]; claimed: Set<string> } {
  const claimed = new Set<string>();
  if (!snapshot || !project.slug) return { desks: [], claimed };
  const slug = project.slug.toLowerCase();
  const desks = snapshot.agents
    .filter((a) => a.repo === slug)
    .map((agent) => {
      const task = agentTask(agent, snapshot.tasks);
      const reviewing = task?.stage === 'reviewing' && task.reviewer === agent.id;
      const live = task ? feed?.sessions.find((s) => s.meta.branch === task.branch && s.meta.cli === agent.tool && sameRepo(s.meta.repo, slug) && !claimed.has(s.meta.id)) : undefined;
      if (live) claimed.add(live.meta.id);
      const pr = task?.pr ? board.pulls.find((p) => p.number === task.pr) : undefined;
      const card = task?.issue ? board.cards.find((c) => c.kind === 'issue' && c.key === `#${String(task.issue)}`) : undefined;
      const handedBack = snapshot.tasks.find((t) => t.assignee === agent.id && t.stage === 'needs_you');
      const status: TabletStatus = task ? (reviewing ? 'reviewing' : 'working') : handedBack ? 'blocked' : 'available';
      const label = task ? (reviewing ? 'Reviewing' : STAGE_WORDS[task.stage]) : handedBack ? 'Needs you' : 'Available';
      const activity = task
        ? `${task.issue ? `#${String(task.issue)} · ` : ''}${task.title}`
        : handedBack
          ? `Handed back ${handedBack.title}: ${handedBack.reason ?? 'needs you'}`
          : snapshot.stopAll
            ? 'All agents are stopped'
            : 'Free for the next task';
      return {
        id: `desk:agent:${agent.id}`,
        agentId: `agent:${agent.id}`,
        occupant: 'hired-agent',
        behaviour: task ? (reviewing ? 'reviewing' : 'working') : 'idle',
        ...(live ? { session: { ...live, state: liveSessionState(live, feed?.generatedAt ?? snapshot.generatedAt) } } : {}),
        tablet: {
          name: agent.name,
          role: `${ROLE_WORDS[agent.role]} · ${TOOL_WORDS[agent.tool]}${agent.model ? ` (${agent.model})` : ''}`,
          project: project.name,
          status,
          statusLabel: label,
          activity,
          task: task ? (card ? { key: card.key, title: card.title, url: card.url } : { key: task.issue ? `#${String(task.issue)}` : 'Task', title: task.title, url: null }) : null,
          stage: card ? cardStage(card.column) : null,
          pullRequest: pr ? officePr(pr) : null,
          source: 'local',
        },
      } satisfies OfficeDesk;
    });
  return { desks, claimed };
}

function projectSync(repo: RepoRef | null, sync: RepoSync | undefined): ProjectSync {
  if (!repo) return { status: 'no-repo' };
  if (!sync || (sync.status === 'loading' && !sync.data)) return { status: 'loading' };
  if (sync.status === 'error') return { status: 'error', message: sync.message, fetchedAt: sync.data?.fetchedAt ?? null };
  return sync.data ? { status: 'ok', fetchedAt: sync.data.fetchedAt } : { status: 'loading' };
}

function liveProject(project: UserProject, repos: RepoSyncMap, sessions: LiveFeed | null | undefined, agents?: AgentsSnapshot | null): OfficeProject {
  const sync = project.repo ? repos[repoKey(project.repo)] : undefined;
  const data = project.repo ? (sync?.data ?? null) : null;
  const board = data ? repoCards(data) : { cards: [], hiddenDone: 0, people: [] };
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    level: project.floor,
    source: 'github',
    repo: project.repo ? { ...project.repo, slug: repoSlug(project.repo), url: repoUrl(project.repo) } : null,
    sync: projectSync(project.repo, sync),
    cards: board.cards,
    hiddenDone: board.hiddenDone,
    // Hired agents first, then real sessions: they are the ones at work right now.
    desks: (() => {
      const where = { name: project.name, slug: project.repo ? repoSlug(project.repo) : null };
      const links = { pulls: data?.pulls ?? [], cards: board.cards };
      const hired = agentDesks(where, agents, sessions, links);
      const rest = sessions ? { ...sessions, sessions: sessions.sessions.filter((x) => !hired.claimed.has(x.meta.id)) } : sessions;
      return [...hired.desks, ...sessionDesks(where, rest, links), ...githubDesks(project.name, board.cards, board.people)];
    })(),
    people: board.people,
  };
}

// ---------------------------------------------------------------------------
// Simulated (demo) projects

const PRESENCE_LABEL: Readonly<Record<AgentPresence, string>> = {
  working: 'In Progress',
  reviewing: 'Reviewing',
  awaiting_review: 'Awaiting review',
  blocked: 'Blocked',
  idle: 'Available',
};

function taskCard(task: Task, snapshot: WorkflowSnapshot): OfficeCard {
  const placed = columnOfTask(task.column);
  const column = placed.column;
  // A blocked task says where it came from, as the workflow records it.
  const detail = task.blockedFrom ? `from ${COLUMN_LABELS[task.blockedFrom]}` : placed.detail;
  const agent = snapshot.agents.find((a) => a.id === task.assigneeId);
  const pr = snapshot.pullRequests.find((p) => p.id === task.pullRequestId);
  const author = pr ? snapshot.agents.find((a) => a.id === pr.authorId) : undefined;
  return {
    id: task.id,
    key: task.issueKey,
    title: task.title,
    column,
    detail,
    priority: task.priority,
    assignees: agent ? [{ id: agent.id, name: agent.name, kind: 'agent', url: null }] : [],
    pullRequest: pr
      ? {
          number: pr.number,
          title: pr.title,
          state: pr.state,
          url: null,
          author: author ? { id: author.id, name: author.name, kind: 'agent', url: null } : null,
        }
      : null,
    kind: 'task',
    url: null,
    updatedAt: null,
    source: 'simulated',
  };
}

function simulatedTablet(snapshot: WorkflowSnapshot, agentId: string, projectName: string, cards: Map<string, OfficeCard>): OfficeDesk | null {
  const agent = snapshot.agents.find((a) => a.id === agentId);
  if (!agent) return null;
  const input = presenceInputFor(snapshot, agentId);
  const presence = agentPresence(input);
  const card = input.task ? cards.get(input.task.id) ?? null : null;
  const activity =
    presence === 'reviewing'
      ? 'Reviewing a pull request'
      : presence === 'blocked'
        ? 'Waiting for help'
        : presence === 'awaiting_review'
          ? 'Waiting on review'
          : presence === 'working'
            ? (input.session?.transcript.at(-1)?.text ?? 'Working on the task')
            : card
              ? 'Not working on it right now'
              : 'No current assignment';
  return {
    id: `desk:${agent.id}`,
    agentId: agent.id,
    occupant: 'agent',
    behaviour: presence,
    tablet: {
      name: agent.name,
      role: agent.role,
      project: projectName,
      status: presence === 'idle' ? 'available' : presence,
      statusLabel: PRESENCE_LABEL[presence],
      activity,
      task: card ? { key: card.key, title: card.title, url: null } : null,
      stage: card ? cardStage(card.column) : null,
      pullRequest: card?.pullRequest ?? null,
      source: 'simulated',
    },
  };
}

function demoProjects(snapshot: WorkflowSnapshot): OfficeProject[] {
  return snapshot.projects.map((project, i) => {
    const tasks = snapshot.tasks.filter((t) => t.projectId === project.id);
    const all = tasks.map((t) => taskCard(t, snapshot));
    const byId = new Map(all.map((c) => [c.id, c]));
    const { cards, hiddenDone } = sortCards([...all]);
    const desks = snapshot.agents
      .filter((a) => a.projectId === project.id)
      .map((a) => simulatedTablet(snapshot, a.id, project.name, byId))
      .filter((d): d is OfficeDesk => d !== null);
    return {
      id: project.id,
      name: project.name,
      description: project.description,
      level: i + 1,
      source: 'simulated',
      repo: null,
      sync: { status: 'simulated' },
      cards,
      hiddenDone,
      desks,
      people: [],
    } satisfies OfficeProject;
  });
}

// ---------------------------------------------------------------------------

function floorsFor(projects: readonly OfficeProject[]): OfficeFloor[] {
  const top = projects.reduce((m, p) => Math.max(m, p.level), 0);
  const floors: OfficeFloor[] = [{ kind: 'mission-control', level: 0, label: 'Ground · Mission control' }];
  for (let level = 1; level <= top; level += 1) {
    const p = projects.find((x) => x.level === level) ?? null;
    floors.push({ kind: 'project', level, label: `Floor ${String(level)} · ${p ? p.name : 'Vacant'}`, projectId: p?.id ?? null });
  }
  floors.push({ kind: 'rooftop', level: top + 1, label: 'Rooftop' });
  return floors;
}

/** Builds the office view. Pure; see `selectOfficeState` for the cached version. */
export function buildOfficeState({ simulated, projects, repos, sessions, agents }: OfficeInputs): OfficeState {
  const mode: OfficeMode = projects.length > 0 ? 'live' : 'demo';
  const list = mode === 'live' ? byFloor(projects).map((p) => liveProject(p, repos, sessions, agents)) : demoProjects(simulated);
  return { mode, floors: floorsFor(list), projects: list };
}

let last: { inputs: OfficeInputs; state: OfficeState } | null = null;

/** Same as `buildOfficeState`, but returns the same object while the inputs are the same objects. */
export function selectOfficeState(inputs: OfficeInputs): OfficeState {
  if (
    last?.inputs.simulated === inputs.simulated &&
    last.inputs.projects === inputs.projects &&
    last.inputs.repos === inputs.repos &&
    last.inputs.sessions === inputs.sessions &&
    last.inputs.agents === inputs.agents
  ) {
    return last.state;
  }
  const state = buildOfficeState(inputs);
  last = { inputs, state };
  return state;
}

// Small lookups the 3D views need.

export function projectOnFloor(state: OfficeState, level: number): OfficeProject | null {
  return state.projects.find((p) => p.level === level) ?? null;
}

export function deskById(state: OfficeState, deskId: string): { project: OfficeProject; desk: OfficeDesk } | null {
  for (const project of state.projects) {
    const desk = project.desks.find((d) => d.id === deskId);
    if (desk) return { project, desk };
  }
  return null;
}

export function cardsInColumn(project: OfficeProject, column: OfficeColumn): OfficeCard[] {
  return project.cards.filter((c) => c.column === column);
}
