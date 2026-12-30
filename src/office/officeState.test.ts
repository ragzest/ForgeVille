import { describe, expect, it } from 'vitest';
import { SCENARIO_IDS, presenceOf } from '../domain/index.ts';
import { buildScenario } from '../services/mock/index.ts';
import {
  buildOfficeState,
  columnOfIssue,
  columnOfPull,
  DONE_LIMIT,
  priorityFromLabels,
  githubDesks,
  repoCards,
  selectOfficeState,
  type OfficeInputs,
} from './officeState.ts';
import type { LiveFeed, LiveSessionWire } from '../live/store.ts';
import type { AgentsSnapshot } from '../agents/api.ts';
import { DEFAULT_LIMITS } from '../agents/limits.ts';
import { newTask } from '../agents/machine.ts';
import type { AgentTask } from '../agents/types.ts';
import type { LiveStep } from '../live/types.ts';
import type { UserProject } from './projects.ts';
import { closingIssues, type RepoIssue, type RepoPull, type RepoSnapshot } from './repoData.ts';

const issue = (n: number, over: Partial<RepoIssue> = {}): RepoIssue => ({
  number: n,
  title: `Issue ${String(n)}`,
  state: 'open',
  labels: [],
  assignees: [],
  author: 'alice',
  url: `https://github.com/acme/portal/issues/${String(n)}`,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: `2026-12-${String(10 + (n % 18)).padStart(2, '0')}T00:00:00Z`,
  closedAt: null,
  ...over,
});

const pull = (n: number, over: Partial<RepoPull> = {}): RepoPull => ({
  number: n,
  title: `PR ${String(n)}`,
  state: 'open',
  merged: false,
  draft: false,
  labels: [],
  assignees: [],
  author: 'bob',
  requestedReviewers: [],
  closesIssues: [],
  headRef: `feature-${String(n)}`,
  baseRef: 'main',
  url: `https://github.com/acme/portal/pull/${String(n)}`,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-20T00:00:00Z',
  mergedAt: null,
  ...over,
});

const userProject = (over: Partial<UserProject> = {}): UserProject => ({
  id: 'p1',
  name: 'Customer Portal',
  description: 'Self-service portal',
  repo: { owner: 'acme', name: 'portal' },
  floor: 1,
  createdAt: '2026-12-29T09:00:00.000Z',
  ...over,
});

const data = (issues: RepoIssue[], pulls: RepoPull[] = []): RepoSnapshot => ({ issues, pulls, fetchedAt: '2026-12-29T10:00:00Z' });

describe('demo mode', () => {
  it.each(SCENARIO_IDS)('mirrors the simulated scenario %s', (id) => {
    const simulated = buildScenario(id);
    const office = buildOfficeState({ simulated, projects: [], repos: {} });
    expect(office.mode).toBe('demo');
    expect(office.projects).toHaveLength(simulated.projects.length);
    expect(office.floors[0]).toMatchObject({ kind: 'mission-control', level: 0 });
    expect(office.floors.at(-1)).toMatchObject({ kind: 'rooftop', level: simulated.projects.length + 1 });

    for (const p of office.projects) {
      expect(p.source).toBe('simulated');
      expect(p.sync).toEqual({ status: 'simulated' });
      // Every task shows up once and every agent has a desk.
      expect(p.cards.length).toBe(simulated.tasks.filter((t) => t.projectId === p.id).length);
      expect(p.desks.map((d) => d.agentId).sort()).toEqual(simulated.agents.filter((a) => a.projectId === p.id).map((a) => a.id).sort());
      for (const desk of p.desks) {
        // Tablets agree with the presence the rest of the app shows.
        expect(desk.behaviour).toBe(presenceOf(simulated, desk.agentId));
        expect(desk.tablet.source).toBe('simulated');
        expect(desk.tablet.project).toBe(p.name);
      }
    }
  });

  it('maps QA into In Review and merged into Done', () => {
    for (const id of SCENARIO_IDS) {
      const simulated = buildScenario(id);
      const cards = new Map(buildOfficeState({ simulated, projects: [], repos: {} }).projects.flatMap((p) => p.cards).map((c) => [c.id, c]));
      for (const task of simulated.tasks) {
        const card = cards.get(task.id);
        if (task.column === 'qa') expect(card).toMatchObject({ column: 'in_review', detail: 'QA' });
        else if (task.column === 'merged') expect(card).toMatchObject({ column: 'done', detail: 'Merged' });
        else if (card) expect(card.column).toBe(task.column);
      }
    }
  });

  it('shows an idle agent with no task as available with no assignment', () => {
    const simulated = buildScenario('feature-in-progress');
    const office = buildOfficeState({ simulated, projects: [], repos: {} });
    for (const desk of office.projects.flatMap((p) => p.desks)) {
      if (desk.tablet.task === null) {
        expect(desk.tablet.activity).toBe(desk.behaviour === 'idle' ? 'No current assignment' : desk.tablet.activity);
        expect(desk.tablet.stage).toBeNull();
      }
    }
  });
});

