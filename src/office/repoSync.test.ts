import { describe, expect, it, vi } from 'vitest';
import type { FetchLike } from '../services/github/client.ts';
import { createProjectsStore, type KeyValueStorage } from './projectsStore.ts';
import { createRepoSyncStore, pollInterval, startRepoSync, TOKEN_STORAGE_KEY } from './repoSync.ts';

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'x-ratelimit-remaining': '40' } });

function setup(fetchImpl?: FetchLike) {
  let n = 0;
  const projects = createProjectsStore({ storage: null, newId: () => `p${String(++n)}` });
  const fetch = vi.fn<FetchLike>(fetchImpl ?? ((url) => Promise.resolve(ok(url.includes('/issues?') ? [{ number: 1, title: 'One', state: 'open' }] : []))));
  const storage: KeyValueStorage & { data: Record<string, string> } = {
    data: {},
    getItem(k) {
      return this.data[k] ?? null;
    },
    setItem(k, v) {
      this.data[k] = v;
    },
  };
  const sync = createRepoSyncStore({ projects, storage, fetch });
  return { projects, sync, fetch, storage };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('pollInterval', () => {
  it('stays under the anonymous limit and speeds up with a token', () => {
    expect(pollInterval(1, false)).toBe(144_000);
    expect(pollInterval(3, false) * 50).toBeGreaterThanOrEqual(3 * 2 * 3_600_000);
    expect(pollInterval(10, true)).toBe(60_000);
  });
});

describe('repo sync', () => {
  it('syncs a repo as soon as it is connected and forgets it when disconnected', async () => {
    const { projects, sync, fetch } = setup();
    const timers: (() => void)[] = [];
    const stop = startRepoSync(sync, projects, { isHidden: () => false, onVisible: () => () => undefined, setTimer: (fn) => timers.push(fn), clearTimer: () => undefined });

    projects.getState().create({ name: 'Portal', repo: 'acme/portal' });
    expect(sync.getState().repos['acme/portal']?.status).toBe('loading');
    await flush();
    await flush();
    expect(sync.getState().repos['acme/portal']).toMatchObject({ status: 'ok', data: { issues: [{ number: 1 }] } });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(timers.length).toBeGreaterThan(0);

    projects.getState().connectRepo('p1', '');
    expect(sync.getState().repos['acme/portal']).toBeUndefined();
    stop();
  });

  it('keeps the last good data through an error', async () => {
    let fail = false;
    const { projects, sync } = setup((url) =>
      Promise.resolve(fail ? new Response('{}', { status: 500 }) : ok(url.includes('/issues?') ? [{ number: 7, title: 'Seven', state: 'open' }] : [])),
    );
    projects.getState().create({ name: 'Portal', repo: 'acme/portal' });
    await sync.getState().refresh();
    fail = true;
    await sync.getState().refresh();
    expect(sync.getState().repos['acme/portal']).toMatchObject({ status: 'error', data: { issues: [{ number: 7 }] } });
  });

  it('does not fetch while the tab is hidden', () => {
    const { projects, sync, fetch } = setup();
    projects.getState().create({ name: 'Portal', repo: 'acme/portal' });
    const stop = startRepoSync(sync, projects, { isHidden: () => true, onVisible: () => () => undefined, setTimer: () => 0, clearTimer: () => undefined });
    expect(fetch).not.toHaveBeenCalled();
    stop();
  });

  it('keeps the token in local storage only', () => {
    const { sync, storage } = setup();
    sync.getState().setToken('  ghp_abc ');
    expect(sync.getState().token).toBe('ghp_abc');
    expect(storage.data[TOKEN_STORAGE_KEY]).toBe('ghp_abc');
    sync.getState().setToken('');
    expect(sync.getState().token).toBeNull();
    expect(storage.data[TOKEN_STORAGE_KEY]).toBe('');
  });
});
