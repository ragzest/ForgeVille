import type { UserProject } from '../../office/projects.ts';
import type { RepoSnapshot, RepoSyncMap } from '../../office/repoData.ts';

/** A connected project with a small GitHub repo, for board tests and screenshots. */
export const LIVE_PROJECT: UserProject = {
  id: 'proj-portal',
  name: 'Customer Portal',
  description: 'Self-service portal',
  repo: { owner: 'acme', name: 'portal' },
  floor: 1,
  createdAt: '2026-12-29T09:00:00Z',
};

const at = (h: number) => `2026-12-29T0${String(h)}:00:00Z`;
const issue = (number: number, title: string, extra: Partial<RepoSnapshot['issues'][number]> = {}) => ({
  number,
  title,
  state: 'open' as const,
  labels: [],
  assignees: [],
  author: 'sam',
  url: `https://github.com/acme/portal/issues/${String(number)}`,
  createdAt: at(1),
  updatedAt: at(2),
  closedAt: null,
  ...extra,
});
const pull = (number: number, title: string, extra: Partial<RepoSnapshot['pulls'][number]> = {}) => ({
  number,
  title,
  state: 'open' as const,
  merged: false,
  draft: false,
  labels: [],
  assignees: [],
  author: 'riya',
  requestedReviewers: [],
  closesIssues: [],
  headRef: `feature-${String(number)}`,
  baseRef: 'main',
  url: `https://github.com/acme/portal/pull/${String(number)}`,
  createdAt: at(1),
  updatedAt: at(3),
  mergedAt: null,
  ...extra,
});

export const LIVE_REPO: RepoSnapshot = {
  fetchedAt: '2026-12-29T09:30:00Z',
  issues: [
    issue(1, 'Implement authentication UI', { assignees: ['riya'], labels: ['priority: high'] }),
    issue(2, 'Password reset email', { labels: ['blocked'], assignees: ['tom'] }),
    issue(3, 'Audit log export'),
    issue(4, 'Set up CI', { state: 'closed', closedAt: at(4), assignees: ['sam'] }),
    issue(5, 'Profile page', { labels: ['ready', 'P0'] }),
  ],
  pulls: [
    pull(10, 'Auth UI: login and sign-up forms', { closesIssues: [1] }),
    pull(11, 'Bump dependencies', { draft: true, author: 'dependabot' }),
  ],
};

export const LIVE_REPOS: RepoSyncMap = { 'acme/portal': { status: 'ok', data: LIVE_REPO } };
