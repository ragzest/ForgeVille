/**
 * What the office knows about one connected GitHub repository: its issues and
 * pull requests as GitHub reported them, plus how the last sync went.
 * Filled in by the GitHub sync; read by `officeState.ts`. Nothing here is
 * invented: every field comes from GitHub or is left out.
 */

export interface RepoIssue {
  readonly number: number;
  readonly title: string;
  readonly state: 'open' | 'closed';
  readonly labels: readonly string[];
  /** GitHub logins. */
  readonly assignees: readonly string[];
  readonly author: string | null;
  readonly url: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly closedAt: string | null;
}

export interface RepoPull {
  readonly number: number;
  readonly title: string;
  readonly state: 'open' | 'closed';
  readonly merged: boolean;
  readonly draft: boolean;
  readonly labels: readonly string[];
  readonly assignees: readonly string[];
  readonly author: string | null;
  readonly requestedReviewers: readonly string[];
  /** Issue numbers the PR says it closes ("Closes #12", "fixes #3"). */
  readonly closesIssues: readonly number[];
  readonly headRef: string;
  readonly baseRef: string;
  readonly url: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly mergedAt: string | null;
}

export interface RepoSnapshot {
  readonly issues: readonly RepoIssue[];
  readonly pulls: readonly RepoPull[];
  /** When GitHub last answered, ISO time. */
  readonly fetchedAt: string;
}

/** Sync state of one repository. `data` keeps the last good answer through later errors. */
export type RepoSync =
  | { readonly status: 'loading'; readonly data: RepoSnapshot | null }
  | { readonly status: 'ok'; readonly data: RepoSnapshot }
  | { readonly status: 'error'; readonly data: RepoSnapshot | null; readonly message: string };

/** Keyed by lower-case `owner/name`. */
export type RepoSyncMap = Readonly<Record<string, RepoSync | undefined>>;

export function repoKey(repo: { owner: string; name: string }): string {
  return `${repo.owner}/${repo.name}`.toLowerCase();
}

const CLOSES = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)\b/gi;

/** Issue numbers a PR body closes, using GitHub's closing keywords. */
export function closingIssues(body: string | null | undefined): number[] {
  if (!body) return [];
  const found = new Set<number>();
  for (const m of body.matchAll(CLOSES)) found.add(Number(m[1]));
  return [...found];
}
