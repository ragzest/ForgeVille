import { describe, expect, it } from 'vitest';
import { createAgentsRunnerStore } from './agentsRunner.ts';
import type { AgentsFetch } from '../services/agents/client.ts';

const snapshot = {
  version: 1,
  generatedAt: '2026-12-30T08:00:00Z',
  agents: [{ id: 'a1', name: 'Ada', role: 'developer', tool: 'claude', model: null, repo: 'acme/demo', hiredAt: '', hiredBy: 'owner' }],
  tasks: [],
  projects: [{ repo: 'acme/demo', allowed: true, testCommand: null }],
  limits: { concurrent: 2 },
  stopAll: false,
  usage: { running: 1, startedToday: 3, costUsdToday: 0.5 },
};

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('agents runner store (RA-03)', () => {
  it('pairs, reads the snapshot and sends commands only to 127.0.0.1', async () => {
    const calls: { url: string; method: string; body?: string; auth?: string }[] = [];
    const fetch: AgentsFetch = (url, init) => {
      calls.push({ url, method: init.method, ...(init.body ? { body: init.body } : {}), ...(init.headers.Authorization ? { auth: init.headers.Authorization } : {}) });
      return Promise.resolve(new Response(JSON.stringify(init.method === 'GET' ? snapshot : { id: 'task-1' }), { status: init.method === 'GET' ? 200 : 201 }));
    };
    const storage = memory();
    const store = createAgentsRunnerStore({ storage, fetch });
    store.getState().pair(' c0de ');
    await store.getState().refresh();
    expect(store.getState().status).toBe('ok');
    expect(store.getState().snapshot?.usage).toEqual({ running: 1, startedToday: 3, costUsdToday: 0.5 });
    expect(store.getState().snapshot?.limits.tasksPerDay).toBe(10);
    expect(JSON.parse(storage.data.get('forgeville.agents.v1') ?? '')).toEqual({ code: 'c0de', port: 4318 });

    const r = await store.getState().command('/v1/tasks', { repo: 'acme/demo', title: 'x' });
    expect(r.ok).toBe(true);
    const post = calls.find((c) => c.method === 'POST');
    expect(post).toEqual({ url: 'http://127.0.0.1:4318/v1/tasks', method: 'POST', body: '{"repo":"acme/demo","title":"x"}', auth: 'Bearer c0de' });
    expect(calls.every((c) => c.url.startsWith('http://127.0.0.1:4318/'))).toBe(true);
  });

  it('reports a runner that is down, a wrong code, and refused commands', async () => {
    const down = createAgentsRunnerStore({ storage: memory(), fetch: () => Promise.reject(new Error('refused')) });
    down.getState().pair('x');
    await down.getState().refresh();
    expect(down.getState().status).toBe('offline');
    expect(await down.getState().command('/v1/stop', { task: 't' })).toEqual({ ok: false, error: 'The agent runner is not running' });

    const wrong = createAgentsRunnerStore({ storage: memory(), fetch: () => Promise.resolve(new Response('{}', { status: 401 })) });
    wrong.getState().pair('x');
    await wrong.getState().refresh();
    expect(wrong.getState().status).toBe('unauthorized');

    const refused = createAgentsRunnerStore({
      storage: memory(),
      fetch: (_u, init) => Promise.resolve(new Response(JSON.stringify(init.method === 'GET' ? snapshot : { error: 'Agents may not work on this project yet' }), { status: init.method === 'GET' ? 200 : 403 })),
    });
    refused.getState().pair('x');
    expect(await refused.getState().command('/v1/tasks', { repo: 'a/b', title: 't' })).toEqual({ ok: false, error: 'Agents may not work on this project yet' });
    expect(await createAgentsRunnerStore({ storage: memory() }).getState().command('/v1/stop', {})).toEqual({ ok: false, error: 'Connect the agent runner first' });
  });

  it('drops a snapshot of the wrong version', async () => {
    const store = createAgentsRunnerStore({ storage: memory(), fetch: () => Promise.resolve(new Response(JSON.stringify({ ...snapshot, version: 9 }))) });
    store.getState().pair('x');
    await store.getState().refresh();
    expect(store.getState().status).toBe('error');
  });
});