describe('live mode', () => {
  const simulated = buildScenario('feature-in-progress');

  it('shows only the user projects, never simulated data', () => {
    const office = buildOfficeState({ simulated, projects: [userProject()], repos: {} });
    expect(office.mode).toBe('live');
    expect(office.projects.map((p) => p.name)).toEqual(['Customer Portal']);
    expect(office.projects[0]).toMatchObject({ source: 'github', desks: [], cards: [], sync: { status: 'loading' } });
    expect(office.projects.flatMap((p) => p.desks).every((d) => d.occupant === 'github-user')).toBe(true);
    expect(office.projects[0]?.repo).toMatchObject({ slug: 'acme/portal', url: 'https://github.com/acme/portal' });
  });

  it('is neutral without a repo', () => {
    const office = buildOfficeState({ simulated, projects: [userProject({ repo: null })], repos: {} });
    expect(office.projects[0]).toMatchObject({ sync: { status: 'no-repo' }, cards: [], people: [] });
  });

  it('keeps vacant floors where projects were removed', () => {
    const office = buildOfficeState({
      simulated,
      projects: [userProject({ id: 'a', name: 'A', floor: 3 }), userProject({ id: 'b', name: 'B', floor: 1, repo: null })],
      repos: {},
    });
    expect(office.floors.map((f) => f.label)).toEqual([
      'Ground · Mission control',
      'Floor 1 · B',
      'Floor 2 · Vacant',
      'Floor 3 · A',
      'Rooftop',
    ]);
    expect(office.floors.at(-1)?.level).toBe(4);
  });

  it('reads cards from the synced repository, and keeps them through an error', () => {
    const synced = data([issue(1)]);
    const ok = buildOfficeState({ simulated, projects: [userProject()], repos: { 'acme/portal': { status: 'ok', data: synced } } });
    expect(ok.projects[0]?.sync).toEqual({ status: 'ok', fetchedAt: synced.fetchedAt });
    expect(ok.projects[0]?.cards.map((c) => c.key)).toEqual(['#1']);

    const failed = buildOfficeState({
      simulated,
      projects: [userProject()],
      repos: { 'acme/portal': { status: 'error', data: synced, message: 'Rate limited' } },
    });
    expect(failed.projects[0]?.sync).toEqual({ status: 'error', message: 'Rate limited', fetchedAt: synced.fetchedAt });
    expect(failed.projects[0]?.cards).toHaveLength(1);
  });

  it('is cached while the inputs are the same objects', () => {
    const inputs: OfficeInputs = { simulated, projects: [userProject()], repos: {} };
    expect(selectOfficeState(inputs)).toBe(selectOfficeState({ ...inputs }));
    expect(selectOfficeState(inputs)).not.toBe(selectOfficeState({ ...inputs, repos: {} }));
  });
});

