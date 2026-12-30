import { describe, expect, it } from 'vitest';
import { claudeCodeLines } from './fixtures/claudeCode.ts';
import { codexLines } from './fixtures/codex.ts';
import { type FeedRequest, checkFeedRequest, createSessionStore, remoteFromGitConfig } from './store.ts';

const HOME = '/Users/sam';

describe('session store', () => {
  it('serves both CLIs, most recent first, with repo from the helper for Claude Code', () => {
    const store = createSessionStore(HOME);
    store.addLines('/c/a.jsonl', 'claude', claudeCodeLines, '2026-12-30T05:00:20.000Z');
    store.addLines('/x/rollout-b.jsonl', 'codex', codexLines, '2026-12-30T06:00:20.000Z');
    expect(store.folder('/c/a.jsonl')).toBe('/Users/sam/code/forgeville');
    store.setRepo('/c/a.jsonl', 'ragzest/ForgeVille');
    const feed = store.feed(new Date('2026-12-30T06:01:00Z'), 2 * 3_600_000);
    expect(feed.version).toBe(1);
    expect(feed.sessions.map((s) => [s.meta.cli, s.meta.repo, s.lastActivityAt])).toEqual([
      ['codex', 'ragzest/ForgeVille', '2026-12-30T06:00:20.000Z'],
      ['claude', 'ragzest/ForgeVille', '2026-12-30T05:00:20.000Z'],
    ]);
    // The raw folder never leaves the store.
    expect(JSON.stringify(feed)).not.toContain('/Users/sam');
  });

  it('follows a file line by line and keeps only the newest steps', () => {
    const store = createSessionStore(HOME, 5);
    for (const line of claudeCodeLines) store.addLines('/c/a.jsonl', 'claude', [line], '2026-12-30T05:00:20.000Z');
    const [session] = store.feed(new Date('2026-12-30T05:01:00Z'), 3_600_000).sessions;
    expect(session?.steps).toHaveLength(5);
    expect(session?.steps.at(-1)?.text).toBe('Interrupted by user');
  });

  it('leaves out quiet sessions and forgets files', () => {
    const store = createSessionStore(HOME);
    store.addLines('/c/a.jsonl', 'claude', claudeCodeLines, '2026-12-30T05:00:20.000Z');
    expect(store.feed(new Date('2026-12-30T09:00:00Z'), 3_600_000).sessions).toEqual([]);
    store.forget('/c/a.jsonl');
    expect(store.has('/c/a.jsonl')).toBe(false);
  });
});

describe('remoteFromGitConfig', () => {
  it('prefers origin', () => {
    const config = '[core]\n\tbare = false\n[remote "upstream"]\n\turl = git@github.com:a/b.git\n[remote "origin"]\n\turl = https://github.com/ragzest/ForgeVille.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n';
    expect(remoteFromGitConfig(config)).toBe('https://github.com/ragzest/ForgeVille.git');
    expect(remoteFromGitConfig('[core]\n\tbare = false\n')).toBeNull();
  });
});

describe('checkFeedRequest', () => {
  const ok: FeedRequest = { method: 'GET', host: '127.0.0.1:4317', origin: 'http://localhost:5173', authorization: 'Bearer abc' };
  const check = (r: { method?: string; host?: string | undefined; origin?: string | undefined; authorization?: string | undefined }) => checkFeedRequest({ ...ok, ...r }, 4317, ['http://localhost:5173'], 'abc');

  it('serves the paired page on this computer', () => {
    expect(check({})).toBe('ok');
    expect(check({ host: 'localhost:4317' })).toBe('ok');
    expect(check({ method: 'OPTIONS', authorization: undefined })).toBe('preflight');
  });

  it('refuses everything else', () => {
    expect(check({ host: 'evil.example:4317' })).toBe('bad-host');
    expect(check({ host: undefined })).toBe('bad-host');
    expect(check({ origin: 'https://evil.example' })).toBe('bad-origin');
    expect(check({ authorization: 'Bearer wrong' })).toBe('bad-code');
    expect(check({ authorization: undefined })).toBe('bad-code');
    expect(check({ method: 'POST' })).toBe('bad-method');
  });
});
