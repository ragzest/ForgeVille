import { describe, expect, it, vi } from 'vitest';
import { fetchRepo, toPull, type FetchLike } from './client.ts';

const repo = { owner: 'acme', name: 'portal' };
const now = () => new Date('2026-12-29T10:00:00Z');

function reply(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(status === 304 ? null : JSON.stringify(body), {
    status,
    headers: { 'x-ratelimit-remaining': '55', 'x-ratelimit-reset': '1798545600', ...headers },
  });
}

const ghIssue = { number: 1, title: 'Login page', state: 'open', labels: [{ name: 'P1' }], assignees: [{ login: 'carol' }], user: { login: 'alice' }, html_url: 'https://github.com/acme/portal/issues/1', created_at: 'a', updated_at: 'b', closed_at: null };
const ghPrAsIssue = { ...ghIssue, number: 2, pull_request: {} };
const ghPull = { number: 2, title: 'Add login', state: 'open', draft: false, merged_at: null, labels: [], assignees: [], user: { login: 'bob' }, requested_reviewers: [{ login: 'dave' }], body: 'Closes #1', head: { ref: 'login' }, base: { ref: 'main' }, html_url: 'https://github.com/acme/portal/pull/2', created_at: 'a', updated_at: 'c' };

function fakeFetch(handler: (url: string, headers: Record<string, string>) => Response) {
  return vi.fn<FetchLike>((url, init) => Promise.resolve(handler(url, init?.headers ?? {})));
}

describe('fetchRepo', () => {
  it('reads issues (without PRs) and pull requests', async () => {
    const f = fakeFetch((url) => (url.includes('/issues?') ? reply(200, [ghIssue, ghPrAsIssue], { etag: '"i1"' }) : reply(200, [ghPull], { etag: '"p1"' })));
    const result = await fetchRepo(repo, { fetch: f, now });
    expect(f.mock.calls[0]?.[0]).toBe('https://api.github.com/repos/acme/portal/issues?state=all&sort=updated&direction=desc&per_page=100');
    expect(result).toMatchObject({ ok: true, rate: { remaining: 55 } });
    if (!result.ok) return;
    expect(result.data.issues).toEqual([
      { number: 1, title: 'Login page', state: 'open', labels: ['P1'], assignees: ['carol'], author: 'alice', url: ghIssue.html_url, createdAt: 'a', updatedAt: 'b', closedAt: null },
    ]);
    expect(result.data.pulls[0]).toMatchObject({ number: 2, closesIssues: [1], requestedReviewers: ['dave'], merged: false, headRef: 'login' });
    expect(result.data.fetchedAt).toBe('2026-12-29T10:00:00.000Z');
    expect(result.cache.issues?.etag).toBe('"i1"');
  });

  it('sends no token unless given one, and only as a header', async () => {
    const seen: Record<string, string>[] = [];
    const f = fakeFetch((_url, h) => {
      seen.push(h);
      return reply(200, []);
    });
    await fetchRepo(repo, { fetch: f, now });
    await fetchRepo(repo, { fetch: f, now, token: 'ghp_secret' });
    expect(seen[0]?.Authorization).toBeUndefined();
    expect(seen[2]?.Authorization).toBe('Bearer ghp_secret');
    expect(f.mock.calls.every(([url]) => !url.includes('ghp_secret'))).toBe(true);
  });

  it('reuses cached lists on 304', async () => {
    const first = await fetchRepo(repo, { fetch: fakeFetch((url) => (url.includes('/issues?') ? reply(200, [ghIssue], { etag: '"i1"' }) : reply(200, [ghPull], { etag: '"p1"' }))), now });
    if (!first.ok) throw new Error('first fetch failed');
    const etags: string[] = [];
    const second = await fetchRepo(repo, {
      cache: first.cache,
      now,
      fetch: fakeFetch((_url, h) => {
        etags.push(h['If-None-Match'] ?? '');
        return reply(304, null);
      }),
    });
    expect(etags.sort()).toEqual(['"i1"', '"p1"']);
    expect(second).toMatchObject({ ok: true });
    if (second.ok) expect(second.data.issues).toBe(first.cache.issues?.items);
  });

  it('explains failures in plain words', async () => {
    const notFound = await fetchRepo(repo, { fetch: fakeFetch(() => reply(404, {})), now });
    expect(notFound).toMatchObject({ ok: false, kind: 'not-found', message: "GitHub can't find acme/portal. If it is private, add a token that can read it." });

    const limited = await fetchRepo(repo, {
      fetch: fakeFetch(() => reply(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Date.parse('2026-12-29T10:20:00Z') / 1000) })),
      now,
    });
    expect(limited).toMatchObject({ ok: false, kind: 'rate-limited', rate: { remaining: 0 } });
    if (!limited.ok) expect(limited.message).toContain('about 20 min');

    const badToken = await fetchRepo(repo, { fetch: fakeFetch(() => reply(401, {})), now, token: 'x' });
    expect(badToken).toMatchObject({ ok: false, kind: 'unauthorized' });

    const offline = await fetchRepo(repo, { fetch: () => Promise.reject(new TypeError('Failed to fetch')), now });
    expect(offline).toMatchObject({ ok: false, kind: 'network' });
  });

  it('maps a merged draft-free PR', () => {
    expect(toPull({ number: 5, state: 'closed', merged_at: '2026-12-20T00:00:00Z', body: 'Fixes #4\nresolves #9' })).toMatchObject({ merged: true, state: 'closed', closesIssues: [4, 9], mergedAt: '2026-12-20T00:00:00Z' });
  });
});
