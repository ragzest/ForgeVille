import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { LiveFeed } from '../live/store.ts';
import { DEFAULT_BRIDGE_PORT, fetchLiveFeed, type LiveFetch } from '../services/live/client.ts';
import type { KeyValueStorage } from './projectsStore.ts';

/**
 * The owner's real Claude Code and Codex sessions, read from the local helper
 * (LS-03). Only the pairing is saved (this browser's local storage); the
 * sessions live in memory and are gone on reload.
 */

export const BRIDGE_STORAGE_KEY = 'forgeville.bridge.v1';
export const POLL_MS = 2_000;
/** While the helper isn't answering, ask less often. */
export const OFFLINE_POLL_MS = 10_000;

export interface BridgePairing {
  readonly port: number;
  readonly code: string;
}

export type BridgeStatus = 'off' | 'connecting' | 'ok' | 'offline' | 'unauthorized' | 'error';

export interface LiveSessionsState {
  readonly pairing: BridgePairing | null;
  readonly status: BridgeStatus;
  /** Last good feed; null when unpaired or never reached. */
  readonly feed: LiveFeed | null;
  readonly pair: (code: string, port?: number) => void;
  readonly unpair: () => void;
  readonly refresh: () => Promise<void>;
}

export type LiveSessionsStore = StoreApi<LiveSessionsState>;

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function loadPairing(storage: KeyValueStorage | null): BridgePairing | null {
  try {
    const raw = storage?.getItem(BRIDGE_STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<BridgePairing>;
    return typeof v.code === 'string' && v.code && typeof v.port === 'number' ? { code: v.code, port: v.port } : null;
  } catch {
    return null;
  }
}

export interface LiveSessionsOptions {
  readonly storage?: KeyValueStorage | null;
  readonly fetch?: LiveFetch;
}

export function createLiveSessionsStore(options: LiveSessionsOptions = {}): LiveSessionsStore {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const initial = loadPairing(storage);
  let inFlight: Promise<void> | null = null;

  return createStore<LiveSessionsState>()((set, get) => {
    const save = (pairing: BridgePairing | null) => {
      try {
        storage?.setItem(BRIDGE_STORAGE_KEY, pairing ? JSON.stringify(pairing) : '');
      } catch {
        // Blocked storage: the pairing lasts for this visit only.
      }
    };
    return {
      pairing: initial,
      status: initial ? 'connecting' : 'off',
      feed: null,
      pair: (code, port = DEFAULT_BRIDGE_PORT) => {
        const pairing = { code: code.trim(), port };
        if (!pairing.code) return;
        save(pairing);
        set({ pairing, status: 'connecting', feed: null });
        void get().refresh();
      },
      unpair: () => {
        save(null);
        set({ pairing: null, status: 'off', feed: null });
      },
      refresh: () => {
        const pairing = get().pairing;
        if (!pairing) return Promise.resolve();
        if (inFlight) return inFlight;
        inFlight = fetchLiveFeed(pairing.port, pairing.code, { fetch: options.fetch })
          .then((result) => {
            if (get().pairing !== pairing) return; // re-paired while the request was out
            if (result.ok) set({ status: 'ok', feed: result.feed });
            else set({ status: result.kind === 'offline' ? 'offline' : result.kind === 'unauthorized' ? 'unauthorized' : 'error', feed: null });
          })
          .finally(() => {
            inFlight = null;
          });
        return inFlight;
      },
    };
  });
}

export const liveSessionsStore: LiveSessionsStore = createLiveSessionsStore();

export function useLiveSessions<T>(selector: (s: LiveSessionsState) => T): T {
  return useStore(liveSessionsStore, selector);
}

/** Polls while paired and the tab is visible. Returns a stop function. */
export function startLiveSessions(store: LiveSessionsStore): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  const tick = () => {
    timer = null;
    if (stopped) return;
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const run = !hidden && store.getState().pairing ? store.getState().refresh() : Promise.resolve();
    void run.finally(() => {
      if (stopped) return;
      const offline = store.getState().status === 'offline';
      timer = setTimeout(tick, offline ? OFFLINE_POLL_MS : POLL_MS);
    });
  };
  tick();
  const unsubscribe = store.subscribe((s, prev) => {
    // Pairing just changed: ask now instead of waiting for the next tick.
    if (s.pairing !== prev.pairing && s.pairing && timer) {
      clearTimeout(timer);
      tick();
    }
  });
  return () => {
    stopped = true;
    unsubscribe();
    if (timer) clearTimeout(timer);
  };
}