describe('GitHub board rules', () => {
  it('places issues by state, labels, linked PR and assignee', () => {
    expect(columnOfIssue(issue(1, { state: 'closed' }), null)).toBe('done');
    expect(columnOfIssue(issue(1, { labels: ['blocked'] }), pull(2, { closesIssues: [1] }))).toBe('blocked');
    expect(columnOfIssue(issue(1), pull(2, { closesIssues: [1] }))).toBe('in_review');
    expect(columnOfIssue(issue(1), pull(2, { draft: true }))).toBe('in_progress');
    expect(columnOfIssue(issue(1, { labels: ['status: in progress'] }), null)).toBe('in_progress');
    expect(columnOfIssue(issue(1, { labels: ['Ready'] }), null)).toBe('ready');
    expect(columnOfIssue(issue(1, { assignees: ['carol'] }), null)).toBe('ready');
    expect(columnOfIssue(issue(1), null)).toBe('backlog');
  });

  it('places stand-alone pull requests and drops abandoned ones', () => {
    expect(columnOfPull(pull(1, { merged: true, state: 'closed' }))).toBe('done');
    expect(columnOfPull(pull(1, { state: 'closed' }))).toBeNull();
    expect(columnOfPull(pull(1, { draft: true }))).toBe('in_progress');
    expect(columnOfPull(pull(1))).toBe('in_review');
    expect(columnOfPull(pull(1, { labels: ['blocked'] }))).toBe('blocked');
  });

  it('reads priority only from labels', () => {
    expect(priorityFromLabels(['bug', 'priority: high'])).toBe('high');
    expect(priorityFromLabels(['P0'])).toBe('urgent');
    expect(priorityFromLabels(['prio/low'])).toBe('low');
    expect(priorityFromLabels(['bug'])).toBeNull();
  });

  it('links a PR to the issue it closes instead of showing it twice', () => {
    const board = repoCards(data([issue(1, { assignees: ['carol'] }), issue(2)], [pull(10, { closesIssues: [1] }), pull(11)]));
    expect(board.cards.map((c) => [c.key, c.column, c.pullRequest?.number ?? null])).toEqual([
      ['#2', 'backlog', null],
      ['#11', 'in_review', 11],
      ['#1', 'in_review', 10],
    ]);
    expect(board.people.map((p) => p.id).sort()).toEqual(['bob', 'carol']);
    expect(board.cards.every((c) => c.source === 'github' && c.url?.startsWith('https://github.com/'))).toBe(true);
  });

  it('keeps only the newest Done cards', () => {
    const closed = Array.from({ length: DONE_LIMIT + 5 }, (_, i) => issue(i + 1, { state: 'closed' }));
    const board = repoCards(data(closed));
    expect(board.cards).toHaveLength(DONE_LIMIT);
    expect(board.hiddenDone).toBe(5);
  });

  it('gives each person on open work a desk whose tablet shows their most active card', () => {
    const board = repoCards(
      data(
        [issue(1, { assignees: ['carol'] }), issue(2, { assignees: ['carol'], labels: ['wip'] }), issue(3, { assignees: ['dan'], labels: ['blocked'] })],
        [pull(10, { author: 'erin' })],
      ),
    );
    const desks = githubDesks('Portal', board.cards, board.people);
    const byName = Object.fromEntries(desks.map((d) => [d.agentId, d]));
    expect(byName.carol).toMatchObject({
      id: 'desk:gh:carol',
      occupant: 'github-user',
      behaviour: 'working',
      tablet: { status: 'working', statusLabel: 'In Progress', activity: 'Working on #2 (+1 more)', task: { key: '#2' }, stage: { step: 3 }, source: 'github', project: 'Portal' },
    });
    expect(byName.dan).toMatchObject({ behaviour: 'blocked', tablet: { activity: 'Blocked on #3', stage: null } });
    expect(byName.erin).toMatchObject({ behaviour: 'awaiting_review', tablet: { activity: 'Waiting on review of PR #10' } });
  });

  it('shows a person whose work all closed as available with no assignment', () => {
    const desks = githubDesks('Portal', [], [{ id: 'zoe', name: 'zoe', kind: 'github-user', url: null }]);
    expect(desks[0]?.tablet).toMatchObject({ status: 'available', activity: 'No open assignment', task: null });
  });

  it('finds closing keywords in PR bodies', () => {
    expect(closingIssues('Closes #12 and fixes: #3. Refs #4. resolved #12')).toEqual([12, 3]);
    expect(closingIssues(null)).toEqual([]);
  });
});

