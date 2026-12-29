import { describe, expect, it } from 'vitest';
import { buildScenario } from '../services/mock/index.ts';
import { buildOfficeState, DONE_LIMIT } from './officeState.ts';
import { portfolio } from './portfolio.ts';
import type { UserProject } from './projects.ts';
import type { RepoIssue } from './repoData.ts';

const simulated = buildScenario('agent-blocked');
const project = (over: Partial<UserProject>): UserProject => ({ id: 'p1', name: 'Portal', description: '', repo: { owner: 'acme', name: 'portal' }, floor: 1, createdAt: '', ...over });
const issue = (n: number, over: Partial<RepoIssue> = {}): RepoIssue => ({ number: n, title: `#${String(n)}`, state: 'open', labels: [], assignees: [], author: null, url: '', createdAt: '', updatedAt: '', closedAt: null, ...over });

describe('portfolio', () => {
  it('counts every simulated task in demo mode and flags blocked work', () => {
    const p = portfolio(buildOfficeState({ simulated, projects: [], repos: {} }));
    expect(p.mode).toBe('demo');
    const total = Object.values({ ...p.totals, openPullRequests: 0, projects: 0 }).reduce((a, b) => a + b, 0);
    expect(total).toBe(simulated.tasks.length);
    expect(p.totals.blocked).toBeGreaterThan(0);
    expect(p.rows.some((r) => r.attention?.endsWith('blocked'))).toBe(true);
  });

  it('counts hidden Done cards and shows sync errors as needing attention', () => {
    const issues = [...Array.from({ length: DONE_LIMIT + 3 }, (_, i) => issue(i + 1, { state: 'closed' })), issue(100, { labels: ['blocked'] }), issue(101)];
    const office = buildOfficeState({
      simulated,
      projects: [project({}), project({ id: 'p2', name: 'Billing', floor: 2, repo: { owner: 'acme', name: 'billing' } }), project({ id: 'p3', name: 'Docs', floor: 3, repo: null })],
      repos: {
        'acme/portal': { status: 'ok', data: { issues, pulls: [], fetchedAt: 'now' } },
        'acme/billing': { status: 'error', data: null, message: "GitHub can't find acme/billing." },
      },
    });
    const p = portfolio(office);
    expect(p.rows.map((r) => [r.name, r.counts.done, r.counts.blocked, r.counts.backlog, r.attention])).toEqual([
      ['Portal', DONE_LIMIT + 3, 1, 1, '1 blocked'],
      ['Billing', 0, 0, 0, "GitHub can't find acme/billing."],
      ['Docs', 0, 0, 0, null],
    ]);
    expect(p.totals).toMatchObject({ projects: 3, done: DONE_LIMIT + 3, blocked: 1 });
    expect(portfolio(office)).toBe(p);
  });
});
