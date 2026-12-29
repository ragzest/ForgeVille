import { closingIssues, type RepoIssue, type RepoPull, type RepoSnapshot } from '../../office/repoData.ts';
import type { RepoRef } from '../../office/projects.ts';

/**
 * Reads a repository's issues and pull requests from GitHub's REST API,
 * straight from the browser. Public repositories need no token. A token, if
 * the user gives one, stays in their browser and is sent only to
 * api.github.com.
 *
 * Read-only: this never writes to GitHub.
 */

export const GITHUB_API = 'https://api.github.com';
/** Newest-updated items fetched per list. One page keeps the request count low. */
export const PAGE_SIZE = 100;

export type FetchLike = (input: string, init?: { headers?: Record<string, string>; signal?: AbortSignal | undefined }) => Promise<Response>;

export interface RateLimit {
  readonly remaining: number | null;
  /** When the limit resets, epoch ms. */
  readonly resetAt: number | null;
}

/** ETags and last answers, so unchanged lists come back as cheap 304s. */
export interface RepoCache {
  readonly issues?: { readonly etag: string; readonly items: readonly RepoIssue[] };
  readonly pulls?: { readonly etag: string; readonly items: readonly RepoPull[] };
}

export type FetchRepoResult =
  | { readonly ok: true; readonly data: RepoSnapshot; readonly cache: RepoCache; readonly rate: RateLimit }
  | { readonly ok: false; readonly message: string; readonly kind: GitHubErrorKind; readonly rate: RateLimit };

export type GitHubErrorKind = 'not-found' | 'unauthorized' | 'rate-limited' | 'network' | 'server';

export interface FetchRepoOptions {
  readonly token?: string | null | undefined;
  readonly cache?: RepoCache | undefined;
  readonly fetch?: FetchLike | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly now?: (() => Date) | undefined;
}

// ---------------------------------------------------------------------------
// Mapping GitHub JSON. Only fields we use; anything missing becomes a safe default.

interface GhUser {
  login?: string;
}
interface GhLabel {
  name?: string;
}
interface GhIssue {
  number: number;
  title?: string;
  state?: string;
  labels?: (GhLabel | string)[];
  assignees?: GhUser[] | null;
  user?: GhUser | null;
  html_url?: string;
  created_at?: string;
  updated_at?: string;
  closed_at?: string | null;
  pull_request?: unknown;
}
interface GhPull {
  number: number;
  title?: string;
  state?: string;
  draft?: boolean;
  merged_at?: string | null;
  labels?: GhLabel[];
  assignees?: GhUser[] | null;
  user?: GhUser | null;
  requested_reviewers?: GhUser[] | null;
  body?: string | null;
  head?: { ref?: string };
  base?: { ref?: string };
  html_url?: string;
  created_at?: string;
  updated_at?: string;
}

const logins = (users: GhUser[] | null | undefined): string[] => (users ?? []).flatMap((u) => (u.login ? [u.login] : []));
const labelNames = (labels: (GhLabel | string)[] | undefined): string[] =>
  (labels ?? []).flatMap((l) => (typeof l === 'string' ? [l] : l.name ? [l.name] : []));

export function toIssue(raw: GhIssue): RepoIssue {
  return {
    number: raw.number,
    title: raw.title ?? '',
    state: raw.state === 'closed' ? 'closed' : 'open',
    labels: labelNames(raw.labels),
    assignees: logins(raw.assignees),
    author: raw.user?.login ?? null,
    url: raw.html_url ?? '',
    createdAt: raw.created_at ?? '',
    updatedAt: raw.updated_at ?? '',
    closedAt: raw.closed_at ?? null,
  };
}

export function toPull(raw: GhPull): RepoPull {
  return {
    number: raw.number,
    title: raw.title ?? '',
    state: raw.state === 'closed' ? 'closed' : 'open',
    merged: !!raw.merged_at,
    draft: !!raw.draft,
    labels: labelNames(raw.labels),
    assignees: logins(raw.assignees),
    author: raw.user?.login ?? null,
    requestedReviewers: logins(raw.requested_reviewers),
    closesIssues: closingIssues(raw.body),
    headRef: raw.head?.ref ?? '',
    baseRef: raw.base?.ref ?? '',
    url: raw.html_url ?? '',
    createdAt: raw.created_at ?? '',
    updatedAt: raw.updated_at ?? '',
    mergedAt: raw.merged_at ?? null,
  };
}