describe('real coding sessions (LS-03)', () => {
  const simulated = buildScenario('feature-in-progress');
  const step = (at: string, kind: LiveStep['kind'], text: string): LiveStep => ({ at, kind, text });
  const feed = (sessions: LiveSessionWire[]): LiveFeed => ({ version: 1, generatedAt: '2026-12-30T05:10:00.000Z', sessions });
  const session = (id: string, repo: string | null, lastActivityAt: string, steps: LiveStep[], branch: string | null = 'fix-login'): LiveSessionWire => ({
    meta: { id, cli: 'claude', cwd: '~/code/portal', branch, model: 'claude-opus-5-5', repo, cliVersion: '2.1.0' },
    lastActivityAt,
    steps,
  });

  it('seats each session at a desk on its repo’s floor, first, saying only what it did', () => {
    const sessions = feed([
      session('s1', 'ACME/portal', '2026-12-30T05:09:55.000Z', [step('2026-12-30T05:09:55.000Z', 'command', 'npm test')]),
      session('s2', 'acme/other', '2026-12-30T05:09:55.000Z', []),
      session('s3', null, '2026-12-30T05:09:55.000Z', []),
    ]);
    const synced = data([issue(1, { assignees: ['alice'] })], [pull(7, { headRef: 'fix-login', draft: false })]);
    const office = buildOfficeState({ simulated, projects: [userProject()], repos: { 'acme/portal': { status: 'ok', data: synced } }, sessions });
    const desks = office.projects[0]?.desks ?? [];
    expect(desks.map((d) => [d.id, d.occupant])).toEqual([
      ['desk:cli:s1', 'local-session'],
      ['desk:gh:alice', 'github-user'],
      ['desk:gh:bob', 'github-user'],
    ]);
    expect(desks[0]?.tablet).toMatchObject({
      name: 'Claude Code · fix-login',
      role: 'Claude Code session · claude-opus-5-5',
      statusLabel: 'Working',
      activity: 'Running npm test',
      pullRequest: { number: 7, state: 'open' },
      task: { key: '#7' },
      source: 'local',
    });
    expect(desks[0]?.session?.state).toBe('working');
    expect(desks[0]?.behaviour).toBe('working');
  });

  it('shows no sessions in demo mode, and none without a feed', () => {
    const sessions = feed([session('s1', 'acme/portal', '2026-12-30T05:09:55.000Z', [])]);
    expect(buildOfficeState({ simulated, projects: [], repos: {}, sessions }).projects.flatMap((p) => p.desks).some((d) => d.occupant === 'local-session')).toBe(false);
    expect(buildOfficeState({ simulated, projects: [userProject()], repos: {}, sessions: null }).projects[0]?.desks).toEqual([]);
  });

  it('a session waiting on the owner says so', () => {
    const sessions = feed([session('s1', 'acme/portal', '2026-12-30T05:08:00.000Z', [step('2026-12-30T05:08:00.000Z', 'reply', 'Done, tests pass.')], null)]);
    const desk = buildOfficeState({ simulated, projects: [userProject()], repos: {}, sessions }).projects[0]?.desks[0];
    expect(desk?.tablet).toMatchObject({ name: 'Claude Code · portal', statusLabel: 'Your turn', activity: 'Waiting for you', pullRequest: null });
    expect(desk?.behaviour).toBe('idle');
  });

  it('recomputes when the feed changes', () => {
    const inputs: OfficeInputs = { simulated, projects: [userProject()], repos: {}, sessions: null };
    expect(selectOfficeState(inputs)).not.toBe(selectOfficeState({ ...inputs, sessions: feed([]) }));
  });
});

