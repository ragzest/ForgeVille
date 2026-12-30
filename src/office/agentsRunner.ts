import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { AgentsSnapshot } from '../agents/api.ts';
import { DEFAULT_AGENTS_PORT, fetchAgents, sendAgentCommand, type AgentCommand, type AgentsFetch, type CommandResult } from '../services/agents/client.ts';
import type { BridgeStatus } from './liveSessions.ts';
import type { KeyValueStorage } from './projectsStore.ts';

/**
 * The office's view of the agent runner (RA-03): the pairing (saved in this
 * browser), the runner's latest snapshot (agents, tasks, limits, usage), and
 * the commands the office may send it.
 */

export const AGENTS_STORAGE_KEY = 'forgeville.agents.v1';
export const AGENTS_POLL_MS = 3_000;
export const AGENTS_OFFLINE_POLL_MS = 10_000;

export interface AgentsPairing {
  readonly port: number;
  readonly code: string;
}

export interface AgentsRunnerState {
  readonly pairing: AgentsPairing | null;
  readonly status: BridgeStatus;
  readonly snapshot: AgentsSnapshot | null;
  readonly pair: (code: string, port?: number) => void;
  readonly unpair: () => void;
  readonly refresh: () => Promise<void>;
  /** Sends a command, then refreshes so the office shows its effect at once. */
  readonly command: (command: AgentCommand, body: Record<string, unknown>) => Promise<CommandResult>;
}

export type AgentsRunnerStore = StoreApi<AgentsRunnerState>;

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function loadPairing(storage: KeyValueStorage | null): AgentsPairing | null {
  try {
    const raw = storage?.getItem(AGENTS_STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<AgentsPairing>;
    return typeof v.code === 'string' && v.code && typeof v.port === 'number' ? { code: v.code, port: v.port } : null;
  } catch {
    return null;
  }
}

export function createAgentsRunnerStore(options: { storage?: KeyValueStorage | null; fetch?: AgentsFetch } = {}): AgentsRunnerStore {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const initial = loadPairing(storage);
  let inFlight: Promise<void> | null = null;
  return createStore<AgentsRunnerState>()((set, get) => {
    const save = (pairing: AgentsPairing | null) => {
      try {
        storage?.setItem(AGENTS_STORAGE_KEY, pairing ? JSON.stringify(pairing) : '');
      } catch {
        // Blocked storage: paired for this visit only.
      }
    };
    return {
      pairing: initial,
      status: initial ? 'connecting' : 'off',
      snapshot: null,
      pair: (code, port = DEFAULT_AGENTS_PORT) => {
        const pairing = { code: code.trim(), port };
        if (!pairing.code) return;
        save(pairing);
        set({ pairing, status: 'connecting', snapshot: null });
        void get().refresh();
      },
      unpair: () => {
        save(null);
        set({ pairing: null, status: 'off', snapshot: null });
      },
      refresh: () => {
        const pairing = get().pairing;
        if (!pairing) return Promise.resolve();
        if (inFlight) return inFlight;
        inFlight = fetchAgents(pairing.port, pairing.code, { fetch: options.fetch })
          .then((r) => {
            if (get().pairing !== pairing) return;
            if (r.ok) set({ status: 'ok', snapshot: r.snapshot });
            else set({ status: r.kind === 'offline' ? 'offline' : r.kind === 'unauthorized' ? 'unauthorized' : 'error', snapshot: null });
          })
          .finally(() => {
            inFlight = null;
          });
        return inFlight;
      },
      command: async (command, body) => {
        const pairing = get().pairing;
        if (!pairing) return { ok: false, error: 'Connect the agent runner first' };
        const result = await sendAgentCommand(pairing.port, pairing.code, command, body, { fetch: options.fetch });
        await inFlight;
        await get().refresh();
        return result;
      },
    };
  });
}

export const agentsRunnerStore: AgentsRunnerStore = createAgentsRunnerStore();

export function useAgentsRunner<T>(selector: (s: AgentsRunnerState) => T): T {
  return useStore(agentsRunnerStore, selector);
}

/** Polls while paired and the tab is visible. Returns a stop function. */
export function startAgentsRunner(store: AgentsRunnerStore): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  const tick = () => {
    timer = null;
    if (stopped) return;
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const run = !hidden && store.getState().pairing ? store.getState().refresh() : Promise.resolve();
    void run.finally(() => {
      if (stopped) return;
      timer = setTimeout(tick, store.getState().status === 'offline' ? AGENTS_OFFLINE_POLL_MS : AGENTS_POLL_MS);
    });
  };
  tick();
  const unsubscribe = store.subscribe((s, prev) => {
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