// ---------------------------------------------------------------------------

function rateOf(res: Response): RateLimit {
  const remaining = res.headers.get('x-ratelimit-remaining');
  const reset = res.headers.get('x-ratelimit-reset');
  return {
    remaining: remaining === null ? null : Number(remaining),
    resetAt: reset === null ? null : Number(reset) * 1000,
  };
}

function lowest(a: RateLimit, b: RateLimit): RateLimit {
  if (a.remaining === null) return b;
  if (b.remaining === null) return a;
  return a.remaining <= b.remaining ? a : b;
}

function failure(res: Response, slug: string, hasToken: boolean, now: Date): { message: string; kind: GitHubErrorKind } {
  const rate = rateOf(res);
  if ((res.status === 403 || res.status === 429) && (rate.remaining === 0 || res.status === 429)) {
    const at = rate.resetAt ? new Date(rate.resetAt) : null;
    const mins = at ? Math.max(1, Math.ceil((at.getTime() - now.getTime()) / 60_000)) : null;
    return {
      kind: 'rate-limited',
      message: `GitHub's hourly limit is used up${mins ? `; it resets in about ${String(mins)} min` : ''}.${hasToken ? '' : ' Adding a token raises it.'}`,
    };
  }
  if (res.status === 401) return { kind: 'unauthorized', message: 'GitHub refused the token. Check it or remove it.' };
  if (res.status === 404 || res.status === 403) {
    return {
      kind: 'not-found',
      message: hasToken
        ? `GitHub can't find ${slug}, or the token can't read it.`
        : `GitHub can't find ${slug}. If it is private, add a token that can read it.`,
    };
  }
  return { kind: 'server', message: `GitHub answered ${String(res.status)}. Trying again shortly.` };
}

/** Fetches issues and pull requests (100 most recently updated of each). */
export async function fetchRepo(repo: RepoRef, options: FetchRepoOptions = {}): Promise<FetchRepoResult> {
  const doFetch: FetchLike = options.fetch ?? ((input, init) => globalThis.fetch(input, { headers: init?.headers ?? {}, signal: init?.signal ?? null }));
  const now = options.now ?? (() => new Date());
  const slug = `${repo.owner}/${repo.name}`;
  const base = `${GITHUB_API}/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`;
  const query = `state=all&sort=updated&direction=desc&per_page=${String(PAGE_SIZE)}`;
  const headers = (etag: string | undefined): Record<string, string> => ({
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    ...(etag ? { 'If-None-Match': etag } : {}),
  });

  let issuesRes: Response;
  let pullsRes: Response;
  try {
    [issuesRes, pullsRes] = await Promise.all([
      doFetch(`${base}/issues?${query}`, { headers: headers(options.cache?.issues?.etag), signal: options.signal }),
      doFetch(`${base}/pulls?${query}`, { headers: headers(options.cache?.pulls?.etag), signal: options.signal }),
    ]);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return { ok: false, kind: 'network', message: "Can't reach GitHub. Check the connection.", rate: { remaining: null, resetAt: null } };
  }
  const rate = lowest(rateOf(issuesRes), rateOf(pullsRes));

  for (const res of [issuesRes, pullsRes]) {
    if (res.status !== 304 && !res.ok) return { ok: false, ...failure(res, slug, !!options.token, now()), rate };
  }

  let issues = options.cache?.issues;
  if (issuesRes.status !== 304 || !issues) {
    const raw = (await issuesRes.json()) as GhIssue[];
    // The issues list includes pull requests; those come from the pulls list instead.
    issues = { etag: issuesRes.headers.get('etag') ?? '', items: raw.filter((i) => !i.pull_request).map(toIssue) };
  }
  let pulls = options.cache?.pulls;
  if (pullsRes.status !== 304 || !pulls) {
    const raw = (await pullsRes.json()) as GhPull[];
    pulls = { etag: pullsRes.headers.get('etag') ?? '', items: raw.map(toPull) };
  }

  return {
    ok: true,
    data: { issues: issues.items, pulls: pulls.items, fetchedAt: now().toISOString() },
    cache: { issues, pulls },
    rate,
  };
}