describe('hired agents at desks (RA-05)', () => {
  const simulated = buildScenario('feature-in-progress');
  const at = '2026-12-30T07:00:00.000Z';
  const hire = (id: string, name: string, role: 'developer' | 'reviewer', tool: 'claude' | 'codex', repo = 'acme/portal') => ({ id, name, role, tool, model: null, repo, hiredAt: at, hiredBy: 'owner' as const });
  const snap = (tasks: AgentsSnapshot['tasks']): AgentsSnapshot => ({
    version: 1,
    generatedAt: at,
    agents: [hire('a1', 'Ada', 'developer', 'claude'), hire('r1', 'Rex', 'reviewer', 'codex'), hire('x1', 'Xi', 'developer', 'claude', 'acme/other')],
    tasks,
    projects: [{ repo: 'acme/portal', allowed: true, testCommand: null }],
    limits: DEFAULT_LIMITS,
    stopAll: false,
    usage: { running: 0, startedToday: 0, costUsdToday: 0 },
  });
  const task = (stage: AgentTask['stage'], extra: Partial<AgentTask> = {}): AgentTask => ({ ...newTask({ id: 'task-1', repo: 'acme/portal', title: 'Add a footer', issue: 1, now: at }), stage, assignee: 'a1', ...extra });

  it('seats every agent hired onto the floor first, free ones as available', () => {
    const desks = buildOfficeState({ simulated, projects: [userProject()], repos: {}, agents: snap([]) }).projects[0]?.desks ?? [];
    expect(desks.map((d) => [d.id, d.agentId, d.occupant, d.behaviour])).toEqual([
      ['desk:agent:a1', 'agent:a1', 'hired-agent', 'idle'],
      ['desk:agent:r1', 'agent:r1', 'hired-agent', 'idle'],
    ]);
    expect(desks[0]?.tablet).toMatchObject({ name: 'Ada', role: 'Developer · Claude Code', statusLabel: 'Available', activity: 'Free for the next task', task: null });
    expect(desks[1]?.tablet.role).toBe('Reviewer · Codex');
  });

  it('shows the developer coding and the reviewer reviewing, with the issue and pull request', () => {
    const synced = data([issue(1, { assignees: [] })], [pull(7, { headRef: 'agent/task-1', draft: false })]);
    const repos = { 'acme/portal': { status: 'ok' as const, data: synced } };
    const coding = buildOfficeState({ simulated, projects: [userProject()], repos, agents: snap([task('coding')]) }).projects[0]?.desks ?? [];
    expect(coding[0]?.tablet).toMatchObject({ status: 'working', statusLabel: 'Coding', activity: '#1 · Add a footer', task: { key: '#1' } });
    expect(coding[0]?.behaviour).toBe('working');
    const review = buildOfficeState({ simulated, projects: [userProject()], repos, agents: snap([task('reviewing', { pr: 7, reviewer: 'r1' })]) }).projects[0]?.desks ?? [];
    expect(review[0]?.tablet).toMatchObject({ statusLabel: 'In review by an agent', pullRequest: { number: 7 } });
    expect(review[1]?.tablet).toMatchObject({ status: 'reviewing', statusLabel: 'Reviewing' });
    expect(review[1]?.behaviour).toBe('reviewing');
  });

  it('a task handed back shows on its developer’s tablet', () => {
    const desk = buildOfficeState({ simulated, projects: [userProject()], repos: {}, agents: snap([task('needs_you', { reason: 'Tests still fail after 2 tries' })]) }).projects[0]?.desks[0];
    expect(desk?.tablet).toMatchObject({ status: 'blocked', statusLabel: 'Needs you', activity: 'Handed back Add a footer: Tests still fail after 2 tries' });
  });

  it('puts the agent’s own CLI session on its monitor instead of a second desk', () => {
    const sessions: LiveFeed = {
      version: 1,
      generatedAt: at,
      sessions: [{ meta: { id: 's1', cli: 'claude', cwd: '~/.forgeville/work/acme/portal/task-1', branch: 'agent/task-1', model: null, repo: 'acme/portal', cliVersion: '2.1.0' }, lastActivityAt: at, steps: [] }],
    };
    const desks = buildOfficeState({ simulated, projects: [userProject()], repos: {}, sessions, agents: snap([task('coding')]) }).projects[0]?.desks ?? [];
    expect(desks.map((d) => d.id)).toEqual(['desk:agent:a1', 'desk:agent:r1']);
    expect(desks[0]?.session?.meta.id).toBe('s1');
  });

  it('no agents in demo mode, and recomputes when the runner changes', () => {
    expect(buildOfficeState({ simulated, projects: [], repos: {}, agents: snap([]) }).projects.flatMap((p) => p.desks).some((d) => d.occupant === 'hired-agent')).toBe(false);
    const inputs: OfficeInputs = { simulated, projects: [userProject()], repos: {}, agents: null };
    expect(selectOfficeState(inputs)).not.toBe(selectOfficeState({ ...inputs, agents: snap([]) }));
  });
});
