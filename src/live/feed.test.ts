import { describe, expect, it } from 'vitest';
import { claudeCodeLines } from './fixtures/claudeCode.ts';
import { liveActivity, liveSessionState, parseFeed, sameRepo } from './feed.ts';
import { MASK } from './redact.ts';
import { createSessionStore, type LiveSessionWire } from './store.ts';

function fixtureFeed() {
  const store = createSessionStore('/Users/sam');
  store.addLines('/c/a.jsonl', 'claude', claudeCodeLines, '2026-12-30T05:00:20.000Z');
  store.setRepo('/c/a.jsonl', 'ragzest/ForgeVille');
  return JSON.parse(JSON.stringify(store.feed(new Date('2026-12-30T05:00:30Z'), 3_600_000))) as unknown;
}

describe('parseFeed', () => {
  it('reads what the helper serves', () => {
    const feed = parseFeed(fixtureFeed());
    expect(feed?.sessions).toHaveLength(1);
    expect(feed?.sessions[0]?.meta.repo).toBe('ragzest/ForgeVille');
    expect(feed?.sessions[0]?.steps.length).toBeGreaterThan(5);
  });

  it('masks again and drops anything malformed', () => {
    const feed = parseFeed({
      version: 1,
      generatedAt: '2026-12-30T05:00:30Z',
      sessions: [
        {
          meta: { id: 'a/b<script>', cli: 'claude', cwd: '~/x', repo: 'not a repo', branch: '' },
          lastActivityAt: '2026-12-30T05:00:00Z',
          steps: [
            { at: '2026-12-30T05:00:00Z', kind: 'prompt', text: 'use sk-ant-api03-AbCdEfGhIjKlMnOpQrSt please' },
            { at: 'yesterday', kind: 'prompt', text: 'bad time' },
            { at: '2026-12-30T05:00:00Z', kind: 'shell', text: 'bad kind' },
            { at: '2026-12-30T05:00:00Z', kind: 'reply', text: 'x'.repeat(5000) },
          ],
        },
        { meta: { id: 'x', cli: 'cursor' }, lastActivityAt: '2026-12-30T05:00:00Z', steps: [] },
        'junk',
      ],
    });
    expect(feed?.sessions).toHaveLength(1);
    const s = feed?.sessions[0];
    expect(s?.meta.id).toBe('abscript');
    expect(s?.meta.repo).toBeNull();
    expect(s?.meta.branch).toBeNull();
    expect(s?.steps.map((x) => x.kind)).toEqual(['prompt', 'reply']);
    expect(s?.steps[0]?.text).toBe(`use ${MASK} please`);
    expect(s?.steps[1]?.text.length).toBeLessThanOrEqual(600);
  });

  it('refuses things that are not a feed', () => {
    expect(parseFeed(null)).toBeNull();
    expect(parseFeed({ version: 2, generatedAt: '2026-12-30T05:00:30Z', sessions: [] })).toBeNull();
    expect(parseFeed({ version: 1, sessions: [] })).toBeNull();
  });
});

describe('session state', () => {
  const session = (lastActivityAt: string, last: 'reply' | 'command'): LiveSessionWire => ({
    meta: { id: 's', cli: 'claude', cwd: '~/app', branch: 'main', model: null, repo: null, cliVersion: null },
    lastActivityAt,
    steps: [{ at: lastActivityAt, kind: last, text: last === 'reply' ? 'All done.' : 'npm test' }],
  });

  it('working while lines arrive, your turn after a reply, quiet otherwise', () => {
    const now = '2026-12-30T05:10:00.000Z';
    expect(liveSessionState(session('2026-12-30T05:09:50.000Z', 'command'), now)).toBe('working');
    expect(liveSessionState(session('2026-12-30T05:09:00.000Z', 'reply'), now)).toBe('waiting');
    expect(liveSessionState(session('2026-12-30T05:09:00.000Z', 'command'), now)).toBe('quiet');
    expect(liveSessionState(session('2026-12-30T04:00:00.000Z', 'reply'), now)).toBe('quiet');
  });

  it('says what it is doing from its own steps', () => {
    expect(liveActivity(session('2026-12-30T05:09:50.000Z', 'command'), 'working')).toBe('Running npm test');
    expect(liveActivity(session('2026-12-30T05:09:00.000Z', 'reply'), 'waiting')).toBe('Waiting for you');
  });

  it('matches repos regardless of case', () => {
    expect(sameRepo('Ragzest/forgeville', 'ragzest/ForgeVille')).toBe(true);
    expect(sameRepo(null, 'a/b')).toBe(false);
  });
});
