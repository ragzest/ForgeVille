import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { fetchRepo, type FetchLike, type RateLimit, type RepoCache } from '../services/github/client.ts';
import type { RepoRef } from './projects.ts';
import { projectsStore, type KeyValueStorage, type ProjectsStore } from './projectsStore.ts';
import { repoKey, type RepoSync, type RepoSyncMap } from './repoData.ts';

/**
 * Keeps every connected repository's issues and pull requests fresh, within
 * GitHub's rate limit. Without a token GitHub allows 60 requests an hour per
 * address and each sync costs two, so polling slows down as repos are added.
 * Syncing pauses while the tab is hidden.
 */

export const TOKEN_STORAGE_KEY = 'forgeville.github-token';
/** Fastest poll, with a token. */
export const POLL_WITH_TOKEN_MS = 60_000;
/** Without a token: stay under ~50 requests an hour. */
export function pollInterval(repoCount: number, hasToken: boolean): number {
  if (hasToken) return POLL_WITH_TOKEN_MS;
  return Math.max(120_000, Math.ceil((repoCount * 2 * 3_600_000) / 50));
}

export interface RepoSyncState {
  readonly repos: RepoSyncMap;
  /** A token the user pasted, kept only in this browser. */
  readonly token: string | null;
  readonly rate: RateLimit | null;
  readonly setToken: (token: string | null) => void;
  /** Syncs one repo now (or all connected ones). */
  readonly refresh: (repo?: RepoRef) => Promise<void>;
}

export type RepoSyncStore = StoreApi<RepoSyncState>;

export interface RepoSyncOptions {
  readonly projects?: ProjectsStore;
  readonly storage?: KeyValueStorage | null;
  readonly fetch?: FetchLike;
  readonly now?: () => Date;
}

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function connectedRepos(projects: ProjectsStore): RepoRef[] {
  const seen = new Map<string, RepoRef>();
  for (const p of projects.getState().projects) if (p.repo) seen.set(repoKey(p.repo), p.repo);
  return [...seen.values()];
}

export function createRepoSyncStore(options: RepoSyncOptions = {}): RepoSyncStore {
  const projects = options.projects ?? projectsStore;
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const caches = new Map<string, RepoCache>();
  const inFlight = new Map<string, Promise<void>>();
  let initialToken: string | null = null;
  try {
    initialToken = (storage?.getItem(TOKEN_STORAGE_KEY) ?? '').trim() || null;
  } catch {
    initialToken = null;
  }

  const store = createStore<RepoSyncState>()((set, get) => {
    const put = (key: string, sync: RepoSync) => {
      set({ repos: { ...get().repos, [key]: sync } });
    };

    const syncOne = (repo: RepoRef): Promise<void> => {
      const key = repoKey(repo);
      const running = inFlight.get(key);
      if (running) return running;
      const previous = get().repos[key]?.data ?? null;
      put(key, { status: 'loading', data: previous });
      const run = fetchRepo(repo, { token: get().token, cache: caches.get(key), fetch: options.fetch, now: options.now })
        .then((result) => {
          // The repo may have been disconnected while the request was out.
          if (!connectedRepos(projects).some((r) => repoKey(r) === key)) return;
          set({ rate: result.rate });
          if (result.ok) {
            caches.set(key, result.cache);
            put(key, { status: 'ok', data: result.data });
          } else {
            put(key, { status: 'error', data: previous, message: result.message });
          }
        })
        .finally(() => inFlight.delete(key));
      inFlight.set(key, run);
      return run;
    };

    return {
      repos: {},
      token: initialToken,
      rate: null,
      setToken: (token) => {
        const value = (token ?? '').trim() || null;
        try {
          if (value) storage?.setItem(TOKEN_STORAGE_KEY, value);
          else storage?.setItem(TOKEN_STORAGE_KEY, '');
        } catch {
          // Blocked storage: the token lasts for this visit only.
        }
        caches.clear(); // ETags were made with the old credentials.
        set({ token: value });
      },
      refresh: async (repo) => {
        const list = repo ? [repo] : connectedRepos(projects);
        await Promise.all(list.map(syncOne));
      },
    };
  });

  // Forget repos nobody uses any more.
  projects.subscribe((state) => {
    const keys = new Set(state.projects.flatMap((p) => (p.repo ? [repoKey(p.repo)] : [])));
    const current = store.getState().repos;
    const stale = Object.keys(current).filter((k) => !keys.has(k));
    if (!stale.length) return;
    for (const k of stale) caches.delete(k);
    const next = Object.fromEntries(Object.entries(current).filter(([k]) => keys.has(k)));
    store.setState({ repos: next });
  });

  return store;
}

export interface PollerHooks {
  readonly isHidden?: () => boolean;
  readonly onVisible?: (listener: () => void) => () => void;
  readonly setTimer?: (fn: () => void, ms: number) => unknown;
  readonly clearTimer?: (id: unknown) => void;
}

/**
 * Starts syncing: right away, whenever a repo is connected, and then on the
 * poll interval. Returns a stop function.
 */
export function startRepoSync(sync: RepoSyncStore, projects: ProjectsStore = projectsStore, hooks: PollerHooks = {}): () => void {
  const isHidden = hooks.isHidden ?? (() => typeof document !== 'undefined' && document.visibilityState === 'hidden');
  const setTimer = hooks.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = hooks.clearTimer ?? ((id: unknown) => {
    clearTimeout(id as ReturnType<typeof setTimeout>);
  });
  let timer: unknown = null;
  let stopped = false;

  const schedule = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    if (stopped) return;
    const repos = connectedRepos(projects);
    if (!repos.length) return;
    let wait = pollInterval(repos.length, !!sync.getState().token);
    const rate = sync.getState().rate;
    if (rate?.remaining === 0 && rate.resetAt) wait = Math.max(wait, rate.resetAt - Date.now() + 1_000);
    timer = setTimer(tick, wait);
  };
  const tick = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    if (stopped) return;
    if (isHidden()) return; // Resumes when the tab is shown again.
    void sync.getState().refresh().finally(schedule);
  };

  // New or changed repos sync at once.
  let known = new Set(connectedRepos(projects).map(repoKey));
  const unsubProjects = projects.subscribe(() => {
    const repos = connectedRepos(projects);
    const fresh = repos.filter((r) => !known.has(repoKey(r)));
    known = new Set(repos.map(repoKey));
    for (const r of fresh) void sync.getState().refresh(r);
    schedule();
  });
  // A new token syncs everything again.
  const unsubToken = sync.subscribe((state, prev) => {
    if (state.token !== prev.token) tick();
  });
  const unsubVisible =
    hooks.onVisible?.(tick) ??
    (() => {
      if (typeof document === 'undefined') return () => undefined;
      const listener = () => {
        if (!isHidden()) tick();
      };
      document.addEventListener('visibilitychange', listener);
      return () => {
        document.removeEventListener('visibilitychange', listener);
      };
    })();

  tick();

  return () => {
    stopped = true;
    if (timer !== null) clearTimer(timer);
    unsubProjects();
    unsubToken();
    unsubVisible();
  };
}

export const repoSyncStore = createRepoSyncStore();

export function useRepoSync<T>(selector: (state: RepoSyncState) => T): T {
  return useStore(repoSyncStore, selector);
}
